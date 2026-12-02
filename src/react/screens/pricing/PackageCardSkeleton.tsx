import { Skeleton, SkeletonStatus } from '@/react/components/Skeleton';
import { cls } from '@/react/classnames';
import { pricingCopy } from '@/react/screens/pricing/copy';

/** Number of placeholder cards rendered before the catalog arrives. */
export const PRICING_SKELETON_COUNT = 2;

function PackageCardPlaceholder() {
  return (
    <section
      className={cls(
        'emergency-pricing__package',
        'emergency-pricing__package--skeleton',
      )}
      aria-hidden="true"
      data-skeleton="true"
    >
      <div className={cls('emergency-pricing__package-header')}>
        <Skeleton width="5rem" height="0.7rem" rounded />
      </div>

      <div className={cls('emergency-pricing__price-row')}>
        <div className={cls('emergency-pricing__skeleton-column')}>
          <Skeleton width="5.5rem" height="0.95rem" />
          <Skeleton width="4rem" height="0.6rem" />
        </div>
        <div className={cls('emergency-pricing__price-meta')}>
          <Skeleton width="3.75rem" height="2rem" />
          <Skeleton width="3rem" height="2rem" />
        </div>
      </div>

      <div className={cls('emergency-pricing__stats')}>
        <div className={cls('emergency-pricing__stat')}>
          <Skeleton width="3rem" height="1.15rem" />
          <Skeleton width="2.25rem" height="0.6rem" />
        </div>
        <div
          className={cls('emergency-pricing__stat-divider')}
          aria-hidden="true"
        />
        <div className={cls('emergency-pricing__stat')}>
          <Skeleton width="3rem" height="1.15rem" />
          <Skeleton width="2.25rem" height="0.6rem" />
        </div>
      </div>

      <Skeleton width="100%" height="2rem" />
      <Skeleton width="100%" height="2.75rem" />
    </section>
  );
}

/** Skeleton shaped like {@link PackageCard}, announced to screen readers once. */
export function PackageCardSkeleton() {
  return (
    <SkeletonStatus
      label={pricingCopy.loading}
      className="emergency-pricing__skeleton-list"
    >
      {Array.from({ length: PRICING_SKELETON_COUNT }, (_, index) => (
        <PackageCardPlaceholder key={index} />
      ))}
    </SkeletonStatus>
  );
}
