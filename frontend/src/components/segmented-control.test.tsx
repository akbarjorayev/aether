import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { SegmentedControl } from "@/components/segmented-control"

const RANGES = [
  { value: "hour", label: "1 hour" },
  { value: "day", label: "24 hours" },
  { value: "week", label: "7 days" },
] as const

function Harness({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState<string>("hour")
  return (
    <SegmentedControl
      label="Range"
      value={value}
      options={RANGES}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

describe("SegmentedControl", () => {
  it("is a radio group with the current option checked", () => {
    render(<Harness />)
    expect(screen.getByRole("group", { name: "Range" })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "1 hour" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "7 days" })).not.toBeChecked()
  })

  it("reports the picked option and slides the thumb under it", async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByRole("radio", { name: "7 days" }))
    expect(onChange).toHaveBeenCalledWith("week")
    expect(screen.getByTestId("segmented-thumb").style.transform).toBe("translateX(200%)")
  })

  it("moves with the arrow keys like any radio group", async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole("radio", { name: "1 hour" }))
    await userEvent.keyboard("{ArrowRight}")
    expect(screen.getByRole("radio", { name: "24 hours" })).toBeChecked()
  })

  it("hides the thumb while nothing is picked yet", () => {
    render(<SegmentedControl label="Theme" value={null} options={RANGES} onChange={() => undefined} />)
    expect(screen.getByTestId("segmented-thumb")).toHaveClass("opacity-0")
  })
})
