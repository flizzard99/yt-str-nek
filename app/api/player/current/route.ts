import { NextResponse } from "next/server"
import { requireRoles } from "@/lib/authorize"
import { PLAYER_ROLES } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { currentPlayerSong, type PlayerSong } from "@/lib/songs"
import { resolveStreamerId } from "@/lib/streamers"

export type { PlayerSong }

/**
 * Estado del reproductor de un streamer: la canción actual y cuántas van
 * detrás. No expone el resto de la cola.
 */
export async function GET(req: Request) {
  const guard = await requireRoles(PLAYER_ROLES)
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const target = await resolveStreamerId(
    session,
    new URL(req.url).searchParams.get("streamerId")
  )
  if (target instanceof NextResponse) return target
  const { streamerId } = target

  const { current, upNext } = await currentPlayerSong(streamerId)

  // El volumen guardado viaja en la misma respuesta para no añadir una
  // segunda llamada al abrir la página. Es de quien escucha, no del streamer
  // cuya cola suena.
  //
  // Va con red de seguridad: si la columna volume no está en la base (migración
  // sin aplicar), el reproductor debe seguir dando la cola. Perder el volumen
  // guardado no puede parar la música.
  let savedVolume: number | null = null
  try {
    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { volume: true },
    })
    savedVolume = user?.volume ?? null
  } catch (error) {
    console.error("No se pudo leer el volumen guardado:", error)
  }

  return NextResponse.json({ current, upNext, savedVolume })
}
