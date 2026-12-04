import type { CreditPack, CreditPackQuote } from '@/core/credits';
import { BcvRateBadge } from '@/react/components/BcvRateBadge';
import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import {
  formatPriceLabel,
  formatQuotedAt,
  formatRateLabel,
  formatVesAmount,
} from '@/react/screens/pricing/format';

export interface CheckoutSummaryProps {
  readonly pack: CreditPack | null;
  readonly quote: CreditPackQuote | null;
  readonly locale: string;
}

function hasDiscount(value: string | null | undefined): value is string {
  if (value === null || value === undefined) {
    return false;
  }

  const trimmed = value.trim();

  return trimmed !== '' && Number(trimmed) !== 0;
}

export function CheckoutSummary({ pack, quote, locale }: CheckoutSummaryProps) {
  return (
    <section
      className={cls('emergency-checkout__summary')}
      aria-label={checkoutCopy.summaryTitle}
    >
      <h3 className={cls('emergency-checkout__section-title')}>
        {checkoutCopy.summaryTitle}
      </h3>
      {pack !== null ? (
        <p className={cls('emergency-checkout__pack')}>
          {pack.name} · {pack.alerts} alertas
        </p>
      ) : null}
      {quote !== null ? (
        <>
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.price}</span>
            <span>{formatPriceLabel(quote.priceUsd)}</span>
          </div>
          {quote.catalogTaxIncluded ? (
            <p className={cls('emergency-checkout__note')}>
              {checkoutCopy.taxIncluded}
            </p>
          ) : null}
          <div className={cls('emergency-checkout__divider')} />
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.amount}</span>
            <span>{formatVesAmount(quote.net, locale)}</span>
          </div>
          {hasDiscount(quote.discount) ? (
            <div className={cls('emergency-checkout__row')}>
              <span>{checkoutCopy.discount}</span>
              <span>
                {formatVesAmount(
                  String(-Math.abs(Number(quote.discount))),
                  locale,
                )}
              </span>
            </div>
          ) : null}
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.tax}</span>
            <span>{formatVesAmount(quote.tax, locale)}</span>
          </div>
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.total}</span>
            <strong>{formatVesAmount(quote.total, locale)}</strong>
          </div>
          <BcvRateBadge
            label={checkoutCopy.referenceRate}
            variant="compact"
            rateLabel={formatRateLabel(quote.exchangeRate, locale)}
            quotedAtLabel={formatQuotedAt(quote.quotedAt)}
            quotedAtIso={quote.quotedAt ?? undefined}
          />
        </>
      ) : null}
    </section>
  );
}
