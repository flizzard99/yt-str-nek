/**
 * Widget API de SoundCloud, en el navegador. Controla un iframe del reproductor
 * desde la página: https://developers.soundcloud.com/docs/api/html5-widget
 */

export interface SoundcloudWidget {
  bind(event: string, listener: (data?: unknown) => void): void
  load(url: string, options?: { auto_play?: boolean; callback?: () => void }): void
  play(): void
  pause(): void
  seekTo(milliseconds: number): void
  setVolume(volume: number): void
  getDuration(callback: (milliseconds: number) => void): void
}

export interface SoundcloudNamespace {
  Widget: ((iframe: HTMLIFrameElement) => SoundcloudWidget) & {
    Events: {
      READY: string
      PLAY: string
      PAUSE: string
      FINISH: string
      PLAY_PROGRESS: string
      ERROR: string
    }
  }
}

export interface SoundcloudProgress {
  relativePosition: number
  loadProgress: number
  currentPosition: number
}

declare global {
  interface Window {
    SC?: SoundcloudNamespace
  }
}

const API_SRC = "https://w.soundcloud.com/player/api.js"

let apiPromise: Promise<SoundcloudNamespace> | null = null

/** Carga la Widget API una sola vez. Si falla, la siguiente llamada vuelve a intentarlo. */
export function loadSoundcloudApi(): Promise<SoundcloudNamespace> {
  if (apiPromise) return apiPromise

  apiPromise = new Promise((resolve, reject) => {
    if (window.SC?.Widget) {
      resolve(window.SC)
      return
    }

    const script = document.createElement("script")
    script.src = API_SRC
    script.async = true
    script.onload = () => {
      if (window.SC?.Widget) resolve(window.SC)
      else {
        apiPromise = null
        reject(new Error("La API de SoundCloud no se ha inicializado"))
      }
    }
    script.onerror = () => {
      apiPromise = null
      script.remove()
      reject(new Error("No se pudo cargar la API de SoundCloud"))
    }
    document.head.appendChild(script)
  })

  return apiPromise
}

/** Dirección del reproductor de SoundCloud para una pista, lista para un iframe. */
export function soundcloudPlayerSrc(soundcloudUrl: string): string {
  const params = new URLSearchParams({
    url: soundcloudUrl,
    auto_play: "true",
    visual: "false",
    buying: "false",
    sharing: "false",
    download: "false",
    show_artwork: "false",
    show_user: "false",
    show_playcount: "false",
  })
  return `https://w.soundcloud.com/player/?${params.toString()}`
}
