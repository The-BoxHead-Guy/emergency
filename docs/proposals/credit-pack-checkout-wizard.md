# Proposal: Canonical credit-pack checkout wizard

**Status:** historical design proposal. Implemented and shipped in library
`1.0.0`; see [`docs/features/checkout-wizard.md`](../features/checkout-wizard.md)
for the current behavior. The gaps below describe the pre-`1.0.0` state.
**Scope:** `libs/emergency` checkout UI, with BFF/API data dependencies called out.
**Related:** [`design-bff-and-library.md`](../../../../docs/plans/credit-pack-checkout/design-bff-and-library.md) §5,
[`routes.md`](../../../../packages/emergency-bff/docs/bff/routes.md).

---

## 1. Question: is the lab a complete checkout harness today?

**No, not for the canonical flow.** The lab can perform the full fictional
happy path at the transport level, but it only exercises the current
single-screen checkout, not the proposed four-step wizard.

### What is ready

- Three packs are served by the mock BFF (`emergency-alerts-100`,
  `emergency-alerts-200`, `emergency-alerts-test-1`).
- Selecting a pack now calls `beginCheckout` and navigates to checkout.
- The mock serves `GET /config`, `POST /session`, `GET /packs`,
  `GET /checkout/config`, `GET /banks`, `POST /checkout` and
  `GET /checkout/{purchaseId}`.
- `POST /checkout` creates an in-memory purchase and returns `verified`;
  status returns a confirmed grant; `GET /credits` returns the refreshed
  balance.
- The controller already models `submitting → verifying → success | pending |
  error` and the vitest suite covers pending polling, refused, conflict,
  validation, unavailable and provider-down responses.
- The lab includes deterministic fixture buttons for the emergency flows.

### What is not ready for the canonical flow

| Gap                                                                                 | Evidence                                                                   |
| :---------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| No wizard steps; one long form combines buyer data, payment data and submit         | `src/react/screens/checkout/index.tsx`                                     |
| No step 1 breakdown (discount, importe, subtotal, IVA 16%)                          | `CheckoutSummary.tsx` shows only USD price, VES total, rate and quote time |
| No payment-instruction screen (destination bank, phone, RIF, account, copy buttons) | No such UI or BFF payload                                                  |
| No full-screen “Procesando tu pago…” state                                          | `CheckoutStateView` renders an inline pending block                        |
| No “He realizado el pago” transition                                                | Submit is a single button                                                  |
| No success “next steps” card / “Entendido” return                                   | `CheckoutStateView` shows title, alerts, balance and a back button         |
| No real-time validation on blur                                                     | Validation runs on submit only                                             |
| No checkout timing/error fixtures in the lab                                        | `examples/vanilla/mock-bff.mjs` has no checkout scenarios or delays        |
| Payment rail split is only a tab; there is no per-rail instruction content          | `PaymentFields.tsx`                                                        |
| Phone accepts only `58` + 10 digits                                                 | `validation.ts` rejects `+58…` and `04…`                                   |

The lab therefore corroborates **transport and final states**, not the
**step-by-step native experience**.

---

## 2. Target flow

```
Pricing (pack click)
  → Checkout wizard
      Step 1  Verification / order summary
      Step 2  Datos de facturación
      Step 3  Payment instructions (pago móvil | transferencia)
      Step 4  Payment validation (origin data + processing)
  → Success (next steps)
  → Primary (credits updated)
```

Every step ends with **“Siguiente”**, except step 3 (“He realizado el pago”)
and step 4 (automatic validation). The user can go back one step without
losing entered data.

### Step 1 — Verification / order summary

Display:

- Pack name and alert count.
- USD price.
- Discount when present (currently no discount field exists).
- Importe / subtotal.
- IVA 16%.
- Total in VES (the amount to charge).

**Data status:** the BFF quote already provides `net`, `tax`, `total`,
`price_usd`, `raw_total` and `adjustment`. There is **no discount field**.
Confirm whether “importe” means `net` or the USD price before building this
step.

### Step 2 — Datos de facturación

Fields:

- Full name.
- Document: `[DNI-TYPE][DNI-NUMBER]`.
- Phone.
- Email.
- Simple address.

**Data status:** already collected and validated by the current checkout
(except the phone format widening and the combined document input UX).
The BFF `POST /checkout` accepts all of these fields today.

### Step 3 — Payment instructions

The screen changes by rail.

**Pago móvil**

- Bank.
- Phone number.
- RIF.
- Recipient name.
- Amount (total).
- Copy button per field.
- “Copiar todos los datos” button.
- Danger message: pay exactly the amount shown.

**Transferencia**

- Bank.
- Recipient name.
- RIF.
- Account type.
- Account number.
- Account email.
- Amount (total).
- Copy button per field.
- “Copiar todos los datos” button.
- The same danger message.

