import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"
import { Soundboard, type SoundSummary } from "@/components/soundboard/soundboard"
import { mockApi } from "../helpers/fetch"

const VOLUME_KEY = "sakura-soundboard-volume"

function sound(id: string, name: string, uploadedById: string | null = "mod-1"): SoundSummary {
  return {
    id,
    name,
    size: 1024,
    createdAt: "2026-12-29T10:00:00.000Z",
    uploadedById,
    uploadedBy: uploadedById ? { username: "mod" } : null,
  }
}

function boardServer(sounds: SoundSummary[]) {
  return mockApi((call) => {
    if (call.method === "GET" && call.path === "/api/sounds") {
      return { body: { sounds } }
    }
    if (call.method === "POST" && call.path === "/api/sounds") {
      return { status: 201, body: { sound: sound("new", "Nuevo") } }
    }
    if (call.method === "DELETE") return { body: { ok: true } }
    return { status: 404 }
  })
}

/** Clips que el navegador ha intentado reproducir, en orden. */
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
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("botonera: reproducir", () => {
  it("muestra los clips y reproduce el que se pulsa", async () => {
    boardServer([sound("s1", "Aplausos"), sound("s2", "Gong")])
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)

    fireEvent.click(await screen.findByRole("button", { name: /Gong/ }))

    expect(played).toHaveLength(1)
    expect(played[0].getAttribute("src")).toBe("/api/sounds/s2/audio")
  })

  it("varios clips pueden sonar a la vez, cada uno como su propio elemento", async () => {
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)

    const button = await screen.findByRole("button", { name: /Aplausos/ })
    fireEvent.click(button)
    fireEvent.click(button)

    expect(played).toHaveLength(2)
    expect(played[0]).not.toBe(played[1])
  })

  it("el volumen de la botonera se aplica a los clips y se recuerda", async () => {
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)
    await screen.findByRole("button", { name: /Aplausos/ })

    fireEvent.change(screen.getByLabelText("Volumen de la botonera"), {
      target: { value: 40 },
    })
    fireEvent.click(screen.getByRole("button", { name: /Aplausos/ }))

    expect(played[0].volume).toBeCloseTo(0.4)
    expect(window.localStorage.getItem(VOLUME_KEY)).toBe("40")
  })

  it("el volumen guardado se restaura al abrir la página", async () => {
    window.localStorage.setItem(VOLUME_KEY, "25")
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)

    await waitFor(() =>
      expect(screen.getByLabelText("Volumen de la botonera")).toHaveValue("25")
    )
  })

  it("parar todo pausa los clips que estén sonando", async () => {
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)

    fireEvent.click(await screen.findByRole("button", { name: /Aplausos/ }))
    fireEvent.click(screen.getByRole("button", { name: "Parar todos los clips" }))

    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })

  it("avisa si el navegador no puede reproducir el clip", async () => {
    boardServer([sound("s1", "Roto")])
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValueOnce(new Error("nope"))
    render(<Soundboard canUpload={false} userId="x" isAdmin={false} />)

    fireEvent.click(await screen.findByRole("button", { name: /Roto/ }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Roto"))
    )
  })
})

describe("botonera: permisos", () => {
  it("un streamer escucha pero no ve el formulario de subida", async () => {
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard canUpload={false} userId="streamer-1" isAdmin={false} />)
    await screen.findByRole("button", { name: /Aplausos/ })

    expect(screen.queryByText("Subir clip")).not.toBeInTheDocument()
  })

  it("un mod ve el formulario y puede subir un clip", async () => {
    const api = boardServer([])
    render(<Soundboard canUpload userId="mod-1" isAdmin={false} />)
    await screen.findByText("Todavía no hay clips. Sube el primero abajo.")

    const file = new File(["x"], "gong.wav", { type: "audio/wav" })
    await userEvent.upload(screen.getByLabelText("Archivo de audio"), file)
    await userEvent.click(screen.getByRole("button", { name: /Subir/ }))

    await waitFor(() => expect(api.to("POST", "/api/sounds")).toHaveLength(1))
    expect(toast.success).toHaveBeenCalled()
  })

  it("solo ofrece borrar los clips propios, o todos si es admin", async () => {
    const sounds = [sound("s1", "Mío", "mod-1"), sound("s2", "Ajeno", "mod-2")]

    boardServer(sounds)
    const mod = render(<Soundboard canUpload userId="mod-1" isAdmin={false} />)
    expect(await screen.findByRole("button", { name: "Borrar Mío" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Borrar Ajeno" })).not.toBeInTheDocument()
    mod.unmount()

    boardServer(sounds)
    render(<Soundboard canUpload userId="admin-1" isAdmin />)
    expect(await screen.findByRole("button", { name: "Borrar Ajeno" })).toBeInTheDocument()
  })

  it("borrar un clip lo quita de la lista", async () => {
    const api = boardServer([sound("s1", "Mío", "mod-1")])
    render(<Soundboard canUpload userId="mod-1" isAdmin={false} />)

    fireEvent.click(await screen.findByRole("button", { name: "Borrar Mío" }))

    await waitFor(() => expect(api.to("DELETE", "/api/sounds/s1")).toHaveLength(1))
  })
})
