# Changelog

All notable changes to `@dataemergencia/emergency` are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.3.1] - 2026-12-08

### Fixed

- Emergency panel now blocks host-page scrolling while open and keeps
  scrolling inside the panel.

## [1.3.0] - 2026-12-08

### Added

- Checkout step 1 lists the selected pack's `Código de Producto` (when
  present), `Unidades` and `Cantidad`.
- The checkout billing step centers the inline SENIAT mark above the form as the
  fiscal authority cue, with a 0.75rem block margin.

### Changed

- Checkout step 3 now defaults to `Pago móvil` (`mobile_payment`) and lists it
  before bank transfer in the method selector.
- The checkout step action now renders in the panel footer, so the button uses
  the footer width instead of being shrunk by the checkout body padding. The
  redundant note below the submit button is gone.
- Checkout step 4 asks for the origin phone only for `Pago móvil`; bank
  transfers skip it and submit `payer_phone: null`.
- Checkout buyer fields now read `Titular de la Factura` and
  `Nro. de Teléfono`. The identity document splits into two labeled fields:
  `Tipo de Documento` (options rendered as `V - Venezolano`) and
  `Número de Documento`.
- Checkout cards drop their inner padding, the billing section loses its
  redundant `Datos de facturación` heading and uses the `3.5` spacing gap, and
  checkout form controls use a thinner `1px` SCAEM tertiary outline while
  keeping the valid, invalid and disabled states. Focus-visible now removes the
  outline and switches the border to the primary color.
- Checkout step labels now read `Paso {current}: {purpose}`, with the step
  number in SCAEM secondary and the purpose in the default text color.
- Checkout step 1 centers the pack name as its title (the “Resumen de la
  recarga” heading is gone), drops “IVA incluido”, always shows `Descuento` at
  `0%`, adds `Subtotal`, and promotes `TOTAL A PAGAR` to the largest, boldest
  line with subtle dividers between price rows.
- Checkout step 1 drops the card padding and uses a 0.75rem gap, the pack title
  takes a 1.5rem block margin, the product rows use the `sm` size with a 1rem
  block-end margin, and the compact BCV mark grows to 4rem with a 1rem gap
  before its text.
- Checkout step 3 replaces the native radio decoration with selectable cards
  that use a success border when selected, splits `PagoMóvil` into its two brand
  colours, and shows `Transferencia` in dark blue.
- Checkout step 3 destination rows group each label and value in one container
  so the outlined copy action centers on both lines. Labels use the dark gray
  token, values use `base`, and the amount is bold and red.
- Checkout step 3 copy buttons are outlined; “Copiar todos los datos” shows an
  icon plus label, switches to the success theme after copying, and step-3
  buttons share the small radius.

### Fixed

- Checkout step 3 prefetches destinations during billing and loads each rail
  once, so entering the step no longer flashes the loading state.
- Checkout step 3 selects destination banks client-side instead of re-querying
  the BFF when the bank changes.
- Checkout step 3 renders the danger note only with the loaded destinations, adds
  its danger border, and includes the exact amount in the copy.
- “Copiar todos los datos” now copies sanitized values only: bank code appended,
  digits-only phone and account number, RIF normalized to `{letter}-{number}`,
  no `Bs.` prefix, and no account-type row.
- The checkout danger note renders its amount with the same bold weight as the
  red `Monto a pagar` value.
- The vanilla lab checkout fixtures wait for the new `Paso {current}:` progress
  labels and fill the updated buyer field labels, so steps 2 to 4 no longer stop
  at the step transition.

## [1.2.0] - 2026-12-07

### Changed

- Checkout confirms the purchase as soon as `POST /checkout` answers
  `201 verified`; the credit grant keeps resolving in the background without
  blocking the success surface.
- The blocking overlay only covers the `POST` request. After nine seconds in
  flight it switches to “Estamos verificando tu pago…” instead of showing a
  silent spinner.
- The success surface now shows only the check icon, title, thank-you, static
  next steps and the “Entendido” button; the purchase identifier, the credits
  sub-state and the new-balance copy were removed.
- The success surface uses the panel pattern background, a blue check badge and
  a verified-payment heading in SCAEM red, with an icon-based three-step list,
  a centered “¡Nunca estarás solo!” footer and a full-width button.
