import type {
  AbortResponse,
  BanksResponse,
  CheckoutConfigResponse,
  CheckoutResultPayload,
  CheckoutStatusResponse,
  ConfigResponse,
  CreditHistoryResponse,
  CreditSummaryResponse,
  CurrentResponse,
  EmergencyResultPayload,
  ErrorEnvelope,
  FailurePayload,
  PackQuotePayload,
  PacksResponse,
  PaymentDestinationsResponse,
  PaymentDestinationPayload,
  RefreshResponse,
  ResponderPayload,
  SessionResponse,
} from '@/core/bff-types';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isArrayOf<T>(
  value: unknown,
  guard: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

export function isConfigResponse(value: unknown): value is ConfigResponse {
  return (
    isRecord(value) &&
    isString(value['route_prefix']) &&
    isString(value['csrf_token'])
  );
}

export function isSessionResponse(value: unknown): value is SessionResponse {
  return (
    isRecord(value) &&
    isString(value['code']) &&
    isString(value['csrf_token']) &&
    isFiniteNumber(value['expires_in'])
  );
}

export function isResponderPayload(value: unknown): value is ResponderPayload {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isString(value['phone']) &&
    isString(value['name']) &&
    isBoolean(value['sent']) &&
    isBoolean(value['delivered']) &&
    isBoolean(value['read']) &&
    isBoolean(value['failed']) &&
    (value['message_id'] === null || isString(value['message_id']))
  );
}

export function isFailurePayload(value: unknown): value is FailurePayload {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isString(value['phone']) &&
    isString(value['message']) &&
    (value['status'] === undefined ||
      value['status'] === null ||
      isFiniteNumber(value['status']))
  );
}

export function isEmergencyResultPayload(
  value: unknown,
): value is EmergencyResultPayload {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (value['emergency_id'] === null || isString(value['emergency_id'])) &&
    isBoolean(value['simulated']) &&
    isArrayOf(value['responders'], isResponderPayload) &&
    isArrayOf(value['failures'], isFailurePayload)
  );
}

export function isCurrentResponse(value: unknown): value is CurrentResponse {
  if (!isRecord(value) || !isBoolean(value['active'])) {
    return false;
  }

  return (
    value['emergency'] === null ||
    (isRecord(value['emergency']) && !Array.isArray(value['emergency']))
  );
}

export function isRefreshResponse(value: unknown): value is RefreshResponse {
  return isRecord(value) && isRecord(value['emergency']);
}

export function isCreditSummaryResponse(
  value: unknown,
): value is CreditSummaryResponse {
  return isRecord(value) && isRecord(value['credit']);
}

/** Checks the credit history envelope: a record with an items array. */
export function isCreditHistoryResponse(
  value: unknown,
): value is CreditHistoryResponse {
  return isRecord(value) && Array.isArray(value['items']);
}

export function isAbortResponse(value: unknown): value is AbortResponse {
  return (
    isEmergencyResultPayload(value) &&
    isRecord(value) &&
    isBoolean(value['deleted'])
  );
}

function isPackQuotePayload(value: unknown): value is PackQuotePayload {
  if (!isRecord(value)) {
    return false;
  }

  const common =
    isBoolean(value['ready']) &&
    (value['reason'] === null || isString(value['reason'])) &&
    (value['product_id'] === null || isFiniteNumber(value['product_id'])) &&
    isString(value['currency']) &&
    isString(value['price_usd']);

  if (!common || value['ready'] === false) {
    return common;
  }

  return (
    isString(value['exchange_rate']) &&
    isString(value['rate_source']) &&
    (value['rate_date'] === null || isString(value['rate_date'])) &&
    isString(value['tax_type']) &&
    isString(value['net']) &&
    isString(value['tax']) &&
    isString(value['total']) &&
    isString(value['raw_total']) &&
    isString(value['adjustment']) &&
    (value['discount'] === undefined ||
      value['discount'] === null ||
      isString(value['discount'])) &&
    isBoolean(value['catalog_tax_included']) &&
    (value['quoted_at'] === null || isString(value['quoted_at'])) &&
    (value['expires_at'] === null || isString(value['expires_at']))
  );
}

