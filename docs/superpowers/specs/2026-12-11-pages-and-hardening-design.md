# Aether: pages, cleanup and hardening

Date: 2026-12-11

## Intent

Aether is a local, read-only Windows network dashboard: a Python standard-library server on `127.0.0.1:8765`
serving a React UI built into `aether/web/`. Today every card sits on one long page and the UI ships as one
957 KB script. The owner wants:

1. **Pages.** Split the single page into separate pages, keeping every feature.
2. **Editable code.** Code a senior engineer would write: UI, logic and data separated; SOLID/KISS/DRY applied
   with judgment (see the owner's global coding standards).
3. **Speed.** The app should feel instant. Load only what the current page needs.
4. **Privacy (most important).** No user information may reach search engines, the web or AI chats. The page
   must never be indexable.
5. **Security and reliability.** Find where it can crash or leak, and fix it.
6. **Its own brand, no "AI slop".** Fonts, colors, radii and details that make people say "that's Aether",
   instead of the stock shadcn look. Navy blue accent ("premium"). Light and dark themes that follow the user's
   OS setting.
7. **Healthy dependencies.** Up-to-date versions, `npm audit` clean where fixable.
8. **Tests.** Logic tests on both sides, plus frontend tests where they earn their place.

## Goals

- Four pages, as approved by the owner:
  1. **Overview** (`/`): Link card, Speed card, Signal card, Log card.
  2. **Devices** (`/devices`): Radar card, Devices card, the device detail sheet.
  3. **Router** (`/router`): Router traffic card (live + history).
  4. **Wi-Fi** (`/wifi`): Channels card, Airwaves card, Saved networks card.
- A shared app shell on every page: header (SSID / local IP / public IP badges, Guide, Scan, theme toggle) and
  navigation between the four pages, with the active page marked.
- Shared state survives page switches: scan results, "new device" tracking (sightings, fresh MACs, scan count),
  the activity log, the speed-test state and the overview/networks/profiles/public-info data. Switching pages
  never triggers a new network sweep.
- Each page's code is loaded on demand. The chart library (recharts) is loaded only by pages that draw charts.
- Privacy and security hardening listed below, with regression tests.
- Every existing feature keeps working, every existing test still passes.

## Non-goals

- SEO or GEO. Aether is bound to `127.0.0.1`; no crawler can reach it, so search optimization has no audience.
  We only make sure it can never be indexed.
- New features or new cards. Cards keep their content; their look changes only through the brand system below.
- Changing the framework. We stay on Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui.
- Git setup, GitHub, CI. The project is not a git repo yet; the owner will add that later.

## Anti-goals (a failure even if it "works")

- Any request leaving the PC that it does not make today. Allowed outbound traffic stays exactly:
  `speed.cloudflare.com` (speed test + public IP) and the one-time `wireshark.org` vendor list download.
  No CDN fonts, analytics, error reporting or prefetch to third parties.
- Secrets (Wi-Fi passwords, router password, router session token) ending up in logs, URLs, browser storage,
  error messages or the browser history.
- Navigating between pages resets the log, re-scans the network or forgets which devices are new.
- A bigger first load than today for the Overview page.

## Constraints

- Runtime needs only Python (stdlib only, no `pip install`). Node is a build-time tool only.
- The built UI is committed into `aether/web/` and served by `aether/server.py`.
- Windows only (`netsh`, PowerShell, `ping`).
- Owner's standards: class-based design on the Python side with injected dependencies, small focused units,
  no magic numbers/strings, guard clauses, fail fast, comments explain why. Change only what the task needs;
  report unrelated issues instead of fixing them, except where they are crash/leak bugs (which are in scope).
- Files are changed with the Edit/Write tools only.

## Approaches considered (routing)

| Approach | Trade-offs | Decision |
|---|---|---|
| **A. React Router, lazy-loaded route modules** | Real URLs, back/forward and bookmarks work, per-page code splitting, a library every React developer knows. Costs ~15 KB gzipped and a server change: unknown non-API GET paths must return `index.html`. | **Chosen by the owner.** |
| B. Hand-written hash router (`#/devices`) | No dependency, no server change. Uglier URLs; we own routing code a library already does well. | Rejected. |
| C. Multi-page build (separate HTML entries) | Full isolation, but every navigation reloads the app: re-scan, log and "new device" tracking lost. Breaks "keep every feature" and "fast". | Rejected. |

Framework: the owner asked about CRA / Vite / Next.js. We stay on **Vite**: static output served by the Python
server, fastest builds, native code splitting. Next.js's SSR/SEO advantages don't apply to a localhost tool and
would add a Node runtime; CRA is deprecated.

## Design

### Frontend structure

```
frontend/src/
  main.tsx                 providers + router mount
  app/
    router.tsx             route table; each page is React.lazy(() => import(...))
    app-shell.tsx          header + nav + <Outlet/> + global dialogs (guide, device sheet)
    nav.tsx                the four page links
  pages/
    overview-page.tsx      Link, Speed, Signal, Log
    devices-page.tsx       Radar, Devices
    router-page.tsx        Router traffic
    wifi-page.tsx          Channels, Airwaves, Saved
  state/                   shared, app-lifetime state (React context providers + hooks to read them)
    dashboard-provider.tsx scan flow, overview/networks/profiles/public info, sightings
    activity-log.tsx       log entries + write()
    speed-test-provider.tsx
  features/ or components/ cards stay as presentational components (props in, JSX out)
  hooks/                   data hooks scoped to one card (router polling, usage history, signal history)
  lib/                     pure logic: api client, types, formatting, channel math, device kinds, usage rows
```

Rules:
- **UI** components receive data and callbacks through props; they do not call `api` directly. The two current
  exceptions (`SavedCard` reading a profile, `DeviceSheet` pinging) move their fetch into a hook.
- **Logic** that is pure (formatting, channel crowding, device classification, usage rows) stays in `lib/` and
  has no React import.
- **Data** access goes only through `lib/api.ts`.
- The current `useDashboard` hook is split by responsibility: activity log, scan/sightings, and the
  one-shot loads. Its public behaviour (what gets logged, when scans run) stays the same.
- Global dialogs (Guide, Device sheet) live in the app shell so the ⓘ buttons and device selection work from
  any page. Selecting a device on the Devices page opens the sheet as today.
- Polling hooks keep their existing rule (only while the tab is visible) and additionally run only while their
  page is mounted (Signal on Overview, router polling on Router). Speed-test polling continues across pages
  while a test runs, because its state lives in a provider.
- A small error boundary around each page shows "this page failed to load / crashed, reload" instead of a blank
  screen (covers a failed lazy chunk load too).

### Performance

- Route-level code splitting via `React.lazy` + `Suspense` with a light skeleton fallback.
- recharts (the largest dependency) is imported only by chart components, which are only in lazy pages.
  Overview's Signal card uses a chart, so Overview loads recharts too; that is acceptable, but the router-history
  chart and ping chart are not in the Overview bundle.
- Vite `build.rollupOptions.output.manualChunks` (or Vite 8's equivalent) separates a stable vendor chunk
  (react, react-dom, react-router) so page chunks stay small.
- The server sends `Cache-Control: public, max-age=31536000, immutable` for hashed files under `/assets/`, and
  `no-store` for `index.html` and all `/api/*` responses (API answers contain private data).
- Fonts are self-hosted already (`@fontsource-variable/geist`); keep it that way.

### Privacy (no indexing, no leaks)

Belt and braces, even though the server only listens on loopback:
- `index.html`: `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">` and
  `<meta name="referrer" content="no-referrer">`.
- Server: `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` on every response.
- `robots.txt` served from the web root: `User-agent: *` / `Disallow: /`. Also explicitly disallow common AI
  crawlers is unnecessary because `*` already covers them; keep the file minimal.
- `Referrer-Policy: no-referrer` so clicking any external link never sends `127.0.0.1` URLs with query strings.
- No third-party requests from the page (CSP enforces this, below).
- No secret is ever put in `localStorage`, `sessionStorage` or the URL. The only storage use today is the theme;
  keep it that way.
- Page `<title>` stays the generic "Aether"; it must not include SSID, IPs or device names (tab titles show up in
  browser history and sync).

### Security hardening (server)

Response headers on every response:
- `Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-<hash of the inline theme script>';
  style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self';
  frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`.
  `style-src 'unsafe-inline'` is needed because recharts and Radix-style components set inline styles. The inline
  theme script stays inline (it must run before first paint) and is allowed by hash; the hash is computed by the
  build or by the server at startup from the built `index.html` (builder's call, but it must not be hand-typed).
- `X-Frame-Options: DENY` (old browsers) and `frame-ancestors 'none'`: stops click-jacking of the "show
  password" button.
- `X-Content-Type-Options: nosniff`.
- `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`.
- `Permissions-Policy` denying camera, microphone, geolocation and similar.

Request handling:
- **Negative or non-numeric `Content-Length`** currently either hangs a server thread (`rfile.read(-1)`) or turns
  into a 500. Reject anything that isn't a non-negative integer ≤ `MAX_BODY_BYTES` with 400.
- **Secrets only in POST bodies.** `Request.require()` currently prefers the query string, so
  `POST /api/router/login?password=...` is accepted and the password lands in URL logs. Secrets (`password`)
  must be read from the body only. Query parameters stay for non-secret GETs (`ip`, `name`, `range`, `mac`).
  Saved profile passwords are returned by `GET /api/profile?name=...`; the *name* in the URL is not a secret,
  the response is `no-store`.
- **Request log never contains query strings.** `log_message` currently logs the full path at debug level;
  log method + path only.
- **SPA fallback.** A GET for an unknown path that is not under `/api/` and has no file extension returns
  `index.html` (so `/devices` reloads work). Unknown `/api/*` paths still 404 as JSON. Unknown asset paths
  (with an extension) still 404.
- Unsupported methods (PUT/DELETE/etc.) answer 405 JSON instead of the stdlib HTML error page.
- Static files: keep the traversal guard; serve `robots.txt` (`text/plain`) and `.ico`/`.png` if present.

### Reliability (crash points found)

| Where | Today | Fix |
|---|---|---|
| `shell.CommandRunner.run` | `subprocess.TimeoutExpired` and `FileNotFoundError`/`OSError` escape as generic 500 "Unexpected error". | Convert to `CommandError`/`ToolError` with a short message ("'netsh' timed out after 25 s"). |
| `shell.CommandRunner.powershell_json` | Invalid JSON from PowerShell raises `JSONDecodeError` → 500. | Convert to `ToolError`. |
| `server` POST body | Negative `Content-Length` hangs a thread; non-numeric → 500. | Validate (above). |
| `__main__` startup | Port already in use → raw traceback, window closes after `pause`. | Catch `OSError` on bind, print "Port 8765 is busy — is Aether already running? Try --port 9000." and exit non-zero. |
| `scanner.NeighborReader` | A PowerShell row missing `IPAddress`/`InterfaceIndex`/`State` raises `KeyError` → whole scan fails. | Skip malformed rows. |
| `network.build_interfaces` | Same `KeyError` risk on malformed rows. | Skip malformed rows. |
| `frontend lib/api.ts` | `response.json()` on a non-JSON answer (proxy error, HTML error page) throws a confusing `SyntaxError`. | Parse defensively; throw `Error("Server answered HTTP <status>")`. Also add a request timeout (AbortController) so a hung server doesn't leave spinners forever; scans get a longer timeout than simple reads. |
| Frontend render errors | One card throwing blanks the whole app. | Error boundary per page (above). |

### Information leaking through error messages

- `CommandError` includes the full command output. For `netsh wlan show profile ... key=clear` that output can
  contain the Wi-Fi key if the command fails part-way. Rule (builder's call, made here): only the secret-reading
  command is redacted. `WifiInspector.saved_profile` catches `CommandError` and raises a `ToolError` with a
  generic message ("Windows couldn't read that saved network"), without chaining the output into anything sent
  or logged. Other commands keep their output in error messages, because it is local-only and it is the useful
  diagnostic (e.g. "WLAN AutoConfig service is not running").
- The generic 500 handler already hides details; keep it.

### Code cleanup (only where it serves the goals)

- `aether/mac.py` duplicates `normalize_mac`, `mac_prefix`, `is_private_mac`, `is_real_device_mac` that also live
  in `scanner.py` and `vendors.py`. Make `mac.py` the single home and import from it (DRY: same knowledge in
  three places).
- `scanner.DeviceScanner` keeps "backward-compatible delegations" (`_wake_everyone`, `_read_neighbors`,
  `_describe`, `_this_pc`) with no callers. Delete them.
- `server.Handler._read_json_body/_send_json/_send` and `network.NetworkInterface.to_dict` duplicate other code
  and are unused or duplicated (`_interface_json`). Remove the duplicates; keep one.
- `server.py` stays one module but its handler pieces become small classes with one job each: security
  headers, body reader, static/SPA resolver, dispatcher. No new layers beyond that.
- `shadcn` (a CLI) is listed under `dependencies`; move it to `devDependencies` only if nothing imports it at
  runtime (`index.css` may import `shadcn/tailwind.css`; check first).

## Brand system (proposal, owner to confirm)

Subject: *aether* is the old name for the medium radio waves were once thought to travel through. Aether is an
instrument for looking at your own airwaves. Audience: a curious home user, not a network engineer (every card
has a plain-language guide). The brand should feel like a calm, precise instrument: navy, quiet surfaces, one
signature motif.

**Color** (defined as CSS variables in `index.css`, mapped onto the existing shadcn tokens so every component
picks them up):

| Token | Light | Dark | Use |
|---|---|---|---|
| Navy (accent / primary) | `#1F3A7A` | `#8FA8F0` (navy lifted so it reads on dark) | primary buttons, active nav, focus ring, chart line "you" |
| Ground (background) | `#F6F7FA` cool paper | `#0B1124` navy night | page background |
| Surface (cards) | `#FFFFFF` | `#111A33` | panels, sheets, dialogs |
| Ink (text) | `#141B2D` | `#E6EAF4` | body text |
| Muted ink | `#5B6478` | `#8E98B0` | secondary text |
| Line | `#E1E5EE` | `#1F2A47` | borders, grid lines |

Status colors for signal quality (good / fair / poor) are tuned to sit beside navy without fighting it, and
always come with a text label (never color alone). Dark mode is navy-tinted on purpose: it is the brand, not a
neutral near-black.

**Type** (self-hosted with `@fontsource`, no network requests):
- **Instrument Sans** (variable) for all UI text and headings. It replaces Geist, which is the stock shadcn font.
- **IBM Plex Mono** only where characters must line up or be copied exactly: IP addresses, MAC addresses,
  BSSIDs, passwords. Not for labels or decoration.
- Scale (rem): 0.75 / 0.8125 / 0.875 / 1 / 1.25 / 1.75 / 2.5. Numbers use tabular figures. Sentence case
  everywhere; no all-caps eyebrow labels, no "A · B · C" metadata strings where a layout would do.

**Shape:** radius follows hierarchy rather than one value everywhere: 6 px controls, 12 px panels, 18 px sheets
and dialogs, fully round only for status dots. Hairline borders instead of shadows; a single soft shadow only
on floating layers (dialogs, sheets, menus).

**Signature motif (the one bold thing):** three concentric arcs, a radio wave leaving a point. It is the logo
mark, the active-page indicator in the nav, and the loading state (arcs filling in turn, respecting
`prefers-reduced-motion`). Everything else stays quiet.

**Theme:** follows the OS setting by default (`prefers-color-scheme`). The header control becomes a 3-way
choice (System / Light / Dark) so a user who overrides it can always go back to "follow my system". Only the
theme choice is stored in `localStorage`; nothing else.

**Layout:**

```
┌──────────────────────────────────────────────────────────────┐
│ ((• Aether   Overview  Devices  Router  Wi-Fi     [Scan] ◐ ? │  sticky top bar, nav underlined by arcs
├──────────────────────────────────────────────────────────────┤
│ Overview                         HomeWiFi · 192.168.31.20    │  page title, left aligned
│ ┌──────── Link ─────────────┐ ┌──── Speed ───────┐           │
│ │                           │ │                  │           │
│ └───────────────────────────┘ └──────────────────┘           │
│ ┌──── Signal ────────────────┐ ┌──── Log ────────┐           │
└──────────────────────────────────────────────────────────────┘
```

Left-aligned content, max width ~1200 px, generous gutters; on mobile the nav collapses to a bottom tab bar.
Motion: only in response to user actions (sheet/dialog open, theme switch, scan arcs). No entrance animations.

## Dependencies

- Run `npm audit fix` (non-breaking). Today's findings: `cross-spawn` (critical) and `minimatch` (moderate),
  both pulled in by the `shadcn` CLI through `ts-morph`; they are build-time only, never shipped to the browser,
  but get fixed anyway.
- Move `shadcn` to `devDependencies` (its `shadcn/tailwind.css` import is resolved at build time).
- Bump everything to the latest version within its current major (`npm update`): vite 8.4, recharts 3.11,
  lucide-react 1.90, oxlint 1.97, plugin-react 6.3.1, fontsource, @types/react. `@types/node` stays on 24
  (matches the installed Node 24), not 26.
- New: `react-router` (routing), `@fontsource-variable/instrument-sans`, `@fontsource/ibm-plex-mono`; remove
  `@fontsource-variable/geist`. Dev: `vitest`, `@testing-library/react`, `@testing-library/user-event`,
  `jsdom`.
- Final `npm audit` must report 0 vulnerabilities, or the leftovers are listed with the reason they can't be
  fixed.

## Verification

- Python: `python -m unittest discover -s tests -t .` stays green. New tests for: security headers present on
  API, static and error responses; negative/non-numeric/oversized `Content-Length`; password in query string
  rejected for login; SPA fallback rules (page path → index.html, `/api/unknown` → 404 JSON, `/missing.js` → 404);
  405 for other methods; `CommandRunner` timeout/missing-binary/invalid-JSON become `ToolError`; malformed
  neighbor and interface rows skipped; `CommandError` messages don't carry command output to the client.
- Frontend tests (Vitest + Testing Library, `npm test`):
  - pure logic in `lib/`: formatting, channel crowding/best channel, device classification and names, usage
    rows, `api` client error handling (non-JSON answer, HTTP error, timeout);
  - shared state: the activity log caps at its limit; sightings mark a device "new" only from the second scan;
    switching pages does not trigger a new scan;
  - routing: each path renders its page, unknown path shows a not-found page with a link home.
- Frontend: `npm run lint` and `npm run build` (includes `tsc -b`) pass. Build output shows separate chunks per
  page and recharts not in the entry chunk; entry chunk size is reported before/after.
- Manual run in a browser: each page loads; navigation keeps the log and scan; refresh on `/devices` works;
  back/forward works; ⓘ guide and device sheet open from their pages; speed test continues while switching
  pages; no console CSP violations; DevTools network tab shows no third-party requests except the speed test
  (made by the server, not the browser).

## Left to the builder

- Exact file names and how the shared state providers are split, within the rules above.
- How the CSP hash for the inline theme script is produced (build step vs. server computing it at startup).
- Exact skeleton/fallback visuals for lazy pages (reuse existing `Skeleton`).
- Nav placement and style (tabs under the header or a compact link row), using existing shadcn components.
- Timeout values for API calls (named constants).
