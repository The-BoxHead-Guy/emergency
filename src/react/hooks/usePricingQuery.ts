import { useQuery } from '@tanstack/react-query';
import { isEmergencyError } from '@/core/errors';
import { useEmergencyContext } from '@/react/context';

/** Error codes allowed a bounded retry. */
const RETRYABLE_CODES = new Set([
  'network',
  'upstream_error',
  'internal_error',
  'rate_limited',
]);

const MAX_RETRIES = 1;

export function shouldRetryPricing(
  failureCount: number,
  error: unknown,
): boolean {
  if (failureCount >= MAX_RETRIES) {
    return false;
  }

  return isEmergencyError(error) && RETRYABLE_CODES.has(error.code);
}

export interface UsePricingQueryOptions {
  readonly enabled: boolean;
}

/** Reads the pricing catalog query. */
export function usePricingQuery(options: UsePricingQueryOptions) {
  const { client, queryClient } = useEmergencyContext();
  const descriptor = client.pricingQuery;

  return useQuery(
    {
      queryKey: descriptor.queryKey,
      queryFn: descriptor.queryFn,
      enabled: options.enabled,
      retry: shouldRetryPricing,
      retryDelay: 0,
    },
    queryClient,
  );
}
