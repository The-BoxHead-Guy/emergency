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
    expect(screen.getAllByText('Bs. 924,3534')).toHaveLength(1);
    expect(screen.getByText(checkoutCopy.referenceRate)).toBeInTheDocument();

    const time = screen.getByText('Noviembre 26, 2026 11:00AM');

    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2026-11-26T15:00:00+00:00');
  });

  it('omits the reference badge when there is no quote', () => {
    render(<CheckoutSummary pack={creditPack} quote={null} locale="es" />);

    expect(screen.queryByText('Bs. 924,3534')).toBeNull();
    expect(screen.queryByText(checkoutCopy.referenceRate)).toBeNull();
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
