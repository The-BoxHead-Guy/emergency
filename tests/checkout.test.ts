import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  CheckoutRequestPayload,
  CheckoutResultPayload,
  CheckoutStatusResponse,
  PaymentDestinationsResponse,
} from '@/core/bff-types';
import { createEmergencyError } from '@/core/errors';
import type {
  CheckoutFailureKind,
  CheckoutSubmission,
  EmergencyErrorCode,
} from '@/core/types';
import {
  checkoutQuote,
  createFakeBff,
  createFakePacks,
  createTestController,
  creditPack,
} from '@/test/fakes';

const submission: CheckoutSubmission = {
  pack: 'emergency-alerts-100',
  buyer: {
    name: 'Ana Pérez',
    documentType: 'V',
    documentNumber: '12345678',
    email: 'ana@example.com',
    phone: '584121234567',
    billingAddress: 'Av. Principal, Caracas',
  },
  payment: {
    method: 'transferencia',
    bankCode: '0105',
    bankReference: '123456789012',
    payerPhone: null,
    paidAt: '2026-11-26',
  },
};

const verifiedResult: CheckoutResultPayload = {
  purchase_id: 'purchase-1',
  status: 'verified',
  reason: null,
  retryable: false,
  expected_amount: null,
  credits: { alerts: 100, target_code: 'DABC12' },
};

const pendingResult: CheckoutResultPayload = {
  ...verifiedResult,
  status: 'pending',
  credits: null,
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });

  return { promise, resolve };
}

function statusResponse(
  overrides: Partial<CheckoutStatusResponse> = {},
): CheckoutStatusResponse {
  return {
    purchase_id: 'purchase-1',
    status: 'verified',
    billing: { status: 'succeeded', attempts: 1, finished_at: null },
    stages: {
      recharge: { status: 'succeeded', attempts: 1, finished_at: null },
    },
    credits: {
      alerts: 100,
      target_code: 'DABC12',
      confirmed: true,
      balance: 100,
      rounds: 33,
    },
    ...overrides,
  };
}

const controllers: Array<ReturnType<typeof createTestController>> = [];

afterEach(() => {
  for (const controller of controllers.splice(0)) {
    controller.client.destroy();
  }
});

async function ready(
  overrides: Parameters<typeof createTestController>[0] = {},
) {
  const controller = createTestController(overrides);

  controllers.push(controller);
  await controller.client.fetchPacks();

  return controller;
}

