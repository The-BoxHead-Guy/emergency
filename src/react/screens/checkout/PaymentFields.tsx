import { useId } from 'react';
import type { CheckoutBank } from '@/core/credits';
import type { CheckoutBanksStatus } from '@/core/types';
import { cls } from '@/react/classnames';
import { FormField } from '@/react/components/FormField';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import type {
  CheckoutErrors,
  CheckoutField,
  CheckoutFormValues,
} from '@/react/screens/checkout/validation';

export interface PaymentFieldsProps {
  readonly values: CheckoutFormValues;
  readonly errors: CheckoutErrors;
  readonly validFields: ReadonlySet<CheckoutField>;
  readonly banks: readonly CheckoutBank[];
  readonly banksStatus: CheckoutBanksStatus;
  readonly disabled: boolean;
  readonly onChange: <K extends CheckoutField>(
    field: K,
    value: CheckoutFormValues[K],
  ) => void;
  readonly onBlur: (field: CheckoutField) => void;
}

export function PaymentFields({
  values,
  errors,
  validFields,
  banks,
  banksStatus,
  disabled,
  onChange,
  onBlur,
}: PaymentFieldsProps) {
  const baseId = useId();
  const controlClass = (
    valid: boolean,
    extra: string | false = false,
  ): string =>
    cls(
      'emergency-field__control',
      extra,
      valid && 'emergency-field__control--valid',
    );
  const methodLabel =
    values.method === 'mobile_payment'
      ? checkoutCopy.mobilePayment
      : checkoutCopy.transfer;

  return (
    <section
      className={cls('emergency-checkout__section')}
      aria-label={checkoutCopy.paymentTitle}
    >
      <h3 className={cls('emergency-checkout__section-title')}>
        {checkoutCopy.paymentTitle}
      </h3>

      <p className={cls('emergency-checkout__note')}>
        {checkoutCopy.selectedMethod}: {methodLabel}
      </p>

      <FormField
        id={`${baseId}-bankCode`}
        label={checkoutCopy.bank}
        error={errors.bankCode}
        valid={validFields.has('bankCode')}
      >
        {({ id, labelId, describedBy, invalid, valid }) => (
          <select
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid, 'emergency-checkout__select')}
            value={values.bankCode}
            disabled={disabled || banksStatus === 'loading'}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('bankCode', event.target.value)}
            onBlur={() => onBlur('bankCode')}
          >
            <option value="">{checkoutCopy.bankPlaceholder}</option>
            {banks.map((bank) => (
              <option key={bank.code} value={bank.code}>
                {bank.name}
              </option>
            ))}
          </select>
        )}
      </FormField>

      {banksStatus === 'loading' ? (
        <p className={cls('emergency-checkout__note')} role="status">
          {checkoutCopy.banksLoading}
        </p>
      ) : null}

      {banksStatus === 'error' ? (
        <p className={cls('emergency-checkout__error')} role="alert">
          {checkoutCopy.banksError}
        </p>
      ) : null}

      <FormField
        id={`${baseId}-bankReference`}
        label={checkoutCopy.reference}
        error={errors.bankReference}
        valid={validFields.has('bankReference')}
        placeholder={checkoutCopy.referencePlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <input
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            type="text"
            inputMode="numeric"
            placeholder={placeholder}
            value={values.bankReference}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('bankReference', event.target.value)}
            onBlur={() => onBlur('bankReference')}
          />
        )}
      </FormField>

      <div className={cls('emergency-checkout__field-row')}>
        <FormField
          id={`${baseId}-payerPhone`}
          label={checkoutCopy.payerPhone}
          error={errors.payerPhone}
          valid={validFields.has('payerPhone')}
          placeholder={checkoutCopy.payerPhonePlaceholder}
        >
          {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
            <input
              id={id}
              aria-labelledby={labelId}
              className={controlClass(valid)}
              type="tel"
              inputMode="tel"
              placeholder={placeholder}
              value={values.payerPhone}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onChange('payerPhone', event.target.value)}
              onBlur={() => onBlur('payerPhone')}
            />
          )}
        </FormField>

        <FormField
          id={`${baseId}-paidAt`}
          label={checkoutCopy.paidAt}
          error={errors.paidAt}
          valid={validFields.has('paidAt')}
        >
          {({ id, labelId, describedBy, invalid, valid }) => (
            <input
              id={id}
              aria-labelledby={labelId}
              className={controlClass(valid)}
              type="date"
              value={values.paidAt}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onChange('paidAt', event.target.value)}
              onBlur={() => onBlur('paidAt')}
            />
          )}
        </FormField>
      </div>
    </section>
  );
}
