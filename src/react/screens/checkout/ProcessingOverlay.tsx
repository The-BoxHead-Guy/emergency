import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';

export function ProcessingOverlay() {
  return (
    <div
      className={cls('emergency-checkout__overlay')}
      role="status"
      aria-live="assertive"
      aria-busy="true"
    >
      <div className={cls('emergency-checkout__overlay-card')}>
        <span
          className={cls('emergency-checkout__spinner')}
          aria-hidden="true"
        />
        <p className={cls('emergency-checkout__overlay-title')}>
          {checkoutCopy.processingTitle}
        </p>
        <p className={cls('emergency-checkout__note')}>
          {checkoutCopy.processingNote}
        </p>
      </div>
    </div>
  );
}
