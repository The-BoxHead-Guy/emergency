import type { CheckoutRequestPayload } from '@/core/bff-types';
import type { CreditPack, CreditPackQuote } from '@/core/credits';

/** BFF `checkout` block shared by the pack fixtures. */
export const bffQuote = {
  ready: true,
  reason: null,
  product_id: 123,
  currency: 'VES',
  price_usd: '7.00',
  exchange_rate: '924.3534',
  rate_source: 'dataemergencia',
  rate_date: '2026-11-26T00:00:00-04:00',
  tax_type: 'G',
  net: '5577.59',
  tax: '892.41',
  total: '6470.00',
  raw_total: '6470.47',
  adjustment: '0.47',
  catalog_tax_included: true,
  quoted_at: '2026-11-26T15:00:00+00:00',
  expires_at: '2099-11-26T15:05:00+00:00',
} as const;

/** BFF pack payload for the 100-alert pack. */
export const bffPack = {
  id: '01m87mmd85h33c1x9a0b9fbqw3',
  displayable_id: 'emergency-alerts-100',
  name: 'PAQUETE 1',
  alerts: 100,
  rounds: 33,
  contacts_per_round: 3,
  rounds_note: 'Rondas calculadas con 3 contactos de emergencia.',
  is_featured: false,
  badge_text: null,
  domain: 'emergency',
  price_per_alert: '0.07',
  checkout: { ...bffQuote },
} as const;

/** BFF pack payload for the 200-alert pack. */
export const bffPack200 = {
  id: '01m87mmd882v3sfkc1azw13vfp',
  displayable_id: 'emergency-alerts-200',
  name: 'PAQUETE 2',
  alerts: 200,
  rounds: 66,
  contacts_per_round: 3,
  rounds_note: 'Rondas calculadas con 3 contactos de emergencia.',
  is_featured: true,
  badge_text: 'MEJOR VALOR',
  domain: 'emergency',
  price_per_alert: '0.06',
  checkout: {
    ...bffQuote,
    price_usd: '12.00',
    total: '11095.72',
    raw_total: '11095.72',
  },
} as const;

/** BFF `GET /packs` payload with the standard two packs. */
export const packsResponse = { packs: [bffPack, bffPack200] } as const;

/** BFF `GET /packs` payload with one pack. */
export const singlePackResponse = { packs: [bffPack] } as const;

/** Normalized quote used by view-model and controller tests. */
export const checkoutQuote: CreditPackQuote = {
  ready: true,
  reason: null,
  productId: 123,
  currency: 'VES',
  priceUsd: '7.00',
  exchangeRate: '924.3534',
  rateSource: 'dataemergencia',
  rateDate: '2026-11-26T00:00:00-04:00',
  taxType: 'G',
  net: '5577.59',
  tax: '892.41',
  total: '6470.00',
  rawTotal: '6470.47',
  adjustment: '0.47',
  catalogTaxIncluded: true,
  quotedAt: '2026-11-26T15:00:00+00:00',
  expiresAt: '2099-11-26T15:05:00+00:00',
};

/** Normalized pack used by view-model and controller tests. */
export const creditPack: CreditPack = {
  id: '01m87mmd85h33c1x9a0b9fbqw3',
  displayableId: 'emergency-alerts-100',
  name: 'PAQUETE 1',
  alerts: 100,
  price: '7.00',
  currency: 'USD',
  taxIncluded: true,
  pricePerAlert: '0.07',
  rounds: 33,
  contactsPerRound: 3,
  roundsNote: 'Rondas calculadas con 3 contactos de emergencia.',
  isFeatured: false,
  badgeText: null,
  domain: 'emergency',
  checkout: checkoutQuote,
};

/** Valid checkout body sent by the library. */
export const checkoutSubmission: CheckoutRequestPayload = {
  pack: 'emergency-alerts-100',
  quote_total: '6470.00',
  buyer: {
    name: 'Ana Pérez',
    document_type: 'V',
    document_number: '12345678',
    email: 'ana@example.com',
    phone: '584121234567',
    billing_address: 'Av. Principal, Caracas',
  },
  payment: {
    method: 'transferencia',
    bank_code: '0105',
    bank_reference: '123456789012',
    payer_phone: null,
    paid_at: '2026-11-26',
  },
};
