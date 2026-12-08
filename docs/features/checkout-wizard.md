# Checkout wizard

The credit-pack checkout is a four-step wizard inside the emergency panel. It
replaces the previous single-screen form while keeping the same controller
state machine, BFF contract and money rules: the library displays the BFF quote
and destination data and submits only buyer/payment data.

## Steps

| #   | Internal id    | Visible title        | Action label         |
| --- | -------------- | -------------------- | -------------------- |
| 1   | `summary`      | Verifica tu pedido   | Siguiente            |
| 2   | `billing`      | Datos de Facturación | Siguiente            |
| 3   | `destination`  | Realiza el pago      | He realizado el pago |
| 4   | `confirmation` | Registra tu pago     | Registrar pago       |

The progress label reads `Paso {current}: {purpose}`: `Paso {current}` uses the
SCAEM secondary color and the purpose uses the default text color.

The active step lives in `src/react/screens/checkout/index.tsx` and resets when
the selected pack changes or the checkout resets. The header back arrow moves
one step back without clearing values; on step 1 it leaves the screen.

Implementation: `wizard.ts` (ids, order, labels), `CheckoutSummary.tsx`,
`BuyerFields.tsx`, `PaymentDestinations.tsx`, `PaymentFields.tsx`,
`ProcessingOverlay.tsx`, `SuccessNextSteps.tsx`, `CheckoutStateView.tsx`.

## Step 1 — summary

`CheckoutSummary` centers the pack name as the card title (the old “Resumen de
la recarga” heading is gone) and lists the product rows: `Código de Producto`
(`displayableId`, only when present), `Unidades` (`{alerts} alertas de
WhatsApp`) and `Cantidad` (`1 Paquete`, display-only). Then the BFF money
breakdown:

