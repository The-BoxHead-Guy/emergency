import type { AxiosInstance } from 'axios';
import { createBffClient } from '@/core/bff-client';
import type { BffClient } from '@/core/bff-types';
import { validateBaseUrl } from '@/core/config';
import { toCreditPacks, type CreditPack } from '@/core/credits';
import { createEmergencyError } from '@/core/errors';

/** BFF catalog endpoint; the library's only pack source. */
export const CREDIT_PACKS_PATH = '/packs';

/** How long a successful catalog response is reused. */
export const CREDIT_PACKS_CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  readonly packs: readonly CreditPack[];
  readonly expiresAt: number;
}

const cacheEntries = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<readonly CreditPack[]>>();

/** Drops the module-level cache; intended for tests and manual invalidation. */
export function clearCreditPacksCache(): void {
  cacheEntries.clear();
  inflightRequests.clear();
}

export interface CreditPacksClientOptions {
  /** Full BFF route prefix, for example `https://example.com/de-bff/emergency`. */
  readonly bffBaseUrl: string;
  readonly timeoutMs?: number;
  readonly cacheTtlMs?: number;
  /** Injection point for tests; the default is a configured BFF client. */
  readonly bff?: Pick<BffClient, 'packs'>;
  /** Injection point for tests; forwarded to the default BFF client. */
  readonly axiosInstance?: AxiosInstance;
  /** Clock injection for deterministic TTL tests. */
  readonly now?: () => number;
}

export interface CreditPacksClient {
  fetchCreditPacks(signal?: AbortSignal): Promise<readonly CreditPack[]>;
  clearCache(): void;
}

function cancelledError() {
  return createEmergencyError('cancelled', 'The request was cancelled.');
}

/**
 * Rejects this caller when its signal aborts without cancelling the shared
 * request, so an unmount (or React StrictMode's double effect) cannot poison
 * the in-flight promise that other callers are awaiting.
 */
function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(cancelledError());
    };

    signal.addEventListener('abort', onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

export function createCreditPacksClient(
  options: CreditPacksClientOptions,
): CreditPacksClient {
  const baseUrl = options.bffBaseUrl.trim().replace(/\/+$/, '');
  const baseUrlError = validateBaseUrl(baseUrl, 'BFF base URL');

  if (baseUrlError !== null) {
    throw createEmergencyError('configuration', baseUrlError);
  }

  const ttlMs = options.cacheTtlMs ?? CREDIT_PACKS_CACHE_TTL_MS;
  const now = options.now ?? (() => Date.now());
  const bff =
    options.bff ??
    createBffClient({
      bffBaseUrl: baseUrl,
      timeoutMs: options.timeoutMs,
      axiosInstance: options.axiosInstance,
    });

  async function request(): Promise<readonly CreditPack[]> {
    const payload = await bff.packs();

    return toCreditPacks(payload);
  }

  function startRequest(): Promise<readonly CreditPack[]> {
    const pending = request()
      .then((packs) => {
        cacheEntries.set(baseUrl, {
          packs,
          expiresAt: now() + ttlMs,
        });

        return packs;
      })
      .finally(() => {
        if (inflightRequests.get(baseUrl) === pending) {
          inflightRequests.delete(baseUrl);
        }
      });

    inflightRequests.set(baseUrl, pending);

    return pending;
  }

  async function fetchCreditPacks(
    signal?: AbortSignal,
  ): Promise<readonly CreditPack[]> {
    if (signal?.aborted === true) {
      throw cancelledError();
    }

    const cached = cacheEntries.get(baseUrl);

    if (cached !== undefined && cached.expiresAt > now()) {
      return cached.packs;
    }

    const pending = inflightRequests.get(baseUrl) ?? startRequest();

    return signal ? abortable(pending, signal) : pending;
  }

  return {
    fetchCreditPacks,
    clearCache: clearCreditPacksCache,
  };
}
