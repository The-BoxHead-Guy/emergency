import type {
  CheckoutConfigResponse,
  CheckoutResultPayload,
  CheckoutStatusResponse,
} from '@/core/bff-types';
import type { CheckoutMethod, CheckoutWireMethod } from '@/core/checkout-codes';
import type {
  CheckoutBank,
  CreditPack,
  CreditPackQuote,
  CreditsState,
} from '@/core/credits';
import type { PricingQueryDescriptor } from '@/core/pricing-cache';

export type { CheckoutMethod, CheckoutWireMethod } from '@/core/checkout-codes';

export type EmergencyPhaseName =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'activating'
  | 'simulating'
  | 'active'
  | 'refreshing'
  | 'aborting'
  | 'error';

/**
 * The lifecycle phase. It is a discriminated union so consumers can switch on
 * `kind` and read the data that belongs to that phase without casting.
 */
export type EmergencyPhase =
  | { kind: 'idle' }
  | { kind: 'initializing' }
  | { kind: 'ready' }
  | { kind: 'activating' }
  | { kind: 'simulating' }
  | { kind: 'active'; emergencyId: string; simulated: boolean }
  | { kind: 'refreshing'; emergencyId: string }
  | { kind: 'aborting'; emergencyId: string }
  | { kind: 'error'; error: EmergencyError };

export type ResponderStatus =
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export interface ResponderMessage {
  readonly content: string;
  readonly sentAt: string | null;
}

export interface Responder {
  readonly phone: string;
  readonly name: string;
  readonly status: ResponderStatus;
  readonly sent: boolean;
  readonly delivered: boolean;
  readonly read: boolean;
  readonly failed: boolean;
  readonly messageId: string | null;
  readonly sentAt: string | null;
  readonly deliveredAt: string | null;
  readonly readAt: string | null;
  readonly lastMessage: ResponderMessage | null;
}

export interface EmergencyFailure {
  readonly phone: string;
  readonly message: string;
  readonly status: number | null;
}

export type MessageKind = 'info' | 'success' | 'warning' | 'error';

export interface Message {
  readonly id: string;
  readonly kind: MessageKind;
  readonly text: string;
  readonly createdAt: number;
}

export const EMERGENCY_ERROR_CODES = [
  'configuration',
  'network',
  'cancelled',
  'invalid_response',
  'invalid_transition',
  'destroyed',
  'geolocation_denied',
  'geolocation_unavailable',
  'geolocation_timeout',
  'geolocation_unsupported',
  'validation_failed',
  'invalid_code',
  'inactive_code',
  'unauthenticated',
  'csrf_failed',
  'cross_origin_denied',
  'rate_limited',
  'not_found',
  'method_not_allowed',
  'emergency_already_active',
  'emergency_forbidden',
  'emergency_not_found',
  'missing_emergency_contacts',
  'missing_medical_profile',
  'whatsapp_delivery_failed',
  'insufficient_credits',
  'upstream_error',
  'internal_error',
  'emergency_error',
  'checkout_not_available',
  'checkout_validation_failed',
  'pack_unavailable',
  'quote_expired',
  'payment_already_claimed',
  'payment_mismatch',
  'payment_not_found',
  'payment_not_settled',
  'currency_unsupported',
  'delivery_limit',
  'purchase_not_found',
  'status_not_allowed',
  'payment_provider_unavailable',
  'quote_unavailable',
  'exchange_rate_unavailable',
  'unknown',
] as const;

export type EmergencyErrorCode = (typeof EMERGENCY_ERROR_CODES)[number];

export interface EmergencyError {
  readonly code: EmergencyErrorCode;
  readonly message: string;
  readonly status: number | null;
  readonly requestId: string | null;
  readonly details: unknown;
  readonly cause: unknown;
}

export interface EmergencyFallback {
  readonly phone: string;
  readonly label: string;
}

export interface EmergencyTheme {
  readonly accent?: string;
  readonly accentContrast?: string;
  readonly surface?: string;
  readonly text?: string;
  readonly muted?: string;
  readonly radius?: string;
}

