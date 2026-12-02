import type { CheckoutMethod } from '@/core/checkout-codes';

export interface ConfigResponse {
  readonly route_prefix: string;
  readonly csrf_token: string;
}

export interface SessionRequest {
  readonly code: string;
}

export interface SessionResponse {
  readonly code: string;
  readonly csrf_token: string;
  readonly expires_in: number;
}

export interface ResponderMessagePayload {
  readonly content?: string | null;
  readonly sent_at?: string | null;
}

export interface ResponderPayload {
  readonly phone: string;
  readonly name: string;
  readonly sent: boolean;
  readonly delivered: boolean;
  readonly read: boolean;
  readonly failed: boolean;
  readonly message_id: string | null;
  readonly sent_at?: string | null;
  readonly delivered_at?: string | null;
  readonly read_at?: string | null;
  readonly last_messages?: readonly ResponderMessagePayload[] | null;
}

export interface FailurePayload {
  readonly phone: string;
  readonly message: string;
  readonly status?: number | null;
}

export interface EmergencyResultPayload {
  readonly emergency_id: string | null;
  readonly simulated: boolean;
  readonly reporter_phone?: string | null;
  readonly responders: readonly ResponderPayload[];
  readonly failures: readonly FailurePayload[];
  readonly partial_failure?: boolean;
  readonly total_failure?: boolean;
}

export type EmergencyPayload = Readonly<Record<string, unknown>>;

export interface CurrentResponse {
  readonly active: boolean;
  readonly emergency: EmergencyPayload | null;
}

export interface GeolocationRequest {
  readonly latitude: number;
  readonly longitude: number;
  readonly accuracy?: number;
}

export interface ActivateRequest {
  readonly geolocation?: GeolocationRequest;
  readonly reporter_phone?: string;
}

export interface SimulacrumRequest {
  readonly geolocation?: GeolocationRequest;
}

export interface RefreshResponse {
  readonly emergency: EmergencyPayload;
}

export interface AbortResponse extends EmergencyResultPayload {
  readonly deleted: boolean;
}

export interface CreditSummaryPayload {
  readonly code: string;
  readonly domain: string;
  readonly balance: number;
  readonly contacts_count: number;
  readonly rounds: number;
  readonly extra_alerts: number;
  readonly rounds_label: string;
}

export interface CreditSummaryResponse {
  readonly credit: CreditSummaryPayload;
}

export interface CreditHistoryPackagePayload {
  readonly id: string;
  readonly displayable_id: string;
  readonly name: string;
  readonly alerts: number;
}

export interface CreditHistoryItemPayload {
  readonly id: number;
  readonly type: string;
  readonly amount: number;
  readonly balance_after: number;
  readonly contacts_count: number;
  readonly rounds: number;
  readonly extra_alerts: number;
  readonly emergency_id: number | null;
  readonly reference: string | null;
  readonly created_at: string | null;
  /** Optional so an older BFF that omits these fields still maps. */
  readonly status?: string | null;
  readonly status_timestamp?: string | null;
  readonly seen?: boolean;
  readonly ref?: string | null;
  readonly reporter_phone?: string | null;
  readonly package?: CreditHistoryPackagePayload | null;
}

export interface CreditHistoryPaginationPayload {
  readonly total: number;
  readonly per_page: number;
  readonly current_page: number;
  readonly last_page: number;
}

export interface CreditHistoryResponse {
  readonly items: readonly CreditHistoryItemPayload[];
  readonly pagination?: CreditHistoryPaginationPayload;
}

/** Optional query for `GET /credits/history`. */
export interface CreditHistoryQuery {
  readonly page?: number;
  readonly perPage?: number;
}

export interface PackQuotePayload {
  readonly ready: boolean;
  readonly reason: string | null;
  readonly product_id: number | null;
  readonly currency: string;
  readonly price_usd: string;
  readonly exchange_rate: string;
  readonly rate_source: string;
  readonly rate_date: string | null;
  readonly tax_type: string;
  readonly net: string;
  readonly tax: string;
  readonly total: string;
  readonly raw_total: string;
  readonly adjustment: string;
  readonly catalog_tax_included: boolean;
  readonly quoted_at: string | null;
  readonly expires_at: string | null;
}

export interface PackPayload {
  readonly id: string;
  readonly displayable_id: string;
  readonly name: string;
  readonly alerts: number;
  readonly rounds: number;
  readonly contacts_per_round: number;
  readonly rounds_note: string | null;
  readonly is_featured: boolean;
  readonly badge_text: string | null;
  readonly domain: string;
  readonly price_per_alert?: string;
  readonly checkout: PackQuotePayload | null;
}

export interface PacksResponse {
  readonly packs: readonly PackPayload[];
}

export interface BankPayload {
  readonly code: string;
  readonly name: string;
}

export interface BanksResponse {
  readonly banks: readonly BankPayload[];
}

