import { useEffect, useRef, useState } from 'react';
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
}

function formatRif(value: string): string {
  const cleaned = value.trim().toUpperCase();
  const match = /^([VEPJGC])-?(\d{6,10})-?(\d)$/.exec(cleaned);

  return match === null ? cleaned : `${match[1]}-${match[2]}-${match[3]}`;
}

function formatPhone(value: string): string {
  return isValidVenezuelanPhone(value)
    ? formatVenezuelanPhone(value)
    : value.trim();
}

function detailRows(
  destination: CheckoutDestination,
  amount: string,
  locale: string,
): readonly DetailRow[] {
  const amountValue = formatVesAmount(amount, locale);
  const base: DetailRow[] = [
    {
      key: 'bank',
      label: checkoutCopy.destinationBank,
      value: destination.bankName || destination.bankCode,
    },
  ];

  if (destination.rail === 'mobile_payment') {
    return [
      ...base,
      {
        key: 'phone',
        label: checkoutCopy.destinationPhone,
        value: formatPhone(destination.details.phone),
      },
      {
        key: 'rif',
        label: checkoutCopy.destinationRif,
        value: formatRif(destination.rif),
      },
      {
        key: 'beneficiary',
        label: checkoutCopy.beneficiary,
        value: destination.beneficiary,
      },
      {
        key: 'amount',
        label: checkoutCopy.destinationAmount,
        value: amountValue,
      },
    ];
  }

  return [
    ...base,
    {
      key: 'beneficiary',
      label: checkoutCopy.beneficiary,
      value: destination.beneficiary,
    },
    {
      key: 'rif',
      label: checkoutCopy.destinationRif,
      value: formatRif(destination.rif),
    },
    {
      key: 'accountType',
      label: checkoutCopy.accountType,
      value: destination.details.accountType,
    },
    {
      key: 'accountNumber',
      label: checkoutCopy.accountNumber,
      value: destination.details.accountNumber,
    },
    {
      key: 'accountEmail',
      label: checkoutCopy.accountEmail,
      value: destination.details.accountEmail,
    },
    {
      key: 'amount',
      label: checkoutCopy.destinationAmount,
      value: amountValue,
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
      .filter((row) => row.value !== '')
      .map((row) => `${row.label}: ${row.value}`)
      .join('\n');

    void copyToClipboard(text).then((ok) => {
      if (ok) {
        markCopied('all');
      }
    });
  };

  return (
    <section
      className={cls('emergency-checkout__section')}
      aria-label={checkoutCopy.destinationTitle}
    >
      <h3 className={cls('emergency-checkout__section-title')}>
        {checkoutCopy.destinationTitle}
      </h3>

      <fieldset className={cls('emergency-checkout__methods')}>
        <legend className={cls('emergency-checkout__label')}>
          {checkoutCopy.selectedMethod}
        </legend>
        <div className={cls('emergency-checkout__method-list')}>
          <label className={cls('emergency-checkout__method')}>
            <input
              type="radio"
              name="checkout-rail"
              value="bank_transfer"
              checked={method === 'bank_transfer'}
              disabled={disabled || unavailableRails.has('bank_transfer')}
              onChange={() => onSelectMethod('bank_transfer')}
            />
            {transferLabel}
          </label>
          <label className={cls('emergency-checkout__method')}>
            <input
              type="radio"
              name="checkout-rail"
              value="mobile_payment"
              checked={method === 'mobile_payment'}
              disabled={disabled || unavailableRails.has('mobile_payment')}
              onChange={() => onSelectMethod('mobile_payment')}
            />
            {mobileLabel}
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
            {rows.map((row) =>
              row.value === '' ? null : (
                <div
                  className={cls(
                    'emergency-checkout__row',
                    'emergency-checkout__row--stacked',
                  )}
                  key={row.key}
                >
                  <span className={cls('emergency-checkout__row-label')}>
                    {row.label}
                  </span>
                  <div className={cls('emergency-checkout__row-line')}>
                    <span className={cls('emergency-checkout__row-value')}>
                      {row.value}
                    </span>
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
              ),
            )}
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
            className={cls('emergency-checkout__secondary')}
            onClick={copyAll}
          >
            {copied === 'all' ? checkoutCopy.copyAllDone : checkoutCopy.copyAll}
          </button>
        </>
      ) : null}

      <p className={cls('emergency-checkout__danger')} role="note">
        {checkoutCopy.destinationDanger}
      </p>
    </section>
  );
}
