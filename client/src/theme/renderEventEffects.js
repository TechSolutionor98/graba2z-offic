import { DEFAULT_EVENT_EFFECTS, EVENT_PRESETS, effectLayerError, eventIsActive, eventPageAllowed, localEventLink, primaryEffect, safeEventImage } from "./eventEffects.mjs"
import giftImage from "./event-gifts.png"
import lanternArt from "./event-lantern.svg?raw"
import eventStyles from "./eventEffects.css?inline"
import { getFullImageUrl } from "../utils/imageUtils"

const dismissalKey = "grabatoz-dismissed-event-card"
const legacyDismissalKey = "grabatoz-dismissed-event"
const element = (tag, className, text) => {
  const el = document.createElement(tag)
  el.className = className
  if (text) el.textContent = text
  return el
}
function image(src, fallback = giftImage) {
  const img = element("img", "")
  img.alt = ""
  img.decoding = "async"
  img.draggable = false
  img.src = safeEventImage(src) && src ? getFullImageUrl(src) : fallback
  img.onerror = () => { img.onerror = null; img.src = fallback }
  return img
}
function addParticles(root, settings, compact, accent) {
  const layers = [settings.animation !== "none" ? primaryEffect(settings) : null, ...(Array.isArray(settings.layers) ? settings.layers : [])].filter((layer) => layer && !effectLayerError(layer))
  if (!layers.length) return
  const particles = element("div", "grab-event-particles")
  particles.setAttribute("aria-hidden", "true")
  // Definitions are reusable without a fixed catalog. Playback shares a device budget.
  const total = layers.reduce((sum, layer) => sum + layer.density, 0)
  const count = Math.min(compact ? 24 : 72, total)
  let layerIndex = 0
  let layerEnd = layers[0].density
  for (let i = 0; i < count; i++) {
    const position = Math.floor(i * total / count)
    while (position >= layerEnd) layerEnd += layers[++layerIndex].density
    const layer = layers[layerIndex]
    const particle = element("span", "grab-event-particle grab-event-" + layer.type)
    if (layer.type === "image" || layer.type === "gifts") particle.append(image(layer.type === "gifts" ? giftImage : layer.imageUrl))
    else if (["sparkles", "hearts", "emoji"].includes(layer.type)) particle.textContent = layer.type === "emoji" ? layer.emoji : layer.type === "hearts" ? "♥" : "✦"
    const small = ["snow", "confetti"].includes(layer.type)
    const size = layer.size * (.7 + (i % 4) * .1) / (small ? (layer.type === "snow" ? 5 : 3) : 1)
    particle.style.left = ((i * 47 + 13) % 120) + "%"
    particle.style.setProperty("--event-duration", (layer.speed + (i % 5) * .7) + "s")
    particle.style.setProperty("--event-delay", (-i * 1.7) + "s")
    particle.style.setProperty("--event-size", size + "px")
    particle.style.setProperty("--event-drift", (layer.direction === "left" ? -260 : layer.direction === "right" ? 260 : 0) + "px")
    particle.style.setProperty("--event-start", layer.direction === "up" ? "var(--event-fall)" : "-90px")
    particle.style.setProperty("--event-end", layer.direction === "up" ? "-90px" : "var(--event-fall)")
    particle.style.setProperty("--event-particle-color", layer.type === "confetti" ? [layer.color, settings.color || EVENT_PRESETS[settings.preset]?.color, accent][i % 3] : layer.color)
    particles.append(particle)
  }
  root.append(particles)
}

