import { useId } from 'react';
import { cls } from '@/react/classnames';
import { pricingCopy } from '@/react/screens/pricing/copy';
import type { PricingPackage } from '@/react/screens/pricing/usePricingPackages';

export interface PackageCardProps {
  readonly pkg: PricingPackage;
  readonly starting: boolean;
  readonly onSelect: (id: string) => void;
}

export function PackageCard({ pkg, starting, onSelect }: PackageCardProps) {
  const labelId = useId();
  const disabled = !pkg.checkoutReady || starting;

  return (
    <section
      className={cls(
        'emergency-pricing__package',
        pkg.highlighted && 'emergency-pricing__package--highlighted',
      )}
      aria-labelledby={labelId}
    >
      <div className={cls('emergency-pricing__package-header')}>
        <span className={cls('emergency-pricing__package-label')} id={labelId}>
          {pkg.label}
        </span>
        {pkg.badge ? (
          <span className={cls('emergency-pricing__badge')}>{pkg.badge}</span>
        ) : null}
      </div>

      <div className={cls('emergency-pricing__price-row')}>
        <div>
          <h4 className={cls('emergency-pricing__package-name')}>
            {pkg.messages} alertas
          </h4>
          <p className={cls('emergency-pricing__package-caption')}>
            {pricingCopy.whatsapp}
          </p>
        </div>
        <div className={cls('emergency-pricing__price-meta')}>
          <span className={cls('emergency-pricing__price')}>
            {pkg.priceLabel}
          </span>
          {pkg.priceCaption ? (
            <span className={cls('emergency-pricing__price-note')}>
              {pkg.priceCaption}
            </span>
          ) : null}
        </div>
      </div>

      {pkg.totalLabel ? (
        <div className={cls('emergency-pricing__total')}>
          <span className={cls('emergency-pricing__total-label')}>
            {pricingCopy.total}
          </span>
          <span className={cls('emergency-pricing__total-value')}>
            {pkg.totalLabel}
          </span>
          {pkg.rateLabel ? (
            <span className={cls('emergency-pricing__total-note')}>
              {pricingCopy.referenceRate} Bs. {pkg.rateLabel}
              {pkg.quotedAtLabel ? ` · ${pkg.quotedAtLabel}` : ''}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className={cls('emergency-pricing__stats')}>
        <div className={cls('emergency-pricing__stat')}>
          <p className={cls('emergency-pricing__stat-value')}>{pkg.rounds}</p>
          <p className={cls('emergency-pricing__stat-label')}>
            {pricingCopy.rounds}
          </p>
        </div>
        {pkg.perMessageLabel ? (
          <>
            <div
              className={cls('emergency-pricing__stat-divider')}
              aria-hidden="true"
            />
            <div className={cls('emergency-pricing__stat')}>
              <p className={cls('emergency-pricing__stat-value')}>
                {pkg.perMessageLabel}
              </p>
              <p className={cls('emergency-pricing__stat-label')}>
                {pricingCopy.perMessage}
              </p>
            </div>
          </>
        ) : null}
      </div>

      <p className={cls('emergency-pricing__package-footnote')}>
        {pkg.roundsNote}
      </p>

      <button
        type="button"
        className={cls('emergency-pricing__select')}
        disabled={disabled}
        onClick={() => onSelect(pkg.id)}
      >
        {starting ? pricingCopy.starting : pricingCopy.choose}
      </button>

      {pkg.disabledReason === '' ? null : (
        <p className={cls('emergency-pricing__reason')} role="status">
          {pkg.disabledReason}
        </p>
      )}
    </section>
  );
}