**Data source — decided.** The payment destination data belongs to the API
receipt and will be exposed by the BFF as canonical checkout payment
instructions. The library must consume that BFF payload and must not keep its
own copy, hardcode any destination account, or read the API directly.

The BFF should expose one canonical payload for both rails, for example
`GET /checkout/payment-instructions` (or an additive block on
`GET /checkout/config`). Required fields:

- `pago_movil`: bank code/name, destination phone, RIF, recipient name, amount.
- `transferencia`: bank code/name, recipient name, RIF, account type, account
  number, account email, amount.
- `amount` is the quote total already returned by `GET /packs`; the instruction
  payload should reference it rather than recompute it.

If the API receipt data is not ready when the wizard ships, the BFF can serve
the canonical shape from configuration temporarily, but the library contract
does not change.

Step 3 is the only step whose “next” button reads **“He realizado el pago”**.

### Step 4 — Payment validation

The user confirms the payment they already made:

- Origin bank.
- Origin phone.
- Date (today by default).
- Reference.

On submit:

- Full-screen overlay with “Procesando tu pago…” and a loading indicator.
- Disable the whole wizard while the request is in flight.
- Call `POST /checkout`, then poll `GET /checkout/{purchaseId}` on the existing
  backoff.
- On success, go to the success screen.
- On validation/refusal/conflict/unavailable/provider-down, keep the entered
  data and show the matching recovery UI.

**Data status:** the transport, state machine and error mapping exist. Only the
full-screen presentation and the step split are missing.

### Success

Show, only after verification:

- Check icon.
- Title.
- Thank-you description.
- “Próximos pasos” card:
  1. The invoice will be sent to the registered email.
  2. All emails include the support phone number.
  3. “Nunca estarás solo.”
- “Entendido” button → primary screen with refreshed credits.

**Data status:** success already refreshes credits and exposes balance/rounds.
The next-steps card and specific copy are missing.

---

## 3. Validation and interaction proposal

### Checklist — real-time validation

- [ ] Validate each field on blur (focus loss), not only on submit.
- [ ] Re-validate a field on change only after it has been blurred once.
- [ ] Clear a field error as soon as the value becomes valid.
- [ ] Keep submit disabled until the step is valid.
- [ ] Move focus to the first invalid field when “Siguiente” is pressed.
- [ ] Preserve values when moving back or when the BFF rejects.
- [ ] Add tests for blur validation, error clearing and step gating.

### Checklist — phone formats

Accept all of:

- `+584121231234`
- `04121231234`
- `584121231234` (current BFF form)

Normalize to `58` + 10 digits before sending to the BFF, while preserving the
user’s display format. Confirm whether `0412…` should be stored/displayed as
entered or normalized.

### Checklist — payment rails

- [ ] Step 3 renders a distinct layout for `pago_movil` and `transferencia`.
- [ ] Step 4 asks for the fields the BFF actually validates:
      origin bank, origin phone, date, reference.
- [ ] `payer_is_buyer` remains supported.
- [ ] Conditional `destination_mobile_number` / `issuer_customer_id` behavior
      is confirmed against the BFF before keeping or removing it.
- [ ] Copy actions work per field and for the whole instruction block.
- [ ] Amount formatting is per field: VES amount with grouping/decimals, phone
      grouped, RIF formatted.

---

## 4. Lab harness proposal

To corroborate the wizard UI before calling it canonical:

- [ ] Add checkout scenarios to `examples/vanilla/mock-bff.mjs`:
      `checkout-slow` (2–3 s), `checkout-pending` (poll twice then verify),
      `checkout-refused`, `checkout-conflict`, `checkout-unavailable`,
      `checkout-provider-down`.
- [ ] Add a lab fixture row per scenario so each wizard state is reachable
      without editing code.
- [ ] Add a wizard fixture that stops at each step (step 1, 2, 3, 4, success).
- [ ] Add mock payment-instruction data mirroring the BFF canonical payload
      for both rails.
- [ ] Document the expected screenshot review at 360 / 768 / 1280 px.

---

## 5. Open questions

1. Does “importe” mean the quote `net` (subtotal before IVA) or the USD list
   price?
2. Is a discount a real domain concept, or should the summary hide it until a
   discount exists?
3. Should the destination `pago móvil` phone accept `04…` display form and
   normalize to `58…` for validation?
4. Should step 4 keep asking for the destination/issuer fields currently in
   the UI but ignored by the BFF validator?
5. Is the success “next steps” content static copy or BFF-provided?

---

## 6. Suggested implementation order (if approved)

1. Confirm step 1 field semantics (importe/subtotal/discount).
2. Add the payment-instruction data to the API receipt and expose it from the
   BFF.
3. Refactor checkout into wizard steps while preserving the existing
   controller state machine.
4. Add blur validation and phone normalization.
5. Add the full-screen processing overlay and success next-steps card.
6. Add lab scenarios and visual review.
7. Only then call the flow canonical.
