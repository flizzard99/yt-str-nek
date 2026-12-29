import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { SpinningDisc } from "@/components/player/spinning-disc"

describe("disco decorativo del reproductor", () => {
  it("gira mientras suena y se queda parado en pausa", () => {
    const { container, rerender } = render(<SpinningDisc playing thumbnail="" />)
    const disc = container.querySelector(".sakura-disc") as HTMLElement
    expect(disc.style.animationPlayState).toBe("running")

    rerender(<SpinningDisc playing={false} thumbnail="" />)
    expect(disc.style.animationPlayState).toBe("paused")
  })

  it("usa la miniatura como etiqueta y se oculta a los lectores de pantalla", () => {
    const { container } = render(
      <SpinningDisc playing thumbnail="https://img.test/cover.jpg" />
    )
    expect(container.querySelector("img")).toHaveAttribute("src", "https://img.test/cover.jpg")
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true")
  })

  it("sin miniatura muestra la etiqueta de color, sin imagen", () => {
    const { container } = render(<SpinningDisc playing thumbnail={null} />)
    expect(container.querySelector("img")).toBeNull()
  })
})
