import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { CheckoutSummary } from '@/react/screens/checkout/CheckoutSummary';
import { checkoutQuote, creditPack } from '@/test/fixtures';

afterEach(cleanup);

describe('checkout summary', () => {
  it('renders the pack title, product rows and the BFF money breakdown', () => {
    render(
      <CheckoutSummary pack={creditPack} quote={checkoutQuote} locale="es" />,
    );

    expect(
      screen.getByRole('heading', { name: 'PAQUETE 1' }),
    ).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.productCode)).toBeInTheDocument();
    expect(screen.getByText('emergency-alerts-100')).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.units)).toBeInTheDocument();
    expect(screen.getByText('100 alertas de WhatsApp')).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.quantity)).toBeInTheDocument();
    expect(screen.getByText('1 Paquete')).toBeInTheDocument();

    expect(screen.getByText(checkoutCopy.price)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.discount)).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.importe)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.subtotal)).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.tax)).toBeInTheDocument();
    expect(screen.getByText('Bs. 892,41')).toBeInTheDocument();
    expect(screen.getByText(checkoutCopy.total)).toBeInTheDocument();
    expect(screen.getByText('Bs. 6.470,00')).toBeInTheDocument();
    expect(screen.getAllByText('Bs. 5.577,59')).toHaveLength(3);
    expect(screen.queryByText('IVA incluido')).toBeNull();
    expect(screen.getAllByText('Bs. 924,3534')).toHaveLength(1);
    expect(screen.getByText(checkoutCopy.referenceRate)).toBeInTheDocument();

    const time = screen.getByText('Noviembre 26, 2026 11:00AM');

    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2026-11-26T15:00:00+00:00');
  });

  it('hides the product code when the pack has no displayable id', () => {
    render(
      <CheckoutSummary
        pack={{ ...creditPack, displayableId: '   ' }}
        quote={checkoutQuote}
        locale="es"
      />,
    );

    expect(screen.queryByText(checkoutCopy.productCode)).toBeNull();
    expect(screen.getByText(checkoutCopy.units)).toBeInTheDocument();
  });

  it('omits the reference badge when there is no quote', () => {
    render(<CheckoutSummary pack={creditPack} quote={null} locale="es" />);

    expect(screen.queryByText('Bs. 924,3534')).toBeNull();
    expect(screen.queryByText(checkoutCopy.referenceRate)).toBeNull();
  });

  it('always renders the discount row at zero', () => {
    render(
      <CheckoutSummary pack={creditPack} quote={checkoutQuote} locale="es" />,
    );

    expect(screen.getByText(checkoutCopy.discount)).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
  });
});
