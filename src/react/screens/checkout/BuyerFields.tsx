import { useId } from 'react';
import { cls } from '@/react/classnames';
import { FormField } from '@/react/components/FormField';
import { SeniatMark } from '@/react/components/icons/seniat-mark';
import {
  checkoutCopy,
  checkoutDocumentTypeLabels,
} from '@/react/screens/checkout/copy';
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

export function BuyerFields({
  values,
  errors,
  validFields,
  disabled,
  onChange,
  onBlur,
}: BuyerFieldsProps) {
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

  return (
    <section
      className={cls('emergency-checkout__section')}
      aria-label={checkoutCopy.buyerTitle}
    >
      <div className={cls('emergency-checkout__seniat')}>
        <SeniatMark
          className={cls('emergency-checkout__seniat-logo')}
          title={checkoutCopy.seniatLogoAlt}
        />
      </div>

      <FormField
        id={`${baseId}-name`}
        label={checkoutCopy.name}
        error={errors.name}
        valid={validFields.has('name')}
        placeholder={checkoutCopy.namePlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <input
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            type="text"
            autoComplete="name"
            placeholder={placeholder}
            value={values.name}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('name', event.target.value)}
            onBlur={() => onBlur('name')}
          />
        )}
      </FormField>

      <FormField
        id={`${baseId}-documentType`}
        label={checkoutCopy.documentType}
        error={errors.documentType}
        valid={validFields.has('documentType')}
      >
        {({ id, labelId, describedBy, invalid, valid }) => (
          <select
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid, 'emergency-checkout__select')}
            value={values.documentType}
            disabled={disabled}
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
                {`${type} - ${checkoutDocumentTypeLabels[type]}`}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField
        id={`${baseId}-documentNumber`}
        label={checkoutCopy.documentNumber}
        error={errors.documentNumber}
        valid={validFields.has('documentNumber')}
        placeholder={checkoutCopy.documentNumberPlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <input
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            type="text"
            inputMode="numeric"
            placeholder={placeholder}
            value={values.documentNumber}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('documentNumber', event.target.value)}
            onBlur={() => onBlur('documentNumber')}
          />
        )}
      </FormField>

      <FormField
        id={`${baseId}-email`}
        label={checkoutCopy.email}
        error={errors.email}
        valid={validFields.has('email')}
        placeholder={checkoutCopy.emailPlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <input
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            type="email"
            autoComplete="email"
            placeholder={placeholder}
            value={values.email}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('email', event.target.value)}
            onBlur={() => onBlur('email')}
          />
        )}
      </FormField>

      <FormField
        id={`${baseId}-phone`}
        label={checkoutCopy.phone}
        error={errors.phone}
        valid={validFields.has('phone')}
        placeholder={checkoutCopy.phonePlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <input
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={placeholder}
            value={values.phone}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('phone', event.target.value)}
            onBlur={() => onBlur('phone')}
          />
        )}
      </FormField>

      <FormField
        id={`${baseId}-billingAddress`}
        label={checkoutCopy.billingAddress}
        error={errors.billingAddress}
        valid={validFields.has('billingAddress')}
        placeholder={checkoutCopy.billingAddressPlaceholder}
      >
        {({ id, labelId, describedBy, invalid, valid, placeholder }) => (
          <textarea
            id={id}
            aria-labelledby={labelId}
            className={controlClass(valid)}
            rows={2}
            placeholder={placeholder}
            value={values.billingAddress}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onChange('billingAddress', event.target.value)}
            onBlur={() => onBlur('billingAddress')}
          />
        )}
      </FormField>
    </section>
  );
}