export interface EmergencyFontFamilyFlags {
  /** Loads the Google Sans family. Defaults to `true`. */
  readonly googleSans?: boolean;
  /** Loads the Montserrat family. Defaults to `true`. */
  readonly montserrat?: boolean;
  /** Loads the Poppins family. Defaults to `true`. */
  readonly poppins?: boolean;
}

export interface EmergencyFontLoading {
  /** Master switch for the runtime font request. Defaults to `true`. */
  readonly load?: boolean;
  /** Per-family switches. Every family defaults to `true`. */
  readonly fonts?: EmergencyFontFamilyFlags;
}

/** Options shared by the on-demand credit requests. */
export interface CreditsFetchOptions {
  /** Keeps visible data and skips the loading state while revalidating. */
  readonly silent?: boolean;
}

/** Options for the pack catalog request. */
export interface PricingFetchOptions extends CreditsFetchOptions {
  /** Ignores the cache window and revalidates the catalog once. */
  readonly force?: boolean;
}

/** Lifecycle of the BFF pack catalog shown by the pricing screen. */
export type PricingStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface PricingState {
  readonly status: PricingStatus;
  readonly packs: readonly CreditPack[];
  readonly error: EmergencyError | null;
}

export type CheckoutStatus =
  | 'idle'
  | 'submitting'
  | 'verifying'
  | 'success'
  | 'pending'
  | 'error';

/** Why a checkout stopped, used to choose the recovery copy and actions. */
export type CheckoutFailureKind =
  | 'validation'
  | 'refused'
  | 'conflict'
  | 'unavailable'
  | 'retryable'
  | 'expired'
  | 'status'
  | null;

export type CheckoutBanksStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Background lifecycle of the credit grant after the purchase is confirmed.
 */
export type CheckoutCreditsStatus =
  | 'idle'
  | 'pending'
  | 'retrying'
  | 'confirmed'
  | 'failed';

export type CheckoutDestinationsStatus = 'idle' | 'loading' | 'ready' | 'error';

export type CheckoutDocumentType = 'V' | 'E' | 'J' | 'G' | 'P' | 'C';

interface CheckoutDestinationBase {
  readonly id: number | string;
  readonly label: string;
  readonly bankCode: string;
  readonly bankName: string;
  readonly beneficiary: string;
  readonly rif: string;
  readonly qrUrl: string | null;
  readonly isActive: boolean;
  readonly updatedAt: string | null;
}

export interface CheckoutMobilePaymentDestination extends CheckoutDestinationBase {
  readonly rail: 'mobile_payment';
  readonly details: {
    readonly phone: string;
  };
}

export interface CheckoutBankTransferDestination extends CheckoutDestinationBase {
  readonly rail: 'bank_transfer';
  readonly details: {
    readonly accountType: string;
    readonly accountNumber: string;
    readonly accountEmail: string;
  };
}

export type CheckoutDestination =
  | CheckoutMobilePaymentDestination
  | CheckoutBankTransferDestination;

export interface CheckoutBuyer {
  readonly name: string;
  readonly documentType: CheckoutDocumentType;
  readonly documentNumber: string;
  readonly email: string;
  readonly phone: string;
  readonly billingAddress: string;
}

export interface CheckoutPayment {
  readonly method: CheckoutWireMethod;
  readonly bankCode: string;
  readonly bankReference: string;
  readonly payerPhone: string | null;
  readonly paidAt: string;
}

/** Buyer and payment data collected by the checkout screen. */
export interface CheckoutSubmission {
  readonly pack: string;
  readonly buyer: CheckoutBuyer;
  readonly payment: CheckoutPayment;
}

