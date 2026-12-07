import { vi } from 'vitest';
import type {
  AbortResponse,
  BanksResponse,
  BffClient,
  CheckoutConfigResponse,
  CheckoutResultPayload,
  CheckoutStatusResponse,
  ConfigResponse,
  CreditHistoryResponse,
  CreditSummaryResponse,
  CurrentResponse,
  EmergencyResultPayload,
  PaymentDestinationsResponse,
  RefreshResponse,
  ResponderPayload,
  SessionResponse,
} from '@/core/bff-types';
import type { CreditPacksClient } from '@/core/credit-packs-client';
import type {
  PricingCache,
  PricingQueryDescriptor,
} from '@/core/pricing-cache';
import {
  createEmergencyController,
  type EmergencyController,
  type EmergencyControllerDeps,
} from '@/core/controller';
import type { CreditPack } from '@/core/credits';
import { checkoutQuote, creditPack } from '@/test/fixtures';

export { checkoutQuote, creditPack };
import type { EmergencyConfig } from '@/core/types';
import type { RealtimeHandlers, RealtimeProvider } from '@/core/realtime';

export const responders: ResponderPayload[] = [
  {
    phone: '573001234567',
    name: 'Ana Pérez',
    sent: true,
    delivered: true,
    read: false,
    failed: false,
    message_id: 'msg-1',
    sent_at: '2026-10-29T14:35:00.000Z',
    delivered_at: '2026-10-29T14:36:00.000Z',
    read_at: null,
    last_messages: [
      {
        content: 'Emergencia recibida, voy en camino.',
        sent_at: '2026-10-29T14:35:00.000Z',
      },
    ],
  },
  {
    phone: '573007654321',
    name: 'Carlos Ruiz',
    sent: true,
    delivered: false,
    read: false,
    failed: false,
    message_id: 'msg-2',
    sent_at: '2026-10-29T14:35:00.000Z',
    delivered_at: null,
    read_at: null,
    last_messages: [
      { content: 'Enterado.', sent_at: '2026-10-29T14:35:00.000Z' },
    ],
  },
];

export const activeEmergency = {
  emergency_id: 'emg-1',
  id: 'emg-1',
  is_active: true,
  initiator_id: 'DABC12',
  responders,
  created_at: '2026-10-28T10:00:00Z',
  updated_at: '2026-10-28T10:01:00Z',
};

export const creditSummaryResponse: CreditSummaryResponse = {
  credit: {
    code: 'DABC12',
    domain: 'emergency',
    balance: 173,
    contacts_count: 3,
    rounds: 57,
    extra_alerts: 2,
    rounds_label: '57 rounds',
  },
};

export const creditHistoryResponse: CreditHistoryResponse = {
  items: [
    {
      id: 1,
      type: 'recharge',
      amount: 173,
      balance_after: 173,
      contacts_count: 3,
      rounds: 57,
      extra_alerts: 2,
      emergency_id: null,
      reference: 'recharge:DEMO0001',
      created_at: '2026-11-16T09:30:00+00:00',
      status: 'read',
      status_timestamp: '2026-11-16T09:31:00.000000Z',
      seen: true,
      ref: 'SYS-000000001',
      reporter_phone: null,
      package: {
        id: '01m87evag4pjrz20pzqjgykz5j',
        displayable_id: 'emergency-alerts-100',
        name: 'PAQUETE',
        alerts: 100,
      },
    },
    {
      id: 2,
      type: 'emergency',
      amount: -3,
      balance_after: 170,
      contacts_count: 3,
      rounds: 56,
      extra_alerts: 2,
      emergency_id: 501,
      reference: 'emergency:EMG000501',
      created_at: '2026-11-15T18:10:00+00:00',
      status: null,
      status_timestamp: null,
      seen: false,
      ref: 'SYS-000000501',
      reporter_phone: '573001234567',
      package: null,
    },
    {
      id: 3,
      type: 'simulacrum',
      amount: 0,
      balance_after: 170,
      contacts_count: 3,
      rounds: 56,
      extra_alerts: 2,
      emergency_id: null,
      reference: 'simulacrum:SIM000001',
      created_at: '2026-11-14T12:00:00+00:00',
      status: 'delivered',
      status_timestamp: '2026-11-14T12:01:00.000000Z',
      seen: false,
      ref: 'SYS-000000777',
      reporter_phone: '573007654321',
      package: null,
    },
    {
      id: 4,
      type: 'refund',
      amount: 5,
      balance_after: 175,
      contacts_count: 3,
      rounds: 58,
      extra_alerts: 2,
      emergency_id: null,
      reference: 'refund:DEMO0002',
      created_at: '2026-11-13T08:45:00+00:00',
      status: null,
      status_timestamp: null,
      seen: false,
      ref: 'SYS-000000778',
      reporter_phone: null,
      package: null,
    },
  ],
  pagination: {
    total: 4,
    per_page: 15,
    current_page: 1,
    last_page: 1,
  },
};

