# Vanilla example and visual lab

Two entry points share the mock BFF on `http://localhost:8787`:

- `index.html` — the IIFE demo: it loads `emergency.global.js` from this
  directory. Optional query parameters `bff` (full BFF route prefix) and `code`
  (identity code) point it at another BFF; both default to the local mock and
  `DABC12`.
- `lab.html` — the Vite lab: it imports `src/mount.tsx` directly, so every edit
  hot-reloads. It is the reference page for visual parity reviews.

## Run

```bash
# One command — mock BFF, build + copy and Vite dev server
pnpm run lab:full

# Or two terminals:
# Terminal 1 — deterministic mock BFF + fixture switch
pnpm run example:vanilla:mock

# Terminal 2 — IIFE demo (build + copy + Vite dev)
pnpm run example:vanilla

# Or, for the HMR lab only (serve the package root)
pnpm run lab
```

Open `http://localhost:5173/examples/vanilla/lab.html` (the port Vite prints)
and the IIFE demo at `/examples/vanilla/index.html`.

## Lab fixtures

The lab is grouped into **Panel**, **Emergencias**, **Créditos** and
**Checkout** sections plus a **General** reset. Every button calls
`POST /de-bff/emergency/__scenario` before driving the client, so states are
deterministic. The mock also supports the plain default flow when no scenario is
selected.

### Panel

| Button                   | Scenario         | What to review                                   |
| ------------------------ | ---------------- | ------------------------------------------------ |
| Idle                     | `default`        | Illustration, question, red/blue action buttons. |
| Activando                | `slow`           | Disabled footer, 1.2 s activation window.        |
| Emergencia en curso      | `active-mixed`   | Orange resume overlay above the panel.           |
| Error de sesión          | `session-error`  | Reloads with a failing `/session`.               |
| Error al activar         | `activate-error` | Error block with retry.                          |
| Geolocalización denegada | `default`        | Error feedback with 5 s auto-dismiss.            |

### Emergencias

| Button                | Scenario                | What to review                                     |
| --------------------- | ----------------------- | -------------------------------------------------- |
| Activa (mixta)        | `active-mixed`          | 4-column grid, sent + delivered, no timestamps.    |
| Recibido y leído      | `active-delivered-read` | All cells checked, `h:mmam/pm` timestamps.         |
| Mensajes fallidos     | `active-failed`         | Failed message rows and red sent icon.             |
| Simulación exitosa    | `simulacrum-success`    | Green success surface and details.                 |
| Simulación fallida    | `simulacrum-error`      | Red error surface.                                 |
| Simulación en proceso | `slow`                  | Spinner and disabled buttons while simulating.     |
| Confirmar aborto      | `active-mixed`          | Destructive confirmation with explicit cancel.     |
| Aborto en proceso     | `active-slow`           | Spinner and disabled buttons during a 1.5 s abort. |
| Aborto exitoso        | `active-mixed`          | Success feedback after abort.                      |
| Aborto fallido        | `abort-error`           | Error feedback, emergency stays active.            |

### Créditos

| Button                  | Scenario        | What to review                                    |
| ----------------------- | --------------- | ------------------------------------------------- |
| Historial con datos     | `default`       | Alerts, recharges, refunds and delivery states.   |
| Saldo en cero           | `credits-zero`  | Zero rounds, zero messages, zero extra alerts.    |
| Historial vacío         | `credits-empty` | Empty history state on details and history.       |
| Créditos no disponibles | `credits-error` | Unavailable credit states without breaking SOS.   |
| Skeletons: detalles     | `credits-slow`  | 20 s summary/history delay on the details screen. |
| Skeletons: historial    | `history-slow`  | Ready summary, 20 s history delay on history.     |

### Checkout

The checkout fixtures drive the real four-step wizard through the DOM helpers
(they fill valid billing and confirmation data without editing code). Payment
destinations come from the mock BFF; the amount is always the `GET /packs`
quote total.

| Button                     | Scenario                      | What to review                                          |
| -------------------------- | ----------------------------- | ------------------------------------------------------- |
| Paquetes                   | `default`                     | Pricing list with a selectable pack.                    |
| Paso 1 · Resumen           | `default`                     | Pack, USD price, importe, IVA, total and quote time.    |
| Paso 2 · Facturación       | `default`                     | Buyer fields with the step action gated by validity.    |
| Paso 3 · Transferencia     | `default`                     | Destination bank, beneficiary, RIF, account and amount. |
| Paso 3 · Pago móvil        | `default`                     | Destination phone, RIF, beneficiary and amount.         |
| Paso 3 · Varios bancos     | `default`                     | Bank selector appears for the two mobile destinations.  |
| Paso 3 · Sin destino       | `checkout-destinations-empty` | Empty rail state and disabled “He realizado el pago”.   |
| Paso 3 · Error de destinos | `checkout-destinations-error` | Error card with a retry action.                         |
| Paso 4 · Confirmación      | `default`                     | Origin bank, origin phone, date and reference only.     |
| Procesando                 | `checkout-slow`               | Full-screen “Procesando tu pago…” overlay for ~3 s.     |
| Pendiente                  | `checkout-pending`            | Pending accreditation with the manual refresh action.   |
| Éxito                      | `default`                     | Check icon, next steps and “Entendido” to the panel.    |
| Pago rechazado             | `checkout-refused`            | Inline refusal banner, entered values preserved.        |
| Conflicto                  | `checkout-conflict`           | Blocking “already in review” recovery surface.          |
| No disponible              | `checkout-unavailable`        | Blocking pack-unavailable surface.                      |
| Proveedor caído            | `checkout-provider-down`      | Retryable verification failure banner.                  |

### General

| Button    | Scenario  | What to review                  |
| --------- | --------- | ------------------------------- |
| Reiniciar | `default` | Clears the fixture and reloads. |

## Visual review loop

1. Start the mock and the lab (see above).
2. Open the lab with Chrome DevTools at **360**, **768** and **1280** px. For
   each fixture take one screenshot and store it outside the repo, for example
   `/tmp/emergency-lab/<viewport>/<fixture>.png`.
3. Compare against the original `apps/bp.scaem.app` panel at the same viewport:
   header height/colors, body title, footer action sizes, 4-column status grid,
   message rows, orange resume overlay, error/success surfaces, confirmation
   dialogs.
4. Record deviations in the PR description. The deliberate failure fixtures log
   the expected HTTP status in the console; treat any uncaught JavaScript error
   as a real regression. Known intentional deviations: the branded photograph is
   replaced by the neutral inline mark, and transient confirmations follow the
   same palette but use the package's own keyframes.
5. Fix regressions in `src/styles/panel.module.css` (tokens live in
   `src/styles/tokens.css`) and repeat. Do not commit screenshots.

## Parity notes from the last review

Measured with Chrome DevTools in the lab against the bp reference:

- **360 px:** header `#ff0000` with white title, 56 px tall; footer `#f7f7f7`;
  action buttons 144 × 78 px; status grid `1fr .65fr .65fr .65fr`; abort
  button full width.
- **768 px:** status panel capped at 28 rem (448 px) and centered; refresh
  button centered under the table; abort label on one line.
- **1280 px:** same 448 px status panel centered in the full-screen grid; no
  horizontal overflow.

Intentional deviations: the branded photograph is replaced by the neutral
inline mark, and the package keeps its own confirmation keyframes. The bp overflow defect is fixed by giving the
middle grid row `overflow-y: auto`.
