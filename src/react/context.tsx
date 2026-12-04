import { useState, createContext, useContext, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type {
  EmergencyClient,
  EmergencyConfig,
  EmergencyError,
} from '@/core/types';
import type { EmergencyStore } from '@/core/store';
import {
  PRICING_QUERY_GC_TIME_MS,
  PRICING_QUERY_STALE_TIME_MS,
} from '@/core/pricing-cache';

export interface EmergencyContextValue {
  readonly store: EmergencyStore;
  readonly client: EmergencyClient;
  readonly config: EmergencyConfig;
  readonly queryClient: QueryClient;
}

export interface EmergencyProviderValue {
  readonly store: EmergencyStore;
  readonly client: EmergencyClient;
  readonly config: EmergencyConfig;
  readonly queryClient?: QueryClient;
}

const EmergencyContext = createContext<EmergencyContextValue | null>(null);

/** Creates the query client shared by the panel. */
export function createEmergencyQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: PRICING_QUERY_STALE_TIME_MS,
        gcTime: PRICING_QUERY_GC_TIME_MS,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
}

export function EmergencyProvider({
  value,
  children,
}: {
  readonly value: EmergencyProviderValue;
  readonly children: ReactNode;
}) {
  const [fallbackClient] = useState(createEmergencyQueryClient);
  const queryClient = value.queryClient ?? fallbackClient;

  return (
    <QueryClientProvider client={queryClient}>
      <EmergencyContext.Provider value={{ ...value, queryClient }}>
        {children}
      </EmergencyContext.Provider>
    </QueryClientProvider>
  );
}

export function useEmergencyContext(): EmergencyContextValue {
  const value = useContext(EmergencyContext);

  if (value === null) {
    throw new Error(
      'Emergency components must be rendered inside an emergency client.',
    );
  }

  return value;
}

export function errorMessage(error: EmergencyError): string {
  return error.message;
}
