import { beforeEach, describe, expect, it } from "vitest"
import { POST as play } from "@/app/api/sounds/play/route"
import { GET as triggers } from "@/app/api/sounds/triggers/route"
import { prisma } from "@/lib/prisma"
import { createUser, resetDatabase, signInAsNew, toSession } from "../../helpers/factories"
import { readJson } from "../../helpers/http"
import { signInAs, signOut } from "../../helpers/session"

beforeEach(resetDatabase)

function playRequest(body: unknown) {
  return new Request("http://localhost:3000/api/sounds/play", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

function pollRequest(params: Record<string, string>) {
  const query = new URLSearchParams(params).toString()
  return new Request(`http://localhost:3000/api/sounds/triggers?${query}`)
}

async function createSound(name = "Gong") {
  return prisma.sound.create({
    data: { name, mimeType: "audio/mpeg", size: 3, data: new Uint8Array([0x49, 0x44, 0x33]) },
  })
}

describe("POST /api/sounds/play", () => {
  it("un mod dispara un clip para el streamer indicado", async () => {
    const streamer = await createUser("streamer")
    const sound = await createSound()
    await signInAsNew("mod")

    const res = await play(playRequest({ streamerId: streamer.id, soundId: sound.id }))

    expect(res.status).toBe(201)
    const stored = await prisma.soundTrigger.findMany()
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ streamerId: streamer.id, soundId: sound.id })
  })

  it("sin soundId es 'parar todo' y se guarda sin clip", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("admin")

    const res = await play(playRequest({ streamerId: streamer.id, soundId: null }))

    expect(res.status).toBe(201)
    expect(await prisma.soundTrigger.findFirst({ where: { soundId: null } })).not.toBeNull()
  })

  it("un streamer dispara un clip en su propio reproductor, aunque pida otro", async () => {
    const mine = await createUser("streamer")
    const other = await createUser("streamer")
    const sound = await createSound()
    await signInAs(toSession(mine))

    const res = await play(playRequest({ streamerId: other.id, soundId: sound.id }))

    expect(res.status).toBe(201)
    const stored = await prisma.soundTrigger.findMany()
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ streamerId: mine.id, soundId: sound.id })
  })

  it("un streamer puede parar todos los clips de su reproductor", async () => {
    const streamer = await createUser("streamer")
    await signInAs(toSession(streamer))

    const res = await play(playRequest({ streamerId: streamer.id, soundId: null }))

    expect(res.status).toBe(201)
    expect(await prisma.soundTrigger.findFirst({ where: { soundId: null } })).not.toBeNull()
  })

  it("responde 400 si falta el clip o no es texto, y 404 si el clip o el streamer no existen", async () => {
    const streamer = await createUser("streamer")
    await signInAsNew("mod")

    expect((await play(playRequest({ streamerId: streamer.id }))).status).toBe(400)
    expect((await play(playRequest({ streamerId: streamer.id, soundId: 7 }))).status).toBe(400)
    expect((await play(playRequest({ streamerId: streamer.id, soundId: "no" }))).status).toBe(404)
    expect((await play(playRequest({ streamerId: "nadie", soundId: null }))).status).toBe(404)
  })
})

describe("GET /api/sounds/triggers", () => {
  it("sin 'after' solo marca el punto de partida, sin repetir pulsaciones antiguas", async () => {
    const streamer = await createUser("streamer")
    const sound = await createSound()
    await signInAsNew("mod")
    await play(playRequest({ streamerId: streamer.id, soundId: sound.id }))

    await signInAs(toSession(streamer))
    const body = await readJson(await triggers(pollRequest({})))

    expect(body.triggers).toEqual([])
    expect(body.latest).toBeGreaterThan(0)
  })

  it("devuelve las pulsaciones nuevas con el nombre del clip, en orden", async () => {
    const streamer = await createUser("streamer")
    const gong = await createSound("Gong")
    const aplausos = await createSound("Aplausos")
    await signInAsNew("mod")
    const start = await readJson(
      await triggers(pollRequest({ streamerId: streamer.id }))
    )
    expect(start.latest).toBe(0)

    await play(playRequest({ streamerId: streamer.id, soundId: gong.id }))
    await play(playRequest({ streamerId: streamer.id, soundId: null }))
    await play(playRequest({ streamerId: streamer.id, soundId: aplausos.id }))

    const body = await readJson(
      await triggers(pollRequest({ streamerId: streamer.id, after: String(start.latest) }))
    )
    expect(body.triggers.map((t: { soundName: string | null }) => t.soundName)).toEqual([
      "Gong",
      null,
      "Aplausos",
    ])
    expect(body.triggers[1].soundId).toBeNull()
  })

  it("un streamer solo ve sus propias pulsaciones, aunque pida otro id", async () => {
    const mine = await createUser("streamer")
    const other = await createUser("streamer")
    const sound = await createSound()
    await signInAsNew("mod")
    await play(playRequest({ streamerId: other.id, soundId: sound.id }))

    await signInAs(toSession(mine))
    const body = await readJson(
      await triggers(pollRequest({ streamerId: other.id, after: "0" }))
    )
    expect(body.triggers).toEqual([])
  })

  it("un mod debe indicar el streamer y un after no válido da 400", async () => {
    await signInAsNew("mod")
    expect((await triggers(pollRequest({}))).status).toBe(400)

    const streamer = await createUser("streamer")
    expect(
      (await triggers(pollRequest({ streamerId: streamer.id, after: "-3" }))).status
    ).toBe(400)
  })

  it("sin sesión responde 401", async () => {
    signOut()
    expect((await triggers(pollRequest({ after: "0" }))).status).toBe(401)
  })
})