export interface FakePacks extends CreditPacksClient {
  fetchCreditPacks: ReturnType<
    typeof vi.fn<CreditPacksClient['fetchCreditPacks']>
  >;
  clearCache: ReturnType<typeof vi.fn<CreditPacksClient['clearCache']>>;
}

export function createFakePacks(
  packs: readonly CreditPack[] = [creditPack],
): FakePacks {
  return {
    fetchCreditPacks: vi.fn<CreditPacksClient['fetchCreditPacks']>(
      async () => packs,
    ),
    clearCache: vi.fn<CreditPacksClient['clearCache']>(),
  };
}

export interface FakePricingCache extends PricingCache {
  fetchQuery: ReturnType<typeof vi.fn<PricingCache['fetchQuery']>>;
  clear: ReturnType<typeof vi.fn<PricingCache['clear']>>;
  readonly networkCalls: number;
}

/** In-memory `PricingCache` for core tests. */
export function createFakePricingCache(
  options: {
    readonly now?: () => number;
  } = {},
): FakePricingCache {
  const now = options.now ?? (() => Date.now());
  const entries = new Map<
    string,
    { readonly packs: readonly CreditPack[]; readonly updatedAt: number }
  >();
  const keyOf = (queryKey: readonly unknown[]): string =>
    JSON.stringify(queryKey);
  let networkCalls = 0;

  const fetchQuery = vi.fn<PricingCache['fetchQuery']>(
    async (descriptor: PricingQueryDescriptor) => {
      const key = keyOf(descriptor.queryKey);
      const entry = entries.get(key);

      if (
        entry !== undefined &&
        now() - entry.updatedAt < descriptor.staleTime
      ) {
        return entry.packs;
      }

      const packs = await descriptor.queryFn();
      networkCalls += 1;
      entries.set(key, { packs, updatedAt: now() });

      return packs;
    },
  );

  return {
    fetchQuery,
    clear: vi.fn<PricingCache['clear']>((queryKey) => {
      entries.delete(keyOf(queryKey));
    }),
    get networkCalls() {
      return networkCalls;
    },
  };
}

export const config: EmergencyConfig = {
  bffBaseUrl: 'https://example.test/de-bff/emergency',
  code: 'DABC12',
  fallback: { phone: '+57 300 123 4567', label: 'Línea de emergencia' },
  geolocationTimeoutMs: 1000,
  realtime: { key: 'demo-key', cluster: 'us2' },
};

