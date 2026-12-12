import {
  ArrowDownIcon as ArrowDown, ArrowUpIcon as ArrowUp, BookmarkSimpleIcon as BookMarked, BookOpenIcon as BookOpen,
  BroadcastIcon as Radio, CellSignalHighIcon as Signal, CellTowerIcon as SatelliteDish, ChartBarIcon as ChartColumn,
  CheckIcon as Check, ClockCounterClockwiseIcon as History, CpuIcon as Cpu, CrosshairIcon as Crosshair,
  CursorClickIcon as MousePointerClick, DeviceMobileIcon as Smartphone, DownloadSimpleIcon as Download,
  EyeSlashIcon as EyeOff, FactoryIcon as Factory, FingerprintIcon as Fingerprint, GaugeIcon as Gauge,
  GitForkIcon as GitFork, GlobeIcon as Globe, HardDrivesIcon as Server, HashIcon as Hash, HouseIcon as House,
  KeyIcon as KeyRound, LightbulbIcon as Lightbulb, LightningIcon as Zap, ListIcon as List, LockIcon as Lock,
  MapPinIcon as MapPin, MoonIcon as Moon, NetworkIcon as Network, PaletteIcon as Palette,
  PlugsConnectedIcon as PlugZap, PulseIcon as Activity, QuestionIcon as CircleHelp, ReceiptIcon as Receipt,
  ShareNetworkIcon as Router, ShieldCheckIcon as ShieldCheck, SparkleIcon as Sparkles, TagIcon as Tag,
  TargetIcon as Radar, TimerIcon as Timer, TrendDownIcon as TrendingDown, UsersIcon as Users,
  WaveformIcon as AudioWaveform, WifiHighIcon as Wifi, type Icon,
} from "@phosphor-icons/react"

import { formatMbps, formatMs, WIFI_GENERATIONS } from "@/lib/format"
import type { Device, NetworkInterface, PublicInfo, SavedProfileSummary, SpeedTestState, WifiConnection } from "@/lib/types"

export interface GuideState {
  wifi: WifiConnection | null
  iface: NetworkInterface | null
  speed: SpeedTestState | null
  publicInfo: PublicInfo | null
  devices: Device[] | null
  profiles: SavedProfileSummary[] | null
  bestChannel: number | null
}

interface GuideTerm {
  icon: Icon
  term: string
  text: string
  value?: (state: GuideState) => string | number | null | undefined | false
}

export interface GuideTopic {
  id: string
  icon: Icon
  title: string
  intro: string
  terms: GuideTerm[]
}

