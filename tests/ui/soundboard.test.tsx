import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"
import { Soundboard, type SoundSummary } from "@/components/soundboard/soundboard"
import { mockApi } from "../helpers/fetch"

function sound(
  id: string,
  name: string,
  uploadedById: string | null = "mod-1",
  mood = "efectos"
): SoundSummary {
  return {
    id,
    name,
    mood,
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
    if (call.method === "POST" && call.path === "/api/sounds/play") {
      return { status: 201, body: { id: 1 } }
    }
    if (call.method === "DELETE") return { body: { ok: true } }
    return { status: 404 }
  })
}

const MOD = { canUpload: true, userId: "mod-1", isAdmin: false }

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("botonera: pads", () => {
  it("muestra cada clip como un pad y completa la rejilla de 16 como el MPD218", async () => {
    boardServer([sound("s1", "Aplausos"), sound("s2", "Gong")])
    render(<Soundboard streamerId="s-1" {...MOD} />)

    expect(await screen.findByRole("button", { name: "Gong" })).toBeInTheDocument()
    const grid = screen.getByRole("button", { name: "Gong" }).closest("ul")
    expect(grid?.children).toHaveLength(16)
  })

  it("pulsar un pad lo manda al reproductor del streamer", async () => {
    const api = boardServer([sound("s2", "Gong")])
    render(<Soundboard streamerId="s-1" streamerName="directo" {...MOD} />)

    fireEvent.click(await screen.findByRole("button", { name: "Gong" }))

    await waitFor(() => expect(api.to("POST", "/api/sounds/play")).toHaveLength(1))
    expect(api.to("POST", "/api/sounds/play")[0].body).toEqual({
      streamerId: "s-1",
      soundId: "s2",
    })
    expect(screen.getByText("Suena en el reproductor de directo")).toBeInTheDocument()
  })

  it("sin streamer elegido los pads no disparan", async () => {
    const api = boardServer([sound("s2", "Gong")])
    render(<Soundboard streamerId={null} {...MOD} />)

    const pad = await screen.findByRole("button", { name: "Gong" })
    expect(pad).toBeDisabled()
    expect(api.to("POST", "/api/sounds/play")).toHaveLength(0)
  })

  it("parar todo envía una pulsación sin clip", async () => {
    const api = boardServer([])
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(await screen.findByRole("button", { name: "Parar todos los clips" }))

    await waitFor(() => expect(api.to("POST", "/api/sounds/play")).toHaveLength(1))
    expect(api.to("POST", "/api/sounds/play")[0].body).toEqual({
      streamerId: "s-1",
      soundId: null,
    })
  })

  it("avisa si el servidor no puede disparar el clip", async () => {
    mockApi((call) => {
      if (call.path === "/api/sounds/play") {
        return { status: 404, body: { error: "Ese clip ya no existe" } }
      }
      return { body: { sounds: [sound("s2", "Roto")] } }
    })
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(await screen.findByRole("button", { name: "Roto" }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ese clip ya no existe"))
  })
})

describe("botonera: escuchar antes de enviar", () => {
  it("escuchar un pad suena en este navegador y no envía nada al stream", async () => {
    const api = boardServer([sound("s2", "Gong")])
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(
      await screen.findByRole("button", { name: "Escuchar Gong solo en mi navegador" })
    )

    expect(play).toHaveBeenCalledTimes(1)
    expect(api.to("POST", "/api/sounds/play")).toHaveLength(0)
  })

  it("pulsar otra vez el botón de escuchar lo para", async () => {
    boardServer([sound("s2", "Gong")])
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {})
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(
      await screen.findByRole("button", { name: "Escuchar Gong solo en mi navegador" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Dejar de escuchar Gong" }))

    expect(pause).toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Escuchar Gong solo en mi navegador" })).toBeInTheDocument()
  })

  it("el pad sigue enviando al stream al pulsarlo, sin sonar aquí", async () => {
    const api = boardServer([sound("s2", "Gong")])
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined)
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(await screen.findByRole("button", { name: "Gong" }))

    await waitFor(() => expect(api.to("POST", "/api/sounds/play")).toHaveLength(1))
    expect(play).not.toHaveBeenCalled()
  })
})

describe("botonera: categorías", () => {
  it("filtra los pads por categoría y vuelve a mostrar todos", async () => {
    boardServer([
      sound("s1", "Aplausos", "mod-1", "efectos"),
      sound("s2", "Risa enlatada", "mod-1", "chistosos"),
    ])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByRole("button", { name: "Aplausos" })

    fireEvent.click(screen.getByRole("button", { name: "Chistosos" }))
    expect(screen.queryByRole("button", { name: "Aplausos" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Risa enlatada" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Todos" }))
    expect(screen.getByRole("button", { name: "Aplausos" })).toBeInTheDocument()
  })

  it("una categoría sin clips lo dice en vez de quedarse en blanco", async () => {
    boardServer([sound("s1", "Aplausos", "mod-1", "efectos")])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByRole("button", { name: "Aplausos" })

    fireEvent.click(screen.getByRole("button", { name: "Memes" }))
    expect(screen.getByText("No hay clips en esta categoría.")).toBeInTheDocument()
  })

  it("el clip sube con la categoría elegida en el selector", async () => {
    boardServer([])
    const fetchSpy = vi.mocked(fetch)
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByText("Sube un MP3 para llenar el primer pad.")

    const file = new File(["x"], "golpe.mp3", { type: "audio/mpeg" })
    await userEvent.upload(screen.getByLabelText("Archivo MP3"), file)
    fireEvent.change(screen.getByLabelText("Categoría del clip que se sube"), {
      target: { value: "tension" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Confirmar subida" }))

    const isUpload = ([url, init]: [unknown, RequestInit?]) =>
      url === "/api/sounds" && init?.method === "POST"
    await waitFor(() => expect(fetchSpy.mock.calls.some(isUpload)).toBe(true))
    const body = fetchSpy.mock.calls.find(isUpload)?.[1]?.body as FormData
    expect(body.get("mood")).toBe("tension")
  })

  it("elegir un archivo no lo sube hasta confirmar la categoría", async () => {
    const api = boardServer([])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByText("Sube un MP3 para llenar el primer pad.")

    await userEvent.upload(
      screen.getByLabelText("Archivo MP3"),
      new File(["x"], "golpe.mp3", { type: "audio/mpeg" })
    )

    const select = screen.getByLabelText("Categoría del clip que se sube")
    expect(select).toHaveDisplayValue("Efectos de sonido")
    expect(screen.getByRole("option", { name: "Tensión" })).toBeInTheDocument()
    expect(api.to("POST", "/api/sounds")).toHaveLength(0)
  })

  it("cancelar descarta el archivo elegido sin subirlo", async () => {
    const api = boardServer([])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByText("Sube un MP3 para llenar el primer pad.")

    await userEvent.upload(
      screen.getByLabelText("Archivo MP3"),
      new File(["x"], "golpe.mp3", { type: "audio/mpeg" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))

    expect(screen.queryByText("golpe.mp3")).not.toBeInTheDocument()
    expect(api.to("POST", "/api/sounds")).toHaveLength(0)
  })
})

describe("botonera: subir MP3", () => {
  it("un mod sube un MP3 desde el botón de subida", async () => {
    const api = boardServer([])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByText("Sube un MP3 para llenar el primer pad.")

    const file = new File(["x"], "gong.mp3", { type: "audio/mpeg" })
    await userEvent.upload(screen.getByLabelText("Archivo MP3"), file)
    fireEvent.click(screen.getByRole("button", { name: "Confirmar subida" }))

    await waitFor(() => expect(api.to("POST", "/api/sounds")).toHaveLength(1))
    expect(toast.success).toHaveBeenCalled()
  })

  it("no acepta ficheros que no sean .mp3", async () => {
    const api = boardServer([])
    render(<Soundboard streamerId="s-1" {...MOD} />)
    await screen.findByText("Sube un MP3 para llenar el primer pad.")

    const wav = new File(["x"], "gong.wav", { type: "audio/wav" })
    fireEvent.change(screen.getByLabelText("Archivo MP3"), { target: { files: [wav] } })

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Solo se pueden subir archivos MP3"))
    expect(api.to("POST", "/api/sounds")).toHaveLength(0)
  })

  it("el primer pad libre es el botón de subida, para admin y mod", async () => {
    boardServer([sound("s1", "Aplausos")])
    render(<Soundboard streamerId="s-1" {...MOD} />)

    const tile = await screen.findByRole("button", { name: "Subir MP3 a la botonera" })
    expect(tile.closest("li")?.parentElement?.children).toHaveLength(16)
  })

  it("un streamer puede pulsar los pads y parar todo, pero no subir ni borrar", async () => {
    const api = boardServer([sound("s1", "Aplausos", "streamer-1")])
    render(<Soundboard streamerId="s-1" canUpload={false} userId="streamer-1" isAdmin={false} />)
    await screen.findByRole("button", { name: "Aplausos" })

    expect(screen.queryByText("Subir MP3")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Subir MP3 a la botonera" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Borrar Aplausos" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Aplausos" }))
    fireEvent.click(screen.getByRole("button", { name: "Parar todos los clips" }))

    await waitFor(() => expect(api.to("POST", "/api/sounds/play")).toHaveLength(2))
    expect(api.to("POST", "/api/sounds/play")[0].body).toEqual({
      streamerId: "s-1",
      soundId: "s1",
    })
    expect(api.to("POST", "/api/sounds/play")[1].body).toEqual({
      streamerId: "s-1",
      soundId: null,
    })
  })
})

describe("botonera: borrar", () => {
  it("solo ofrece borrar los clips propios, o todos si es admin", async () => {
    const sounds = [sound("s1", "Mío", "mod-1"), sound("s2", "Ajeno", "mod-2")]

    boardServer(sounds)
    const mod = render(<Soundboard streamerId="s-1" {...MOD} />)
    expect(await screen.findByRole("button", { name: "Borrar Mío" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Borrar Ajeno" })).not.toBeInTheDocument()
    mod.unmount()

    boardServer(sounds)
    render(<Soundboard streamerId="s-1" canUpload userId="admin-1" isAdmin />)
    expect(await screen.findByRole("button", { name: "Borrar Ajeno" })).toBeInTheDocument()
  })

  it("borrar un clip lo manda al servidor", async () => {
    const api = boardServer([sound("s1", "Mío", "mod-1")])
    render(<Soundboard streamerId="s-1" {...MOD} />)

    fireEvent.click(await screen.findByRole("button", { name: "Borrar Mío" }))

    await waitFor(() => expect(api.to("DELETE", "/api/sounds/s1")).toHaveLength(1))
  })
})
