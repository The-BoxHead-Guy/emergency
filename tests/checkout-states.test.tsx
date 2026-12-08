import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckoutResultPayload } from '@/core/bff-types';
import { createEmergencyError } from '@/core/errors';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { ProcessingOverlay } from '@/react/screens/checkout/ProcessingOverlay';
import { todayIsoDate } from '@/react/screens/checkout/validation';
import { SuccessNextSteps } from '@/react/screens/checkout/SuccessNextSteps';
import { createFakeBff, createTestController } from '@/test/fakes';
import {
  fillConfirmation,
  goToConfirmation,
  goToDestination,
  openCheckout,
  type TestController,
} from '@tests/checkout-flow';

const verifiedResult: CheckoutResultPayload = {
  purchase_id: 'purchase-1',
  status: 'verified',
  reason: null,
  retryable: false,
  expected_amount: null,
  credits: { alerts: 100, target_code: 'DABC12' },
};

const pendingResult: CheckoutResultPayload = {
  ...verifiedResult,
  status: 'pending',
  credits: null,
};

function renderSuccess() {
  return render(<SuccessNextSteps onDone={() => undefined} />);
}

const mounted: TestController[] = [];

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }

  cleanup();
});

describe('checkout confirmation and final states', () => {
  it('collects only origin bank, origin phone, date and reference', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToConfirmation(user, 'bank_transfer');

    expect(screen.getByLabelText(checkoutCopy.bank)).toBeInTheDocument();
    expect(screen.queryByLabelText(checkoutCopy.payerPhone)).toBeNull();
    expect(screen.getByLabelText(checkoutCopy.paidAt)).toHaveValue(
      todayIsoDate(),
    );
    expect(screen.getByLabelText(checkoutCopy.reference)).toBeInTheDocument();
    expect(screen.queryByText('El pagador es el comprador')).toBeNull();
    expect(screen.queryByText('Documento del pagador')).toBeNull();
  });

  it('asks for the origin phone only for mobile payment', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToDestination(user);
    await user.click(
      screen.getByRole('radio', { name: checkoutCopy.mobilePayment }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'He realizado el pago' }),
      ).toBeEnabled(),
    );
    await user.click(
      screen.getByRole('button', { name: 'He realizado el pago' }),
    );
    await screen.findByText(/^Paso 4/);

    expect(screen.getByLabelText(checkoutCopy.payerPhone)).toBeInTheDocument();
  });

  it('shows the processing overlay and disables the wizard in flight', async () => {
    let resolveSubmit: (() => void) | undefined;
    const bff = createFakeBff({
      submitCheckout: vi.fn(
        () =>
          new Promise<CheckoutResultPayload>((resolve) => {
            resolveSubmit = () =>
              resolve({
                purchase_id: 'purchase-1',
                status: 'verified',
                reason: null,
                retryable: false,
                expected_amount: null,
                credits: { alerts: 100, target_code: 'DABC12' },
              });
          }),
      ),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.processingTitle),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull();
    expect(
      screen.getByRole('button', { name: checkoutCopy.submitting }),
    ).toHaveAttribute('aria-busy', 'true');

    resolveSubmit?.();

    await waitFor(() =>
      expect(screen.queryByText(checkoutCopy.processingTitle)).toBeNull(),
    );
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('does not keep the blocking overlay after a non-verified POST', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => pendingResult),
      fetchCheckoutStatus: vi.fn(async () => ({
        purchase_id: 'purchase-1',
        status: 'verified',
        billing: { status: 'succeeded', attempts: 1, finished_at: null },
        stages: {
          recharge: { status: 'pending', attempts: 1, finished_at: null },
        },
        credits: null,
      })),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.pendingTitle),
    ).toBeInTheDocument();
    expect(screen.queryByText(checkoutCopy.processingTitle)).toBeNull();
    expect(screen.queryByText(checkoutCopy.verifyingPaymentTitle)).toBeNull();
  });

  it('shows the success next steps and returns to the primary screen', async () => {
    const { controller, user } = await openCheckout();
    mounted.push(controller);
    const refreshCredits = vi.spyOn(controller.client, 'refreshCredits');

    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.successTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.successInvoice)).toBeInTheDocument();
    expect(
      screen.getByText(checkoutCopy.successAccreditationEmail),
    ).toBeInTheDocument();
    expect(
      screen.getByText(checkoutCopy.successNeverAlone),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: checkoutCopy.understood }),
    );

    await waitFor(() =>
      expect(document.querySelector('[data-screen="primary"]')).not.toBeNull(),
    );
    expect(refreshCredits).toHaveBeenCalled();
  });

  it('keeps the entered values and the wizard when the payment is refused', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => {
        throw createEmergencyError('payment_mismatch', 'No match', {
          status: 422,
        });
      }),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.refusedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Paso 4/)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toHaveValue(
      '12345678',
    );
  });

  it('keeps the entered values when the reference is already claimed', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => {
        throw createEmergencyError('payment_already_claimed', 'Claimed', {
          status: 409,
        });
      }),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.conflictTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Paso 4/)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toHaveValue(
      '12345678',
    );
  });

  it('keeps the entered values when the pack becomes unavailable', async () => {
    const bff = createFakeBff({
      submitCheckout: vi.fn(async () => {
        throw createEmergencyError('checkout_not_available', 'Disabled', {
          status: 503,
        });
      }),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: checkoutCopy.submit }));

    expect(
      await screen.findByText(checkoutCopy.unavailableTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Paso 4/)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toHaveValue(
      '12345678',
    );
  });
});

describe('checkout processing overlay copy', () => {
  it('switches to the verifying copy after the slow threshold', () => {
    vi.useFakeTimers();

    try {
      render(<ProcessingOverlay slowAfterMs={50} />);

      expect(
        screen.getByText(checkoutCopy.processingTitle),
      ).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(60);
      });

      expect(
        screen.getByText(checkoutCopy.verifyingPaymentTitle),
      ).toBeInTheDocument();
      expect(screen.queryByText(checkoutCopy.processingTitle)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('checkout success surface', () => {
  it('does not offer a close or return-later action on the success surface', () => {
    renderSuccess();

    expect(
      screen.queryByRole('button', { name: /volver|cerrar|regresar/i }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: checkoutCopy.understood }),
    ).toBeInTheDocument();
  });

  it('focuses the success heading after the purchase is confirmed', () => {
    renderSuccess();

    const heading = screen.getByRole('heading', {
      name: checkoutCopy.successTitle,
    });

    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(heading);
  });
});
