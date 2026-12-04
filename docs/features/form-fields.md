# Form fields

`FormField` is the shared field primitive for the emergency panel. It renders the
same shape everywhere: label above, control in the middle, hint and error
beneath. It is presentational only — validation, fetching and business rules stay
in the screens.

- Component: `src/react/components/FormField/index.tsx`
- Styles: the `Shared form field primitive` block in `src/styles/panel.module.css`
- Tokens: `src/styles/tokens.css`
- Tests: `tests/form-field.test.tsx`

## Render-prop contract

The caller renders the control, so an `input`, `select` or `textarea` can keep its
own attributes while sharing the field shape.

```tsx
<FormField
  id="buyer-name"
  label="Nombre y apellido"
  placeholder="Ej. Ana Pérez"
  hint="Tal como aparece en tu cédula"
  error={errors.name}
  valid={validFields.has('name')}
>
  {({
    id,
    labelId,
    describedBy,
    invalid,
    valid,
    required,
    disabled,
    placeholder,
  }) => (
    <input
      id={id}
      aria-labelledby={labelId}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      required={required}
      disabled={disabled}
      placeholder={placeholder}
      className={cls('emergency-field__control')}
    />
  )}
</FormField>
```

The component owns the ids and derives the accessibility wiring:

- `id` is the supplied `id`, or a generated one when it is absent.
- `labelId` is `${id}-label`; the label always uses `htmlFor={id}`.
- `describedBy` joins `${id}-hint` and `${id}-error` only when those nodes render.
- `invalid` is `error !== undefined`; `valid` is `valid && !invalid`, so a field
  is never reported as both.
- `required` and `disabled` are exposed because the primitive cannot forward them
  to a control it does not render.
- `error` renders a `<p role="alert">` after the hint.

`hideLabel` keeps the `<label>` in the DOM with `.emergency-field__label--sr-only`
and the caller keeps the accessible name by passing `aria-labelledby={labelId}`.
The label is never removed. `required` draws the asterisk with a CSS `::after`
rule, so it does not change the label text used by tests or by `getByLabelText`.

`className` is appended to the container **raw**, not through `cls()`. Pass an
already-resolved CSS-module class with `cls('…')`; a raw local key such as
`className="emergency-checkout__field--document-type"` would not match the hashed
selector. The document-type modifier in `BuyerFields.tsx` follows that pattern.

## Styling derived from `bp.scaem.app`

- Container: full width inside the panel card (bp used `min(100%, 22rem)`), flex
  column, `gap: 0.25rem`, `position: relative`.
- Control: `min-height: var(--de-emergency-input-height)`, `padding: 1.125rem`,
  `border: 2px solid var(--de-emergency-scaem-primary)`,
  `border-radius: var(--de-emergency-radius-small)`, and
  `font-size: var(--de-emergency-font-size-sm)`. bp's `0.9rem` is off the scale and
  becomes `sm` (`0.875rem`).
- Hover: `--de-emergency-white-pearl` background.
- Focus-visible: a `2px` border plus outline in `--de-emergency-blue-dark`.
- Valid: `--de-emergency-success` border.
- Invalid: `--de-emergency-error` border driven by `aria-invalid="true"`.
- Disabled and read-only: soft background, dashed border and a cursor cue, so the
  state is not signalled by colour alone.

## Border colour

The resting border uses `--de-emergency-scaem-primary` (`#3fabf3`), the same blue
as bp and the panel buttons. On white it measures about **2.5:1**, below the 3:1
that WCAG 1.4.11 asks for non-text UI; that is a deliberate visual decision to
match the reference and the rest of the panel. Valid uses
`--de-emergency-success` (`#4cd03a`, about **2.0:1**) and invalid uses
`--de-emergency-error`, so validation states remain distinguishable. Focus uses
`--de-emergency-blue-dark`. The invalid token contrast is asserted in
`tests/form-field.test.tsx`.

## Placeholders

Placeholders live in the screen copy, not in the primitive:

- Checkout: `src/react/screens/checkout/copy.ts` (`namePlaceholder`,
  `documentNumberPlaceholder`, `emailPlaceholder`, `phonePlaceholder`,
  `billingAddressPlaceholder`, `referencePlaceholder`,
  `payerPhonePlaceholder`).
- Pre-emergency: `src/react/screens/pre-emergency/copy.ts`
  (`phonePlaceholder`).

Every rendered text, tel or number field has a non-empty accessible name and a
non-empty placeholder. That property is checked across the pre-emergency screen
and the billing, destination and confirmation checkout steps in
`tests/form-field.test.tsx`. The destination step has no text field; its bank is a
`select` with a first placeholder `<option>`.
