"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import WakeSlider from "@/components/ui/wake-slider"

interface TriggerEvent {
  id: number
  soundId: string | null
  soundName: string | null
}

const VOLUME_KEY = "sakura-soundboard-volume"
const DEFAULT_VOLUME = 80
/** Cada cuánto se pregunta si hay pulsaciones nuevas. */
const POLL_MS = 500

/**
 * Reproductor de la botonera en la página del streamer: recibe las pulsaciones
 * de los pads del panel de moderación y hace sonar los clips. El volumen es
 * propio de la botonera y se guarda en este navegador.
 */
export function SoundboardPlayer({ streamerId }: { streamerId: string }) {
  const [volume, setVolume] = useState(DEFAULT_VOLUME)

  // Un elemento de audio por clip, que se clona en cada disparo para que
  // varios clips puedan sonar a la vez sin esperar a la descarga.
  const baseRef = useRef(new Map<string, HTMLAudioElement>())
  const urlsRef = useRef(new Map<string, string>())
  const pendingRef = useRef(new Map<string, Promise<HTMLAudioElement | null>>())
  const activeRef = useRef(new Set<HTMLAudioElement>())
  const volumeRef = useRef(DEFAULT_VOLUME)
  // Última pulsación ya procesada. Null hasta la primera consulta.
  const afterRef = useRef<number | null>(null)

  // El volumen guardado se lee al montar, porque localStorage no existe en el servidor
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(VOLUME_KEY)
      const saved = Number(raw)
      if (raw !== null && Number.isFinite(saved)) {
        const clamped = Math.max(0, Math.min(100, saved))
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVolume(clamped)
        volumeRef.current = clamped
      }
    } catch {
      // Sin acceso a localStorage se queda el volumen por defecto
    }
  }, [])

  // Para la botonera al salir de la página y libera los clips descargados
  useEffect(() => {
    const active = activeRef.current
    const urls = urlsRef.current
    return () => {
      active.forEach((clip) => clip.pause())
      active.clear()
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const stopAll = useCallback(() => {
    activeRef.current.forEach((clip) => clip.pause())
    activeRef.current.clear()
  }, [])

  // Descarga un clip una sola vez y lo guarda en memoria como blob: disparar
  // después no vuelve a pedir el audio al servidor.
  const loadClip = useCallback((soundId: string): Promise<HTMLAudioElement | null> => {
    const ready = baseRef.current.get(soundId)
    if (ready) return Promise.resolve(ready)
    const pending = pendingRef.current.get(soundId)
    if (pending) return pending

    const load = (async () => {
      const res = await fetch(`/api/sounds/${soundId}/audio`)
      if (!res.ok) return null
      const url = URL.createObjectURL(await res.blob())
      urlsRef.current.set(soundId, url)
      const base = new Audio(url)
      base.preload = "auto"
      baseRef.current.set(soundId, base)
      return base
    })().finally(() => pendingRef.current.delete(soundId))

    pendingRef.current.set(soundId, load)
    return load
  }, [])

  // Descarga todos los clips al abrir la página, para que sonar sea inmediato
  useEffect(() => {
    let cancelled = false
    async function preload() {
      try {
        const res = await fetch("/api/sounds", { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        for (const sound of data.sounds as Array<{ id: string }>) {
          if (cancelled) return
          void loadClip(sound.id)
        }
      } catch {
        // Sin precarga, cada clip se descarga al primer disparo
      }
    }
    void preload()
    return () => {
      cancelled = true
    }
  }, [loadClip])

  const playSound = useCallback(
    async (soundId: string, name: string | null) => {
      const base = await loadClip(soundId)
      if (!base) {
        toast.error(`No se pudo cargar "${name ?? "el clip"}"`)
        return
      }

      const clip = base.cloneNode(true) as HTMLAudioElement
      clip.volume = volumeRef.current / 100
      activeRef.current.add(clip)
      clip.onended = () => activeRef.current.delete(clip)

      clip.play().catch(() => {
        activeRef.current.delete(clip)
        toast.error(`No se pudo reproducir "${name ?? "el clip"}"`)
      })
    },
    [loadClip]
  )

  // Sondeo de pulsaciones nuevas. La primera consulta solo marca el punto de
  // partida: no se repiten los clips disparados antes de abrir la página.
  useEffect(() => {
    let cancelled = false
    let busy = false
    afterRef.current = null

    async function poll() {
      if (busy) return
      busy = true
      try {
        const after = afterRef.current
        const query = after === null ? "" : `&after=${after}`
        const res = await fetch(
          `/api/sounds/triggers?streamerId=${encodeURIComponent(streamerId)}${query}`,
          { cache: "no-store" }
        )
        if (!res.ok || cancelled) return
        const data = await res.json()
        if (after === null) {
          afterRef.current = data.latest
          return
        }
        for (const event of data.triggers as TriggerEvent[]) {
          afterRef.current = event.id
          if (event.soundId) await playSound(event.soundId, event.soundName)
          else stopAll()
        }
      } catch {
        // Un fallo puntual se recupera en el siguiente sondeo
      } finally {
        busy = false
      }
    }

    void poll()
    const id = window.setInterval(() => void poll(), POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [streamerId, playSound, stopAll])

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

  return (
    <Card className="aspect-square gap-0 border-2 border-border/60 py-0">
      <CardHeader className="gap-1 px-4 pt-4 pb-2">
        <CardTitle className="font-heading text-base">Botonera</CardTitle>
        <CardDescription>Volumen de los clips del moderador.</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-center gap-4 p-4">
        <WakeSlider
          value={volume}
          onChange={changeVolume}
          min={0}
          max={100}
          step={1}
          bars={20}
          height={56}
          restHeight={10}
          gap={3}
          fillColor="#f9a8d4"
          trackColor="#27272a"
          showValue
          formatValue={(v: number) => `${v}%`}
          ariaLabel="Volumen de la botonera"
        />
        <Button variant="outline" size="sm" onClick={stopAll} aria-label="Parar todos los clips">
          <Square className="fill-current" />
          Parar todo
        </Button>
      </CardContent>
    </Card>
  )
}
