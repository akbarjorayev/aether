import { afterEach, describe, expect, it, vi } from "vitest"

import { api, ApiError, REQUEST_TIMEOUT_MS } from "@/lib/api"

const respond = (body: string, status: number) => vi.fn().mockResolvedValue(new Response(body, { status }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("api client", () => {
  it("returns the parsed body of a successful answer", async () => {
    vi.stubGlobal("fetch", respond(JSON.stringify({ ip: "1.2.3.4", country: "NL", server: "AMS" }), 200))
    await expect(api.publicInfo()).resolves.toEqual({ ip: "1.2.3.4", country: "NL", server: "AMS" })
  })

  it("uses the server's own error message", async () => {
    vi.stubGlobal("fetch", respond(JSON.stringify({ error: "Missing 'ip'" }), 400))
    await expect(api.ping("")).rejects.toMatchObject({ message: "Missing 'ip'", status: 400 })
  })

  it("explains an answer that isn't JSON instead of throwing a parse error", async () => {
    vi.stubGlobal("fetch", respond("<html>Bad gateway</html>", 502))
    const error = await api.overview().catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message: "Aether's server answered HTTP 502", status: 502 })
  })

  it("says plainly when the server can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))
    await expect(api.overview()).rejects.toMatchObject({
      message: "Can't reach Aether's server. Is it still running?",
      status: null,
    })
  })

  it("gives up on a request that never answers", async () => {
    vi.useFakeTimers()
    vi.stubGlobal("fetch", vi.fn((_: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason))
    })))
    const pending = api.overview().catch((cause: unknown) => cause)
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    const error = await pending
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toContain("took too long")
  })

  it("sends secrets in a JSON body, never in the URL", async () => {
    const fetch = respond(JSON.stringify({ supported: false, reason: "x", connected: false }), 200)
    vi.stubGlobal("fetch", fetch)
    await api.routerLogin("hunter2")
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit]
    expect(url).not.toContain("hunter2")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual({ password: "hunter2" })
  })
})
