# Feature — design tokens

Permanent record of the token layer in `@dataemergencia/emergency`. The execution
plans were removed after completion; this page keeps the scale, the mapping
rules and the deprecated aliases an integrator needs.

## Source of truth

All themeable values live in `src/styles/tokens.css` as `--de-emergency-*`
custom properties on `:root`. Hosts theme by overriding them on `:root`, a
wrapper, or through the `theme` mount option; custom properties inherit, so
specificity does not apply and no host rule can shadow them.

Token names never use Tailwind's own namespaces (`--text-*`, `--radius-*`): a
library mounted into a Tailwind v4 host must not collide with the host theme.

## Font-size scale

The type scale is Tailwind's, 1:1. Font-size only — `line-height` stays explicit
at each call site because this library does not couple the two.

| Token                           | rem     | px  |
| :------------------------------ | :------ | :-- |
| `--de-emergency-font-size-xs`   | `0.75`  | 12  |
| `--de-emergency-font-size-sm`   | `0.875` | 14  |
| `--de-emergency-font-size-base` | `1`     | 16  |
| `--de-emergency-font-size-lg`   | `1.125` | 18  |
| `--de-emergency-font-size-xl`   | `1.25`  | 20  |
| `--de-emergency-font-size-2xl`  | `1.5`   | 24  |
| `--de-emergency-font-size-3xl`  | `1.875` | 30  |
| `--de-emergency-font-size-4xl`  | `2.25`  | 36  |
| `--de-emergency-font-size-5xl`  | `3`     | 48  |
| `--de-emergency-font-size-6xl`  | `3.75`  | 60  |
| `--de-emergency-font-size-7xl`  | `4.5`   | 72  |
| `--de-emergency-font-size-8xl`  | `6`     | 96  |
| `--de-emergency-font-size-9xl`  | `8`     | 128 |

### Rules

- **`xs` (0.75rem / 12px) is the floor.** A `font-size` below it is never
  allowed. Values that used to be smaller (`0.6875rem`, and the `0.5rem` floor
  of a status-cell `clamp()`) move up to `xs`.
- **No bare lengths.** Every `font-size` references a scale token or a `clamp()`
  built only from scale tokens. Off-scale values snap to the nearest step
  (`0.8`/`0.8125`/`0.9` → `sm`, `0.9375`/`0.95` → `base`, `2.125`/`2.5` →
  `4xl`, `4` → `6xl`).
- **Responsive sizes stay responsive.** They are written only as
  `clamp(var(--de-emergency-font-size-*), <vw>, var(--de-emergency-font-size-*))`.
  A `clamp()` whose min and max are the same step is collapsed to a single
  token.
- **`line-height`, `font-weight` and `letter-spacing` stay explicit** and are not
  part of the scale.

## Surface tokens

Radii and interactive control heights are tokenized so the panel keeps one shape
language across screens, including the checkout flow.

### Radius policy

| Token                         | Value     | Use                                                            |
| :---------------------------- | :-------- | :------------------------------------------------------------- |
| `--de-emergency-radius-pill`  | `999px`   | badges, chips, status pills                                    |
| `--de-emergency-radius`       | `0.5rem`  | cards, containers, buttons, selects                            |
| `--de-emergency-radius-small` | `0.25rem` | inputs and nested/inline controls (explicit exception from bp) |

- Circles stay `50%`. `0` (and its `0%` equivalent) is only for a deliberately
  square footer variant.
- `0.25rem` resolves to `radius-small`. Every legacy raw value (`0.5`, `0.625`,
  `0.75`, `0.875`, `1` and `1.5rem`) resolves to `radius`; `999px` resolves to
  `radius-pill`.
- The resume-card `::before` uses `inherit`, so its glow always matches the
  card's radius instead of drifting with a separate literal.
- Flattening the `1.5rem` history summary and the `1rem` checkout overlay card
  to `radius` (`0.5rem`) is a deliberate, confirmed shape change.
- Any other radius value needs a comment naming the exception; the contract test
  fails on any value outside `0`, `0%`, `50%`, `inherit` and the radius tokens.

### Control heights

| Token                           | Value    | Use                                                               |
| :------------------------------ | :------- | :---------------------------------------------------------------- |
| `--de-emergency-control-height` | `3.5rem` | interactive buttons and button-like controls in the contract list |
| `--de-emergency-input-height`   | `3.5rem` | text inputs and selects styled as inputs                          |

- Controls use `min-height`, never a fixed `height`, so text zoom and long labels
  can grow them (WCAG 1.4.4).
- `3.5rem` is 56px and also clears the WCAG 2.2 target-size minimum. Controls
  that were below it (pricing retry at `2.5rem`; pricing select, checkout submit
  and the details filters at `2.75rem`) were raised to the token.
- Deliberately larger footer activation buttons keep their `4.875rem` height.
- Icon-only affordances (close, copy) are not text controls and keep their
  square size; they are outside this contract.

## Deprecated legacy aliases

These names are public override points and are kept in 1.x, but they are
deprecated and rebased on the scale:

| Alias                        | Rebased value                              |
| :--------------------------- | :----------------------------------------- |
| `--de-emergency-font-small`  | `clamp(var(--…-sm), 1.5vw, var(--…-base))` |
| `--de-emergency-font-medium` | `clamp(var(--…-base), 2vw, var(--…-xl))`   |
| `--de-emergency-font-title`  | `clamp(var(--…-2xl), 2vw, var(--…-3xl))`   |

Components keep consuming the aliases so a host override still reaches them, and
each alias fallback is itself scale-token based. New code uses the scale tokens
directly.

`font-title`'s previous ceiling was `1.75rem`; it is now `3xl` (`1.875rem`), a
documented +2px change. `font-small` drops its old `0.85rem` floor to `sm`
(0.875rem, +0.025rem) and its `1.125rem` ceiling to `base`.

## Verification

`tests/style-contract.test.ts` enforces the contract:

- every scale token maps to its expected px value, and the floor is `xs`;
- every `font-size` declaration in `src/styles/panel.module.css`, including
  inside `@media`, references only scale tokens or token-built `clamp()`;
- no `font-size` hardcodes a `rem` length or resolves below `xs`;
- the three legacy aliases stay defined and scale-token based;
- every `border-radius` declaration (shorthand and longhand) is a radius token,
  `0`, `0%`, `50%`, or `inherit`, including inside `var()` fallbacks;
- every interactive control selector in the contract list uses
  `var(--de-emergency-control-height)` and declares no fixed `height`, and every
  input uses `var(--de-emergency-input-height)`.

The suite parses both stylesheets with PostCSS, so a value that bypasses the
validator fails the build. Visual spot checks use
`examples/vanilla/lab.html` at 320, 480 and 1280 px.
