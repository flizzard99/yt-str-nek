import { vi } from "vitest"

/**
 * Doble de un widget de la Widget API de SoundCloud.
 *
 * No reproduce nada: registra lo que la página le pide y deja que la prueba
 * dispare los eventos que emitiría SoundCloud (listo, sonando, fin, error).
 */
export class FakeSoundcloudWidget {
  static instances: FakeSoundcloudWidget[] = []

  listeners = new Map<string, ((data?: unknown) => void)[]>()
  url: string
  durationMs = 200_000

  bind = vi.fn((event: string, listener: (data?: unknown) => void) => {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
  })
  load = vi.fn((url: string) => {
    this.url = url
  })
  play = vi.fn()
  pause = vi.fn()
  seekTo = vi.fn()
  setVolume = vi.fn()
  getDuration = vi.fn((callback: (ms: number) => void) => callback(this.durationMs))

  constructor(public iframe: HTMLIFrameElement) {
    this.url = new URL(iframe.src).searchParams.get("url") ?? ""
    FakeSoundcloudWidget.instances.push(this)
  }

  /** Dispara un evento como lo haría el reproductor de SoundCloud. */
  emit(event: string, data?: unknown) {
    for (const listener of this.listeners.get(event) ?? []) listener(data)
  }
}

/** Evento de la Widget API con los nombres que usa SC.Widget.Events. */
export const SC_EVENT = {
  READY: "ready",
  PLAY: "play",
  PAUSE: "pause",
  FINISH: "finish",
  PLAY_PROGRESS: "playProgress",
  ERROR: "error",
} as const

/** Instala `window.SC` con el doble, para que el reproductor lo use sin red. */
export function installFakeSoundcloud() {
  FakeSoundcloudWidget.instances = []
  window.SC = {
    Widget: Object.assign(
      (iframe: HTMLIFrameElement) => new FakeSoundcloudWidget(iframe),
      { Events: { ...SC_EVENT } }
    ) as unknown as NonNullable<Window["SC"]>["Widget"],
  }
}

export function theSoundcloudWidget(): FakeSoundcloudWidget {
  const widget = FakeSoundcloudWidget.instances.at(-1)
  if (!widget) throw new Error("No hay ningún widget de SoundCloud creado")
  return widget
}