/** Optional filters for `GET /checkout/payment-destinations`. */
export interface PaymentDestinationsQuery {
  readonly rail?: CheckoutMethod;
  readonly bank?: string;
}

export interface PaymentDestinationPayload {
  readonly id: number | string;
  readonly rail: string;
  readonly label: string;
  readonly bank_code: string;
  readonly bank_name: string;
  readonly beneficiary: string;
  readonly rif: string;
  readonly details: Readonly<Record<string, unknown>>;
  readonly qr_url: string | null;
  readonly is_active: boolean;
  readonly updated_at: string | null;
}

export interface PaymentDestinationsResponse {
  readonly destinations: readonly PaymentDestinationPayload[];
}

export interface CheckoutTaxPayload {
  readonly type: string;
  readonly rate: string;
}

export interface CheckoutConfigResponse {
  readonly enabled: boolean;
  readonly currency: string;
  readonly quote_ttl: number;
  readonly tax: CheckoutTaxPayload;
}

export interface CheckoutBuyerPayload {
  readonly name: string;
  readonly document_type: string;
  readonly document_number: string;
  readonly email: string;
  readonly phone: string;
  readonly billing_address: string;
}

export interface CheckoutPaymentPayload {
  readonly method: string;
  readonly bank_code: string;
  readonly bank_reference: string;
  readonly payer_phone: string | null;
  readonly payer_is_buyer?: boolean;
  readonly paid_at: string;
}

export interface CheckoutRequestPayload {
  readonly pack: string;
  readonly quote_total: string;
  readonly buyer: CheckoutBuyerPayload;
  readonly payment: CheckoutPaymentPayload;
}

export interface CheckoutCreditsPayload {
  readonly alerts: number;
  readonly target_code: string;
}

export interface CheckoutResultPayload {
  readonly purchase_id: string;
  readonly status: string;
  readonly reason: string | null;
  readonly retryable: boolean;
  readonly expected_amount: string | null;
  readonly credits: CheckoutCreditsPayload | null;
}

export interface CheckoutStagePayload {
  readonly status: string;
  readonly attempts: number;
  readonly finished_at: string | null;
}

export interface CheckoutStatusCreditsPayload {
  readonly alerts: number;
  readonly target_code: string;
  readonly confirmed: boolean;
  readonly balance: number | null;
  readonly rounds: number | null;
}

export interface CheckoutStatusResponse {
  readonly purchase_id: string;
  readonly status: string;
  readonly billing: CheckoutStagePayload | null;
  readonly stages: {
    readonly recharge?: CheckoutStagePayload | null;
  };
  readonly credits: CheckoutStatusCreditsPayload | null;
}

export interface ErrorEnvelope {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: unknown;
    readonly request_id?: string;
  };
}

export type BffClientMethod =
  | 'session'
  | 'current'
  | 'credits'
  | 'creditHistory'
  | 'activate'
  | 'simulacrum'
  | 'refresh'
  | 'abort'
  | 'config'
  | 'packs'
  | 'banks'
  | 'checkoutConfig'
  | 'paymentDestinations'
  | 'submitCheckout'
  | 'fetchCheckoutStatus';

export interface BffClient {
  config(signal?: AbortSignal): Promise<ConfigResponse>;
  session(code: string, signal?: AbortSignal): Promise<SessionResponse>;
  current(signal?: AbortSignal): Promise<CurrentResponse>;
  credits(signal?: AbortSignal): Promise<CreditSummaryResponse>;
  creditHistory(
    query?: CreditHistoryQuery,
    signal?: AbortSignal,
  ): Promise<CreditHistoryResponse>;
  activate(
    request: ActivateRequest,
    signal?: AbortSignal,
    idempotencyKey?: string,
  ): Promise<EmergencyResultPayload>;
  simulacrum(
    request: SimulacrumRequest,
    signal?: AbortSignal,
    idempotencyKey?: string,
  ): Promise<EmergencyResultPayload>;
  refresh(emergencyId: string, signal?: AbortSignal): Promise<RefreshResponse>;
  abort(emergencyId: string, signal?: AbortSignal): Promise<AbortResponse>;
  packs(signal?: AbortSignal): Promise<PacksResponse>;
  banks(signal?: AbortSignal): Promise<BanksResponse>;
  checkoutConfig(signal?: AbortSignal): Promise<CheckoutConfigResponse>;
  paymentDestinations(
    query?: PaymentDestinationsQuery,
    signal?: AbortSignal,
  ): Promise<PaymentDestinationsResponse>;
  submitCheckout(
    request: CheckoutRequestPayload,
    signal?: AbortSignal,
  ): Promise<CheckoutResultPayload>;
  fetchCheckoutStatus(
    purchaseId: string,
    signal?: AbortSignal,
  ): Promise<CheckoutStatusResponse>;
  destroy(): void;
}
