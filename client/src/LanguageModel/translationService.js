/**
 * Translation Service - Client
 * Connects to the Translation Model Service running on port 5001
 * Uses Helsinki-NLP/opus-mt-tc-big-en-ar model via our backend API
 * 
 * OPTIMIZED: Uses batching and debouncing to minimize API calls
 */

import config from '../config/config';
import { 
  getAllPersistentTranslations, 
  savePersistentTranslation,
  savePersistentTranslationsBatch,
  purgeUntranslatedEntries
} from './translationPersistence';

// Translation Model Service URL
const TRANSLATION_API_URL = config.TRANSLATION_API_URL;

// Cache for translated texts to avoid repeated API calls
const translationCache = new Map();

/**
 * Initialize cache from persistent storage
 */
const hydrateCache = async () => {
  try {
    const saved = await getAllPersistentTranslations();

    // Entries that stored the English as its own translation are not hits, they
    // are a failure that was written down. They were created while the model
    // service was unreachable, and left alone they would keep those strings in
    // English forever, because a hit is never re-requested. Drop them on sight,
    // here and on disk, so the page asks for them again.
    const poisoned = [];
    Object.entries(saved).forEach(([key, value]) => {
      const source = key.slice(key.indexOf(':') + 1);
      if (!value || value === source) {
        poisoned.push(key);
        return;
      }
      translationCache.set(key, value);
    });

    if (poisoned.length > 0) {
      purgeUntranslatedEntries(poisoned);
      console.log(`[TranslationService] Dropped ${poisoned.length} untranslated cache entries`);
    }
    console.log(`[TranslationService] Hydrated cache with ${translationCache.size} entries`);
  } catch (err) {
    console.warn('[TranslationService] Hydration failed:', err);
  }
};

// Hydrate as soon as possible, but in the background
if (typeof window !== 'undefined') {
  if (window.requestIdleCallback) {
    window.requestIdleCallback(() => hydrateCache());
  } else {
    setTimeout(hydrateCache, 1000);
  }
}

// ============================================
// BATCH TRANSLATION QUEUE SYSTEM
// ============================================

// Queue for pending translation requests
const translationQueue = {
  'en-ar': new Map(), // text -> { resolve, reject }[]
  'ar-en': new Map(),
};

// Debounce timers
let debounceTimers = {
  'en-ar': null,
  'ar-en': null,
};

// Batch configuration
const BATCH_CONFIG = {
  DEBOUNCE_MS: 20,      // Wait briefly to collect nearby requests
  MAX_BATCH_SIZE: 100,   // Max texts per batch request
  MAX_WAIT_MS: 80,       // Force flush quickly for better UI responsiveness
  MAX_RETRIES_WHEN_LOADING: 20, // Retry when model returns 503 (loading)
  RETRY_DELAY_MS: 1000, // Retry interval while model is loading
};

// Track when queue started filling
let queueStartTime = {
  'en-ar': null,
  'ar-en': null,
};

/**
 * Process the queued translations as a batch
 */
