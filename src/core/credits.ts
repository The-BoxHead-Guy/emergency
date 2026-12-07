import { isRecord } from '@/core/guards';
import type {
  CheckoutDestination,
  CheckoutMethod,
  EmergencyError,
} from '@/core/types';

/** Normalized ledger movement kind. */
export type CreditHistoryKind =
  | 'recharge'
  | 'emergency'
  | 'abort'
  | 'simulacrum'
  | 'refund'
  | 'other';

export interface CreditSummary {
  readonly code: string;
  readonly domain: string;
  readonly balance: number;
  readonly contactsCount: number;
  readonly rounds: number;
  readonly extraAlerts: number;
  readonly roundsLabel: string;
}

/** Delivery state of the emergency message tied to a ledger movement. */
export type CreditDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export interface CreditHistoryPackage {
  readonly id: string;
  readonly displayableId: string;
  readonly name: string;
  readonly alerts: number;
}

/** Payment method bank served by the BFF `GET /banks`. */
export interface CheckoutBank {
  readonly code: string;
  readonly name: string;
}

/** VES quote and readiness the BFF attaches to each pack. */
export interface CreditPackQuote {
  readonly ready: boolean;
  readonly reason: string | null;
  readonly productId: number | null;
  readonly currency: string;
  readonly priceUsd: string;
  readonly exchangeRate: string;
  readonly rateSource: string;
  readonly rateDate: string | null;
  readonly taxType: string;
  readonly net: string;
  readonly tax: string;
  readonly total: string;
  readonly rawTotal: string;
  readonly adjustment: string;
  readonly discount?: string | null;
  readonly catalogTaxIncluded: boolean;
  readonly quotedAt: string | null;
  readonly expiresAt: string | null;
}

/**
 * Public catalog entry served by the BFF `GET /packs`. The USD price and the
 * VES quote come from the BFF; the library only displays them.
 */
export interface CreditPack {
  readonly id: string;
  readonly displayableId: string;
  readonly name: string;
  readonly alerts: number;
  readonly price: string;
  readonly currency: string;
  readonly taxIncluded: boolean;
  readonly pricePerAlert: string;
  readonly rounds: number;
  readonly contactsPerRound: number;
  readonly roundsNote: string | null;
  readonly isFeatured: boolean;
  readonly badgeText: string | null;
  readonly domain: string;
  readonly checkout: CreditPackQuote | null;
}

/** BFF `GET /packs` envelope. */
export interface CreditPacksResponse {
  readonly packs: readonly unknown[];
}

export interface CreditHistoryEntry {
  readonly id: string;
  readonly kind: CreditHistoryKind;
  /** Raw ledger type from the BFF. */
  readonly type: string;
  readonly amount: number;
  readonly balanceAfter: number;
  readonly contactsCount: number;
  readonly rounds: number;
  readonly extraAlerts: number;
  readonly emergencyId: string | number | null;
  readonly reference: string | null;
  readonly createdAt: string | null;
  /** `null` when the BFF sends an unknown or absent status. */
  readonly status: CreditDeliveryStatus | null;
  readonly statusTimestamp: string | null;
  readonly seen: boolean;
  /** Public operation identifier, distinct from `reference`. */
  readonly ref: string | null;
  readonly reporterPhone: string | null;
  readonly package: CreditHistoryPackage | null;
}

export interface CreditPagination {
  readonly total: number;
  readonly perPage: number;
  readonly currentPage: number;
  readonly lastPage: number;
}

export interface CreditHistoryPage {
  readonly entries: readonly CreditHistoryEntry[];
  readonly pagination: CreditPagination;
}

/** Current history page, falling back to the first page before any load. */
export function creditHistoryPage(credits: CreditsState): number {
  return credits.pagination?.currentPage ?? 1;
}

/** Lifecycle of one credit resource. */
export type CreditsStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Summary, history and status of both credit resources. */
export interface CreditsState {
  readonly credit: CreditSummary | null;
  readonly history: readonly CreditHistoryEntry[];
  readonly pagination: CreditPagination | null;
  readonly summaryStatus: CreditsStatus;
  readonly historyStatus: CreditsStatus;
  readonly error: EmergencyError | null;
}

export function createCreditsState(): CreditsState {
  return {
    credit: null,
    history: [],
    pagination: null,
    summaryStatus: 'idle',
    historyStatus: 'idle',
    error: null,
  };
}

/** Normalized post-payment grant state read from `GET /checkout/{id}`. */
export interface CheckoutCreditsOutcome {
  readonly confirmed: boolean;
  readonly failed: boolean;
  readonly balance: number | null;
  readonly rounds: number | null;
  readonly alerts: number | null;
}

/** Terminal credits phases derived from one status payload. */
export type CheckoutCreditsPhase = 'confirmed' | 'failed' | 'retrying' | null;

function readCreditsRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function readRecharge(status: unknown): Record<string, unknown> | null {
  const record = readCreditsRecord(status);

  if (record === null) {
    return null;
  }

  const stages = readCreditsRecord(record['stages']);

  return stages === null ? null : readCreditsRecord(stages['recharge']);
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Reads the grant outcome from an untrusted `GET /checkout/{id}` payload.
 * Malformed input yields an empty outcome instead of throwing.
 */
export function readCheckoutCredits(status: unknown): CheckoutCreditsOutcome {
  const record = readCreditsRecord(status) ?? {};
  const credits = readCreditsRecord(record['credits']);
  const recharge = readRecharge(status);
  const stageStatus = recharge?.['status'];

  return {
    confirmed: credits?.['confirmed'] === true || stageStatus === 'succeeded',
    failed: stageStatus === 'failed' || stageStatus === 'skipped',
    balance: readFiniteNumber(credits?.['balance']),
    rounds: readFiniteNumber(credits?.['rounds']),
    alerts: readFiniteNumber(credits?.['alerts']),
  };
}

/**
 * Maps one grant outcome to the next credits phase. `elapsed` is the time spent
 * polling; `retryAfter` is when an unconfirmed grant turns to `retrying`.
 */
export function resolveCheckoutCreditsPhase(
  outcome: CheckoutCreditsOutcome,
  current: string,
  elapsed: number,
  retryAfter: number,
): CheckoutCreditsPhase {
  if (outcome.confirmed) {
    return 'confirmed';
  }

  if (outcome.failed) {
    return 'failed';
  }

  return elapsed >= retryAfter && current === 'pending' ? 'retrying' : null;
}

const CHECKOUT_RAILS: readonly CheckoutMethod[] = [
  'mobile_payment',
  'bank_transfer',
];

const DELIVERY_STATUSES: readonly CreditDeliveryStatus[] = [
  'pending',
  'sent',
  'delivered',
  'read',
  'failed',
];

function readNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : fallback;
  }

  return fallback;
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function readText(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }

  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function readIdentifier(value: unknown): string | number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value !== '') {
    return value;
  }

  return null;
}

export function toCreditSummary(payload: unknown): CreditSummary {
  const raw = isRecord(payload) ? payload : {};

  return {
    code: readString(raw['code']),
    domain: readString(raw['domain']),
    balance: readNumber(raw['balance']),
    contactsCount: readNumber(raw['contacts_count']),
    rounds: readNumber(raw['rounds']),
    extraAlerts: readNumber(raw['extra_alerts']),
    roundsLabel: readString(raw['rounds_label']),
  };
}

function toKind(type: string): CreditHistoryKind {
  switch (type.toLowerCase()) {
    case 'recharge':
      return 'recharge';
    case 'emergency':
      return 'emergency';
    case 'abort':
      return 'abort';
    case 'simulacrum':
      return 'simulacrum';
    case 'refund':
      return 'refund';
    default:
      return 'other';
  }
}

function toDeliveryStatus(value: unknown): CreditDeliveryStatus | null {
  return DELIVERY_STATUSES.find((status) => status === value) ?? null;
}

function toSeen(value: unknown): boolean {
  return value === true;
}

function toPackage(value: unknown): CreditHistoryPackage | null {
  if (!isRecord(value)) {
    return null;
  }

  return {
    id: readString(value['id']),
    displayableId: readString(value['displayable_id']),
    name: readString(value['name']),
    alerts: readNumber(value['alerts']),
  };
}

export function toCreditHistoryEntry(payload: unknown): CreditHistoryEntry {
  const raw = isRecord(payload) ? payload : {};
  const type = readString(raw['type']);
  const id = readIdentifier(raw['id']);

  return {
    id: id === null ? '' : String(id),
    kind: toKind(type),
    type,
    amount: readNumber(raw['amount']),
    balanceAfter: readNumber(raw['balance_after']),
    contactsCount: readNumber(raw['contacts_count']),
    rounds: readNumber(raw['rounds']),
    extraAlerts: readNumber(raw['extra_alerts']),
    emergencyId: readIdentifier(raw['emergency_id']),
    reference: readText(raw['reference']),
    createdAt: readText(raw['created_at']),
    status: toDeliveryStatus(raw['status']),
    statusTimestamp: readText(raw['status_timestamp']),
    seen: toSeen(raw['seen']),
    ref: readText(raw['ref']),
    reporterPhone: readText(raw['reporter_phone']),
    package: toPackage(raw['package']),
  };
}

function toPagination(payload: unknown): CreditPagination {
  const raw = isRecord(payload) ? payload : {};

  return {
    total: readNumber(raw['total']),
    perPage: readNumber(raw['per_page']),
    currentPage: readNumber(raw['current_page'], 1),
    lastPage: readNumber(raw['last_page'], 1),
  };
}

export function toCreditHistoryPage(response: unknown): CreditHistoryPage {
  const raw = isRecord(response) ? response : {};
  const items = Array.isArray(raw['items']) ? raw['items'] : [];

  return {
    entries: items.map(toCreditHistoryEntry),
    pagination: toPagination(raw['pagination']),
  };
}

