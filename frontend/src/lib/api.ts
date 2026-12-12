import type {
  DeviceScan,
  NearbyNetwork,
  Overview,
  PingResult,
  PublicInfo,
  RouterState,
  SavedProfile,
  SavedProfileSummary,
  SpeedTestState,
  UsageHistory,
  WifiConnection,
} from "@/lib/types"

// Longer than the server's own 25 s limit per Windows command, so the server's clearer error arrives first.
export const REQUEST_TIMEOUT_MS = 30_000
// A sweep wakes up to 254 addresses, waits for replies, then pings and names every device it found.
export const SCAN_TIMEOUT_MS = 90_000
const UNREACHABLE = "Can't reach Aether's server. Is it still running?"

/** Every failure of a call to Aether's own server, with a message that can be shown to the user as is. */
export class ApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

const postJson = (body: object = {}): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
})

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const response = await send(path, init, timeoutMs)
  const body = parseJson(await response.text())
  if (!response.ok) {
    const message = typeof body?.error === "string" ? body.error : `Aether's server answered HTTP ${response.status}`
    throw new ApiError(message, response.status)
  }
  if (body === null) throw new ApiError(`Aether's server answered HTTP ${response.status} without data`, response.status)
  return body as T
}

async function send(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(path, { ...init, signal: controller.signal })
  } catch {
    const message = controller.signal.aborted ? `Aether's server took too long to answer (over ${timeoutMs / 1000} s)` : UNREACHABLE
    throw new ApiError(message, null)
  } finally {
    clearTimeout(timer)
  }
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Aether's local API. Everything is read-only except starting a speed test. */
export const api = {
  overview: () => request<Overview>("/api/overview"),
  link: () => request<{ wifi: WifiConnection[] }>("/api/link"),
  networks: () => request<{ networks: NearbyNetwork[] }>("/api/networks"),
  devices: () => request<DeviceScan>("/api/devices", {}, SCAN_TIMEOUT_MS),
  ping: (ip: string) => request<PingResult>(`/api/ping?ip=${encodeURIComponent(ip)}`),
  profiles: () => request<{ profiles: SavedProfileSummary[] }>("/api/profiles"),
  profile: (name: string) => request<SavedProfile>(`/api/profile?name=${encodeURIComponent(name)}`),
  publicInfo: () => request<PublicInfo>("/api/public"),
  speedState: () => request<SpeedTestState>("/api/speedtest"),
  startSpeedTest: () => request<SpeedTestState & { started: boolean }>("/api/speedtest", postJson()),
  router: () => request<RouterState>("/api/router"),
  routerLogin: (password: string) => request<RouterState>("/api/router/login", postJson({ password })),
  routerLogout: () => request<RouterState>("/api/router/logout", postJson()),
  routerHistory: (range: string, mac: string | null) =>
    request<UsageHistory>(`/api/router/history?${new URLSearchParams(mac ? { range, mac } : { range })}`),
}
