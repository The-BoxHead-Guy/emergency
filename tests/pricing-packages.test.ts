import { describe, expect, it } from 'vitest';
import { toCreditPacks } from '@/core/credits';
import { pricingCopy } from '@/react/screens/pricing/copy';
import {
  formatPriceLabel,
  formatQuotedAt,
  formatRateLabel,
  formatVesAmount,
} from '@/react/screens/pricing/format';
import { toPricingPackage } from '@/react/screens/pricing/usePricingPackages';
import { checkoutQuote as quote, creditPack as pack } from '@/test/fixtures';

describe('formatPriceLabel', () => {
  it('formats whole and fractional USD prices', () => {
    expect(formatPriceLabel('7.00')).toBe('$7');
    expect(formatPriceLabel('12.00')).toBe('$12');
    expect(formatPriceLabel('0.07')).toBe('$0.07');
  });

  it('keeps empty and non-numeric values readable', () => {
    expect(formatPriceLabel('')).toBe('');
    expect(formatPriceLabel('  ')).toBe('');
    expect(formatPriceLabel('n/a')).toBe('$n/a');
  });
});

describe('formatVesAmount', () => {
  it('formats the BFF total in Bs. without converting it', () => {
    expect(formatVesAmount('6470.00', 'es')).toBe('Bs. 6.470,00');
    expect(formatVesAmount('')).toBe('');
  });
});

describe('formatRateLabel', () => {
  it('keeps up to four rate decimals', () => {
    expect(formatRateLabel('924.3534', 'es')).toBe('924,3534');
    expect(formatRateLabel('')).toBe('');
  });
});

describe('formatQuotedAt', () => {
  it('formats the quote in Venezuela local time', () => {
    expect(formatQuotedAt('2026-11-26T15:00:00+00:00')).toBe(
      'Noviembre 26, 2026 11:00AM',
    );
    expect(formatQuotedAt(null)).toBe('');
    expect(formatQuotedAt('not-a-date')).toBe('');
  });
});

describe('toPricingPackage', () => {
  it('maps a credit pack and its BFF quote to the pricing view model', () => {
    expect(toPricingPackage(pack, true, 'es')).toEqual({
      id: 'emergency-alerts-100',
      label: 'PAQUETE 1',
      messages: 100,
      priceLabel: '$7',
      priceCaption: pricingCopy.taxIncluded,
      perMessageLabel: '$0.07',
      totalLabel: 'Bs. 6.470,00',
      rateLabel: '924,3534',
      quotedAtLabel: formatQuotedAt('2026-11-26T15:00:00+00:00'),
      quotedAtIso: '2026-11-26T15:00:00+00:00',
      rounds: 33,
      roundsNote: 'Rondas calculadas con 3 contactos de emergencia.',
      highlighted: false,
      badge: undefined,
      checkoutReady: true,
      disabledReason: '',
    });
  });

  it('gives a pack without price_per_alert an empty per-alert label', () => {
    const [normalized] = toCreditPacks({
      packs: [{ alerts: 100, checkout: null }],
    });

    if (!normalized) {
      throw new Error('missing normalized pack');
    }

    const mapped = toPricingPackage(normalized, true, 'es');

    expect(normalized.pricePerAlert).toBe('');
    expect(mapped.perMessageLabel).toBe('');
    expect(mapped.messages).toBe(100);
  });

  it('disables the pack when the BFF quote is not ready', () => {
    const mapped = toPricingPackage(
      {
        ...pack,
        checkout: { ...quote, ready: false, reason: 'checkout_disabled' },
      },
      true,
    );

    expect(mapped.checkoutReady).toBe(false);
    expect(mapped.disabledReason).toBe(pricingCopy.checkoutDisabled);
  });

  it('disables the pack when checkout is disabled by config', () => {
    const mapped = toPricingPackage(pack, false);

    expect(mapped.checkoutReady).toBe(false);
    expect(mapped.disabledReason).toBe(pricingCopy.checkoutDisabled);
  });

  it('disables the pack when a product is not configured', () => {
    const mapped = toPricingPackage({
      ...pack,
      checkout: { ...quote, ready: false, reason: 'product_not_configured' },
    });

    expect(mapped.disabledReason).toBe(pricingCopy.productNotConfigured);
  });

  it('drives the highlight and badge from the BFF flags', () => {
    const mapped = toPricingPackage({
      ...pack,
      isFeatured: true,
      badgeText: 'MEJOR VALOR',
    });

    expect(mapped.highlighted).toBe(true);
    expect(mapped.badge).toBe('MEJOR VALOR');
  });

  it('falls back to the static footnote and hides the tax caption', () => {
    const mapped = toPricingPackage({
      ...pack,
      taxIncluded: false,
      roundsNote: null,
    });

    expect(mapped.priceCaption).toBe('');
    expect(mapped.roundsNote).toBe(pricingCopy.footnote);
  });

  it('treats a blank rounds note as missing', () => {
    expect(toPricingPackage({ ...pack, roundsNote: '   ' }).roundsNote).toBe(
      pricingCopy.footnote,
    );
  });

  it('falls back to the pack id when displayable_id is empty', () => {
    expect(toPricingPackage({ ...pack, displayableId: '' }).id).toBe(pack.id);
  });

  it('marks a pack without a quote as unavailable', () => {
    const mapped = toPricingPackage({ ...pack, checkout: null });

    expect(mapped.checkoutReady).toBe(false);
    expect(mapped.disabledReason).toBe(pricingCopy.quoteUnavailable);
    expect(mapped.totalLabel).toBe('');
  });
});
