import { act, render, screen } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppProviders } from "@/app/app-providers"
import { appRoutes } from "@/app/routes"
import { api } from "@/lib/api"
import { EMPTY_OVERVIEW, makeDevice, makeScan, makeSpeedState } from "@/test/fixtures"

vi.mock("@/lib/api", () => ({
  api: {
    overview: vi.fn(), networks: vi.fn(), devices: vi.fn(), profiles: vi.fn(), publicInfo: vi.fn(), link: vi.fn(),
    speedState: vi.fn(), startSpeedTest: vi.fn(), router: vi.fn(), routerHistory: vi.fn(),
  },
}))

const mocked = vi.mocked(api)
// The first visit to a page compiles its chunk (charts included) in the test runner; give that time.
const PAGE_LOAD = { timeout: 10_000 }

beforeEach(() => {
  mocked.overview.mockResolvedValue(EMPTY_OVERVIEW)
  mocked.networks.mockResolvedValue({ networks: [] })
  mocked.devices.mockResolvedValue(makeScan([makeDevice()]))
  mocked.profiles.mockResolvedValue({ profiles: [] })
  mocked.publicInfo.mockResolvedValue({ ip: null, country: null, server: null })
  mocked.link.mockResolvedValue({ wifi: [] })
  mocked.speedState.mockResolvedValue(makeSpeedState())
  mocked.router.mockResolvedValue({ supported: false, reason: "No router found on this network", connected: false })
})

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  render(<AppProviders><RouterProvider router={router} /></AppProviders>)
  return router
}

describe("pages", () => {
  it.each([
    ["/", "Overview"],
    ["/devices", "Devices"],
    ["/router", "Router"],
    ["/wifi", "Wi-Fi"],
  ])("%s shows the %s page", async (path, title) => {
    renderAt(path)
    expect(await screen.findByRole("heading", { level: 1, name: title }, PAGE_LOAD)).toBeInTheDocument()
  })

  it("explains an unknown address and links back home", async () => {
    renderAt("/settings")
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to overview" })).toHaveAttribute("href", "/")
  })

  it("switching pages never sweeps the network again", async () => {
    const router = renderAt("/")
    await screen.findByRole("heading", { level: 1, name: "Overview" }, PAGE_LOAD)
    await act(() => router.navigate("/devices"))
    await screen.findByRole("heading", { level: 1, name: "Devices" }, PAGE_LOAD)
    await act(() => router.navigate("/"))
    await screen.findByRole("heading", { level: 1, name: "Overview" }, PAGE_LOAD)
    expect(mocked.devices).toHaveBeenCalledTimes(1)
  })

  it("marks the current page in the navigation", async () => {
    renderAt("/wifi")
    await screen.findByRole("heading", { level: 1, name: "Wi-Fi" }, PAGE_LOAD)
    const current = screen.getAllByRole("link", { current: "page" })
    expect(current.length).toBeGreaterThan(0)
    expect(current.every((link) => link.textContent === "Wi-Fi")).toBe(true)
  })
})