- The success surface now animates in as a reward screen: the badge and heading
  first, then the three next-step rows one after another, and finally the
  “Entendido” button. The sequence is CSS-only, uses opacity/transform, and is
  disabled under reduced motion.

### Fixed

- A credit-status read failure no longer reverts a confirmed purchase or turns
  it back into the pending/verifying surface.

## [1.1.0] - 2026-12-04

### Added

- Pricing and checkout share a beige `BcvRateBadge` card with the official black
  BCV mark, the mandatory `Tipo de Cambio de Referencia` title, the rate and its
  quote time. The SVGO-cleaned mark is public domain (`PD-VenezuelaGov`, Wikimedia
  Commons) and adds ~15.5 KB of inline SVG source to the ESM and IIFE bundles,
  with no runtime fetch or CSP dependency.
- `pnpm run lab:full` builds and copies the IIFE, then starts the mock BFF and
  the Vite dev server together, so the lab and vanilla pages no longer need two
  terminals.
- `FormField` is a reusable field primitive (label, control, hint and error)
  with a typed render prop and shared `emergency-field__control` styling.

### Fixed

- The style contract suite no longer crashes when `dist/styles.css` is absent;
  the built stylesheet is read outside the skipped `describe`, so the
  built-output assertions skip cleanly instead of failing with `ENOENT`.
- Checkout field labels use the `sm` font size instead of `xs`, matching the
  shared field labels.
- Host baseline rules no longer distort panel text, form controls or lists: the
  defensive reset also normalizes `float`, `position`, `width`, `height` and
  `line-height`, covers `option`, and lets list items inherit their list style.
- The vanilla lab checkout fixtures resolve the document number through its
  `aria-label`, wait for enabled step actions and for the origin banks, so steps
  3 and 4 no longer stop at billing.
- The idle prompt and footer background pattern render again: the custom
  background tokens were corrected from the invalid `--de-emergencia-*` prefix
  to `--de-emergency-*`.

### Changed

- The pricing catalog is prefetched when the ready panel opens and cached for
  10 minutes (gcTime 15) by TanStack Query, so reopening pricing inside the
  window makes no request. One `QueryClient` owns the catalog: the packs module
  cache drops to `cacheTtlMs: 0`, `fetchPacks({ force: true })` revalidates with
  `staleTime: 0` instead of clearing the cache, and destroy removes only the
  pricing query. The IIFE grows to ~171 KB gzip; ESM/CJS externalize
  `@tanstack/*`.
- The reference rate is shown once per screen by `BcvRateBadge` instead of in
  every package card and the checkout summary paragraph. Pricing renders it
  after the last package and reserves its height with a skeleton row while packs
  load, so the layout does not jump when the quote arrives.
- Font sizes now come from a single Tailwind-based scale
  (`--de-emergency-font-size-xs` … `9xl`, `xs` = 0.75rem floor) in
  `src/styles/tokens.css`. Every panel `font-size` uses a scale token or a
  `clamp()` built from them, so no component hardcodes a `rem` size again. The
  legacy `--de-emergency-font-small`, `--de-emergency-font-medium` and
  `--de-emergency-font-title` aliases are kept as deprecated override points,
  rebased on the scale; `font-title` moves from 1.75rem to 1.875rem (+2px).
- Colors and spacing are centralized in `src/styles/tokens.css`: the panel no
  longer contains color literals, and the spacing scale gained the missing
  0.125rem–3rem steps used by gaps, padding and margins.
- Panel styles are authored under doubled root selectors and add a defensive
  reset for text and form controls, so host element and class rules up to
  `(0,2,x)` no longer override the panel. The panel and resume overlay expose
  `data-de-emergency-surface` attributes for stable host overrides.
- Border radii now come from three tokens (`radius-pill`, `radius`,
  `radius-small`): every raw `border-radius` resolves to one of them, `0`,
  `50%` or `inherit`. The history summary (`1.5rem`) and checkout overlay card
  (`1rem`) flatten to the shared `radius` (`0.5rem`).
- Interactive controls use `min-height: var(--de-emergency-control-height)`
  (`3rem` / 48px, also the WCAG 2.2 target size) and inputs use
  `var(--de-emergency-input-height)` (`3rem`, matching the control height).
  Controls no longer declare a fixed `height`, so zoomed text can grow them.
