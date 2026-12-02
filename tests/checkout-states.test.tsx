import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckoutResultPayload } from '@/core/bff-types';
import { createEmergencyError } from '@/core/errors';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { createFakeBff, createTestController } from '@/test/fakes';
import {
  fillConfirmation,
  goToConfirmation,
  openCheckout,
  type TestController,
} from '@tests/checkout-flow';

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
    await goToConfirmation(user);

    expect(screen.getByLabelText(checkoutCopy.bank)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.payerPhone)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.paidAt)).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toBeInTheDocument();
    expect(screen.queryByText('El pagador es el comprador')).toBeNull();
    expect(screen.queryByText('Documento del pagador')).toBeNull();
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
    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(
      await screen.findByText(checkoutCopy.processingTitle),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull();

    resolveSubmit?.();

    await waitFor(() =>
      expect(screen.queryByText(checkoutCopy.processingTitle)).toBeNull(),
    );
  });

  it('shows the success next steps and returns to the primary screen', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    const refreshCredits = vi.spyOn(controller.client, 'refreshCredits');

    await goToConfirmation(user);
    await fillConfirmation(user);
    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(
      await screen.findByText(checkoutCopy.successTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.successInvoice)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.successSupport)).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(
      await screen.findByText(checkoutCopy.refusedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText('Paso 4 de 4')).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(
      await screen.findByText(checkoutCopy.conflictTitle),
    ).toBeInTheDocument();
    expect(screen.getByText('Paso 4 de 4')).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Confirmar pago' }));

    expect(
      await screen.findByText(checkoutCopy.unavailableTitle),
    ).toBeInTheDocument();
    expect(screen.getByText('Paso 4 de 4')).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.reference)).toHaveValue(
      '12345678',
    );
  });
});
