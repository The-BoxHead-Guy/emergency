#!/usr/bin/env node
/**
 * Minimal mock of the emergency BFF for the vanilla lab.
 * Implements the same JSON contract as packages/emergency-bff and adds a
 * deterministic fixture switch used only by the lab (`POST /__scenario`).
 */
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 8787);
const CODE = 'DABC12';
const CSRF_TOKEN = 'demo-csrf-token';
const FIXED_SENT_AT = '2026-10-29T14:35:00.000Z';
const FIXED_DELIVERED_AT = '2026-10-29T14:36:00.000Z';
const FIXED_READ_AT = '2026-10-29T14:37:00.000Z';

const scenarios = new Set([
  'default',
  'active-mixed',
  'active-delivered-read',
  'active-failed',
  'active-slow',
  'simulacrum-success',
  'simulacrum-error',
  'activate-error',
  'abort-error',
  'abort-credits',
  'abort-partial',
  'abort-not-found',
  'session-error',
  'slow',
  'credits-zero',
  'credits-empty',
  'credits-error',
  'credits-slow',
  'history-slow',
  'checkout-slow',
  'checkout-pending',
  'checkout-refused',
  'checkout-conflict',
  'checkout-unavailable',
  'checkout-provider-down',
  'checkout-destinations-error',
  'checkout-destinations-empty',
]);

const SLOW_CREDITS_MS = 20_000;
const SLOW_CHECKOUT_MS = 3000;
const MOCK_QR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Crect width='160' height='160' fill='%23fff'/%3E%3Crect x='12' y='12' width='48' height='48' fill='%23000'/%3E%3Crect x='100' y='12' width='48' height='48' fill='%23000'/%3E%3Crect x='12' y='100' width='48' height='48' fill='%23000'/%3E%3Crect x='72' y='72' width='20' height='20' fill='%23000'/%3E%3Crect x='100' y='100' width='20' height='20' fill='%23000'/%3E%3C/svg%3E";
const PENDING_POLLS = 2;

let scenario = 'default';
let activeEmergency = null;
let purchaseSequence = 0;

function messages(content, sentAt = FIXED_SENT_AT) {
  return [{ content, sent_at: sentAt }];
}

function fixtures() {
  const mixed = [
    {
      phone: '573001234567',
      name: 'Ana Pérez',
      sent: true,
      delivered: true,
      read: false,
      failed: false,
      message_id: 'msg-1',
      sent_at: FIXED_SENT_AT,
      delivered_at: FIXED_DELIVERED_AT,
      read_at: null,
      last_messages: messages('Emergencia recibida, voy en camino.'),
    },
    {
      phone: '573007654321',
      name: 'Carlos Ruiz',
      sent: true,
      delivered: false,
      read: false,
      failed: false,
      message_id: 'msg-2',
      sent_at: FIXED_SENT_AT,
      delivered_at: null,
      read_at: null,
      last_messages: messages('Enterado.'),
    },
    {
      phone: '584122585225',
      name: 'George Gorkq',
      sent: true,
      delivered: true,
      read: true,
      failed: false,
      message_id: 'msg-3',
      sent_at: FIXED_SENT_AT,
      delivered_at: FIXED_DELIVERED_AT,
      read_at: FIXED_READ_AT,
      last_messages: messages('Enterado.'),
    },
  ];
  const deliveredRead = [
    {
      ...mixed[0],
      read: true,
      read_at: FIXED_READ_AT,
    },
    {
      ...mixed[1],
      delivered: true,
      delivered_at: FIXED_DELIVERED_AT,
    },
  ];
  const failed = [
    {
      phone: '573001234567',
      name: 'Ana Pérez',
      sent: true,
      delivered: false,
      read: false,
      failed: true,
      message_id: 'msg-1',
      sent_at: null,
      delivered_at: null,
      read_at: null,
      last_messages: [],
    },
    {
      phone: '573007654321',
      name: 'Carlos Ruiz',
      sent: true,
      delivered: false,
      read: false,
      failed: false,
      message_id: 'msg-2',
      sent_at: FIXED_SENT_AT,
      delivered_at: null,
      read_at: null,
      last_messages: messages(''),
    },
  ];

  if (scenario === 'active-delivered-read') {
    return deliveredRead;
  }

  if (scenario === 'active-failed') {
    return failed;
  }

  return mixed;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function json(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Request-Id': `mock-${Date.now()}`,
  });
  response.end(JSON.stringify(body));
}

function error(response, status, code, message) {
  json(response, status, {
    error: { code, message, details: [], request_id: `mock-${Date.now()}` },
  });
}