// Shared by storefront, country landing and preview. Authored text never enters HTML.
export function mountEventEffects(container, incoming, { pathname = "/", arabic = false, preview = false, mobile = false } = {}) {
  const settings = { ...DEFAULT_EVENT_EFFECTS, ...incoming }
  const preset = EVENT_PRESETS[settings.preset] || EVENT_PRESETS.winter
  // Library edits must not reintroduce a card a shopper already dismissed.
  const { savedEvents, ...activeSettings } = settings
  const campaign = JSON.stringify(activeSettings)
  const media = window.matchMedia("(max-width: 639px)")
  let cardDismissed = false
  let root = null
  let state = ""
  if (!preview) {
    try {
      cardDismissed = sessionStorage.getItem(dismissalKey) === campaign
      // Migrate the old full-overlay dismissal to a card-only dismissal so
      // shoppers who closed the old modal keep their preference while snow
      // and other background effects can continue to render.
      if (!cardDismissed && sessionStorage.getItem(legacyDismissalKey) === campaign) {
        cardDismissed = true
        sessionStorage.setItem(dismissalKey, campaign)
        sessionStorage.removeItem(legacyDismissalKey)
      }
    } catch { /* Storage is optional. */ }
  }
  const pause = () => { if (root) root.classList.toggle("grab-event-paused", document.hidden) }
  function render() {
    const compact = preview ? mobile : media.matches
    const active = preview || (eventIsActive(settings) && eventPageAllowed(pathname, settings.scope))
    // Enabled event effects stay visible at every viewport size. Compact mode
    // only changes the card and particle budget below, so a stale or disabled
    // legacy mobile flag cannot remove the whole seasonal layer on phones.
    const visible = active
    const hasParticleContent = settings.animation !== "none" || (Array.isArray(settings.layers) && settings.layers.length > 0)
    const hasCardContent = settings.showDecoration || settings.showOffer
    const cardVisible = visible && !cardDismissed && (hasCardContent || hasParticleContent)
    const rootVisible = visible && (cardVisible || hasParticleContent)
    const next = String(rootVisible) + String(compact)

    if (!rootVisible) {
      if (state !== next || root) {
        state = next
        root?.remove()
        root = null
      }
      return
    }

    // Keep the particle root mounted when only the gift/offer card is closed.
    // Rebuilding the root here would restart and briefly remove the snow layer.
    if (!root || state !== next) {
      state = next
      root?.remove()
      root = element("div", "grab-event-root" + (preview ? " grab-event-preview" : "") + (compact ? " grab-event-compact" : ""))
      root.style.setProperty("--event-color", settings.color || preset.color)
      root.style.setProperty("--event-accent", settings.accent || preset.accent)
      root.dir = arabic ? "rtl" : "ltr"
      root.append(element("style", "", eventStyles))
      addParticles(root, settings, compact, settings.accent || preset.accent)
      container.append(root)
    }

    const existingCard = root.querySelector(".grab-event-card")
    if (cardVisible && !existingCard) {
      const card = element("aside", "grab-event-card" + (settings.showOffer ? " grab-event-has-offer" : ""))
      const decorationScale = settings.decorationSize / DEFAULT_EVENT_EFFECTS.decorationSize
      card.style.setProperty("--event-card-scale", (decorationScale * (preview ? 0.85 : 1)).toFixed(3))
      card.setAttribute("aria-label", arabic ? "عروض الموسم" : "Seasonal event")
      if (settings.showDecoration) {
        const artSize = Math.round(settings.decorationSize * (compact ? 0.58 : 1))
        const art = element("div", "grab-event-art grab-event-entrance-" + settings.entrance)
        art.style.width = artSize + "px"
        art.setAttribute("aria-hidden", "true")
        const artwork = settings.artwork === "preset" ? preset.artwork : settings.artwork
        if (artwork === "lantern") art.innerHTML = lanternArt // Bundled static SVG only.
        else if (artwork === "custom") art.append(image(settings.artworkUrl))
        else {
          art.classList.add("grab-event-gift-bundle")
          art.style.height = Math.round(artSize * 0.81) + "px"
          for (const position of ["back", "front", "small"]) {
            const gift = image(giftImage)
            gift.className = "grab-event-gift grab-event-gift-" + position
            art.append(gift)
          }
        }
        card.append(art)
      }
      if (settings.showOffer) {
        const copy = element("div", "grab-event-copy")
        copy.append(element("h2", "grab-event-title", arabic ? settings.titleAr || settings.title : settings.title))
        copy.append(element("p", "grab-event-message", arabic ? settings.messageAr || settings.message : settings.message))
        const link = element("a", "grab-event-link", arabic ? settings.buttonTextAr || settings.buttonText : settings.buttonText)
        link.href = localEventLink(settings.link, pathname)
        if (preview) link.onclick = (event) => event.preventDefault()
        copy.append(link)
        card.append(copy)
      }
      const close = element("button", "grab-event-close", hasCardContent ? "×" : (arabic ? "إخفاء التأثيرات" : "Hide effects"))
      close.type = "button"
      close.setAttribute("aria-label", hasCardContent ? (arabic ? "إخفاء العرض الموسمي" : "Dismiss seasonal offer") : (arabic ? "إخفاء التأثيرات الموسمية" : "Hide seasonal effects"))
      close.onclick = () => {
        if (preview) return
        cardDismissed = true
        try { sessionStorage.setItem(dismissalKey, campaign) } catch { /* Storage is optional. */ }
        card.remove()
        render()
      }
      if (!hasCardContent) card.classList.add("grab-event-controls-only")
      card.append(close)
      root.append(card)
    } else if (!cardVisible && existingCard) {
      existingCard.remove()
    }
    pause()
  }
  render()
  const timer = preview ? null : window.setInterval(render, 1000)
  media.addEventListener("change", render)
  document.addEventListener("visibilitychange", pause)
  return () => {
    if (timer) window.clearInterval(timer)
    media.removeEventListener("change", render)
    document.removeEventListener("visibilitychange", pause)
    root?.remove()
  }
}

