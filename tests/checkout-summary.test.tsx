import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { CheckoutSummary } from '@/react/screens/checkout/CheckoutSummary';
import { checkoutQuote, creditPack } from '@/test/fixtures';

afterEach(cleanup);

describe('checkout summary', () => {
  it('renders the pack, USD price and the BFF money breakdown', () => {
    render(
      <CheckoutSummary pack={creditPack} quote={checkoutQuote} locale="es" />,
    );

    expect(screen.getByText('PAQUETE 1 · 100 alertas')).toBeInTheDocument();
    expect(screen.getByText('$7')).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.amount)).toBeInTheDocument();
    expect(screen.getByText(/5\.577,59/)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.tax)).toBeInTheDocument();
    expect(screen.getByText(/892,41/)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.total)).toBeInTheDocument();
    expect(screen.getByText(/Bs\. 6\.470,00/)).toBeInTheDocument();
    expect(
      screen.getByText(/Tipo de Cambio de Referencia Bs\. 924,3534/),
    ).toBeInTheDocument();
  });

  it('does not render a discount row without a quoted discount', () => {
    render(
      <CheckoutSummary pack={creditPack} quote={checkoutQuote} locale="es" />,
    );

    expect(screen.queryByText(checkoutCopy.discount)).toBeNull();
  });

  it('renders the discount row only when the quote carries a value', () => {
    render(
      <CheckoutSummary
        pack={creditPack}
        quote={{ ...checkoutQuote, discount: '100.00' }}
        locale="es"
      />,
    );

    expect(screen.getByText(checkoutCopy.discount)).toBeInTheDocument();
    expect(screen.getByText(/-100,00/)).toBeInTheDocument();
  });

  it('hides a zero discount', () => {
    render(
      <CheckoutSummary
        pack={creditPack}
        quote={{ ...checkoutQuote, discount: '0.00' }}
        locale="es"
      />,
    );

    expect(screen.queryByText(checkoutCopy.discount)).toBeNull();
  });
});
