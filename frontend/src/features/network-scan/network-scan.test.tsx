import { act, render, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { ActivityLogProvider } from "@/features/activity-log/activity-log-provider"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import { NetworkScanProvider } from "@/features/network-scan/network-scan-provider"
import { api } from "@/lib/api"
import { EMPTY_OVERVIEW, makeDevice, makeScan } from "@/test/fixtures"

vi.mock("@/lib/api", () => ({
  api: {
    overview: vi.fn(),
    networks: vi.fn(),
    devices: vi.fn(),
    profiles: vi.fn(),
    publicInfo: vi.fn(),
  },
}))

const mocked = vi.mocked(api)

function Providers({ children }: { children: ReactNode }) {
  return (
    <ActivityLogProvider>
      <NetworkScanProvider>{children}</NetworkScanProvider>
    </ActivityLogProvider>
  )
}

beforeEach(() => {
  mocked.overview.mockResolvedValue(EMPTY_OVERVIEW)
  mocked.networks.mockResolvedValue({ networks: [] })
  mocked.devices.mockResolvedValue(makeScan([makeDevice({ mac: "aa" })]))
  mocked.profiles.mockResolvedValue({ profiles: [] })
  mocked.publicInfo.mockResolvedValue({ ip: "1.2.3.4", country: "NL", server: "AMS" })
})

describe("network scan", () => {
  it("scans once when the app starts", async () => {
    const { result } = renderHook(() => useNetworkScan(), { wrapper: Providers })
    await waitFor(() => expect(result.current.scan.data?.devices).toHaveLength(1))
    expect(mocked.devices).toHaveBeenCalledTimes(1)
    expect(result.current.publicInfo.data?.ip).toBe("1.2.3.4")
  })

  it("ignores a second scan request while one is running", async () => {
    const { result } = renderHook(() => useNetworkScan(), { wrapper: Providers })
    await waitFor(() => expect(result.current.scanning).toBe(false))
    await act(async () => {
      await Promise.all([result.current.runScan(), result.current.runScan()])
    })
    expect(mocked.devices).toHaveBeenCalledTimes(2)
  })

  it("does not scan again when a page using it unmounts and mounts", async () => {
    function Page() {
      useNetworkScan()
      return null
    }
    const { rerender } = render(<Providers><Page /></Providers>)
    await waitFor(() => expect(mocked.devices).toHaveBeenCalledTimes(1))
    rerender(<Providers>{null}</Providers>)
    rerender(<Providers><Page /></Providers>)
    await act(async () => undefined)
    expect(mocked.devices).toHaveBeenCalledTimes(1)
  })

  it("marks devices that show up in a later scan as new and logs them", async () => {
    const { result } = renderHook(() => ({ scan: useNetworkScan(), log: useActivityLog() }), { wrapper: Providers })
    await waitFor(() => expect(result.current.scan.scanning).toBe(false))
    mocked.devices.mockResolvedValue(makeScan([makeDevice({ mac: "aa" }), makeDevice({ mac: "bb", hostname: "Pixel-8", ip: "192.168.31.77" })]))
    await act(() => result.current.scan.runScan())
    expect(result.current.scan.freshMacs).toEqual(new Set(["bb"]))
    expect(result.current.scan.sightingOf("aa")?.count).toBe(2)
    expect(result.current.log.entries.some((entry) => entry.message === "new device: Pixel-8 (192.168.31.77)")).toBe(true)
  })

  it("keeps the previous data and reports the error when a scan fails", async () => {
    const { result } = renderHook(() => useNetworkScan(), { wrapper: Providers })
    await waitFor(() => expect(result.current.scan.data).not.toBeNull())
    mocked.devices.mockRejectedValue(new Error("netsh timed out"))
    await act(() => result.current.runScan())
    expect(result.current.scan.data?.devices).toHaveLength(1)
    expect(result.current.scan.error).toBe("netsh timed out")
  })
})
