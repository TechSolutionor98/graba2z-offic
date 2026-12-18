export const EVENT_PRESETS = {
  winter: { label: "Winter", animation: "snow", title: "Winter offers", titleAr: "عروض الشتاء", message: "A little winter magic. Explore this season’s offers.", messageAr: "أجواء شتوية مميزة. اكتشف عروض هذا الموسم.", color: "#174963", accent: "#baddea", artwork: "gifts" },
  christmas: { label: "Christmas", animation: "snow", title: "Christmas gifts & offers", titleAr: "هدايا وعروض الكريسماس", message: "Find something special for everyone on your list.", messageAr: "اعثر على هدية مميزة لكل من تحب.", color: "#822b35", accent: "#f1ce87", artwork: "gifts" },
  newyear: { label: "New Year", animation: "confetti", title: "A fresh year of offers", titleAr: "عام جديد من العروض", message: "Start the year with your next favourite find.", messageAr: "ابدأ العام باكتشاف منتجاتك المفضلة.", color: "#252745", accent: "#edce8f", artwork: "gifts" },
  ramadan: { label: "Ramadan", animation: "sparkles", title: "Ramadan offers", titleAr: "عروض رمضان", message: "Thoughtful finds for a special month.", messageAr: "اختيارات مميزة لشهر مميز.", color: "#194b44", accent: "#edd095", artwork: "lantern" },
  eid: { label: "Eid", animation: "sparkles", title: "Eid gifts & offers", titleAr: "هدايا وعروض العيد", message: "Celebrate together with gifts they’ll love.", messageAr: "احتفلوا معاً بهدايا يحبونها.", color: "#55346b", accent: "#f0d091", artwork: "lantern" },
  sale: { label: "Sale event", animation: "confetti", title: "Discover our latest offers", titleAr: "اكتشف أحدث عروضنا", message: "Your next great find is waiting.", messageAr: "منتجك المفضل التالي بانتظارك.", color: "#34551c", accent: "#d8edac", artwork: "gifts" },
  custom: { label: "Custom event", animation: "sparkles", title: "Celebrate with us", titleAr: "احتفل معنا", message: "Discover something special for the occasion.", messageAr: "اكتشف عروضاً مميزة لهذه المناسبة.", color: "#614196", accent: "#f1ce87", artwork: "gifts" },
}

