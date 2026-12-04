import type { CreditPack } from '@/core/credits';

/** Default freshness window for the price catalog. */
export const PRICING_QUERY_STALE_TIME_MS = 10 * 60 * 1000;

/** Time the price catalog stays cached without observers. */
export const PRICING_QUERY_GC_TIME_MS = 15 * 60 * 1000;

/** Builds the pricing query key for one BFF URL and identity code. */
export function makePricingQueryKey(
  bffBaseUrl: string,
  code: string,
): readonly unknown[] {
  return ['emergency', 'pricing', bffBaseUrl, code];
}

/** Pricing query key, fetch function and freshness window. */
export interface PricingQueryDescriptor {
  readonly queryKey: readonly unknown[];
  readonly queryFn: () => Promise<readonly CreditPack[]>;
  readonly staleTime: number;
}

/** Query cache operations the controller depends on. */
export interface PricingCache {
  fetchQuery(
    descriptor: PricingQueryDescriptor,
  ): Promise<readonly CreditPack[]>;
  /** Removes the pricing query from the cache. */
  clear(queryKey: readonly unknown[]): void;
}
