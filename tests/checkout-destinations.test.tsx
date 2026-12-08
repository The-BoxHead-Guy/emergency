import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckoutDestination } from '@/core/types';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { PaymentDestinations } from '@/react/screens/checkout/PaymentDestinations';
import { createFakeBff, createTestController } from '@/test/fakes';
import {
  fillBilling,
  goToBilling,
  goToDestination,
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

function multiBankController(): TestController {
  return createTestController({
    bff: createFakeBff({
      paymentDestinations: vi.fn(
        async (query: { rail?: string; bank?: string } = {}) => ({
          destinations:
            query.rail === 'mobile_payment'
              ? [
                  {
                    id: 1,
                    rail: 'mobile_payment',
                    label: 'Pago móvil',
                    bank_code: '0105',
                    bank_name: 'Mercantil',
                    beneficiary: 'DataEmergencia C.A.',
                    rif: 'J-12345678-9',
                    details: { phone: '04141234567' },
                    qr_url: 'https://example.test/qr.webp',
                    is_active: true,
                    updated_at: null,
                  },
                  {
                    id: 2,
                    rail: 'mobile_payment',
                    label: 'Pago móvil',
                    bank_code: '0134',
                    bank_name: 'Banesco',
                    beneficiary: 'DataEmergencia C.A.',
                    rif: 'J-12345678-9',
                    details: { phone: '04241234567' },
                    qr_url: null,
                    is_active: true,
                    updated_at: null,
                  },
                ].filter(
                  (destination) =>
                    query.bank === undefined ||
                    destination.bank_code === query.bank,
                )
              : [
                  {
                    id: 3,
                    rail: 'bank_transfer',
                    label: 'Transferencia',
                    bank_code: '0105',
                    bank_name: 'Mercantil',
                    beneficiary: 'DataEmergencia C.A.',
                    rif: 'J-12345678-9',
                    details: {
                      account_type: 'corriente',
                      account_number: '01050123456789012345',
                      account_email: 'pagos@dataemergencia.com',
                    },
                    qr_url: null,
                    is_active: true,
                    updated_at: null,
                  },
                ],
        }),
      ),
    }),
  });
}

describe('payment destinations step', () => {
  it('renders transfer instructions with the quote total', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToDestination(user, 'bank_transfer');

    await screen.findByText('01050123456789012345');
    expect(screen.getAllByText('Bs. 6.470,00')).toHaveLength(2);
    expect(screen.getByText(checkoutCopy.beneficiary)).toBeInTheDocument();
    expect(screen.getByText('J-123456789')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Transfiere exactamente Bs. 6.470,00 — es un monto entero, sin decimales.',
    );
  });

  it('copies sanitized transfer values without the account type', async () => {
    const { controller, user } = await openCheckout();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');

    mounted.push(controller);
    await goToDestination(user, 'bank_transfer');
    await screen.findByText('01050123456789012345');

    await user.click(
      screen.getByRole('button', { name: checkoutCopy.copyAll }),
    );

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        'Banco Mercantil (0105)\n' +
          'DataEmergencia C.A.\n' +
          'J-123456789\n' +
          '01050123456789012345\n' +
          'pagos@dataemergencia.com\n' +
          '6.470,00',
      ),
    );
    expect(writeText).not.toHaveBeenCalledWith(
      expect.stringContaining('corriente'),
    );
  });

  it('switches rails and copies the displayed field values', async () => {
    const { controller, user } = await openCheckout();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');

    mounted.push(controller);
    await goToDestination(user, 'bank_transfer');
    await screen.findByText('01050123456789012345');

    await user.click(
      screen.getByRole('radio', { name: checkoutCopy.mobilePayment }),
    );
    await screen.findByText('0414 1234567');

    await user.click(
      screen.getByRole('button', {
        name: `${checkoutCopy.copy} ${checkoutCopy.destinationPhone}`,
      }),
    );

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('0414 1234567'));

    await user.click(
      screen.getByRole('button', { name: checkoutCopy.copyAll }),
    );

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        'Banco Mercantil (0105)\n' +
          '04141234567\n' +
          'J-123456789\n' +
          'DataEmergencia C.A.\n' +
          '6.470,00',
      ),
    );

    expect(
      await screen.findByRole('button', { name: checkoutCopy.copyAllDone }),
    ).toBeInTheDocument();
  });

  it('prefetches destinations in billing and loads each rail once', async () => {
    const controller = multiBankController();

    const { user } = await openCheckout(controller);

    mounted.push(controller);
    await goToBilling(user);

    await waitFor(() =>
      expect(controller.bff.paymentDestinations).toHaveBeenCalledTimes(1),
    );
    expect(controller.bff.paymentDestinations).toHaveBeenCalledWith({
      rail: 'mobile_payment',
      bank: undefined,
    });

    await fillBilling(user);
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText(/^Paso 3/);

    expect(controller.bff.paymentDestinations).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getByRole('radio', { name: checkoutCopy.transfer }),
    );
    await screen.findByText('01050123456789012345');

    expect(controller.bff.paymentDestinations).toHaveBeenCalledTimes(2);
  });

  it('offers a destination bank selector when several banks exist', async () => {
    const { controller, user } = await openCheckout(multiBankController());

    mounted.push(controller);
    await goToDestination(user);
    await user.click(
      screen.getByRole('radio', { name: checkoutCopy.mobilePayment }),
    );

    const select = await screen.findByLabelText(checkoutCopy.destinationBank);

    expect(select).toHaveValue('0105');
    expect(screen.getByRole('option', { name: 'Banesco' })).toBeInTheDocument();
    const callsBefore = controller.bff.paymentDestinations.mock.calls.length;

    await user.selectOptions(select, '0134');
    await screen.findByText('0424 1234567');

    expect(controller.bff.paymentDestinations).toHaveBeenCalledTimes(
      callsBefore,
    );
  });

  it('disables the step when the rail has no destination', async () => {
    const bff = createFakeBff({
      paymentDestinations: vi.fn(async () => ({ destinations: [] })),
    });
    const { controller, user } = await openCheckout(
      createTestController({ bff }),
    );

    mounted.push(controller);
    await goToDestination(user);

    expect(
      await screen.findByText(checkoutCopy.destinationEmpty),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'He realizado el pago' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('radio', { name: checkoutCopy.mobilePayment }),
    ).toBeDisabled();
    expect(bff.paymentDestinations).toHaveBeenCalledWith(
      expect.objectContaining({ rail: 'mobile_payment' }),
    );
  });

  it('uses the BFF label for the selected rail', () => {
    render(
      <PaymentDestinations
        method="mobile_payment"
        destinations={[
          {
            id: 1,
            rail: 'mobile_payment',
            label: 'Pago móvil BFF',
            bankCode: '0105',
            bankName: 'Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: { phone: '04141234567' },
            qrUrl: null,
            isActive: true,
            updatedAt: null,
          },
        ]}
        status="ready"
        unavailableRails={new Set()}
        bankOptions={[]}
        selectedBank=""
        amount="6470.00"
        locale="es"
        disabled={false}
        onSelectMethod={vi.fn()}
        onSelectBank={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Pago móvil BFF' })).toBeChecked();
  });

  it('hides the danger note until destinations are ready', () => {
    const view = render(
      <PaymentDestinations
        method="bank_transfer"
        destinations={[
          {
            id: 1,
            rail: 'bank_transfer',
            label: 'Transferencia',
            bankCode: '0105',
            bankName: 'Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: {
              accountType: 'corriente',
              accountNumber: '01050123456789012345',
              accountEmail: 'pagos@dataemergencia.com',
            },
            qrUrl: null,
            isActive: true,
            updatedAt: null,
          },
        ]}
        status="loading"
        unavailableRails={new Set()}
        bankOptions={[]}
        selectedBank=""
        amount="6470.00"
        locale="es"
        disabled={false}
        onSelectMethod={vi.fn()}
        onSelectBank={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(
      screen.queryByText(/Transfiere exactamente/),
    ).not.toBeInTheDocument();

    view.rerender(
      <PaymentDestinations
        method="bank_transfer"
        destinations={[
          {
            id: 1,
            rail: 'bank_transfer',
            label: 'Transferencia',
            bankCode: '0105',
            bankName: 'Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: {
              accountType: 'corriente',
              accountNumber: '01050123456789012345',
              accountEmail: 'pagos@dataemergencia.com',
            },
            qrUrl: null,
            isActive: true,
            updatedAt: null,
          },
        ]}
        status="ready"
        unavailableRails={new Set()}
        bankOptions={[]}
        selectedBank=""
        amount="6470.00"
        locale="es"
        disabled={false}
        onSelectMethod={vi.fn()}
        onSelectBank={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('note')).toHaveTextContent(
      'Transfiere exactamente Bs. 6.470,00 — es un monto entero, sin decimales.',
    );
    expect(screen.getByText('Bs. 6.470,00', { selector: 'span' })).toHaveClass(
      /emergency-checkout__row-value--amount/,
    );
    expect(screen.getByText('Pago')).toBeInTheDocument();
    expect(screen.getByText('Móvil')).toBeInTheDocument();
    expect(screen.getByText('Transferencia')).toBeInTheDocument();
  });

  // Allow more time for 150 full renders.
  it('renders 150 generated destinations and copies each displayed value', () => {
    const writeText = vi.fn(async () => undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      'clipboard',
    );

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const noop = () => undefined;
    let copied = 0;

    for (let index = 0; index < 150; index += 1) {
      const rail: CheckoutDestination['rail'] =
        index % 2 === 0 ? 'mobile_payment' : 'bank_transfer';
      const suffix = String(index).padStart(4, '0');
      const base = {
        id: index,
        label: rail === 'mobile_payment' ? 'Pago móvil' : 'Transferencia',
        bankCode: index % 3 === 0 ? '0105' : '0134',
        bankName: index % 3 === 0 ? 'Mercantil' : 'Banesco',
        beneficiary: `DataEmergencia ${suffix}`,
        rif: 'J-12345678-9',
        qrUrl: index % 5 === 0 ? 'https://example.test/qr.webp' : null,
        isActive: true,
        updatedAt: null,
      };
      const destination: CheckoutDestination =
        rail === 'mobile_payment'
          ? {
              ...base,
              rail: 'mobile_payment',
              details: { phone: `0414${String(index).padStart(7, '0')}` },
            }
          : {
              ...base,
              rail: 'bank_transfer',
              details: {
                accountType: 'corriente',
                accountNumber: `01050123${suffix}`,
                accountEmail: `pagos${suffix}@dataemergencia.com`,
              },
            };

      const view = render(
        <PaymentDestinations
          method={rail}
          destinations={[destination]}
          status="ready"
          unavailableRails={new Set()}
          bankOptions={[]}
          selectedBank=""
          amount="6470.00"
          locale="es"
          disabled={false}
          onSelectMethod={noop}
          onSelectBank={noop}
          onRetry={noop}
        />,
      );

      const buttons = screen
        .getAllByRole('button')
        .filter((button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith(checkoutCopy.copy + ' '),
        );

      expect(buttons.length).toBeGreaterThan(0);

      for (const button of buttons) {
        const row = button.parentElement?.parentElement;

        expect(row).not.toBeNull();
        const values = row?.querySelectorAll('span') ?? [];
        const displayed = values[1]?.textContent ?? '';

        button.click();
        copied += 1;
        expect(writeText).toHaveBeenLastCalledWith(displayed);
      }

      view.unmount();
    }

    expect(copied).toBeGreaterThan(150);

    if (originalClipboard === undefined) {
      Reflect.deleteProperty(navigator, 'clipboard');
    } else {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    }
  }, 40000);
});