export function isPacksResponse(value: unknown): value is PacksResponse {
  if (!isRecord(value) || !Array.isArray(value['packs'])) {
    return false;
  }

  return value['packs'].every(
    (pack) =>
      isRecord(pack) &&
      isString(pack['id']) &&
      isString(pack['displayable_id']) &&
      isString(pack['name']) &&
      isFiniteNumber(pack['alerts']) &&
      (pack['checkout'] === null || isPackQuotePayload(pack['checkout'])),
  );
}

export function isBanksResponse(value: unknown): value is BanksResponse {
  if (!isRecord(value) || !Array.isArray(value['banks'])) {
    return false;
  }

  return value['banks'].every(
    (bank) =>
      isRecord(bank) && isString(bank['code']) && isString(bank['name']),
  );
}

function isPaymentDestinationPayload(
  value: unknown,
): value is PaymentDestinationPayload {
  if (!isRecord(value)) {
    return false;
  }

  const rail = value['rail'];
  const details = value['details'];

  if (
    (rail !== 'mobile_payment' && rail !== 'bank_transfer') ||
    !isRecord(details)
  ) {
    return false;
  }

  if (rail === 'mobile_payment' && !isString(details['phone'])) {
    return false;
  }

  if (
    rail === 'bank_transfer' &&
    (!isString(details['account_type']) ||
      !isString(details['account_number']) ||
      !isString(details['account_email']))
  ) {
    return false;
  }

  return (
    (isFiniteNumber(value['id']) || isString(value['id'])) &&
    isString(value['label']) &&
    isString(value['bank_code']) &&
    isString(value['bank_name']) &&
    isString(value['beneficiary']) &&
    isString(value['rif']) &&
    (value['qr_url'] === null || isString(value['qr_url'])) &&
    isBoolean(value['is_active']) &&
    (value['updated_at'] === null || isString(value['updated_at']))
  );
}

export function isPaymentDestinationsResponse(
  value: unknown,
): value is PaymentDestinationsResponse {
  return (
    isRecord(value) &&
    isArrayOf(value['destinations'], isPaymentDestinationPayload)
  );
}

export function isCheckoutConfigResponse(
  value: unknown,
): value is CheckoutConfigResponse {
  return (
    isRecord(value) &&
    isBoolean(value['enabled']) &&
    isString(value['currency']) &&
    isFiniteNumber(value['quote_ttl']) &&
    isRecord(value['tax']) &&
    isString(value['tax']['type']) &&
    isString(value['tax']['rate'])
  );
}

export function isCheckoutResultPayload(
  value: unknown,
): value is CheckoutResultPayload {
  return (
    isRecord(value) &&
    isString(value['purchase_id']) &&
    isString(value['status']) &&
    (value['reason'] === null || isString(value['reason'])) &&
    isBoolean(value['retryable']) &&
    (value['expected_amount'] === null || isString(value['expected_amount'])) &&
    (value['credits'] === null ||
      (isRecord(value['credits']) &&
        isFiniteNumber(value['credits']['alerts']) &&
        isString(value['credits']['target_code'])))
  );
}

export function isCheckoutStatusResponse(
  value: unknown,
): value is CheckoutStatusResponse {
  return (
    isRecord(value) &&
    isString(value['purchase_id']) &&
    isString(value['status']) &&
    isRecord(value['stages']) &&
    (value['billing'] === null || isRecord(value['billing'])) &&
    (value['stages']['recharge'] === undefined ||
      value['stages']['recharge'] === null ||
      isRecord(value['stages']['recharge'])) &&
    (value['credits'] === null ||
      (isRecord(value['credits']) &&
        isBoolean(value['credits']['confirmed']) &&
        isFiniteNumber(value['credits']['alerts']) &&
        isString(value['credits']['target_code'])))
  );
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (!isRecord(value) || !isRecord(value['error'])) {
    return false;
  }

  const error = value['error'];

  return (
    isString(error['code']) &&
    isString(error['message']) &&
    (error['details'] === undefined ||
      error['details'] === null ||
      isRecord(error['details']) ||
      Array.isArray(error['details'])) &&
    (error['request_id'] === undefined || isString(error['request_id']))
  );
}
