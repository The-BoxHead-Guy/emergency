import type { CreditsState } from '@/core/credits';
import type { CheckoutState } from '@/core/types';
import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { interpolate } from '@/react/screens/checkout/interpolate';

export interface SuccessNextStepsProps {
  readonly checkout: CheckoutState;
  readonly credits: CreditsState;
  readonly onDone: () => void;
}

export function SuccessNextSteps({
  checkout,
  credits,
  onDone,
}: SuccessNextStepsProps) {
  const alerts =
    checkout.result?.credits?.alerts ??
    checkout.statusDetail?.credits?.alerts ??
    0;
  const purchaseId =
    checkout.result?.purchase_id ?? checkout.statusDetail?.purchase_id ?? null;
  const balance = credits.credit?.balance;
  const rounds = credits.credit?.rounds;

  return (
    <div
      className={cls(
        'emergency-checkout__state',
        'emergency-checkout__success',
      )}
      role="status"
      aria-live="polite"
    >
      <span
        className={cls('emergency-checkout__success-icon')}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" focusable="false">
          <path
            d="M20 6 9 17l-5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <h3 className={cls('emergency-checkout__state-title')}>
        {checkoutCopy.successTitle}
      </h3>
      <p>{interpolate(checkoutCopy.successText, { n: String(alerts) })}</p>
      <p className={cls('emergency-checkout__note')}>
        {checkoutCopy.successThanks}
      </p>
      {balance !== undefined && rounds !== undefined ? (
        <p className={cls('emergency-checkout__note')}>
          {interpolate(checkoutCopy.newBalance, {
            balance: String(balance),
            rounds: String(rounds),
          })}
        </p>
      ) : null}
      {purchaseId !== null ? (
        <p className={cls('emergency-checkout__note')}>
          {checkoutCopy.purchaseId}: <code>{purchaseId}</code>
        </p>
      ) : null}

      <div className={cls('emergency-checkout__next-steps')}>
        <h4 className={cls('emergency-checkout__next-title')}>
          {checkoutCopy.successNextTitle}
        </h4>
        <ol className={cls('emergency-checkout__next-list')}>
          <li>{checkoutCopy.successInvoice}</li>
          <li>{checkoutCopy.successSupport}</li>
          <li>{checkoutCopy.successNeverAlone}</li>
        </ol>
      </div>

      <button
        type="button"
        className={cls('emergency-checkout__submit')}
        onClick={onDone}
      >
        {checkoutCopy.understood}
      </button>
    </div>
  );
}
