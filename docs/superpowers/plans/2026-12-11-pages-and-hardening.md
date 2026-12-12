# Aether pages, brand and hardening: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split Aether's single page into four lazy-loaded pages with an Aether brand system, harden the Python
server against leaks and crashes, and cover the logic with tests on both sides.

**Architecture:** Python keeps its injected, protocol-based classes; the HTTP layer gets small single-job
classes (security headers, body reader, static/SPA resolver). The React app gets React Router with lazy page
modules; shared app-lifetime state (activity log, scan + sightings, one-shot loads, speed test) lives in context
providers above the router so page switches never re-scan. Cards stay presentational.

**Tech Stack:** Python 3.14 stdlib + unittest; Vite 8, React 19, TypeScript, Tailwind 4, shadcn/ui, React
Router 8, Vitest + Testing Library + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-11-pages-and-hardening-design.md`

## Global Constraints

- Runtime is Python stdlib only; Node is build-time only. Built UI goes to `aether/web/`.
- Outbound traffic stays exactly: `speed.cloudflare.com` and `wireshark.org` (server-side). The browser talks
  only to its own origin (`connect-src 'self'`).
- No secret (Wi-Fi password, router password, router token) in URLs, logs, `localStorage`, error text or the
  document title. `localStorage` holds only the theme.
- Allowed brand values (verbatim from spec): navy `#1F3A7A` / dark `#8FA8F0`; ground `#F6F7FA` / `#0B1124`;
  surface `#FFFFFF` / `#111A33`; ink `#141B2D` / `#E6EAF4`; muted `#5B6478` / `#8E98B0`; line `#E1E5EE` /
  `#1F2A47`. Radii 6 px controls, 12 px panels, 18 px sheets/dialogs. Fonts Instrument Sans (UI), IBM Plex Mono
  (addresses, passwords only). Sentence case; no all-caps labels; no entrance animations.
- Theme default follows `prefers-color-scheme`; control is System / Light / Dark.
- Owner standards: classes with injected dependencies on the Python side, named constants, guard clauses,
  comments explain why, change only what the task needs. Edit files with Edit/Write only.
- The project is not a git repository yet (owner will add it later). There are no commit steps; each task ends
  with its verification instead.

## Folder structure (owner asked for it explicitly)

Organised by feature, not by technical layer. Files that change together live together.

```
aether/                         Python package
  __main__.py                   composition root + CLI
  errors.py  protocols.py       shared error types and interfaces
  server/                       HTTP boundary
    api.py                      DashboardApi: endpoints -> domain objects
    http.py                     DashboardServer + request handler
    security.py                 SecurityHeaders, request body reader, allowed hosts
    static.py                   StaticFiles (assets + SPA fallback), cache policy
  system/                       the Windows command-line boundary
    shell.py  wifi.py  network.py  ping.py
  devices/                      who is on the network
    scanner.py  vendors.py  mac.py  hotspot.py
  router/                       Xiaomi router traffic
    xiaomi.py  session.py  usage_history.py
  speedtest.py
  web/                          built UI (generated)
tests/                          mirrors the package: tests/server/, tests/system/, tests/devices/, tests/router/

frontend/src/
  main.tsx
  app/                          router, shell, nav, providers, error boundary
  pages/                        thin route modules that only compose features
  features/
    overview/                   link-card, signal-card (+ use-signal-history)
    speed-test/                 provider, speed-card
    activity-log/               provider, log-card
    network-scan/               provider, sightings
    devices/                    radar-card, devices-card, device-sheet, use-ping, kinds
    router/                     router-card, use-router, use-usage-history, usage
    wifi/                       channels-card, airwaves-card, saved-card, use-saved-profiles, channels
    guide/                      guide content, dialog, context, info-button
  components/
    ui/                         stock shadcn (path fixed by components.json)
    brand/                      arcs mark, theme switch
    (shared bits: stat, section-error, copy-button, explained-field, radial-meter)
  lib/                          cross-feature: api, types, format, utils
  test/                         vitest setup
```

Tests sit next to the code they test (`*.test.ts(x)`). Files are moved with a plain file move (content
unchanged), then imports are fixed with Edit.

## Review Focus

