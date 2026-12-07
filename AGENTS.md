# AGENTS.md — @dataemergencia/emergency

Project-level rules for agents working in this library. They override the
monorepo defaults where they conflict.

## Commands

- **Never use `nx` here.** Run commands directly with `pnpm {command}` from this
  directory, but only if the command exists in `package.json` `scripts`.
- If a command is missing from `package.json`, do not invent one — add the script
  or use the closest existing one.

Examples:

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm check
```

## Feature docs

- Checkout wizard (steps, rails, phone normalization, destinations contract,
  purchase/credits split, background credit resolution, slow-path copy,
  accessibility contract, lab fixtures):
  [`docs/features/checkout-wizard.md`](docs/features/checkout-wizard.md).
- Form fields (render-prop contract, bp styling, contrast deviation, hideLabel,
  placeholders): [`docs/features/form-fields.md`](docs/features/form-fields.md).
- Panel CSS specificity (doubled root, surface attributes, defensive reset,
  guarantee and limits, Shadow DOM trigger):
  [`docs/features/styling/panel-specificity.md`](docs/features/styling/panel-specificity.md).

## Design tokens

- **A CSS value repeated in two or more places, or one that already has a scale
  step, must be a `--de-emergency-*` token.** Add it to `src/styles/tokens.css`;
  never hardcode the same color, spacing, radius, control height or font size in
  `panel.module.css`.
- **The font-size scale is the only source of font sizes.** Use
  `--de-emergency-font-size-*` (Tailwind 1:1, `xs` = 0.75rem floor) or a
  `clamp()` built only from them. Never write a bare `rem` `font-size`, and
  never go below `xs`. The deprecated `--de-emergency-font-small`,
  `--de-emergency-font-medium` and `--de-emergency-font-title` aliases are
  override points only.
- **Radius uses only three tokens.** `--de-emergency-radius-pill` (`999px`) for
  badges, chips and status pills; `--de-emergency-radius` (`0.5rem`) for cards,
  containers, buttons and selects; `--de-emergency-radius-small` (`0.25rem`) for
  inputs and nested/inline controls. Circles stay `50%`; `0` is only for a
  deliberately square footer variant; `inherit` only matches a parent. Any other
  value needs a comment naming the exception.
- **Controls use the height tokens.** Buttons declare
  `min-height: var(--de-emergency-control-height)` (`3rem` / 48px, also the
  WCAG 2.2 target-size minimum) and inputs declare
  `min-height: var(--de-emergency-input-height)` (`3rem`, matching the control
  height). Never declare a
  fixed `height` on a control, so text zoom and long labels can still grow it
  (WCAG 1.4.4). Deliberately larger footer activation buttons stay.
- **Colors and spacing are documentation-enforced for now.** The audit rejects
  literal `border-radius` and `font-size` values, but a repeated literal color
  or spacing value is caught by review, not by a test.
- Details: [`docs/features/styling/design-tokens.md`](docs/features/styling/design-tokens.md).

## Changelog

- **Every change that gets committed must also add an entry to `CHANGELOG.md`.**
  The changelog is part of the shipped library and is required for release.
- Put the entry under `## [Unreleased]` in the matching section: `Added`,
  `Changed`, `Fixed`, `Removed`, `Deprecated` or `Security`.
- Create the section if it does not exist. Keep the existing style: one short
  bullet, wrapped, English.
- Commit the `CHANGELOG.md` edit together with the change it documents.
