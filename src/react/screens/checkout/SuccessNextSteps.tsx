import { useEffect, useRef } from 'react';
import { cls } from '@/react/classnames';
import { Icon, type IconName } from '@/react/components/Icon';
import { checkoutCopy } from '@/react/screens/checkout/copy';

export interface SuccessNextStepsProps {
  readonly onDone: () => void;
}

const successSteps: ReadonlyArray<{ icon: IconName; text: string }> = [
  { icon: 'mail-check', text: checkoutCopy.successInvoice },
  { icon: 'credit-card-check', text: checkoutCopy.successAccreditationEmail },
  { icon: 'headset', text: checkoutCopy.successSupportContact },
];

/**
 * Success surface: the purchase is confirmed and the next steps are listed.
 */
export function SuccessNextSteps({ onDone }: SuccessNextStepsProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div
      className={cls(
        'emergency-checkout__state',
        'emergency-checkout__success',
      )}
    >
      <span
        className={cls('emergency-checkout__success-icon')}
        aria-hidden="true"
      >
        <Icon name="check" />
      </span>
      <div className={cls('emergency-checkout__success-heading')}>
        <h3
          ref={headingRef}
          tabIndex={-1}
          className={cls('emergency-checkout__state-title')}
        >
          {checkoutCopy.successTitle}
        </h3>
        <p
          className={cls(
            'emergency-checkout__note',
            'emergency-checkout__success-thanks',
          )}
        >
          {checkoutCopy.successThanks}
        </p>
      </div>

      <div className={cls('emergency-checkout__next-steps')}>
        <div className={cls('emergency-checkout__next-header')}>
          <h4 className={cls('emergency-checkout__next-title')}>
            {checkoutCopy.successNextTitle}
          </h4>
          <span className={cls('emergency-checkout__next-badge')}>
            {checkoutCopy.successStepsBadge}
          </span>
        </div>
        <ul className={cls('emergency-checkout__next-list')} role="list">
          {successSteps.map((step) => (
            <li
              key={step.icon}
              className={cls('emergency-checkout__next-step')}
            >
              <span
                className={cls('emergency-checkout__next-icon')}
                aria-hidden="true"
              >
                <Icon name={step.icon} />
              </span>
              <span className={cls('emergency-checkout__next-text')}>
                {step.text}
              </span>
            </li>
          ))}
        </ul>
        <p className={cls('emergency-checkout__next-footer')}>
          {checkoutCopy.successNeverAlone}
        </p>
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
