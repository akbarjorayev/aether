import {
  CpuIcon as Cpu,
  DeviceMobileIcon as Smartphone,
  DeviceTabletIcon as Tablet,
  GameControllerIcon as Gamepad2,
  LaptopIcon as Laptop,
  PrinterIcon as Printer,
  SecurityCameraIcon as Camera,
  ShareNetworkIcon as Router,
  TelevisionSimpleIcon as Tv,
  type Icon,
} from "@phosphor-icons/react"

import type { Device } from "@/lib/types"

export type DeviceKind = "router" | "pc" | "phone" | "other"

export interface DeviceClass {
  kind: DeviceKind
  icon: Icon
  label: string
}

// Best-effort guess from the device's network name and chip maker. Order matters: first match wins.
const RULES: Array<{ pattern: RegExp } & DeviceClass> = [
  { pattern: /ipad|galaxy-?tab|\btab\b|-tab-|tablet|mediapad|matepad/i, kind: "phone", icon: Tablet, label: "Tablet" },
  {
    pattern: /iphone|android|galaxy|redmi|poco|pixel|xiaomi-?\d|huawei|honor|oneplus|oppo|vivo|realme|motorola|nokia|tecno|infinix|\bnote\b|-note-|(^|-)s\d{2}(-|$)|(^|-)a\d{2}(-|$)/i,
    kind: "phone", icon: Smartphone, label: "Phone",
  },
  { pattern: /\btv\b|-tv|chromecast|roku|bravia|webos|tizen|firetv|mibox/i, kind: "other", icon: Tv, label: "TV / media" },
  { pattern: /printer|epson|canon|brother|laserjet|deskjet|officejet/i, kind: "other", icon: Printer, label: "Printer" },
  { pattern: /playstation|xbox|nintendo/i, kind: "other", icon: Gamepad2, label: "Console" },
  { pattern: /camera|ipcam|hikvision|dahua|ezviz/i, kind: "other", icon: Camera, label: "Camera" },
  {
    pattern: /desktop|laptop|(^|-)pc\b|macbook|imac|thinkpad|surface|asus|lenovo|dell|acer|\bmsi\b|intel|liteon|azurewave|hon hai|realtek/i,
    kind: "pc", icon: Laptop, label: "Computer",
  },
]

export function classifyDevice(device: Device): DeviceClass {
  if (device.role === "router") return { kind: "router", icon: Router, label: "Router" }
  if (device.role === "this-pc") return { kind: "pc", icon: Laptop, label: "This PC" }
  const text = `${device.hostname ?? ""} ${device.vendor ?? ""}`
  const rule = RULES.find(({ pattern }) => pattern.test(text))
  if (rule) return { kind: rule.kind, icon: rule.icon, label: rule.label }
  if (device.private_mac) return { kind: "phone", icon: Smartphone, label: "Likely phone" }
  return { kind: "other", icon: Cpu, label: "Device" }
}

export const deviceName = (device: Device) => device.hostname || device.vendor || "Unknown device"
