"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Loader2, Music4, Square, Trash2, Upload, Volume2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { SOUND_MAX_BYTES, SOUND_NAME_MAX } from "@/lib/sound-limits"

export interface SoundSummary {
  id: string
  name: string
  size: number
  createdAt: string
  uploadedById: string | null
  uploadedBy: { username: string } | null
}

interface SoundboardProps {
  /** Admin y mod pueden subir clips. */
  canUpload: boolean
  /** Quién está dentro: un clip solo lo borra quien lo subió o un admin. */
  userId: string
  isAdmin: boolean
}

const VOLUME_KEY = "sakura-soundboard-volume"
const DEFAULT_VOLUME = 80

/**
 * Botonera de clips de audio. Su volumen es independiente del de la música del
 * reproductor, y se guarda en este navegador.
 */
export function Soundboard({ canUpload, userId, isAdmin }: SoundboardProps) {
  const [sounds, setSounds] = useState<SoundSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [volume, setVolume] = useState(DEFAULT_VOLUME)
  const [name, setName] = useState("")
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Un elemento de audio por clip, que se clona en cada disparo para que
  // varios clips puedan sonar a la vez sin esperar a la descarga.
  const baseRef = useRef(new Map<string, HTMLAudioElement>())
  const activeRef = useRef(new Set<HTMLAudioElement>())
  const volumeRef = useRef(DEFAULT_VOLUME)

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

  // El volumen guardado se lee al montar, porque localStorage no existe en el servidor
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(VOLUME_KEY))
      if (Number.isFinite(saved) && window.localStorage.getItem(VOLUME_KEY) !== null) {
        const clamped = Math.max(0, Math.min(100, saved))
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVolume(clamped)
        volumeRef.current = clamped
      }
    } catch {
      // Sin acceso a localStorage se queda el volumen por defecto
    }
  }, [])

  // Para la botonera al salir de la página
  useEffect(() => {
    const active = activeRef.current
    return () => {
      active.forEach((clip) => clip.pause())
      active.clear()
    }
  }, [])

  function changeVolume(next: number) {
    const value = Math.max(0, Math.min(100, next))
    setVolume(value)
    volumeRef.current = value
    activeRef.current.forEach((clip) => {
      clip.volume = value / 100
    })
    try {
      window.localStorage.setItem(VOLUME_KEY, String(value))
    } catch {
      // Sin localStorage el volumen vale para esta sesión
    }
  }

  function playSound(sound: SoundSummary) {
    let base = baseRef.current.get(sound.id)
    if (!base) {
      base = new Audio(`/api/sounds/${sound.id}/audio`)
      base.preload = "auto"
      baseRef.current.set(sound.id, base)
    }

    const clip = base.cloneNode(true) as HTMLAudioElement
    clip.volume = volumeRef.current / 100
    activeRef.current.add(clip)
    clip.onended = () => activeRef.current.delete(clip)

    clip.play().catch(() => {
      activeRef.current.delete(clip)
      toast.error(`No se pudo reproducir "${sound.name}"`)
    })
  }

  function stopAll() {
    activeRef.current.forEach((clip) => clip.pause())
    activeRef.current.clear()
  }

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const file = fileRef.current?.files?.[0]
    if (!file) {
      toast.error("Elige un archivo de audio")
      return
    }

    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      form.append("name", name)
      const res = await fetch("/api/sounds", { method: "POST", body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo subir el audio")
        return
      }
      toast.success(`"${data.sound.name}" añadido a la botonera`)
      setName("")
      if (fileRef.current) fileRef.current.value = ""
      await loadSounds()
    } catch {
      toast.error("No se pudo subir el audio")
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
      baseRef.current.delete(sound.id)
      toast.success(`"${sound.name}" borrado`)
      await loadSounds()
    } catch {
      toast.error("No se pudo borrar el clip")
    }
  }

  return (
    <Card className="gap-0 border-2 border-border/60 py-0">
      <CardHeader className="gap-1 border-b border-border/60 px-4 py-4">
        <CardTitle className="font-heading text-base">Botonera</CardTitle>
        <CardDescription>Clips de audio que suenan por encima de la música.</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 p-4">
        <div className="flex items-center gap-3">
          <Volume2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="group relative flex-1">
            <input
              type="range"
              className="player-range"
              min={0}
              max={100}
              step={1}
              value={volume}
              onChange={(e) => changeVolume(Number(e.target.value))}
              aria-label="Volumen de la botonera"
              aria-valuetext={`${volume}%`}
            />
          </div>
          <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            {volume}%
          </span>
          <Button variant="outline" size="sm" onClick={stopAll} aria-label="Parar todos los clips">
            <Square className="fill-current" />
            Parar todo
          </Button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Cargando botonera…</p>
        ) : sounds.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {canUpload
              ? "Todavía no hay clips. Sube el primero abajo."
              : "Todavía no hay clips en la botonera."}
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {sounds.map((sound) => {
              const canDelete = isAdmin || sound.uploadedById === userId
              return (
                <li key={sound.id} className="flex min-w-0 items-stretch gap-1">
                  <Button
                    variant="secondary"
                    className="h-auto min-w-0 flex-1 justify-start gap-2 py-2.5 text-left transition-transform active:scale-[0.98]"
                    onClick={() => playSound(sound)}
                    title={sound.name}
                  >
                    <Music4 className="text-primary" />
                    <span className="truncate">{sound.name}</span>
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => void remove(sound)}
                      aria-label={`Borrar ${sound.name}`}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {canUpload && (
          <form
            onSubmit={upload}
            className="space-y-3 rounded-lg border border-dashed border-border/80 p-3"
          >
            <p className="text-sm font-medium">Subir clip</p>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input
                ref={fileRef}
                type="file"
                accept=".mp3,.wav,.ogg,.m4a,audio/*"
                aria-label="Archivo de audio"
                className="h-9 text-sm"
              />
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre (opcional)"
                maxLength={SOUND_NAME_MAX}
                aria-label="Nombre del clip"
                className="h-9 text-sm"
              />
              <Button type="submit" disabled={uploading} className="h-9">
                {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
                Subir
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              MP3, WAV, OGG o M4A. Máximo {Math.round(SOUND_MAX_BYTES / 1_000_000)} MB por clip.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
