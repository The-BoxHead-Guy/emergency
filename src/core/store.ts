import { createStore, type StoreApi } from 'zustand/vanilla';
import { createCreditsState } from '@/core/credits';
import type {
  CheckoutState,
  EmergencyClientState,
  EmergencyConfig,
  PricingState,
} from '@/core/types';

export type EmergencyStore = StoreApi<EmergencyClientState>;

export function createPricingState(): PricingState {
  return { status: 'idle', packs: [], error: null };
}

export function createCheckoutState(): CheckoutState {
  return {
    status: 'idle',
    creditsStatus: 'idle',
    packId: null,
    quote: null,
    config: null,
    banks: [],
    banksStatus: 'idle',
    destinations: [],
    destinationsStatus: 'idle',
    destinationsRail: null,
    result: null,
    statusDetail: null,
    error: null,
    failureKind: null,
  };
}

export function createEmergencyStore(config: EmergencyConfig): EmergencyStore {
  return createStore<EmergencyClientState>(() => ({
    config,
    phase: { kind: 'idle' },
    panelOpen: false,
    sessionReady: false,
    resumeAvailable: false,
    snapshot: null,
    responders: [],
    failures: [],
    messages: [],
    credits: createCreditsState(),
    pricing: createPricingState(),
    checkout: createCheckoutState(),
    lastError: null,
    geolocation: null,
    geolocationError: null,
    contactPhone: null,
    realtimeStatus: 'idle',
    abortResult: null,
    simulationResult: null,
    abortConfirmation: false,
    simulationConfirmation: false,
    destroyed: false,
  }));
}