export interface CheckoutState {
  readonly status: CheckoutStatus;
  readonly creditsStatus: CheckoutCreditsStatus;
  readonly packId: string | null;
  readonly quote: CreditPackQuote | null;
  readonly config: CheckoutConfigResponse | null;
  readonly banks: readonly CheckoutBank[];
  readonly banksStatus: CheckoutBanksStatus;
  readonly destinations: readonly CheckoutDestination[];
  readonly destinationsStatus: CheckoutDestinationsStatus;
  readonly destinationsRail: CheckoutMethod | null;
  readonly result: CheckoutResultPayload | null;
  readonly statusDetail: CheckoutStatusResponse | null;
  readonly error: EmergencyError | null;
  readonly failureKind: CheckoutFailureKind;
}

export interface EmergencyGeolocation {
  readonly latitude: number;
  readonly longitude: number;
  readonly accuracy?: number;
}

export interface EmergencyRealtimeConfig {
  /** Public Pusher app key supplied by the host. */
  readonly key: string;
  /** Pusher cluster that serves the app key. */
  readonly cluster: string;
  /**
   * Channel name pattern. `{phone}` is replaced with the responder phone in
   * digits-only form. Defaults to `whatsapp.{phone}`.
   */
  readonly channelPattern?: string;
}

export interface EmergencyConfig {
  /** Full BFF route prefix, for example `https://example.com/de-bff/emergency`. */
  readonly bffBaseUrl: string;
  /** 6-character identity code supplied by the host. */
  readonly code: string;
  /** Optional phone number shown when geolocation or activation fails. */
  readonly fallback?: EmergencyFallback;
  /** Optional theme values mapped to `--de-emergency-*` CSS variables. */
  readonly theme?: EmergencyTheme;
  /**
   * Optional runtime loading of the panel's Google Fonts. The client injects
   * the stylesheet once, before the first paint. Defaults to loading every
   * family.
   */
  readonly fontLoading?: EmergencyFontLoading;
  /** BCP 47 locale used for dates and numbers. Defaults to `es`. */
  readonly locale?: string;
  /** Geolocation timeout in milliseconds. Defaults to 8000. */
  readonly geolocationTimeoutMs?: number;
  /** Request timeout in milliseconds. Defaults to 15000. */
  readonly requestTimeoutMs?: number;
  /**
   * Public Pusher values supplied by the host. When omitted, the client stays
   * in pull mode and never opens a realtime connection.
   */
  readonly realtime?: EmergencyRealtimeConfig;
}

export interface EmergencySnapshot {
  readonly emergencyId: string;
  readonly code: string | null;
  readonly active: boolean;
  readonly simulated: boolean;
  readonly reporterPhone: string | null;
  readonly responders: readonly Responder[];
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
  readonly raw: Readonly<Record<string, unknown>>;
}

export type EmergencyOperation =
  | 'mount'
  | 'session'
  | 'resume'
  | 'activate'
  | 'simulate'
  | 'refresh'
  | 'abort'
  | 'geolocation'
  | 'realtime'
  | 'checkout';

export type PanelOpenReason = 'trigger' | 'activate' | 'resume' | 'manual';
export type PanelCloseReason =
  | 'escape'
  | 'close'
  | 'abort'
  | 'destroy'
  | 'manual';

export interface EmergencyEventMap {
  'session:ready': { readonly code: string; readonly expiresIn: number };
  'emergency:location': {
    readonly geolocation: EmergencyGeolocation;
  };
  'emergency:activated': {
    readonly snapshot: EmergencySnapshot;
    readonly geolocation: EmergencyGeolocation;
  };
  'emergency:simulated': {
    readonly responders: readonly Responder[];
    readonly failures: readonly EmergencyFailure[];
    readonly geolocation: EmergencyGeolocation;
  };
  'emergency:resumed': { readonly snapshot: EmergencySnapshot };
  'emergency:updated': { readonly snapshot: EmergencySnapshot };
  'emergency:aborted': {
    readonly emergencyId: string;
    readonly responders: readonly Responder[];
  };
  'emergency:failed': {
    readonly error: EmergencyError;
    readonly operation: EmergencyOperation;
  };
  'emergency:fallback': {
    readonly error: EmergencyError;
    readonly fallback: EmergencyFallback | null;
  };
  'panel:opened': { readonly reason: PanelOpenReason };
  'panel:closed': { readonly reason: PanelCloseReason };
}

