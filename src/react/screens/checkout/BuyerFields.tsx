import { useId, type ReactNode } from 'react';
import { cls } from '@/react/classnames';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import {
  DOCUMENT_TYPES,
  isCheckoutDocumentType,
  type CheckoutErrors,
  type CheckoutField,
  type CheckoutFormValues,
} from '@/react/screens/checkout/validation';

export interface BuyerFieldsProps {
  readonly values: CheckoutFormValues;
  readonly errors: CheckoutErrors;
  readonly validFields: ReadonlySet<CheckoutField>;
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
  readonly className?: string;
  readonly hideLabel?: boolean;
  readonly children: (props: {
    readonly id: string;
    readonly describedBy: string | undefined;
    readonly invalid: boolean;
    readonly valid: boolean;
  }) => ReactNode;
}

function Field({
  field,
  label,
  error,
  valid,
  baseId,
  className,
  hideLabel,
  children,
}: FieldProps) {
  const id = `${baseId}-${field}`;
  const errorId = `${id}-error`;

  return (
    <div
      className={cls(
        'emergency-checkout__field',
        className ?? false,
        valid && 'emergency-checkout__field--valid',
      )}
    >
      {hideLabel ? null : (
        <label className={cls('emergency-checkout__label')} htmlFor={id}>
          {label}
        </label>
      )}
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

export function BuyerFields({
  values,
  errors,
  validFields,
  disabled,
  onChange,
  onBlur,
}: BuyerFieldsProps) {
  const baseId = useId();
  const documentLabelId = `${baseId}-identity-document`;
  const documentNumberId = `${baseId}-documentNumber`;

  const inputClass = (valid: boolean, extra: string | false = false): string =>
    cls(
      'emergency-checkout__input',
      extra,
      valid && 'emergency-checkout__input--valid',
    );

  return (
    <section
      className={cls('emergency-checkout__section')}
      aria-label={checkoutCopy.buyerTitle}
    >
      <h3 className={cls('emergency-checkout__section-title')}>
        {checkoutCopy.buyerTitle}
      </h3>

      <Field
        field="name"
        label={checkoutCopy.name}
        error={errors.name}
        valid={validFields.has('name')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <input
            id={id}
            className={inputClass(valid)}
            type="text"
            autoComplete="name"
            placeholder="Ej. Ana Pérez"
            value={values.name}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('name', event.target.value)}
            onBlur={() => onBlur('name')}
          />
        )}
      </Field>

      <div
        className={cls('emergency-checkout__field-group')}
        role="group"
        aria-labelledby={documentLabelId}
      >
        <label
          id={documentLabelId}
          className={cls('emergency-checkout__label')}
          htmlFor={documentNumberId}
        >
          {checkoutCopy.identityDocument}
        </label>
        <div className={cls('emergency-checkout__field-row')}>
          <Field
            field="documentType"
            label={checkoutCopy.documentType}
            error={errors.documentType}
            valid={validFields.has('documentType')}
            baseId={baseId}
            className="emergency-checkout__field--document-type"
            hideLabel
          >
            {({ id, describedBy, invalid, valid }) => (
              <select
                id={id}
                className={inputClass(valid, 'emergency-checkout__select')}
                value={values.documentType}
                disabled={disabled}
                aria-label={checkoutCopy.documentType}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                onBlur={() => onBlur('documentType')}
                onChange={(event) => {
                  if (isCheckoutDocumentType(event.target.value)) {
                    onChange('documentType', event.target.value);
                  }
                }}
              >
                {DOCUMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field
            field="documentNumber"
            label={checkoutCopy.documentNumber}
            error={errors.documentNumber}
            valid={validFields.has('documentNumber')}
            baseId={baseId}
            hideLabel
          >
            {({ id, describedBy, invalid, valid }) => (
              <input
                id={id}
                className={inputClass(valid)}
                type="text"
                inputMode="numeric"
                placeholder="Ej. 12345678"
                value={values.documentNumber}
                disabled={disabled}
                aria-label={checkoutCopy.documentNumber}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                onChange={(event) =>
                  onChange('documentNumber', event.target.value)
                }
                onBlur={() => onBlur('documentNumber')}
              />
            )}
          </Field>
        </div>
      </div>

      <Field
        field="email"
        label={checkoutCopy.email}
        error={errors.email}
        valid={validFields.has('email')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <input
            id={id}
            className={inputClass(valid)}
            type="email"
            autoComplete="email"
            placeholder="Ej. ana@example.com"
            value={values.email}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('email', event.target.value)}
            onBlur={() => onBlur('email')}
          />
        )}
      </Field>

      <Field
        field="phone"
        label={checkoutCopy.phone}
        error={errors.phone}
        valid={validFields.has('phone')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <input
            id={id}
            className={inputClass(valid)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0412XXXXXXX"
            value={values.phone}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('phone', event.target.value)}
            onBlur={() => onBlur('phone')}
          />
        )}
      </Field>

      <Field
        field="billingAddress"
        label={checkoutCopy.billingAddress}
        error={errors.billingAddress}
        valid={validFields.has('billingAddress')}
        baseId={baseId}
      >
        {({ id, describedBy, invalid, valid }) => (
          <textarea
            id={id}
            className={inputClass(valid)}
            rows={2}
            placeholder="Ej. Av. Principal, Caracas"
            value={values.billingAddress}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('billingAddress', event.target.value)}
            onBlur={() => onBlur('billingAddress')}
          />
        )}
      </Field>
    </section>
  );
}
