import { prisma } from "@/lib/prisma"

/** Cuánto se guarda una pulsación. El reproductor la recoge en segundos. */
const KEEP_MS = 5 * 60 * 1000

/** Lote máximo que devuelve una consulta de sondeo. */
const BATCH = 50

export interface SoundTriggerEvent {
  id: number
  /** Null significa "parar todo". */
  soundId: string | null
  soundName: string | null
}

/** Registra una pulsación para el reproductor del streamer indicado. */
export async function createSoundTrigger(streamerId: string, soundId: string | null) {
  await prisma.soundTrigger.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } },
  })
  return prisma.soundTrigger.create({
    data: { streamerId, soundId },
    select: { id: true },
  })
}

/** Id de la última pulsación del streamer, o 0 si no hay ninguna. */
export async function latestSoundTriggerId(streamerId: string): Promise<number> {
  const last = await prisma.soundTrigger.findFirst({
    where: { streamerId },
    orderBy: { id: "desc" },
    select: { id: true },
  })
  return last?.id ?? 0
}

/** Pulsaciones del streamer posteriores a `afterId`, en orden. */
export async function soundTriggersAfter(
  streamerId: string,
  afterId: number
): Promise<SoundTriggerEvent[]> {
  const rows = await prisma.soundTrigger.findMany({
    where: { streamerId, id: { gt: afterId } },
    orderBy: { id: "asc" },
    take: BATCH,
    select: { id: true, soundId: true, sound: { select: { name: true } } },
  })
  return rows.map((row) => ({
    id: row.id,
    soundId: row.soundId,
    soundName: row.sound?.name ?? null,
  }))
}
