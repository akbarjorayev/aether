// Shapes returned by the Python API (aether/server.py). Keep in sync with the dataclasses there.

export interface WifiConnection {
  adapter: string
  adapter_description: string
  adapter_mac: string
  state: string
  ssid: string | null
  bssid: string | null
  band: string | null
  channel: number | null
  radio_type: string | null
  authentication: string | null
  cipher: string | null
  receive_mbps: number | null
  transmit_mbps: number | null
  signal_percent: number | null
  rssi_dbm: number | null
  profile: string | null
  phone_hotspot_hint?: string | null
}

export interface NetworkInterface {
  index: number
  alias: string
  description: string
  ip: string
  prefix_length: number
  mac: string
  gateway: string | null
  dns_servers: string[]
  link_speed: string
  is_hosting_hotspot: boolean
}

export interface Overview {
  wifi: WifiConnection[]
  interfaces: NetworkInterface[]
}

export interface Device {
  ip: string
  mac: string
  role: "router" | "this-pc" | "device"
  network: string
  online: boolean
  latency_ms: number | null
  private_mac: boolean
  vendor: string | null
  hostname: string | null
}

export interface DeviceScan {
  devices: Device[]
  vendor_db_ready: boolean
  scanned_at: string
}

export interface AccessPoint {
  bssid: string
  signal_percent: number | null
  radio_type: string | null
  band: string | null
  channel: number | null
  connected_stations: number | null
}

export interface NearbyNetwork {
  ssid: string
  authentication: string | null
  encryption: string | null
  access_points: AccessPoint[]
}

export interface PingResult {
  ip: string
  sent: number
  received: number
  loss_percent: number
  min_ms: number | null
  average_ms: number | null
  max_ms: number | null
  times_ms: number[]
}

export interface SavedProfileSummary {
  name: string
  current: boolean
}

export interface SavedProfile {
  name: string
  authentication: string[]
  ciphers: string[]
  connection_mode: string | null
  mac_randomization: string | null
  cost: string | null
  has_password: boolean
  password: string | null
}

export interface PublicInfo {
  ip: string | null
  country: string | null
  server: string | null
}

export interface RouterInfo {
  name: string | null
  model: string | null
  hardware: string | null
  firmware: string | null
}

export interface DeviceUsage {
  mac: string
  name: string | null
  online_seconds: number
  download_bps: number // bytes per second
  upload_bps: number
  downloaded_bytes: number
  uploaded_bytes: number
}

export interface RouterStatus {
  uptime_seconds: number
  cpu_load_percent: number | null
  memory_percent: number | null
  wan_download_bps: number
  wan_upload_bps: number
  wan_downloaded_bytes: number
  wan_uploaded_bytes: number
  devices: DeviceUsage[]
}

export interface UsageTotal {
  mac: string
  name: string | null
  downloaded_bytes: number
  uploaded_bytes: number
}

export interface UsagePoint {
  time: number // unix seconds, start of the bucket
  downloaded_bytes: number
  uploaded_bytes: number
}

export interface UsageHistory {
  range: string
  bucket_seconds: number
  since: number
  recording_since: number | null
  devices: UsageTotal[]
  timeline: UsagePoint[]
}

export type RouterState =
  | { supported: false; reason: string; connected: false }
  | { supported: true; host: string; info: RouterInfo; connected: boolean; status: RouterStatus | null }

export type SpeedPhase = "idle" | "latency" | "download" | "upload" | "done" | "error"

export interface SpeedTestState {
  phase: SpeedPhase
  progress: number
  live_mbps: number | null
  latency_ms: number | null
  jitter_ms: number | null
  download_mbps: number | null
  upload_mbps: number | null
  public_ip: string | null
  country: string | null
  server: string | null
  error: string | null
}
