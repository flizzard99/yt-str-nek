import { cn } from "@/lib/utils"

const KEYFRAMES = `@keyframes sakura-disc-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.sakura-disc{animation:none!important}}`

interface SpinningDiscProps {
  /** Gira solo mientras suena; parado, se queda en su ángulo. */
  playing: boolean
  /** Miniatura de la canción, que hace de etiqueta del disco. */
  thumbnail?: string | null
  className?: string
}

/**
 * Disco decorativo: no tiene interacción ni controla nada. Solo acompaña al
 * estado de reproducción que ya gestiona el reproductor.
 */
export function SpinningDisc({ playing, thumbnail, className }: SpinningDiscProps) {
  return (
    <div aria-hidden className={cn("relative size-14 shrink-0", className)}>
      <style>{KEYFRAMES}</style>
      <div
        className="sakura-disc absolute inset-0 rounded-full bg-zinc-900 shadow-md ring-1 ring-black/40"
        style={{
          animation: "sakura-disc-spin 1.8s linear infinite",
          animationPlayState: playing ? "running" : "paused",
        }}
      >
        {/* Surcos */}
        <div className="absolute inset-[18%] rounded-full ring-1 ring-white/10" />
        <div className="absolute inset-[30%] rounded-full ring-1 ring-white/10" />

        {/* Etiqueta: la miniatura, o un color sakura si no hay */}
        <div className="absolute inset-[28%] overflow-hidden rounded-full bg-pink-300">
          {thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail} alt="" className="size-full object-cover" />
          ) : null}
        </div>

        {/* Agujero central */}
        <div className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100" />
      </div>
    </div>
  )
}
