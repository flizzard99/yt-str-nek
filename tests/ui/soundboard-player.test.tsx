import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SoundboardPlayer } from "@/components/soundboard/soundboard-player"
import { mockApi } from "../helpers/fetch"

const VOLUME_KEY = "sakura-soundboard-volume"

/** Clips que el reproductor ha intentado hacer sonar, en orden. */
let played: HTMLMediaElement[]

beforeEach(() => {
  played = []
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement
  ) {
    played.push(this)
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {})
  // jsdom no crea URLs de blob: basta con una distinta por clip
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${blob.size}-${Math.random()}`)
  URL.revokeObjectURL = vi.fn()
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Servidor con una cola de pulsaciones: cada consulta recibe lo nuevo desde `after`. */
function triggerServer(pending: Array<{ id: number; soundId: string | null; soundName: string | null }>, latest = 0) {
  return mockApi((call) => {
    if (call.method === "GET" && call.path === "/api/sounds") return { body: { sounds: [] } }
    if (call.path.endsWith("/audio")) return { text: "audio" }
    if (call.path !== "/api/sounds/triggers") return { status: 404 }
    if (!call.query.has("after")) return { body: { latest, triggers: [] } }
    const after = Number(call.query.get("after"))
    return { body: { triggers: pending.filter((t) => t.id > after) } }
  })
}

describe("botonera del reproductor", () => {
  it("reproduce una pulsación nueva del moderador", async () => {
    triggerServer([{ id: 6, soundId: "s2", soundName: "Gong" }], 5)
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() => expect(played).toHaveLength(1), { timeout: 3000 })
    expect(played[0].getAttribute("src")).toMatch(/^blob:/)
  })

  it("descarga los clips al abrir la página, no al pulsarlos", async () => {
    const api = mockApi((call) => {
      if (call.method === "GET" && call.path === "/api/sounds") {
        return { body: { sounds: [{ id: "s2" }] } }
      }
      if (call.path.endsWith("/audio")) return { text: "audio" }
      return { body: { latest: 0, triggers: [] } }
    })
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() => expect(api.to("GET", "/api/sounds/s2/audio")).toHaveLength(1))
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
  })

  it("no repite las pulsaciones anteriores a abrir la página", async () => {
    triggerServer([{ id: 3, soundId: "s1", soundName: "Viejo" }], 3)
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() => expect(screen.getByLabelText("Volumen de la botonera")).toBeInTheDocument())
    await new Promise((r) => setTimeout(r, 1200))
    expect(played).toHaveLength(0)
  })

  it("una pulsación de 'parar todo' pausa los clips que suenan", async () => {
    triggerServer(
      [
        { id: 6, soundId: "s2", soundName: "Gong" },
        { id: 7, soundId: null, soundName: null },
      ],
      5
    )
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() => expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled(), {
      timeout: 3000,
    })
    expect(played).toHaveLength(1)
  })

  it("consulta las pulsaciones del streamer de la página", async () => {
    const api = triggerServer([], 0)
    render(<SoundboardPlayer streamerId="s-9" />)

    await waitFor(() => expect(api.to("GET", "/api/sounds/triggers")).toHaveLength(1))
    expect(api.to("GET", "/api/sounds/triggers")[0].query.get("streamerId")).toBe("s-9")
  })

  it("el volumen de la botonera se aplica a los clips y se recuerda", async () => {
    triggerServer([{ id: 6, soundId: "s2", soundName: "Gong" }], 5)
    render(<SoundboardPlayer streamerId="s-1" />)

    fireEvent.change(screen.getByRole("slider", { name: "Volumen de la botonera" }), {
      target: { value: "70" },
    })

    await waitFor(() => expect(played).toHaveLength(1), { timeout: 3000 })
    expect(played[0].volume).toBeCloseTo(0.7)
    expect(window.localStorage.getItem(VOLUME_KEY)).toBe("70")
  })

  it("el volumen guardado se restaura al abrir la página", async () => {
    window.localStorage.setItem(VOLUME_KEY, "25")
    triggerServer([], 0)
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() =>
      expect(screen.getByRole("slider", { name: "Volumen de la botonera" })).toHaveValue("25")
    )
    expect(screen.getByText("25%")).toBeInTheDocument()
  })

  it("silencia y restaura el volumen de la botonera", () => {
    triggerServer([], 0)
    render(<SoundboardPlayer streamerId="s-1" />)

    fireEvent.click(screen.getByRole("button", { name: "Silenciar la botonera" }))
    expect(screen.getByRole("slider", { name: "Volumen de la botonera" })).toHaveValue("0")
    expect(screen.getByText("0%")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Activar sonido de la botonera" }))
    expect(screen.getByRole("slider", { name: "Volumen de la botonera" })).toHaveValue("80")
  })

  it("el botón 'Parar todo' detiene los clips que suenan", async () => {
    triggerServer([{ id: 6, soundId: "s2", soundName: "Gong" }], 5)
    render(<SoundboardPlayer streamerId="s-1" />)

    await waitFor(() => expect(played).toHaveLength(1), { timeout: 3000 })
    fireEvent.click(screen.getByRole("button", { name: "Parar todos los clips" }))
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })
})