- Checkout and pre-emergency fields now use `FormField`: the bp-derived input
  shape, per-field placeholders, and the shared `--de-emergency-scaem-primary`
  border.
- Pricing typography follows the shared scale: the title is `xl`, the package
  label is `base` with no letter spacing, every price is `4xl`/800, and the
  total value is `3xl`. The highlighted pack no longer changes the price size,
  only its color.
- Valid fields use the `--de-emergency-success` border again.

## [1.0.1] - 2026-12-03

### Fixed

- Checkout no longer treats the purchase-level `status = verified` as grant
  confirmation. Success now waits for `stages.recharge = succeeded` or
  `credits.confirmed = true`, so the panel does not report a grant before the
  credits ledger row exists.

## [1.0.0] - 2026-12-02

### Added

- The checkout is now a four-step wizard: order summary, billing data, payment
  destinations and payment validation, followed by a success screen with next
  steps. A processing overlay covers submit and verification, and the step
  action stays gated by blur/change validation.
- Step 3 consumes the BFF `GET /checkout/payment-destinations` contract for
  both rails, renders distinct mobile and transfer layouts, offers per-field and
  copy-all actions, formats the VES amount, phone and RIF, and shows the QR only
  when the BFF provides it. Multiple banks render a destination-bank selector.
- `EmergencyClient` gains `loadPaymentDestinations(rail, bank?)` and
  `cancelPaymentDestinations()`; the checkout slice gains `destinations`,
  `destinationsStatus` and `destinationsRail`, and the panel passes a credits
  refresh action for the success screen.
- The BFF client gains `GET /checkout/payment-destinations` with its query
  types and runtime guard; `toCheckoutDestinations` normalizes the payload.
- `CreditPackQuote` accepts an optional `discount`; the summary renders the
  discount row only when the value is present and non-zero.
- The lab is grouped into Panel, Emergencias, Créditos and Checkout sections and
  gains checkout fixtures for every wizard step and failure, with DOM helpers
  that fill valid data without editing code.
- A checkout screen completes a pack purchase against the BFF: buyer and
  payment data, transfer and pago móvil tabs, validation, success, pending,
  refused, conflict and retryable failures, status polling and a credits
  refresh on confirmation.
- `EmergencyClient` gains `fetchPacks`, `beginCheckout`, `submitCheckout`,
  `refreshCheckoutStatus` and `resetCheckout`; the store gains `pricing` and
  `checkout` slices, and the panel receives them as screen props.
- The BFF client gains `GET /packs`, `GET /banks`, `GET /checkout/config`,
  `POST /checkout` and `GET /checkout/{purchaseId}`, with runtime guards for
  every payload.
- New exported types for the quote, banks, checkout submission and state, plus
  the `toCheckoutBanks` and `toCreditPackQuote` normalizers.

### Changed

- Checkout and pricing amounts render as `Bs. 6.470,00` instead of
  `6.470,00 VES`; the quote line reads
  `Tipo de Cambio de Referencia Bs. {rate} · {quotedAt}` with the timestamp in
  Venezuela local time.
- Checkout inputs now carry placeholders, the document-type select is narrower
  than the document number, and selects use an inset chevron.
- The billing document type and number share one “Documento de Identidad”
  label with both inputs side by side.
- Checkout cards are borderless and the step action stays pinned at the bottom
  while the wizard content scrolls.
- Payment destination rows stack the label above the value and use an icon-only
  copy action that switches to a check; “Copiar todos los datos” spans the full
  width. Copying uses the async Clipboard API from `src/core/clipboard.ts`.
- Phone validation copy now names the registered bank phone for the origin field
  and the accepted formats for the billing phone.
- Payment destination details are typed per rail, the rail codes live in
  `src/core/checkout-codes.ts`, and template interpolation is shared across the
  wizard and success screen.
- Checkout method codes are English internally (`mobile_payment`,
  `bank_transfer`); the BFF `payment.method` wire values remain `pago_movil`
  and `transferencia` and are mapped once when building the submission.
- Buyer and origin phones accept `+58…`, `04…` and `58…`; the display keeps the
  user's format while validation and submission normalize to `58` plus ten
  digits. Checkout validation now runs on blur and re-runs on change after the
  first blur.
