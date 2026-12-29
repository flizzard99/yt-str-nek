import { NextResponse } from "next/server"
import { requireRoles } from "@/lib/authorize"
import { PLAYER_ROLES } from "@/lib/session"
import { getSoundAudio } from "@/lib/sounds"

type Params = { params: Promise<{ id: string }> }

/**
 * El audio de un clip de la botonera. Solo lo ven los que están dentro de la
 * aplicación, igual que las fotos de perfil.
 */
export async function GET(_req: Request, { params }: Params) {
  const guard = await requireRoles(PLAYER_ROLES)
  if (guard instanceof NextResponse) return guard

  const { id } = await params
  const sound = await getSoundAudio(id)
  if (!sound) {
    return NextResponse.json({ error: "Ese clip ya no existe" }, { status: 404 })
  }

  return new NextResponse(new Blob([new Uint8Array(sound.data)], { type: sound.mimeType }), {
    headers: {
      "Content-Type": sound.mimeType,
      "Cache-Control": "private, max-age=3600",
    },
  })
}