1. **Refreshing a deep link** (`/devices`, `/router`) must render that page, not a 404; `/api/nope` must still
   be a JSON 404 and `/assets/missing.js` a plain 404. → tests in Task 5.
2. **Leaving and returning to Devices mid-scan** must not start a second sweep or lose "new device" marks.
   → test in Task 9.
3. **Speed test started on Overview, user switches to Wi-Fi and back**: progress continues and the log still
   records each phase. → test in Task 9.
4. **Server down or answering HTML** (stopped Python, dev proxy error): every card shows a readable error, no
   spinner forever. → tests in Task 8.
5. **CSP vs. the inline theme script and recharts inline styles**: a changed `index.html` must not silently
   break the theme script. The hash is computed from the served file at startup, never hand-typed. → test in
   Task 5.

---

### Task 0: Python package layout

- [ ] **Step 1:** Move modules into `server/`, `system/`, `devices/`, `router/` as above (split `server.py` into
  `api.py`, `http.py`, `security.py`, `static.py`); move tests into mirrored folders with `__init__.py`.
- [ ] **Step 2:** Fix imports with Edit. Full suite green with the same test count (68).
- Later tasks' file paths refer to the new layout (`aether/system/shell.py`, `aether/server/http.py`, ...).

Frontend files move in Tasks 9–11 as they are touched.

### Task 1: Command boundary never leaks raw exceptions

**Files:**
- Modify: `aether/shell.py`
- Test: `tests/test_shell.py` (create)

**Interfaces:**
- Produces: `CommandRunner.run(command) -> str` raises only `CommandError` (subclass of `ToolError`);
  `CommandRunner.powershell_json(script) -> Any` raises only `ToolError`/`CommandError`.

- [ ] **Step 1: Write failing tests** in `tests/test_shell.py`, patching `subprocess.run`:
  - `test_timeout_becomes_command_error`: `subprocess.run` raises `TimeoutExpired(["netsh"], 25)` →
    `CommandError`, message contains `"timed out"` and `"netsh"`.
  - `test_missing_program_becomes_command_error`: raises `FileNotFoundError` → `CommandError` mentioning
    `"netsh"`.
  - `test_invalid_powershell_json_becomes_tool_error`: completed process returns `b"not json"` with code 0 →
    `powershell_json` raises `ToolError`.
- [ ] **Step 2:** `python -m unittest tests.test_shell -v` → 3 failures.
- [ ] **Step 3:** In `run`, catch `subprocess.TimeoutExpired` and `OSError` and raise
  `CommandError(command, "<program> timed out after N s")` / `"<program> could not be started"`. In
  `powershell_json`, catch `json.JSONDecodeError` → `ToolError("PowerShell returned unreadable output")`.
- [ ] **Step 4:** Rerun → pass. Full suite `python -m unittest discover -s tests -t .` → green.

### Task 2: Malformed PowerShell rows are skipped, not fatal

**Files:**
- Modify: `aether/scanner.py` (`NeighborReader.read_neighbors`), `aether/network.py` (`build_interfaces`)
- Test: `tests/test_network_and_scanner.py`

- [ ] **Step 1: Write failing tests:**
  - `test_neighbor_rows_missing_fields_are_skipped`: rows `[{"IPAddress": "192.168.31.5", "LinkLayerAddress":
    "aa-bb-cc-dd-ee-ff", "InterfaceIndex": 14, "State": "Reachable"}, {"IPAddress": "192.168.31.6"}]` →
    exactly one `Neighbor` with ip `192.168.31.5`.
  - `test_interface_rows_missing_fields_are_skipped`: snapshot whose `ips` has one complete row and one row
    without `PrefixLength` → one interface.
- [ ] **Step 2:** Run → fail with `KeyError`.
- [ ] **Step 3:** Guard each row with a named tuple of required keys (`NEIGHBOR_FIELDS`, `ADDRESS_FIELDS`); skip
  rows missing any.
- [ ] **Step 4:** Run → pass; full suite green.

### Task 3: Saved-profile failures never echo command output

**Files:**
- Modify: `aether/wifi.py` (`WifiInspector.saved_profile`)
- Test: `tests/test_wifi.py`

