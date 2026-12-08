import { Fragment, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CheckoutDestination,
  CheckoutDestinationsStatus,
  CheckoutMethod,
} from '@/core/types';
import { formatVenezuelanPhone, isValidVenezuelanPhone } from '@/core/phone';
import { copyToClipboard } from '@/core/clipboard';
import { cls } from '@/react/classnames';
import { FormField } from '@/react/components/FormField';
import { Icon } from '@/react/components/Icon';
import { checkoutCopy } from '@/react/screens/checkout/copy';
import { formatVesAmount } from '@/react/screens/pricing/format';

export interface DestinationBankOption {
  readonly code: string;
  readonly name: string;
}

export interface PaymentDestinationsProps {
  readonly method: CheckoutMethod;
  readonly destinations: readonly CheckoutDestination[];
  readonly status: CheckoutDestinationsStatus;
  readonly unavailableRails: ReadonlySet<CheckoutMethod>;
  readonly bankOptions: readonly DestinationBankOption[];
  readonly selectedBank: string;
  readonly amount: string;
  readonly locale: string;
  readonly disabled: boolean;
  readonly onSelectMethod: (method: CheckoutMethod) => void;
  readonly onSelectBank: (bank: string) => void;
  readonly onRetry: () => void;
}

interface DetailRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly copyValue: string;
  readonly emphasis?: 'amount';
}

function stripCurrency(value: string): string {
  return value.replace(/^Bs\.\s*/, '');
}

function normalizeLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function methodLabel(label: string, method: CheckoutMethod): ReactNode {
  const normalized = normalizeLabel(label);

  if (method === 'mobile_payment' && /^pago\s*movil$/.test(normalized)) {
    return (
      <>
        <span className={cls('emergency-checkout__method-word--primary')}>
          Pago
        </span>
        <span className={cls('emergency-checkout__method-word--accent')}>
          Móvil
        </span>
      </>
    );
  }

  if (method === 'bank_transfer' && normalized === 'transferencia') {
    return (
      <span className={cls('emergency-checkout__method-word--primary')}>
        Transferencia
      </span>
    );
  }

  return label;
}

function formatRif(value: string): string {
  const cleaned = value.trim().toUpperCase().replace(/\s+/g, '');
  const match = /^([VEPJGC])-?(.*)$/.exec(cleaned);
  const letter = match?.[1];

  if (letter === undefined) {
    return cleaned;
  }

  const digits = (match?.[2] ?? '').replace(/\D/g, '');

  return digits === '' ? letter : `${letter}-${digits}`;
}

