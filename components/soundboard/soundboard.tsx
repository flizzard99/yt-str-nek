"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Headphones, Loader2, Square, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { SOUND_MAX_BYTES } from "@/lib/sound-limits"
import { DEFAULT_MOOD, SOUND_MOODS, type SoundMood } from "@/lib/sound-moods"

export interface SoundSummary {
  id: string
  name: string
  mood: string
  size: number
  createdAt: string
  uploadedById: string | null
  uploadedBy: { username: string } | null
}

export interface SoundboardPermissions {
  /** Admin y mod pueden subir clips. */
  canUpload: boolean
  /** Quién está dentro: un clip solo lo borra quien lo subió o un admin. */
  userId: string
  isAdmin: boolean
}

interface SoundboardProps extends SoundboardPermissions {
  /** Streamer cuyo reproductor suena. Sin él, los pads no disparan. */
  streamerId: string | null
  streamerName?: string
}

/** Como el Akai MPD218: una rejilla de 4 columnas con 16 pads como mínimo. */
const PAD_COLUMNS = 4
const MIN_PADS = 16
/** Tiempo que el pad se queda encendido al dispararlo. */
const FLASH_MS = 350

/**
 * Botonera de pads del panel. Admin, mod y streamer pueden pulsarlos; subir y
 * borrar clips sigue restringido a admin y mod. Cada pulsación se envía al
 * reproductor del streamer, que es el que hace sonar el clip.
 */
