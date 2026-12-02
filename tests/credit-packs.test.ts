import { describe, expect, it } from 'vitest';
import {
  isCreditPacksResponse,
  toCheckoutBanks,
  toCreditPacks,
} from '@/core/credits';
import { bffPack, bffQuote, singlePackResponse } from '@/test/fixtures';

describe('credit pack normalizer', () => {
  it('unwraps the BFF envelope into camelCase packs with the quote', () => {
    expect(toCreditPacks(singlePackResponse)).toMatchObject([
      {
        displayableId: 'emergency-alerts-100',
        name: 'PAQUETE 1',
        alerts: 100,
        price: '7.00',
        currency: 'USD',
        taxIncluded: true,
        pricePerAlert: '0.07',
        rounds: 33,
        checkout: {
          ready: true,
          total: '6470.00',
          exchangeRate: '924.3534',
        },
      },
    ]);
  });

  it('maps the BFF price_per_alert verbatim into CreditPack.pricePerAlert', () => {
    const [pack] = toCreditPacks({
      packs: [{ ...bffPack, price_per_alert: '0.0700' }],
    });

    expect(pack?.pricePerAlert).toBe('0.0700');
  });

  it('survives 500 malformed price_per_alert samples with the expected text', () => {
    const malformed: Array<readonly [unknown, string]> = [
      [null, ''],
      [undefined, ''],
      [0, '0'],
      [0.07, '0.07'],
      [-1, '-1'],
      [Number.NaN, ''],
      [Number.POSITIVE_INFINITY, ''],
      [true, ''],
      [false, ''],
      [{}, ''],
      [{ nested: '0.07' }, ''],
      [[], ''],
      [['0.07'], ''],
      ['', ''],
      ['   ', '   '],
      ['abc', 'abc'],
      ['0.07.1', '0.07.1'],
    ];

    for (let index = 0; index < 500; index += 1) {
      const entry = malformed[index % malformed.length];

      if (!entry) {
        throw new Error('empty malformed seeds');
      }

      const [price, expected] = entry;
      const [pack] = toCreditPacks({
        packs: [{ name: 'INCOMPLETE', price_per_alert: price, checkout: null }],
      });

      expect(pack?.pricePerAlert).toBe(expected);
      expect(pack?.name).toBe('INCOMPLETE');
    }
  });

  it('ignores additive fields from a newer BFF', () => {
    const [pack] = toCreditPacks({
      packs: [
        {
          ...bffPack,
          new_pack_field: 'ok',
          checkout: { ...bffQuote, new_quote_field: 'ok' },
        },
      ],
    });

    expect(pack?.displayableId).toBe('emergency-alerts-100');
    expect(pack?.checkout?.total).toBe('6470.00');
  });
  it('accepts the envelope only when packs is an array', () => {
    expect(isCreditPacksResponse(singlePackResponse)).toBe(true);
    expect(isCreditPacksResponse(null)).toBe(false);
    expect(isCreditPacksResponse({})).toBe(false);
    expect(isCreditPacksResponse({ packs: 'nope' })).toBe(false);
  });

  it('returns an empty catalog for a malformed envelope', () => {
    expect(toCreditPacks(null)).toEqual([]);
    expect(toCreditPacks(undefined)).toEqual([]);
    expect(toCreditPacks({ packs: 'nope' })).toEqual([]);
  });

  it('defaults missing fields instead of throwing', () => {
    const [pack] = toCreditPacks({ packs: [{ name: 'INCOMPLETE' }] });

    expect(pack).toEqual({
      id: '',
      displayableId: '',
      name: 'INCOMPLETE',
      alerts: 0,
      price: '',
      currency: '',
      taxIncluded: false,
      pricePerAlert: '',
      rounds: 0,
      contactsPerRound: 0,
      roundsNote: null,
      isFeatured: false,
      badgeText: null,
      domain: '',
      checkout: null,
    });
  });

  it('keeps a null badge and a null rounds note', () => {
    const [pack] = toCreditPacks({
      packs: [
        {
          badge_text: null,
          rounds_note: null,
          is_featured: false,
          checkout: null,
        },
      ],
    });

    expect(pack?.badgeText).toBeNull();
    expect(pack?.roundsNote).toBeNull();
    expect(pack?.taxIncluded).toBe(false);
    expect(pack?.isFeatured).toBe(false);
    expect(pack?.checkout).toBeNull();
  });

  it('normalizes the bank catalog', () => {
    expect(
      toCheckoutBanks({
        banks: [
          { code: '0105', name: 'Banco Mercantil' },
          { code: '0134', name: 'Banesco' },
        ],
      }),
    ).toEqual([
      { code: '0105', name: 'Banco Mercantil' },
      { code: '0134', name: 'Banesco' },
    ]);
    expect(toCheckoutBanks({ banks: 'nope' })).toEqual([]);
  });
});
