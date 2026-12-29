import { prisma } from "@/lib/prisma"
import { SOUND_NAME_MAX } from "@/lib/sound-limits"

/**
 * Botonera: clips de audio que el streamer dispara desde el reproductor.
 */

export const SOUND_TYPES = ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4"] as const
export type SoundType = (typeof SOUND_TYPES)[number]

/**
 * Deduce el tipo real de un audio mirando sus primeros bytes, no el nombre
 * ni el `content-type` que declara el navegador.
 */
export function sniffAudioType(bytes: Uint8Array): SoundType | null {
  if (bytes.length < 12) return null

  const startsWith = (offset: number, text: string) =>
    [...text].every((ch, i) => bytes[offset + i] === ch.charCodeAt(0))

  if (startsWith(0, "RIFF") && startsWith(8, "WAVE")) return "audio/wav"
  if (startsWith(0, "OggS")) return "audio/ogg"
  if (startsWith(4, "ftyp")) return "audio/mp4"
  // MP3: con etiqueta ID3 al principio, o directamente una cabecera de frame
  if (startsWith(0, "ID3")) return "audio/mpeg"
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "audio/mpeg"

  return null
}

/** Nombre que se muestra: sin espacios sobrantes y sin pasarse de largo. */
export function soundNameFrom(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw ?? "").trim().slice(0, SOUND_NAME_MAX)
  return cleaned || fallback.slice(0, SOUND_NAME_MAX)
}

/** Clips de la botonera, sin los bytes de audio. */
export async function listSounds() {
  return prisma.sound.findMany({
    select: {
      id: true,
      name: true,
      size: true,
      createdAt: true,
      uploadedById: true,
      uploadedBy: { select: { username: true } },
    },
    orderBy: { createdAt: "asc" },
  })
}

/** Audio de un clip, o null si no existe. */
export async function getSoundAudio(id: string) {
  return prisma.sound.findUnique({
    where: { id },
    select: { data: true, mimeType: true },
  })
}

export async function createSound(input: {
  name: string
  mimeType: SoundType
  data: Uint8Array<ArrayBuffer>
  uploadedById: string
}) {
  return prisma.sound.create({
    data: {
      name: input.name,
      mimeType: input.mimeType,
      size: input.data.length,
      data: input.data,
      uploadedById: input.uploadedById,
    },
    select: {
      id: true,
      name: true,
      size: true,
      createdAt: true,
      uploadedById: true,
      uploadedBy: { select: { username: true } },
    },
  })
}

/** Quién subió un clip, o null si no existe. Lo usa el borrado para comprobar permisos. */
export async function getSoundOwner(id: string) {
  return prisma.sound.findUnique({
    where: { id },
    select: { uploadedById: true },
  })
}

export async function deleteSound(id: string): Promise<boolean> {
  const removed = await prisma.sound.deleteMany({ where: { id } })
  return removed.count > 0
}
