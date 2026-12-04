# Feature — panel CSS specificity hardening

Permanent record of the specificity work shipped on 2026-12-03. The execution
plan was removed after completion; this page keeps the rules, the explicit
guarantee and the decisions an integrator needs when the panel is mounted inside
a foreign host page.

## Problem

The panel is injected into pages it does not own. Host element rules
(`button { … }`, `h2 { … }`) and class-level rules (`.theme button`) could beat
the library's own single-class rules, so the same build rendered differently
depending on the host stylesheet.

## Shipped shape

Every rule in `src/styles/panel.module.css` is authored under a doubled root
selector:

- Panel: `.emergency-panel.emergency-panel` (`0,2,0`); descendant rules add the
  component class, e.g. `.emergency-panel.emergency-panel .emergency-panel__body`
  (`0,3,0`).
- Resume notification: the overlay is its own root surface,
  `.emergency-resume-notification-overlay.emergency-resume-notification-overlay`,
  and its descendants use the same doubled-root prefix.

The two root surfaces expose a stable, non-hashed attribute:

- `data-de-emergency-surface="panel"` on the panel root in
  `src/react/components/EmergencyPanel/index.tsx`.
- `data-de-emergency-surface="resume"` on the resume overlay in
  `src/react/components/EmergencyResumeNotification/index.tsx`.

Use these attributes for host overrides and browser automation; class names are
hashed at build time.

## Defensive reset

Two reset blocks in `src/styles/panel.module.css` restore only the values a host
can break:

- Text/flow elements (`h1`–`h6`, `p`, `figure`, `blockquote`, lists, `dl`,
  `dd`, `dt`, `li`, `label`): `margin`, `padding`, `font: inherit`,
  `line-height: inherit`, `color: inherit`, `letter-spacing: inherit`,
  `box-sizing`, `float: none`, `position: static`, `width: auto`,
  `height: auto`. The `font` shorthand also restores `font-size`,
  `font-weight` and `font-family`, so host typography rules lose.
- Form controls (`button`, `input`, `select`, `textarea`, `option`): the same
  set.
- List items: `li { list-style: inherit }`, so host rules such as
  `li { list-style: disc }` do not turn the decimal next-steps list into discs
  or add markers to marker-free lists.

Both reset blocks are scoped with `.emergency-panel.emergency-panel :is(…)`, so
the reset computes `0,2,1`. `appearance`, `display` and native selection
behaviour are never reset.

`src/styles/tokens.css` holds the themeable `--de-emergency-*` custom
properties. Hosts theme by setting those properties on `:root`, a wrapper or the
`theme` mount option; custom properties inherit and are not affected by
specificity. `themeToCssVariables` in `src/core/mappers.ts` maps the public theme
object onto them.

## Guarantee and its limits

Component rules (`0,3,0`) beat host element and class rules up to `(0,2,x)`.
The reset (`0,2,1`) beats host rules below `(0,2,1)`, including `.theme button`.
This is an explicit guarantee, not absolute isolation:

- Equal specificity is decided by source order, so a host rule at `(0,2,1)` or
  higher loaded after the library can win.
- `#id`-based host rules outrank every class-based panel rule.
- The library never uses `!important`, so a host `!important` wins.
- Hosts must not mount their own elements inside the panel subtree; the
  doubled-root prefixes assume panel-owned markup.

## Rejected alternatives

- `:where()` — contributes zero specificity, so the reset would lose to host
  element selectors. `:is()` keeps the reset's argument specificity.
- `@layer` — unlayered host CSS outranks layered CSS, which would make the panel
  lose more often, not less.
- `!important` — brittle, hard for hosts to override, and unnecessary for the
  documented guarantee.

## Verification

- `tests/style-contract.test.ts` audits the complete selector list against the
  specificity floor, the doubled-root shape, the absence of `!important`, the
  reset corpus, inherited custom properties, the built `dist/styles.css` when it
  exists, and a 50-stylesheet hostile-host fuzz corpus.
- `tests/support/css-audit.ts` parses stylesheets with PostCSS and computes real
  specificity with `@csstools/selector-specificity`, including `:is()`,
  `:not()` and `:where()`.
- jsdom cannot validate cascade precedence (it returns the source-order winner),
  so cascade claims are checked statically and spot-checked in a real browser
  through `examples/vanilla/lab.html`. Lightning CSS preserves the doubled
  selector through minification.
- Ancestor-dependent selectors make jsdom's style matching slower than plain
  single-class rules. The 150-render stress case in
  `tests/checkout-destinations.test.tsx` gets a 15 s timeout for that reason;
  browsers do not share this cost.

## Shadow DOM trigger

Use Shadow DOM when a real host needs total isolation: `#id` rules,
`!important` or later equal-specificity rules that the library cannot outrank.
The current scoped-specificity approach is the default because it keeps
inherited theming and avoids the accessibility and focus plumbing a shadow root
requires.