/**
 * Validates the BFF catalog envelope. A `{packs: [...]}` shape is accepted; the
 * client turns any other shape into an `invalid_response` error before
 * normalization.
 */
export function isCreditPacksResponse(
  value: unknown,
): value is CreditPacksResponse {
  return isRecord(value) && Array.isArray(value['packs']);
}

function readNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function toCreditPackQuote(value: unknown): CreditPackQuote | null {
  if (!isRecord(value)) {
    return null;
  }

  return {
    ready: readBoolean(value['ready']),
    reason: readText(value['reason']),
    productId: readNumberOrNull(value['product_id']),
    currency: readString(value['currency']),
    priceUsd: readString(value['price_usd']),
    exchangeRate: readString(value['exchange_rate']),
    rateSource: readString(value['rate_source']),
    rateDate: readText(value['rate_date']),
    taxType: readString(value['tax_type']),
    net: readString(value['net']),
    tax: readString(value['tax']),
    total: readString(value['total']),
    rawTotal: readString(value['raw_total']),
    adjustment: readString(value['adjustment']),
    discount: readText(value['discount']),
    catalogTaxIncluded: readBoolean(value['catalog_tax_included']),
    quotedAt: readText(value['quoted_at']),
    expiresAt: readText(value['expires_at']),
  };
}

export function toCreditPack(value: unknown): CreditPack {
  const raw = isRecord(value) ? value : {};
  const checkout = toCreditPackQuote(raw['checkout']);

  return {
    id: readString(raw['id']),
    displayableId: readString(raw['displayable_id']),
    name: readString(raw['name']),
    alerts: readNumber(raw['alerts']),
    price: checkout?.priceUsd ?? readText(raw['price']) ?? '',
    currency: readString(raw['currency']) || (checkout?.priceUsd ? 'USD' : ''),
    taxIncluded:
      checkout?.catalogTaxIncluded ?? readBoolean(raw['tax_included']),
    pricePerAlert: readText(raw['price_per_alert']) ?? '',
    rounds: readNumber(raw['rounds']),
    contactsPerRound: readNumber(raw['contacts_per_round']),
    roundsNote: readText(raw['rounds_note']),
    isFeatured: readBoolean(raw['is_featured']),
    badgeText: readText(raw['badge_text']),
    domain: readString(raw['domain']),
    checkout,
  };
}

/** Unwraps the BFF catalog envelope into normalized packs. */
export function toCreditPacks(payload: unknown): CreditPack[] {
  if (!isCreditPacksResponse(payload)) {
    return [];
  }

  return payload.packs.map(toCreditPack);
}

/** Finds a pack by `displayable_id`, falling back to the internal id. */
export function findCreditPack(
  packs: readonly CreditPack[],
  identifier: string,
): CreditPack | null {
  return (
    packs.find(
      (pack) => pack.displayableId === identifier || pack.id === identifier,
    ) ?? null
  );
}

export function toCheckoutBanks(value: unknown): CheckoutBank[] {
  if (!isRecord(value) || !Array.isArray(value['banks'])) {
    return [];
  }

  return value['banks'].filter(isRecord).map((bank) => ({
    code: readString(bank['code']),
    name: readString(bank['name']),
  }));
}

function toCheckoutRail(value: unknown): CheckoutMethod | null {
  return CHECKOUT_RAILS.find((rail) => rail === value) ?? null;
}

function toDestinationDetails(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }

  const details: Record<string, string> = {};

  for (const [key, entry] of Object.entries(value)) {
    const text = readText(entry);

    if (text !== null) {
      details[key] = text;
    }
  }

  return details;
}

/** Normalizes the BFF `GET /checkout/payment-destinations` envelope. */
export function toCheckoutDestinations(value: unknown): CheckoutDestination[] {
  if (!isRecord(value) || !Array.isArray(value['destinations'])) {
    return [];
  }

  const destinations: CheckoutDestination[] = [];

  for (const entry of value['destinations']) {
    if (!isRecord(entry)) {
      continue;
    }

    const rail = toCheckoutRail(entry['rail']);

    if (rail === null || entry['is_active'] !== true) {
      continue;
    }

    const details = toDestinationDetails(entry['details']);
    const base = {
      id: readIdentifier(entry['id']) ?? '',
      label: readString(entry['label']),
      bankCode: readString(entry['bank_code']),
      bankName: readString(entry['bank_name']),
      beneficiary: readString(entry['beneficiary']),
      rif: readString(entry['rif']),
      qrUrl: readText(entry['qr_url']),
      isActive: readBoolean(entry['is_active']),
      updatedAt: readText(entry['updated_at']),
    };

    if (rail === 'mobile_payment') {
      destinations.push({
        ...base,
        rail,
        details: { phone: details['phone'] ?? '' },
      });
    } else {
      destinations.push({
        ...base,
        rail,
        details: {
          accountType: details['account_type'] ?? '',
          accountNumber: details['account_number'] ?? '',
          accountEmail: details['account_email'] ?? '',
        },
      });
    }
  }

  return destinations;
}
