import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import styles from '@/styles/panel.module.css';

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
import { config, createTestController } from '@/test/fakes';
import { packsResponse } from '@/test/fixtures';
import { renderEmergency } from '@tests/render';

const mounted: Array<ReturnType<typeof createTestController>> = [];

const PANEL_CSS = readFileSync(
  resolve(process.cwd(), 'src/styles/panel.module.css'),
  'utf8',
);
const TOKENS_CSS = readFileSync(
  resolve(process.cwd(), 'src/styles/tokens.css'),
  'utf8',
);

/**
 * jsdom has no CSS module pipeline, so the component renders scoped class names
 * while the stylesheet uses the local ones. It also ignores `var()` in computed
 * styles, so resolve the token values before injecting. Then `toHaveStyle` reads
 * the declared values the browser would apply.
 */
function resolvedTokens(): Map<string, string> {
  const tokens = new Map<string, string>();

  for (const match of TOKENS_CSS.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;

    if (name !== undefined && value !== undefined) {
      tokens.set(name, value.trim());
    }
  }

  return tokens;
}

function resolveTokenReferences(css: string): string {
  const tokens = resolvedTokens();
  let resolved = css;

  for (let pass = 0; pass < 10; pass += 1) {
    const next = resolved.replace(
      /var\(\s*(--[\w-]+)\s*\)/g,
      (match, name: string) => tokens.get(name) ?? match,
    );

    if (next === resolved) {
      break;
    }

    resolved = next;
  }

  return resolved;
}

function scopedPanelCss(): string {
  const scoped = PANEL_CSS.replace(
    /\.(emergency-[\w-]+)/g,
    (match, name: string) => {
      const scopedName = styles[name];

      return scopedName === undefined ? match : `.${scopedName}`;
    },
  );

  return resolveTokenReferences(scoped);
}

function injectPanelStyles() {
  document.getElementById('pricing-typography-styles')?.remove();
  const style = document.createElement('style');

  style.id = 'pricing-typography-styles';
  style.textContent = `${TOKENS_CSS}\n${scopedPanelCss()}`;
  document.head.appendChild(style);
}

function screenById(id: string): HTMLElement {
  const element = document.querySelector(`[data-screen="${id}"]`);

  if (!(element instanceof HTMLElement)) {
    throw new Error(`Screen "${id}" is not mounted.`);
  }

  return element;
}

async function openPricing() {
  const controller = createTestController({
    packs: createCreditPacksClient({ bffBaseUrl: config.bffBaseUrl }),
  });
  const user = userEvent.setup();

  mounted.push(controller);
  renderEmergency(controller);
  await act(async () => {
    await controller.client.resume();
    controller.client.open();
  });
  screen.getByRole('dialog', { name: copy.panelLabel });

  await user.click(screen.getByRole('button', { name: primaryCopy.recharge }));
  const pricing = screenById('pricing');

  await within(pricing).findByText('PAQUETE 1');

  return pricing;
}

beforeEach(() => {
  injectPanelStyles();
  clearCreditPacksCache();
  packsGet.mockReset();
  packsGet.mockImplementation(async (request: { url?: string }) => {
    if (request.url === '/packs') {
      return { data: packsResponse, status: 200 };
    }

    throw new Error(`Unexpected pack request: ${request.url ?? 'unknown'}`);
  });
});

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }

  cleanup();
});

describe('pricing typography', () => {
  it('renders the screen heading at xl', async () => {
    const pricing = await openPricing();
    const heading = within(pricing).getByRole('heading', {
      level: 3,
      name: pricingCopy.heading,
    });

    expect(heading).toHaveStyle({ fontSize: '1.25rem' });
  });

  it('renders each price at 4xl and weight 800', async () => {
    const pricing = await openPricing();

    for (const priceLabel of ['$7', '$12']) {
      expect(within(pricing).getByText(priceLabel)).toHaveStyle({
        fontSize: '2.25rem',
        fontWeight: '800',
      });
    }
  });

  it('renders the package label at base without letter spacing', async () => {
    const pricing = await openPricing();
    const label = within(pricing).getByText('PAQUETE 1');

    expect(label).toHaveStyle({ fontSize: '1rem' });
    expect(['', 'normal', 'inherit']).toContain(
      getComputedStyle(label).letterSpacing,
    );
  });

  it('renders the total value at 3xl', async () => {
    const pricing = await openPricing();
    const total = within(pricing).getByText('Bs. 6.470,00');

    expect(total).toHaveStyle({ fontSize: '1.875rem' });
  });
});