export function Soundboard({
  streamerId,
  streamerName,
  canUpload,
  userId,
  isAdmin,
}: SoundboardProps) {
  const [sounds, setSounds] = useState<SoundSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [flashId, setFlashId] = useState<string | null>(null)
  const [moodFilter, setMoodFilter] = useState<SoundMood | "todos">("todos")
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const previewRef = useRef<HTMLAudioElement | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [pendingMood, setPendingMood] = useState<SoundMood>(DEFAULT_MOOD)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const loadSounds = useCallback(async () => {
    try {
      const res = await fetch("/api/sounds")
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo cargar la botonera")
        return
      }
      setSounds(data.sounds ?? [])
    } catch {
      toast.error("No se pudo cargar la botonera")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Los datos llegan del servidor tras el await, no de forma síncrona
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSounds()
  }, [loadSounds])

  useEffect(() => {
    return () => {
      previewRef.current?.pause()
    }
  }, [])

  async function trigger(soundId: string | null) {
    if (!streamerId) {
      toast.error("Elige la cola de un streamer para disparar la botonera")
      return
    }
    const res = await fetch("/api/sounds/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ streamerId, soundId }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error ?? "No se pudo disparar el clip")
    }
  }

  /**
   * Escucha el clip solo en este navegador: no se envía al reproductor del
   * streamer. Solo suena un preview a la vez.
   */
  function stopPreview() {
    previewRef.current?.pause()
    previewRef.current = null
    setPreviewingId(null)
  }

  function togglePreview(sound: SoundSummary) {
    if (previewingId === sound.id) {
      stopPreview()
      return
    }
    stopPreview()
    const audio = new Audio(`/api/sounds/${sound.id}/audio`)
    previewRef.current = audio
    setPreviewingId(sound.id)
    audio.onended = () => {
      if (previewRef.current === audio) stopPreview()
    }
    audio.play().catch(() => {
      if (previewRef.current === audio) stopPreview()
      toast.error(`No se pudo escuchar "${sound.name}"`)
    })
  }

  async function press(sound: SoundSummary) {
    try {
      await trigger(sound.id)
      setFlashId(sound.id)
      window.setTimeout(() => setFlashId((current) => (current === sound.id ? null : current)), FLASH_MS)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo disparar el clip")
    }
  }

  async function stopAll() {
    try {
      await trigger(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo parar la botonera")
    }
  }

  /** Elegir un archivo no lo sube: primero hay que confirmar su categoría. */
  function pickFile(file: File | undefined) {
    if (!file) return
    if (!/\.mp3$/i.test(file.name)) {
      toast.error("Solo se pueden subir archivos MP3")
      if (fileRef.current) fileRef.current.value = ""
      return
    }
    if (file.size > SOUND_MAX_BYTES) {
      toast.error(`El archivo supera el máximo de ${Math.round(SOUND_MAX_BYTES / 1_000_000)} MB`)
      if (fileRef.current) fileRef.current.value = ""
      return
    }
    setPendingFile(file)
    setPendingMood(DEFAULT_MOOD)
  }

  function cancelPick() {
    setPendingFile(null)
    if (fileRef.current) fileRef.current.value = ""
  }

  async function confirmUpload() {
    if (!pendingFile) return
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", pendingFile)
      form.append("mood", pendingMood)
      const res = await fetch("/api/sounds", { method: "POST", body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo subir el MP3")
        return
      }
      toast.success(`"${data.sound.name}" añadido a la botonera`)
      cancelPick()
      await loadSounds()
    } catch {
      toast.error("No se pudo subir el MP3")
    } finally {
      setUploading(false)
    }
  }

  async function remove(sound: SoundSummary) {
    try {
      const res = await fetch(`/api/sounds/${sound.id}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo borrar el clip")
        return
      }
      toast.success(`"${sound.name}" borrado`)
      await loadSounds()
    } catch {
      toast.error("No se pudo borrar el clip")
    }
  }

  const visible = moodFilter === "todos" ? sounds : sounds.filter((s) => s.mood === moodFilter)
  // El primer hueco libre es el botón de subida, si el usuario puede subir
  const slots = visible.length + (canUpload ? 1 : 0)
  const total = Math.max(MIN_PADS, Math.ceil(slots / PAD_COLUMNS) * PAD_COLUMNS)
  const emptySlots = Array.from({ length: total - visible.length }, (_, i) => i)

  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-heading text-sm font-semibold tracking-wide text-zinc-100">
            Botonera
          </h2>
          <p className="truncate text-xs text-zinc-500">
            {streamerId
              ? `Suena en el reproductor de ${streamerName ?? "el streamer"}`
              : "Elige una cola para disparar los clips"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canUpload && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".mp3,audio/mpeg"
                className="hidden"
                aria-label="Archivo MP3"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-zinc-100"
              >
                {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
                Subir MP3
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void stopAll()}
            aria-label="Parar todos los clips"
            className="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <Square className="fill-current" />
            Parar todo
          </Button>
        </div>
      </header>

      <nav aria-label="Categorías de la botonera" className="flex flex-wrap gap-1.5 border-b border-zinc-800 px-4 py-2.5">
        {[{ id: "todos", label: "Todos" }, ...SOUND_MOODS].map((mood) => {
          const active = moodFilter === mood.id
          return (
            <button
              key={mood.id}
              type="button"
              aria-pressed={active}
              onClick={() => setMoodFilter(mood.id as SoundMood | "todos")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                active
                  ? "border-pink-400/70 bg-pink-500/20 text-pink-200"
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
              )}
            >
              {mood.label}
            </button>
          )
        })}
      </nav>

      <div className="p-4">
        {pendingFile && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-pink-400/40 bg-zinc-900 p-3">
            <p className="min-w-0 flex-1 truncate text-xs text-zinc-300" title={pendingFile.name}>
              {pendingFile.name}
            </p>
            <select
              value={pendingMood}
              onChange={(e) => setPendingMood(e.target.value as SoundMood)}
              aria-label="Categoría del clip que se sube"
              className="h-8 rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-200"
            >
              {SOUND_MOODS.map((mood) => (
                <option key={mood.id} value={mood.id}>
                  {mood.label}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={uploading}
              onClick={() => void confirmUpload()}
              className="bg-pink-500 text-white hover:bg-pink-400"
            >
              {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
              Confirmar subida
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={uploading}
              onClick={cancelPick}
              className="text-zinc-400 hover:text-zinc-200"
            >
              Cancelar
            </Button>
          </div>
        )}
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-pink-400" />
          </div>
        ) : (
          <ul className="grid grid-cols-4 gap-3">
            {visible.map((sound) => {
              const canDelete = canUpload && (isAdmin || sound.uploadedById === userId)
              const lit = flashId === sound.id
              return (
                <li key={sound.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => void press(sound)}
                    disabled={!streamerId}
                    title={sound.name}
                    aria-label={sound.name}
                    className={cn(
                      "relative flex aspect-square w-full flex-col items-center justify-end overflow-hidden rounded-md border px-2 pb-3 pt-6 text-center transition-all duration-100 active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-40",
                      lit
                        ? "border-pink-400/80 bg-gradient-to-b from-pink-500/50 to-zinc-900 text-pink-50 shadow-[0_0_18px_rgba(244,114,182,0.6),inset_0_1px_0_rgba(255,255,255,0.15)]"
                        : "border-zinc-700 bg-gradient-to-b from-zinc-700 to-zinc-900 text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_3px_0_#09090b] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_0_#09090b]"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "absolute left-1/2 top-2 h-1 w-7 -translate-x-1/2 rounded-full transition-shadow duration-100",
                        lit
                          ? "bg-pink-300 shadow-[0_0_8px_2px_rgba(244,114,182,0.9)]"
                          : "bg-zinc-600"
                      )}
                    />
                    <span className="line-clamp-2 text-[11px] font-semibold uppercase leading-tight tracking-wider">
                      {sound.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePreview(sound)}
                    aria-pressed={previewingId === sound.id}
                    aria-label={
                      previewingId === sound.id
                        ? `Dejar de escuchar ${sound.name}`
                        : `Escuchar ${sound.name} solo en mi navegador`
                    }
                    title="Escuchar aquí, sin enviarlo al stream"
                    className={cn(
                      "absolute -left-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 transition-opacity hover:text-sky-300 focus-visible:opacity-100 group-hover:opacity-100",
                      previewingId === sound.id ? "text-sky-300 opacity-100" : "text-zinc-400 opacity-0"
                    )}
                  >
                    <Headphones className="h-3 w-3" />
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void remove(sound)}
                      aria-label={`Borrar ${sound.name}`}
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-400 opacity-0 transition-opacity hover:text-red-400 focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </li>
              )
            })}
            {emptySlots.map((i) =>
              canUpload && i === 0 ? (
                <li key="upload" className="aspect-square">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    aria-label="Subir MP3 a la botonera"
                    className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-pink-400/60 bg-zinc-900 text-pink-300 transition-colors hover:border-pink-300 hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                      {uploading ? "Subiendo" : "Subir MP3"}
                    </span>
                  </button>
                </li>
              ) : (
                <li
                  key={`empty-${i}`}
                  aria-hidden
                  className="aspect-square rounded-md border border-dashed border-zinc-800 bg-zinc-900/50"
                />
              )
            )}
          </ul>
        )}

        {!loading && visible.length === 0 && (
          <p className="mt-3 text-center text-xs text-zinc-500">
            {sounds.length === 0
              ? canUpload
                ? "Sube un MP3 para llenar el primer pad."
                : "Todavía no hay clips en la botonera."
              : "No hay clips en esta categoría."}
          </p>
        )}
      </div>
    </section>
  )
}
