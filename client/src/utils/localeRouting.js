export const REDIRECT_LOCALE_PARAM = "__locale"

// Hosting redirects pass the original locale through this parameter before
// the app removes it from the final URL.
export const resolveUrlLocale = (pathname, search = "") => {
  const redirectedLocale = new URLSearchParams(search).get(REDIRECT_LOCALE_PARAM)
  const redirectedMatch = redirectedLocale?.match(/^([a-z]{2})-(en|ar)$/i)
  const pathMatch = String(pathname || "")
    .replace(/\/+/g, "/")
    .match(/^\/([a-z]{2})-(en|ar)(?=\/|$)/i)
  const match = redirectedMatch || pathMatch

  if (!match) return null

  return {
    countryCode: match[1].toUpperCase(),
    languageCode: match[2].toLowerCase(),
    isRedirected: Boolean(redirectedMatch),
  }
}
