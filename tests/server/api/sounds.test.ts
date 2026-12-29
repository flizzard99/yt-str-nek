import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GET as list, POST as upload } from "@/app/api/sounds/route"
import { DELETE as remove } from "@/app/api/sounds/[id]/route"
import { GET as audio } from "@/app/api/sounds/[id]/audio/route"
import { SOUND_MAX_BYTES } from "@/lib/sound-limits"
import { prisma } from "@/lib/prisma"
import { createUser, resetDatabase, signInAsNew, toSession } from "../../helpers/factories"
import { readJson, routeParams } from "../../helpers/http"
import { signInAs, signOut } from "../../helpers/session"

beforeEach(resetDatabase)
afterEach(() => {
  vi.unstubAllGlobals()
})

/** Un MP3 mínimo y válido de `size` bytes: cabecera ID3 y relleno. */
function mp3File(size = 64, name = "clip.mp3") {
  const data = new Uint8Array(size)
  data.set([0x49, 0x44, 0x33], 0)
  return new File([data], name, { type: "audio/mpeg" })
}

function uploadRequest(file: File | null, name?: string) {
  const form = new FormData()
  if (file) form.append("file", file)
  if (name !== undefined) form.append("name", name)
  return new Request("http://localhost:3000/api/sounds", { method: "POST", body: form })
}

async function uploadAs(role: "mod" | "admin" | "streamer", name?: string) {
  const user = await signInAsNew(role)
  const res = await upload(uploadRequest(mp3File(64), name))
  return { user, res, body: await readJson(res) }
}

describe("GET /api/sounds", () => {
  it("sin sesión responde 401", async () => {
    signOut()
    expect((await list()).status).toBe(401)
  })

  it("un streamer ve los clips y puede escucharlos, pero no subirlos", async () => {
    const mod = await createUser("mod")
    await signInAs(toSession(mod))
    await upload(uploadRequest(mp3File(64), "Aplausos"))

    await signInAsNew("streamer")
    const body = await readJson(await list())
    expect(body.sounds.map((s: { name: string }) => s.name)).toEqual(["Aplausos"])
    expect(body.sounds[0]).not.toHaveProperty("data")

    const res = await upload(uploadRequest(mp3File(64)))
    expect(res.status).toBe(403)
  })
})

describe("POST /api/sounds", () => {
  it("un mod sube un MP3 y queda con su nombre y su autor", async () => {
    const { user, res, body } = await uploadAs("mod", "Aplausos")

    expect(res.status).toBe(201)
    expect(body.sound).toMatchObject({ name: "Aplausos", uploadedById: user.id })
    const stored = await prisma.sound.findUniqueOrThrow({ where: { id: body.sound.id } })
    expect(stored.mimeType).toBe("audio/mpeg")
    expect(stored.size).toBe(64)
  })

  it("guarda la categoría elegida, o 'efectos' si no se indica", async () => {
    await signInAsNew("mod")
    const withMood = new FormData()
    withMood.append("file", mp3File(64, "risa.mp3"))
    withMood.append("mood", "chistosos")
    const chosen = await readJson(
      await upload(new Request("http://localhost/api/sounds", { method: "POST", body: withMood }))
    )
    expect(chosen.sound.mood).toBe("chistosos")

    const defaults = await readJson(await upload(uploadRequest(mp3File(64), "Gong")))
    expect(defaults.sound.mood).toBe("efectos")
  })

  it("rechaza una categoría que no existe", async () => {
    await signInAsNew("mod")
    const form = new FormData()
    form.append("file", mp3File(64))
    form.append("mood", "terror")
    const res = await upload(new Request("http://localhost/api/sounds", { method: "POST", body: form }))
    expect(res.status).toBe(400)
    expect(await prisma.sound.count()).toBe(0)
  })

  it("si no se escribe nombre, usa el del fichero sin extensión", async () => {
    const { body } = await uploadAs("admin")
    expect(body.sound.name).toBe("clip")
  })

  it("rechaza un fichero que no es MP3 aunque se llame .mp3", async () => {
    await signInAsNew("mod")
    const fake = new File(["<html>no soy audio</html>"], "falso.mp3", { type: "audio/mpeg" })

    const res = await upload(uploadRequest(fake))
    expect(res.status).toBe(400)
    expect(await prisma.sound.count()).toBe(0)
  })

  it("rechaza un WAV aunque sea audio: la botonera solo admite MP3", async () => {
    await signInAsNew("mod")
    const wav = new Uint8Array(64)
    wav.set([...new TextEncoder().encode("RIFF")], 0)
    wav.set([...new TextEncoder().encode("WAVE")], 8)

    const res = await upload(uploadRequest(new File([wav], "clip.wav", { type: "audio/wav" })))
    expect(res.status).toBe(400)
  })

  it("rechaza un envío sin fichero y un fichero vacío", async () => {
    await signInAsNew("mod")
    expect((await upload(uploadRequest(null))).status).toBe(400)
    expect((await upload(uploadRequest(new File([], "vacio.mp3")))).status).toBe(400)
  })

  it("rechaza un audio por encima del límite de tamaño", async () => {
    await signInAsNew("mod")
    const res = await upload(uploadRequest(mp3File(SOUND_MAX_BYTES + 1)))
    expect(res.status).toBe(413)
  })
})

describe("GET /api/sounds/[id]/audio", () => {
  it("devuelve el audio con su tipo real", async () => {
    await signInAsNew("mod")
    const { sound } = await readJson(await upload(uploadRequest(mp3File(64), "Gong")))

    await signInAsNew("streamer")
    const res = await audio(new Request("http://localhost/api"), routeParams({ id: sound.id }))

    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg")
    expect((await res.arrayBuffer()).byteLength).toBe(64)
  })

  it("responde 404 si el clip ya no existe", async () => {
    await signInAsNew("streamer")
    const res = await audio(new Request("http://localhost/api"), routeParams({ id: "no-existe" }))
    expect(res.status).toBe(404)
  })
})

describe("DELETE /api/sounds/[id]", () => {
  it("quien subió el clip puede borrarlo", async () => {
    await signInAsNew("mod")
    const { sound } = await readJson(await upload(uploadRequest(mp3File(64), "Propio")))

    const res = await remove(new Request("http://localhost/api"), routeParams({ id: sound.id }))
    expect(res.status).toBe(200)
    expect(await prisma.sound.count()).toBe(0)
  })

  it("otro mod no puede borrar un clip ajeno, pero un admin sí", async () => {
    const owner = await createUser("mod")
    await signInAs(toSession(owner))
    const { sound } = await readJson(await upload(uploadRequest(mp3File(64), "Ajeno")))

    await signInAsNew("mod")
    const denied = await remove(new Request("http://localhost/api"), routeParams({ id: sound.id }))
    expect(denied.status).toBe(403)
    expect(await prisma.sound.count()).toBe(1)

    await signInAsNew("admin")
    const allowed = await remove(new Request("http://localhost/api"), routeParams({ id: sound.id }))
    expect(allowed.status).toBe(200)
  })

  it("un streamer no puede borrar clips y un clip inexistente responde 404", async () => {
    await signInAsNew("streamer")
    const denied = await remove(new Request("http://localhost/api"), routeParams({ id: "x" }))
    expect(denied.status).toBe(403)

    await signInAsNew("mod")
    const missing = await remove(new Request("http://localhost/api"), routeParams({ id: "x" }))
    expect(missing.status).toBe(404)
  })
})
