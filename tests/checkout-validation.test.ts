import { describe, expect, it } from 'vitest';
import {
  firstCheckoutError,
  initialCheckoutForm,
  toCheckoutSubmission,
  todayIsoDate,
  validateCheckoutForm,
  validateField,
  validateStep,
} from '@/react/screens/checkout/validation';

const valid = {
  ...initialCheckoutForm('0105'),
  name: 'Ana Pérez',
  documentNumber: '12345678',
  email: 'ana@example.com',
  phone: '584121234567',
  billingAddress: 'Av. Principal, Caracas',
  bankReference: '123456789012',
  payerPhone: '584121234567',
  paidAt: '2026-11-26',
};

const options = {
  today: '2026-12-01',
  expiresAt: '2099-01-01T00:00:00Z',
  bankCodes: ['0105', '0134'],
};

describe('checkout validation', () => {
  it('accepts a complete transfer form', () => {
    expect(validateCheckoutForm(valid, options)).toEqual({});
  });

  it('requires the buyer fields', () => {
    const errors = validateCheckoutForm(
      {
        ...valid,
        name: '',
        documentNumber: '',
        email: '',
        phone: '',
        billingAddress: '',
      },
      options,
    );

    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining([
        'name',
        'documentNumber',
        'email',
        'phone',
        'billingAddress',
      ]),
    );
  });

  it('enforces the document, phone and reference formats', () => {
    const errors = validateCheckoutForm(
      {
        ...valid,
        documentNumber: '123',
        phone: '123',
        bankReference: '123',
      },
      options,
    );

    expect(errors.documentNumber).toBeDefined();
    expect(errors.phone).toBeDefined();
    expect(errors.bankReference).toBeDefined();
  });

  it('rejects a bank outside the BFF catalog', () => {
    const errors = validateCheckoutForm(
      { ...valid, bankCode: '9999' },
      options,
    );

    expect(errors.bankCode).toBeDefined();
  });

  it('rejects a future payment date', () => {
    const errors = validateCheckoutForm(
      { ...valid, paidAt: '2026-12-02' },
      options,
    );

    expect(errors.paidAt).toBeDefined();
  });

  it('accepts +58, 04 and 58 phone formats for the origin phone', () => {
    for (const phone of ['+584121231234', '04121231234', '584121231234']) {
      expect(
        validateField('payerPhone', {
          ...valid,
          method: 'mobile_payment',
          payerPhone: phone,
        }),
      ).toBe(undefined);
    }
  });

  it('requires the origin phone for mobile payment', () => {
    expect(
      validateField('payerPhone', {
        ...valid,
        method: 'mobile_payment',
        payerPhone: '',
      }),
    ).toBe('Coloca el número de teléfono que tienes registrado en el banco');
  });

  it('does not require the origin phone for a bank transfer', () => {
    expect(
      validateField('payerPhone', {
        ...valid,
        method: 'bank_transfer',
        payerPhone: '',
      }),
    ).toBe(undefined);
  });

  it('uses the billing phone guidance copy', () => {
    expect(validateField('phone', { ...valid, phone: '123' })).toBe(
      'Ingresa un teléfono válido (ej. 0412 123 4567 o un número con su código de país, como +58 4121231234).',
    );
  });

  it('rejects an expired quote', () => {
    const errors = validateCheckoutForm(valid, {
      ...options,
      expiresAt: '2000-01-01T00:00:00Z',
    });

    expect(errors.quote).toBeDefined();
  });

  it('reports the first error in form order', () => {
    const errors = validateCheckoutForm(
      { ...valid, name: '', email: 'bad' },
      options,
    );

    expect(firstCheckoutError(errors)).toBe('name');
  });

  it('validates only the fields owned by a step', () => {
    const billing = validateStep(
      'billing',
      { ...valid, bankReference: 'x' },
      options,
    );

    expect(billing).toEqual({});
    expect(
      validateStep('confirmation', { ...valid, bankReference: 'x' }, options)
        .bankReference,
    ).toBeDefined();
  });

  it('uses the local calendar date for the default payment date', () => {
    const now = new Date();
    const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(now.getDate()).padStart(2, '0')}`;

    expect(todayIsoDate()).toBe(local);
    expect(initialCheckoutForm().paidAt).toBe(local);
  });

  it('builds a submission with trimmed values and wire method values', () => {
    const submission = toCheckoutSubmission('emergency-alerts-100', {
      ...valid,
      name: '  Ana Pérez  ',
      phone: '0412 1234567',
      method: 'mobile_payment',
      payerPhone: '+58 412 1234567',
    });

    expect(submission.buyer.name).toBe('Ana Pérez');
    expect(submission.buyer.phone).toBe('584121234567');
    expect(submission.payment.method).toBe('pago_movil');
    expect(submission.payment.payerPhone).toBe('584121234567');
    expect(submission.payment).not.toHaveProperty('payerIsBuyer');
  });

  it('submits no payer phone for a bank transfer', () => {
    const submission = toCheckoutSubmission('emergency-alerts-100', {
      ...valid,
      method: 'bank_transfer',
      payerPhone: '584121234567',
    });

    expect(submission.payment.method).toBe('transferencia');
    expect(submission.payment.payerPhone).toBeNull();
  });
});
