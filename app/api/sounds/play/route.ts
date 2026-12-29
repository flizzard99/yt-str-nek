import { NextResponse } from "next/server"
import { PANEL_ACCESS_ROLES, requireRoles } from "@/lib/authorize"
import { prisma } from "@/lib/prisma"
import { createSoundTrigger } from "@/lib/sound-triggers"
import { resolveStreamerId } from "@/lib/streamers"

/**
 * Pulsa un pad de la botonera: el clip suena en el reproductor del streamer.
 * Sin `soundId` (null) significa "parar todo".
 */
export async function POST(req: Request) {
  // Admin, mod y streamer pueden pulsar pads; resolveStreamerId limita al
  // streamer a su propia cola, aunque pida otro id.
  const guard = await requireRoles(PANEL_ACCESS_ROLES)
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== "object" || !("soundId" in body)) {
    return NextResponse.json({ error: "Falta indicar el clip" }, { status: 400 })
  }

  const soundId = body.soundId
  if (soundId !== null && typeof soundId !== "string") {
    return NextResponse.json({ error: "Clip no válido" }, { status: 400 })
  }

  const target = await resolveStreamerId(session, body.streamerId)
  if (target instanceof NextResponse) return target

  if (soundId !== null) {
    const sound = await prisma.sound.findUnique({ where: { id: soundId }, select: { id: true } })
    if (!sound) {
      return NextResponse.json({ error: "Ese clip ya no existe" }, { status: 404 })
    }
  }

  const trigger = await createSoundTrigger(target.streamerId, soundId)
  return NextResponse.json({ id: trigger.id }, { status: 201 })
}