export interface FakeBff extends BffClient {
  config: ReturnType<typeof vi.fn<BffClient['config']>>;
  session: ReturnType<typeof vi.fn<BffClient['session']>>;
  current: ReturnType<typeof vi.fn<BffClient['current']>>;
  credits: ReturnType<typeof vi.fn<BffClient['credits']>>;
  creditHistory: ReturnType<typeof vi.fn<BffClient['creditHistory']>>;
  activate: ReturnType<typeof vi.fn<BffClient['activate']>>;
  simulacrum: ReturnType<typeof vi.fn<BffClient['simulacrum']>>;
  refresh: ReturnType<typeof vi.fn<BffClient['refresh']>>;
  abort: ReturnType<typeof vi.fn<BffClient['abort']>>;
  packs: ReturnType<typeof vi.fn<BffClient['packs']>>;
  banks: ReturnType<typeof vi.fn<BffClient['banks']>>;
  checkoutConfig: ReturnType<typeof vi.fn<BffClient['checkoutConfig']>>;
  paymentDestinations: ReturnType<
    typeof vi.fn<BffClient['paymentDestinations']>
  >;
  submitCheckout: ReturnType<typeof vi.fn<BffClient['submitCheckout']>>;
  fetchCheckoutStatus: ReturnType<
    typeof vi.fn<BffClient['fetchCheckoutStatus']>
  >;
  destroy: ReturnType<typeof vi.fn<BffClient['destroy']>>;
}

export function createFakeBff(overrides: Partial<BffClient> = {}): FakeBff {
  const defaults: BffClient = {
    config: vi.fn<BffClient['config']>(async (): Promise<ConfigResponse> => ({
      route_prefix: '/de-bff/emergency',
      csrf_token: 'csrf-1',
    })),
    session: vi.fn<BffClient['session']>(
      async (): Promise<SessionResponse> => ({
        code: 'DABC12',
        csrf_token: 'csrf-2',
        expires_in: 3600,
      }),
    ),
    current: vi.fn<BffClient['current']>(
      async (): Promise<CurrentResponse> => ({
        active: false,
        emergency: null,
      }),
    ),
    credits: vi.fn<BffClient['credits']>(
      async (): Promise<CreditSummaryResponse> => creditSummaryResponse,
    ),
    creditHistory: vi.fn<BffClient['creditHistory']>(
      async (): Promise<CreditHistoryResponse> => creditHistoryResponse,
    ),
    activate: vi.fn<BffClient['activate']>(
      async (): Promise<EmergencyResultPayload> => ({
        emergency_id: 'emg-1',
        simulated: false,
        responders,
        failures: [],
        partial_failure: false,
        total_failure: false,
      }),
    ),
    simulacrum: vi.fn<BffClient['simulacrum']>(
      async (): Promise<EmergencyResultPayload> => ({
        emergency_id: null,
        simulated: true,
        responders,
        failures: [],
        partial_failure: false,
        total_failure: false,
      }),
    ),
    refresh: vi.fn<BffClient['refresh']>(
      async (): Promise<RefreshResponse> => ({
        emergency: activeEmergency,
      }),
    ),
    abort: vi.fn<BffClient['abort']>(async (): Promise<AbortResponse> => ({
      emergency_id: 'emg-1',
      deleted: true,
      simulated: false,
      responders,
      failures: [],
    })),
    packs: vi.fn<BffClient['packs']>(async () => ({
      packs: [
        {
          id: creditPack.id,
          displayable_id: creditPack.displayableId,
          name: creditPack.name,
          alerts: creditPack.alerts,
          rounds: creditPack.rounds,
          contacts_per_round: creditPack.contactsPerRound,
          rounds_note: creditPack.roundsNote,
          is_featured: creditPack.isFeatured,
          badge_text: creditPack.badgeText,
          domain: creditPack.domain,
          price_per_alert: creditPack.pricePerAlert,
          checkout: null,
        },
      ],
    })),
    banks: vi.fn<BffClient['banks']>(async (): Promise<BanksResponse> => ({
      banks: [{ code: '0105', name: 'Banco Mercantil' }],
    })),
    checkoutConfig: vi.fn<BffClient['checkoutConfig']>(
      async (): Promise<CheckoutConfigResponse> => ({
        enabled: true,
        currency: 'VES',
        quote_ttl: 300,
        tax: { type: 'G', rate: '0.16' },
      }),
    ),
    paymentDestinations: vi.fn<BffClient['paymentDestinations']>(
      async (query = {}): Promise<PaymentDestinationsResponse> => {
        const destinations: PaymentDestinationsResponse['destinations'] = [
          {
            id: 1,
            rail: 'mobile_payment',
            label: 'Pago móvil',
            bank_code: '0105',
            bank_name: 'Banco Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: { phone: '04141234567' },
            qr_url: null,
            is_active: true,
            updated_at: null,
          },
          {
            id: 2,
            rail: 'bank_transfer',
            label: 'Transferencia',
            bank_code: '0105',
            bank_name: 'Banco Mercantil',
            beneficiary: 'DataEmergencia C.A.',
            rif: 'J-12345678-9',
            details: {
              account_type: 'corriente',
              account_number: '01050123456789012345',
              account_email: 'pagos@dataemergencia.com',
            },
            qr_url: null,
            is_active: true,
            updated_at: null,
          },
        ];

        return {
          destinations: destinations.filter(
            (destination) =>
              (query.rail === undefined || destination.rail === query.rail) &&
              (query.bank === undefined ||
                destination.bank_code === query.bank),
          ),
        };
      },
    ),
    submitCheckout: vi.fn<BffClient['submitCheckout']>(
      async (): Promise<CheckoutResultPayload> => ({
        purchase_id: 'purchase-1',
        status: 'verified',
        reason: null,
        retryable: false,
        expected_amount: null,
        credits: { alerts: 100, target_code: 'DABC12' },
      }),
    ),
    fetchCheckoutStatus: vi.fn<BffClient['fetchCheckoutStatus']>(
      async (): Promise<CheckoutStatusResponse> => ({
        purchase_id: 'purchase-1',
        status: 'verified',
        billing: { status: 'succeeded', attempts: 1, finished_at: null },
        stages: {
          recharge: { status: 'succeeded', attempts: 1, finished_at: null },
        },
        credits: {
          alerts: 100,
          target_code: 'DABC12',
          confirmed: true,
          balance: 100,
          rounds: 33,
        },
      }),
    ),
    destroy: vi.fn<BffClient['destroy']>(),
  };

  // Spreading `overrides` over the defaults erases the `vi.fn` Mock types, so
  // the merged object must be restored through an assertion.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
  const merged = { ...defaults, ...overrides } as FakeBff;

  return merged;
}

