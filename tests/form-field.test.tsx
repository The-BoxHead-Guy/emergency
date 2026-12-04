import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { copy } from '@/core/copy';
import {
  FormField,
  type FormFieldProps,
  type FormFieldRenderProps,
} from '@/react/components/FormField';
import { createTestController } from '@/test/fakes';
import { fillBilling, goToBilling, openCheckout } from '@tests/checkout-flow';
import { renderEmergency } from '@tests/render';

const mounted: Array<ReturnType<typeof createTestController>> = [];
const TOKENS_CSS = readFileSync(
  resolve(process.cwd(), 'src/styles/tokens.css'),
  'utf8',
);

afterEach(() => {
  for (const controller of mounted.splice(0)) {
    controller.client.destroy();
  }

  cleanup();
});

type FieldOverrides = Partial<Omit<FormFieldProps, 'children'>>;

function renderField(overrides: FieldOverrides = {}) {
  return render(
    <FormField
      label="Nombre y apellido"
      placeholder="Ej. Ana Pérez"
      {...overrides}
    >
      {({
        id,
        labelId,
        describedBy,
        invalid,
        valid,
        required,
        disabled,
        placeholder,
      }: FormFieldRenderProps) => (
        <input
          id={id}
          aria-labelledby={labelId}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          data-valid={valid ? 'true' : 'false'}
          type="text"
        />
      )}
    </FormField>,
  );
}

