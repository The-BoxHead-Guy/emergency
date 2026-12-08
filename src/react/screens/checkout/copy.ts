import type {
  CheckoutDocumentType,
  CheckoutFailureKind,
  EmergencyErrorCode,
} from '@/core/types';

export const checkoutCopy = {
  title: 'Recargar alertas',
  price: 'Precio',
  importe: 'Importe',
  subtotal: 'Subtotal',
  tax: 'IVA (16%)',
  discount: 'Descuento',
  discountEmpty: '0%',
  total: 'Total a pagar',
  productCode: 'Código de Producto',
  units: 'Unidades',
  unitsValue: '{alerts} alertas de WhatsApp',
  quantity: 'Cantidad',
  quantityValue: '{count} Paquete',
  referenceRate: 'Tipo de Cambio de Referencia',
  loading: 'Preparando la recarga…',
  stepProgress: 'Paso {current}',
  back: 'Atrás',
  buyerTitle: 'Datos de facturación',
  name: 'Titular de la Factura',
  namePlaceholder: 'Ej. Ana Pérez',
  seniatLogoAlt:
    'Servicio Nacional Integrado de Administración Aduanera y Tributaria (SENIAT)',
  documentType: 'Tipo de Documento',
  documentNumber: 'Número de Documento',
  documentNumberPlaceholder: 'Ej. 12345678',
  email: 'Correo electrónico',
  emailPlaceholder: 'Ej. ana@example.com',
  phone: 'Nro. de Teléfono',
  phonePlaceholder: 'Ej. 0412 1234567',
  billingAddress: 'Dirección de facturación',
  billingAddressPlaceholder: 'Ej. Av. Principal, Caracas',
  paymentTitle: 'Confirma tu pago',
  selectedMethod: 'Método de pago',
  destinationTitle: 'Datos para el pago',
  transfer: 'Transferencia',
  mobilePayment: 'Pago móvil',
  bank: 'Banco de origen',
  bankPlaceholder: 'Selecciona un banco',
  reference: 'Referencia',
  referencePlaceholder: 'Ej. 12345678',
  payerPhone: 'Teléfono de origen',
  payerPhonePlaceholder: 'Ej. 0412 1234567',
  paidAt: 'Fecha del pago',
  submit: 'Registrar pago',
  submitting: 'Enviando…',
  banksError: 'No pudimos cargar los bancos. Vuelve a intentarlo.',
  banksLoading: 'Cargando bancos…',
  required: 'Este campo es obligatorio.',
  destinationBank: 'Banco destino',
  destinationBankPlaceholder: 'Selecciona un banco destino',
  destinationPhone: 'Teléfono',
  destinationRif: 'RIF',
  beneficiary: 'Beneficiario',
  accountType: 'Tipo de cuenta',
  accountNumber: 'Número de cuenta',
  accountEmail: 'Correo de la cuenta',
  destinationAmount: 'Monto a pagar',
  destinationDanger:
    'Transfiere exactamente {amount} — es un monto entero, sin decimales.',
  destinationLoading: 'Cargando datos para el pago…',
  destinationError: 'No pudimos cargar los datos para el pago.',
  destinationRetry: 'Reintentar',
  destinationEmpty: 'Este método de pago no está disponible ahora.',
  destinationUnavailable: 'No disponible',
  copy: 'Copiar',
  copied: 'Copiado',
  copyAll: 'Copiar todos los datos',
  copyAllDone: 'Datos copiados',
  qrAlt: 'Código QR para el pago',
  processingTitle: 'Registrando tu pago…',
  processingNote: 'No cierres esta ventana.',
  verifyingPaymentTitle: 'Estamos verificando tu pago…',
  verifyingPaymentNote: 'La confirmación puede tardar unos segundos.',
  successTitle: 'Su pago ha sido verificado',
  successThanks: 'Gracias por su compra',
  successNextTitle: '¿Qué sigue ahora?',
  successStepsBadge: '3 pasos',
  successInvoice:
    'Tu factura electrónica será enviada por el proveedor de servicios al correo que registraste en la compra',
  successAccreditationEmail:
    'Recibirás un correo con la confirmación de acreditación de tus alertas',
  successSupportContact:
    'En todos nuestros correos usted podrá encontrar el número de soporte (Horarios de oficina)',
  successNeverAlone: '¡Nunca estarás solo!',
  understood: 'Entendido',
  purchaseId: 'Identificador de compra',
  backToPanel: 'Volver al panel',
  pendingTitle: 'Estamos acreditando tus alertas.',
  pendingText:
    'Tu pago se registró. El saldo se actualizará cuando la acreditación termine.',
  refresh: 'Actualizar',
  refreshQuote: 'Actualizar cotización',
  quoteExpired:
    'La cotización venció. Vuelve a la lista de paquetes e intenta de nuevo.',
  conflictTitle: 'Ese pago ya está en revisión',
  conflictText:
    'La referencia pertenece a otra compra. Contacta a soporte con tu comprobante.',
  unavailableTitle: 'Esta recarga aún no está disponible',
  unavailableText:
    'Vuelve a la lista de paquetes o intenta de nuevo más tarde.',
  expiredTitle: 'La cotización venció',
  expiredText:
    'El monto en bolívares cambió. Vuelve a la lista de paquetes para actualizarlo.',
  retryableTitle: 'No pudimos verificar el pago',
  retryableText: 'Reintenta en unos minutos.',
  validationTitle: 'Revisa los datos',
  validationText: 'Corrige los campos marcados e intenta de nuevo.',
  refusedTitle: 'No encontramos el pago',
  refusedText:
    'Verifica la referencia y el monto. Si el monto no coincide, revisa el total a pagar.',
  expectedAmount: 'Monto esperado: {amount}',
  backToPricing: 'Volver a los paquetes',
  retry: 'Reintentar',
  statusErrorTitle: 'No pudimos consultar el estado',
  statusErrorText: 'Reintenta o contacta a soporte con tu identificador.',
} as const;

