import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SpeedCard } from "@/features/speed-test/speed-card"
import { makeSpeedState } from "@/test/fixtures"

const NO_LINK = { down: null, up: null }

describe("SpeedCard", () => {
  it("starts with one big Go button", async () => {
    const onStart = vi.fn()
    render(<SpeedCard state={makeSpeedState()} error={null} running={false} linkRates={NO_LINK} onStart={onStart} />)
    await userEvent.click(screen.getByRole("button", { name: "Start speed test" }))
    expect(onStart).toHaveBeenCalledOnce()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("swaps the button for the dial while testing and marks the phase being measured", () => {
    const state = makeSpeedState({ phase: "download", live_mbps: 84.2, progress: 0.4, latency_ms: 12 })
    render(<SpeedCard state={state} error={null} running linkRates={NO_LINK} onStart={() => undefined} />)
    expect(screen.getByRole("img", { name: "84.2 Mbps" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Start speed test" })).not.toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Download" })).toHaveAttribute("data-active", "true")
    expect(screen.getByRole("group", { name: "Ping" })).toHaveAttribute("data-active", "false")
  })

  it("shows the results and offers to run again when done", () => {
    const state = makeSpeedState({ phase: "done", download_mbps: 312.4, upload_mbps: 48.1, latency_ms: 9, jitter_ms: 2 })
    render(<SpeedCard state={state} error={null} running={false} linkRates={NO_LINK} onStart={() => undefined} />)
    expect(screen.getByRole("group", { name: "Download" })).toHaveTextContent("312")
    expect(screen.getByRole("group", { name: "Upload" })).toHaveTextContent("48.1")
    expect(screen.getByRole("button", { name: "Run the speed test again" })).toBeInTheDocument()
  })
})
