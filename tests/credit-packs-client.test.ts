import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BffClient } from '@/core/bff-types';
import {
  CREDIT_PACKS_PATH,
  clearCreditPacksCache,
  createCreditPacksClient,
} from '@/core/credit-packs-client';
import { createEmergencyError } from '@/core/errors';
import { singlePackResponse as packsResponse } from '@/test/fixtures';

function fakeBff(packs: BffClient['packs']): Pick<BffClient, 'packs'> {
  return { packs };
}

function client(
  packs: BffClient['packs'],
  overrides: {
    readonly now?: () => number;
    readonly cacheTtlMs?: number;
  } = {},
) {
  return createCreditPacksClient({
    bffBaseUrl: 'https://bff.test/de-bff/emergency',
    bff: fakeBff(packs),
    ...overrides,
  });
}

beforeEach(() => {
  clearCreditPacksCache();
});

describe('credit packs client', () => {
  it('reads the BFF pack endpoint and returns normalized packs', async () => {
    const packs = vi.fn<BffClient['packs']>(async () => packsResponse);

    const result = await client(packs).fetchCreditPacks();

    expect(packs).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      displayableId: 'emergency-alerts-100',
      price: '7.00',
      rounds: 33,
      checkout: { total: '6470.00', ready: true },
    });
  });

  it('exposes the BFF pack path', () => {
    expect(CREDIT_PACKS_PATH).toBe('/packs');
  });

  it('propagates a typed network error', async () => {
    const packs = vi.fn<BffClient['packs']>(async () => {
      throw createEmergencyError('network', 'Network down');
    });

    await expect(client(packs).fetchCreditPacks()).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('serves a cached response inside the TTL without refetching', async () => {
    let clock = 1_000;
    const packs = vi.fn<BffClient['packs']>(async () => packsResponse);
    const catalog = client(packs, {
      now: () => clock,
      cacheTtlMs: 5_000,
    });

    const first = await catalog.fetchCreditPacks();
    const second = await catalog.fetchCreditPacks();

    expect(packs).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('refetches once the TTL expires', async () => {
    let clock = 1_000;
    const packs = vi.fn<BffClient['packs']>(async () => packsResponse);
    const catalog = client(packs, {
      now: () => clock,
      cacheTtlMs: 5_000,
    });

    await catalog.fetchCreditPacks();
    clock = 5_999;
    await catalog.fetchCreditPacks();
    expect(packs).toHaveBeenCalledTimes(1);

    clock = 6_000;
    await catalog.fetchCreditPacks();
    expect(packs).toHaveBeenCalledTimes(2);
  });

  it('deduplicates an in-flight request', async () => {
    let resolveRequest!: (value: typeof packsResponse) => void;
    const pending = new Promise<typeof packsResponse>((resolve) => {
      resolveRequest = resolve;
    });
    const packs = vi.fn<BffClient['packs']>(() => pending);
    const catalog = client(packs);

    const first = catalog.fetchCreditPacks();
    const second = catalog.fetchCreditPacks();

    expect(packs).toHaveBeenCalledTimes(1);

    resolveRequest(packsResponse);

    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.any(Array),
      expect.any(Array),
    ]);
  });

  it('detaches an aborted caller without cancelling the shared request', async () => {
    let resolveRequest!: (value: typeof packsResponse) => void;
    const pending = new Promise<typeof packsResponse>((resolve) => {
      resolveRequest = resolve;
    });
    const packs = vi.fn<BffClient['packs']>(() => pending);
    const catalog = client(packs);
    const controller = new AbortController();

    const aborted = catalog.fetchCreditPacks(controller.signal);
    controller.abort();

    await expect(aborted).rejects.toMatchObject({ code: 'cancelled' });

    const next = catalog.fetchCreditPacks();
    resolveRequest(packsResponse);

    await expect(next).resolves.toHaveLength(1);
    expect(packs).toHaveBeenCalledTimes(1);
  });

  it('rejects a pre-aborted signal without issuing a request', async () => {
    const packs = vi.fn<BffClient['packs']>(async () => packsResponse);
    const controller = new AbortController();
    controller.abort();

    await expect(
      client(packs).fetchCreditPacks(controller.signal),
    ).rejects.toMatchObject({ code: 'cancelled' });
    expect(packs).not.toHaveBeenCalled();
  });

  it('rejects an insecure BFF base URL', () => {
    expect(() =>
      createCreditPacksClient({
        bffBaseUrl: 'http://bff.test',
        bff: fakeBff(vi.fn()),
      }),
    ).toThrow('The BFF base URL must use https:');
  });
});
