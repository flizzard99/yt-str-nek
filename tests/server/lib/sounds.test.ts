import { describe, expect, it } from "vitest"
import { sniffAudioType, soundNameFrom } from "@/lib/sounds"

const bytes = (text: string, padding = 16) => {
  const out = new Uint8Array(text.length + padding)
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out
}

describe("sniffAudioType", () => {
  it("reconoce MP3 por su etiqueta ID3 o por la cabecera de un frame", () => {
    expect(sniffAudioType(bytes("ID3\x04\x00\x00\x00\x00\x00\x00"))).toBe("audio/mpeg")
    expect(sniffAudioType(new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      "audio/mpeg"
    )
  })

  it("reconoce WAV, OGG y M4A", () => {
    expect(sniffAudioType(bytes("RIFF\x00\x00\x00\x00WAVEfmt "))).toBe("audio/wav")
    expect(sniffAudioType(bytes("OggS\x00\x02\x00\x00\x00\x00\x00\x00"))).toBe("audio/ogg")
    expect(sniffAudioType(bytes("\x00\x00\x00\x20ftypM4A \x00\x00"))).toBe("audio/mp4")
  })

  it("rechaza imágenes, texto y ficheros demasiado pequeños", () => {
    expect(sniffAudioType(bytes("\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"))).toBeNull()
    expect(sniffAudioType(bytes("hola, esto es texto normal"))).toBeNull()
    expect(sniffAudioType(new Uint8Array([0x49, 0x44, 0x33]))).toBeNull()
  })

  it("no se deja engañar por la extensión: manda lo que hay en los bytes", () => {
    // Un fichero de texto llamado "clip.mp3" no pasa
    expect(sniffAudioType(bytes("<html><body>no soy audio</body></html>"))).toBeNull()
  })
})

describe("soundNameFrom", () => {
  it("usa el nombre escrito, o el del fichero si está vacío", () => {
    expect(soundNameFrom("  Aplausos  ", "sin-titulo")).toBe("Aplausos")
    expect(soundNameFrom("   ", "sin-titulo")).toBe("sin-titulo")
    expect(soundNameFrom(undefined, "sin-titulo")).toBe("sin-titulo")
  })

  it("recorta los nombres demasiado largos", () => {
    expect(soundNameFrom("x".repeat(200), "a")).toHaveLength(60)
  })
})
