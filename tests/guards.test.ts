import { describe, expect, it } from 'vitest';
import {
  isAbortResponse,
  isBanksResponse,
  isCheckoutConfigResponse,
  isCheckoutResultPayload,
  isCheckoutStatusResponse,
  isConfigResponse,
  isCreditHistoryResponse,
  isCreditSummaryResponse,
  isCurrentResponse,
  isEmergencyResultPayload,
  isErrorEnvelope,
  isPacksResponse,
  isPaymentDestinationsResponse,
  isRefreshResponse,
  isSessionResponse,
} from '@/core/guards';
import { bffPack as pack } from '@/test/fixtures';

// An older BFF still ships this key; the guard must ignore it.
const legacyRealtime = {
  mode: 'public',
  pusher: { key: 'k', cluster: 'us2', channel_pattern: 'whatsapp.{phone}' },
};

const responders = [
  {
    phone: '573001234567',
    name: 'Ana',
    sent: true,
    delivered: true,
    read: false,
    failed: false,
    message_id: 'm1',
  },
];

describe('BFF response guards', () => {
  it('accepts a config response without realtime', () => {
    expect(
      isConfigResponse({
        route_prefix: '/de-bff/emergency',
        csrf_token: 'token',
      }),
    ).toBe(true);
  });

  it('ignores an extra realtime key from an older BFF', () => {
    expect(
      isConfigResponse({
        route_prefix: '/de-bff/emergency',
        realtime: legacyRealtime,
        csrf_token: 'token',
      }),
    ).toBe(true);
  });

  it('rejects a config response without a CSRF token', () => {
    expect(isConfigResponse({ route_prefix: '/de-bff/emergency' })).toBe(false);
  });

  it('validates session responses', () => {
    expect(
      isSessionResponse({ code: 'DABC12', csrf_token: 't', expires_in: 3600 }),
    ).toBe(true);
    expect(isSessionResponse({ code: 'DABC12', csrf_token: 't' })).toBe(false);
  });

  it('validates current responses for idle and active sessions', () => {
    expect(isCurrentResponse({ active: false, emergency: null })).toBe(true);
    expect(
      isCurrentResponse({
        active: true,
        emergency: { emergency_id: 'emg-1', is_active: true },
      }),
    ).toBe(true);
    expect(
      isCurrentResponse({
        active: true,
        emergency: { emergency_id: 'emg-1', is_active: true },
        realtime: legacyRealtime,
      }),
    ).toBe(true);
    expect(isCurrentResponse({ active: true, emergency: 'emg-1' })).toBe(false);
  });

  it('validates activation results and failures', () => {
    const result = {
      emergency_id: 'emg-1',
      simulated: false,
      responders,
      failures: [{ phone: '573001234567', message: 'Failed' }],
    };

    expect(isEmergencyResultPayload(result)).toBe(true);
    expect(isEmergencyResultPayload({ ...result, responders: [{}] })).toBe(
      false,
    );
  });

  it('validates refresh and abort responses', () => {
    expect(
      isRefreshResponse({ emergency: { emergency_id: 'emg-1', responders } }),
    ).toBe(true);
    expect(
      isAbortResponse({
        emergency_id: 'emg-1',
        deleted: true,
        simulated: false,
        responders,
        failures: [],
      }),
    ).toBe(true);
    expect(
      isAbortResponse({
        emergency_id: 'emg-1',
        simulated: false,
        responders,
        failures: [],
      }),
    ).toBe(false);
  });

  it('accepts extra abort fields and both deleted values', () => {
    const base = {
      emergency_id: 'emg-1',
      simulated: false,
      responders,
      failures: [],
      user_name: 'Ana',
      future_field: true,
    };

    expect(isAbortResponse({ ...base, deleted: true })).toBe(true);
    expect(isAbortResponse({ ...base, deleted: false })).toBe(true);
    expect(isAbortResponse({ ...base, deleted: 'true' })).toBe(false);

    expect(
      isAbortResponse({
        ...base,
        deleted: true,
        failures: [{ phone: '573001234567', message: 'Failed', status: 402 }],
      }),
    ).toBe(true);
  });

  it('validates the BFF error envelope', () => {
    expect(
      isErrorEnvelope({
        error: {
          code: 'inactive_code',
          message: 'The code is inactive.',
          details: [],
          request_id: 'req-1',
        },
      }),
    ).toBe(true);
    expect(isErrorEnvelope({ error: { code: 'inactive_code' } })).toBe(false);
  });

  it('accepts the credit summary envelope without enforcing its fields', () => {
    expect(
      isCreditSummaryResponse({
        credit: {
          code: 'DABC12',
          domain: 'emergency',
          balance: 173,
          contacts_count: 3,
          rounds: 57,
          extra_alerts: 2,
          rounds_label: '57 rounds',
        },
      }),
    ).toBe(true);
    expect(
      isCreditSummaryResponse({
        credit: { balance: -1, rounds: -1 },
      }),
    ).toBe(true);
    expect(isCreditSummaryResponse({ credit: { future_field: true } })).toBe(
      true,
    );
    expect(isCreditSummaryResponse({ credit: null })).toBe(false);
    expect(isCreditSummaryResponse({})).toBe(false);
  });

  it('accepts the credit history envelope without enforcing entries or pagination', () => {
    expect(
      isCreditHistoryResponse({
        items: [
          {
            id: 3,
            type: 'refund',
            amount: 1,
            balance_after: 10,
            contacts_count: 1,
            rounds: 10,
            extra_alerts: 0,
            emergency_id: null,
            reference: null,
            created_at: null,
          },
        ],
        pagination: {
          total: 1,
          per_page: 15,
          current_page: 1,
          last_page: 1,
        },
      }),
    ).toBe(true);
    expect(
      isCreditHistoryResponse({
        items: [{ balance_after: '10', future_field: true }],
      }),
    ).toBe(true);
    expect(isCreditHistoryResponse({ items: [] })).toBe(true);
    expect(isCreditHistoryResponse({ items: 'not-an-array' })).toBe(false);
    expect(isCreditHistoryResponse({})).toBe(false);
  });

  it('validates the BFF pack catalog and the checkout quote', () => {
    expect(isPacksResponse({ packs: [pack] })).toBe(true);
    expect(isPacksResponse({ packs: [{ ...pack, checkout: null }] })).toBe(
      true,
    );
    expect(isPacksResponse({ packs: [{ ...pack, alerts: '100' }] })).toBe(
      false,
    );
    expect(
      isPacksResponse({ packs: [{ ...pack, checkout: { ready: 'yes' } }] }),
    ).toBe(false);
    expect(
      isPacksResponse({
        packs: [
          {
            ...pack,
            checkout: {
              ready: false,
              reason: 'checkout_disabled',
              product_id: null,
              currency: 'VES',
              price_usd: '7.00',
            },
          },
        ],
      }),
    ).toBe(true);
  });

  it('validates the banks and checkout config envelopes', () => {
    expect(
      isBanksResponse({ banks: [{ code: '0105', name: 'Mercantil' }] }),
    ).toBe(true);
    expect(isBanksResponse({ banks: [{ code: '0105' }] })).toBe(false);
    expect(
      isCheckoutConfigResponse({
        enabled: true,
        currency: 'VES',
        quote_ttl: 300,
        tax: { type: 'G', rate: '0.16' },
      }),
    ).toBe(true);
    expect(
      isCheckoutConfigResponse({
        enabled: 'true',
        currency: 'VES',
        quote_ttl: 300,
        tax: { type: 'G', rate: '0.16' },
      }),
    ).toBe(false);
  });

  it('validates the payment destinations envelope', () => {
    const destination = {
      id: 1,
      rail: 'mobile_payment',
      label: 'Pago móvil',
      bank_code: '0105',
      bank_name: 'Mercantil',
      beneficiary: 'DataEmergencia C.A.',
      rif: 'J-12345678-9',
      details: { phone: '04141234567' },
      qr_url: null,
      is_active: true,
      updated_at: null,
    };

    expect(isPaymentDestinationsResponse({ destinations: [destination] })).toBe(
      true,
    );
    expect(isPaymentDestinationsResponse({ destinations: [] })).toBe(true);
    expect(
      isPaymentDestinationsResponse({
        destinations: [{ ...destination, details: null }],
      }),
    ).toBe(false);
    expect(
      isPaymentDestinationsResponse({
        destinations: [{ ...destination, rail: 'pago_movil' }],
      }),
    ).toBe(false);
    expect(
      isPaymentDestinationsResponse({
        destinations: [{ ...destination, details: {} }],
      }),
    ).toBe(false);
    expect(
      isPaymentDestinationsResponse({
        destinations: [
          {
            ...destination,
            rail: 'bank_transfer',
            details: { account_type: 'corriente' },
          },
        ],
      }),
    ).toBe(false);
    expect(
      isPaymentDestinationsResponse({
        destinations: [{ ...destination, is_active: 'yes' }],
      }),
    ).toBe(false);
    expect(isPaymentDestinationsResponse({ destinations: {} })).toBe(false);
  });

  it('validates checkout result and status envelopes', () => {
    expect(
      isCheckoutResultPayload({
        purchase_id: 'purchase-1',
        status: 'verified',
        reason: null,
        retryable: false,
        expected_amount: null,
        credits: null,
      }),
    ).toBe(true);
    expect(
      isCheckoutResultPayload({
        purchase_id: 'purchase-1',
        status: 'verified',
      }),
    ).toBe(false);
    expect(
      isCheckoutStatusResponse({
        purchase_id: 'purchase-1',
        status: 'verified',
        billing: null,
        stages: {},
        credits: null,
      }),
    ).toBe(true);
    expect(
      isCheckoutStatusResponse({
        purchase_id: 'purchase-1',
        status: 'verified',
        billing: null,
        stages: {},
        credits: { confirmed: 'yes' },
      }),
    ).toBe(false);
  });
});
