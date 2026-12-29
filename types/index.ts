export interface Song {
  id: string
  provider: "youtube" | "soundcloud"
  /** Solo en canciones de YouTube. */
  youtubeId: string | null
  /** Solo en canciones de SoundCloud. */
  soundcloudUrl: string | null
  title: string
  channel: string
  thumbnail: string
  durationSec: number | null
}

/** Un usuario con rol streamer: el dueño de una cola. */
export interface Streamer {
  id: string
  username: string
}

export interface QueueItem {
  id: string
  position: number
  requesterName: string | null
  addedById: string | null
  songId: string
  song: Song
  addedBy: { id: string; username: string } | null
}

export interface HistoryItem {
  id: string
  requesterName: string | null
  addedByName: string | null
  song: Song
  playedAt: string
}

export interface YoutubeResult {
  youtubeId: string
  title: string
  channel: string
  thumbnail: string
  durationSec: number | null
}

/** Pista de SoundCloud resuelta desde un enlace. No tiene duración hasta cargarse. */
export interface SoundcloudResult {
  provider: "soundcloud"
  soundcloudUrl: string
  title: string
  channel: string
  thumbnail: string
  durationSec: null
}

/** Un resultado que se puede añadir a la cola, sea de YouTube o de SoundCloud. */
export type TrackResult = YoutubeResult | SoundcloudResult

/** Clave estable de un resultado, para listas de React. */
export function trackKey(track: TrackResult): string {
  return "soundcloudUrl" in track ? track.soundcloudUrl : track.youtubeId
}

/** Cuerpo de `POST /api/queue` que identifica a la pista. */
export function trackRequestBody(track: TrackResult): { youtubeId: string } | { soundcloudUrl: string } {
  return "soundcloudUrl" in track
    ? { soundcloudUrl: track.soundcloudUrl }
    : { youtubeId: track.youtubeId }
}

export const MAX_QUEUE = 20