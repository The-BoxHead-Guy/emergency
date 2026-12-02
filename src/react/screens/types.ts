import type { ComponentType } from 'react';
import type { CreditsState } from '@/core/credits';
import type {
  AbortResult,
  CheckoutMethod,
  CheckoutState,
  CheckoutSubmission,
  EmergencyError,
  PanelCloseReason,
  PricingState,
  Responder,
  SimulationResult,
} from '@/core/types';

export type EmergencyScreenId =
  | 'primary'
  | 'pre-emergency'
  | 'pricing'
  | 'checkout'
  | 'details'
  | 'history';

/** Movement type shown by the history screen. */
export type HistoryFilter = 'alerts' | 'top-ups';

/** Optional per-screen data carried through navigation. */
export interface EmergencyScreenParams {
  readonly filter?: HistoryFilter;
  /** Selected pack `displayable_id`; prices live in the store, not the URL. */
  readonly packId?: string;
}

/** Props every screen receives from the panel shell. */
export interface EmergencyScreenProps {
  readonly titleId: string;
  readonly active: boolean;
  readonly busy: boolean;
  readonly aborting: boolean;
  readonly loading: boolean;
  readonly locale: string;
  readonly responders: readonly Responder[];
  readonly refreshing: boolean;
  readonly credits: CreditsState;
  readonly pricing: PricingState;
  readonly checkout: CheckoutState;
  readonly geolocationError: EmergencyError | null;
  readonly contactPhone: string | null;
  readonly activationError?: EmergencyError | null;
  readonly error: EmergencyError | null;
  readonly abortResult: AbortResult | null;
  readonly simulationResult: SimulationResult | null;
  readonly feedbackVisible: boolean;
  readonly feedbackOriginScreen: EmergencyScreenId | null;
  readonly onClose: (reason: PanelCloseReason) => void;
  readonly onActivate: () => void;
  readonly onRefresh: () => void;
  readonly onRetry: () => void;
  readonly onDismissFeedback: () => void;
  readonly onRequestAbort: () => void;
  readonly onRequestSimulation: () => void;
  readonly onSetContactPhone: (phone: string | null) => void;
  readonly onBeginCheckout: (displayableId: string) => Promise<boolean>;
  readonly onLoadPaymentDestinations: (
    rail: CheckoutMethod,
    bank?: string,
  ) => Promise<void>;
  readonly onCancelPaymentDestinations: () => void;
  readonly onRefreshCredits: () => Promise<void>;
  readonly onSubmitCheckout: (submission: CheckoutSubmission) => Promise<void>;
  readonly onRefreshCheckout: () => Promise<void>;
  readonly onResetCheckout: () => void;
}

export type EmergencyScreenComponent = ComponentType<EmergencyScreenProps>;
