import config from "./config/config.js"
import { mountEventEffects } from "./theme/renderEventEffects.js"

let cleanup
async function loadEffects() {
  try {
    const response = await fetch(config.API_URL + "/api/theme", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) })
    if (!response.ok) return
    const theme = await response.json()
    cleanup?.()
    if (theme.enabled !== false && theme.eventEffects?.enabled)
      cleanup = mountEventEffects(document.body, theme.eventEffects, { pathname: location.pathname })
  } catch { /* Optional decoration must not delay country selection. */ }
}
loadEffects()
window.addEventListener("pagehide", () => { cleanup?.(); cleanup = null })
window.addEventListener("pageshow", (event) => { if (event.persisted) loadEffects() })
