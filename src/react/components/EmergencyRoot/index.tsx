import type { EmergencyPhaseName } from '@/core/types';
import { EmergencyPanel } from '@/react/components/EmergencyPanel';
import { EmergencyResumeNotification } from '@/react/components/EmergencyResumeNotification';
import { useEmergencyController } from '@/react/hooks/useEmergencyController';
import { useEmergencyStore } from '@/react/hooks/useEmergencyStore';
import { usePricingQuery } from '@/react/hooks/usePricingQuery';

const BUSY_PHASES: readonly EmergencyPhaseName[] = [
  'initializing',
  'activating',
  'simulating',
  'aborting',
];

export function EmergencyRoot() {
  const client = useEmergencyController();
  const panelOpen = useEmergencyStore((state) => state.panelOpen);
  const phase = useEmergencyStore((state) => state.phase);
  const config = useEmergencyStore((state) => state.config);
  const snapshot = useEmergencyStore((state) => state.snapshot);
  const responders = useEmergencyStore((state) => state.responders);
  const resumeAvailable = useEmergencyStore((state) => state.resumeAvailable);
  const geolocationError = useEmergencyStore((state) => state.geolocationError);
  const contactPhone = useEmergencyStore((state) => state.contactPhone);
  const credits = useEmergencyStore((state) => state.credits);
  const pricing = useEmergencyStore((state) => state.pricing);
  const checkout = useEmergencyStore((state) => state.checkout);
  const lastError = useEmergencyStore((state) => state.lastError);
  const abortResult = useEmergencyStore((state) => state.abortResult);
  const simulationResult = useEmergencyStore((state) => state.simulationResult);
  const abortConfirmation = useEmergencyStore(
    (state) => state.abortConfirmation,
  );
  const simulationConfirmation = useEmergencyStore(
    (state) => state.simulationConfirmation,
  );

  usePricingQuery({ enabled: panelOpen && phase.kind === 'ready' });

  const active = snapshot?.active === true;
  const busy = BUSY_PHASES.includes(phase.kind);
  const feedbackActive =
    geolocationError !== null ||
    abortResult !== null ||
    simulationResult !== null;
  const activationError =
    phase.kind === 'ready' && !feedbackActive ? lastError : null;
  const showError =
    phase.kind === 'error' ||
    (lastError !== null && !feedbackActive && activationError === null);
  const error = phase.kind === 'error' ? phase.error : lastError;

  return (
    <>
      <EmergencyResumeNotification
        resumeAvailable={resumeAvailable}
        onOpen={() => client.open('resume')}
      />
      <EmergencyPanel
        open={panelOpen}
        theme={config.theme}
        active={active}
        busy={busy}
        aborting={phase.kind === 'aborting'}
        simulating={phase.kind === 'simulating'}
        loading={phase.kind === 'initializing' || phase.kind === 'activating'}
        initializing={phase.kind === 'initializing'}
        locale={config.locale ?? 'es'}
        responders={responders}
        refreshing={phase.kind === 'refreshing'}
        credits={credits}
        pricing={pricing}
        checkout={checkout}
        geolocationError={geolocationError}
        contactPhone={contactPhone}
        activationError={activationError}
        error={showError ? error : null}
        abortResult={abortResult}
        simulationResult={simulationResult}
        abortConfirmation={abortConfirmation}
        simulationConfirmation={simulationConfirmation}
        onClose={(reason) => client.close(reason)}
        onActivate={() => {
          void client.activate();
        }}
        onRefresh={() => {
          void client.refresh();
        }}
        onRetry={() => {
          void client.activate();
        }}
        onDismissFeedback={() => client.dismissFeedback()}
        onRequestAbort={() => client.requestAbortConfirmation()}
        onRequestSimulation={() => client.requestSimulationConfirmation()}
        onCancelAbort={() => client.cancelAbortConfirmation()}
        onCancelSimulation={() => client.cancelSimulationConfirmation()}
        onConfirmAbort={() => {
          void client.abort();
        }}
        onConfirmSimulation={() => {
          void client.simulate();
        }}
        onSetContactPhone={(phone) => client.setContactPhone(phone)}
        onBeginCheckout={(displayableId) => client.beginCheckout(displayableId)}
        onLoadPaymentDestinations={(rail, bank) =>
          client.loadPaymentDestinations(rail, bank)
        }
        onCancelPaymentDestinations={() => client.cancelPaymentDestinations()}
        onRefreshCredits={() => client.refreshCredits()}
        onSubmitCheckout={(submission) => client.submitCheckout(submission)}
        onRefreshCheckout={() => client.refreshCheckoutStatus()}
        onResetCheckout={() => client.resetCheckout()}
      />
    </>
  );
}