function formatPhone(value: string): string {
  return isValidVenezuelanPhone(value)
    ? formatVenezuelanPhone(value)
    : value.trim();
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function dangerMessage(amount: string): ReactNode {
  const marker = '{amount}';
  const index = checkoutCopy.destinationDanger.indexOf(marker);

  if (index === -1) {
    return checkoutCopy.destinationDanger;
  }

  return (
    <>
      {checkoutCopy.destinationDanger.slice(0, index)}
      <strong className={cls('emergency-checkout__danger-amount')}>
        {amount}
      </strong>
      {checkoutCopy.destinationDanger.slice(index + marker.length)}
    </>
  );
}

function detailRows(
  destination: CheckoutDestination,
  amount: string,
  locale: string,
): readonly DetailRow[] {
  const amountValue = formatVesAmount(amount, locale);
  const bankName = destination.bankName || destination.bankCode;
  const bankValue =
    destination.bankCode === ''
      ? bankName
      : `${bankName} (${destination.bankCode})`;
  const rif = formatRif(destination.rif);
  const base: DetailRow[] = [
    {
      key: 'bank',
      label: checkoutCopy.destinationBank,
      value: bankName,
      copyValue: cleanText(bankValue),
    },
  ];

  if (destination.rail === 'mobile_payment') {
    const phone = formatPhone(destination.details.phone);

    return [
      ...base,
      {
        key: 'phone',
        label: checkoutCopy.destinationPhone,
        value: phone,
        copyValue: digitsOnly(destination.details.phone),
      },
      {
        key: 'rif',
        label: checkoutCopy.destinationRif,
        value: rif,
        copyValue: rif,
      },
      {
        key: 'beneficiary',
        label: checkoutCopy.beneficiary,
        value: cleanText(destination.beneficiary),
        copyValue: cleanText(destination.beneficiary),
      },
      {
        key: 'amount',
        label: checkoutCopy.destinationAmount,
        value: amountValue,
        copyValue: stripCurrency(amountValue),
        emphasis: 'amount',
      },
    ];
  }

  return [
    ...base,
    {
      key: 'beneficiary',
      label: checkoutCopy.beneficiary,
      value: cleanText(destination.beneficiary),
      copyValue: cleanText(destination.beneficiary),
    },
    {
      key: 'rif',
      label: checkoutCopy.destinationRif,
      value: rif,
      copyValue: rif,
    },
    {
      key: 'accountType',
      label: checkoutCopy.accountType,
      value: destination.details.accountType,
      copyValue: '',
    },
    {
      key: 'accountNumber',
      label: checkoutCopy.accountNumber,
      value: destination.details.accountNumber,
      copyValue: digitsOnly(destination.details.accountNumber),
    },
    {
      key: 'accountEmail',
      label: checkoutCopy.accountEmail,
      value: destination.details.accountEmail,
      copyValue: cleanText(destination.details.accountEmail),
    },
    {
      key: 'amount',
      label: checkoutCopy.destinationAmount,
      value: amountValue,
      copyValue: stripCurrency(amountValue),
      emphasis: 'amount',
    },
  ];
}

export function PaymentDestinations({
  method,
  destinations,
  status,
  unavailableRails,
  bankOptions,
  selectedBank,
  amount,
  locale,
  disabled,
  onSelectMethod,
  onSelectBank,
  onRetry,
}: PaymentDestinationsProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  const markCopied = (key: string): void => {
    setCopied(key);

    if (resetTimer.current !== null) {
      clearTimeout(resetTimer.current);
    }

    resetTimer.current = setTimeout(() => setCopied(null), 1500);
  };

  const destination = destinations[0] ?? null;
  const rows =
    destination === null ? [] : detailRows(destination, amount, locale);
  const transferLabel =
    method === 'bank_transfer' && destination?.label
      ? destination.label
      : checkoutCopy.transfer;
  const mobileLabel =
    method === 'mobile_payment' && destination?.label
      ? destination.label
      : checkoutCopy.mobilePayment;

  const copyOne = (key: string, value: string): void => {
    void copyToClipboard(value).then((ok) => {
      if (ok) {
        markCopied(key);
      }
    });
  };

  const copyAll = (): void => {
    const text = rows
      .filter((row) => row.copyValue !== '')
      .map((row) => row.copyValue)
      .join('\n');

    void copyToClipboard(text).then((ok) => {
      if (ok) {
        markCopied('all');
      }
    });
  };

  const visibleRows = rows.filter((row) => row.value !== '');
  const amountValue = formatVesAmount(amount, locale);

  return (
    <section
      className={cls('emergency-checkout__section')}
      aria-label={checkoutCopy.destinationTitle}
    >
      <fieldset className={cls('emergency-checkout__methods')}>
        <legend className={cls('emergency-checkout__label')}>
          {checkoutCopy.selectedMethod}
        </legend>
        <div className={cls('emergency-checkout__method-list')}>
          <label className={cls('emergency-checkout__method')}>
            <input
              type="radio"
              name="checkout-rail"
              value="mobile_payment"
              aria-label={mobileLabel}
              className={cls('emergency-checkout__method-input')}
              checked={method === 'mobile_payment'}
              disabled={disabled || unavailableRails.has('mobile_payment')}
              onChange={() => onSelectMethod('mobile_payment')}
            />
            <span className={cls('emergency-checkout__method-text')}>
              {methodLabel(mobileLabel, 'mobile_payment')}
            </span>
          </label>
          <label className={cls('emergency-checkout__method')}>
            <input
              type="radio"
              name="checkout-rail"
              value="bank_transfer"
              aria-label={transferLabel}
              className={cls('emergency-checkout__method-input')}
              checked={method === 'bank_transfer'}
              disabled={disabled || unavailableRails.has('bank_transfer')}
              onChange={() => onSelectMethod('bank_transfer')}
            />
            <span className={cls('emergency-checkout__method-text')}>
              {methodLabel(transferLabel, 'bank_transfer')}
            </span>
          </label>
        </div>
      </fieldset>

      {bankOptions.length > 1 ? (
        <FormField
          id="checkout-destination-bank"
          label={checkoutCopy.destinationBank}
        >
          {({ id, labelId, describedBy, invalid }) => (
            <select
              id={id}
              aria-labelledby={labelId}
              className={cls(
                'emergency-field__control',
                'emergency-checkout__select',
              )}
              value={selectedBank}
              disabled={disabled || status === 'loading'}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onSelectBank(event.target.value)}
            >
              <option value="">
                {checkoutCopy.destinationBankPlaceholder}
              </option>
              {bankOptions.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
      ) : null}

      {status === 'loading' ? (
        <p className={cls('emergency-checkout__note')} role="status">
          {checkoutCopy.destinationLoading}
        </p>
      ) : null}

      {status === 'error' ? (
        <div className={cls('emergency-checkout__alert')} role="alert">
          <p>{checkoutCopy.destinationError}</p>
          <button
            type="button"
            className={cls('emergency-checkout__submit')}
            onClick={onRetry}
          >
            {checkoutCopy.destinationRetry}
          </button>
        </div>
      ) : null}

      {status === 'ready' && destination === null ? (
        <p className={cls('emergency-checkout__error')} role="alert">
          {checkoutCopy.destinationEmpty}
        </p>
      ) : null}

      {status === 'ready' && destination !== null ? (
        <>
          <div className={cls('emergency-checkout__destination')}>
            {visibleRows.map((row, index) => (
              <Fragment key={row.key}>
                <div
                  className={cls(
                    'emergency-checkout__row',
                    'emergency-checkout__row--stacked',
                  )}
                >
                  <div className={cls('emergency-checkout__row-line')}>
                    <div className={cls('emergency-checkout__row-content')}>
                      <span className={cls('emergency-checkout__row-label')}>
                        {row.label}
                      </span>
                      <span
                        className={cls(
                          'emergency-checkout__row-value',
                          row.emphasis === 'amount' &&
                            'emergency-checkout__row-value--amount',
                        )}
                      >
                        {row.value}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={cls('emergency-checkout__copy')}
                      aria-label={`${checkoutCopy.copy} ${row.label}`}
                      onClick={() => copyOne(row.key, row.value)}
                    >
                      <Icon
                        name={copied === row.key ? 'check' : 'copy'}
                        size={18}
                      />
                    </button>
                  </div>
                </div>
                {index < visibleRows.length - 1 ? (
                  <div className={cls('emergency-checkout__divider')} />
                ) : null}
              </Fragment>
            ))}
          </div>

          {destination.qrUrl !== null && destination.qrUrl !== '' ? (
            <img
              className={cls('emergency-checkout__qr')}
              src={destination.qrUrl}
              alt={checkoutCopy.qrAlt}
            />
          ) : null}

          <button
            type="button"
            className={cls(
              'emergency-checkout__secondary',
              copied === 'all' && 'emergency-checkout__secondary--success',
            )}
            onClick={copyAll}
          >
            <Icon name={copied === 'all' ? 'check' : 'copy'} size={18} />
            <span>
              {copied === 'all'
                ? checkoutCopy.copyAllDone
                : checkoutCopy.copyAll}
            </span>
          </button>

          <p className={cls('emergency-checkout__danger')} role="note">
            {dangerMessage(amountValue)}
          </p>
        </>
      ) : null}
    </section>
  );
}
