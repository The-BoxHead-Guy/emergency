import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AbortResponse,
  EmergencyResultPayload,
  ResponderPayload,
} from '@/core/bff-types';
import { copy } from '@/core/copy';
import { createEmergencyError } from '@/core/errors';
import {
  activeEmergency,
  createFakeBff,
  createTestController,
  responders,
} from '@/test/fakes';
import { renderEmergency } from '@tests/render';

const mounted: Array<ReturnType<typeof createTestController>> = [];

function setup(
  controller: ReturnType<typeof createTestController> = createTestController(),
) {
  mounted.push(controller);
  const view = renderEmergency(controller);

  return { controller, view };
}

async function open(controller: ReturnType<typeof createTestController>) {
  await act(async () => {
    controller.client.open();
  });

  return screen.getByRole('dialog', { name: copy.panelLabel });
}

function byClass(element: Element, suffix: string): boolean {
  return element.className.includes(suffix);
}

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }
});

describe('emergency panel visual contract', () => {
  it('keeps the closed panel out of the accessibility tree', async () => {
    const { controller } = setup();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      document.querySelector('[class*="emergency-panel--hidden"]'),
    ).not.toBeNull();

    await open(controller);

    expect(
      document.querySelector('[class*="emergency-panel--hidden"]'),
    ).toBeNull();
  });

  it('renders the bp BEM shell and idle section', async () => {
    const { controller } = setup();
    const dialog = await open(controller);

    expect(byClass(dialog, 'emergency-panel')).toBe(true);
    expect(dialog).toHaveAttribute('data-de-emergency-surface', 'panel');
    expect(
      dialog.querySelector('[class*="emergency-panel__header"]'),
    ).toBeNull();

    const prompt = dialog.querySelector(
      '[class*="emergency-panel__prompt-region"]',
    );

    if (!prompt) {
      throw new Error('Expected the primary prompt region to be rendered.');
    }

    expect(byClass(prompt, 'emergency-panel__prompt-region--idle')).toBe(true);

    const closeButton = screen.getByRole('button', { name: copy.close });

    expect(prompt.contains(closeButton)).toBe(true);
    expect(
      screen.queryByRole('button', { name: copy.back }),
    ).not.toBeInTheDocument();
    expect(
      dialog.querySelector('[class*="emergency-panel__sr-only"]'),
    ).toHaveTextContent(copy.panelLabel);
    expect(dialog).toHaveAccessibleName(copy.panelLabel);
    expect(
      dialog.querySelector('[class*="emergency-panel__divider"]'),
    ).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toHaveTextContent(copy.question);
    expect(
      dialog.querySelector('[class*="sos-img__container"]'),
    ).not.toBeNull();
    const footer = dialog.querySelector('[class*="emergency-panel__footer"]');

    if (!footer) {
      throw new Error('Expected the primary footer to be rendered.');
    }

    expect(byClass(footer, 'emergency-panel__footer--square')).toBe(true);
    expect(
      dialog.querySelector('[class*="emergency-panel__button--emergency"]'),
    ).not.toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__button--simulation"]'),
    ).not.toBeNull();
    expect(
      screen.getByRole('button', { name: copy.emergencyAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.testAria }),
    ).toBeInTheDocument();
  });

  it('restores the default header when an emergency is active', async () => {
    const { controller } = setup();
    const dialog = await open(controller);

    await act(async () => {
      await controller.client.activate();
    });

    const header = dialog.querySelector('[class*="emergency-panel__header"]');

    if (!header) {
      throw new Error('Expected the primary header to be rendered.');
    }

    expect(
      dialog.querySelector('[class*="emergency-panel__prompt-region--idle"]'),
    ).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__sr-only"]'),
    ).toBeNull();
    expect(
      screen.getByRole('heading', { level: 2, name: copy.panelLabel }),
    ).toBeInTheDocument();
    const footer = dialog.querySelector('[class*="emergency-panel__footer"]');

    if (!footer) {
      throw new Error('Expected the primary footer to be rendered.');
    }

    expect(byClass(footer, 'emergency-panel__footer--square')).toBe(false);
  });

  it('restores the default header when feedback is visible', async () => {
    const controller = createTestController({
      geolocation: {
        getCurrentPosition: async () => {
          throw Object.assign(new Error('denied'), {
            emergencyError: createEmergencyError(
              'geolocation_denied',
              'Permission denied.',
            ),
          });
        },
      },
    });
    setup(controller);
    const dialog = await open(controller);

    await act(async () => {
      await controller.client.activate();
    });

    const header = dialog.querySelector('[class*="emergency-panel__header"]');

    if (!header) {
      throw new Error('Expected the primary header to be rendered.');
    }

    expect(
      dialog.querySelector('[class*="emergency-panel__sr-only"]'),
    ).toBeNull();
  });

  it('closes the primary screen with Escape and the header button', async () => {
    const user = userEvent.setup();
    const { controller } = setup();
    await open(controller);

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() =>
      expect(
        document.querySelector('[class*="emergency-panel--hidden"]'),
      ).not.toBeNull(),
    );
    expect(controller.client.getState().panelOpen).toBe(false);

    await open(controller);
    await user.click(screen.getByRole('button', { name: copy.close }));
    expect(controller.client.getState().panelOpen).toBe(false);
  });

  it('wraps keyboard focus inside the dialog', async () => {
    const { controller } = setup();
    const dialog = await open(controller);
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>('button:not([disabled])'),
    );
    const first = focusable[0];
    const last = focusable.at(-1);

    expect(first).toBeDefined();
    expect(last).toBeDefined();
    last?.focus();
    fireEvent.keyDown(document, { key: 'Tab' });

    expect(document.activeElement).toBe(first);
  });

  it('renders the status table with responder cells', async () => {
    const { controller } = setup();

    await act(async () => {
      await controller.client.activate();
    });

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText(copy.statusTitle)).toBeInTheDocument();
    expect(screen.getByText(copy.responderColumn)).toBeInTheDocument();
    expect(screen.getByText(copy.sentColumn)).toBeInTheDocument();
    expect(screen.getByText(copy.deliveredColumn)).toBeInTheDocument();
    expect(screen.getByText(copy.readColumn)).toBeInTheDocument();
    expect(
      document.querySelector('[class*="emergency-status__row-container"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[class*="status-icon--checked"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[class*="status-icon--unchecked"]'),
    ).not.toBeNull();
    expect(screen.getAllByText(/\d{1,2}:\d{2}(am|pm)/).length).toBeGreaterThan(
      0,
    );
  });

  it('models a failed responder with the sent alert', async () => {
    const failed: ResponderPayload = {
      ...responders[0]!,
      failed: true,
      delivered: false,
      read: false,
      sent_at: null,
      delivered_at: null,
      read_at: null,
      last_messages: [],
    };
    const bff = createFakeBff({
      activate: vi.fn(async () => ({
        emergency_id: 'emg-1',
        simulated: false,
        responders: [failed, responders[1]!],
        failures: [],
        partial_failure: false,
        total_failure: false,
      })),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.activate();
    });

    const row = document.querySelector<HTMLElement>(
      '[data-responder-id="573001234567"]',
    );

    if (!row) {
      throw new Error('Expected the failed responder row to be rendered.');
    }

    expect(row.querySelector('[class*="status-icon--failed"]')).not.toBeNull();
  });

  it('requires confirmation before aborting and shows feedback', async () => {
    const user = userEvent.setup();
    const { controller } = setup();

    await act(async () => {
      await controller.client.activate();
    });

    const dialog = screen.getByRole('dialog', { name: copy.panelLabel });

    await user.click(screen.getByRole('button', { name: copy.abort }));

    const confirmation = screen.getByRole('dialog', {
      name: copy.abortConfirmTitle,
    });
    expect(confirmation).toHaveTextContent(copy.abortConfirmText);
    expect(controller.bff.abort).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: copy.abortConfirm }));

    expect(await screen.findByText(copy.abortSuccessTitle)).toBeInTheDocument();
    expect(controller.bff.abort).toHaveBeenCalledWith('emg-1');
    expect(dialog.querySelector('[class*="sos-img__container"]')).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: copy.emergencyAria }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.testAria })).toBeDisabled();
  });

  it('shows a pending state in the abort confirmation while aborting', async () => {
    const user = userEvent.setup();
    let resolveAbort: ((value: AbortResponse) => void) | null = null;
    const bff = createFakeBff({
      abort: vi.fn(
        () =>
          new Promise<AbortResponse>((resolve) => {
            resolveAbort = resolve;
          }),
      ),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.activate();
    });

    await user.click(screen.getByRole('button', { name: copy.abort }));
    await user.click(screen.getByRole('button', { name: copy.abortConfirm }));

    const confirmation = screen.getByRole('dialog', {
      name: copy.abortConfirmTitle,
    });
    const confirmButton = screen.getByRole('button', {
      name: copy.abortConfirm,
    });

    await waitFor(() =>
      expect(controller.client.getState().phase.kind).toBe('aborting'),
    );

    expect(confirmation).toHaveAttribute('aria-busy', 'true');
    expect(confirmButton).toBeDisabled();
    expect(confirmButton).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByRole('button', { name: copy.abortCancel }),
    ).toBeDisabled();
    expect(
      confirmation.querySelector('[class*="emergency-confirmation__spinner"]'),
    ).not.toBeNull();

    await user.click(confirmButton);
    expect(bff.abort).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveAbort?.({
        emergency_id: 'emg-1',
        deleted: true,
        simulated: false,
        responders,
        failures: [],
        partial_failure: false,
        total_failure: false,
      });
    });

    expect(await screen.findByText(copy.abortSuccessTitle)).toBeInTheDocument();
  });

  it('disables the abort action while abort feedback is displayed', async () => {
    const user = userEvent.setup();
    const bff = createFakeBff({
      abort: vi.fn(async () => {
        throw createEmergencyError('upstream_error', 'Abort failed.');
      }),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.activate();
    });

    const dialog = screen.getByRole('dialog', { name: copy.panelLabel });

    await user.click(screen.getByRole('button', { name: copy.abort }));
    await user.click(screen.getByRole('button', { name: copy.abortConfirm }));

    expect(await screen.findByText(copy.abortErrorText)).toBeInTheDocument();
    expect(dialog.querySelector('[class*="sos-img__container"]')).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-status__panel"]'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: copy.abort })).toBeDisabled();

    await user.click(
      screen.getByRole('button', { name: copy.feedbackDismiss }),
    );

    expect(
      dialog.querySelector('[class*="emergency-status__panel"]'),
    ).not.toBeNull();
  });

  it('requires confirmation before simulating and shows the result', async () => {
    const user = userEvent.setup();
    const { controller } = setup();
    const dialog = await open(controller);

    await user.click(screen.getByRole('button', { name: copy.testAria }));
    expect(
      screen.getByRole('dialog', { name: copy.simulateConfirmTitle }),
    ).toBeInTheDocument();
    expect(controller.bff.simulacrum).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: copy.simulateConfirm }),
    );

    expect(
      await screen.findByText(copy.simulateSuccessTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.simulateSuccessText)).toBeInTheDocument();
    expect(controller.bff.simulacrum).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('[class*="sos-img__container"]')).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: copy.emergencyAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.testAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.emergencyAria }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.testAria })).toBeDisabled();

    await user.click(
      screen.getByRole('button', { name: copy.feedbackDismiss }),
    );

    expect(
      dialog.querySelector('[class*="sos-img__container"]'),
    ).not.toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toHaveTextContent(copy.question);
    expect(
      screen.getByRole('button', { name: copy.emergencyAria }),
    ).not.toBeDisabled();
    expect(
      screen.getByRole('button', { name: copy.testAria }),
    ).not.toBeDisabled();
  });

  it('shows a pending state in the simulation confirmation while simulating', async () => {
    const user = userEvent.setup();
    let resolveSimulation: ((value: EmergencyResultPayload) => void) | null =
      null;
    const bff = createFakeBff({
      simulacrum: vi.fn(
        () =>
          new Promise<EmergencyResultPayload>((resolve) => {
            resolveSimulation = resolve;
          }),
      ),
    });
    const { controller } = setup(createTestController({ bff }));

    await open(controller);

    await user.click(screen.getByRole('button', { name: copy.testAria }));
    await user.click(
      screen.getByRole('button', { name: copy.simulateConfirm }),
    );

    const confirmation = screen.getByRole('dialog', {
      name: copy.simulateConfirmTitle,
    });
    const confirmButton = screen.getByRole('button', {
      name: copy.simulateConfirm,
    });

    await waitFor(() =>
      expect(controller.client.getState().phase.kind).toBe('simulating'),
    );

    expect(confirmation).toHaveAttribute('aria-busy', 'true');
    expect(confirmButton).toBeDisabled();
    expect(confirmButton).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByRole('button', { name: copy.simulateCancel }),
    ).toBeDisabled();
    expect(
      confirmation.querySelector('[class*="emergency-confirmation__spinner"]'),
    ).not.toBeNull();

    await user.click(confirmButton);
    expect(bff.simulacrum).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSimulation?.({
        emergency_id: null,
        simulated: true,
        responders,
        failures: [],
        partial_failure: false,
        total_failure: false,
      });
    });

    expect(
      await screen.findByText(copy.simulateSuccessTitle),
    ).toBeInTheDocument();
  });

  it('shows the simulation error surface', async () => {
    const user = userEvent.setup();
    const bff = createFakeBff({
      simulacrum: vi.fn(async () => {
        throw createEmergencyError('upstream_error', 'Simulation failed.');
      }),
    });
    const { controller } = setup(createTestController({ bff }));
    await open(controller);

    await user.click(screen.getByRole('button', { name: copy.testAria }));
    await user.click(
      screen.getByRole('button', { name: copy.simulateConfirm }),
    );

    expect(await screen.findByText(copy.simulateErrorText)).toBeInTheDocument();
    expect(
      document.querySelector('[class*="emergency-error-message"]'),
    ).not.toBeNull();
  });

  it('dismisses a failed simulation without re-showing the error surface', async () => {
    const user = userEvent.setup();
    const bff = createFakeBff({
      simulacrum: vi.fn(async () => {
        throw createEmergencyError('upstream_error', 'Simulation failed.');
      }),
    });
    const { controller } = setup(createTestController({ bff }));
    await open(controller);

    await user.click(screen.getByRole('button', { name: copy.testAria }));
    await user.click(
      screen.getByRole('button', { name: copy.simulateConfirm }),
    );
    await screen.findByText(copy.simulateErrorText);

    await user.click(
      screen.getByRole('button', { name: copy.feedbackDismiss }),
    );

    expect(screen.queryByText(copy.simulateErrorText)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: copy.retry }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('announces an existing emergency and opens it from the overlay', async () => {
    const user = userEvent.setup();
    const bff = createFakeBff({
      current: vi.fn(async () => ({
        active: true,
        emergency: activeEmergency,
      })),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.resume();
    });

    expect(await screen.findByText(copy.resumeTitle)).toBeInTheDocument();
    const overlay = document.querySelector(
      '[class*="emergency-resume-notification-overlay"]',
    );

    expect(overlay).not.toBeNull();
    expect(overlay).toHaveAttribute('data-de-emergency-surface', 'resume');

    await user.click(screen.getByRole('button', { name: copy.resumeAction }));

    expect(
      screen.getByRole('dialog', { name: copy.panelLabel }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.statusTitle)).toBeInTheDocument();
  });

  it('renders geolocation feedback instead of a fallback card', async () => {
    const controller = createTestController({
      geolocation: {
        getCurrentPosition: async () => {
          throw Object.assign(new Error('denied'), {
            emergencyError: createEmergencyError(
              'geolocation_denied',
              'Permission denied.',
            ),
          });
        },
      },
    });
    setup(controller);

    await act(async () => {
      await controller.client.activate();
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      copy.geolocationDeniedTitle,
    );
    expect(screen.getByText(copy.geolocationDeniedText)).toBeInTheDocument();
    expect(document.querySelector('[class*="emergency-fallback"]')).toBeNull();
    expect(controller.bff.activate).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.activeBanner)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: copy.feedbackDismiss }),
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders activation failures as transient feedback', async () => {
    const bff = createFakeBff({
      activate: vi.fn(async () => {
        throw createEmergencyError(
          'whatsapp_delivery_failed',
          'No message could be sent.',
        );
      }),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.activate();
    });

    const dialog = screen.getByRole('dialog', { name: copy.panelLabel });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      copy.activationWhatsappTitle,
    );
    expect(screen.getByText(copy.activationWhatsappText)).toBeInTheDocument();
    expect(dialog.querySelector('[class*="sos-img__container"]')).toBeNull();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: copy.retry }),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: copy.feedbackDismiss }),
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      dialog.querySelector('[class*="emergency-panel__body-title"]'),
    ).toHaveTextContent(copy.question);
  });

  it('shows the error surface with a retry action', async () => {
    const bff = createFakeBff({
      session: vi.fn(async () => {
        throw createEmergencyError('inactive_code', 'The code is inactive.');
      }),
    });
    const { controller } = setup(createTestController({ bff }));

    await act(async () => {
      await controller.client.ensureSession();
      controller.client.open();
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      copy.errorInactiveCodeTitle,
    );
    expect(screen.getByText(copy.errorInactiveCodeText)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: copy.retry }),
    ).toBeInTheDocument();
    expect(
      document.querySelector('[class*="emergency-error-message__container"]'),
    ).not.toBeNull();
  });
});
