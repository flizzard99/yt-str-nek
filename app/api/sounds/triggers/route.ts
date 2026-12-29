import { NextResponse } from "next/server"
import { requireRoles } from "@/lib/authorize"
import { PLAYER_ROLES } from "@/lib/session"
import { latestSoundTriggerId, soundTriggersAfter } from "@/lib/sound-triggers"
import { resolveStreamerId } from "@/lib/streamers"

/**
 * Pulsaciones de la botonera del streamer posteriores a `after`. Sin `after`
 * solo devuelve el id más reciente: así el reproductor no repite pulsaciones
 * antiguas al abrirse.
 */
export async function GET(req: Request) {
  const guard = await requireRoles(PLAYER_ROLES)
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const params = new URL(req.url).searchParams
  const target = await resolveStreamerId(session, params.get("streamerId"))
  if (target instanceof NextResponse) return target
  const { streamerId } = target

  const after = params.get("after")
  if (after === null) {
    return NextResponse.json({ latest: await latestSoundTriggerId(streamerId), triggers: [] })
  }

  const afterId = Number(after)
  if (!Number.isInteger(afterId) || afterId < 0) {
    return NextResponse.json({ error: "Parámetro after no válido" }, { status: 400 })
  }

  return NextResponse.json({ triggers: await soundTriggersAfter(streamerId, afterId) })
}
