import { prisma } from "@/lib/prisma"
import { SOUND_NAME_MAX } from "@/lib/sound-limits"
import type { SoundMood } from "@/lib/sound-moods"

/**
 * Botonera: clips de audio en MP3 que se disparan desde los pads del panel de
 * moderación y suenan en el reproductor del streamer.
 */

export const SOUND_TYPES = ["audio/mpeg"] as const
export type SoundType = (typeof SOUND_TYPES)[number]

/**
 * Comprueba por los primeros bytes que es un MP3, no el nombre ni el
 * `content-type` que declara el navegador.
 */
export function sniffAudioType(bytes: Uint8Array): SoundType | null {
  if (bytes.length < 4) return null

  // Con etiqueta ID3 al principio, o directamente una cabecera de frame
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
  const frame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0
  return id3 || frame ? "audio/mpeg" : null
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
      mood: true,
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
  mood: SoundMood
  mimeType: SoundType
  data: Uint8Array<ArrayBuffer>
  uploadedById: string
}) {
  return prisma.sound.create({
    data: {
      name: input.name,
      mood: input.mood,
      mimeType: input.mimeType,
      size: input.data.length,
      data: input.data,
      uploadedById: input.uploadedById,
    },
    select: {
      id: true,
      name: true,
      mood: true,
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
