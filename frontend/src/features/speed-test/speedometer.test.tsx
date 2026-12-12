import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Speedometer } from "@/features/speed-test/speedometer"

describe("Speedometer", () => {
  it("reads out the value and points the needle at it", () => {
    render(<Speedometer fraction={0.75} value="312" unit="Mbps" />)
    expect(screen.getByRole("img", { name: "312 Mbps" })).toBeInTheDocument()
    expect(screen.getByTestId("speedometer-needle").style.transform).toBe("rotate(60deg)")
  })

  it("labels the scale", () => {
    render(<Speedometer fraction={0} value="—" unit="Mbps" />)
    for (const label of ["0", "10", "100", "1k"]) expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.getByTestId("speedometer-needle").style.transform).toBe("rotate(-120deg)")
  })
})
