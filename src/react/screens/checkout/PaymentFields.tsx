import { useId, type ReactNode } from 'react';
import type { CheckoutBank } from '@/core/credits';
import type { CheckoutBanksStatus } from '@/core/types';
import { cls } from '@/react/classnames';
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

interface FieldProps {
  readonly field: CheckoutField;
  readonly label: string;
  readonly error: string | undefined;
  readonly valid: boolean;
  readonly baseId: string;
  readonly children: (props: {
    readonly id: string;
    readonly describedBy: string | undefined;
    readonly invalid: boolean;
    readonly valid: boolean;
  }) => ReactNode;
}

function Field({ field, label, error, valid, baseId, children }: FieldProps) {
  const id = `${baseId}-${field}`;
  const errorId = `${id}-error`;

  return (
    <div
      className={cls(
        'emergency-checkout__field',
        valid && 'emergency-checkout__field--valid',
      )}
    >
      <label className={cls('emergency-checkout__label')} htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        describedBy: error === undefined ? undefined : errorId,
        invalid: error !== undefined,
        valid,
      })}
      {error === undefined ? null : (
        <p
          className={cls('emergency-checkout__error')}
          id={errorId}
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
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
  const inputClass = (valid: boolean, extra: string | false = false): string =>
    cls(
      'emergency-checkout__input',
      extra,
      valid && 'emergency-checkout__input--valid',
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

      <Field
        field="bankCode"
        label={checkoutCopy.bank}
        error={errors.bankCode}
        valid={validFields.has('bankCode')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <select
            id={id}
            className={inputClass(valid, 'emergency-checkout__select')}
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
      </Field>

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

      <Field
        field="bankReference"
        label={checkoutCopy.reference}
        error={errors.bankReference}
        valid={validFields.has('bankReference')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <input
            id={id}
            className={inputClass(valid)}
            type="text"
            inputMode="numeric"
            placeholder="Ej. 12345678"
            value={values.bankReference}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('bankReference', event.target.value)}
            onBlur={() => onBlur('bankReference')}
          />
        )}
      </Field>

      <div className={cls('emergency-checkout__field-row')}>
        <Field
          field="payerPhone"
          label={checkoutCopy.payerPhone}
          error={errors.payerPhone}
          valid={validFields.has('payerPhone')}
          baseId={baseId}
        >
          {({ id, describedBy, invalid, valid }) => (
            <input
              id={id}
              className={inputClass(valid)}
              type="tel"
              inputMode="tel"
              placeholder="0412XXXXXXX"
              value={values.payerPhone}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onChange('payerPhone', event.target.value)}
              onBlur={() => onBlur('payerPhone')}
            />
          )}
        </Field>

        <Field
          field="paidAt"
          label={checkoutCopy.paidAt}
          error={errors.paidAt}
          valid={validFields.has('paidAt')}
          baseId={baseId}
        >
          {({ id, describedBy, invalid, valid }) => (
            <input
              id={id}
              className={inputClass(valid)}
              type="date"
              value={values.paidAt}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onChange('paidAt', event.target.value)}
              onBlur={() => onBlur('paidAt')}
            />
          )}
        </Field>
      </div>
    </section>
  );
}
