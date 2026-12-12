import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DevicesCard } from "@/features/devices/devices-card"
import { makeDevice, makeScan } from "@/test/fixtures"

const PHONE = makeDevice({ hostname: "Sams-Phone" })

describe("DevicesCard", () => {
  it("opens a device's details from the keyboard, once", async () => {
    const onSelect = vi.fn()
    render(<DevicesCard scan={makeScan([PHONE])} error={null} freshMacs={new Set()} onSelect={onSelect} />)
    screen.getByRole("button", { name: "Sams-Phone" }).focus()
    await userEvent.keyboard("{Enter}")
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(PHONE)
  })
})
