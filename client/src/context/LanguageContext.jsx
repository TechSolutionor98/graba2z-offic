"use client"

import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { 
  translateToArabic, 
  translateToEnglish, 
  getCachedTranslation,
  preloadTranslations,
  warmup,
  populateTranslationCache
} from "../LanguageModel/translationService"
import { uiDictionary } from "../LanguageModel/uiDictionary"
import { normalizeTranslationLookupKey } from "../constants/staticPagePaths"

// Supported languages
export const LANGUAGES = {
  EN: {
    code: "en",
    name: "English",
    nativeName: "English",
    dir: "ltr",
    urlPrefix: "ae-en",
  },
  AR: {
    code: "ar",
    name: "Arabic",
    nativeName: "العربية",
    dir: "rtl",
    urlPrefix: "ae-ar",
  },
}

// Default language
const DEFAULT_LANGUAGE = LANGUAGES.EN

// Create context
const LanguageContext = createContext(null)

// Language provider component
export const LanguageProvider = ({ children }) => {
  const [currentLanguage, setCurrentLanguage] = useState(() => {
    // Check localStorage first for persisted language preference
    const savedLang = localStorage.getItem("preferred-language")
    if (savedLang === "ar") {
      return LANGUAGES.AR
    }
    return DEFAULT_LANGUAGE
  })
  const [isLoading, setIsLoading] = useState(false)
  const [staticPageTranslationState, setStaticPageTranslationState] = useState({
    pageKey: null,
    routePath: "",
    map: {},
  })
  const location = useLocation()
  const navigate = useNavigate()

  // Detect language & country from URL on initial load and route changes
  useEffect(() => {
    const path = location.pathname
    const search = location.search || ""
    const hash = location.hash || ""

    // Skip language prefix logic for root path, admin, super admin, country
    // selector and blog routes.
    //
    // Blogs are deliberately country- and language-neutral: one post, one URL.
    // Letting this effect run on /blogs would rewrite it to /ae-en/blogs/... on
    // the very first render, which is the prefix we are trying to get rid of.
    if (path === "/" ||
        path.startsWith("/admin") || 
        path.startsWith("/grabiansadmin") ||
        path.startsWith("/superadmin") ||
        path.startsWith("/grabiansuperadmin") ||
        path.startsWith("/select-country") ||
        path === "/blogs" ||
        path.startsWith("/blogs/")) {
      return
    }

    // Match any country-language prefix e.g. /sa-en, /sa-ar, /qa-en, /om-ar, /ae-en, /kw-en, /eg-ar
    const match = path.match(/^\/([a-z]{2})-(en|ar)(\/|$)/i)
    if (match) {
      const countryCode = match[1].toUpperCase()
      const langCode = match[2].toLowerCase()

      // Sync selected country in localStorage and dispatch event for CurrencyContext
      const currentStoredCountry = localStorage.getItem("selected-country-code")
      if (currentStoredCountry !== countryCode) {
        localStorage.setItem("selected-country-code", countryCode)
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("country-changed", { detail: countryCode }))
        }
      }

      if (langCode === "ar") {
        setCurrentLanguage(LANGUAGES.AR)
        localStorage.setItem("preferred-language", "ar")
        document.documentElement.setAttribute("dir", "rtl")
        document.documentElement.setAttribute("lang", "ar")
        document.body.setAttribute("dir", "rtl")
      } else {
        setCurrentLanguage(LANGUAGES.EN)
        localStorage.setItem("preferred-language", "en")
        document.documentElement.setAttribute("dir", "ltr")
        document.documentElement.setAttribute("lang", "en")
        document.body.setAttribute("dir", "ltr")
      }
    } else {
      // For paths without language prefix, redirect based on saved preference or default to English
      const savedLang = localStorage.getItem("preferred-language")
      const selectedCountry = (localStorage.getItem("selected-country-code") || "AE").toLowerCase()
      const langPrefix = savedLang === "ar" ? `${selectedCountry}-ar` : `${selectedCountry}-en`
      const targetPath = `/${langPrefix}${path === "/" ? "" : path}`
      // Carry router state across the rewrite. Dropping it here used to lose the
      // "where did you come from" hint that the login page relies on.
      navigate(`${targetPath}${search}${hash}`, { replace: true, state: location.state })
    }
  }, [location.pathname, location.search, location.hash, location.state, navigate])

  // Apply direction and lang attributes whenever language changes
  useEffect(() => {
    localStorage.setItem("preferred-language", currentLanguage.code)
    document.documentElement.setAttribute("dir", currentLanguage.dir)
    document.documentElement.setAttribute("lang", currentLanguage.code)
    document.body.setAttribute("dir", currentLanguage.dir)

    // Also apply direction to main content containers
    const mainContent = document.getElementById("root")
    if (mainContent) {
      mainContent.setAttribute("dir", currentLanguage.dir)
    }
  }, [currentLanguage])

  // Optimize performance: Pre-fill translation cache with UI dictionary
  // and warmup the translation model in the background
  useEffect(() => {
    const initializeLanguageLogic = async () => {
      // 1. Immediately populate cache with UI Dictionary (Priority 1)
      // This happens instantly and ensures common UI elements switch instantly
      Object.entries(uiDictionary).forEach(([text, translation]) => {
        populateTranslationCache(text, translation, 'en-ar');
      });
      
      // 2. Background warmup for the local translation model (Priority 2)
      // We don't wait for this to finish, but it makes first dynamic translation faster
      // and warms up the server-side model if needed
      if (currentLanguage.code === 'ar') {
        // Only warmup if we are currently in Arabic or might switch to it
        // We defer this slightly to not block initial page interactivity
        setTimeout(() => {
          warmup().catch(err => console.debug("Model warmup ignored (likely already running or unavailable)"));
        }, 2000);
      }
    };

    initializeLanguageLogic();
  }, [currentLanguage.code])

  // Get the path without language prefix (supports /ae-en, /sa-en, /qa-ar, /om-en, etc.)
  const getPathWithoutLangPrefix = useCallback((path) => {
    const prefixMatch = path.match(/^\/([a-z]{2}-(en|ar))(\/|$)/i)
    if (prefixMatch) {
      const fullPrefix = prefixMatch[1]
      const clean = path.replace(new RegExp(`^\\/${fullPrefix}`), "")
      return clean || "/"
    }
    return path
  }, [])

  // Get the full path with language prefix
  const getLocalizedPath = useCallback((path, lang = currentLanguage) => {
    const cleanPath = getPathWithoutLangPrefix(path)
    const normalizedPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`

    // Exempt admin, superadmin and blog routes from language prefixing.
    // Blogs have one URL each, shared by every country and both languages.
    if (
      normalizedPath.startsWith('/admin') ||
      normalizedPath.startsWith('/grabiansadmin') ||
      normalizedPath.startsWith('/superadmin') ||
      normalizedPath.startsWith('/grabiansuperadmin') ||
      normalizedPath === '/blogs' ||
      normalizedPath.startsWith('/blogs/')
    ) {
      return normalizedPath
    }

    const selectedCountry = (localStorage.getItem("selected-country-code") || "AE").toLowerCase()
    const prefix = `/${selectedCountry}-${lang.code}`

    if (cleanPath === "/" || cleanPath === "") {
      return prefix
    }

    return `${prefix}${normalizedPath}`
  }, [currentLanguage, getPathWithoutLangPrefix])

  // Switch language function
  const switchLanguage = useCallback((langCode) => {
    const newLang = langCode === "ar" ? LANGUAGES.AR : LANGUAGES.EN
    setCurrentLanguage(newLang)

    // Get the current path and switch to the new language
    const currentPath = location.pathname
    const cleanPath = getPathWithoutLangPrefix(currentPath)
    const newPath = getLocalizedPath(cleanPath, newLang)
    const search = location.search || ""
    const hash = location.hash || ""
    const destination = `${newPath}${search}${hash}`

    console.log(`[Language Switch] ${currentPath} -> ${destination} (lang: ${langCode})`)

    // Navigate to the new language path
    navigate(destination, { replace: true })
  }, [getPathWithoutLangPrefix, getLocalizedPath, location.pathname, location.search, location.hash, navigate])

  const setStaticPageTranslations = useCallback((payload) => {
    setStaticPageTranslationState({
      pageKey: payload?.pageKey || null,
      routePath: payload?.routePath || "",
      map: payload?.map || {},
    })
  }, [])

  const clearStaticPageTranslations = useCallback(() => {
    setStaticPageTranslationState({
      pageKey: null,
      routePath: "",
      map: {},
    })
  }, [])

  const getStaticPageTranslation = useCallback((sourceText) => {
    if (currentLanguage.code !== "ar" || !sourceText) return null

    const rawKey = String(sourceText)
    const normalizedKey = normalizeTranslationLookupKey(rawKey)
    const map = staticPageTranslationState?.map || {}

    return map[rawKey] || (normalizedKey ? map[normalizedKey] : null) || null
  }, [currentLanguage.code, staticPageTranslationState])

  // Translate text function using Helsinki-NLP model (uses batched queue internally)
  const translate = useCallback(async (text, targetLang = currentLanguage.code) => {
    if (!text) return text

    // Check local cache first (from translationService)
    const direction = targetLang === 'ar' ? 'en-ar' : 'ar-en';
    const cached = getCachedTranslation(text, direction);
    if (cached) {
      return cached;
    }

    try {
      if (targetLang === "ar") {
        return await translateToArabic(text)
      }
      return await translateToEnglish(text)
    } catch (error) {
      console.error("Translation error:", error)
      return text
    }
  }, [currentLanguage.code])

  // Batch translate function - optimized to use preloadTranslations
  const translateBatch = useCallback(async (texts, targetLang = currentLanguage.code) => {
    if (!texts || texts.length === 0) return [];
    
    // Use preloadTranslations which batches efficiently
    await preloadTranslations(texts, targetLang);
    
    // All texts should now be cached, retrieve them
    const direction = targetLang === 'ar' ? 'en-ar' : 'ar-en';
    return texts.map(text => getCachedTranslation(text, direction) || text);
  }, [currentLanguage.code])

  const value = {
    currentLanguage,
    setCurrentLanguage,
    switchLanguage,
    translate,
    translateBatch,
    isLoading,
    isRTL: currentLanguage.dir === "rtl",
    isArabic: currentLanguage.code === "ar",
    isEnglish: currentLanguage.code === "en",
    getLocalizedPath,
    getPathWithoutLangPrefix,
    staticPageTranslationState,
    setStaticPageTranslations,
    clearStaticPageTranslations,
    getStaticPageTranslation,
    languages: LANGUAGES,
  }

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

// Custom hook to use language context
export const useLanguage = () => {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider")
  }
  return context
}

export default LanguageContext
