# Aether

Read-only Windows network dashboard. A Python stdlib server on `127.0.0.1:8765` serves a React UI that is pre-built into `aether/web/`. Users only need Python; Node is for developing the UI.

## Commands

```powershell
python -m aether --no-browser --port 8766      # run (8765 may already be held by the user's own copy)
python -m unittest discover -s tests -t .      # backend tests
cd frontend; npm test; npm run lint; npm run build   # UI tests, oxlint, build into ../aether/web
```

After any UI change, run `npm run build`: the Python server serves `aether/web/`, not the source. Never hand-edit `aether/web/`.

## Non-negotiables

- **Read-only.** Aether never changes Windows, router or network settings. New features only read.
- **Privacy first.** Data shown (devices, IPs, MACs, saved Wi-Fi passwords) must never leave the PC: no analytics, no CDNs, no external fonts/scripts, no secrets in URLs or logs. The only outbound calls are the Cloudflare speed test and the one-time MAC vendor list.
- **Localhost only.** Bind `127.0.0.1`; keep the Host allowlist, the `Sec-Fetch-Site` check on `/api/`, JSON-only POST, 16 KB body cap and security headers in `aether/server/security.py`. Any new inline `<script>` in `frontend/index.html` is allowed by hash automatically at startup; don't add `'unsafe-inline'` to `script-src`.
- **Caching.** `/assets/*` (hashed names) is immutable for a year; everything else is `no-store`. Keep new static files outside `/assets/` unless their names are content-hashed.
- **Never show raw command output** in errors; wrap it in `ToolError`/`CommandError` with a plain message.

## Backend layout (`aether/`)

Protocol-based dependency injection; `__main__.py` is the only place objects are built.

- `system/` Windows boundary: `shell.py` (all subprocess calls, timeouts, `complete_rows` for PowerShell JSON), `wifi.py`, `network.py`, `ping.py`
- `devices/` scanner, MAC helpers, vendor lookup, hotspot clients
- `router/` Xiaomi/Redmi client, session, usage history
- `server/` `api.py` routes, `http.py` handler + `LoopbackHTTPServer` (exclusive port on Windows), `security.py`, `static.py`
- Tests live flat in `tests/` (`test_<area>.py`), unittest only, no third-party deps.

## Frontend layout (`frontend/src/`)

Vite + React 19 + TypeScript (`erasableSyntaxOnly`: no constructor parameter properties) + Tailwind 4 + shadcn/ui on Base UI + React Router (lazy page routes).

- `app/` shell, header, nav, `routes.tsx`, `pages.ts` (the one page list), `page-error.tsx`, `app-providers.tsx`
- `pages/` one file per page; composes cards, holds no fetching
- `features/<name>/` cards, hooks, state and tests for one feature. App-wide state is a context: `*-context.ts` (types + hook) and `*-provider.tsx` (component), kept apart for oxlint's `only-export-components`.
  - `network-scan` owns the single sweep and is the only provider that calls `@/lib/api` for scan data; pages never refetch on navigation.
  - `speed-test` and `activity-log` live above the router so they survive page changes.
  - `guide` dialog is lazy-loaded on first open.
- `components/brand/` Aether mark (`ArcsMark`) and theme switch; `components/ui/` shadcn components (restyled radii only)
- `lib/` `api.ts` (timeouts, `ApiError`), `types.ts`, `format.ts`, `errors.ts` (`errorMessage`)
- Tests sit next to the code (`*.test.ts(x)`), Vitest + Testing Library + jsdom; shared fixtures in `src/test/fixtures.ts`. Mock `@/lib/api`, never the network.

## Brand

- Backgrounds are neutral: `#fff` (light) and `#222` (dark, cards `#2a2a2a`), with grey borders and text. Navy `#1F3A7A` is the accent only: primary buttons, active page, focus rings, icon tiles, charts. Dark mode uses lifted navy shades (`#3D5DB0` buttons, `#9DB2EE` text). Never tint whole surfaces navy. Tokens live in `src/index.css`; use the Tailwind token classes, not raw hex.
- Type: Instrument Sans for everything; IBM Plex Mono only for addresses and passwords. Tabular numbers everywhere.
- Radius (soft): controls and inner boxes 12 px (`rounded-lg`), cards 20 px (`rounded-xl`), dialogs/sheets/toasts 28 px (`rounded-2xl`), badges, nav links and the theme switch are pills.
- Icons: Phosphor only (`@phosphor-icons/react`, `*Icon` names), never on a background tile. Card titles use `CardHeading` (navy duotone icon); everything else is a plain `text-muted-foreground` icon. Selected states use `weight="fill"`.
- One-of-a-few choices use `SegmentedControl` (native radios, sliding animated thumb), not toggle groups.
- Dialogs and sheets: keep their content during the close animation with `useRetained`; inside sheets only the body scrolls (`ScrollArea`), the header stays.
- The speed test: ping / download / upload readouts on top (the phase being measured turns navy), a big round Go button that becomes a `Speedometer` while running (log scale, maths in `speed-scale.ts`, navy gradient fill). Same layout idea as speedtest.net, but Aether's own colours; never copy their branding. Motion answers data changes only and respects reduced motion.
- Tabs: the active tab is a solid navy pill that slides (Base UI `Tabs.Indicator` in `ui/tabs.tsx`); long tab rows wrap instead of scrolling.
- No subtitles under page or card titles; the ⓘ guide carries explanations.
- Signature: three arcs from a point (logo, active nav item, loading state).
- Copy: sentence case, plain words, no ALL-CAPS labels, errors say what happened and what to do.
- Motion: no entrance animations; respect `prefers-reduced-motion`. Theme follows the OS unless the user picks Light/Dark.

## Working rules

- The repo is meant to be public. Never commit real network data: use MACs from the documentation range `00:00:5e:00:53:xx` (`02:00:5e:00:53:xx` for randomized ones) and made-up Wi-Fi and device names.
- Don't push without asking.
- Edit files with the Edit/Write tools only; no shell-based file edits.
- Write the failing test first; keep both test suites, lint and build green.
