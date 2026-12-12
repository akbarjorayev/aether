import { describe, expect, it } from "vitest"

import { classifyDevice, deviceName } from "@/features/devices/kinds"
import { makeDevice } from "@/test/fixtures"

describe("classifyDevice", () => {
  it("trusts the role for the router and this PC", () => {
    expect(classifyDevice(makeDevice({ role: "router", hostname: "Galaxy-S23" })).label).toBe("Router")
    expect(classifyDevice(makeDevice({ role: "this-pc" })).label).toBe("This PC")
  })

  it("guesses from the hostname and maker", () => {
    expect(classifyDevice(makeDevice({ hostname: "Galaxy-S23" })).label).toBe("Phone")
    expect(classifyDevice(makeDevice({ hostname: "iPad" })).label).toBe("Tablet")
    expect(classifyDevice(makeDevice({ vendor: "Hon Hai Precision" })).label).toBe("Computer")
    expect(classifyDevice(makeDevice({ hostname: "LivingRoom-TV" })).label).toBe("TV / media")
  })

  it("treats an unnamed private MAC as a likely phone and anything else as a device", () => {
    expect(classifyDevice(makeDevice({ private_mac: true })).label).toBe("Likely phone")
    expect(classifyDevice(makeDevice()).label).toBe("Device")
  })
})

describe("deviceName", () => {
  it("prefers the hostname, then the maker", () => {
    expect(deviceName(makeDevice({ hostname: "Laptop", vendor: "Intel" }))).toBe("Laptop")
    expect(deviceName(makeDevice({ vendor: "Intel" }))).toBe("Intel")
    expect(deviceName(makeDevice())).toBe("Unknown device")
  })
})
