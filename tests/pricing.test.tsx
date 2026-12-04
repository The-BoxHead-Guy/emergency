import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { packsGet } = vi.hoisted(() => ({ packsGet: vi.fn() }));

vi.mock('axios', () => {
  const create = vi.fn(() => ({ request: packsGet }));
  const isAxiosError = (value: unknown): boolean =>
    typeof value === 'object' && value !== null && 'isAxiosError' in value;

  return { default: { create, isAxiosError }, create, isAxiosError };
});

import { copy } from '@/core/copy';
import {
  clearCreditPacksCache,
  createCreditPacksClient,
} from '@/core/credit-packs-client';
import { pricingCopy } from '@/react/screens/pricing/copy';
import { primaryCopy } from '@/react/screens/primary/copy';
import { config, createFakeBff, createTestController } from '@/test/fakes';
import { packsResponse } from '@/test/fixtures';
import { renderEmergency } from '@tests/render';

const mounted: Array<ReturnType<typeof createTestController>> = [];

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });

  return { promise, resolve };
}

function setup(
  controller: ReturnType<typeof createTestController> = createTestController({
    packs: createCreditPacksClient({ bffBaseUrl: config.bffBaseUrl }),
  }),
) {
  mounted.push(controller);

  return { controller, view: renderEmergency(controller) };
}

async function open(controller: ReturnType<typeof createTestController>) {
  await act(async () => {
    controller.client.open();
  });

  return screen.getByRole('dialog', { name: copy.panelLabel });
}

function screenById(id: string): HTMLElement {
  const element = document.querySelector(`[data-screen="${id}"]`);

  if (!(element instanceof HTMLElement)) {
    throw new Error(`Screen "${id}" is not mounted.`);
  }

  return element;
}

async function openPricing(
  controller: ReturnType<typeof createTestController> = createTestController({
    packs: createCreditPacksClient({ bffBaseUrl: config.bffBaseUrl }),
  }),
) {
  const user = userEvent.setup();
  setup(controller);
  await act(async () => {
    await controller.client.resume();
  });
  await open(controller);

  await user.click(screen.getByRole('button', { name: primaryCopy.recharge }));

  return { controller, user, pricing: screenById('pricing') };
}

beforeEach(() => {
  clearCreditPacksCache();
  packsGet.mockReset();
  packsGet.mockImplementation(async (config: { url?: string }) => {
    if (config.url === '/packs') {
      return { data: packsResponse, status: 200 };
    }

    throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
  });
});

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }

  cleanup();
});

function packsCalls(): number {
  return packsGet.mock.calls.filter(([config]) => config.url === '/packs')
    .length;
}

