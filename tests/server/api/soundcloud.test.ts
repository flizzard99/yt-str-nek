import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { POST as addToQueue, GET as listQueue } from "@/app/api/queue/route"
import { POST as resolve } from "@/app/api/youtube/resolve/route"
import { prisma } from "@/lib/prisma"
import {
  createUser,
  queueTitles,
  resetDatabase,
  signInAsNew,
} from "../../helpers/factories"
import { getRequest, jsonRequest, readJson } from "../../helpers/http"

beforeEach(resetDatabase)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Respuesta del oEmbed público de SoundCloud para una pista. */
function mockSoundcloud(track: { title: string; author: string } | "missing") {
  const fetchMock = vi.fn(async () => {
    if (track === "missing") return new Response("", { status: 404 })
    return Response.json({
      title: track.title,
      author_name: track.author,
      thumbnail_url: "https://i1.sndcdn.com/artworks.jpg",
    })
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const URL_PISTA = "https://soundcloud.com/forss/flickermood"

describe("POST /api/youtube/resolve con SoundCloud", () => {
  it("resuelve una pista sin necesitar la clave de YouTube", async () => {
    await signInAsNew("mod")
    vi.stubEnv("YOUTUBE_API_KEY", "")
    mockSoundcloud({ title: "Flickermood by Forss", author: "Forss" })

    const res = await resolve(jsonRequest("/api/youtube/resolve", "POST", { url: URL_PISTA }))
    const body = await readJson(res)

    expect(res.status).toBe(200)
    expect(body.video).toEqual({
      provider: "soundcloud",
      soundcloudUrl: URL_PISTA,
      title: "Flickermood by Forss",
      channel: "Forss",
      thumbnail: "https://i1.sndcdn.com/artworks.jpg",
      durationSec: null,
    })
  })

  it("responde 404 si la pista no existe y 502 si SoundCloud falla", async () => {
    await signInAsNew("mod")

    mockSoundcloud("missing")
    const notFound = await resolve(jsonRequest("/api/youtube/resolve", "POST", { url: URL_PISTA }))
    expect(notFound.status).toBe(404)

    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })))
    const failed = await resolve(jsonRequest("/api/youtube/resolve", "POST", { url: URL_PISTA }))
    expect(failed.status).toBe(502)
  })
})

describe("POST /api/queue con SoundCloud", () => {
  it("añade la pista a la cola del streamer y la guarda como canción de SoundCloud", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("mod")
    mockSoundcloud({ title: "Flickermood by Forss", author: "Forss" })

    const res = await addToQueue(
      jsonRequest("/api/queue", "POST", { streamerId: streamer.id, soundcloudUrl: URL_PISTA })
    )

    expect(res.status).toBe(201)
    expect(await queueTitles(streamer.id)).toEqual(["Flickermood by Forss"])
    const song = await prisma.song.findUniqueOrThrow({ where: { soundcloudUrl: URL_PISTA } })
    expect(song.provider).toBe("soundcloud")
    expect(song.youtubeId).toBeNull()
  })

  it("reutiliza la canción si la pista ya estaba guardada, sin volver a consultarla", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("mod")
    const fetchMock = mockSoundcloud({ title: "Flickermood", author: "Forss" })

    await addToQueue(
      jsonRequest("/api/queue", "POST", { streamerId: streamer.id, soundcloudUrl: URL_PISTA })
    )
    await addToQueue(
      jsonRequest("/api/queue", "POST", { streamerId: streamer.id, soundcloudUrl: URL_PISTA })
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await prisma.song.count({ where: { soundcloudUrl: URL_PISTA } })).toBe(1)
    const list = await readJson(await listQueue(getRequest(`/api/queue?streamerId=${streamer.id}`)))
    expect(list.queue).toHaveLength(2)
  })

  it("rechaza un enlace que no es una pista (por ejemplo, una playlist)", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("mod")
    mockSoundcloud({ title: "No debería llegar", author: "Nadie" })

    const res = await addToQueue(
      jsonRequest("/api/queue", "POST", {
        streamerId: streamer.id,
        soundcloudUrl: "https://soundcloud.com/forss/sets/album",
      })
    )

    expect(res.status).toBe(404)
    expect(await queueTitles(streamer.id)).toEqual([])
  })

  it("no admite a la vez un vídeo de YouTube y una pista de SoundCloud", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("mod")

    const res = await addToQueue(
      jsonRequest("/api/queue", "POST", {
        streamerId: streamer.id,
        youtubeId: "abc",
        soundcloudUrl: URL_PISTA,
      })
    )

    expect(res.status).toBe(400)
  })
})
