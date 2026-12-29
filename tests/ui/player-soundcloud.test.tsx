import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"
import type { PlayerSong } from "@/app/api/player/current/route"
import { Player } from "@/components/player/player"
import { FakePlayer, STATE, installFakeYouTube, thePlayer } from "../helpers/fake-youtube-player"
import {
  FakeSoundcloudWidget,
  SC_EVENT,
  installFakeSoundcloud,
  theSoundcloudWidget,
} from "../helpers/fake-soundcloud-widget"
import { mockApi } from "../helpers/fetch"

const STREAMER = { id: "s1", username: "directo" }

function youtubeSong(n: number): PlayerSong {
  return {
    queueItemId: `q${n}`,
    provider: "youtube",
    youtubeId: `v${n}`,
    soundcloudUrl: null,
    title: `Canción ${n}`,
    channel: "Canal",
    thumbnail: "",
    durationSec: 200,
    requesterName: null,
    upNext: 0,
  }
}

function soundcloudSong(n: number): PlayerSong {
  return {
    queueItemId: `q${n}`,
    provider: "soundcloud",
    youtubeId: null,
    soundcloudUrl: `https://soundcloud.com/artista/pista-${n}`,
    title: `Pista ${n}`,
    channel: "Artista",
    thumbnail: "",
    durationSec: null,
    requesterName: null,
    upNext: 0,
  }
}

/** Servidor de mentira con la cola de un streamer, como la ve el reproductor. */
function queueServer(initial: PlayerSong[]) {
  const state = { queue: [...initial] }

  const api = mockApi((call) => {
    if (call.path === "/api/player/current") {
      const upNext = Math.max(0, state.queue.length - 1)
      const [first] = state.queue
      return {
        body: { current: first ? { ...first, upNext } : null, upNext, savedVolume: null },
      }
    }

    if (call.path === "/api/player/next") {
      if (state.queue[0]?.queueItemId !== call.body.queueItemId) {
        return { status: 409, body: { error: "Esa canción ya no está en la cola" } }
      }
      state.queue.shift()
      const upNext = Math.max(0, state.queue.length - 1)
      const [first] = state.queue
      return {
        body: { ok: true, current: first ? { ...first, upNext } : null, upNext },
      }
    }

    if (call.path === "/api/player/volume") return { body: { ok: true } }
    return { status: 404 }
  })

  return { state, api }
}

/** Deja pasar el tiempo y que se resuelvan las peticiones pendientes. */
const tick = (ms = 10) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

async function openPlayer() {
  render(<Player streamer={STREAMER} streamers={[]} />)
  await tick()
}

/** El widget de SoundCloud está listo y la pista empieza a sonar. */
async function startSoundcloud() {
  const widget = theSoundcloudWidget()
  act(() => widget.emit(SC_EVENT.READY))
  act(() => widget.emit(SC_EVENT.PLAY))
  // Margen para que un aviso de fin no se confunda con el de la pista anterior
  await tick(2000)
  return widget
}

beforeEach(() => {
  vi.useFakeTimers()
  installFakeYouTube()
  installFakeSoundcloud()
})

