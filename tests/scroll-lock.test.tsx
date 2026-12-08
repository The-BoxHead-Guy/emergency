import { act, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestController } from '@/test/fakes';
import { renderEmergency } from '@tests/render';

const mounted: Array<ReturnType<typeof createTestController>> = [];

function setup() {
  const controller = createTestController();
  mounted.push(controller);

  return { controller, view: renderEmergency(controller) };
}

afterEach(async () => {
  for (const controller of mounted.splice(0)) {
    await act(async () => {
      controller.client.destroy();
    });
  }

  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
});

describe('emergency panel scroll lock', () => {
  it('leaves document scrolling untouched while the panel is closed', () => {
    setup();

    expect(document.documentElement.style.overflow).toBe('');
    expect(document.body.style.overflow).toBe('');
  });

  it('locks document scrolling while open and restores it on close', async () => {
    const { controller } = setup();

    await act(async () => {
      controller.client.open();
    });

    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.body.style.overflow).toBe('hidden');

    await act(async () => {
      controller.client.close();
    });

    expect(document.documentElement.style.overflow).toBe('');
    expect(document.body.style.overflow).toBe('');
  });

  it('restores a pre-existing inline overflow value exactly', async () => {
    document.documentElement.style.overflow = 'auto';
    document.body.style.overflow = 'scroll';

    const { controller } = setup();

    await act(async () => {
      controller.client.open();
    });

    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.body.style.overflow).toBe('hidden');

    await act(async () => {
      controller.client.close();
    });

    expect(document.documentElement.style.overflow).toBe('auto');
    expect(document.body.style.overflow).toBe('scroll');
  });

  it('releases the lock when the client is destroyed while open', async () => {
    const { controller } = setup();

    await act(async () => {
      controller.client.open();
    });

    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.body.style.overflow).toBe('hidden');

    await act(async () => {
      controller.client.destroy();
    });

    await waitFor(() => {
      expect(document.documentElement.style.overflow).toBe('');
      expect(document.body.style.overflow).toBe('');
    });
  });
});
