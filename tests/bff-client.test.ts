import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { describe, expect, it } from 'vitest';
import { createBffAxiosInstance, createBffClient } from '@/core/bff-client';
import { isRecord } from '@/core/guards';
import { bffPack } from '@/test/fixtures';

function createInstance(
  handler: (
    config: InternalAxiosRequestConfig,
  ) => Promise<AxiosResponse> | AxiosResponse,
) {
  const calls: InternalAxiosRequestConfig[] = [];
  const instance = axios.create({
    adapter: async (config) => {
      calls.push(config);

      return handler(config);
    },
  });

  return { instance, calls };
}

function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
): AxiosResponse {
  return {
    data,
    status,
    statusText: 'OK',
    headers: {},
    config,
  };
}

const realtime = {
  mode: 'public',
  pusher: { key: 'k', cluster: 'us2', channel_pattern: 'whatsapp.{phone}' },
};

describe('createBffClient', () => {
  it('captures the CSRF token from /config and sends it on /session', async () => {
    const { instance, calls } = createInstance((config) => {
      if (config.url === '/config') {
        return response(config, {
          route_prefix: '/de-bff/emergency',
          realtime,
          csrf_token: 'csrf-1',
        });
      }

      return response(
        config,
        { code: 'DABC12', csrf_token: 'csrf-2', expires_in: 3600 },
        201,
      );
    });

    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await client.config();
    await client.session('DABC12');

    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe('/config');
    expect(calls[1]?.headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(calls[1]?.data).toBe(JSON.stringify({ code: 'DABC12' }));
  });

  it('rejects responses that do not match the contract', async () => {
    const { instance } = createInstance((config) =>
      response(config, { active: 'yes' }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.current()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('normalizes a BFF error envelope with status and request id', async () => {
    const error = new AxiosError('Conflict', 'ERR_BAD_REQUEST');
    error.response = {
      data: {
        error: {
          code: 'emergency_already_active',
          message: 'An emergency is already active.',
          details: [],
          request_id: 'req-9',
        },
      },
      status: 409,
      statusText: 'Conflict',
      headers: new AxiosHeaders({ 'x-request-id': 'req-header' }),
      config: { headers: new AxiosHeaders() },
    };

    const { instance } = createInstance(() => Promise.reject(error));
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.activate({})).rejects.toMatchObject({
      code: 'emergency_already_active',
      status: 409,
      requestId: 'req-9',
    });
  });

  it('passes an insufficient_credits envelope with bounded details through', async () => {
    const error = new AxiosError('Payment Required', 'ERR_BAD_REQUEST');
    error.response = {
      data: {
        error: {
          code: 'insufficient_credits',
          message: 'The account has no credits for this send.',
          details: {
            code: 'DABC12',
            upstream_status: 402,
            upstream_code: 'INSUFFICIENT_CREDITS',
          },
          request_id: 'req-10',
        },
      },
      status: 402,
      statusText: 'Payment Required',
      headers: new AxiosHeaders({ 'x-request-id': 'req-header' }),
      config: { headers: new AxiosHeaders() },
    };

    const { instance } = createInstance(() => Promise.reject(error));
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.activate({})).rejects.toMatchObject({
      code: 'insufficient_credits',
      status: 402,
      requestId: 'req-10',
      details: {
        code: 'DABC12',
        upstream_status: 402,
        upstream_code: 'INSUFFICIENT_CREDITS',
      },
    });
  });

  it('maps a transport failure to a network error', async () => {
    const error = new AxiosError('Network Error', 'ERR_NETWORK');
    const { instance } = createInstance(() => Promise.reject(error));
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.current()).rejects.toMatchObject({ code: 'network' });
  });

  it('sends geolocation and a generated idempotency key on activation', async () => {
    const { instance, calls } = createInstance((config) =>
      response(
        config,
        {
          emergency_id: 'emg-1',
          simulated: false,
          responders: [],
          failures: [],
        },
        201,
      ),
    );

    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
      generateIdempotencyKey: () => 'idem-1',
    });

    await client.activate({
      geolocation: { latitude: 4.711, longitude: -74.0721 },
    });

    expect(calls[0]?.headers.get('Idempotency-Key')).toBe('idem-1');
    expect(calls[0]?.data).toBe(
      JSON.stringify({ geolocation: { latitude: 4.711, longitude: -74.0721 } }),
    );
  });

  it('sends geolocation and the idempotency key on /simulacrum', async () => {
    const { instance, calls } = createInstance((config) =>
      response(
        config,
        {
          emergency_id: null,
          simulated: true,
          responders: [],
          failures: [],
        },
        201,
      ),
    );

    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
      generateIdempotencyKey: () => 'idem-2',
    });

    const result = await client.simulacrum({
      geolocation: {
        latitude: 4.711,
        longitude: -74.0721,
        accuracy: 12,
      },
    });

    expect(calls[0]?.url).toBe('/simulacrum');
    expect(calls[0]?.headers.get('Idempotency-Key')).toBe('idem-2');
    expect(calls[0]?.data).toBe(
      JSON.stringify({
        geolocation: { latitude: 4.711, longitude: -74.0721, accuracy: 12 },
      }),
    );
    expect(result.simulated).toBe(true);
    expect(result.emergency_id).toBeNull();
  });

  it('sends an empty body when /simulacrum has no geolocation', async () => {
    const { instance, calls } = createInstance((config) =>
      response(
        config,
        {
          emergency_id: null,
          simulated: true,
          responders: [],
          failures: [],
        },
        201,
      ),
    );

    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
      generateIdempotencyKey: () => 'idem-3',
    });

    await client.simulacrum({});

    expect(calls[0]?.headers.get('Idempotency-Key')).toBe('idem-3');
    expect(calls[0]?.data).toBe(JSON.stringify({}));
  });

  it('rejects calls after destroy', async () => {
    const { instance } = createInstance((config) =>
      response(config, { active: false, emergency: null, realtime }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    client.destroy();

    await expect(client.current()).rejects.toMatchObject({ code: 'destroyed' });
  });

  it('reports cancellation as a typed error', async () => {
    const controller = new AbortController();
    controller.abort();
    const { instance } = createInstance(() =>
      Promise.reject(new AxiosError('canceled', 'ERR_CANCELED')),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.current(controller.signal)).rejects.toMatchObject({
      code: 'cancelled',
    });
  });

  it('disables redirects by default', () => {
    const instance = createBffAxiosInstance({
      bffBaseUrl: 'https://example.test',
    });

    expect(instance.defaults.maxRedirects).toBe(0);
    expect(
      createBffAxiosInstance({
        bffBaseUrl: 'https://example.test',
        maxRedirects: 2,
      }).defaults.maxRedirects,
    ).toBe(2);
  });

  it('bounds the details attached to an invalid response', async () => {
    const { instance } = createInstance((config) =>
      response(config, {
        active: 'yes',
        responders: Array.from({ length: 40 }, (_, index) => ({
          phone: `${index}`.repeat(300),
        })),
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    const error: unknown = await client
      .current()
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: 'invalid_response' });

    if (
      !isRecord(error) ||
      !isRecord(error['details']) ||
      !Array.isArray(error['details']['responders'])
    ) {
      throw new Error(
        'expected redacted details on the invalid_response error',
      );
    }

    const responders: unknown[] = error['details']['responders'];
    const first: unknown = responders[0];

    expect(responders).toHaveLength(20);
    expect(isRecord(first) ? first['phone'] : null).toHaveLength(201);
    expect(
      isRecord(first) && typeof first['phone'] === 'string'
        ? first['phone'].endsWith('…')
        : false,
    ).toBe(true);
  });

  it('reads the credit summary from GET /credits', async () => {
    const { instance, calls } = createInstance((config) =>
      response(config, {
        credit: {
          code: 'DABC12',
          domain: 'emergency',
          balance: 173,
          contacts_count: 3,
          rounds: 57,
          extra_alerts: 2,
          rounds_label: '57 rounds',
        },
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    const result = await client.credits();

    expect(calls[0]?.method).toBe('get');
    expect(calls[0]?.url).toBe('/credits');
    expect(result.credit.rounds).toBe(57);
    expect(result.credit.extra_alerts).toBe(2);
  });

  it('forwards per_page and page to GET /credits/history', async () => {
    const { instance, calls } = createInstance((config) =>
      response(config, {
        items: [],
        pagination: { total: 0, per_page: 5, current_page: 2, last_page: 1 },
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await client.creditHistory({ perPage: 5, page: 2 });
    await client.creditHistory();

    expect(calls[0]?.url).toBe('/credits/history?per_page=5&page=2');
    expect(calls[1]?.url).toBe('/credits/history');
  });

  it('keeps credit envelopes usable when the API adds or omits fields', async () => {
    const { instance } = createInstance((config) =>
      response(config, {
        credit: { code: 'DABC12', future_field: true },
        items: [{ id: 1, type: 'recharge', future_field: true }],
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.credits()).resolves.toMatchObject({
      credit: { code: 'DABC12' },
    });
    await expect(client.creditHistory()).resolves.toMatchObject({
      items: [{ id: 1 }],
    });
  });

  it('rejects a credit response without the expected envelope', async () => {
    const { instance } = createInstance((config) =>
      response(config, { credit: 'not-an-object' }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.credits()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('aborts with DELETE /{id}, the CSRF header and no body', async () => {
    const { instance, calls } = createInstance((config) =>
      response(config, {
        emergency_id: 'emg/1 2',
        deleted: true,
        simulated: false,
        responders: [],
        failures: [],
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
      csrf: { headerName: 'X-CSRF-Token', read: () => 'csrf-abort' },
    });

    const result = await client.abort('emg/1 2');

    expect(result.deleted).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe('delete');
    expect(calls[0]?.url).toBe('/emg%2F1%202');
    expect(calls[0]?.headers.get('X-CSRF-Token')).toBe('csrf-abort');
    expect(calls[0]?.headers.get('Idempotency-Key')).toBeUndefined();
    expect(calls[0]?.data).toBeUndefined();
  });

  it('accepts an abort response with deleted: false and extra fields', async () => {
    const { instance } = createInstance((config) =>
      response(config, {
        emergency_id: 'emg-1',
        deleted: false,
        simulated: false,
        responders: [],
        failures: [],
        user_name: 'Ana',
        future_field: true,
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.abort('emg-1')).resolves.toMatchObject({
      deleted: false,
      emergency_id: 'emg-1',
    });
  });

  it('reads the bank catalog and the checkout config', async () => {
    const { instance, calls } = createInstance((config) => {
      if (config.url === '/banks') {
        return response(config, {
          banks: [{ code: '0105', name: 'Mercantil' }],
        });
      }

      return response(config, {
        enabled: true,
        currency: 'VES',
        quote_ttl: 300,
        tax: { type: 'G', rate: '0.16' },
      });
    });
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.banks()).resolves.toMatchObject({
      banks: [{ code: '0105', name: 'Mercantil' }],
    });
    await expect(client.checkoutConfig()).resolves.toMatchObject({
      enabled: true,
      quote_ttl: 300,
    });
    expect(calls[0]?.url).toBe('/banks');
    expect(calls[1]?.url).toBe('/checkout/config');
  });

  it('submits only the browser checkout fields and reads the status', async () => {
    const { instance, calls } = createInstance((config) => {
      if (config.method === 'post') {
        return response(
          config,
          {
            purchase_id: 'purchase-1',
            status: 'verified',
            reason: null,
            retryable: false,
            expected_amount: null,
            credits: { alerts: 100, target_code: 'DABC12' },
          },
          201,
        );
      }

      return response(config, {
        purchase_id: 'purchase-1',
        status: 'verified',
        billing: null,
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
      });
    });
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });
    const request = {
      pack: 'emergency-alerts-100',
      quote_total: '6470.00',
      buyer: {
        name: 'Ana',
        document_type: 'V',
        document_number: '12345678',
        email: 'ana@example.com',
        phone: '584121234567',
        billing_address: 'Caracas',
      },
      payment: {
        method: 'transferencia',
        bank_code: '0105',
        bank_reference: '12345678',
        payer_phone: null,
        payer_is_buyer: true,
        paid_at: '2026-11-26',
      },
    };

    await expect(client.submitCheckout(request)).resolves.toMatchObject({
      purchase_id: 'purchase-1',
      status: 'verified',
    });
    await expect(
      client.fetchCheckoutStatus('purchase-1'),
    ).resolves.toMatchObject({
      credits: { confirmed: true },
    });

    expect(calls[0]?.method).toBe('post');
    expect(calls[0]?.url).toBe('/checkout');
    expect(JSON.parse(String(calls[0]?.data))).toEqual(request);
    expect(calls[1]?.method).toBe('get');
    expect(calls[1]?.url).toBe('/checkout/purchase-1');
  });

  it('rejects malformed checkout payloads at the guard boundary', async () => {
    const { instance } = createInstance((config) =>
      response(config, { purchase_id: 'purchase-1', status: 'verified' }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(
      client.fetchCheckoutStatus('purchase-1'),
    ).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('reads the BFF pack catalog', async () => {
    const { instance, calls } = createInstance((config) =>
      response(config, {
        packs: [{ ...bffPack, checkout: null }],
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.packs()).resolves.toMatchObject({
      packs: [{ displayable_id: 'emergency-alerts-100' }],
    });
    expect(calls[0]?.url).toBe('/packs');
  });

  it('rejects a malformed pack at the guard boundary', async () => {
    const { instance } = createInstance((config) =>
      response(config, {
        packs: [{ ...bffPack, alerts: '100' }],
      }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.packs()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('reads payment destinations with rail and bank filters', async () => {
    const payload = {
      destinations: [
        {
          id: 1,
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
          updated_at: null,
        },
      ],
    };
    const { instance, calls } = createInstance((config) =>
      response(config, payload),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(
      client.paymentDestinations({ rail: 'bank_transfer', bank: '0105' }),
    ).resolves.toEqual(payload);
    expect(calls[0]?.method).toBe('get');
    expect(calls[0]?.url).toBe('/checkout/payment-destinations');
    expect(calls[0]?.params).toEqual({
      rail: 'bank_transfer',
      bank: '0105',
    });
  });

  it('omits empty destination filters and rejects malformed payloads', async () => {
    const { instance, calls } = createInstance((config) =>
      response(config, { destinations: { bad: true } }),
    );
    const client = createBffClient({
      bffBaseUrl: 'https://example.test',
      axiosInstance: instance,
    });

    await expect(client.paymentDestinations()).rejects.toMatchObject({
      code: 'invalid_response',
    });
    expect(calls[0]?.params).toEqual({});
  });
});