// Plain-language explanations of everything Aether shows, for someone new to networking.
export const GUIDE_TOPICS = [
  {
    id: "basics", icon: BookOpen, title: "Start here",
    intro: "Think of your home network like a building. The router is the front desk: every phone, laptop and TV inside talks to it, and it's the only door to the internet outside. Wi-Fi is the invisible hallway (radio waves) between your devices and that front desk. Aether only looks. It never changes settings, kicks anyone off, or deletes anything.",
    terms: [
      { icon: Router, term: "Router", value: (s) => s.iface?.gateway,
        text: "The box your internet provider gave you (or that you bought). It creates the Wi-Fi, hands out addresses, and passes traffic to and from the internet." },
      { icon: House, term: "Local network (LAN)",
        text: "Everything connected to your router. Your devices can see each other, but people on the internet can't see inside directly." },
      { icon: Globe, term: "Internet (WAN)",
        text: "The outside world. Your whole home shares one public address out there, and the router keeps track of which device asked for what." },
      { icon: Hash, term: "IP address", value: (s) => s.iface?.ip,
        text: "A device's address, like a room number. Local ones usually look like 192.168.x.x and only mean something inside your home." },
      { icon: Fingerprint, term: "MAC address", value: (s) => s.wifi?.adapter_mac,
        text: "A hardware ID for a network chip, written as six pairs like 00:00:5e:00:53:01. The IP can change; the MAC normally doesn't (unless the device randomizes it for privacy)." },
      { icon: Gauge, term: "Mbps",
        text: "Megabits per second: how much data moves each second. 8 Mbps is about 1 megabyte per second. A 4K video stream needs about 25 Mbps." },
      { icon: Timer, term: "ms (milliseconds)",
        text: "Thousandths of a second, used for delays. Under 30 ms feels instant; over 150 ms you'll notice lag in games and video calls." },
    ],
  },
  {
    id: "link", icon: Wifi, title: "Connection",
    intro: "This card is about the radio connection between this PC and your router: which network, how strong, and how it's protected. It is not your internet speed. For that, use the Speed card.",
    terms: [
      { icon: Wifi, term: "SSID (network name)", value: (s) => s.wifi?.ssid,
        text: "The name you pick when joining Wi-Fi. Anyone nearby can see it; it reveals nothing secret." },
      { icon: Signal, term: "Signal %", value: (s) => s.wifi?.signal_percent != null && `${s.wifi.signal_percent}%`,
        text: "How strong the router's signal is at this PC. Above 70% is great, 40–70% is fine, under 40% means slow-downs and drop-outs. Walls, floors, microwaves and distance lower it." },
      { icon: AudioWaveform, term: "RSSI (dBm)", value: (s) => s.wifi?.rssi_dbm != null && `${s.wifi.rssi_dbm} dBm`,
        text: "The same signal strength in the engineers' unit. It's negative, and closer to zero is better: -30 amazing, -50 excellent, -67 good, -75 weak, -85 barely usable." },
      { icon: Radio, term: "Band", value: (s) => s.wifi?.band,
        text: "Which radio frequency is used. 2.4 GHz goes further through walls but is slower and crowded. 5 GHz is much faster but shorter-range. 6 GHz (Wi-Fi 6E/7) is the fastest and emptiest, with the shortest range." },
      { icon: Hash, term: "Channel", value: (s) => s.wifi?.channel,
        text: "A lane inside the band. When neighbors use the same lane you share the airtime and everyone slows down. See the Channels card." },
      { icon: Zap, term: "Wi-Fi standard", value: (s) => s.wifi?.radio_type && `${WIFI_GENERATIONS[s.wifi.radio_type] ?? ""} (${s.wifi.radio_type})`,
        text: "The Wi-Fi generation in use. Wi-Fi 4 (802.11n) is from 2009, Wi-Fi 5 (ac) 2014, Wi-Fi 6 (ax) 2019, Wi-Fi 7 (be) 2024. Both the router and your PC must support a generation to use it." },
      { icon: ArrowDown, term: "Link down / up", value: (s) => s.wifi && `${s.wifi.receive_mbps} / ${s.wifi.transmit_mbps} Mbps`,
        text: "The top speed the Wi-Fi radio agreed on, like the speed limit on the road to your router. Your real internet speed is almost always lower, because your internet plan and everything beyond the router also limit it." },
      { icon: ShieldCheck, term: "Security (WPA2 / WPA3)", value: (s) => s.wifi && [s.wifi.authentication, s.wifi.cipher].filter(Boolean).join(" · "),
        text: "How the network is locked. WPA3 is the newest and strongest, WPA2 is still fine with a good password, Open means no password and no encryption. The cipher (CCMP = AES, GCMP) is the scrambling method; both are strong." },
      { icon: House, term: "Your IP and /24", value: (s) => s.iface && `${s.iface.ip}/${s.iface.prefix_length}`,
        text: "This PC's address inside your home. /24 means the first three numbers are the 'street' shared by every device here, and the last number (1–254) is the house. That's why everyone on your Wi-Fi starts with the same three numbers." },
      { icon: Router, term: "Router (gateway)", value: (s) => s.iface?.gateway,
        text: "Your router's address. Typing it into a browser usually opens the router's settings page (Aether never logs in there)." },
      { icon: BookMarked, term: "DNS", value: (s) => s.iface?.dns_servers?.join(", "),
        text: "The internet's phone book: it turns names like google.com into addresses. Usually your router answers and forwards the question to your provider." },
      { icon: SatelliteDish, term: "BSSID", value: (s) => s.wifi?.bssid,
        text: "The hardware ID of the exact router radio you're connected to. One router often has two (2.4 and 5 GHz), and mesh systems have several, all with the same name." },
      { icon: Cpu, term: "Adapter", value: (s) => s.wifi?.adapter_description,
        text: "The Wi-Fi chip inside this PC. Its age decides the best Wi-Fi standard this PC can use." },
      { icon: Smartphone, term: "Phone hotspot",
        text: "If this PC is connected to a phone sharing its mobile data, Aether says so, and Devices then shows everyone else on that hotspot. If this PC is sharing a hotspot, its guests appear too." },
    ],
  },
  {
    id: "speed", icon: Gauge, title: "Speed test",
    intro: "The speed test measures your real internet speed by downloading and uploading test data with Cloudflare, a large public internet company, for about 8 seconds each way. It uses roughly as much data as a few minutes of HD video, so be careful on a limited mobile hotspot.",
    terms: [
      { icon: ArrowDown, term: "Download", value: (s) => s.speed?.download_mbps != null && `${formatMbps(s.speed.download_mbps)} Mbps`,
        text: "How fast data comes to you: loading pages, streaming, downloading. Rough guide: 5 Mbps is OK for HD video, 25+ for 4K, 100+ is great for a busy household." },
      { icon: ArrowUp, term: "Upload", value: (s) => s.speed?.upload_mbps != null && `${formatMbps(s.speed.upload_mbps)} Mbps`,
        text: "How fast data goes from you: video calls, sending files, cloud backups. Usually lower than download on home plans." },
      { icon: Timer, term: "Ping (latency)", value: (s) => s.speed?.latency_ms != null && `${formatMs(s.speed.latency_ms)} ms`,
        text: "How long a tiny message takes to reach the test server and come back. It matters more than speed for gaming and calls. Under 30 ms is excellent, 30–100 ms normal, over 150 ms feels laggy." },
      { icon: Activity, term: "Jitter", value: (s) => s.speed?.jitter_ms != null && `${formatMs(s.speed.jitter_ms)} ms`,
        text: "How much the ping wobbles from moment to moment. Under 10 ms means smooth calls; high jitter means choppy voice and video even when speed is fine." },
      { icon: Globe, term: "Public IP", value: (s) => s.publicInfo?.ip,
        text: "The address websites see for your whole home, shared by all your devices and assigned by your provider. It looks like 85.12.34.56 (IPv4) or a long code with colons (IPv6)." },
      { icon: Server, term: "Server", value: (s) => s.speed?.server ?? s.publicInfo?.server,
        text: "The airport-style code of the Cloudflare data center that answered (for example WAW is Warsaw). A far-away server adds ping, which is normal." },
      { icon: CircleHelp, term: "Why is it lower than the link speed?",
        text: "The link speed only covers the Wi-Fi radio between your PC and the router. Real speed is also limited by your internet plan, how many people are using it, your provider's network, and the distance to the server." },
    ],
  },
  {
    id: "radar", icon: Radar, title: "Radar",
    intro: "The radar is a picture of who is on your network. The center is your router and each dot is a device. Distance from the center shows how fast a device answers, not where it is in your home. The rings mark 1 ms, 10 ms and 100 ms; devices that didn't answer sit on the dashed outer ring.",
    terms: [
      { icon: Crosshair, term: "The sweeping beam",
        text: "Like an airport radar, dots light up as the beam passes. It spins faster while a scan runs. It's an animation; the real work is the scan." },
      { icon: Palette, term: "Icons",
        text: "Each dot shows what the device probably is: router, computer, phone, tablet, TV and so on. Faded dots are asleep." },
      { icon: Moon, term: "Asleep",
        text: "Seen recently but didn't answer this time. Phones do this a lot to save battery; it doesn't mean they left." },
      { icon: Sparkles, term: "New",
        text: "A device that joined since your first scan in this session." },
      { icon: MousePointerClick, term: "Click a dot",
        text: "Opens everything known about that device, with a Ping button to test it." },
    ],
  },
  {
    id: "devices", icon: Network, title: "Devices",
    intro: "When you press Scan, Aether knocks once on every address in your network (all 254), then reads the list Windows keeps of who answered. Your PC does the same thing every day to talk to the router, just for every address at once. It sees who is connected, not what they're doing. Only the router could see that.",
    terms: [
      { icon: Users, term: "Device count", value: (s) => s.devices && `${s.devices.length} (including your PC and router)`,
        text: "Everything that answered on your network right now. Visitors' phones, smart TVs and gadgets like smart plugs all count." },
      { icon: Tag, term: "Name",
        text: "What the device calls itself, as reported by your router (like 'iPhone' or 'Living-Room-TV'). Without a name, Aether shows the maker or 'Unknown device'." },
      { icon: Hash, term: "IP", text: "Its address in your home. Handed out by the router; it may change after a restart." },
      { icon: Fingerprint, term: "MAC and private MAC",
        text: "The hardware ID of the device's network chip. Modern phones use a private (random) MAC on each Wi-Fi network for privacy, so their maker can't be identified. That's normal, not suspicious." },
      { icon: Factory, term: "Maker",
        text: "Who made the network chip, from the public registry of MAC prefixes. 'Intel' usually means a laptop; 'Xiaomi' could be a phone, router or smart gadget." },
      { icon: Timer, term: "Response time",
        text: "How quickly it replied to a ping. Your router should answer in a few ms. Phones saving battery can take 50–300 ms or not answer at all." },
      { icon: Radio, term: "Ping ×4", text: "In a device's details, sends four 'are you there?' messages and shows each reply time." },
      { icon: Download, term: "Export", text: "Saves the current device list to a JSON file, so you can compare scans later." },
      { icon: EyeOff, term: "What it can't see",
        text: "Devices on other networks (a neighbor's Wi-Fi or a phone hotspot you're not on), which websites anyone visits, or how much data they use. Guest networks with isolation also hide devices from each other." },
    ],
  },
  {
    id: "router", icon: Router, title: "Router traffic",
    intro: "Your router counts every byte each device sends and receives. Log in with the router's admin password (the one you use at 192.168.31.1, not the Wi-Fi password) and Aether reads those counters every 2 seconds. Nobody is notified, and Aether only reads; it can't block or slow anyone.",
    terms: [
      { icon: Download, term: "Download / Upload",
        text: "The big number is how much data the device moved in the period you picked; the small 'now' line is its speed at this moment. A 4K video stream is around 25 Mbps, a video call 2–4 Mbps, an idle phone a few Kbps." },
      { icon: History, term: "Periods and history",
        text: "'Live' uses the router's own counters, which restart whenever a device reconnects. The router keeps no history, so Aether records everyone's traffic every 30 seconds into a file on this PC while it's running and logged in. 1 hour / 24 hours / 7 days / 30 days read from that recording." },
      { icon: MousePointerClick, term: "Chart and clicking a device",
        text: "The chart shows the whole home's traffic over the period. Click a device in the table to chart only that device; click it again (or the x) to go back to everyone." },
      { icon: Gauge, term: "Share bar",
        text: "Each device's total compared with the biggest user in the same period." },
      { icon: Globe, term: "Internet down / up now",
        text: "The whole home's traffic through the router at this moment: everyone added together." },
      { icon: Cpu, term: "CPU and memory",
        text: "How hard the router itself is working. Constantly above 80% can make the internet feel slow for everyone." },
      { icon: ShieldCheck, term: "Your password",
        text: "Hashed (scrambled) the same way the router's own login page does it, sent only to your router, and never saved. Closing Aether or pressing Log out ends the session, so after restarting Aether you log in again." },
    ],
  },
  {
    id: "airwaves", icon: SatelliteDish, title: "Airwaves",
    intro: "Every Wi-Fi network your PC can hear nearby, even ones you can't join. Networks announce themselves constantly, so this is just listening. Click one for details.",
    terms: [
      { icon: Wifi, term: "Name / hidden network",
        text: "Most networks broadcast their name. 'Hidden network' broadcasts without one. Hiding a name doesn't make a network safer." },
      { icon: Signal, term: "Signal", text: "How loudly you hear that network here. Your own network should be among the strongest." },
      { icon: Radio, term: "Band · channel", text: "Which frequency and lane it uses. Networks on your lane compete with you for airtime." },
      { icon: Lock, term: "WPA2 / WPA3 vs open",
        text: "WPA means a password is needed and traffic is encrypted. 'Open' means anyone can join and nearby people could see unencrypted traffic." },
      { icon: Users, term: "Clients", text: "Some routers announce how many devices are on them. Only shown when the router shares it." },
      { icon: GitFork, term: "Several access points",
        text: "The same name from several radios: a dual-band router, a mesh system, or a range extender (often named with _EXT)." },
    ],
  },
  {
    id: "channels", icon: ChartColumn, title: "Channels",
    intro: "2.4 GHz Wi-Fi is split into 13 lanes (channels), but they overlap: a network on channel 3 also disturbs 1, 2, 4 and 5. Only 1, 6 and 11 don't overlap, so a router should use one of those. Taller bars mean more crowded (close, strong networks count more). Your own network is left out.",
    terms: [
      { icon: Check, term: "Best channel", value: (s) => s.bestChannel && `channel ${s.bestChannel}`,
        text: "The least crowded of 1, 6 and 11 right now. If your router is on a crowded one, you can change it on the router's settings page (Aether doesn't change anything)." },
      { icon: MapPin, term: "Your channel", value: (s) => s.wifi?.channel && `${s.wifi.band} · channel ${s.wifi.channel}`,
        text: "Where your network is now. If you're on 5 GHz, the 2.4 GHz chart matters less to you." },
      { icon: Radio, term: "5 GHz channels",
        text: "5 GHz has many more lanes that barely overlap, so crowding is rarely a problem there. That's one reason it's faster." },
    ],
  },
  {
    id: "saved", icon: KeyRound, title: "Saved networks",
    intro: "Every Wi-Fi network this PC has joined before. Windows remembers them to reconnect automatically. Press the eye to see a network's saved password and settings. They're read from this PC only and never sent anywhere.",
    terms: [
      { icon: List, term: "Saved networks", value: (s) => s.profiles && `${s.profiles.length} saved`,
        text: "Including phone hotspots you've used. Old ones are harmless; if your PC auto-joins one you no longer trust, choose 'Forget' in Windows Settings." },
      { icon: KeyRound, term: "Password",
        text: "Handy when a friend asks for the Wi-Fi password. If Windows hides it, start Aether as administrator. It hides again by itself after a minute; don't share your screen while it's visible." },
      { icon: PlugZap, term: "Connection mode", text: "'Connect automatically' means Windows joins whenever it's in range." },
      { icon: Fingerprint, term: "MAC randomization", text: "If enabled, this PC uses a fake hardware ID on that network for privacy, the same trick phones use." },
      { icon: Receipt, term: "Cost",
        text: "'Unrestricted' is normal. 'Fixed' or 'Variable' marks a metered network (like a phone hotspot) where Windows saves data by delaying updates." },
    ],
  },
  {
    id: "signal", icon: Activity, title: "Live signal",
    intro: "A live graph of your Wi-Fi signal, refreshed every 2 seconds while the page is open (pause it with the button). Walk around with the laptop to find dead spots.",
    terms: [
      { icon: TrendingDown, term: "Dips",
        text: "Short dips are normal (people walking by, doors closing). Constantly low means you're too far from the router or behind thick walls." },
      { icon: Lightbulb, term: "Improving signal",
        text: "Put the router up high and in the open, away from metal and the microwave; use 5 GHz near the router; consider a mesh system for big homes." },
      { icon: ArrowDown, term: "Link rates", text: "They change with signal strength: a weaker signal makes the radio slow down to stay reliable." },
    ],
  },
] as const satisfies readonly GuideTopic[]

export type GuideTopicId = (typeof GUIDE_TOPICS)[number]["id"]
