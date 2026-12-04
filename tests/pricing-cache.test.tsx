import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { packsGet } = vi.hoisted(() => ({ packsGet: vi.fn() }));

vi.mock('axios', () => {
  const create = vi.fn(() => ({ request: packsGet }));
  const isAxiosError = (value: unknown): boolean =>
    typeof value === 'object' && value !== null && 'isAxiosError' in value;

  return { default: { create, isAxiosError }, create, isAxiosError };
});

import { createEmergencyError } from '@/core/errors';
import {
  clearCreditPacksCache,
  createCreditPacksClient,
} from '@/core/credit-packs-client';
import { PRICING_QUERY_STALE_TIME_MS } from '@/core/pricing-cache';
import { createEmergencyQueryClient } from '@/react/context';
import { shouldRetryPricing } from '@/react/hooks/usePricingQuery';
import { pricingCopy } from '@/react/screens/pricing/copy';
import { primaryCopy } from '@/react/screens/primary/copy';
import { config, createFakePacks, createTestController } from '@/test/fakes';
import { packsResponse } from '@/test/fixtures';
import { generatePricingTimeline } from '@tests/pricing-cache-sequence';
import { renderEmergency } from '@tests/render';

const WINDOW_MS = PRICING_QUERY_STALE_TIME_MS;

const mounted: Array<ReturnType<typeof createTestController>> = [];

function setup(controller: ReturnType<typeof createTestController>) {
  mounted.push(controller);

  return renderEmergency(controller);
}

function packsCalls(): number {
  return packsGet.mock.calls.filter(([request]) => request.url === '/packs')
    .length;
}

async function ready(
  controller: ReturnType<typeof createTestController> = createTestController({
    packs: createCreditPacksClient({
      bffBaseUrl: config.bffBaseUrl,
      cacheTtlMs: 0,
    }),
  }),
) {
  setup(controller);

  await act(async () => {
    await controller.client.resume();
  });

  return controller;
}

async function open(controller: ReturnType<typeof createTestController>) {
  await act(async () => {
    controller.client.open();
  });
}

async function close(controller: ReturnType<typeof createTestController>) {
  await act(async () => {
    controller.client.close();
  });
}

beforeEach(() => {
  clearCreditPacksCache();
  packsGet.mockReset();
  packsGet.mockImplementation(async (request: { url?: string }) => {
    if (request.url === '/packs') {
      return { data: packsResponse, status: 200 };
    }

    throw new Error(`Unexpected pack request: ${request.url ?? 'unknown'}`);
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-02-01T12:00:00.000Z'));
});

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }

  cleanup();
  vi.useRealTimers();
});

describe('pricing prefetch and cache', () => {
  it('prefetches the catalog when the ready panel opens', async () => {
    const controller = await ready();

    expect(packsCalls()).toBe(0);

    await open(controller);

    await waitFor(() => {
      expect(packsCalls()).toBe(1);
    });

    expect(controller.client.getState().pricing.packs).toHaveLength(2);
  });

  it('requests the catalog once when pricing is opened twice inside the window', async () => {
    const controller = await ready();

    await open(controller);
    await waitFor(() => expect(packsCalls()).toBe(1));

    await close(controller);
    await open(controller);

    await screen.findByRole('dialog');

    expect(packsCalls()).toBe(1);
  });

  it('requests the catalog once more after the window', async () => {
    const controller = await ready();

    await open(controller);
    await waitFor(() => expect(packsCalls()).toBe(1));

    await close(controller);

    vi.setSystemTime(new Date('2026-02-01T12:10:00.001Z'));

    await open(controller);

    await waitFor(() => expect(packsCalls()).toBe(2));
  });

  it('does not duplicate a rejected in-flight request', async () => {
    let reject!: (error: Error) => void;
    const pending = new Promise((_resolve, nextReject) => {
      reject = nextReject;
    });

    packsGet.mockImplementation((request: { url?: string }) => {
      if (request.url === '/packs') {
        return pending;
      }

      throw new Error(`Unexpected pack request: ${request.url ?? 'unknown'}`);
    });

    const controller = await ready();

    await open(controller);
    await close(controller);
    await open(controller);

    expect(packsCalls()).toBe(1);

    reject(new Error('offline'));

    await waitFor(() => {
      expect(controller.client.getState().pricing.status).toBe('error');
    });

    expect(packsCalls()).toBeGreaterThan(1);
  });

  it('retries a failed catalog from the network even with a warm store', async () => {
    let attempts = 0;

    packsGet.mockImplementation(async (request: { url?: string }) => {
      if (request.url !== '/packs') {
        throw new Error(`Unexpected pack request: ${request.url ?? 'unknown'}`);
      }

      attempts += 1;

      if (attempts <= 2) {
        throw new Error('offline');
      }

      return { data: packsResponse, status: 200 };
    });

    const controller = await ready();
    const user = userEvent.setup();

    await open(controller);

    await user.click(
      screen.getByRole('button', { name: primaryCopy.recharge }),
    );

    const retry = await screen.findByRole('button', {
      name: pricingCopy.retry,
    });

    await act(async () => {
      retry.click();
    });

    await waitFor(() => {
      expect(controller.client.getState().pricing.status).toBe('ready');
    });

    expect(packsCalls()).toBe(3);
  });

  it('does not retry validation or auth failures', () => {
    expect(
      shouldRetryPricing(0, createEmergencyError('validation_failed', 'bad')),
    ).toBe(false);
    expect(
      shouldRetryPricing(0, createEmergencyError('unauthenticated', 'auth')),
    ).toBe(false);
    expect(
      shouldRetryPricing(0, createEmergencyError('network', 'offline')),
    ).toBe(true);
    expect(
      shouldRetryPricing(2, createEmergencyError('network', 'offline')),
    ).toBe(false);
  });

  it('fetches once per window across 20 generated open/close timelines', async () => {
    for (let seed = 0; seed < 20; seed += 1) {
      let now = new Date('2026-03-01T08:00:00.000Z').getTime();

      vi.setSystemTime(now);

      const packs = createFakePacks();
      const controller = createTestController({ packs });
      const queryClient = createEmergencyQueryClient();
      const descriptor = controller.client.pricingQuery;
      let freshUntil = 0;
      let requests = 0;

      for (const action of generatePricingTimeline(seed)) {
        if (action === 'fetch') {
          const shouldFetch = now >= freshUntil;

          await queryClient.query(descriptor);

          if (shouldFetch) {
            requests += 1;
            freshUntil = now + WINDOW_MS;
          }

          expect(packs.fetchCreditPacks).toHaveBeenCalledTimes(requests);
        } else if (action === 'advance-minute') {
          now += 60_000;
          vi.setSystemTime(now);
        } else if (
          action === 'advance-window' ||
          action === 'advance-window-plus-one'
        ) {
          now += WINDOW_MS;
          vi.setSystemTime(now);
        } else {
          // Closing does not request the catalog.
          expect(packs.fetchCreditPacks).toHaveBeenCalledTimes(requests);
        }
      }

      queryClient.clear();
      controller.client.destroy();
    }
  });
});
