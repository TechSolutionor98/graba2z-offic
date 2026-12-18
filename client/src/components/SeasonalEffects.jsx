import { useEffect, useRef, useState } from "react"
import { useLocation } from "react-router-dom"
import { useTheme } from "../context/ThemeContext"
import { useLanguage } from "../context/LanguageContext"
import { mountEventEffects } from "../theme/renderEventEffects"

export function EventEffectsPreview({ settings, mobile = false, arabic = false }) {
  const ref = useRef(null)
  const [replay, setReplay] = useState(0)
  useEffect(() => mountEventEffects(ref.current, settings, { preview: true, mobile, arabic }), [settings, mobile, arabic, replay])
  return <><button type="button" className="absolute right-3 top-3 z-[3] rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" onClick={() => setReplay((value) => value + 1)}>Replay animation</button><div ref={ref} /></>
}

export default function SeasonalEffects() {
  const { theme, loading } = useTheme()
  const { pathname } = useLocation()
  const { isArabic } = useLanguage()
  useEffect(() => {
    if (loading || theme.enabled === false || !theme.eventEffects?.enabled) return
    return mountEventEffects(document.body, theme.eventEffects, { pathname, arabic: isArabic })
  }, [theme, loading, pathname, isArabic])
  return null
}