export const EFFECT_TYPES = { snow: "Snow", confetti: "Confetti", sparkles: "Golden stars", gifts: "3D gifts", hearts: "Hearts", petals: "Petals", bubbles: "Bubbles", emoji: "Custom emoji", image: "Custom image" }
export const EFFECT_DIRECTIONS = { left: "Down and left", right: "Down and right", down: "Straight down", up: "Floating up" }
const id = () => globalThis.crypto?.randomUUID?.() || `event-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
export const createEffectLayer = (type = "sparkles") => ({ id: id(), type, direction: "left", density: 14, size: type === "gifts" ? 34 : 20, speed: 14, color: "#d8b15e", emoji: "✨", imageUrl: "" })

// Keep in sync with server/models/eventEffectsSchema.js.
export const DEFAULT_EVENT_EFFECTS = {
  enabled: false, preset: "winter", animation: "snow", intensity: "light",
  showDecoration: true, showOffer: true, showOnMobile: true, scope: "all",
  title: EVENT_PRESETS.winter.title, titleAr: EVENT_PRESETS.winter.titleAr,
  message: EVENT_PRESETS.winter.message, messageAr: EVENT_PRESETS.winter.messageAr,
  buttonText: "Explore offers", buttonTextAr: "اكتشف العروض",
  link: "/offers/special-offers", startsAt: "", endsAt: "",
  name: "Winter event", activeEventId: "", savedEvents: [],
  color: "", accent: "", artwork: "preset", artworkUrl: "", entrance: "drop-left",
  direction: "left", speed: 14, particleSize: 28, particleEmoji: "✨", particleImageUrl: "", layers: [],
  decorationSize: 160,
}

export const safeEventLink = (value) => typeof value === "string" && /^\/(?!\/)/.test(value) && !/[\\\s\u0000-\u001f]/.test(value)

export function safeEventImage(value) {
  if (value === "") return true
  if (typeof value !== "string" || value.length > 2048 || /[\\\s\u0000-\u001f]/.test(value)) return false
  if (/^\/(?!\/)/.test(value)) return true
  try {
    const url = new URL(value)
    return ["https:", "http:"].includes(url.protocol) && !!url.hostname && !url.username && !url.password
  } catch { return false }
}

const validColor = (v) => typeof v === "string" && /^#[a-f\d]{6}$/i.test(v)
const inRange = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
export function effectLayerError(layer) {
  if (!layer || !Object.hasOwn(EFFECT_TYPES, layer.type)) return "Choose a supported effect."
  if (!Object.hasOwn(EFFECT_DIRECTIONS, layer.direction)) return "Choose a valid effect direction."
  if (!Number.isInteger(layer.density) || !inRange(layer.density, 1, 40) || !inRange(layer.size, 8, 80) || !inRange(layer.speed, 5, 40)) return "Use a density of 1–40, size of 8–80 and duration of 5–40 seconds."
  if (!validColor(layer.color)) return "Choose a valid effect color."
  if (typeof layer.emoji !== "string" || layer.emoji.length > 32 || (layer.type === "emoji" && !layer.emoji.trim())) return "Add an emoji of up to 32 characters."
  if (!safeEventImage(layer.imageUrl) || (layer.type === "image" && !layer.imageUrl)) return "Upload an image or use an HTTP(S) image URL for the effect."
  return ""
}

export function eventConfigError(settings) {
  if (!Object.hasOwn(EVENT_PRESETS, settings.preset) || !["none", ...Object.keys(EFFECT_TYPES)].includes(settings.animation)) return "Choose a supported occasion and effect."
  if (!["light", "medium"].includes(settings.intensity) || !["all", "home"].includes(settings.scope)) return "Choose a valid density and page selection."
  if (!["preset", "gifts", "lantern", "custom"].includes(settings.artwork) || !["drop-left", "float", "none"].includes(settings.entrance)) return "Choose valid artwork and entrance settings."
  if (!Number.isInteger(settings.decorationSize) || !inRange(settings.decorationSize, 80, 260)) return "Set the decoration size between 80 and 260 pixels."
  for (const [key, max] of [["name", 80], ["title", 80], ["titleAr", 80], ["message", 180], ["messageAr", 180], ["buttonText", 40], ["buttonTextAr", 40]])
    if (typeof settings[key] !== "string" || settings[key].length > max) return `Keep ${key} within ${max} characters.`
  if (!settings.name.trim()) return "Add an event name."
  if ((settings.color && !validColor(settings.color)) || (settings.accent && !validColor(settings.accent))) return "Choose valid event colors."
  if (!safeEventImage(settings.artworkUrl) || (settings.showDecoration && settings.artwork === "custom" && !settings.artworkUrl)) return "Upload an image or use an HTTP(S) image URL for the decoration."
  const primaryError = effectLayerError(primaryEffect(settings))
  if (primaryError) return primaryError
  if (!Array.isArray(settings.layers)) return "Choose valid effect layers."
  const layerIds = new Set()
  for (const layer of settings.layers) {
    if (!layer || typeof layer.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(layer.id) || layerIds.has(layer.id)) return "Effect layers must have unique identifiers."
    layerIds.add(layer.id)
    const error = effectLayerError(layer)
    if (error) return error
  }
  if (settings.showOffer && (!settings.title?.trim() || !settings.buttonText?.trim()))
    return "Add an offer title and button text."
  if (settings.showOffer && !safeEventLink(settings.link))
    return "Use a website path for the offer link, such as /offers/special-offers."
  const start = settings.startsAt ? Date.parse(settings.startsAt) : null
  const end = settings.endsAt ? Date.parse(settings.endsAt) : null
  if ((start !== null && !Number.isFinite(start)) || (end !== null && !Number.isFinite(end)))
    return "Choose valid event dates."
  if (start !== null && end !== null && end <= start)
    return "The event end must be after its start."
  return ""
}

export function eventSettingsError(incoming) {
  const settings = { ...DEFAULT_EVENT_EFFECTS, ...incoming }
  const error = eventConfigError(settings)
  if (error) return error
  if (!Array.isArray(settings.savedEvents)) return "Choose a valid event library."
  const ids = new Set()
  for (const saved of settings.savedEvents) {
    if (!saved || typeof saved.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(saved.id) || ids.has(saved.id)) return "Saved events must have unique identifiers."
    ids.add(saved.id)
    const savedError = eventConfigError({ ...DEFAULT_EVENT_EFFECTS, ...saved })
    if (savedError) return `${saved.name || "Saved event"} — ${savedError}`
  }
  if (settings.activeEventId && !ids.has(settings.activeEventId)) return "Choose an existing event from the library."
  return ""
}

export function primaryEffect(settings) {
  return { type: settings.animation === "none" ? "snow" : settings.animation, direction: settings.direction, density: settings.intensity === "medium" ? 40 : 22, size: settings.particleSize, speed: settings.speed, color: settings.accent || EVENT_PRESETS[settings.preset]?.accent || "#d8b15e", emoji: settings.particleEmoji, imageUrl: settings.particleImageUrl }
}

function definition(settings) {
  const { enabled, savedEvents, activeEventId, ...config } = settings
  return structuredClone(config)
}

// The active configuration stays flat so older themes and API clients keep working.
export function updateEventSettings(incoming, patch) {
  const settings = { ...DEFAULT_EVENT_EFFECTS, ...incoming, ...patch }
  settings.savedEvents = settings.savedEvents.map((saved) => saved.id === settings.activeEventId ? { ...definition(settings), id: saved.id } : saved)
  return settings
}

export function selectSavedEvent(incoming, eventId) {
  const settings = updateEventSettings(incoming, {})
  const selected = settings.savedEvents.find((saved) => saved.id === eventId)
  if (!selected) return settings
  const { id: savedId, ...config } = selected
  return { ...settings, ...structuredClone(config), activeEventId: savedId }
}

export function addSavedEvent(incoming, duplicate = false) {
  const settings = updateEventSettings(incoming, {})
  // Preserve the previously published event when creating the first library entry.
  if (!settings.activeEventId) {
    const original = { ...definition(settings), id: id() }
    settings.savedEvents = [...settings.savedEvents, original]
    settings.activeEventId = original.id
  }
  const config = duplicate ? definition(settings) : definition({ ...DEFAULT_EVENT_EFFECTS, preset: "custom", animation: "sparkles", ...Object.fromEntries(["title", "titleAr", "message", "messageAr"].map((key) => [key, EVENT_PRESETS.custom[key]])) })
  config.name = duplicate ? `${settings.name.slice(0, 70)} copy` : `Custom event ${settings.savedEvents.filter((saved) => saved.preset === "custom").length + 1}`
  const saved = { ...config, id: id() }
  return { ...settings, ...config, activeEventId: saved.id, savedEvents: [...settings.savedEvents, saved] }
}

export function deleteSavedEvent(incoming) {
  const settings = { ...DEFAULT_EVENT_EFFECTS, ...incoming }
  if (!settings.activeEventId) return settings
  const index = settings.savedEvents.findIndex((saved) => saved.id === settings.activeEventId)
  const savedEvents = settings.savedEvents.filter((saved) => saved.id !== settings.activeEventId)
  const next = { ...settings, activeEventId: "", savedEvents }
  return savedEvents.length ? selectSavedEvent(next, savedEvents[Math.min(index, savedEvents.length - 1)].id) : { ...DEFAULT_EVENT_EFFECTS, savedEvents: [], layers: [] }
}

export function eventIsActive(settings, now = Date.now()) {
  if (!settings?.enabled || eventConfigError({ ...DEFAULT_EVENT_EFFECTS, ...settings })) return false
  return (!settings.startsAt || now >= Date.parse(settings.startsAt)) &&
    (!settings.endsAt || now < Date.parse(settings.endsAt))
}

export function eventPageAllowed(pathname, scope = "all") {
  const path = String(pathname || "/").replace(/^\/[a-z]{2}-(?:en|ar)(?=\/|$)/i, "") || "/"
  if (["/", "/index.html", "/select-country"].includes(path)) return true
  if (scope === "home") return false
  return /^\/(?:shop|product|product-category|offers|gaming-zone|blogs)(?:\/|$)/i.test(path)
}

export function localEventLink(link, pathname) {
  if (!safeEventLink(link)) return "/offers/special-offers"
  if (/^\/[a-z]{2}-(?:en|ar)(?=\/|$)/i.test(link)) return link
  const locale = pathname.match(/^\/[a-z]{2}-(?:en|ar)(?=\/|$)/i)?.[0]
  return locale ? locale + link : link
}