- Pricing shows the BFF `price_per_alert` as the per-alert label when the field
  is present; an absent value renders no label and leaves the catalog usable.
- Pricing now reads only the BFF `GET /packs`; it shows the USD price, the VES
  total, the exchange rate and the quote time from the BFF and never recomputes
  money. The direct `/v2/credits/packs` client is gone.
- `apiBaseUrl` is removed from `EmergencyConfig`: pricing no longer calls the
  API directly and the library needs a single BFF base URL.
- `CreditPack` now carries a `checkout` quote with the BFF amount and readiness.

### Fixed

- Checkout no longer renders a “Dato válido” message; valid fields only change
  colour. The submit note is centred and the payment warning uses the intended
  padding and font size.
- Selects keep the shared input background, border, radius and height after the
  inset chevron change.
- The identity-document group uses a labelled container instead of
  `fieldset`/`legend`, so the label-to-input gap applies consistently.

### Removed

- Checkout no longer collects `payer_is_buyer`, `destination_mobile_number` or
  `issuer_customer_id`: the buyer is always the payer, and the BFF defaults the
  flag. The payment submission omits those fields.

## [0.11.1] - 2026-11-25

### Changed

- The versioning guide no longer pins a current version; `package.json` and the
  changelog are the canonical sources.

### Fixed

- Alert history rows always show the `seen` field and use filled icons: a
  filled check when the alert was seen and a filled cross when it was not,
  instead of hiding the row for unseen alerts.

## [0.11.0] - 2026-11-25

### Added

- `CreditHistoryEntry` gains `status`, `statusTimestamp`, `seen`, `ref`,
  `reporterPhone` and `package`, mapped from the BFF credit history payload.
  Hosts that build `CreditHistoryEntry` objects by hand must supply the new
  fields.
- New exported types `CreditDeliveryStatus`, `CreditHistoryPackage` and
  `CreditHistoryPackagePayload`.
- The history screen shows a "Disponible" card above the section title, with
  the available rounds, alerts and contacts for both alerts and top-ups.
- The details and history screens poll their credit summary and current history
  page every 10 seconds while mounted, pausing while the document is hidden.
- Layout-matching loading skeletons on the details and history screens replace
  the first-load empty messages.

### Changed

- History and details screens render alerts as collapsibles (kind, reporter
  phone, seen check, "Saldo" rows) and top-ups as cards (package, alerts amount
  — falling back to the ledger amount without a package —, ref), with
  details buttons that open the history filtered by type and timestamps in
  Venezuela local 12-hour time. The `message-detail`
  screen is removed, `EmergencyScreenId` drops `'message-detail'`, and
  `CreditHistoryKind` gains `simulacrum`.
- Credit history now loads on demand when the user enters the details or
  history screen instead of at session start, and revalidates silently when a
  page is already cached.
- The abort history label is `Aborto` again, naming the aborted emergency
  message instead of a cancellation.

### Fixed

- The history ledger refreshes after simulation, activation and abort instead
  of showing the page cached at session start.

## [0.10.0] - 2026-11-20

### Added

- `AbortResult` gains optional `code` and `partial` fields so hosts can
  distinguish partial delivery from a normalized abort failure.

### Changed

- Abort debits now carry their own `abort` history kind instead of falling back
  to the emergency or simulacrum type, with a `Cancelación` label in the history
  screen.
- Documentation links point to the BFF HTTP contract at its new path
  (`docs/bff/routes.md`) after the BFF documentation consolidation.
- Versioning docs describe the `0.y.z` development line and reserve `1.0.0` for
  the first public release after general testing.

### Fixed

- A `402 insufficient_credits` abort keeps the emergency active and shows
  credit-specific feedback instead of clearing the snapshot.
- A partial abort no longer claims that every contact was notified.
- A `2xx` abort with `deleted: false` keeps the emergency active, and
  `emergency_not_found` clears a stale snapshot as an already-completed abort.

## [0.9.0] - 2026-11-19

### Added

- Credits now render real data from the BFF `GET /credits` and
  `GET /credits/history` routes: the primary availability card, the details
  summary and preview, the history screen and the message detail read the
  controller credit state instead of demo constants. `createBffClient()` exposes
  `credits()` and `creditHistory()`, and the client adds `refreshCredits()` and
  `loadCreditHistory(page?, perPage?)`.