export interface FakeRealtime {
  provider: RealtimeProvider;
  handlers: RealtimeHandlers[];
  disconnect: ReturnType<typeof vi.fn>;
}

export function createFakeRealtime(): FakeRealtime {
  const handlers: RealtimeHandlers[] = [];
  const disconnect = vi.fn();

  return {
    handlers,
    disconnect,
    provider: {
      subscribe: (_config, _phones, nextHandlers) => {
        handlers.push(nextHandlers);

        return { disconnect };
      },
    },
  };
}

export function createTestController(
  overrides: Partial<EmergencyControllerDeps> & {
    bff?: FakeBff;
  } = {},
): EmergencyController & {
  bff: FakeBff;
  realtime: FakeRealtime;
  packs: CreditPacksClient;
} {
  const bff: FakeBff = overrides.bff ?? createFakeBff();
  const packs = overrides.packs ?? createFakePacks();
  const realtime = createFakeRealtime();

  const controller = createEmergencyController({
    config,
    bff,
    packs,
    geolocation: {
      getCurrentPosition: async () => ({
        latitude: 4.711,
        longitude: -74.0721,
      }),
    },
    realtime: realtime.provider,
    checkoutPollDelaysMs: [1, 1, 1],
    checkoutPollBudgetMs: 3,
    creditsPollDelaysMs: [1],
    creditsRetryAfterMs: 2,
    ...overrides,
  });

  return Object.assign(controller, { bff, packs, realtime });
}