- [ ] **Step 1: Failing test** `test_profile_read_failure_hides_command_output`: fake runner whose `show profiles`
  lists `Home`, and whose `show profile name=Home key=clear` raises `CommandError(cmd, "Key Content : hunter2")`.
  Assert `ToolError` is raised, `"hunter2" not in str(error)`, and `error.__cause__ is None` and
  `error.__suppress_context__ is True`.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Catch `CommandError` around the `key=clear` call and `raise ToolError(PROFILE_READ_FAILED) from
  None` with `PROFILE_READ_FAILED = "Windows couldn't read that saved network"`.
- [ ] **Step 4:** Run → pass.

### Task 4: One home for MAC helpers, dead code removed

**Files:**
- Modify: `aether/scanner.py`, `aether/vendors.py`, `aether/network.py`, `aether/server.py`
- Keep: `aether/mac.py` as the only definition of `normalize_mac`, `mac_prefix`, `is_private_mac`,
  `is_real_device_mac`.
- Test: existing tests (they import from `aether.mac`, `aether.scanner`, `aether.vendors`)

- [ ] **Step 1:** `grep` tests for imports of these names from `scanner`/`vendors`; switch any to `aether.mac`.
- [ ] **Step 2:** Delete duplicate definitions in `scanner.py` and `vendors.py`; import from `.mac`. Delete
  `DeviceScanner._wake_everyone/_read_neighbors/_describe/_this_pc`, `Handler._read_json_body/_send_json/_send`
  and `NetworkInterface.to_dict` (server's `_interface_json` stays the one serializer).
- [ ] **Step 3:** Full suite green; `python -c "import aether.__main__"` succeeds.

### Task 5: HTTP layer: security headers, caching, SPA fallback, strict bodies

**Files:**
- Modify: `aether/server.py`, `aether/__main__.py` (passes CSP to the server)
- Create: `frontend/public/robots.txt` (`User-agent: *` / `Disallow: /`)
- Test: `tests/test_server.py`

**Interfaces:**
- Produces:
  - `class SecurityHeaders` with `__init__(self, script_hashes: tuple[str, ...])` and
    `items(self) -> list[tuple[str, str]]` (CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
    `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`,
    `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`,
    `Permissions-Policy: camera=(), microphone=(), geolocation=(), usb=(), payment=()`).
  - `inline_script_hashes(html: str) -> tuple[str, ...]`: `'sha256-<base64>'` for each inline `<script>` body.
  - `StaticFiles.find(url_path) -> Path | None` unchanged; new `StaticFiles.page(url_path) -> Path | None`
    returns `index.html` for extensionless non-`/api/` paths.
  - `cache_control_for(url_path: str) -> str`: `"public, max-age=31536000, immutable"` for `/assets/*`,
    `"no-store"` otherwise.
  - `DashboardServer(api, static, port, headers: SecurityHeaders)`.
  - `Request.require(name)` reads the query; new `Request.require_secret(name)` reads the body only.
- [ ] **Step 1: Failing tests** (extend `HandlerGuardsTest`, write `index.html` containing
  `<script>var a=1</script>` and `assets/app.js` in the temp web root):
  - `test_every_response_carries_security_headers`: for `GET /api/echo`, `GET /`, `GET /nope.js` (404) and a
    403 bad-host response, assert CSP contains `frame-ancestors 'none'` and `connect-src 'self'`, and
    `X-Robots-Tag`, `X-Frame-Options`, `Referrer-Policy`, `X-Content-Type-Options` are present.
  - `test_csp_allows_the_inline_script_by_hash`: CSP contains the sha256 of `var a=1`.
  - `test_assets_are_cached_and_pages_and_api_are_not`: `/assets/app.js` → `immutable`; `/` and `/api/echo` →
    `no-store`.
  - `test_page_paths_fall_back_to_index`: `GET /devices` → 200 HTML; `GET /api/unknown` → 404 JSON;
    `GET /assets/missing.js` → 404.
  - `test_bad_content_length_is_rejected`: `Content-Length: -1` and `abc` and `999999` → 400, and the server
    still answers a following request within the 5 s timeout.
  - `test_other_methods_get_405_json`: `PUT /api/echo` → 405 with JSON body.
  - `test_secret_is_read_from_body_only`: `Request(query={"password": "x"}).require_secret("password")` raises
    `InvalidRequest`; `Request(body={"password": "x"})` returns `"x"`.
  - `test_request_log_has_no_query_string`: capture `aether` logger at DEBUG during `GET /api/echo?secret=1`;
    no record contains `secret`.
  - `test_robots_txt_is_served_as_text`.
- [ ] **Step 2:** Run → failures.
- [ ] **Step 3:** Implement. Header writing goes through `ResponseSender`, which receives `SecurityHeaders` and a
  cache policy so every path (API, static, errors, 403/404/405) uses it. `Content-Length` must parse as an `int`
  in `0..MAX_BODY_BYTES`, otherwise `InvalidRequest`. Router login route uses `require_secret("password")`.
  `log_message` logs `self.command` and the path without the query. Add `.txt: text/plain; charset=utf-8`,
  `.ico`, `.png` to `CONTENT_TYPES`. `__main__` reads `WEB_ROOT / "index.html"` once at startup and builds
  `SecurityHeaders(inline_script_hashes(html))`.
- [ ] **Step 4:** Run → pass; full suite green.

### Task 6: Friendly startup when the port is busy

**Files:**
- Modify: `aether/__main__.py`
- Test: `tests/test_main.py` (create)

- [ ] **Step 1: Failing test** `test_busy_port_exits_with_hint`: bind a socket on `127.0.0.1:0`, call
  `main(["--port", str(port), "--no-browser"])` with `build_api` patched to a stub; assert `SystemExit` with
  non-zero code and the logged message contains `"already running"` and `"--port"`.
- [ ] **Step 2:** Run → fail (`main` takes no argv / raises `OSError`).
- [ ] **Step 3:** `main(argv: list[str] | None = None)`; wrap `DashboardServer(...)` creation in
  `except OSError` → log `PORT_BUSY_MESSAGE.format(port=...)` and `raise SystemExit(1)`.
- [ ] **Step 4:** Run → pass.

### Task 7: Dependencies, test runner, logic tests

**Files:**
- Modify: `frontend/package.json`, `frontend/package-lock.json` (via npm), `frontend/vite.config.ts`
- Create: `frontend/src/test/setup.ts`, `frontend/src/lib/*.test.ts` for `format`, `channels`, `kinds`, `usage`

- [ ] **Step 1:** `npm audit fix`; `npm update`; move `shadcn` to `devDependencies`; install `react-router`,
  `@fontsource-variable/instrument-sans`, `@fontsource/ibm-plex-mono`; uninstall `@fontsource-variable/geist`;
  dev-install `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`,
  `@testing-library/jest-dom`. Add script `"test": "vitest run"`. `npm audit` → 0 vulnerabilities (or list the
  remainder with reasons in the final report).
- [ ] **Step 2:** Vitest config in `vite.config.ts` (`test: { environment: "jsdom", setupFiles:
  "./src/test/setup.ts" }`).
- [ ] **Step 3: Logic tests** (they pass against existing code; they pin behaviour before refactoring):
  - `format.test.ts`: `formatMs(null) === "—"`, `formatMs(4.26) === "4.3"`, `formatMs(12.6) === "13"`;
    `formatRate(1_500_000) === "12 Mbps"`, `formatRate(0) === "0"`; `formatBytes(1500) === "1.5 KB"`;
    `formatDuration(90_061) === "1d 1h"`; `signalQuality(80) === "Excellent"`, `(39) === "Weak"`;
    `currentLink` picks the connected adapter's interface and falls back to the one with a gateway.
  - `channels.test.ts`: own SSID ignored; with a strong network on 1 and 6, `best === 11`; 5 GHz tally sorted.
  - `kinds.test.ts`: router role → "Router"; hostname `Galaxy-S23` → "Phone"; private MAC with no name →
    "Likely phone"; `deviceName` falls back hostname → vendor → "Unknown device".
  - `usage.test.ts`: "live" uses router counters; "24h" merges recorded and live MACs; sort by total desc.
- [ ] **Step 4:** `npm test` → all pass; `npm run lint` clean.

### Task 8: API client that fails clearly

**Files:**
- Modify: `frontend/src/lib/api.ts`
- Test: `frontend/src/lib/api.test.ts`

**Interfaces:**
- Produces: `class ApiError extends Error { status: number | null }`; `api.*` signatures unchanged;
  `REQUEST_TIMEOUT_MS = 15_000`, `SCAN_TIMEOUT_MS = 90_000` (devices), named constants.
- [ ] **Step 1: Failing tests** (stub `fetch`):
  - HTML body with status 502 → `ApiError("Aether's server answered HTTP 502", status 502)`.
  - JSON `{error: "Missing 'ip'"}` with 400 → message `"Missing 'ip'"`.
  - `fetch` rejects (`TypeError`) → `ApiError` message `"Can't reach Aether's server. Is it still running?"`.
  - A request that never resolves rejects after the timeout (fake timers) with a message containing
    `"took too long"`.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Implement with `AbortSignal.timeout(ms)`; read `response.text()` then `JSON.parse` in a try.
- [ ] **Step 4:** Run → pass.

### Task 9: Shared state providers

**Files:**
- Create: `frontend/src/state/activity-log.tsx`, `frontend/src/state/network-scan.tsx`,
  `frontend/src/state/speed-test.tsx`, `frontend/src/state/sightings.ts` (pure class)
- Delete: `frontend/src/hooks/use-dashboard.ts`, `frontend/src/hooks/use-speed-test.ts` (moved)
- Modify: cards importing `LogEntry`/`Sighting` types
- Test: `frontend/src/state/*.test.ts(x)`

**Interfaces:**
- Produces:
  - `class SightingTracker { record(macs: string[]): Set<string> /* fresh macs */; get(mac): Sighting | null;
    get scanCount(): number }`. Fresh only from the second recorded scan.
  - `ActivityLogProvider`, `useActivityLog(): { entries: LogEntry[]; write(level: LogLevel, message: string) }`,
    `MAX_LOG_ENTRIES = 100`.
  - `NetworkScanProvider`, `useNetworkScan(): { overview, networks, scan, profiles, publicInfo: Loadable<...>;
    link: CurrentLink; bestChannel: number | null; scanning: boolean; freshMacs: Set<string>;
    runScan(): Promise<void>; sightingOf(mac): Sighting | null; scanCount: number }` — same log messages as
    today's `useDashboard`. Initial load + scan happen once, when the provider mounts.
  - `SpeedTestProvider`, `useSpeedTestState(): { state, error, running, start }`; phase changes write to the
    activity log (moved from `App.tsx`).
- [ ] **Step 1: Failing tests:**
  - `sightings.test.ts`: first `record` returns empty set; second `record` with a new MAC returns `{newMac}`;
    `get(mac).count` increments.
  - `activity-log.test.tsx`: writing 105 entries keeps the last 100 in order.
  - `network-scan.test.tsx`: with `api` mocked, mounting the provider calls `api.devices` once; calling
    `runScan` twice concurrently calls it once more, not twice; unmounting/remounting a consumer child does not
    call it again.
  - `speed-test.test.tsx`: phase sequence latency → download → done (mocked) writes three log entries, and keeps
    polling while the consumer child is unmounted.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Implement. The current `App.tsx` uses the providers (pages come in Task 11) so the app keeps
  working.
- [ ] **Step 4:** Run → pass; `npm run build` passes.

### Task 10: Cards don't fetch

**Files:**
- Create: `frontend/src/hooks/use-saved-profile.ts`, `frontend/src/hooks/use-ping.ts`
- Modify: `frontend/src/components/saved-card.tsx`, `frontend/src/components/device-sheet.tsx`

**Interfaces:**
- Produces: `useSavedProfiles(onRead): { revealed: Record<string, Revealed>; toggle(name): Promise<void> }`;
  `usePing(onPinged): { result, error, busy, ping(ip): Promise<void> }`.
- [ ] **Step 1: Failing test** `use-saved-profile.test.ts`: `toggle("Home")` loads, second `toggle` hides and
  removes the password from state (no lingering secret in memory).
- [ ] **Step 2:** Move the fetch logic out of the cards; cards receive the hook result.
- [ ] **Step 3:** `npm test`, `npm run lint` → pass. `grep "from \"@/lib/api\"" src/components` → no matches.

### Task 11: Pages, router, shell, error boundary

**Files:**
- Create: `frontend/src/app/router.tsx`, `frontend/src/app/app-shell.tsx`, `frontend/src/app/nav.tsx`,
  `frontend/src/app/page-error-boundary.tsx`, `frontend/src/pages/overview-page.tsx`,
  `frontend/src/pages/devices-page.tsx`, `frontend/src/pages/router-page.tsx`,
  `frontend/src/pages/wifi-page.tsx`, `frontend/src/pages/not-found-page.tsx`
- Modify: `frontend/src/main.tsx`, `frontend/src/components/app-header.tsx`
- Delete: `frontend/src/App.tsx`
- Test: `frontend/src/app/router.test.tsx`

**Interfaces:**
- Produces: `ROUTES = [{ path: "/", label: "Overview" }, { path: "/devices", label: "Devices" }, { path:
  "/router", label: "Router" }, { path: "/wifi", label: "Wi-Fi" }]` used by both router and nav; `createAppRouter()`.
  Device selection state (`selectedDevice`) and guide topic live in the shell.
- [ ] **Step 1: Failing tests** (memory router, `api` mocked): each path renders its page heading; `/nope`
  renders "Page not found" with a link to Overview; navigating Overview → Devices → Overview calls `api.devices`
  exactly once; a page whose component throws shows the error boundary text and the nav still works.
- [ ] **Step 2:** Run → fail.
- [ ] **Step 3:** Implement with `createBrowserRouter`, `lazy` route modules, `Suspense` fallback using the arc
  loader (Task 12; until then `Skeleton`). Page title stays "Aether". Vite `build.rollupOptions.output.
  manualChunks`: `react`, `react-dom`, `react-router` → `vendor`; `recharts` → `charts`.
- [ ] **Step 4:** `npm test`, `npm run build`: build log lists one chunk per page; entry chunk doesn't contain
  recharts. Record entry size vs. today's 957 KB.

### Task 12: Brand system

**Files:**
- Modify: `frontend/src/index.css`, `frontend/index.html`, `frontend/src/components/app-header.tsx`,
  `frontend/src/main.tsx`, chart color configs in cards, card titles where they use the old chrome
- Create: `frontend/src/components/brand/arcs-mark.tsx` (logo + loader + active-nav indicator, one SVG
  component with a `variant` prop), `frontend/src/components/theme-switch.tsx`

- [ ] **Step 1:** Tokens: map the Global Constraints colors onto shadcn variables (`--primary`, `--ring`,
  `--background`, `--card`, `--foreground`, `--muted-foreground`, `--border`, `--input`, charts) for `:root` and
  `.dark`; radius tokens per spec; fonts Instrument Sans / IBM Plex Mono; tabular numbers; addresses use
  `font-mono` only.
- [ ] **Step 2:** `index.html`: robots/referrer meta; pre-paint background colors updated to `#F6F7FA` /
  `#0B1124`; theme script unchanged in logic.
- [ ] **Step 3:** Theme switch: System / Light / Dark segmented control (`ToggleGroup`), `next-themes`
  `defaultTheme="system"`.
- [ ] **Step 4:** Test `theme-switch.test.tsx`: selecting "System" stores `system`; arcs loader renders static
  when `prefers-reduced-motion: reduce`.
- [ ] **Step 5:** Copy pass on page headings and empty/error states: sentence case, plain verbs, errors say what
  happened and what to do.

### Task 13: Build, docs, end-to-end check

**Files:**
- Modify: `README.md` (pages, `npm test`, security headers, caching)
- Generated: `aether/web/`

- [ ] **Step 1:** `npm run lint && npm test && npm run build`; `npm audit` → 0.
- [ ] **Step 2:** `python -m unittest discover -s tests -t .` → green.
- [ ] **Step 3:** Run `python -m aether --no-browser`, open each page in Chrome in light and dark: navigation,
  deep-link refresh, back/forward, guide and device sheet, speed test across pages, no CSP violations in the
  console, no third-party requests in the network panel, response headers present. Screenshot each page.
