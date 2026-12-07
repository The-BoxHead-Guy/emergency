# @dataemergencia/emergency

Client for the DataEmergencia emergency flow. It owns everything that happens
after the SOS trigger: the panel, the emergency lifecycle, the public realtime
updates and the geolocation fallback feedback.

The upstream DataEmergencia API is never called from the browser. The only
backend contract is the emergency BFF (`/de-bff/emergency`), which validates the
identity code, sends the WhatsApp messages and proxies the upstream state.

- Framework-agnostic TypeScript core (types, state machine, BFF client, store).
- React 19 presentation layer with accessible panel components.
- Mountable IIFE bundle for vanilla pages: no host React or build step.
- ESM/CJS bundles for React applications, with React kept external.
- No `localStorage`: the BFF is the source of truth and resume uses
  `GET /current`.

## Documentation

- [Documentation index](docs/README.md)
- [Client quickstart](docs/client/quickstart.md)
- [Vanilla, no-build guide](docs/client/vanilla.md)
- [Theming](docs/client/theming.md)
- [Troubleshooting](docs/client/troubleshooting.md)
- [Releasing](docs/release/releasing.md)

The BFF is a separate package:
[`dataemergencia/emergency-bff`](https://github.com/The-BoxHead-Guy/emergency-bff).

## Requirements

- Node.js 22 or newer. CI and releases use the pinned LTS from `.nvmrc` (24.22.2).
- pnpm 10+ (the monorepo currently runs pnpm 12.8.1).
- Vite+ 1.4.0 for this package's build and test commands.

React 19 is a peer dependency for the ESM/CJS entry points. The IIFE entry
bundles React, so vanilla consumers need nothing.

## Install

```bash
pnpm add @dataemergencia/emergency
```

## React / ESM quickstart

```tsx
import { mount } from '@dataemergencia/emergency';
import '@dataemergencia/emergency/styles.css';

const client = mount({
  root: '#emergency-root',
  bffBaseUrl: 'https://api.dataemergencia.com/de-bff/emergency',
  code: 'DABC12',
  trigger: '#sos-button', // selector, element, or callback receiving open()
  fallback: {
    phone: '+57 300 123 4567',
    label: 'Línea de emergencia',
  },
  onEvent: (event, payload) => {
    console.log(event, payload);
  },
});

// Later, or from your own UI:
client.open();
client.destroy();
```

`mount()` never auto-opens the panel. The host decides when to call `open()` or
wires a trigger. `destroy()` unmounts React, removes the trigger listener,
cancels in-flight requests, disconnects Pusher and clears the store.

## Vanilla / IIFE quickstart

```html
<div id="emergency-root"></div>
<button id="sos">SOS</button>

<!-- Pin the version in production; see docs/client/installation.md for SRI. -->
<script src="https://cdn.jsdelivr.net/npm/@dataemergencia/emergency@0.1.0/dist/iife/emergency.iife.global.js"></script>
<script>
  window.DataEmergenciaEmergency.mount({
    root: '#emergency-root',
    bffBaseUrl: 'https://api.dataemergencia.com/de-bff/emergency',
    code: 'DABC12',
    trigger: '#sos',
    fallback: { phone: '+57 300 123 4567', label: 'Línea de emergencia' },
    realtime: { key: 'your-public-pusher-key', cluster: 'us2' },
  });
</script>
```

The IIFE exposes `window.DataEmergenciaEmergency.mount`. React and ReactDOM are
included in the bundle; the host page does not need a build step.

For state-by-state review there is a lab page that imports the source through
Vite (HMR, CSS Modules) instead of the built IIFE. It drives every fixture
against the mock BFF: see
[`examples/vanilla/README.md`](examples/vanilla/README.md).

## Mount options

| Option                 | Type                                                      | Notes                                                  |
| ---------------------- | --------------------------------------------------------- | ------------------------------------------------------ |
| `root`                 | `HTMLElement \| string`                                   | Host container. Validated at mount.                    |
| `bffBaseUrl`           | `string`                                                  | Full BFF route prefix, including `/de-bff/emergency`.  |
| `code`                 | `string`                                                  | 6-character identity code supplied by the host.        |
| `trigger`              | `string \| HTMLElement \| (open) => void \| (() => void)` | Optional. Click opens the panel.                       |
| `fallback`             | `{ phone, label }`                                        | Optional. Emitted in `emergency:fallback` for host UI. |
| `theme`                | `EmergencyTheme`                                          | CSS variable overrides (see Theming).                  |
| `locale`               | `string`                                                  | Defaults to `es`; used for time formatting.            |
| `geolocationTimeoutMs` | `number`                                                  | Defaults to `8000`.                                    |
| `requestTimeoutMs`     | `number`                                                  | Defaults to `15000`.                                   |
| `realtime`             | `{ key, cluster, channelPattern? }`                       | Public Pusher settings supplied by the host.           |
| `onEvent`              | `(name, payload) => void`                                 | Typed lifecycle events.                                |

Realtime is optional. Pass the public Pusher `key` and `cluster` (plus an
optional `channelPattern`, defaulting to `whatsapp.{phone}`) to subscribe
directly to the API's channels; omit the block to stay in pull mode. The API
publishes the events, and the BFF never holds Pusher credentials.

The pricing catalog and the checkout quote come only from the BFF
(`GET /packs`), so the library never calls the API directly and needs no second
base URL. When the BFF sends `price_per_alert`, the pricing card shows the
per-alert price; an absent field renders no per-alert label.

The four-step checkout wizard (summary, billing, payment destinations and
confirmation) is documented in
[docs/features/checkout-wizard.md](docs/features/checkout-wizard.md). A `201
verified` confirms the purchase and paints the success surface immediately; the
credit grant keeps resolving in the background without blocking it.

Invalid roots or codes do not throw into the host page. `mount()` reports a
`configuration` error through `onEvent('emergency:failed', …)`, logs it, and
returns an inert client.

## Client API

```ts
client.open(reason?)     // Opens the panel
client.close(reason?)    // Closes the panel
client.ensureSession()   // POST /session once; safe to repeat
client.resume()          // GET /current and exposes resumeAvailable
client.refreshCredits()  // GET /credits and stores the balance
client.loadCreditHistory(page?, perPage?) // GET /credits/history
client.fetchPacks()      // GET /packs and stores the pricing catalog
client.beginCheckout(displayableId) // Selects a pack and loads its quote
client.loadPaymentDestinations(rail, bank?) // GET /checkout/payment-destinations
client.submitCheckout(submission)   // POST /checkout; 201 verified confirms the purchase
client.refreshCheckoutStatus()      // Re-reads GET /checkout/{purchaseId}
client.resetCheckout()   // Clears the checkout slice
client.activate()        // Requests geolocation, then POST /activate
client.simulate()        // Requests geolocation, then POST /simulacrum
client.refresh()         // POST /{id}/refresh
client.abort()           // DELETE /{id} after confirmation
client.getState()
client.subscribe(listener)
client.on(event, handler)
client.destroy()
```

Activation opens the panel immediately, requests geolocation and only reports
success after the BFF confirms. If geolocation is denied, unavailable, times out
or is unsupported, the client shows a dismissable error feedback card for five
seconds and never implies that an emergency was sent without a location.

Simulation also requests geolocation before `POST /simulacrum`. If the capture
fails, it follows the same fallback path as activation and does not call the
BFF. A successful capture is announced through `emergency:location`, and both
`emergency:activated` and `emergency:simulated` include the captured
coordinates.

Abort requires confirmation: `requestAbortConfirmation()` sets the state that
the UI uses for the "keep active / abort emergency" step, and `abort()` acts on
it. The outcome is stored in `abortResult`:

- `ok: true` and `partial: false` means the emergency was deleted and every
  contact was notified.
- `ok: true` and `partial: true` means the emergency was deleted but at least
  one contact failed; the feedback never claims that everyone was notified.
- `ok: false` keeps the emergency active, and `code` carries the normalized
  error. `insufficient_credits` (`402`) means the abort template could not be
  sent and the emergency was not deleted.
- `code: 'emergency_not_found'` means the emergency was already gone. The stale
  snapshot is cleared so no ghost emergency stays active.

The BFF only removes the emergency when the `DELETE /{id}` response reports
`deleted: true`. A `2xx` with `deleted: false` is treated as a failed abort and
keeps the snapshot.

Simulation is disabled while a real emergency is active.

Credits load once the session is ready. The summary refreshes when the panel
opens and after a successful activate, simulate or abort, while
`loadCreditHistory(page?, perPage?)` fetches another ledger page. `getState()`
exposes `credits` (`credit`, `history`, `pagination`, `summaryStatus`,
`historyStatus` and `error`). Credit failures never move the
emergency phase to `error` and never render as emergency feedback.

## Events

`session:ready`, `emergency:location`, `emergency:activated`,
`emergency:simulated`, `emergency:resumed`, `emergency:updated`,
`emergency:aborted`, `emergency:failed`, `emergency:fallback`, `panel:opened`,
`panel:closed`.

Events are typed in `EmergencyEventMap` (`src/core/types.ts`) and emitted by the
client's own emitter, not DOM custom events.

## BFF contract

The client expects the emergency BFF documented in
`packages/emergency-bff`:

| Method   | Route                            | Purpose                                                           |
| -------- | -------------------------------- | ----------------------------------------------------------------- |
| `GET`    | `/config`                        | Initial CSRF token.                                               |
| `POST`   | `/session`                       | `{ code }` → session + rotated CSRF token.                        |
| `GET`    | `/current`                       | Active emergency for the session, if any.                         |
| `GET`    | `/credits`                       | Credit balance for the session identity.                          |
| `GET`    | `/credits/history`               | Paginated credit ledger, newest first.                            |
| `POST`   | `/activate`                      | `{ geolocation: { latitude, longitude } }`.                       |
| `POST`   | `/simulacrum`                    | `{ geolocation: { latitude, longitude } }`, no emergency created. |
| `POST`   | `/{id}/refresh`                  | Reconcile snapshot and responder statuses.                        |
| `DELETE` | `/{id}`                          | Abort, notify contacts and delete the emergency.                  |
| `GET`    | `/packs`                         | Pack catalog with the VES quote attached to each pack.            |
| `GET`    | `/banks`                         | Bank catalog for the origin bank.                                 |
| `GET`    | `/checkout/config`               | Checkout flag, currency, quote TTL and tax rate.                  |
| `GET`    | `/checkout/payment-destinations` | Active destination data per rail and bank.                        |
| `POST`   | `/checkout`                      | Build and submit the purchase payload.                            |
| `GET`    | `/checkout/{id}`                 | Purchase status and grant confirmation.                           |

Every mutating request sends the CSRF token in `X-CSRF-Token`. The default
strategy keeps the token in memory and updates it from `/config` and `/session`.
For a Laravel-compatible `XSRF-TOKEN` cookie, pass
`createCookieCsrfStrategy()` through `createBffClient()` (advanced use).

`createBffClient()` normalizes errors into `EmergencyError` while preserving the
HTTP status, BFF error code, message and `request_id`.

## Theming and visual contract

The panel reproduces the `bp.scaem.app` emergency surface. It is plain CSS
Modules: React and vanilla integrators do not need Tailwind, PostCSS,
FontAwesome or an icon package.

Local class names keep the original BEM names, for example
`.emergency-panel`, `.emergency-panel__header`,
`.emergency-panel__button--emergency`, `.emergency-status__row` and
`.emergency-resume-notification-overlay`. CSS Modules prefixes them at build
time (`de-emergency-emergency-panel-<hash>`), so target the stable BEM suffix in
overrides rather than the generated hash.

All themeable values are CSS custom properties in `src/styles/tokens.css`, and
every rule carries a literal fallback:

```css
:root {
  --de-emergency-red: #ff0000;
  --de-emergency-red-hover: #ff3535;
  --de-emergency-blue: #00adf6;
  --de-emergency-blue-hover: #29bfff;
  --de-emergency-primary: #007bff;
  --de-emergency-text: #3d4461;
  --de-emergency-white: #fff;
  --de-emergency-white-soft: #f7f7f7;
  --de-emergency-gray: #555;
  --de-emergency-radius: 0.75rem;
  --de-emergency-font: 'Poppins', ui-sans-serif, system-ui, sans-serif;
}
```

The `theme` option maps `accent`, `accentContrast`, `surface`, `text`, `muted`
and `radius` onto `--de-emergency-red`, `--de-emergency-on-red`,
`--de-emergency-white`, `--de-emergency-text`, `--de-emergency-text-secondary`
and `--de-emergency-radius`.

The client injects the Google Fonts stylesheet for Google Sans, Montserrat and
Poppins at mount time, in both the ESM/CJS and IIFE builds, so the host does not
add font `<link>` tags. Use the `fontLoading` mount option to disable loading or
select families; see [Configuration](docs/client/configuration.md#fonts).

The IIFE bundle embeds this stylesheet in a single injected `<style>` tag and
removes it when the last mount is destroyed. Hosts using the IIFE must not load
a second copy of the CSS. ESM/CJS consumers import `styles.css` once.

## Accessibility

The panel renders as `role="dialog"` with `aria-modal`, `aria-labelledby`, a
focus trap, Escape-to-close and focus restoration to the trigger. Confirmation
steps are explicit dialogs with cancel and confirm actions. All controls are
native buttons with visible focus, icons are inline SVG with
`aria-hidden`, and status surfaces use `role="status"` or `role="alert"`.

## Development

```bash
pnpm install
pnpm run check      # format + lint + type checks
pnpm run lint
pnpm run fmt
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run pack       # npm pack --dry-run
```

Examples and the visual lab:

```bash
# One command: build + copy the IIFE, start the mock BFF and Vite
pnpm run lab:full

# Or run the two processes in separate terminals
# Terminal 1: deterministic mock BFF on :8787
pnpm run example:vanilla:mock

# Terminal 2: build, copy the IIFE and serve the vanilla demo
pnpm run example:vanilla

# Or the HMR lab only (serves the package root)
pnpm run lab
```

`lab:full` serves both pages from the same Vite server:
`/examples/vanilla/lab.html` and `/examples/vanilla/index.html`.

Build outputs:

| Path                                   | Contents                                     |
| -------------------------------------- | -------------------------------------------- |
| `dist/index.js` / `dist/index.cjs`     | ESM/CJS bundles, React external.             |
| `dist/index.d.ts` / `dist/index.d.cts` | Declarations.                                |
| `dist/styles.css`                      | Extracted CSS Modules for ESM/CJS consumers. |
| `dist/iife/emergency.iife.global.js`   | IIFE with React bundled and CSS injected.    |

The IIFE gzip budget is 150 KB (current build: ~115 KB).

## Releasing

This package lives at `libs/emergency` in the DataEmergencia monorepo and is
published from the public split repository `The-BoxHead-Guy/emergency` as
`@dataemergencia/emergency` (npm org `dataemergencia`).

The full runbook is [Releasing the client](docs/release/releasing.md). The short
version:

```bash
cd libs/emergency
pnpm bump 0.2.1                 # package.json only; commit the bump
pnpm run check && pnpm run test && pnpm run build
git tag -a emergency-client-v0.2.1 -m "release: 0.2.1"
git push origin emergency-client-v0.2.1
```

The tag push runs the split workflow, which mirrors this directory to the split
root, regenerates a standalone `pnpm-lock.yaml`, and pushes the split tag. Then
run **Publish to npm** from the split repository.

- Monorepo tags are project-scoped: `emergency-client-v0.2.1`.
- Split repository tags: `v0.2.1`.
- `scripts/split.sh <version> [--push] [--publish]` performs the same mirror
  manually and is the fallback when Actions is unavailable.
- `scripts/release.sh <version> [--publish]` verifies the committed version and
  the changelog entry, then runs check, tests and build through npm before
  publishing.
- Publishing uses npm Trusted Publishing from the split repository; the original
  `0.1.0` was published manually.

The published tarball contains `dist/`, `README.md`, `LICENSE` and
`package.json`; `dist/**/*.map` files are excluded. Source maps stay in the
repository and in the CI artifacts.

See [Releasing the client](docs/release/releasing.md) and
[CHANGELOG.md](CHANGELOG.md).

## License

MIT
