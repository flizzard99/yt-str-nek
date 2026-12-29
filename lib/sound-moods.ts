/**
 * Categorías ("moods") de la botonera. Están en su propio archivo, sin
 * dependencias de servidor, para que las usen el servidor y el navegador.
 */
export const SOUND_MOODS = [
  { id: "efectos", label: "Efectos de sonido" },
  { id: "chistosos", label: "Chistosos" },
  { id: "tension", label: "Tensión" },
  { id: "enojo", label: "Enojo" },
  { id: "memes", label: "Memes" },
] as const

export type SoundMood = (typeof SOUND_MOODS)[number]["id"]

/** Categoría de los clips subidos sin elegir una. */
export const DEFAULT_MOOD: SoundMood = "efectos"

export function isSoundMood(value: unknown): value is SoundMood {
  return SOUND_MOODS.some((mood) => mood.id === value)
}

export function moodLabel(id: string): string {
  return SOUND_MOODS.find((mood) => mood.id === id)?.label ?? id
}