- Extra alerts render as a conditional suffix in the availability card and the
  balance sentence, and credit loading/unavailable states replace the previous
  fabricated values.
- Credit response guards validate the envelope only; the mappers normalize
  missing, renamed or extra fields so an API change does not discard a usable
  balance or page.
- Administrative screens (`pricing`, `details`, `history`, `message-detail`)
  render a blue header through the new `EmergencyHeader` `variant` prop, while
  the primary, active emergency and pre-emergency screens keep the red default.
- The details screen splits history into an `Alertas` section and a `Recargas`
  section filtered from the same BFF collection, keeping a single
  `Ver historial` action below both sections.

### Changed

- Details, history and message-detail bodies keep their horizontal padding
  while gaining `1.25rem` of vertical padding, the details sections spread
  further apart, and every empty placeholder now renders as a centered card
  with an inbox icon instead of a bare paragraph. The repeated spacing values
  live in `tokens.css`.
- History rows no longer render a list marker and normalize their text to
  `line-height: 1.5`; text elements inside the panel inherit Poppins without
  `!important`.
- The emergency history badge reads `Alerta` while its semantic
  `data-kind="emergency"` stays unchanged, and card dates still come from the
  BFF `created_at` values mapped to `createdAt`.
- `EmergencyClientState` exposes a single `credits` object (`credit`, `history`,
  `pagination`, `summaryStatus`, `historyStatus` and `error`) instead of separate
  credit fields.
- Credit history dates and values come from each BFF entry, with authoritative
  `rounds` preserved instead of recomputed. History kinds now cover `refund` and
  an `other` fallback.
- The pricing round projection keeps its pre-existing fixed 3-contact
  calculation and does not depend on the signed-in user's credit contacts.

### Removed

- Internal demo constants `DEMO_AVAILABLE_MESSAGES`,
  `DEMO_DESIGNATED_RESPONDERS` and `DEMO_ALERT_HISTORY`, plus the
  `currentAlertBalance` and `historyEntryRounds` selectors.

## [0.8.0] - 2026-11-18

### Added

- New matrix pixelated based background tokens
- `Icon` accepts a `size` prop to override the default `1rem` size; numbers are
  treated as pixels and strings accept any CSS length.

### Changed

- `SimulationResult` now carries the upstream `code` on failures and a
  `partial` flag on successes, so feedback copy is resolved from structured
  data instead of comparing the translated message string.
- Emergency feedback now explains the situation in a contextual title and
  action-oriented text resolved from an error-code map, drops the redundant
  details block, and hides the `Prueba` footer action when the feedback started
  in the pre-emergency screen. The standalone `EmergencyError` surface resolves
  its copy from the error code and no longer renders details.
- Pre-emergency phone input no longer renders the fixed `+58` field: the
  dialling code is implicit, a typed `+58`/`58` prefix is stripped, and the
  national leading zero stays visible while the delivered E.164 value omits it.
- Pre-emergency width and legibility: the phone input fills the available space
  with larger digits, and the permission notice gains vertical block padding.
- Prompt Region Close button styling
- Prompt Region and Footer's background, and colors
- Size of prompt region's close button's icon to 1.5rem
- The primary availability recharge action now renders the new
  `return-on-investment` icon, sized `1.35em` to match the button label.

### Removed

- Unused internal `copy` keys: `errorTitle`, `errorText`, `errorDetailInfo`,
  `errorDetailRetry`, `geolocationTitle`, and the previous geolocation strings.
  `copy` is not exported from the package entry point, so this is internal only.

## [0.7.1] - 2026-11-17

### Added

- Recognizes the BFF `insufficient_credits` error: activation renders dedicated
  Spanish copy, returns to the `ready` phase and emits `emergency:fallback` so
  the host can offer the hotline; `simulate()` renders the same copy without the
  emergency fallback.

### Changed

- `insufficient_credits` is a new `EmergencyErrorCode` union member. Consumers
  with exhaustive `switch` statements over error codes need a new branch; this
  is a minor bump under the pre-1.0 policy.

## [0.7.0] - 2026-11-09

### Added

- `simulate()` now captures geolocation and sends it in the `POST /simulacrum`
  body, following the activation fallback path when the capture fails.
