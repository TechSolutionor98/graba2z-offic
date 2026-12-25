// Reverse-geocode a browser location without exposing a third-party API key.
// The browser calls this same-origin endpoint with coordinates; it returns the
// ISO country code and only the supported-country list is used by the app.
export default async function handler(req, res) {
  const lat = Number.parseFloat(req.query.lat)
  const lon = Number.parseFloat(req.query.lon)

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ message: "Valid lat and lon query parameters are required" })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7000)
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse")
    url.searchParams.set("format", "jsonv2")
    url.searchParams.set("lat", String(lat))
    url.searchParams.set("lon", String(lon))
    url.searchParams.set("addressdetails", "1")
    const upstream = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Grabatoz/1.0 (country selection)",
      },
      signal: controller.signal,
    })
    if (!upstream.ok) {
      return res.status(502).json({ message: "Country lookup unavailable" })
    }
    const data = await upstream.json()
    const countryCode = String(data?.address?.country_code || "").toUpperCase()
    if (!countryCode) {
      return res.status(404).json({ message: "Country could not be determined" })
    }
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=86400")
    return res.status(200).json({ countryCode })
  } catch (error) {
    return res.status(502).json({ message: "Country lookup failed" })
  } finally {
    clearTimeout(timeout)
  }
}
