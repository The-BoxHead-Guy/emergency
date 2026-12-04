# Pricing screen

The pricing screen lists the credit packs returned by `GET /packs`, shows one
BCV reference-rate badge, the USD price and the Bs. total, and starts checkout
for a pack.

- Component: `src/react/screens/pricing/index.tsx`
- Cards: `src/react/screens/pricing/PackageCard.tsx`
- Badge: `src/react/components/BcvRateBadge/index.tsx`
- Inline BCV mark: `src/react/components/icons/bcv-official-mark.tsx`
- Loading state: `src/react/screens/pricing/PackageCardSkeleton.tsx`
- Styles: the `BCV reference-rate badge` and `Pricing screen` blocks in
  `src/styles/panel.module.css`
- Tokens: `src/styles/tokens.css`
- Tests: `tests/bcv-rate-badge.test.tsx`, `tests/pricing.test.tsx`,
  `tests/checkout-summary.test.tsx`, `tests/pricing-typography.test.tsx`,
  `tests/style-contract.test.ts`, `tests/pricing-cache-seam.test.ts`,
  `tests/pricing-cache.test.tsx`

## Anatomy

1. **Screen heading** — `__heading` groups `__titles`, which holds the
   `__title` (`Elige tu paquete`) and the `__subtitle`.
2. **Reference-rate badge** — one `BcvRateBadge` after the last package. While
   packs load, an `__skeleton` row with the same height stands at the end of the
   list so the layout does not jump when the quote arrives.
3. **Package list** — one `__package` section per pack. The featured pack adds
   `__package--highlighted`; the selected pack adds `data-selected="true"`.
