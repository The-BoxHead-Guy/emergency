import { useState } from 'react';
import { BcvRateBadge } from '@/react/components/BcvRateBadge';
import { EmergencyHeader } from '@/react/components/EmergencyHeader';
import { useEmergencyController } from '@/react/hooks/useEmergencyController';
import { useScreenNavigation } from '@/react/screens/context';
import { EmergencyScreenLayout } from '@/react/screens/layout';
import { PackageCard } from '@/react/screens/pricing/PackageCard';
import { PackageCardSkeleton } from '@/react/screens/pricing/PackageCardSkeleton';
import { pricingCopy } from '@/react/screens/pricing/copy';
import { usePricingPackages } from '@/react/screens/pricing/usePricingPackages';
import type { EmergencyScreenProps } from '@/react/screens/types';
import { cls } from '@/react/classnames';

export function PricingScreen(props: EmergencyScreenProps) {
  const { back, navigate } = useScreenNavigation();
  const client = useEmergencyController();
  const { status, packages, reference, retry } = usePricingPackages();
  const [starting, setStarting] = useState<string | null>(null);
  const loading = status === 'idle' || status === 'loading';

  const onSelect = (id: string) => {
    const selected = packages.find((pkg) => pkg.id === id);

    if (
      selected === undefined ||
      !selected.checkoutReady ||
      starting !== null
    ) {
      return;
    }

    setStarting(id);
    void client.beginCheckout(id).then((started) => {
      setStarting(null);

      if (started) {
        navigate('checkout', { packId: id });
      }
    });
  };

  return (
    <EmergencyScreenLayout
      screen="pricing"
      titleId={props.titleId}
      bodyClassName="emergency-panel__body--pricing"
      header={
        <EmergencyHeader
          titleId={props.titleId}
          title={pricingCopy.title}
          variant="administrative"
          onClose={() => props.onClose('close')}
          onBack={back}
        />
      }
      footer={null}
    >
      <div
        className={cls('emergency-pricing')}
        aria-busy={loading ? 'true' : undefined}
      >
        <div className={cls('emergency-pricing__heading')}>
          <div className={cls('emergency-pricing__titles')}>
            <h3 className={cls('emergency-pricing__title')}>
              {pricingCopy.heading}
            </h3>
            <p className={cls('emergency-pricing__subtitle')}>
              {pricingCopy.subtitle}
            </p>
          </div>
        </div>

        {loading ? <PackageCardSkeleton /> : null}

        {status === 'error' ? (
          <div className={cls('emergency-pricing__error')} role="alert">
            <p className={cls('emergency-pricing__error-message')}>
              {pricingCopy.loadError}
            </p>
            <button
              type="button"
              className={cls('emergency-pricing__retry')}
              onClick={retry}
            >
              {pricingCopy.retry}
            </button>
          </div>
        ) : null}

        {status === 'ready' && packages.length === 0 ? (
          <div className={cls('emergency-pricing__error')} role="status">
            <p className={cls('emergency-pricing__error-message')}>
              {pricingCopy.empty}
            </p>
          </div>
        ) : null}

        {status === 'ready'
          ? packages.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                starting={starting === pkg.id}
                onSelect={onSelect}
              />
            ))
          : null}

        {loading ? (
          <div
            className={cls('emergency-bcv-rate__skeleton')}
            aria-hidden="true"
            data-rate-skeleton="true"
          />
        ) : reference.present ? (
          <BcvRateBadge
            label={pricingCopy.referenceRate}
            rateLabel={reference.rateLabel}
            quotedAtLabel={reference.quotedAtLabel}
            quotedAtIso={reference.quotedAtIso || undefined}
          />
        ) : null}
      </div>
    </EmergencyScreenLayout>
  );
}
