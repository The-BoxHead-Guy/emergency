import { isValidVenezuelanPhone, toVenezuelanMsisdn } from '@/core/phone';
import type {
  CheckoutDocumentType,
  CheckoutMethod,
  CheckoutPayment,
  CheckoutSubmission,
  CheckoutWireMethod,
} from '@/core/types';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import type { CheckoutStepId } from '@/react/screens/checkout/wizard';

export const DOCUMENT_TYPES: readonly CheckoutDocumentType[] = [
  'V',
  'E',
  'J',
  'G',
  'P',
  'C',
];

export const CHECKOUT_METHODS: readonly CheckoutMethod[] = [
  'bank_transfer',
  'mobile_payment',
];

/** Maps the internal rail codes to the BFF wire values. */
export const CHECKOUT_METHOD_WIRE: Record<CheckoutMethod, CheckoutWireMethod> =
  {
    mobile_payment: 'pago_movil',
    bank_transfer: 'transferencia',
  };

export function isCheckoutDocumentType(
  value: string,
): value is CheckoutDocumentType {
  return DOCUMENT_TYPES.some((type) => type === value);
}

export function isCheckoutMethod(value: string): value is CheckoutMethod {
  return CHECKOUT_METHODS.some((method) => method === value);
}

export interface CheckoutFormValues {
  readonly name: string;
  readonly documentType: CheckoutDocumentType;
  readonly documentNumber: string;
  readonly email: string;
  readonly phone: string;
  readonly billingAddress: string;
  readonly method: CheckoutMethod;
  readonly bankCode: string;
  readonly bankReference: string;
  readonly payerPhone: string;
  readonly paidAt: string;
}

export type CheckoutField = keyof CheckoutFormValues;
export type CheckoutErrorField = CheckoutField | 'quote';
export type CheckoutErrors = Partial<Record<CheckoutErrorField, string>>;

export const CHECKOUT_FIELD_ORDER: readonly CheckoutErrorField[] = [
  'name',
  'documentType',
  'documentNumber',
  'email',
  'phone',
  'billingAddress',
  'method',
  'bankCode',
  'bankReference',
  'payerPhone',
  'paidAt',
  'quote',
];

export const CHECKOUT_STEP_FIELDS: Record<
  CheckoutStepId,
  readonly CheckoutErrorField[]
> = {
  summary: ['quote'],
  billing: [
    'name',
    'documentType',
    'documentNumber',
    'email',
    'phone',
    'billingAddress',
  ],
  destination: ['method'],
  confirmation: ['bankCode', 'bankReference', 'payerPhone', 'paidAt'],
};

