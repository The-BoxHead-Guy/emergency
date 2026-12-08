import { useCallback, useEffect, useId, useRef } from 'react';
import { themeToCssVariables } from '@/core/mappers';
import type { CreditsState } from '@/core/credits';
import type {
  AbortResult,
  CheckoutMethod,
  CheckoutState,
  CheckoutSubmission,
  EmergencyError,
  EmergencyTheme,
  PanelCloseReason,
  PricingState,
  Responder,
  SimulationResult,
} from '@/core/types';
import { EmergencyConfirmation } from '@/react/components/EmergencyConfirmation';
import { cls } from '@/react/classnames';
import { useEscapeKey } from '@/react/hooks/useEscapeKey';
import { useFeedbackOrigin } from '@/react/hooks/useFeedbackOrigin';
import { useFocusTrap } from '@/react/hooks/useFocusTrap';
import { useScrollLock } from '@/react/hooks/useScrollLock';
import {
  EmergencyScreenProvider,
  useScreenNavigation,
} from '@/react/screens/context';
import { screenRegistry } from '@/react/screens/registry';
import type { EmergencyScreenProps } from '@/react/screens/types';

export interface EmergencyPanelProps {
  open: boolean;
  theme?: EmergencyTheme;
  active: boolean;
  busy: boolean;
  aborting: boolean;
  simulating: boolean;
  loading: boolean;
  initializing: boolean;
  locale: string;
  responders: readonly Responder[];
  refreshing: boolean;
  credits: CreditsState;
  pricing: PricingState;
  checkout: CheckoutState;
  geolocationError: EmergencyError | null;
  contactPhone: string | null;
  activationError?: EmergencyError | null;
  error: EmergencyError | null;
  abortResult: AbortResult | null;
  simulationResult: SimulationResult | null;
  abortConfirmation: boolean;
  simulationConfirmation: boolean;
  onClose: (reason: PanelCloseReason) => void;
  onActivate: () => void;
  onRefresh: () => void;
  onRetry: () => void;
  onDismissFeedback: () => void;
  onRequestAbort: () => void;
  onRequestSimulation: () => void;
  onCancelAbort: () => void;
  onCancelSimulation: () => void;
  onConfirmAbort: () => void;
  onConfirmSimulation: () => void;
  onSetContactPhone: (phone: string | null) => void;
  onBeginCheckout: (displayableId: string) => Promise<boolean>;
  onLoadPaymentDestinations: (
    rail: CheckoutMethod,
    bank?: string,
  ) => Promise<void>;
  onCancelPaymentDestinations: () => void;
  onRefreshCredits: () => Promise<void>;
  onSubmitCheckout: (submission: CheckoutSubmission) => Promise<void>;
  onRefreshCheckout: () => Promise<void>;
  onResetCheckout: () => void;
}

interface ActiveScreenProps {
  readonly screenProps: Omit<EmergencyScreenProps, 'feedbackOriginScreen'>;
  readonly open: boolean;
  readonly forcePrimary: boolean;
}

function ActiveScreen({ screenProps, open, forcePrimary }: ActiveScreenProps) {
  const { screen, reset } = useScreenNavigation();
  const shouldReset = !open || forcePrimary;
  const effectiveScreen = shouldReset ? 'primary' : screen;
  const previousOpen = useRef(open);
  const previousScreen = useRef(effectiveScreen);
  const feedbackOriginScreen = useFeedbackOrigin(
    open,
    forcePrimary,
    screen,
    screenProps.feedbackVisible,
  );

  useEffect(() => {
    if (shouldReset) {
      reset();
    }
  }, [reset, shouldReset]);

  useEffect(() => {
    const wasOpen = previousOpen.current;
    const previousEffectiveScreen = previousScreen.current;

    previousOpen.current = open;
    previousScreen.current = effectiveScreen;

    if (!open || !wasOpen || previousEffectiveScreen === effectiveScreen) {
      return;
    }

    document
      .getElementById(screenProps.titleId)
      ?.focus({ preventScroll: true });
  }, [effectiveScreen, open, screenProps.titleId]);

  const Screen = screenRegistry[effectiveScreen];

  return (
    <Screen {...screenProps} feedbackOriginScreen={feedbackOriginScreen} />
  );
}

export function EmergencyPanel(props: EmergencyPanelProps) {
  const {
    open,
    theme,
    active,
    busy,
    aborting,
    simulating,
    loading,
    initializing,
    locale,
    responders,
    refreshing,
    credits,
    pricing,
    checkout,
    geolocationError,
    contactPhone,
    activationError,
    error,
    abortResult,
    simulationResult,
    abortConfirmation,
    simulationConfirmation,
    onClose,
    onActivate,
    onRefresh,
    onRetry,
    onDismissFeedback,
    onRequestAbort,
    onRequestSimulation,
    onCancelAbort,
    onCancelSimulation,
    onConfirmAbort,
    onConfirmSimulation,
    onSetContactPhone,
    onBeginCheckout,
    onLoadPaymentDestinations,
    onCancelPaymentDestinations,
    onRefreshCredits,
    onSubmitCheckout,
    onRefreshCheckout,
    onResetCheckout,
  } = props;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const feedbackVisible =
    geolocationError !== null ||
    Boolean(activationError) ||
    abortResult !== null ||
    simulationResult !== null;
  const forcePrimary =
    active || (loading && !initializing) || error !== null || feedbackVisible;

  const closeOnEscape = useCallback(() => {
    onClose('escape');
  }, [onClose]);

  useFocusTrap(dialogRef, open);
  useEscapeKey(open, closeOnEscape);
  useScrollLock(open);

  const screenProps: Omit<EmergencyScreenProps, 'feedbackOriginScreen'> = {
    titleId,
    active,
    busy,
    aborting,
    loading,
    locale,
    responders,
    refreshing,
    credits,
    pricing,
    checkout,
    geolocationError,
    activationError,
    error,
    abortResult,
    simulationResult,
    feedbackVisible,
    contactPhone,
    onClose,
    onActivate,
    onRefresh,
    onRetry,
    onDismissFeedback,
    onRequestAbort,
    onRequestSimulation,
    onSetContactPhone,
    onBeginCheckout,
    onLoadPaymentDestinations,
    onCancelPaymentDestinations,
    onRefreshCredits,
    onSubmitCheckout,
    onRefreshCheckout,
    onResetCheckout,
  };

  return (
    <div
      ref={dialogRef}
      className={cls('emergency-panel', !open && 'emergency-panel--hidden')}
      data-de-emergency-surface="panel"
      style={themeToCssVariables(theme)}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-hidden={!open}
      inert={!open}
      tabIndex={-1}
    >
      <EmergencyScreenProvider>
        <ActiveScreen
          screenProps={screenProps}
          open={open}
          forcePrimary={forcePrimary}
        />
      </EmergencyScreenProvider>
      <EmergencyConfirmation
        abortConfirmation={abortConfirmation}
        simulationConfirmation={simulationConfirmation}
        loading={abortConfirmation ? aborting : simulating}
        onCancelAbort={onCancelAbort}
        onCancelSimulation={onCancelSimulation}
        onConfirmAbort={onConfirmAbort}
        onConfirmSimulation={onConfirmSimulation}
      />
    </div>
  );
}