- `Precio` = `quote.net` in bolívares
- `Descuento` always renders at `0%` (the BFF does not send a discount yet)
- `Importe` = `quote.net`
- `Subtotal` = `quote.net`
- `IVA (16%)` = `quote.tax`
- `TOTAL A PAGAR` = `quote.total`, the largest and boldest line
- one compact `BcvRateBadge` (`Tipo de Cambio de Referencia`, `Bs. {rate}` and
  the quote time), shared with the pricing screen; see
  [`pricing-screen.md`](screens/pricing-screen.md#reference-rate-badge)

Subtle dividers separate the price rows. “IVA incluido” is no longer shown.

Amounts render as `Bs. 6.470,00` (the currency prefix comes first). The quote
timestamp is formatted in Venezuela local time as
`Mes DD, AAAA HH:MMAM/PM`.

No money math runs in the library. The only added contract field is an optional
`discount` on `CreditPackQuote`, mapped from the BFF payload and guarded by the
packs guard. Formatting stays in `src/react/screens/pricing/format.ts`.

## Step 2 — billing

Fields: name, identity document (one “Documento de Identidad” label with the
type and number inputs side by side), email, phone and billing address. The
step action stays disabled until every billing field is valid.

Validation runs on blur, re-runs on change only after the field was blurred,
and clears the error as soon as the value becomes valid. Valid touched fields
get the success border (`emergency-field__control--valid`) without extra
“valid” copy. Untouched and disabled fields never show success. `validateField`,
`validateStep` and `validateCheckoutForm` live in `validation.ts`; the first
invalid field receives focus after a failed form submit. The shared field
primitive is documented in [`form-fields.md`](form-fields.md).

## Step 3 — payment destinations

The step consumes `GET /checkout/payment-destinations` from the BFF. The library
prefetches while the buyer fills step 2, requests once per selected rail, and
filters the selected bank locally; it never stores destination accounts, reads
the API origin or recomputes the amount. The amount shown is `quote.total`.

- Rails: `mobile_payment` and `bank_transfer` (English machine values). The
  visible labels are Spanish; the BFF supplies a `label` for the destination.
- Mobile layout: destination bank, phone, RIF, beneficiary and amount.
- Transfer layout: destination bank, beneficiary, RIF, account type, account
  number, account email and amount.
- A bank selector appears when the rail has more than one destination bank; the
  selected bank filters the already-loaded destinations, so changing it never
  re-queries the BFF.
- The method selector hides the native radio decoration and marks the selected
  rail with a success border. “Pago”/“Móvil” split the two brand colours and
  “Transferencia” uses the dark blue.
- Every field renders its label and value in one container, with the outlined
  icon-only copy action vertically centered beside both lines. Labels use the
  dark gray token, values use `base`, and the amount is bold and red. The icon
  becomes a check after a successful copy.
- “Copiar todos los datos” is also outlined, uses the small radius, shows an icon
  plus text, switches to a success theme after copying, and spans the full card
  width. Step-3 buttons share the small radius.
- Copying uses the async Clipboard API from `src/core/clipboard.ts`. “Copiar
  todos los datos” copies values only, one per line, with the bank code appended
  to the bank name, digits-only phone and account numbers, the RIF normalized to
  `{letter}-{number}`, no `Bs.` prefix on the amount, and no account-type row.
- The QR image renders only when the destination has a `qr_url`.
- A danger note renders with the loaded data, includes the formatted quote total
  in bold and reminds the buyer to pay the exact amount.
- A missing rail or a failed request shows a disabled action or a retry card.

BFF response shape (no `amount` field):

```json
{
  "destinations": [
    {
      "id": 1,
      "rail": "mobile_payment",
      "label": "Pago móvil",
      "bank_code": "0105",
      "bank_name": "Mercantil",
      "beneficiary": "DataEmergencia C.A.",
      "rif": "J-12345678-9",
      "details": { "phone": "04141234567" },
      "qr_url": null,
      "is_active": true,
      "updated_at": "2026-11-28T09:12:44+00:00"
    }
  ]
}
```

`details` is passed through per rail (`phone` for mobile;
`account_type`, `account_number`, `account_email` for transfer). The client
normalizes it in `toCheckoutDestinations` (`src/core/credits.ts`) behind the
`isPaymentDestinationsResponse` guard.

## Step 4 — confirmation

The buyer is always the payer, so the step collects only origin bank, origin
phone, payment date (defaults to today) and reference. The origin phone is
shown and required only for `mobile_payment`; bank transfers skip it and submit
`payer_phone: null`. `payer_is_buyer`,
`destination_mobile_number` and `issuer_customer_id` are gone from the form,
validation, copy and submission; the BFF defaults the payer to the buyer.

On submit the checkout state machine runs `submitting → success | verifying →
pending | error`. `POST /checkout` answering `201 verified` is the authoritative
purchase confirmation: the panel paints the success surface immediately while
the credit grant keeps resolving in the background. Only a failed or refused
`POST` produces `status: 'error'`. A full-screen `ProcessingOverlay` covers the `POST`
only (`status === 'submitting'`) and disables back, inputs and step actions; if
the `POST` is still in flight after nine seconds the copy switches from “Registrando
tu pago…” to “Estamos verificando tu pago…” instead of showing a silent spinner.
The step action renders in the panel footer, so it spans the available width
outside the checkout body padding while the content scrolls. API error mapping
is unchanged (`validation`, `refused`, `conflict`,
`unavailable`, `retryable`, `expired`, `status`), and every entered value
survives a failed attempt.

### Internal method vs wire values

`CheckoutMethod` is the English `mobile_payment | bank_transfer` used by the
wizard, the state and the destinations API. The pre-existing checkout
`payment.method` wire values stay Spanish:

| Internal         | Wire            |
| ---------------- | --------------- |
| `mobile_payment` | `pago_movil`    |
| `bank_transfer`  | `transferencia` |

The mapping happens in one place, `CHECKOUT_METHOD_WIRE` in `validation.ts`,
when `toCheckoutSubmission` builds the BFF payment. All user-facing copy stays
Spanish.

## Phone formats

Buyer phone and origin phone accept `+584121231234`, `04121231234` and
`584121231234`. The input keeps the user’s format; validation and submission
normalize to `58` plus ten digits through `toVenezuelanMsisdn` in
`src/core/phone.ts`. That helper is idempotent and returns `null` for anything
that is not a Venezuelan mobile number.

## Success

`SuccessNextSteps` is a single confirmation surface. It shows the check icon,
“¡Recarga exitosa!”, a short thank-you, the three static next steps (invoice
email, support phone, “Nunca estarás solo.”) and the “Entendido” button.
“Entendido” resets the checkout, refreshes credits and returns to the primary
screen. Pending purchases whose `POST` was not verified keep the manual refresh
surface from `CheckoutStateView`.

The surface enters in beats: the check badge, title and thank-you group first,
then the next-steps card with its three rows revealed one after another, and
finally the “Entendido” button. The sequence is pure CSS on mount (opacity and
transform only); it never delays rendering of the copy or changes its DOM order.

The background credit grant keeps its `pending → retrying | confirmed | failed`
state in `creditsStatus`, but the success surface does not render it. A failed
or malformed status read moves the state to `retrying`; it never reverts the
purchase success. A terminal `stages.recharge = failed` sets `creditsStatus:
'failed'`.

### Background retry cadence

After the `201`, `startCreditsPolling` reads `GET /checkout/{id}` immediately,
then at ~1 s, 1 s, 2 s, 2 s and 3 s, and afterwards on a capped 10 s/15 s cadence
while the panel is open. Closing the panel stops the cadence; reopening it
resumes the check unless the grant is already confirmed or failed. After 8–10 s
without confirmation the state moves to `retrying`; there is no “close and come
back later” instruction and no user action is required.

### Accessibility contract

- The success heading is focusable (`tabIndex={-1}`) and receives focus after
  the `201`.
- `aria-busy` lives on the submit action only, never on the whole checkout
  container.
- The processing spinner keeps its reduced-motion behavior, and the overlay card
  keeps stable dimensions; only opacity/transform animate.
- The success entrance is also opacity/transform only and keeps the heading
  focusable from mount. Under `prefers-reduced-motion: reduce` the whole
  sequence is disabled and every element renders in its final state.

## Controller and state

- `loadPaymentDestinations(rail, bank?)` loads the step-3 data and ignores stale
  responses after a newer request, leaving step 3, a pack change or a reset.
- `cancelPaymentDestinations()` bumps the request token when step 3 unmounts.
- `CheckoutState` gains `destinations`, `destinationsStatus` and the background
  `creditsStatus` (`idle | pending | retrying | confirmed | failed`).
- `CheckoutStateView` owns the success/pending/blocking-error presentation.
- `creditsAreConfirmed()` is the credits predicate only; it never decides the
  purchase success, which comes from the `POST` result.
- `EmergencyClient` exposes `loadPaymentDestinations`; the panel passes it to the
  checkout screen together with a credits refresh action.

## Lab

`examples/vanilla/lab.html` is grouped into **Panel**, **Emergencias**,
**Créditos**, **Checkout** and **General**. The Checkout section drives the real
wizard through DOM helpers that fill valid billing/confirmation data. It covers
the pricing list, steps 1–4, both rails, multiple banks, a missing rail, the
destinations error, processing, pending, success, refused, conflict,
unavailable and provider-down. Each fixture is reviewed at 360, 768 and 1280 px
and reaches its named state with no uncaught JavaScript error and no API-origin
request; the deliberate failure fixtures log the expected HTTP status.

The mock (`examples/vanilla/mock-bff.mjs`) implements the matching checkout
scenarios and the destinations route. Fixture instructions live in
`examples/vanilla/README.md`.
