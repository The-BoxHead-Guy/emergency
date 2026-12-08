import { useId } from 'react';
import type { CreditPack, CreditPackQuote } from '@/core/credits';
import { BcvRateBadge } from '@/react/components/BcvRateBadge';
import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { interpolate } from '@/react/screens/checkout/interpolate';
import {
  formatQuotedAt,
  formatRateLabel,
  formatVesAmount,
} from '@/react/screens/pricing/format';

export interface CheckoutSummaryProps {
  readonly pack: CreditPack | null;
  readonly quote: CreditPackQuote | null;
  readonly locale: string;
}

export function CheckoutSummary({ pack, quote, locale }: CheckoutSummaryProps) {
  const titleId = useId();

  return (
    <section
      className={cls('emergency-checkout__summary')}
      aria-labelledby={pack === null ? undefined : titleId}
      aria-label={pack === null ? checkoutCopy.title : undefined}
    >
      {pack === null ? null : (
        <>
          <h3 id={titleId} className={cls('emergency-checkout__pack-title')}>
            {pack.name}
          </h3>
          <div className={cls('emergency-checkout__product')}>
            {pack.displayableId.trim() === '' ? null : (
              <div
                className={cls(
                  'emergency-checkout__row',
                  'emergency-checkout__row--meta',
                )}
              >
                <span>{checkoutCopy.productCode}</span>
                <span>{pack.displayableId}</span>
              </div>
            )}
            <div
              className={cls(
                'emergency-checkout__row',
                'emergency-checkout__row--meta',
              )}
            >
              <span>{checkoutCopy.units}</span>
              <span>
                {interpolate(checkoutCopy.unitsValue, {
                  alerts: String(pack.alerts),
                })}
              </span>
            </div>
            <div
              className={cls(
                'emergency-checkout__row',
                'emergency-checkout__row--meta',
              )}
            >
              <span>{checkoutCopy.quantity}</span>
              <span>
                {interpolate(checkoutCopy.quantityValue, { count: '1' })}
              </span>
            </div>
          </div>
        </>
      )}
      {quote !== null ? (
        <>
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.price}</span>
            <span>{formatVesAmount(quote.net, locale)}</span>
          </div>
          <div className={cls('emergency-checkout__divider')} />
          <div
            className={cls(
              'emergency-checkout__row',
              'emergency-checkout__row--discount',
            )}
          >
            <span>{checkoutCopy.discount}</span>
            <span>{checkoutCopy.discountEmpty}</span>
          </div>
          <div className={cls('emergency-checkout__divider')} />
          <div className={cls('emergency-checkout__row')}>
            <span>{checkoutCopy.importe}</span>
            <span>{formatVesAmount(quote.net, locale)}</span>
          </div>
          <div
            className={cls(
              'emergency-checkout__divider',
              'emergency-checkout__divider--section',
            )}
          />
          <div
            className={cls(
              'emergency-checkout__row',
              'emergency-checkout__row--muted',
            )}
          >
            <span>{checkoutCopy.subtotal}</span>
            <span>{formatVesAmount(quote.net, locale)}</span>
          </div>
          <div
            className={cls(
              'emergency-checkout__row',
              'emergency-checkout__row--muted',
            )}
          >
            <span>{checkoutCopy.tax}</span>
            <span>{formatVesAmount(quote.tax, locale)}</span>
          </div>
          <div className={cls('emergency-checkout__divider')} />
          <div
            className={cls(
              'emergency-checkout__row',
              'emergency-checkout__row--total',
            )}
          >
            <span>{checkoutCopy.total}</span>
            <span>{formatVesAmount(quote.total, locale)}</span>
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