function cors(request, response) {
  const origin = request.headers.origin ?? '*';

  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Allow-Credentials', 'true');
  response.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-CSRF-Token, X-Requested-With, Idempotency-Key'
  );
  response.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, DELETE, OPTIONS'
  );
}

async function body(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return {};
  }
}

function checkoutQuote(priceUsd, total) {
  return {
    ready: true,
    reason: null,
    product_id: 123,
    currency: 'VES',
    price_usd: priceUsd,
    exchange_rate: '924.3534',
    rate_source: 'dataemergencia',
    rate_date: '2026-11-26T00:00:00-04:00',
    tax_type: 'G',
    net: '5577.59',
    tax: '892.41',
    total,
    raw_total: total,
    adjustment: '0.00',
    catalog_tax_included: true,
    quoted_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  };
}

function paymentDestinations() {
  return [
    {
      id: 1,
      rail: 'mobile_payment',
      label: 'Pago móvil',
      bank_code: '0105',
      bank_name: 'Mercantil',
      beneficiary: 'DataEmergencia C.A.',
      rif: 'J-12345678-9',
      details: { phone: '04141234567' },
      qr_url: MOCK_QR,
      is_active: true,
      updated_at: '2026-11-28T09:12:44+00:00',
    },
    {
      id: 2,
      rail: 'mobile_payment',
      label: 'Pago móvil',
      bank_code: '0134',
      bank_name: 'Banesco',
      beneficiary: 'DataEmergencia C.A.',
      rif: 'J-12345678-9',
      details: { phone: '04241234567' },
      qr_url: MOCK_QR,
      is_active: true,
      updated_at: '2026-11-28T09:12:44+00:00',
    },
    {
      id: 3,
      rail: 'bank_transfer',
      label: 'Transferencia',
      bank_code: '0105',
      bank_name: 'Mercantil',
      beneficiary: 'DataEmergencia C.A.',
      rif: 'J-12345678-9',
      details: {
        account_type: 'corriente',
        account_number: '01050123456789012345',
        account_email: 'pagos@dataemergencia.com',
      },
      qr_url: null,
      is_active: true,
      updated_at: '2026-11-28T09:12:44+00:00',
    },
    {
      id: 4,
      rail: 'bank_transfer',
      label: 'Transferencia',
      bank_code: '0134',
      bank_name: 'Banesco',
      beneficiary: 'DataEmergencia C.A.',
      rif: 'J-12345678-9',
      details: {
        account_type: 'ahorro',
        account_number: '01340123456789012345',
        account_email: 'pagos@dataemergencia.com',
      },
      qr_url: null,
      is_active: true,
      updated_at: '2026-11-28T09:12:44+00:00',
    },
  ];
}

function paymentDestinationsByFilter(railFilter, bankFilter) {
  const bank = bankFilter?.trim().toLowerCase() ?? '';

  return paymentDestinations().filter((destination) => {
    if (railFilter && destination.rail !== railFilter) {
      return false;
    }

    if (!bank) {
      return true;
    }

    return (
      destination.bank_code === bankFilter.trim() ||
      destination.bank_name.toLowerCase().includes(bank)
    );
  });
}

function packCatalog() {
  return {
    packs: [
      {
        id: '01m87mmd85h33c1x9a0b9fbqw3',
        displayable_id: 'emergency-alerts-100',
        name: 'PAQUETE 1',
        alerts: 100,
        rounds: 33,
        contacts_per_round: 3,
        rounds_note: 'Rondas calculadas con 3 contactos de emergencia.',
        is_featured: false,
        badge_text: null,
        domain: 'emergency',
        price_per_alert: '0.07',
        checkout: checkoutQuote('7.00', '6470.00'),
      },
      {
        id: '01m87mmd882v3sfkc1azw13vfp',
        displayable_id: 'emergency-alerts-200',
        name: 'PAQUETE 2',
        alerts: 200,
        rounds: 66,
        contacts_per_round: 3,
        rounds_note: 'Rondas calculadas con 3 contactos de emergencia.',
        is_featured: true,
        badge_text: 'MEJOR VALOR',
        domain: 'emergency',
        price_per_alert: '0.06',
        checkout: checkoutQuote('12.00', '11095.72'),
      },
      {
        id: '01m87mmd8test3c1x9a0b9fbqw3',
        displayable_id: 'emergency-alerts-test-1',
        name: 'PAQUETE DE PRUEBA',
        alerts: 14,
        rounds: 4,
        contacts_per_round: 3,
        rounds_note: 'Paquete de prueba para verificar el flujo de recarga.',
        is_featured: false,
        badge_text: 'PRUEBA',
        domain: 'emergency',
        price_per_alert: '0.07',
        checkout: checkoutQuote('1.00', '924.35'),
      },
    ],
  };
}

