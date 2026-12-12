# Aether

A read-only network dashboard for Windows. It shows your Wi-Fi connection, your real internet speed, everyone on your network (also on a phone hotspot or this PC's own Mobile Hotspot), the Wi-Fi networks around you and your saved Wi-Fi passwords. Every card has an ⓘ button that explains what you're looking at in plain language.

Backend: pure Python standard library, no `pip install`. Frontend: React, React Router, [shadcn/ui](https://ui.shadcn.com) restyled in Aether's own look (plain white or #222 with a navy accent), and [Phosphor](https://phosphoricons.com) icons. It is built once into `aether/web/`, so running Aether needs only Python. Light and dark follow your Windows setting; the switch in the header overrides it.

## Run

You need Windows 10 or 11 and Python 3.12 or newer. Double-click `Aether.bat`, or:

```powershell
python -m aether                       # opens http://127.0.0.1:8765/
python -m aether --port 9000 --no-browser
```

The server listens on `127.0.0.1` only. Nothing on your network can reach it. If the port is taken (say, Aether is already open), it stops and tells you instead of starting a second copy.

## Pages

| Page | Cards |
|---|---|
| **Overview** `/` | Link, Speed, Signal, Log |
| **Devices** `/devices` | Radar, Devices, device details |
| **Router** `/router` | Router traffic (Xiaomi / Redmi) |
| **Wi-Fi** `/wifi` | Airwaves, Channels, Saved |

One network sweep runs when Aether opens (and when you press Scan); every page reads from it, so switching pages is instant and never re-scans. A running speed test keeps going while you move between pages.

| Card | What it shows | Where the data comes from |
|---|---|---|
| **Link** | SSID, signal %/dBm, band, channel, Wi-Fi generation, link rates, security, IP, router, DNS, BSSID, MAC | `netsh wlan show interfaces`, `Get-NetIPAddress`, `Get-NetRoute` |
| **Speed** | Real download / upload / ping / jitter, public IP, test server | `speed.cloudflare.com` (about 8 s each way) |
| **Radar** | Every device; distance from the center = response time | Same data as Devices |
| **Devices** | Name, IP, MAC, maker, type guess, latency, new-device badge; search, filter, export, per-device ping | UDP sweep to trigger ARP → `Get-NetNeighbor`, reverse DNS, `ping` |
| **Signal** | Live signal graph (every 2 s, pausable) | `netsh wlan show interfaces` |
| **Channels** | 2.4 GHz crowding chart and the best of channels 1 / 6 / 11 | Nearby networks |
| **Saved** | Saved Wi-Fi networks, password on demand (hides itself after a minute) | `netsh wlan show profile … key=clear` |
| **Airwaves** | Nearby networks, security, channel, client count | `netsh wlan show networks mode=bssid` |
| **Log** | What Aether did, terminal-style | |

## Read-only by design

Aether never changes settings, disconnects devices or deletes anything. The only outbound traffic goes to the speed-test servers (public IP and speed test) and a one-time download of the MAC vendor list.

## Privacy and security

What Aether shows (your devices, addresses, saved Wi-Fi passwords) never leaves your PC and is never indexed:

- Only `127.0.0.1` is served, and only requests whose `Host` is `127.0.0.1`/`localhost` are answered, so a web page can't reach Aether through DNS tricks.
- API calls that the browser marks as coming from another website (`Sec-Fetch-Site`) are refused, so no page you visit can start scans or commands in the background.
- Every response carries a strict Content-Security-Policy (no third-party scripts, styles, fonts or connections; the one inline theme script is allowed by its hash), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex…`, same-origin COOP/CORP and a Permissions-Policy that turns off camera, mic and location. The page also has robots meta tags and `robots.txt` disallows everything.
- POSTs must be JSON (so other sites can't send them without a CORS preflight, which Aether never grants), bodies are capped at 16 KB, and the router password is read from the body only and never logged. Request logs leave out query strings.
- Errors from Windows commands are summarised; raw command output never reaches the page.
- Windows tools are started by their full path, and the router client ignores proxies and never follows a redirect to another host.

What it doesn't protect against: Aether has no login. While it's running, any program or other Windows user on the same PC can open it and see what you see, saved Wi-Fi passwords included. Close it when you're done on a shared PC. The router is reached over plain HTTP, like its own web page, so only log in on a network you trust.

Caching: files under `/assets/` have content hashes in their names and are cached for a year (`immutable`); everything else, the API included, is `no-store`.

## Layout

```
aether/
  __main__.py    composition root: builds every object and starts the server
  system/        Windows boundary: shell (commands, timeouts), wifi (netsh), network (adapters, routes, DNS), ping
  devices/       discovery (scanner), MAC helpers, maker lookup, hotspot clients
  router/        Xiaomi/Redmi router client, login session, usage history
  server/        api (routes), http (handler), security (headers, host + body guards), static (files, caching)
  speedtest.py   Cloudflare client + threaded speed test
  web/           built UI (generated by `npm run build`, don't edit)
frontend/src/
  main.tsx       entry: providers + router
  app/           shell, header, navigation, routes, page error screen
  pages/         one file per page; composes feature cards, holds no data logic
  features/      one folder per feature: its cards, hooks, state providers and tests
                 (network-scan, speed-test, activity-log, overview, devices, router, wifi, guide)
  components/    shared pieces; brand/ = Aether mark + theme switch; ui/ = shadcn components
  lib/           API client, types, formatting, errors
tests/           Python unittest suite
```

## Changing the UI

```powershell
cd frontend
npm install
npm run dev      # hot-reload UI at http://localhost:5173 (proxies /api to the Python server, so start that too)
npm run build    # writes the production UI into ../aether/web
```

After changing the inline script in `frontend/index.html`, just rebuild: the server computes its CSP hash at startup.

## Tests

```powershell
python -m unittest discover -s tests -t .   # backend
cd frontend; npm test                       # UI logic, hooks, pages (Vitest)
npm run lint
```

## Use it on your own network

Aether looks for devices by sending a small packet to every address on your local network. Use it on networks you own or are allowed to scan. The speed test uses Cloudflare's public servers, which see your internet address like any website does.

Aether is an independent project. It isn't made, endorsed or supported by Xiaomi, Cloudflare, Microsoft or Wireshark; their names only say what it works with.

## License

[MIT](LICENSE). The built UI includes other people's open-source work under their own licenses: [JavaScript packages](aether/web/third-party-licenses.md), [fonts and shadcn/ui components](aether/web/font-and-component-licenses.txt).

Found a security problem? See [SECURITY.md](SECURITY.md).
