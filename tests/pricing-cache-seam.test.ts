import { describe, expect, it } from 'vitest';
import { PRICING_QUERY_STALE_TIME_MS } from '@/core/pricing-cache';
import {
  createFakePacks,
  createFakePricingCache,
  createTestController,
  creditPack,
} from '@/test/fakes';
import { generatePricingTimeline } from '@tests/pricing-cache-sequence';

const WINDOW_MS = PRICING_QUERY_STALE_TIME_MS;

describe('pricing cache seam', () => {
  it('uses the injected cache and writes the resolved catalog to the store once', async () => {
    const cache = createFakePricingCache();
    const controller = createTestController({ pricingCache: cache });
    let readyWrites = 0;

    controller.store.subscribe((state, previous) => {
      if (
        state.pricing.status === 'ready' &&
        previous.pricing.status !== 'ready'
      ) {
        readyWrites += 1;
      }
    });

    await controller.client.fetchPacks();

    expect(cache.fetchQuery).toHaveBeenCalledTimes(1);
    expect(cache.networkCalls).toBe(1);
    expect(controller.client.getState().pricing.packs).toEqual([creditPack]);
    expect(readyWrites).toBe(1);

    controller.client.destroy();
  });

  it('serves a second call from the cache inside the window', async () => {
    const cache = createFakePricingCache();
    const controller = createTestController({ pricingCache: cache });

    await controller.client.fetchPacks();
    await controller.client.fetchPacks();

    expect(cache.fetchQuery).toHaveBeenCalledTimes(2);
    expect(cache.networkCalls).toBe(1);
    expect(controller.client.getState().pricing.status).toBe('ready');

    controller.client.destroy();
  });

  it('bypasses the stale window when forced', async () => {
    const cache = createFakePricingCache();
    const controller = createTestController({ pricingCache: cache });

    await controller.client.fetchPacks();
    await controller.client.fetchPacks({ force: true });

    const [, forced] = cache.fetchQuery.mock.calls;

    expect(forced?.[0].staleTime).toBe(0);
    expect(cache.networkCalls).toBe(2);

    controller.client.destroy();
  });

  it('clears only the pricing query when the controller is destroyed', async () => {
    const cache = createFakePricingCache();
    const controller = createTestController({ pricingCache: cache });
    const queryKey = [...controller.client.pricingQuery.queryKey];

    await controller.client.fetchPacks();
    controller.client.destroy();

    expect(cache.clear).toHaveBeenCalledWith(queryKey);
  });

  it('falls back to the packs client when no cache is injected', async () => {
    const packs = createFakePacks();
    const controller = createTestController({ packs });

    await controller.client.fetchPacks();

    expect(packs.fetchCreditPacks).toHaveBeenCalledTimes(1);
    expect(controller.client.getState().pricing.packs).toEqual([creditPack]);

    controller.client.destroy();
  });

  it('keeps the store consistent and fetches once per window across 20 generated sequences', async () => {
    for (let seed = 0; seed < 20; seed += 1) {
      let now = 1_000_000;
      const cache = createFakePricingCache({ now: () => now });
      const controller = createTestController({ pricingCache: cache });
      let freshUntil = 0;
      let resolved = false;

      for (const action of generatePricingTimeline(seed)) {
        if (action === 'fetch') {
          const callsBefore = cache.networkCalls;
          const shouldFetch = now >= freshUntil;

          await controller.client.fetchPacks();

          if (shouldFetch) {
            expect(cache.networkCalls).toBe(callsBefore + 1);
            freshUntil = now + WINDOW_MS;
          } else {
            expect(cache.networkCalls).toBe(callsBefore);
          }

          resolved = true;
        } else if (action === 'advance-minute') {
          now += 60_000;
        } else if (action === 'advance-window') {
          now += WINDOW_MS;
        } else if (action === 'advance-window-plus-one') {
          now += WINDOW_MS + 1;
        }

        if (resolved) {
          expect(controller.client.getState().pricing.packs).toEqual([
            creditPack,
          ]);
          expect(controller.client.getState().pricing.status).toBe('ready');
        }
      }

      controller.client.destroy();
    }
  });
});
