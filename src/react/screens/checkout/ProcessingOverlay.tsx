import { useEffect, useState } from 'react';
import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';

export interface ProcessingOverlayProps {
  /** Time on screen before the copy explains that the payment is being verified. */
  readonly slowAfterMs?: number;
}

/**
 * Blocking overlay for the `POST /checkout` request only. If the request is
 * still in flight after ~9 seconds, the copy switches to “verifying” instead of
 * showing a silent spinner.
 */
export function ProcessingOverlay({
  slowAfterMs = 9000,
}: ProcessingOverlayProps) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfterMs);

    return () => clearTimeout(timer);
  }, [slowAfterMs]);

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
          {slow
            ? checkoutCopy.verifyingPaymentTitle
            : checkoutCopy.processingTitle}
        </p>
        <p className={cls('emergency-checkout__note')}>
          {slow
            ? checkoutCopy.verifyingPaymentNote
            : checkoutCopy.processingNote}
        </p>
      </div>
    </div>
  );
}