export type EmergencyEventName = keyof EmergencyEventMap;

export type EmergencyEventHandler<K extends EmergencyEventName> = (
  payload: EmergencyEventMap[K],
) => void;

export type RealtimeStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'unavailable';

export interface AbortResult {
  readonly ok: boolean;
  readonly message: string;
  readonly at: number;

  /** Upstream error code when the abort failed. */
  readonly code?: EmergencyErrorCode;
  /** Whether only some contacts were notified before the abort completed. */
  readonly partial?: boolean;
}

export interface SimulationResult {
  readonly ok: boolean;
  readonly message: string;
  readonly at: number;

  /** Upstream error code when the simulation failed. */
  readonly code?: EmergencyErrorCode;
  /** Whether only some contacts were notified. */
  readonly partial?: boolean;
}

export interface EmergencyClientState {
  readonly config: EmergencyConfig;
  readonly phase: EmergencyPhase;
  readonly panelOpen: boolean;
  readonly sessionReady: boolean;
  readonly resumeAvailable: boolean;
  readonly snapshot: EmergencySnapshot | null;
  readonly responders: readonly Responder[];
  readonly failures: readonly EmergencyFailure[];
  readonly messages: readonly Message[];
  readonly credits: CreditsState;
  readonly pricing: PricingState;
  readonly checkout: CheckoutState;
  readonly lastError: EmergencyError | null;
  readonly geolocation: EmergencyGeolocation | null;
  readonly geolocationError: EmergencyError | null;
  readonly contactPhone: string | null;
  readonly realtimeStatus: RealtimeStatus;
  readonly abortResult: AbortResult | null;
  readonly simulationResult: SimulationResult | null;
  readonly abortConfirmation: boolean;
  readonly simulationConfirmation: boolean;
  readonly destroyed: boolean;
}

export interface EmergencyClient {
  readonly pricingQuery: PricingQueryDescriptor;
  open(reason?: PanelOpenReason): void;
  close(reason?: PanelCloseReason): void;
  destroy(): void;
  getState(): EmergencyClientState;
  subscribe(listener: (state: EmergencyClientState) => void): () => void;
  on<K extends EmergencyEventName>(
    event: K,
    handler: EmergencyEventHandler<K>,
  ): () => void;
  off<K extends EmergencyEventName>(
    event: K,
    handler: EmergencyEventHandler<K>,
  ): void;
  ensureSession(): Promise<void>;
  resume(): Promise<void>;
  refreshCredits(options?: CreditsFetchOptions): Promise<void>;
  loadCreditHistory(
    page?: number,
    perPage?: number,
    options?: CreditsFetchOptions,
  ): Promise<void>;
  fetchPacks(options?: PricingFetchOptions): Promise<void>;
  beginCheckout(displayableId: string): Promise<boolean>;
  loadPaymentDestinations(rail: CheckoutMethod, bank?: string): Promise<void>;
  cancelPaymentDestinations(): void;
  submitCheckout(submission: CheckoutSubmission): Promise<void>;
  refreshCheckoutStatus(): Promise<void>;
  resetCheckout(): void;
  dismissResume(): void;
  activate(): Promise<void>;
  simulate(): Promise<void>;
  refresh(): Promise<void>;
  abort(): Promise<void>;
  requestAbortConfirmation(): void;
  cancelAbortConfirmation(): void;
  requestSimulationConfirmation(): void;
  cancelSimulationConfirmation(): void;
  dismissFeedback(): void;
  setContactPhone(phone: string | null): void;
}

export type EmergencyTrigger =
  | string
  | HTMLElement
  | ((open: () => void) => void | (() => void));

export interface EmergencyMountOptions extends EmergencyConfig {
  readonly root: HTMLElement | string;
  readonly trigger?: EmergencyTrigger;
  readonly onEvent?: <K extends EmergencyEventName>(
    event: K,
    payload: EmergencyEventMap[K],
  ) => void;
}
