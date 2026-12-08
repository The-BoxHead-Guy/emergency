import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import {
  fillBilling,
  goToBilling,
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

describe('checkout wizard', () => {
  it('walks through the four steps and keeps values when going back', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);

    expect(screen.getByText(/^Paso 1/)).toBeInTheDocument();
    expect(screen.getByText('Verifica tu pedido')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'PAQUETE 1' }),
    ).toBeInTheDocument();

    await goToBilling(user);
    await user.type(screen.getByLabelText(checkoutCopy.name), 'Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Volver' }));
    await screen.findByText(/^Paso 1/);

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText(/^Paso 2/);
    expect(screen.getByText('Datos de Facturación')).toBeInTheDocument();
    expect(screen.getByLabelText(checkoutCopy.name)).toHaveValue('Ana Pérez');

    await fillBilling(user);
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText(/^Paso 3/);
    expect(screen.getByText('Realiza el pago')).toBeInTheDocument();
  });

  it('blocks the billing step until every field is valid', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToBilling(user);

    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

    await fillBilling(user);

    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
  });

  it('validates on blur and clears the error once the value is valid', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToBilling(user);

    const email = screen.getByLabelText(checkoutCopy.email);

    await user.type(email, 'bad');
    await user.click(screen.getByLabelText(checkoutCopy.name));

    expect(
      screen.getByText('Escribe un correo electrónico válido.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(checkoutCopy.email), {
      target: { value: 'ana@example.com' },
    });

    await waitFor(() =>
      expect(
        screen.queryByText('Escribe un correo electrónico válido.'),
      ).toBeNull(),
    );
    expect(screen.queryByText('Dato válido')).toBeNull();
    expect(screen.getByLabelText(checkoutCopy.email)).toHaveClass(
      /emergency-field__control--valid/,
    );
  });

  it('does not pull focus while the user moves between fields', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToBilling(user);

    const name = screen.getByLabelText(checkoutCopy.name);
    const email = screen.getByLabelText(checkoutCopy.email);

    await user.click(name);
    await user.click(email);

    expect(
      screen.getByText('Escribe tu nombre y apellido.'),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(email);
  });
});