describe('pricing screen', () => {
  it('renders the BFF packs with the USD price and the Bs. total', async () => {
    const { pricing } = await openPricing();

    expect(await within(pricing).findByText('PAQUETE 1')).toBeInTheDocument();
    expect(
      within(pricing).getByRole('heading', {
        level: 3,
        name: pricingCopy.heading,
      }),
    ).toBeInTheDocument();
    expect(within(pricing).getByText('100 alertas')).toBeInTheDocument();
    expect(within(pricing).getByText('200 alertas')).toBeInTheDocument();
    expect(within(pricing).getByText('$7')).toBeInTheDocument();
    expect(within(pricing).getByText('$12')).toBeInTheDocument();
    expect(within(pricing).getByText('$0.07')).toBeInTheDocument();
    expect(within(pricing).getByText('$0.06')).toBeInTheDocument();
    expect(within(pricing).getAllByText('por alerta')).toHaveLength(2);
    expect(within(pricing).getByText('Bs. 6.470,00')).toBeInTheDocument();
    expect(within(pricing).getByText('Bs. 11.095,72')).toBeInTheDocument();
    expect(within(pricing).getAllByText(/Bs\. 924,3534/)).toHaveLength(1);

    const rateTitle = within(pricing).getByText(pricingCopy.referenceRate);
    const rate = within(pricing).getByText(/Bs\. 924,3534/);

    expect(
      rateTitle.compareDocumentPosition(rate) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    for (const packageName of ['PAQUETE 1', 'PAQUETE 2']) {
      const card = within(pricing).getByText(packageName).closest('section');

      expect(card instanceof HTMLElement).toBe(true);

      if (card instanceof HTMLElement) {
        expect(within(card).queryByText(/Bs\. 924,3534/)).toBeNull();
      }
    }

    const lastCard = within(pricing).getByText('PAQUETE 2').closest('section');

    expect(lastCard instanceof HTMLElement).toBe(true);

    if (lastCard instanceof HTMLElement) {
      expect(
        lastCard.compareDocumentPosition(rate) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }

    expect(within(pricing).getByText('33')).toBeInTheDocument();
    expect(within(pricing).getByText('66')).toBeInTheDocument();
  });

  it('omits the reference badge when no pack carries a quote', async () => {
    packsGet.mockImplementation(async (config: { url?: string }) => {
      if (config.url === '/packs') {
        return {
          data: {
            packs: packsResponse.packs.map((pack) => ({
              ...pack,
              checkout: null,
            })),
          },
          status: 200,
        };
      }

      throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
    });

    const { pricing } = await openPricing();

    expect(await within(pricing).findByText('PAQUETE 1')).toBeInTheDocument();
    expect(within(pricing).queryByText(/Bs\. 924,3534/)).toBeNull();
    expect(within(pricing).queryByText(pricingCopy.referenceRate)).toBeNull();
    expect(pricing.querySelector('[data-rate-skeleton="true"]')).toBeNull();
  });

  it('omits the per-alert stat when the BFF sends no price_per_alert', async () => {
    const packWithoutAlertPrice: Record<string, unknown> = {
      ...packsResponse.packs[0],
    };
    delete packWithoutAlertPrice.price_per_alert;

    packsGet.mockImplementation(async (config: { url?: string }) => {
      if (config.url === '/packs') {
        return { data: { packs: [packWithoutAlertPrice] }, status: 200 };
      }

      throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
    });

    const { pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');
    expect(within(pricing).getByText('33')).toBeInTheDocument();
    expect(within(pricing).queryByText('por alerta')).toBeNull();
    expect(within(pricing).queryByText('$0.07')).toBeNull();
  });

  it('shows skeletons while the catalog request is pending', async () => {
    const deferred = createDeferred<{ data: unknown; status: number }>();
    packsGet.mockImplementation((config: { url?: string }) => {
      if (config.url === '/packs') {
        return deferred.promise;
      }

      throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
    });

    const { pricing } = await openPricing();

    expect(pricing.querySelectorAll('[data-skeleton="true"]')).toHaveLength(2);
    expect(pricing.querySelector('[data-rate-skeleton="true"]')).not.toBeNull();
    expect(within(pricing).queryByText(/Bs\. 924,3534/)).toBeNull();
    expect(within(pricing).getByRole('status')).toHaveTextContent(
      pricingCopy.loading,
    );

    await act(async () => {
      deferred.resolve({ data: packsResponse, status: 200 });
    });

    expect(await within(pricing).findByText('PAQUETE 1')).toBeInTheDocument();
    expect(pricing.querySelectorAll('[data-skeleton="true"]')).toHaveLength(0);
    expect(pricing.querySelector('[data-rate-skeleton="true"]')).toBeNull();
    expect(within(pricing).getAllByText(/Bs\. 924,3534/)).toHaveLength(1);
  });

  it('shows the best-value badge only on the featured package', async () => {
    const { pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');

    expect(within(pricing).getAllByText(pricingCopy.bestValue)).toHaveLength(1);

    const badge = within(pricing).getByText(pricingCopy.bestValue);
    const card = badge.closest('section');

    expect(card).toHaveTextContent('PAQUETE 2');
    expect(card).toHaveTextContent('200 alertas');
  });

  it('renders a compact error state and recovers on retry', async () => {
    let attempts = 0;

    packsGet.mockImplementation(async (config: { url?: string }) => {
      if (config.url !== '/packs') {
        throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
      }

      attempts += 1;

      if (attempts <= 2) {
        throw new Error('Network down');
      }

      return { data: packsResponse, status: 200 };
    });

    const { user, pricing } = await openPricing();

    expect(
      await within(pricing).findByText(pricingCopy.loadError),
    ).toBeInTheDocument();
    expect(within(pricing).queryByText(/Bs\. 924,3534/)).toBeNull();

    await user.click(
      within(pricing).getByRole('button', { name: pricingCopy.retry }),
    );

    expect(await within(pricing).findByText('PAQUETE 1')).toBeInTheDocument();
    expect(packsCalls()).toBe(3);
  });

  it('renders an empty state when the catalog has no packages', async () => {
    packsGet.mockImplementation(async (config: { url?: string }) => {
      if (config.url === '/packs') {
        return { data: { packs: [] }, status: 200 };
      }

      throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
    });

    const { pricing } = await openPricing();

    expect(
      await within(pricing).findByText(pricingCopy.empty),
    ).toBeInTheDocument();
    expect(within(pricing).queryByText(/Bs\. 924,3534/)).toBeNull();
  });

  it('does not refetch when returning to pricing within the cache TTL', async () => {
    const { user, pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');
    expect(packsCalls()).toBe(1);

    await user.click(within(pricing).getByRole('button', { name: copy.back }));

    expect(document.querySelector('[data-screen="primary"]')).not.toBeNull();

    await user.click(
      screen.getByRole('button', { name: primaryCopy.recharge }),
    );

    const reopened = screenById('pricing');

    await within(reopened).findByText('PAQUETE 1');
    expect(packsCalls()).toBe(1);
  });

  it('keeps the back button in the header and returns to primary', async () => {
    const { user, pricing } = await openPricing();
    const dialog = screen.getByRole('dialog', { name: pricingCopy.title });
    const backButton = within(pricing).getByRole('button', { name: copy.back });

    expect(dialog.querySelector('header')?.contains(backButton)).toBe(true);

    await user.click(backButton);

    expect(document.querySelector('[data-screen="primary"]')).not.toBeNull();
    expect(document.querySelector('[data-screen="pricing"]')).toBeNull();
  });

  it('focuses the header heading when entering pricing', async () => {
    await openPricing();

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: pricingCopy.title }),
    );
  });

  it('disables the package with the BFF reason when the pack is not ready', async () => {
    packsGet.mockImplementation(async (config: { url?: string }) => {
      if (config.url === '/packs') {
        return {
          data: {
            packs: [
              {
                ...packsResponse.packs[0],
                checkout: {
                  ...packsResponse.packs[0].checkout,
                  ready: false,
                  reason: 'checkout_disabled',
                },
              },
            ],
          },
          status: 200,
        };
      }

      throw new Error(`Unexpected pack request: ${config.url ?? 'unknown'}`);
    });

    const { pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');
    const [selectButton] = within(pricing).getAllByRole('button', {
      name: pricingCopy.choose,
    });

    expect(selectButton).toBeDisabled();
    expect(
      within(pricing).getByText(pricingCopy.checkoutDisabled),
    ).toBeInTheDocument();
  });

  it('navigates to checkout with only the displayable id', async () => {
    const { controller, user, pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');

    const begin = vi.spyOn(controller.client, 'beginCheckout');

    const [selectButton] = within(pricing).getAllByRole('button', {
      name: pricingCopy.choose,
    });

    if (selectButton) {
      await user.click(selectButton);
    }

    await waitFor(() =>
      expect(document.querySelector('[data-screen="checkout"]')).not.toBeNull(),
    );
    expect(begin).toHaveBeenCalledWith('emergency-alerts-100');
    expect(
      packsGet.mock.calls.every(
        ([config]) => !String(config.url).includes('v2'),
      ),
    ).toBe(true);
  });

  it('does not render the shared footer', async () => {
    const { pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');

    expect(pricing.querySelector('footer')).toBeNull();
    expect(
      within(pricing).queryByRole('button', { name: copy.emergencyAria }),
    ).toBeNull();
    expect(
      within(pricing).queryByRole('button', { name: copy.testAria }),
    ).toBeNull();
  });

  it('returns to primary when an emergency becomes active', async () => {
    const { controller, pricing } = await openPricing();

    await within(pricing).findByText('PAQUETE 1');
    expect(pricing).toBeInTheDocument();

    await act(async () => {
      await controller.client.activate();
    });

    await waitFor(() =>
      expect(document.querySelector('[data-screen="primary"]')).not.toBeNull(),
    );
  });

  it('disables every package when checkout is disabled by config', async () => {
    const controller = createTestController({
      packs: createCreditPacksClient({ bffBaseUrl: config.bffBaseUrl }),
      bff: createFakeBff({
        checkoutConfig: vi.fn(async () => ({
          enabled: false,
          currency: 'VES',
          quote_ttl: 300,
          tax: { type: 'G', rate: '0.16' },
        })),
      }),
    });
    const { pricing } = await openPricing(controller);

    await within(pricing).findByText('PAQUETE 1');
    expect(controller.client.getState().checkout.config).toMatchObject({
      enabled: false,
    });

    const selectButtons = within(pricing).getAllByRole('button', {
      name: pricingCopy.choose,
    });

    for (const button of selectButtons) {
      expect(button).toBeDisabled();
    }

    expect(
      within(pricing).getAllByText(pricingCopy.checkoutDisabled).length,
    ).toBeGreaterThan(0);
  });
});