describe("reproducción de SoundCloud", () => {
  it("una pista suena en su propio reproductor y no se crea el de YouTube", async () => {
    queueServer([soundcloudSong(1)])
    await openPlayer()

    const widget = theSoundcloudWidget()
    expect(widget.url).toBe("https://soundcloud.com/artista/pista-1")
    expect(FakePlayer.instances).toHaveLength(0)

    await startSoundcloud()

    expect(screen.getByText("Pista 1")).toBeInTheDocument()
    expect(screen.getByText(/· SoundCloud/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument()
    // Sin vídeo que mostrar, el botón de ver vídeo no aparece
    expect(screen.queryByRole("button", { name: /Ver video/ })).not.toBeInTheDocument()
  })

  it("muestra la duración y el progreso que informa el widget", async () => {
    queueServer([soundcloudSong(1)])
    await openPlayer()
    const widget = theSoundcloudWidget()
    widget.durationMs = 200_000

    act(() => widget.emit(SC_EVENT.READY))
    act(() =>
      widget.emit(SC_EVENT.PLAY_PROGRESS, {
        currentPosition: 65_000,
        relativePosition: 0.325,
        loadProgress: 1,
      })
    )

    expect(screen.getByText("1:05")).toBeInTheDocument()
    expect(screen.getByText("3:20")).toBeInTheDocument()
  })

  it("al terminar una pista de SoundCloud la marca como reproducida y carga la siguiente", async () => {
    const { api, state } = queueServer([soundcloudSong(1), soundcloudSong(2)])
    await openPlayer()
    const widget = await startSoundcloud()

    act(() => widget.emit(SC_EVENT.FINISH))
    await tick()

    expect(api.to("POST", "/api/player/next")[0].body).toEqual({
      queueItemId: "q1",
      streamerId: "s1",
    })
    expect(state.queue.map((s) => s.queueItemId)).toEqual(["q2"])
    expect(widget.load).toHaveBeenCalledWith(
      "https://soundcloud.com/artista/pista-2",
      expect.objectContaining({ auto_play: true })
    )
    expect(screen.getByText("Pista 2")).toBeInTheDocument()
  })

  it("pasa de una canción de YouTube a una de SoundCloud parando el vídeo", async () => {
    queueServer([youtubeSong(1), soundcloudSong(2)])
    await openPlayer()
    act(() => thePlayer().ready())
    act(() => thePlayer().emit(STATE.PLAYING))
    await tick(2000)

    act(() => thePlayer().emit(STATE.ENDED))
    await tick()

    expect(thePlayer().stopVideo).toHaveBeenCalled()
    expect(theSoundcloudWidget().url).toBe("https://soundcloud.com/artista/pista-2")
    expect(screen.getByText("Pista 2")).toBeInTheDocument()
  })

  it("pasa de una pista de SoundCloud a una de YouTube pausando el widget", async () => {
    queueServer([soundcloudSong(1), youtubeSong(2)])
    await openPlayer()
    const widget = await startSoundcloud()

    act(() => widget.emit(SC_EVENT.FINISH))
    await tick()

    expect(widget.pause).toHaveBeenCalled()
    expect(FakePlayer.instances).toHaveLength(1)
    expect(thePlayer().options.videoId).toBe("v2")
    expect(screen.getByText("Canción 2")).toBeInTheDocument()
  })

  it("pausar y reanudar con el botón controla el widget de SoundCloud", async () => {
    queueServer([soundcloudSong(1)])
    await openPlayer()
    await startSoundcloud()

    fireEvent.click(screen.getByRole("button", { name: "Pausar" }))
    expect(theSoundcloudWidget().pause).toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Reproducir" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Reproducir" }))
    expect(theSoundcloudWidget().play).toHaveBeenCalled()
  })

  it("si SoundCloud no empieza a sonar, pide un clic para activar el audio", async () => {
    queueServer([soundcloudSong(1)])
    await openPlayer()
    act(() => theSoundcloudWidget().emit(SC_EVENT.READY))

    await tick(8000)

    expect(screen.getByRole("button", { name: "Activar audio" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Activar audio" }))
    expect(theSoundcloudWidget().play).toHaveBeenCalled()
  })

  it("el volumen se aplica al widget de SoundCloud", async () => {
    queueServer([soundcloudSong(1)])
    await openPlayer()
    await startSoundcloud()

    fireEvent.change(screen.getByLabelText("Volumen"), { target: { value: 30 } })

    expect(theSoundcloudWidget().setVolume).toHaveBeenCalledWith(30)
  })

  it("si la pista falla, avisa y pasa a la siguiente", async () => {
    const { api } = queueServer([soundcloudSong(1), soundcloudSong(2)])
    await openPlayer()
    const widget = theSoundcloudWidget()

    act(() => widget.emit(SC_EVENT.ERROR))
    await tick()

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Pista 1"))
    expect(api.to("POST", "/api/player/next")[0].body.queueItemId).toBe("q1")
    expect(screen.getByText("Pista 2")).toBeInTheDocument()
  })

  it("un aviso de fin pegado a la carga de la pista nueva se ignora", async () => {
    const { api, state } = queueServer([soundcloudSong(1), soundcloudSong(2), soundcloudSong(3)])
    await openPlayer()
    const widget = await startSoundcloud()

    act(() => widget.emit(SC_EVENT.FINISH))
    await tick()
    act(() => widget.emit(SC_EVENT.FINISH))
    await tick()

    expect(api.to("POST", "/api/player/next")).toHaveLength(1)
    expect(state.queue.map((s) => s.queueItemId)).toEqual(["q2", "q3"])
  })
})

describe("el widget de SoundCloud se crea una sola vez", () => {
  it("reutiliza el mismo iframe para las pistas siguientes", async () => {
    queueServer([soundcloudSong(1), soundcloudSong(2)])
    await openPlayer()
    const widget = await startSoundcloud()
    act(() => widget.emit(SC_EVENT.FINISH))
    await tick()

    expect(FakeSoundcloudWidget.instances).toHaveLength(1)
  })
})