describe('FormField', () => {
  it('associates the label with the control through htmlFor and id', () => {
    renderField();

    const input = screen.getByLabelText('Nombre y apellido');
    const label = screen.getByText('Nombre y apellido');

    expect(input).toHaveAttribute('id');
    expect(label).toHaveAttribute('for', input.id);
  });

  it('passes the placeholder to the control', () => {
    renderField();

    expect(screen.getByLabelText('Nombre y apellido')).toHaveAttribute(
      'placeholder',
      'Ej. Ana Pérez',
    );
  });

  it('wires hint and error through aria-describedby', () => {
    renderField({
      hint: 'Tal como aparece en tu cédula',
      error: 'Obligatorio',
    });

    const input = screen.getByLabelText('Nombre y apellido');
    const hint = screen.getByText('Tal como aparece en tu cédula');
    const error = screen.getByText('Obligatorio');
    const describedBy =
      input.getAttribute('aria-describedby')?.split(' ') ?? [];

    expect(describedBy).toContain(hint.id);
    expect(describedBy).toContain(error.id);
  });

  it('describes a field with a hint only', () => {
    renderField({ hint: 'Tal como aparece en tu cédula' });

    const input = screen.getByLabelText('Nombre y apellido');
    const hint = screen.getByText('Tal como aparece en tu cédula');

    expect(input).toHaveAttribute('aria-describedby', hint.id);
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('describes a field with an error only', () => {
    renderField({ error: 'Obligatorio' });

    const input = screen.getByLabelText('Nombre y apellido');
    const error = screen.getByText('Obligatorio');

    expect(input).toHaveAttribute('aria-describedby', error.id);
  });

  it('marks the control invalid and announces the error', () => {
    renderField({ error: 'Obligatorio' });

    expect(screen.getByLabelText('Nombre y apellido')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Obligatorio');
  });

  it('does not mark a clean field invalid', () => {
    renderField();

    expect(screen.getByLabelText('Nombre y apellido')).not.toHaveAttribute(
      'aria-invalid',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('exposes the valid state to the control', () => {
    renderField({ valid: true });

    expect(screen.getByLabelText('Nombre y apellido')).toHaveAttribute(
      'data-valid',
      'true',
    );
  });

  it('never reports a field as both valid and invalid', () => {
    renderField({ valid: true, error: 'Obligatorio' });

    const input = screen.getByLabelText('Nombre y apellido');

    expect(input).toHaveAttribute('data-valid', 'false');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('exposes required to the control', () => {
    renderField({ required: true });

    expect(screen.getByLabelText('Nombre y apellido')).toBeRequired();
  });

  it('exposes disabled to the control', () => {
    renderField({ disabled: true });

    expect(screen.getByLabelText('Nombre y apellido')).toBeDisabled();
  });

  it('visually hides the label while keeping the accessible name', () => {
    renderField({ hideLabel: true });

    const label = screen.getByText('Nombre y apellido');
    const input = screen.getByLabelText('Nombre y apellido');

    expect(label.className).toContain('emergency-field__label--sr-only');
    expect(input).toHaveAttribute('aria-labelledby', label.id);
    expect(input).toHaveAccessibleName('Nombre y apellido');
  });

  it('keeps a stable id when one is supplied', () => {
    renderField({ id: 'buyer-name' });

    expect(screen.getByLabelText('Nombre y apellido')).toHaveAttribute(
      'id',
      'buyer-name',
    );
  });
});

function resolveToken(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(TOKENS_CSS);
  const value = match?.[1]?.trim() ?? '';
  const reference = /^var\((--[a-z0-9-]+)\)$/.exec(value);

  if (reference?.[1] !== undefined) {
    return resolveToken(reference[1]);
  }

  return value;
}

function channelLuminance(channel: number): number {
  const normalized = channel / 255;

  return normalized <= 0.03928
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const expanded =
    hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : hex;
  const value = Number.parseInt(expanded.slice(1), 16);
  const red = channelLuminance((value >> 16) & 0xff);
  const green = channelLuminance((value >> 8) & 0xff);
  const blue = channelLuminance(value & 0xff);

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const light = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  const dark = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );

  return (light + 0.05) / (dark + 0.05);
}

function accessibleName(field: HTMLInputElement): string {
  const labelledBy = field.getAttribute('aria-labelledby');

  if (labelledBy !== null && labelledBy !== '') {
    return labelledBy
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .join(' ')
      .trim();
  }

  const ariaLabel = field.getAttribute('aria-label');

  if (ariaLabel !== null && ariaLabel !== '') {
    return ariaLabel.trim();
  }

  return Array.from(field.labels ?? [])
    .map((label) => label.textContent?.trim() ?? '')
    .join(' ')
    .trim();
}

function renderedTextFields(): HTMLInputElement[] {
  return Array.from(
    document.querySelectorAll<HTMLInputElement>(
      'input:not([type]), input[type="text"], input[type="tel"], input[type="number"]',
    ),
  );
}

function expectLabelledAndPlaceheld(): number {
  const fields = renderedTextFields();

  for (const field of fields) {
    expect(
      accessibleName(field),
      'every field needs an accessible name',
    ).not.toBe('');
    expect(
      field.getAttribute('placeholder')?.trim() ?? '',
      'every field needs a placeholder',
    ).not.toBe('');
  }

  return fields.length;
}

describe('field properties across the emergency screens', () => {
  it('keeps the invalid border at 3:1 or more against white', () => {
    const white = resolveToken('--de-emergency-white');

    expect(
      contrast(resolveToken('--de-emergency-error'), white),
      '--de-emergency-error must reach 3:1 against white',
    ).toBeGreaterThanOrEqual(3);
  });

  it('labels and prompts every text field on pre-emergency', async () => {
    const controller = createTestController();

    mounted.push(controller);
    renderEmergency(controller);
    await act(async () => {
      controller.client.open();
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: copy.emergencyAria }));

    expect(expectLabelledAndPlaceheld()).toBeGreaterThan(0);
  });

  it('labels and prompts every text field across the checkout steps', async () => {
    const { controller, user } = await openCheckout();

    mounted.push(controller);
    await goToBilling(user);
    expect(expectLabelledAndPlaceheld()).toBeGreaterThan(0);

    await fillBilling(user);
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Paso 3 de 4');
    expectLabelledAndPlaceheld();

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'He realizado el pago' }),
      ).toBeEnabled(),
    );
    await user.click(
      screen.getByRole('button', { name: 'He realizado el pago' }),
    );
    await screen.findByText('Paso 4 de 4');
    expect(expectLabelledAndPlaceheld()).toBeGreaterThan(0);
  });
});