- New `emergency:location` event emitted after a successful geolocation capture,
  and the captured position is included in `emergency:activated` and
  `emergency:simulated`.

## [0.6.2] - 2026-11-06

### Added

- `activate()` now sends the captured `contactPhone` as `reporter_phone`, and
  `EmergencySnapshot.reporterPhone` exposes the phone returned by the BFF.

### Changed

- The panel header, title and pre-emergency selectors are scoped under
  `.emergency-panel` so host styles are less likely to override their colors.

## [0.6.1] - 2026-11-06

### Added

- The abort and simulation confirmation dialogs now show a spinner and disable
  both buttons while the request is in flight, preventing duplicate submissions.
  The vanilla lab exposes both pending states through dedicated cards.

### Changed

- Feedback dismiss time for `simulacrum` and `emergency` feedback augmented both to 12 seconds
- Feedback component now renders 3.5rem svg instead of 1.5rem

## [0.6.0] - 2026-11-06

### Added

- Alert details, history and message detail screens with a mocked alert domain:
  the details screen shows the remaining-alert summary and a two-entry
  preview, the history screen reveals the full list through "Ver más", and
  each row opens a read-only message detail.

### Changed

- The idle primary screen no longer renders a header. The close control now
  sits in the top-right of the prompt region, which adopts the footer
  background, round top corners and a squared footer so both surfaces join
  into one continuous block below the availability card.

## [0.5.0] - 2026-11-05

### Added

- `pre-emergency` screen shown the first time the primary screen's emergency
  button is pressed during a panel session. It asks for a Venezuelan mobile
  phone number with a fixed `+58` prefix, formats the national number, validates
  it as `4xx + 7 digits`, and enables the emergency action only when the number
  is valid.
- `contactPhone` client state and `setContactPhone()`, cleared by `close()` and
  `destroy()`. The captured phone is kept client-side for the current panel
  session and is not sent to the BFF yet.

### Changed

- All screen body areas now use a uniform `0.75rem` padding.
- While the primary screen is idle, its header shows only a dark close button on
  a transparent background; the panel title stays available to assistive
  technology but is visually hidden. Activation, loading and feedback states
  keep the original opaque header.
- The idle primary body splits the space evenly: the administrative
  availability block and the emergency prompt take half each, with the red rule
  keeping its natural height between them.
- The resume notification now uses the emergency palette tokens instead of
  hardcoded orange values, and its action button follows the shared emergency
  button convention.
- Pricing package cards now show the rounds footnote above their select button
  on a subtly darker background, replacing the single footnote below the
  catalog.
- The per-message copy reads "IVA Incluido" and the package labels are
  corrected to `$0.07` and `$0.06`, dropping the extra package-2 price note.
- The border radius defaults to `0.75rem` instead of `0.5rem`, and panel
  corners now reference the `--de-emergency-radius` token instead of repeating
  the literal value.

### Fixed

- `pnpm check` now runs the package lint configuration, so local, monorepo and
  split-repository validation report the same lint errors.
- Removed redundant event payload assertions and typed React CSS custom
  properties so `consistent-type-assertions` passes without disabling it.

## [0.4.0] - 2026-11-04

### Added

- Availability section on the emergency panel's primary screen with the
  remaining alert rounds, plus an in-memory screen system for the `primary`,
  `pricing` and `details` screens.
- Package catalog on the `pricing` screen, including the highlighted
  best-value package and a local package selection.

## [0.3.0] - 2026-11-03

### Added

- `realtime` mount option carrying the public Pusher `key`, `cluster` and an
  optional `channelPattern`. Omitting it keeps the client in pull mode.

### Changed

- The client subscribes directly to the API's Pusher app instead of reading
  realtime settings from `GET /config` and `GET /current`.
- Channel names replace `{phone}` with the responder phone in digits-only form,
  matching the API's `PhoneNumberFormatter::stripNonDigits`.
- This is a MINOR release (`0.3.0`): the mount option is a new public
  capability, and removing the BFF-sourced realtime field is a coordinated
  contract change that PATCH would misrepresent.
- `validateConfig` accepts an `EmergencyConfigInput` whose `realtime` value is
  untrusted, matching the runtime validation it already performs. Tests no
  longer need a type assertion to exercise invalid realtime input.

