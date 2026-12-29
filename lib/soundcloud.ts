const SOUNDCLOUD_HOSTS = new Set(["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"])

/** Primer segmento de la ruta que no es el de un artista. */
const RESERVED_SEGMENTS = new Set([
  "discover",
  "charts",
  "search",
  "stations",
  "you",
  "pages",
  "jobs",
  "imprint",
  "settings",
  "messages",
  "notifications",
  "upload",
  "tags",
  "people",
])

/**
 * Devuelve la URL canónica de una pista de SoundCloud (https://soundcloud.com/
 * artista/pista), o null si el enlace no es una pista: perfiles, playlists
 * ("sets") o páginas de la propia web.
 */
export function normalizeSoundcloudUrl(input: string): string | null {
  try {
    const parsed = new URL(input.trim())
    if (!SOUNDCLOUD_HOSTS.has(parsed.hostname)) return null

    const [artist, track, ...rest] = parsed.pathname.split("/").filter(Boolean)
    if (!artist || !track || rest.length > 0) return null
    if (RESERVED_SEGMENTS.has(artist) || track === "sets") return null

    return `https://soundcloud.com/${artist}/${track}`.toLowerCase()
  } catch {
    return null
  }
}

export interface SoundcloudResult {
  soundcloudUrl: string
  title: string
  channel: string
  thumbnail: string
  durationSec: null
}

interface OembedResponse {
  title?: string
  author_name?: string
  thumbnail_url?: string
}

/**
 * Datos de una pista con el oEmbed público de SoundCloud, que no necesita
 * clave de API. No da la duración: el reproductor la lee al cargar la pista.
 * Devuelve null si la pista no existe y lanza error si SoundCloud no responde.
 */
export async function getSoundcloudDetails(input: string): Promise<SoundcloudResult | null> {
  const soundcloudUrl = normalizeSoundcloudUrl(input)
  if (!soundcloudUrl) return null

  const url = new URL("https://soundcloud.com/oembed")
  url.searchParams.set("format", "json")
  url.searchParams.set("url", soundcloudUrl)

  const res = await fetch(url.toString())
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`SoundCloud respondió ${res.status}`)

  const data = (await res.json()) as OembedResponse
  return {
    soundcloudUrl,
    title: data.title ?? "",
    channel: data.author_name ?? "",
    thumbnail: data.thumbnail_url ?? "",
    durationSec: null,
  }
}
