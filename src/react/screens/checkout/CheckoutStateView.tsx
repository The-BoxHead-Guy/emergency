import type { CreditsState } from '@/core/credits';
import type { CheckoutState } from '@/core/types';
import { cls } from '@/react/classnames';
import {
  checkoutCopy,
  checkoutFailureCopy,
  checkoutFailureText,
} from '@/react/screens/checkout/copy';
import { SuccessNextSteps } from '@/react/screens/checkout/SuccessNextSteps';

export interface CheckoutStateViewProps {
  readonly checkout: CheckoutState;
  readonly credits: CreditsState;
  readonly onRefresh: () => void;
  readonly onDone: () => void;
  readonly onBackToPricing: () => void;
}

export function CheckoutStateView({
  checkout,
  credits,
  onRefresh,
  onDone,
  onBackToPricing,
}: CheckoutStateViewProps) {
  const { status, failureKind, result, statusDetail, error } = checkout;
  const purchaseId = result?.purchase_id ?? statusDetail?.purchase_id ?? null;

  if (status === 'success') {
    return (
      <SuccessNextSteps checkout={checkout} credits={credits} onDone={onDone} />
    );
  }

  if (status === 'pending' || status === 'verifying') {
    return (
      <div
        className={cls('emergency-checkout__state')}
        role="status"
        aria-live="polite"
      >
        <h3 className={cls('emergency-checkout__state-title')}>
          {checkoutCopy.pendingTitle}
        </h3>
        <p>{checkoutCopy.pendingText}</p>
        {purchaseId !== null ? (
          <p className={cls('emergency-checkout__note')}>
            {checkoutCopy.purchaseId}: <code>{purchaseId}</code>
          </p>
        ) : null}
        <button
          type="button"
          className={cls('emergency-checkout__submit')}
          onClick={onRefresh}
        >
          {checkoutCopy.refresh}
        </button>
      </div>
    );
  }

  if (status !== 'error' || failureKind === null) {
    return null;
  }

  if (
    failureKind === 'validation' ||
    failureKind === 'refused' ||
    failureKind === 'retryable'
  ) {
    return null;
  }

  const failure = checkoutFailureCopy[failureKind];

  return (
    <div className={cls('emergency-checkout__state')} role="alert">
      <h3 className={cls('emergency-checkout__state-title')}>
        {failure.title}
      </h3>
      <p>{checkoutFailureText(failureKind, error?.code ?? null)}</p>
      <button
        type="button"
        className={cls('emergency-checkout__submit')}
        onClick={onBackToPricing}
      >
        {checkoutCopy.backToPricing}
      </button>
    </div>
  );
}