const purchases = new Map();

function creditSummary() {
  if (scenario === 'credits-zero') {
    return {
      code: CODE,
      domain: 'emergency',
      balance: 0,
      contacts_count: 3,
      rounds: 0,
      extra_alerts: 0,
      rounds_label: '0 rounds',
    };
  }

  return {
    code: CODE,
    domain: 'emergency',
    balance: 173,
    contacts_count: 3,
    rounds: 57,
    extra_alerts: 2,
    rounds_label: '57 rounds',
  };
}

function creditHistoryItems() {
  if (scenario === 'credits-empty') {
    return [];
  }

  if (scenario === 'credits-zero') {
    return [
      {
        id: 2,
        type: 'emergency',
        amount: -173,
        balance_after: 0,
        contacts_count: 3,
        rounds: 0,
        extra_alerts: 0,
        emergency_id: 501,
        reference: 'emergency:EMG000501',
        created_at: '2026-11-16T09:30:00+00:00',
      },
    ];
  }

  return [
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
      status_timestamp: '2026-11-16T09:31:00+00:00',
      seen: true,
      ref: 'SYS-000000001',
      reporter_phone: null,
      package: {
        id: '01m87evag4pjrz20pzqjgykz5j',
        displayable_id: 'emergency-alerts-100',
        name: 'Paquete 100 alertas',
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
      status: 'delivered',
      status_timestamp: '2026-11-15T18:11:00+00:00',
      seen: false,
      ref: 'SYS-000000501',
      reporter_phone: '573001234567',
      package: null,
    },
    {
      id: 3,
      type: 'abort',
      amount: -1,
      balance_after: 169,
      contacts_count: 3,
      rounds: 56,
      extra_alerts: 2,
      emergency_id: 501,
      reference: 'abort:EMG000501',
      created_at: '2026-11-15T18:15:00+00:00',
      status: null,
      status_timestamp: null,
      seen: true,
      ref: 'SYS-000000502',
      reporter_phone: '573007654321',
      package: null,
    },
    {
      id: 4,
      type: 'simulacrum',
      amount: 0,
      balance_after: 169,
      contacts_count: 3,
      rounds: 56,
      extra_alerts: 2,
      emergency_id: null,
      reference: 'simulacrum:SIM000001',
      created_at: '2026-11-14T12:00:00+00:00',
      status: 'delivered',
      status_timestamp: '2026-11-14T12:01:00+00:00',
      seen: false,
      ref: 'SYS-000000777',
      reporter_phone: '573007654321',
      package: null,
    },
    {
      id: 5,
      type: 'refund',
      amount: 5,
      balance_after: 174,
      contacts_count: 3,
      rounds: 57,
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
  ];
}

function paginationFor(total, perPage, page) {
  return {
    total,
    per_page: perPage,
    current_page: page,
    last_page: Math.max(1, Math.ceil(total / perPage)),
  };
}

function emergencyPayload() {
  return {
    emergency_id: activeEmergency.id,
    id: activeEmergency.id,
    is_active: true,
    initiator_id: CODE,
    responders: activeEmergency.responders,
    created_at: activeEmergency.createdAt,
    updated_at: new Date().toISOString(),
  };
}

function startEmergency() {
  activeEmergency = {
    id: `emg-${Date.now()}`,
    responders: fixtures(),
    createdAt: new Date().toISOString(),
  };

  return activeEmergency;
}

const server = createServer(async (request, response) => {
  cors(request, response);

  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
  const route = url.pathname.replace(/^\/de-bff\/emergency/, '');
  const mutating = request.method === 'POST' || request.method === 'DELETE';

  if (route === '/__scenario') {
    const payload = await body(request);

    scenario = scenarios.has(payload.scenario) ? payload.scenario : 'default';
    activeEmergency = null;
    purchaseSequence = 0;
    purchases.clear();
    json(response, 200, { scenario });
    return;
  }

  if (mutating && request.headers['x-csrf-token'] !== CSRF_TOKEN) {
    error(
      response,
      403,
      'csrf_failed',
      'The CSRF token is missing or invalid.'
    );
    return;
  }

  if (request.method === 'GET' && route === '/config') {
    json(response, 200, {
      route_prefix: '/de-bff/emergency',
      csrf_token: CSRF_TOKEN,
    });
    return;
  }

  if (request.method === 'POST' && route === '/session') {
    const payload = await body(request);

    if (scenario === 'session-error') {
      error(response, 500, 'upstream_error', 'Session creation failed.');
      return;
    }

    if (payload.code !== CODE) {
      error(response, 422, 'invalid_code', 'The identity code is not valid.');
      return;
    }

    json(response, 201, {
      code: CODE,
      csrf_token: CSRF_TOKEN,
      expires_in: 3600,
    });
    return;
  }

  if (request.method === 'GET' && route === '/current') {
    if (scenario.startsWith('active-') && !activeEmergency) {
      startEmergency();
    }

    if (!activeEmergency) {
      json(response, 200, { active: false, emergency: null });
      return;
    }

    json(response, 200, {
      active: true,
      emergency: emergencyPayload(),
    });
    return;
  }

  if (request.method === 'GET' && route === '/credits') {
    if (scenario === 'credits-error') {
      error(response, 502, 'upstream_error', 'Credit read failed.');
      return;
    }

    if (scenario === 'credits-slow') {
      await sleep(SLOW_CREDITS_MS);
    }

    json(response, 200, { credit: creditSummary() });
    return;
  }

  if (request.method === 'GET' && route === '/credits/history') {
    if (scenario === 'credits-error') {
      error(response, 502, 'upstream_error', 'Credit read failed.');
      return;
    }

    if (scenario === 'credits-slow' || scenario === 'history-slow') {
      await sleep(SLOW_CREDITS_MS);
    }

    const parsedPerPage = Number(url.searchParams.get('per_page') ?? 15);
    const parsedPage = Number(url.searchParams.get('page') ?? 1);
    const perPage =
      Number.isInteger(parsedPerPage) && parsedPerPage > 0
        ? Math.min(parsedPerPage, 100)
        : 15;
    const page =
      Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const all = creditHistoryItems();
    const start = (page - 1) * perPage;

    json(response, 200, {
      items: all.slice(start, start + perPage),
      pagination: paginationFor(all.length, perPage, page),
    });
    return;
  }

  if (request.method === 'GET' && route === '/packs') {
    json(response, 200, packCatalog());
    return;
  }

  if (request.method === 'GET' && route === '/checkout/config') {
    json(response, 200, {
      enabled: true,
      currency: 'VES',
      quote_ttl: 300,
      tax: { type: 'G', rate: '0.16' },
    });
    return;
  }

  if (request.method === 'GET' && route === '/banks') {
    json(response, 200, {
      banks: [
        { code: '0105', name: 'Banco Mercantil' },
        { code: '0134', name: 'Banesco' },
        { code: '0102', name: 'Banco de Venezuela' },
      ],
    });
    return;
  }

  if (request.method === 'GET' && route === '/checkout/payment-destinations') {
    if (scenario === 'checkout-destinations-error') {
      error(
        response,
        503,
        'payment_destinations_unavailable',
        'The payment destinations could not be read.'
      );
      return;
    }

    json(response, 200, {
      destinations:
        scenario === 'checkout-destinations-empty'
          ? []
          : paymentDestinationsByFilter(
              url.searchParams.get('rail'),
              url.searchParams.get('bank')
            ),
    });
    return;
  }

  if (request.method === 'POST' && route === '/checkout') {
    const payload = await body(request);
    const pack = packCatalog().packs.find(
      (entry) => entry.displayable_id === payload.pack
    );

    if (!pack) {
      error(response, 422, 'pack_unavailable', 'The pack is not available.');
      return;
    }

    if (scenario === 'checkout-unavailable') {
      error(
        response,
        503,
        'checkout_not_available',
        'Checkout is not available right now.'
      );
      return;
    }

    if (scenario === 'checkout-provider-down') {
      error(
        response,
        503,
        'payment_provider_unavailable',
        'The payment provider could not be reached.'
      );
      return;
    }

    if (scenario === 'checkout-conflict') {
      error(
        response,
        409,
        'payment_already_claimed',
        'The payment reference is already used by another purchase.'
      );
      return;
    }

    if (scenario === 'checkout-refused') {
      error(
        response,
        422,
        'payment_mismatch',
        'The reported payment does not match the expected amount.'
      );
      return;
    }

    if (scenario === 'checkout-slow') {
      await sleep(SLOW_CHECKOUT_MS);
    }

    const pending = scenario === 'checkout-pending';
    const purchaseId = `purchase-${++purchaseSequence}`;

    purchases.set(purchaseId, {
      purchase_id: purchaseId,
      status: pending ? 'pending' : 'verified',
      alerts: pack.alerts,
      polls: 0,
    });
    json(response, 201, {
      purchase_id: purchaseId,
      status: pending ? 'pending' : 'verified',
      reason: null,
      retryable: pending,
      expected_amount: null,
      credits: pending ? null : { alerts: pack.alerts, target_code: CODE },
    });
    return;
  }

  if (request.method === 'GET' && /^\/checkout\/[^/]+$/.test(route)) {
    const purchaseId = route.slice('/checkout/'.length);
    const purchase = purchases.get(purchaseId);

    if (!purchase) {
      error(response, 404, 'purchase_not_found', 'Purchase not found.');
      return;
    }

    if (purchase.status === 'pending') {
      purchase.polls += 1;

      if (purchase.polls <= PENDING_POLLS) {
        json(response, 200, {
          purchase_id: purchase.purchase_id,
          status: 'pending',
          billing: null,
          stages: {},
          credits: null,
        });
        return;
      }

      purchase.status = 'verified';
    }

    json(response, 200, {
      purchase_id: purchase.purchase_id,
      status: 'verified',
      billing: { status: 'succeeded', attempts: 1, finished_at: null },
      stages: {
        recharge: { status: 'succeeded', attempts: 1, finished_at: null },
      },
      credits: {
        alerts: purchase.alerts,
        target_code: CODE,
        confirmed: true,
        balance: creditSummary().balance,
        rounds: creditSummary().rounds,
      },
    });
    return;
  }

  if (
    request.method === 'POST' &&
    (route === '/activate' || route === '/simulacrum')
  ) {
    const payload = route === '/activate' ? await body(request) : {};
    const simulated = route === '/simulacrum';

    if (scenario === 'slow') {
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }

    if (scenario === 'activate-error' && !simulated) {
      error(response, 502, 'upstream_error', 'Activation failed.');
      return;
    }

    if (scenario === 'simulacrum-error' && simulated) {
      error(response, 500, 'upstream_error', 'Simulation failed.');
      return;
    }

    if (!simulated && !payload.geolocation) {
      error(response, 422, 'validation_failed', 'Geolocation is required.');
      return;
    }

    if (!simulated && activeEmergency) {
      error(
        response,
        409,
        'emergency_already_active',
        'An emergency is already active.'
      );
      return;
    }

    const responders = fixtures();
    const result = {
      emergency_id: simulated ? null : `emg-${Date.now()}`,
      simulated,
      responders,
      failures: [],
      partial_failure: false,
      total_failure: false,
    };

    if (!simulated) {
      activeEmergency = {
        id: result.emergency_id,
        responders,
        createdAt: new Date().toISOString(),
      };
    }

    json(response, 201, result);
    return;
  }

  if (request.method === 'POST' && /^\/[^/]+\/refresh$/.test(route)) {
    if (!activeEmergency) {
      error(
        response,
        404,
        'emergency_not_found',
        'The emergency was not found.'
      );
      return;
    }

    activeEmergency.responders =
      scenario === 'active-delivered-read'
        ? fixtures()
        : activeEmergency.responders;
    json(response, 200, {
      emergency: emergencyPayload(),
    });
    return;
  }

  if (request.method === 'DELETE' && /^\/[^/]+$/.test(route)) {
    if (scenario === 'active-slow') {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    if (scenario === 'abort-error') {
      error(response, 500, 'upstream_error', 'Abort failed.');
      return;
    }

    if (scenario === 'abort-credits') {
      error(
        response,
        402,
        'insufficient_credits',
        'Not enough credits to notify the contacts.'
      );
      return;
    }

    if (scenario === 'abort-not-found') {
      activeEmergency = null;
      error(
        response,
        404,
        'emergency_not_found',
        'The emergency was not found.'
      );
      return;
    }

    if (!activeEmergency || route !== `/${activeEmergency.id}`) {
      error(
        response,
        404,
        'emergency_not_found',
        'The emergency was not found.'
      );
      return;
    }

    activeEmergency = null;
    json(response, 200, {
      emergency_id: route.slice(1),
      deleted: true,
      simulated: false,
      responders: fixtures(),
      failures:
        scenario === 'abort-partial'
          ? [
              {
                phone: '573007654321',
                message: 'Delivery failed.',
                status: 502,
              },
            ]
          : [],
    });
    return;
  }

  error(response, 404, 'not_found', 'Route not found.');
});

server.listen(PORT, () => {
  console.log(
    `Mock emergency BFF listening on http://localhost:${PORT}/de-bff/emergency`
  );
});