### Removed

- `RealtimePusherConfig`, `RealtimePublicConfig`, the `realtime` field on the
  `ConfigResponse` and `CurrentResponse` types, and the `isRealtimeConfig`
  guard. The client ignores an extra `realtime` key from older BFFs.

## [0.2.1] - 2026-11-03

### Changed

- The release pipeline runs check, tests and build once through npm lifecycle
  hooks; CI and the publish workflow no longer repeat those steps.

### Removed

- The custom tarball inspection. `package.json` `files` already defines the
  published contents, so the release only needs check, tests and build.
- Top-level `responders` from `RefreshResponse`. Read responders from
  `emergency.responders`.

## [0.2.0] - 2026-11-03

### Added

- Runtime injection of the Google Sans, Montserrat and Poppins Google Fonts,
  configurable per family through the `fontLoading` mount option. Font
  installation now happens independently of controller creation.

### Changed

- Geolocation failures now surface as the standard error feedback card, which
  can be dismissed and auto-dismisses after five seconds, instead of the inline
  phone fallback card. Their messages guide users to grant permission or retry
  instead of directing them to call. The `emergency:fallback` event still
  carries the host fallback configuration.
- The abort and simulation confirmation dialogs now follow the original
  `bp.scaem.app` modal skin: evenly padded body and footer, an unboxed 4rem icon
  at 75% opacity, an `h5` title that shares the body text colour at a heavier
  weight, lighter body text, and full-width `scaem-btn` actions that grow inside
  the footer, which is reversed so cancel sits on the right. The card is capped
  at 28rem on desktop. Simulation keeps its blue confirm action, while cancel is
  a neutral transparent action with a light hover background. The abort confirm
  action darkens on hover through the new `--de-emergency-red-pressed` token.
- The `emergency` icon is drawn as a filled Star of Life with its own 640x640
  viewBox, and the refreshed paramedical mark artwork moved to
  `react/components/icons` alongside the other icons.
- Status panel layout: footer actions are centered and no longer wrap, buttons
  are wider on mobile, and spacing plus header contrast were adjusted with a
  new `--de-emergency-primary-foreground` token.
- Feedback message icons reuse the shared `status-icon` sizing, feedback text
  uses balanced wrapping, and the generic error title now reads
  `Ha ocurrido un error`.
- Abort and simulation feedback now hides the status panel and dismisses itself
  after three seconds, so the panel comes back without an extra click.

### Fixed

- Activation failures now surface as the transient error feedback card, which
  auto-dismisses like geolocation errors, instead of the persistent error
  surface that rendered alongside the paramedical mark and question.
- Dismissing failed simulation or abort feedback now removes the
  acknowledged message without revealing the generic error surface again.
- The illustration and question are hidden while the emergency session loads,
  with the spinner centered in a column.
- The illustration and question are also hidden while abort or simulation
  feedback is displayed, so transient results do not compete with the idle
  prompt.
- Footer actions are disabled while feedback is displayed, since they cannot
  run until the feedback is dismissed.

### Removed

- The inline `EmergencyFallback` phone surface, its component and its
  `fallbackTitle`, `fallbackDescription` and `fallbackCall` copy. The `fallback`
  configuration is still emitted through `emergency:fallback`.
- Per-responder emergency message row from the status panel, along with its
  `EmergencyMessageRow` component and unused styles.

## [0.1.0] - 2026-10-28

### Added

- Framework-agnostic emergency client core: typed phases, transition table,
  typed events, BFF client with CSRF handling, Zustand store per mount.
- Emergency lifecycle: session, resume from `GET /current`, activation with
  geolocation, simulation, refresh/reconcile and confirmed abort.
- Public Pusher subscription for delivery updates with reconnect, tab-focus and
  network-online reconciliation.
- Accessible React 19 panel: dialog semantics, focus trap, Escape close, abort
  and simulation confirmations, resume notification, fallback surface, realtime
  status and feedback.
- Mount API and IIFE bundle (`window.DataEmergenciaEmergency.mount`) with React
  bundled and CSS injected.
- ESM/CJS builds with declarations and extracted CSS.
- Vanilla no-build example, deterministic visual lab with fixture scenarios,
  mock BFF, split-repository workflow and release checklist.