const flushQueue = async (direction) => {
  const queue = translationQueue[direction];
  
  if (queue.size === 0) return;
  
  // Get all texts and their callbacks
  const entries = Array.from(queue.entries());
  const texts = entries.map(([text]) => text);
  const callbacks = entries.map(([, cbs]) => cbs);
  
  // Clear the queue immediately
  queue.clear();
  queueStartTime[direction] = null;
  
  console.log(`[TranslationService] Batch translating ${texts.length} texts (${direction})`);
  
  const endpoint = direction === 'en-ar' ? '/api/translate/en-ar' : '/api/translate/ar-en';
  
  try {
    const response = await fetch(`${TRANSLATION_API_URL}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ texts }),
    });

    if (!response.ok) {
      console.warn(`Batch translation API error: ${response.status}`);

      // If model is loading, retry instead of permanently resolving to original text.
      if (response.status === 503) {
        let retryCount = 0;

        callbacks.forEach((cbs, index) => {
          const text = texts[index];
          cbs.forEach((cb) => {
            const attempts = cb.attempts || 0;
            if (attempts < BATCH_CONFIG.MAX_RETRIES_WHEN_LOADING) {
              const retryCb = { ...cb, attempts: attempts + 1 };
              if (queue.has(text)) {
                queue.get(text).push(retryCb);
              } else {
                queue.set(text, [retryCb]);
              }
              retryCount += 1;
            } else {
              cb.resolve(text);
            }
          });
        });

        if (retryCount > 0) {
          setTimeout(() => flushQueue(direction), BATCH_CONFIG.RETRY_DELAY_MS);
        }
        return;
      }

      // Resolve all with original texts on other errors
      callbacks.forEach((cbs, index) => {
        cbs.forEach(cb => cb.resolve(texts[index]));
      });
      return;
    }

    const data = await response.json();
    
    if (data.success && data.translations) {
      // Cache and resolve all translations.
      //
      // Only a real translation is cached. When the server could not translate
      // a string it sends back an empty one, and the page falls back to the
      // English -- but storing that English AS the Arabic would make the
      // failure permanent: this cache is on disk, so the string would still be
      // English weeks after the outage was fixed, on every device that saw it.
      // A string we could not translate is simply left to be asked again.
      const batchToSave = {};
      texts.forEach((text, index) => {
        const candidate = data.translations[index];
        const usable = typeof candidate === 'string' && candidate.trim() !== '' && candidate !== text;
        const translation = usable ? candidate : text;
        if (usable) {
          const cacheKey = `${direction}:${text}`;
          translationCache.set(cacheKey, translation);
          batchToSave[cacheKey] = translation;
        }
        callbacks[index].forEach(cb => cb.resolve(translation));
      });
      
      // Save to persistent storage in background
      if (typeof window !== 'undefined' && window.requestIdleCallback) {
        window.requestIdleCallback(() => savePersistentTranslationsBatch(batchToSave));
      } else {
        savePersistentTranslationsBatch(batchToSave);
      }
      
      console.log(`[TranslationService] Batch complete: ${texts.length} translations cached and saved`);
    } else {
      // Resolve all with original texts
      callbacks.forEach((cbs, index) => {
        cbs.forEach(cb => cb.resolve(texts[index]));
      });
    }
  } catch (error) {
    console.error("Batch translation error:", error);
    // Resolve all with original texts on error
    callbacks.forEach((cbs, index) => {
      cbs.forEach(cb => cb.resolve(texts[index]));
    });
  }
};

/**
 * Add a text to the translation queue
 */
const queueTranslation = (text, direction) => {
  return new Promise((resolve, reject) => {
    const queue = translationQueue[direction];
    
    // Add callback to queue (multiple components might request same text)
    if (queue.has(text)) {
      queue.get(text).push({ resolve, reject, attempts: 0 });
    } else {
      queue.set(text, [{ resolve, reject, attempts: 0 }]);
    }
    
    // Track when queue started
    if (!queueStartTime[direction]) {
      queueStartTime[direction] = Date.now();
    }
    
    // Clear existing debounce timer
    if (debounceTimers[direction]) {
      clearTimeout(debounceTimers[direction]);
    }
    
    // Check if we should force flush (max wait time exceeded or max batch size)
    const shouldForceFlush = 
      queue.size >= BATCH_CONFIG.MAX_BATCH_SIZE ||
      (queueStartTime[direction] && Date.now() - queueStartTime[direction] >= BATCH_CONFIG.MAX_WAIT_MS);
    
    if (shouldForceFlush) {
      flushQueue(direction);
    } else {
      // Set new debounce timer
      debounceTimers[direction] = setTimeout(() => {
        flushQueue(direction);
      }, BATCH_CONFIG.DEBOUNCE_MS);
    }
  });
};

/**
 * Translate text from English to Arabic (uses batching)
 * @param {string} text - The English text to translate
 * @returns {Promise<string>} - Translated Arabic text
 */
export const translateToArabic = async (text) => {
  if (!text || typeof text !== 'string' || text.trim() === '') {
    return text;
  }

  // Check cache first
  const cacheKey = `en-ar:${text}`;
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  // Add to queue for batch processing
  return queueTranslation(text, 'en-ar');
};

/**
 * Translate text from Arabic to English (uses batching)
 * @param {string} text - The Arabic text to translate
 * @returns {Promise<string>} - Translated English text
 */
export const translateToEnglish = async (text) => {
  if (!text || typeof text !== 'string' || text.trim() === '') {
    return text;
  }

  // Check cache first
  const cacheKey = `ar-en:${text}`;
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  // Add to queue for batch processing
  return queueTranslation(text, 'ar-en');
};

/**
 * Batch translate multiple texts (optimized - uses internal queue)
 * @param {string[]} texts - Array of texts to translate
 * @param {string} targetLang - Target language ('ar' or 'en')
 * @returns {Promise<string[]>} - Array of translated texts
 */
export const batchTranslate = async (texts, targetLang = 'ar') => {
  if (!texts || texts.length === 0) return [];

  const direction = targetLang === 'ar' ? 'en-ar' : 'ar-en';
  
  // Filter out empty texts and check cache
  const results = new Array(texts.length);
  const uncachedTexts = [];
  const uncachedIndices = [];
  
  texts.forEach((text, index) => {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      results[index] = text;
      return;
    }
    
    const cacheKey = `${direction}:${text}`;
    if (translationCache.has(cacheKey)) {
      results[index] = translationCache.get(cacheKey);
    } else {
      uncachedTexts.push(text);
      uncachedIndices.push(index);
    }
  });
  
  // If all cached, return immediately
  if (uncachedTexts.length === 0) {
    return results;
  }
  
  // Queue all uncached texts for batch translation
  const translations = await Promise.all(
    uncachedTexts.map(text => queueTranslation(text, direction))
  );
  
  // Fill in the results
  translations.forEach((translation, i) => {
    results[uncachedIndices[i]] = translation;
  });
  
  return results;
};

/**
 * Clear the translation cache
 */
export const clearTranslationCache = () => {
  translationCache.clear();
};

/**
 * Get cache statistics
 * @returns {object} - Cache size and entries
 */
export const getCacheStats = () => {
  return {
    size: translationCache.size,
    entries: Array.from(translationCache.keys()),
  };
};

/**
 * Pre-load translations into cache (useful for initial page load)
 * @param {string[]} texts - Array of texts to pre-translate
 * @param {string} targetLang - Target language ('ar' or 'en')
 */
export const preloadTranslations = async (texts, targetLang = 'ar') => {
  if (!texts || texts.length === 0) return;
  
  const direction = targetLang === 'ar' ? 'en-ar' : 'ar-en';
  
  // Filter only uncached texts
  const uncachedTexts = texts.filter(text => {
    if (!text || typeof text !== 'string') return false;
    return !translationCache.has(`${direction}:${text}`);
  });
  
  if (uncachedTexts.length === 0) {
    console.log('[TranslationService] All texts already cached');
    return;
  }
  
  console.log(`[TranslationService] Preloading ${uncachedTexts.length} translations`);
  await batchTranslate(uncachedTexts, targetLang);
};

/**
 * Populate cache with known translations (e.g. from backend)
 * This allows "instant" switching if the data is already in the API response
 */
export const populateTranslationCache = (text, translation, direction = 'en-ar') => {
  if (!text || !translation) return;
  const cacheKey = `${direction}:${text}`;
  
  if (!translationCache.has(cacheKey)) {
    translationCache.set(cacheKey, translation);
    // Persist if it's a new entry
    if (typeof window !== 'undefined' && window.requestIdleCallback) {
      window.requestIdleCallback(() => savePersistentTranslation(cacheKey, translation));
    } else {
      savePersistentTranslation(cacheKey, translation);
    }
  }
};

/**
 * Warmup the translation API (pings health endpoint)
 * This ensures the model is "hot" and ready to respond quickly.
 */
export const warmup = async () => {
  console.log('[TranslationService] Warming up model...');
  try {
    // One throwaway string, sent the moment the shopper picks Arabic.
    //
    // The server's fallback has to shake hands with Bing before it can
    // translate anything, and that handshake takes several seconds. Doing it
    // here means it happens while the page is still laying out, instead of in
    // front of the first batch of real content. It is one request, it is
    // cached server-side for everyone after, and if it fails nothing is lost.
    await fetch(`${TRANSLATION_API_URL}/api/translate/en-ar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Welcome' }),
    });
  } catch (err) {
    // Ignore errors
  }
};

/**
 * Get translation from cache only (no API call)
 * @param {string} text - Text to look up
 * @param {string} direction - Translation direction ('en-ar' or 'ar-en')
 * @returns {string|null} - Cached translation or null
 */
export const getCachedTranslation = (text, direction = 'en-ar') => {
  const cacheKey = `${direction}:${text}`;
  return translationCache.has(cacheKey) ? translationCache.get(cacheKey) : null;
};

/**
 * Check if translation service is healthy
 * @returns {Promise<boolean>} - True if service is available
 */
export const checkHealth = async () => {
  try {
    const response = await fetch(`${TRANSLATION_API_URL}/health`);
    return response.ok;
  } catch (error) {
    return false;
  }
};

export default {
  translateToArabic,
  translateToEnglish,
  batchTranslate,
  clearTranslationCache,
  getCacheStats,
  checkHealth,
  preloadTranslations,
  getCachedTranslation,
  populateTranslationCache,
  warmup,
};
