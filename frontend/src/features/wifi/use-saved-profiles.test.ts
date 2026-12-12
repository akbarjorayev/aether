import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AUTO_HIDE_MS, useSavedProfiles } from "@/features/wifi/use-saved-profiles"
import { api } from "@/lib/api"
import type { SavedProfile } from "@/lib/types"

vi.mock("@/lib/api", () => ({ api: { profile: vi.fn() } }))

const HOME: SavedProfile = {
  name: "Home", authentication: ["WPA2-Personal"], ciphers: ["CCMP"], connection_mode: null,
  mac_randomization: null, cost: null, has_password: true, password: "hunter2",
}

afterEach(() => vi.useRealTimers())

describe("useSavedProfiles", () => {
  it("reads a password only on request and forgets it when hidden again", async () => {
    vi.mocked(api.profile).mockResolvedValue(HOME)
    const onRead = vi.fn()
    const { result } = renderHook(() => useSavedProfiles(onRead))

    expect(result.current.revealed).toEqual({})
    await act(() => result.current.toggle("Home"))
    expect(result.current.revealed.Home).toEqual({ profile: HOME })
    expect(onRead).toHaveBeenCalledWith("Home")

    await act(() => result.current.toggle("Home"))
    expect(result.current.revealed).toEqual({})
    expect(JSON.stringify(result.current)).not.toContain("hunter2")
  })

  it("hides a password by itself after a while", async () => {
    vi.useFakeTimers()
    vi.mocked(api.profile).mockResolvedValue(HOME)
    const { result } = renderHook(() => useSavedProfiles(vi.fn()))
    await act(() => result.current.toggle("Home"))
    act(() => vi.advanceTimersByTime(AUTO_HIDE_MS - 1))
    expect(result.current.revealed.Home).toEqual({ profile: HOME })
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.revealed).toEqual({})
  })

  it("keeps a network hidden when it was hidden before its password arrived", async () => {
    let answer: (profile: SavedProfile) => void = () => undefined
    vi.mocked(api.profile).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const { result } = renderHook(() => useSavedProfiles(vi.fn()))
    act(() => void result.current.toggle("Home"))
    act(() => void result.current.toggle("Home"))
    await act(async () => answer(HOME))
    expect(result.current.revealed).toEqual({})
  })

  it("shows why a profile couldn't be read", async () => {
    vi.mocked(api.profile).mockRejectedValue(new Error("Windows couldn't read that saved network"))
    const { result } = renderHook(() => useSavedProfiles(vi.fn()))
    await act(() => result.current.toggle("Office"))
    expect(result.current.revealed.Office).toEqual({ error: "Windows couldn't read that saved network" })
  })
})