export const checkoutDocumentTypeLabels: Record<CheckoutDocumentType, string> =
  {
    V: 'Venezolano',
    E: 'Extranjero',
    J: 'Jurídico',
    G: 'Gubernamental',
    P: 'Pasaporte',
    C: 'Consejo Comunal',
  };

export interface CheckoutFailureCopy {
  readonly title: string;
  readonly text: string;
}

export const checkoutFailureCopy: Record<
  NonNullable<CheckoutFailureKind>,
  CheckoutFailureCopy
> = {
  validation: {
    title: checkoutCopy.validationTitle,
    text: checkoutCopy.validationText,
  },
  refused: {
    title: checkoutCopy.refusedTitle,
    text: checkoutCopy.refusedText,
  },
  conflict: {
    title: checkoutCopy.conflictTitle,
    text: checkoutCopy.conflictText,
  },
  unavailable: {
    title: checkoutCopy.unavailableTitle,
    text: checkoutCopy.unavailableText,
  },
  retryable: {
    title: checkoutCopy.retryableTitle,
    text: checkoutCopy.retryableText,
  },
  expired: {
    title: checkoutCopy.expiredTitle,
    text: checkoutCopy.expiredText,
  },
  status: {
    title: checkoutCopy.statusErrorTitle,
    text: checkoutCopy.statusErrorText,
  },
};

export const checkoutCodeCopy: Partial<Record<EmergencyErrorCode, string>> = {
  checkout_validation_failed:
    'Revisa los datos del comprador y del pago e intenta de nuevo.',
  validation_failed:
    'Revisa los datos del comprador y del pago e intenta de nuevo.',
  unauthenticated: 'Tu sesión expiró. Vuelve a abrir el panel.',
  csrf_failed: 'La sesión de pago expiró. Reintenta desde el panel.',
  payment_mismatch: 'El monto reportado no coincide con el total a pagar.',
  payment_not_found: 'No encontramos el pago con esa referencia.',
  payment_not_settled: 'El pago aún no está acreditado por el banco.',
  payment_already_claimed:
    'La referencia del pago pertenece a otra compra. Contacta a soporte.',
  checkout_not_available: 'La compra de paquetes está deshabilitada.',
  pack_unavailable: 'Este paquete no está disponible para compra.',
  currency_unsupported: 'La moneda de la compra no está soportada.',
  delivery_limit: 'La cantidad solicitada supera el límite permitido.',
  quote_expired: 'El monto en bolívares cambió. Actualiza la cotización.',
  exchange_rate_unavailable:
    'No pudimos obtener la tasa de cambio. Reintenta en unos minutos.',
  quote_unavailable:
    'No pudimos calcular el monto en bolívares. Reintenta en unos minutos.',
  payment_provider_unavailable:
    'El proveedor de pagos no responde. Reintenta en unos minutos.',
  purchase_not_found: 'No encontramos esa compra.',
  status_not_allowed: 'No tienes permiso para consultar esa compra.',
  rate_limited: 'Demasiados intentos. Espera un momento y reintenta.',
  upstream_error:
    'El servicio de pagos no está disponible. Reintenta en unos minutos.',
  internal_error: 'Ocurrió un error interno. Reintenta en unos minutos.',
  network: 'Revisa tu conexión e intenta de nuevo.',
};

export function checkoutFailureText(
  kind: NonNullable<CheckoutFailureKind>,
  code: EmergencyErrorCode | null,
): string {
  if (code !== null && checkoutCodeCopy[code] !== undefined) {
    return checkoutCodeCopy[code] ?? checkoutFailureCopy[kind].text;
  }

  return checkoutFailureCopy[kind].text;
}
