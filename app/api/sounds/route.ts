import { NextResponse } from "next/server"
import { PANEL_ROLES, requireRoles } from "@/lib/authorize"
import { PLAYER_ROLES } from "@/lib/session"
import { SOUND_MAX_BYTES } from "@/lib/sound-limits"
import { DEFAULT_MOOD, isSoundMood } from "@/lib/sound-moods"
import { createSound, listSounds, soundNameFrom, sniffAudioType } from "@/lib/sounds"

/** Clips de la botonera. Cualquiera que pueda reproducir los ve. */
export async function GET() {
  const guard = await requireRoles(PLAYER_ROLES)
  if (guard instanceof NextResponse) return guard

  return NextResponse.json({ sounds: await listSounds() })
}

/**
 * Sube un clip a la botonera. Solo admin y mod. El tipo se deduce de los bytes
 * del fichero, no de su extensión.
 */
export async function POST(req: Request) {
  const guard = await requireRoles(PANEL_ROLES)
  if (guard instanceof NextResponse) return guard
  const { session } = guard

  const form = await req.formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No se ha enviado ningún audio" }, { status: 400 })
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "El audio está vacío" }, { status: 400 })
  }

  if (file.size > SOUND_MAX_BYTES) {
    return NextResponse.json(
      { error: "El audio es demasiado grande (máximo 4 MB)" },
      { status: 413 }
    )
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const mimeType = sniffAudioType(bytes)
  if (!mimeType) {
    return NextResponse.json(
      { error: "Ese fichero no es un audio válido (MP3, WAV, OGG o M4A)" },
      { status: 400 }
    )
  }

  const fileBase = file.name.replace(/\.[^.]+$/, "")
  const name = soundNameFrom(form?.get("name")?.toString(), fileBase)

  const moodField = form?.get("mood")?.toString() || DEFAULT_MOOD
  if (!isSoundMood(moodField)) {
    return NextResponse.json({ error: "Esa categoría no existe" }, { status: 400 })
  }

  const sound = await createSound({
    name,
    mood: moodField,
    mimeType,
    data: bytes,
    uploadedById: session.id,
  })

  return NextResponse.json({ sound }, { status: 201 })
}