describe('checkout controller', () => {
  it('loads the pack quote and banks for the selected pack', async () => {
    const { client, bff } = await ready();

    await expect(client.beginCheckout('emergency-alerts-100')).resolves.toBe(
      true,
    );

    const state = client.getState();

    expect(state.checkout.quote?.total).toBe('6470.00');
    expect(state.checkout.packId).toBe('emergency-alerts-100');
    expect(state.checkout.config?.enabled).toBe(true);
    expect(bff.banks).toHaveBeenCalled();
  });

  it('refuses to start when checkout is disabled by config', async () => {
    const bff = createFakeBff({
      checkoutConfig: vi.fn(async () => ({
        enabled: false,
        currency: 'VES',
        quote_ttl: 300,
        tax: { type: 'G', rate: '0.16' },
      })),
    });
    const { client } = await ready({ bff });

    await expect(client.beginCheckout('emergency-alerts-100')).resolves.toBe(
      false,
    );
    expect(client.getState().checkout.failureKind).toBe('unavailable');
    expect(client.getState().checkout.status).toBe('error');
  });

  it('submits only browser fields with the fresh quote total', async () => {
    const submit = vi.fn(async (_body: CheckoutRequestPayload) =>
      Promise.resolve(verifiedResult),
    );
    const bff = createFakeBff({
      submitCheckout: submit,
      fetchCheckoutStatus: vi.fn(async () => statusResponse()),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    const body = submit.mock.calls[0]?.[0];

    expect(body).toMatchObject({
      pack: 'emergency-alerts-100',
      quote_total: '6470.00',
      buyer: { name: 'Ana Pérez', phone: '584121234567' },
      payment: { method: 'transferencia', bank_code: '0105' },
    });
    expect(body).not.toHaveProperty('target_code');
    expect(body).not.toHaveProperty('product_id');
    expect(body).not.toHaveProperty('exchange_rate');

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('success'),
    );
    await waitFor(() =>
      expect(client.getState().credits.summaryStatus).toBe('ready'),
    );
  });

  it('polls a pending purchase until the grant is confirmed', async () => {
    const statuses = [
      statusResponse({
        status: 'verified',
        stages: {
          recharge: { status: 'pending', attempts: 1, finished_at: null },
        },
        credits: null,
      }),
      statusResponse(),
    ];
    const fetchCheckoutStatus = vi.fn(async () => {
      const next = statuses.shift();

      return next ?? statusResponse();
    });
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(pendingResult)),
      fetchCheckoutStatus,
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('success'),
    );
    expect(fetchCheckoutStatus).toHaveBeenCalledTimes(2);
    expect(client.getState().checkout.statusDetail?.credits?.confirmed).toBe(
      true,
    );
  });

  it('stops polling and shows pending after the budget', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(pendingResult)),
      fetchCheckoutStatus: vi.fn(async () =>
        statusResponse({
          status: 'verified',
          stages: {
            recharge: { status: 'pending', attempts: 1, finished_at: null },
          },
          credits: null,
        }),
      ),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('pending'),
    );
  });

  const failureCases: ReadonlyArray<{
    readonly code: EmergencyErrorCode;
    readonly status: number;
    readonly kind: CheckoutFailureKind;
  }> = [
    { code: 'payment_mismatch', status: 422, kind: 'refused' },
    { code: 'payment_already_claimed', status: 409, kind: 'conflict' },
    {
      code: 'checkout_validation_failed',
      status: 422,
      kind: 'validation',
    },
    { code: 'checkout_not_available', status: 503, kind: 'unavailable' },
    {
      code: 'payment_provider_unavailable',
      status: 503,
      kind: 'retryable',
    },
    { code: 'upstream_error', status: 502, kind: 'retryable' },
  ];

  for (const failure of failureCases) {
    it(`maps ${failure.code} to the ${failure.kind} checkout failure kind`, async () => {
      const bff = createFakeBff({
        submitCheckout: vi.fn(async () => {
          throw createEmergencyError(failure.code, 'failed', {
            status: failure.status,
          });
        }),
      });
      const { client } = await ready({ bff });

      await client.beginCheckout('emergency-alerts-100');
      await client.submitCheckout(submission);

      expect(client.getState().checkout.status).toBe('error');
      expect(client.getState().checkout.failureKind).toBe(failure.kind);
    });
  }

  it('refreshes the quote and refuses an expired comparison', async () => {
    const packs = createFakePacks([
      {
        ...creditPack,
        checkout: { ...checkoutQuote, expiresAt: '2000-01-01T00:00:00Z' },
      },
    ]);
    const { client } = await ready({ packs });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    expect(client.getState().checkout.failureKind).toBe('expired');
    expect(packs.fetchCreditPacks).toHaveBeenCalledTimes(2);
  });

  it('treats an already-verified conflict as success', async () => {
    const alreadyVerified: CheckoutResultPayload = {
      ...verifiedResult,
      status: 'verified',
    };
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(alreadyVerified)),
      fetchCheckoutStatus: vi.fn(async () => statusResponse()),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('success'),
    );
  });

  it('resets the checkout slice', async () => {
    const { client } = await ready();

    await client.beginCheckout('emergency-alerts-100');
    client.resetCheckout();

    expect(client.getState().checkout).toMatchObject({
      status: 'idle',
      packId: null,
      quote: null,
      result: null,
      error: null,
    });
  });

  it('refreshes an expired quote before submitting', async () => {
    const packs = createFakePacks();
    const stale = { ...checkoutQuote, expiresAt: '2000-01-01T00:00:00Z' };

    packs.fetchCreditPacks.mockResolvedValueOnce([
      { ...creditPack, checkout: stale },
    ]);
    packs.fetchCreditPacks.mockResolvedValue([creditPack]);

    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () => statusResponse()),
    });
    const { client } = await ready({ bff, packs });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('success'),
    );
    expect(packs.fetchCreditPacks).toHaveBeenCalledTimes(2);
  });

  it('confirms the purchase immediately and keeps credits pending in the background', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () =>
        statusResponse({
          status: 'verified',
          stages: {
            recharge: { status: 'pending', attempts: 1, finished_at: null },
          },
          credits: null,
        }),
      ),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    expect(client.getState().checkout.status).toBe('success');
    expect(client.getState().checkout.creditsStatus).toBe('pending');

    await waitFor(() =>
      expect(client.getState().checkout.creditsStatus).toBe('retrying'),
    );
    expect(client.getState().checkout.status).toBe('success');
    expect(client.getState().checkout.status).not.toBe('pending');
  });

  it('refreshes a pending purchase manually', async () => {
    const fetchCheckoutStatus = vi.fn(async () =>
      statusResponse({
        status: 'verified',
        stages: {
          recharge: { status: 'pending', attempts: 1, finished_at: null },
        },
        credits: null,
      }),
    );
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(pendingResult)),
      fetchCheckoutStatus,
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);
    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('pending'),
    );

    fetchCheckoutStatus.mockResolvedValue(statusResponse());
    await client.refreshCheckoutStatus();

    expect(client.getState().checkout.status).toBe('success');
  });

  it('refuses to submit a displayed quote that already expired', async () => {
    const packs = createFakePacks([
      {
        ...creditPack,
        checkout: { ...checkoutQuote, expiresAt: '2000-01-01T00:00:00Z' },
      },
    ]);
    const submitCheckout = vi.fn(async () => Promise.resolve(verifiedResult));
    const bff = createFakeBff({ submitCheckout });
    const { client } = await ready({ bff, packs });

    await client.submitCheckout(submission);

    expect(client.getState().checkout.status).toBe('error');
    expect(client.getState().checkout.failureKind).toBe('expired');
    expect(submitCheckout).not.toHaveBeenCalled();
  });

  it('loads payment destinations for the selected rail and bank', async () => {
    const paymentDestinations = vi.fn(async () => ({
      destinations: [
        {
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
        },
      ],
    }));
    const bff = createFakeBff({ paymentDestinations });
    const { client } = await ready({ bff });

    await client.loadPaymentDestinations('mobile_payment', '0105');

    expect(paymentDestinations).toHaveBeenCalledWith({
      rail: 'mobile_payment',
      bank: '0105',
    });
    expect(client.getState().checkout.destinationsStatus).toBe('ready');
    expect(client.getState().checkout.destinations[0]).toMatchObject({
      rail: 'mobile_payment',
      bankCode: '0105',
      details: { phone: '04141234567' },
    });
  });

  it('ignores a stale destinations response after a newer request', async () => {
    const first = createDeferred<{
      destinations: Array<Record<string, unknown>>;
    }>();
    const second = {
      destinations: [
        {
          id: 2,
          rail: 'bank_transfer',
          label: 'Transferencia',
          bank_code: '0134',
          bank_name: 'Banesco',
          beneficiary: 'DataEmergencia C.A.',
          rif: 'J-12345678-9',
          details: {
            account_type: 'corriente',
            account_number: '01340123456789012345',
            account_email: 'pagos@dataemergencia.com',
          },
          qr_url: null,
          is_active: true,
          updated_at: null,
        },
      ],
    };
    const paymentDestinations = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(second);
    const bff = createFakeBff({ paymentDestinations });
    const { client } = await ready({ bff });

    const stale = client.loadPaymentDestinations('mobile_payment');
    const fresh = client.loadPaymentDestinations('bank_transfer');

    await fresh;
    first.resolve({
      destinations: [
        {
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
        },
      ],
    });
    await stale;

    expect(client.getState().checkout.destinations).toHaveLength(1);
    expect(client.getState().checkout.destinations[0]?.rail).toBe(
      'bank_transfer',
    );
  });

  it('clears destinations when the checkout resets', async () => {
    const { client } = await ready();

    await client.loadPaymentDestinations('mobile_payment');
    client.resetCheckout();

    expect(client.getState().checkout.destinations).toEqual([]);
    expect(client.getState().checkout.destinationsStatus).toBe('idle');
  });

  it('drops inactive destinations', async () => {
    const bff = createFakeBff({
      paymentDestinations: vi.fn(async () => ({
        destinations: [
          {
            id: 1,
            rail: 'mobile_payment',
            label: 'Pago móvil',
            bank_code: '0105',
            bank_name: 'Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: { phone: '04141234567' },
            qr_url: null,
            is_active: false,
            updated_at: null,
          },
        ],
      })),
    });
    const { client } = await ready({ bff });

    await client.loadPaymentDestinations('mobile_payment');

    expect(client.getState().checkout.destinations).toEqual([]);
    expect(client.getState().checkout.destinationsStatus).toBe('ready');
  });

  it('ignores a response after leaving the destination step', async () => {
    const deferred = createDeferred<PaymentDestinationsResponse>();
    const bff = createFakeBff({
      paymentDestinations: vi.fn(() => deferred.promise),
    });
    const { client } = await ready({ bff });

    const request = client.loadPaymentDestinations('mobile_payment');

    client.cancelPaymentDestinations();
    deferred.resolve({
      destinations: [
        {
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
        },
      ],
    });
    await request;

    expect(client.getState().checkout.destinations).toEqual([]);
    expect(client.getState().checkout.destinationsStatus).toBe('idle');
  });

  it('never waits for the recharge to paint the purchase success', async () => {
    const deferred = createDeferred<CheckoutStatusResponse>();
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(() => deferred.promise),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    expect(client.getState().checkout.status).toBe('success');
    expect(client.getState().checkout.creditsStatus).toBe('pending');
    expect(client.getState().checkout.result?.purchase_id).toBe('purchase-1');

    client.destroy();
  });

  it('marks credits confirmed when the recharge stage succeeds', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () => statusResponse()),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.creditsStatus).toBe('confirmed'),
    );
    expect(client.getState().checkout.status).toBe('success');
    expect(client.getState().credits.credit?.balance).toBe(100);
  });

  it('marks credits failed on a terminal recharge failure without forcing a retry', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () =>
        statusResponse({
          status: 'failed',
          stages: {
            recharge: { status: 'failed', attempts: 1, finished_at: null },
          },
          credits: null,
        }),
      ),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.creditsStatus).toBe('failed'),
    );
    expect(client.getState().checkout.status).toBe('success');
  });

  it('keeps the purchase success when a credits poll fails', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () => {
        throw new Error('malformed status');
      }),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.creditsStatus).toBe('retrying'),
    );
    expect(client.getState().checkout.status).toBe('success');
  });

  it('never turns the purchase success back into the overlay or pending surface', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus: vi.fn(async () =>
        statusResponse({
          status: 'verified',
          stages: {
            recharge: { status: 'pending', attempts: 1, finished_at: null },
          },
          credits: null,
        }),
      ),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.creditsStatus).toBe('retrying'),
    );

    const status = client.getState().checkout.status;

    expect(status).toBe('success');
    expect(status).not.toBe('submitting');
    expect(status).not.toBe('verifying');
    expect(status).not.toBe('pending');
  });

  it('keeps purchase success across 200 generated status sequences', async () => {
    let state = 0x2f6e2b1;

    const random = () => {
      state = (state * 1664525 + 1013904223) >>> 0;

      return state / 0x100000000;
    };

    const payloads: unknown[] = [
      null,
      undefined,
      'malformed',
      {},
      { stages: null, credits: null },
      statusResponse(),
      statusResponse({
        stages: {
          recharge: { status: 'pending', attempts: 1, finished_at: null },
        },
        credits: null,
      }),
      statusResponse({
        stages: {
          recharge: { status: 'failed', attempts: 1, finished_at: null },
        },
        credits: null,
      }),
    ];
    const fetchCheckoutStatus = vi.fn(async () => {
      const next = payloads[Math.floor(random() * payloads.length)];

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
      return next as CheckoutStatusResponse;
    });
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
      fetchCheckoutStatus,
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    expect(client.getState().checkout.status).toBe('success');

    for (let index = 0; index < 200; index += 1) {
      await client.refreshCheckoutStatus();

      expect(client.getState().checkout.status).toBe('success');
    }
  });

  it('survives 300 malformed status payloads without losing the purchase success', async () => {
    const payloads: unknown[] = [
      null,
      undefined,
      42,
      'malformed',
      [],
      {},
      { stages: 7, credits: 'nope' },
      { stages: { recharge: 'succeeded' }, credits: [] },
    ];

    for (const payload of payloads) {
      const bff = createFakeBff({
        submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
        fetchCheckoutStatus: vi.fn(
          // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
          async () => payload as CheckoutStatusResponse,
        ),
      });
      const { client } = await ready({ bff });

      await client.beginCheckout('emergency-alerts-100');
      await client.submitCheckout(submission);

      for (let index = 0; index < 38; index += 1) {
        await expect(client.refreshCheckoutStatus()).resolves.toBeUndefined();
        expect(client.getState().checkout.status).toBe('success');
      }

      client.destroy();
    }
  });

  it('never downgrades a purchase confirmed while a manual refresh is in flight', async () => {
    const deferred = createDeferred<CheckoutStatusResponse>();
    const pendingStatus = statusResponse({
      status: 'verified',
      stages: {
        recharge: { status: 'pending', attempts: 1, finished_at: null },
      },
      credits: null,
    });
    let call = 0;
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(pendingResult)),
      fetchCheckoutStatus: vi.fn(async () => {
        call += 1;

        if (call <= 3) {
          return pendingStatus;
        }

        return call === 4 ? deferred.promise : statusResponse();
      }),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('pending'),
    );

    const staleRefresh = client.refreshCheckoutStatus();

    await client.refreshCheckoutStatus();
    expect(client.getState().checkout.status).toBe('success');

    deferred.resolve(pendingStatus);
    await staleRefresh;

    expect(client.getState().checkout.status).toBe('success');
  });

  it('never shows success before the 201 and never reverts it over 200 sequences', async () => {
    let state = 0x5eed1234;

    const random = () => {
      state = (state * 1664525 + 1013904223) >>> 0;

      return state / 0x100000000;
    };

    for (let index = 0; index < 200; index += 1) {
      const verified = random() < 0.6;
      const bff = createFakeBff({
        submitCheckout: vi.fn(async () =>
          verified ? verifiedResult : pendingResult,
        ),
        fetchCheckoutStatus: vi.fn(async () =>
          random() < 0.5
            ? statusResponse()
            : statusResponse({
                stages: {
                  recharge: {
                    status: 'pending',
                    attempts: 1,
                    finished_at: null,
                  },
                },
                credits: null,
              }),
        ),
      });
      const { client } = await ready({ bff });

      await client.beginCheckout('emergency-alerts-100');

      const submissionPromise = client.submitCheckout(submission);

      expect(client.getState().checkout.status).not.toBe('success');

      await submissionPromise;

      if (verified) {
        expect(client.getState().checkout.status).toBe('success');
      } else {
        expect(client.getState().checkout.status).not.toBe('success');
      }

      for (let step = 0; step < 4; step += 1) {
        await client.refreshCheckoutStatus();

        if (verified) {
          expect(client.getState().checkout.status).toBe('success');
        }
      }

      client.destroy();
    }
  });

  it('survives 300 malformed or failed checkout responses', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(verifiedResult)),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');

    for (let index = 0; index < 300; index += 1) {
      bff.submitCheckout.mockRejectedValueOnce(
        index % 2 === 0
          ? new Error(`malformed-${index}`)
          : createEmergencyError('upstream_error', `failed-${index}`, {
              status: 502,
            }),
      );

      await expect(client.submitCheckout(submission)).resolves.toBeUndefined();
      expect(['error', 'idle']).toContain(client.getState().checkout.status);
    }
  });

  it('lands in pending when every status poll fails within the budget', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => Promise.resolve(pendingResult)),
      fetchCheckoutStatus: vi.fn(async () => {
        throw new Error('malformed status');
      }),
    });
    const { client } = await ready({ bff });

    await client.beginCheckout('emergency-alerts-100');
    await client.submitCheckout(submission);

    await waitFor(() =>
      expect(client.getState().checkout.status).toBe('pending'),
    );
  });
});