4. **Package header** — `__package-header` holds `__package-label` (the pack
   name, also the section's accessible name) and an optional `__badge`.
5. **Price row** — `__package-name` and `__package-caption` on the left;
   `__price-meta` on the right with `__price` and an optional `__price-note`.
6. **Total** — `__total` with `__total-label` and `__total-value`. The rate and
   its time live only in the badge, never in a package card.
7. **Stats** — `__stats` with `__stat` rows (rounds, price per alert), divided by
   `__stat-divider`.
8. **Footnote, action and reason** — `__package-footnote`, the
   `__select` button, and an optional `__reason` status message.
9. **States** — skeletons while loading, `__error` with `__error-message` and
   `__retry` on failure or empty catalog.

## Reference-rate badge

`BcvRateBadge` renders the official black BCV mark on the left and three rows on
the right: the mandatory `Tipo de Cambio de Referencia` title, the rate
(`Bs. 924,3534`) and the quote time (`Diciembre 03, 2026 10:51AM`). It is the
single owner of the reference-rate text on both screens. The card uses the soft
beige `--de-emergency-beige-soft` surface.

| Prop            | Type                     | Notes                                                                   |
| :-------------- | :----------------------- | :---------------------------------------------------------------------- |
| `rateLabel`     | `string`                 | Required. Formatted rate without the `Bs.` prefix.                      |
| `quotedAtLabel` | `string`                 | Required. Human-readable quote time.                                    |
| `quotedAtIso`   | `string \| undefined`    | Feeds `<time dateTime>`; omitted when unknown.                          |
| `label`         | `string \| undefined`    | Title above the rate; both screens pass `Tipo de Cambio de Referencia`. |
| `variant`       | `'default' \| 'compact'` | `compact` inside the checkout summary; `default` on pricing.            |

Behavior:

- Renders `null` when `rateLabel` is blank, so callers mount it unconditionally.
- The two consumers are the pricing screen and
  `src/react/screens/checkout/CheckoutSummary.tsx`.
- The mark is decorative (`aria-hidden`) only when `label` names BCV; otherwise
  it carries `role="img"` and the accessible name `Banco Central de Venezuela`.
- `useId` supplies the `<title>` id, so rendering two badges never duplicates an
  id.

### Single-quote assumption

Every pack in one catalog response shares the same BCV quote. The hook takes the
first package with a rate and exposes it as `reference` (`rateLabel`,
`quotedAtLabel`, `quotedAtIso`, `present`). If packs ever carry different rates,
the badge must move back into each card instead of collapsing to one value.

### Inline-logo decision and license

`package.json` publishes only `dist`, so `assets/` never reaches consumers. The
mark is converted once into `src/react/components/icons/bcv-official-mark.tsx`;
there is no runtime fetch, CDN dependency or CSP allowance, and the badge renders
offline in the ESM and IIFE builds.

The source is Wikimedia Commons, [File:Banco Central de Venezuela
logo.svg](https://commons.wikimedia.org/wiki/File:Banco_Central_de_Venezuela_logo.svg),
author Central Bank of Venezuela. The file page marks it public domain as a work
of the Venezuelan government (`PD-VenezuelaGov`) and adds the Commons
"insignia" notice: use of official symbols may be restricted in some countries,
independently of copyright. The inline copy strips `<metadata>`, every `id`, the
fixed `width`/`height` and the malformed attribute, keeps `viewBox` and
`preserveAspectRatio`, maps the fill to `currentColor`, and is SVGO-optimized at
precision 1. Raw size is ~15.5 KB, under the 20 KB budget. The badge resolves
`currentColor` to `--de-emergency-black-absolute`, so the official mark stays
black instead of taking a brand color.

The screen renders no shared footer: the back button lives in the header and the
only action is per package.

## Catalog cache and prefetch

`GET /packs` is cached once, by TanStack Query, and shared by the imperative
client and the React screen. `src/core` stays framework-agnostic: it defines a
`PricingCache` seam (`fetchQuery`, `clear(queryKey)`) plus a
`PricingQueryDescriptor`, and `mount.tsx` injects the TanStack adapter over the
single `QueryClient`.

- **Query key:** `['emergency', 'pricing', bffBaseUrl, code]`. Two mounts with
  different BFF URLs or codes never share an entry.
- **Windows:** `staleTime` is 10 minutes and `gcTime` is 15 minutes. Opening
  pricing again inside the window reads the cached catalog without a request.
- **Prefetch trigger:** `EmergencyRoot` calls
  `usePricingQuery({ enabled: panelOpen && phase.kind === 'ready' })`, so the
  catalog is fetched as soon as the ready panel opens, before the pricing screen
  is visited.
- **Single cache:** when a `PricingCache` is injected, the default packs client
  is created with `cacheTtlMs: 0`. The module cache is no longer a second cache
  and cannot short-circuit a retry.
- **Store patch:** the descriptor's `queryFn` fetches and normalizes the catalog,
  then writes `{status: 'ready', packs, error: null}` to the `pricing` slice.
  `onSuccess` is not used because TanStack Query v5 removed query-level
  `onSuccess`/`onError`/`onSettled`. On a warm cache the query function does not
  run, so `fetchPacks()` reconciles the store with the resolved value itself.
- **Force:** `fetchPacks({ force: true })` (used to revalidate an expired
  checkout quote) runs with `staleTime: 0` instead of clearing a cache.
- **Retry:** `usePricingQuery` retries only `network`, `upstream_error`,
  `internal_error` and `rate_limited` errors, with one retry (two total
  attempts); validation and auth failures surface immediately. The retry button
  calls `invalidateQueries({ queryKey })` once.
- **Destroy:** the controller clears only its own query via
  `removeQueries({ queryKey })`, so a shared host `QueryClient` keeps unrelated
  entries.

`usePricingPackages` reads the same query (`data`/`isError`) and maps it to the
existing `idle | loading | ready | error` view model; it no longer mounts a
fetching `useEffect`.

## Type table

Every size comes from the scale tokens in `src/styles/tokens.css`; there are no
literal font sizes in the pricing rules.

| Rule              | Size token                      | Rendered | Weight | Notes                                        |
| :---------------- | :------------------------------ | :------- | :----- | :------------------------------------------- |
| `__title`         | `--de-emergency-font-size-xl`   | 1.25rem  | 700    | Screen heading, `h3`.                        |
| `__subtitle`      | `--de-emergency-font-size-xs`   | 0.75rem  | —      | Secondary text.                              |
| `__heading`       | —                               | —        | —      | `margin-block: var(--de-emergency-space-1)`. |
| `__package-label` | `--de-emergency-font-size-base` | 1rem     | 700    | No `letter-spacing`.                         |
| `__price`         | `--de-emergency-font-size-4xl`  | 2.25rem  | 800    | Same size in the highlighted pack.           |
| `__total-value`   | `--de-emergency-font-size-3xl`  | 1.875rem | 700    | See the off-scale decision below.            |

Supporting rules keep the scale too: `__package-name` is `base`/600,
`__package-caption`, `__price-note`, `__total-label`, `__stat-label`,
`__package-footnote` and `__reason` are `xs`, `__stat-value` is `xl`/700,
`__badge` is `xs`/700 with `0.04em` tracking, and `__error-message` and `__retry`
are `sm`. The badge uses `sm`/700 for the rate and `xs` for the label and time.

The highlighted pack changes only the price **color** (`blue-dark`); it does not
change the price size. Every price is `4xl`.

## Off-scale decision

The brief asked for the total value at `1.75rem`, which is not a Tailwind scale
step. The closest step is `3xl` (1.875rem), so the screen uses
`--de-emergency-font-size-3xl` rather than adding an off-scale token. This keeps
the "one font-size scale" rule intact at the cost of +2px over the request.

## Testing

- `tests/bcv-rate-badge.test.tsx` covers the badge contract: label/rate/date,
  `<time dateTime>`, the empty-rate guard, `compact`, decorative vs named mark,
  and no duplicate ids when two badges render.
- `tests/pricing.test.tsx` asserts the reference-rate text appears exactly once
  on the loaded screen, never inside a package card, and is absent while loading,
  empty, errored or when no pack carries a quote.
- `tests/checkout-summary.test.tsx` asserts the compact badge is the only
  reference-rate text and disappears without a quote.
- `tests/pricing-typography.test.tsx` renders the real screen and asserts the
  computed `font-size`/`font-weight` of the heading, both prices (standard and
  highlighted) and the total value. jsdom cannot resolve `var()` or CSS-module
  class names, so the test injects the stylesheet through the module mapping with
  tokens resolved.
- `tests/style-contract.test.ts` holds the static contract: the six target rules
  have the exact requested values, every pricing `font-size` resolves to a scale
  token, the package label has no `letter-spacing`, and the highlighted price
  override sets only `color`.
- `tests/pricing-cache-seam.test.ts` covers the core seam: cache hits refresh the
  store status, `force` passes `staleTime: 0`, the no-cache fallback, the
  key-scoped destroy, and a 20-sequence property over the cache window.
- `tests/pricing-cache.test.tsx` covers the React path with a counted axios
  mock and `vi.setSystemTime`: prefetch on ready, one call across two opens
  inside 10 minutes, one more after the window, retry invalidation, in-flight
  dedupe, the retry predicate, and 20 generated open/close timelines.
