import { afterEach, describe, expect, it, vi } from "vitest"
import { getSoundcloudDetails, normalizeSoundcloudUrl } from "@/lib/soundcloud"
import { addToQueueSchema } from "@/lib/validators"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("normalizeSoundcloudUrl", () => {
  it("acepta una pista y la deja en su forma canónica", () => {
    expect(normalizeSoundcloudUrl("https://soundcloud.com/Forss/Flickermood")).toBe(
      "https://soundcloud.com/forss/flickermood"
    )
    expect(normalizeSoundcloudUrl("https://m.soundcloud.com/forss/flickermood?si=abc")).toBe(
      "https://soundcloud.com/forss/flickermood"
    )
    expect(normalizeSoundcloudUrl("  https://www.soundcloud.com/forss/flickermood/  ")).toBe(
      "https://soundcloud.com/forss/flickermood"
    )
  })

  it("rechaza lo que no es una pista", () => {
    expect(normalizeSoundcloudUrl("https://soundcloud.com/forss")).toBeNull()
    expect(normalizeSoundcloudUrl("https://soundcloud.com/forss/sets/album")).toBeNull()
    expect(normalizeSoundcloudUrl("https://soundcloud.com/discover")).toBeNull()
    expect(normalizeSoundcloudUrl("https://soundcloud.com/forss/flickermood/extra")).toBeNull()
    expect(normalizeSoundcloudUrl("https://vimeo.com/forss/flickermood")).toBeNull()
    expect(normalizeSoundcloudUrl("no es una url")).toBeNull()
  })
})

describe("getSoundcloudDetails", () => {
  it("lee título, autor y portada del oEmbed público", async () => {
    const fetchMock = vi.fn<(input: string) => Promise<Response>>(async () =>
      Response.json({
        title: "Flickermood by Forss",
        author_name: "Forss",
        thumbnail_url: "https://i1.sndcdn.com/artworks.jpg",
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const details = await getSoundcloudDetails("https://soundcloud.com/forss/flickermood")

    expect(details).toEqual({
      soundcloudUrl: "https://soundcloud.com/forss/flickermood",
      title: "Flickermood by Forss",
      channel: "Forss",
      thumbnail: "https://i1.sndcdn.com/artworks.jpg",
      durationSec: null,
    })
    const requested = new URL(String(fetchMock.mock.calls[0][0]))
    expect(requested.origin + requested.pathname).toBe("https://soundcloud.com/oembed")
    expect(requested.searchParams.get("url")).toBe("https://soundcloud.com/forss/flickermood")
  })

  it("devuelve null si la pista no existe", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })))
    expect(await getSoundcloudDetails("https://soundcloud.com/forss/no-existe")).toBeNull()
  })

  it("lanza error si SoundCloud no responde", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })))
    await expect(getSoundcloudDetails("https://soundcloud.com/forss/flickermood")).rejects.toThrow()
  })
})

describe("addToQueueSchema con SoundCloud", () => {
  it("acepta una pista de SoundCloud o un vídeo de YouTube, pero no ambos ni ninguno", () => {
    expect(
      addToQueueSchema.safeParse({ soundcloudUrl: "https://soundcloud.com/forss/flickermood" })
        .success
    ).toBe(true)
    expect(addToQueueSchema.safeParse({ youtubeId: "abc" }).success).toBe(true)
    expect(
      addToQueueSchema.safeParse({ youtubeId: "abc", soundcloudUrl: "https://soundcloud.com/a/b" })
        .success
    ).toBe(false)
    expect(addToQueueSchema.safeParse({ streamerId: "s1" }).success).toBe(false)
  })
})
