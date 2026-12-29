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

  it("rechaza otros audios, imágenes y texto aunque tengan extensión .mp3", () => {
    expect(sniffAudioType(bytes("RIFF\x00\x00\x00\x00WAVEfmt "))).toBeNull()
    expect(sniffAudioType(bytes("OggS\x00\x02\x00\x00\x00\x00\x00\x00"))).toBeNull()
    expect(sniffAudioType(bytes("\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"))).toBeNull()
    expect(sniffAudioType(bytes("<html><body>no soy audio</body></html>"))).toBeNull()
  })

  it("rechaza ficheros demasiado pequeños", () => {
    expect(sniffAudioType(new Uint8Array([0x49, 0x44]))).toBeNull()
    expect(sniffAudioType(new Uint8Array([]))).toBeNull()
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
