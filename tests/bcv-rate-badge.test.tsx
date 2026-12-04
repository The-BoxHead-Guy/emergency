import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BcvRateBadge } from '@/react/components/BcvRateBadge';

afterEach(cleanup);

const rateLabel = '924,3534';
const quotedAtLabel = 'Noviembre 26, 2026 11:00AM';
const quotedAtIso = '2026-11-26T15:00:00+00:00';

describe('BcvRateBadge', () => {
  it('renders the label, rate and date', () => {
    render(
      <BcvRateBadge
        label="Tipo de Cambio de Referencia"
        rateLabel={rateLabel}
        quotedAtLabel={quotedAtLabel}
        quotedAtIso={quotedAtIso}
      />,
    );

    expect(
      screen.getByText('Tipo de Cambio de Referencia'),
    ).toBeInTheDocument();
    expect(screen.getByText(`Bs. ${rateLabel}`)).toBeInTheDocument();
    expect(screen.getByText(quotedAtLabel)).toBeInTheDocument();
  });

  it('exposes the ISO timestamp on the time element', () => {
    render(
      <BcvRateBadge
        rateLabel={rateLabel}
        quotedAtLabel={quotedAtLabel}
        quotedAtIso={quotedAtIso}
      />,
    );

    const time = screen.getByText(quotedAtLabel);

    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', quotedAtIso);
  });

  it('renders nothing without a rate', () => {
    const { container } = render(
      <BcvRateBadge rateLabel="" quotedAtLabel={quotedAtLabel} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders the compact shape when variant is compact', () => {
    const { container } = render(
      <BcvRateBadge
        variant="compact"
        rateLabel={rateLabel}
        quotedAtLabel={quotedAtLabel}
      />,
    );

    expect(container.querySelector('[data-variant="compact"]')).not.toBeNull();
  });

  it('marks the logo decorative when the label names the source', () => {
    const { container } = render(
      <BcvRateBadge
        label="BCV"
        rateLabel={rateLabel}
        quotedAtLabel={quotedAtLabel}
      />,
    );

    const mark = container.querySelector('svg');

    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(mark).not.toHaveAttribute('role', 'img');
  });

  it('names the logo when the label does not name the source', () => {
    const { container } = render(
      <BcvRateBadge rateLabel={rateLabel} quotedAtLabel={quotedAtLabel} />,
    );

    const mark = container.querySelector('svg');

    expect(mark).toHaveAttribute('role', 'img');
    expect(
      screen.getByRole('img', { name: 'Banco Central de Venezuela' }),
    ).toBe(mark);
  });

  it('does not emit duplicate ids when rendered twice', () => {
    const { container } = render(
      <>
        <BcvRateBadge rateLabel="1" quotedAtLabel="uno" />
        <BcvRateBadge rateLabel="2" quotedAtLabel="dos" />
      </>,
    );

    const ids = Array.from(container.querySelectorAll('[id]')).map(
      (element) => element.id,
    );

    expect(new Set(ids).size).toBe(ids.length);
  });
});
