// YouTube links come in several shapes (watch, youtu.be, shorts, live, embed)
// and the editor stores only one: the privacy-enhanced embed URL built from the
// video id. Nothing else from the pasted link ever reaches the page.

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
])

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

// "90", "90s", "1m30s", "1h2m3s" -> seconds
const parseStartSeconds = (value) => {
  if (!value) return 0
  const raw = String(value).trim().toLowerCase()
  if (/^\d+$/.test(raw)) return Number(raw)
  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  if (!match || !match[0]) return 0
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
}

/**
 * Reads a YouTube link (or a bare 11-character video id).
 * Returns { videoId, start } or null when it is not a YouTube video.
 */
export const parseYoutubeUrl = (input) => {
  const value = String(input || "").trim()
  if (!value) return null
  if (VIDEO_ID.test(value)) return { videoId: value, start: 0 }

  let url
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  if (!YOUTUBE_HOSTS.has(host)) return null

  const segments = url.pathname.split("/").filter(Boolean)
  let videoId = ""

  if (host === "youtu.be") {
    videoId = segments[0] || ""
  } else if (segments[0] === "watch") {
    videoId = url.searchParams.get("v") || ""
  } else if (["embed", "shorts", "live", "v"].includes(segments[0])) {
    videoId = segments[1] || ""
  }

  if (!VIDEO_ID.test(videoId)) return null

  const start = parseStartSeconds(url.searchParams.get("start") || url.searchParams.get("t"))
  return { videoId, start }
}

export const buildYoutubeEmbedUrl = (videoId, start = 0) => {
  if (!VIDEO_ID.test(String(videoId || ""))) return ""
  const seconds = Math.max(0, Math.floor(Number(start) || 0))
  return `https://www.youtube-nocookie.com/embed/${videoId}${seconds ? `?start=${seconds}` : ""}`
}

export const getYoutubeThumbnailUrl = (videoId) =>
  VIDEO_ID.test(String(videoId || "")) ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : ""