const DOCUMENT_PATTERN = /^\d{6,10}$/;
const REFERENCE_PATTERN = /^\d{4,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAID_AT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const BILLING_PHONE_ERROR =
  'Ingresa un teléfono válido (ej. 0412 123 4567 o un número con su código de país, como +58 4121231234).';
const ORIGIN_PHONE_ERROR =
  'Coloca el número de teléfono que tienes registrado en el banco';

export function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${now.getFullYear()}-${month}-${day}`;
}

export function initialCheckoutForm(bankCode = ''): CheckoutFormValues {
  return {
    name: '',
    documentType: 'V',
    documentNumber: '',
    email: '',
    phone: '',
    billingAddress: '',
    method: 'mobile_payment',
    bankCode,
    bankReference: '',
    payerPhone: '',
    paidAt: todayIsoDate(),
  };
}

export interface CheckoutValidationOptions {
  readonly today?: string;
  readonly expiresAt?: string | null;
  readonly bankCodes?: readonly string[];
}

function isFutureDate(value: string, today: string): boolean {
  return value > today;
}

function validateQuote(options: CheckoutValidationOptions): string | undefined {
  if (options.expiresAt === null || options.expiresAt === undefined) {
    return undefined;
  }

  const expires = Date.parse(options.expiresAt);

  if (!Number.isNaN(expires) && expires <= Date.now()) {
    return checkoutCopy.quoteExpired;
  }

  return undefined;
}

/** Validates one field and returns its error, or `undefined` when it is valid. */
export function validateField(
  field: CheckoutErrorField,
  values: CheckoutFormValues,
  options: CheckoutValidationOptions = {},
): string | undefined {
  const today = options.today ?? todayIsoDate();

  switch (field) {
    case 'name':
      if (values.name.trim() === '') {
        return 'Escribe tu nombre y apellido.';
      }

      return values.name.trim().length > 80
        ? 'El nombre no puede superar los 80 caracteres.'
        : undefined;
    case 'documentType':
      return DOCUMENT_TYPES.includes(values.documentType)
        ? undefined
        : 'Selecciona un tipo de documento.';
    case 'documentNumber':
      return DOCUMENT_PATTERN.test(values.documentNumber.trim())
        ? undefined
        : 'El documento debe tener entre 6 y 10 dígitos.';
    case 'email':
      if (values.email.trim() === '') {
        return 'Escribe tu correo electrónico.';
      }

      return values.email.trim().length > 120 ||
        !EMAIL_PATTERN.test(values.email.trim())
        ? 'Escribe un correo electrónico válido.'
        : undefined;
    case 'phone':
      return isValidVenezuelanPhone(values.phone)
        ? undefined
        : BILLING_PHONE_ERROR;
    case 'billingAddress':
      if (values.billingAddress.trim() === '') {
        return 'Escribe tu dirección de facturación.';
      }

      return values.billingAddress.trim().length > 255
        ? 'La dirección no puede superar los 255 caracteres.'
        : undefined;
    case 'method':
      return CHECKOUT_METHODS.includes(values.method)
        ? undefined
        : 'Selecciona un método de pago.';
    case 'bankCode':
      if (values.bankCode.trim() === '') {
        return 'Selecciona un banco.';
      }

      return options.bankCodes !== undefined &&
        options.bankCodes.length > 0 &&
        !options.bankCodes.includes(values.bankCode)
        ? 'Selecciona un banco de la lista.'
        : undefined;
    case 'bankReference':
      return REFERENCE_PATTERN.test(values.bankReference.trim())
        ? undefined
        : 'La referencia debe tener entre 4 y 30 dígitos.';
    case 'payerPhone':
      if (values.method === 'bank_transfer') {
        return undefined;
      }

      return isValidVenezuelanPhone(values.payerPhone)
        ? undefined
        : ORIGIN_PHONE_ERROR;
    case 'paidAt':
      if (values.paidAt.trim() === '') {
        return 'Indica la fecha del pago.';
      }

      if (!PAID_AT_PATTERN.test(values.paidAt.trim())) {
        return 'Usa el formato AAAA-MM-DD.';
      }

      return isFutureDate(values.paidAt.trim(), today)
        ? 'La fecha del pago no puede estar en el futuro.'
        : undefined;
    case 'quote':
      return validateQuote(options);
    default:
      return undefined;
  }
}

/** Validates every field owned by one wizard step. */
export function validateStep(
  step: CheckoutStepId,
  values: CheckoutFormValues,
  options: CheckoutValidationOptions = {},
): CheckoutErrors {
  const errors: CheckoutErrors = {};

  for (const field of CHECKOUT_STEP_FIELDS[step]) {
    const error = validateField(field, values, options);

    if (error !== undefined) {
      errors[field] = error;
    }
  }

  return errors;
}

export function validateCheckoutForm(
  values: CheckoutFormValues,
  options: CheckoutValidationOptions = {},
): CheckoutErrors {
  const errors: CheckoutErrors = {};

  for (const field of CHECKOUT_FIELD_ORDER) {
    const error = validateField(field, values, options);

    if (error !== undefined) {
      errors[field] = error;
    }
  }

  return errors;
}

export function firstCheckoutError(
  errors: CheckoutErrors,
): CheckoutErrorField | null {
  return (
    CHECKOUT_FIELD_ORDER.find((field) => errors[field] !== undefined) ?? null
  );
}

function normalizedPhone(value: string): string | null {
  return toVenezuelanMsisdn(value);
}
export function checkoutPayment(values: CheckoutFormValues): CheckoutPayment {
  return {
    method: CHECKOUT_METHOD_WIRE[values.method],
    bankCode: values.bankCode.trim(),
    bankReference: values.bankReference.trim(),
    payerPhone:
      values.method === 'mobile_payment'
        ? normalizedPhone(values.payerPhone)
        : null,
    paidAt: values.paidAt.trim(),
  };
}

export function toCheckoutSubmission(
  pack: string,
  values: CheckoutFormValues,
): CheckoutSubmission {
  return {
    pack,
    buyer: {
      name: values.name.trim(),
      documentType: values.documentType,
      documentNumber: values.documentNumber.trim(),
      email: values.email.trim(),
      phone: normalizedPhone(values.phone) ?? values.phone.trim(),
      billingAddress: values.billingAddress.trim(),
    },
    payment: checkoutPayment(values),
  };
}
