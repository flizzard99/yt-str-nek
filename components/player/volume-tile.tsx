import type { ReactNode } from "react"
import { Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Relleno de la barra, detrás de un input range transparente. */
function VolumeBarFill({ percent }: { percent: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted/70 transition-all group-hover:h-1.5 group-focus-within:h-1.5">
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-100"
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

interface VolumeTileProps {
  title: string
  volume: number
  /** Volumen al que vuelve al pulsar el botón de sonido. */
  defaultVolume: number
  onVolumeChange: (next: number) => void
  /** Nombre accesible del deslizador. */
  sliderLabel: string
  /** Nombre accesible del botón de silencio, para distinguirlo del otro cuadro. */
  muteLabel?: string
  unmuteLabel?: string
  /** Acción extra bajo el deslizador, p. ej. "Parar todo". */
  footer?: ReactNode
}

/** Cuadrado de volumen compartido por la música y la botonera del streamer. */
export function VolumeTile({
  title,
  volume,
  defaultVolume,
  onVolumeChange,
  sliderLabel,
  muteLabel = "Silenciar",
  unmuteLabel = "Activar sonido",
  footer,
}: VolumeTileProps) {
  const isMuted = volume === 0

  return (
    <div
      className="flex aspect-square w-60 flex-col justify-between rounded-xl border-2 border-border/60 bg-card p-4"
      onWheel={(e) => {
        e.preventDefault()
        onVolumeChange(volume + (e.deltaY > 0 ? -5 : 5))
      }}
    >
      <div className="flex items-center justify-between">
        <span className="font-heading text-sm font-medium">{title}</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onVolumeChange(isMuted ? defaultVolume : 0)}
          aria-label={isMuted ? unmuteLabel : muteLabel}
        >
          {isMuted ? <VolumeX /> : <Volume2 />}
        </Button>
      </div>

      <p className="text-center text-4xl font-semibold tabular-nums">{volume}%</p>

      <div className={footer ? "space-y-3" : undefined}>
        <div className="group relative">
          <VolumeBarFill percent={volume} />
          <input
            type="range"
            className="player-range"
            min={0}
            max={100}
            step={1}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label={sliderLabel}
            aria-orientation="horizontal"
            aria-valuetext={`${volume}%`}
          />
        </div>
        {footer}
      </div>
    </div>
  )
}
