import { expect } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { copy } from '@/core/copy';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { primaryCopy } from '@/react/screens/primary/copy';
import { pricingCopy } from '@/react/screens/pricing/copy';
import { createTestController } from '@/test/fakes';
import { renderEmergency } from '@tests/render';

export type TestController = ReturnType<typeof createTestController>;

export async function mountPanel(controller: TestController): Promise<void> {
  renderEmergency(controller);

  await act(async () => {
    await controller.client.resume();
    controller.client.open();
  });
}

export async function openCheckout(
  controller: TestController = createTestController(),
): Promise<{
  controller: TestController;
  user: ReturnType<typeof userEvent.setup>;
}> {
  const user = userEvent.setup();

  await mountPanel(controller);
  await user.click(screen.getByRole('button', { name: primaryCopy.recharge }));
  await screen.findByText('PAQUETE 1');

  const select = screen.getAllByRole('button', { name: pricingCopy.choose })[0];

  if (select === undefined) {
    throw new Error('No pack selection button rendered.');
  }

  await user.click(select);
  await screen.findByText(/^Paso 1/);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled(),
  );

  return { controller, user };
}

export async function fillBilling(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.type(screen.getByLabelText(checkoutCopy.name), 'Ana Pérez');
  await user.type(
    screen.getByLabelText(checkoutCopy.documentNumber),
    '12345678',
  );
  await user.type(screen.getByLabelText(checkoutCopy.email), 'ana@example.com');
  await user.type(screen.getByLabelText(checkoutCopy.phone), '584121234567');
  await user.type(
    screen.getByLabelText(checkoutCopy.billingAddress),
    'Av. Principal, Caracas',
  );
}

export async function goToBilling(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Siguiente' }));
  await screen.findByText(/^Paso 2/);
}

export async function goToDestination(
  user: ReturnType<typeof userEvent.setup>,
  rail: 'mobile_payment' | 'bank_transfer' = 'mobile_payment',
): Promise<void> {
  await goToBilling(user);
  await fillBilling(user);
  await user.click(screen.getByRole('button', { name: 'Siguiente' }));
  await screen.findByText(/^Paso 3/);

  if (rail !== 'mobile_payment') {
    await user.click(
      screen.getByRole('radio', { name: checkoutCopy.transfer }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: checkoutCopy.transfer }),
      ).toBeChecked(),
    );
  }
}

export async function goToConfirmation(
  user: ReturnType<typeof userEvent.setup>,
  rail: 'mobile_payment' | 'bank_transfer' = 'mobile_payment',
): Promise<void> {
  await goToDestination(user, rail);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'He realizado el pago' }),
    ).toBeEnabled(),
  );
  await user.click(
    screen.getByRole('button', { name: 'He realizado el pago' }),
  );
  await screen.findByText(/^Paso 4/);
}

export async function fillConfirmation(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.selectOptions(screen.getByLabelText(checkoutCopy.bank), '0105');
  await user.type(screen.getByLabelText(checkoutCopy.reference), '12345678');

  const payerPhone = screen.queryByLabelText(checkoutCopy.payerPhone);

  if (payerPhone !== null) {
    await user.type(payerPhone, '584121234567');
  }
}

export function panelDialog(): HTMLElement {
  return screen.getByRole('dialog', { name: copy.panelLabel });
}

export { act, screen, waitFor, userEvent };
