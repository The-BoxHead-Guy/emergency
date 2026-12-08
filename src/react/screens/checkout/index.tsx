import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { findCreditPack } from '@/core/credits';
import type { CheckoutMethod } from '@/core/types';
import { EmergencyHeader } from '@/react/components/EmergencyHeader';
import { cls } from '@/react/classnames';
import { useScreenNavigation } from '@/react/screens/context';
import { EmergencyScreenLayout } from '@/react/screens/layout';
import { BuyerFields } from '@/react/screens/checkout/BuyerFields';
import { CheckoutStateView } from '@/react/screens/checkout/CheckoutStateView';
import { CheckoutSummary } from '@/react/screens/checkout/CheckoutSummary';
import { PaymentDestinations } from '@/react/screens/checkout/PaymentDestinations';
import type { DestinationBankOption } from '@/react/screens/checkout/PaymentDestinations';
import { PaymentFields } from '@/react/screens/checkout/PaymentFields';
import { ProcessingOverlay } from '@/react/screens/checkout/ProcessingOverlay';
import {
  checkoutCopy,
  checkoutFailureCopy,
  checkoutFailureText,
} from '@/react/screens/checkout/copy';
import { interpolate } from '@/react/screens/checkout/interpolate';
import {
  CHECKOUT_STEP_FIELDS,
  firstCheckoutError,
  initialCheckoutForm,
  toCheckoutSubmission,
  validateCheckoutForm,
  validateField,
  validateStep,
  type CheckoutErrors,
  type CheckoutField,
  type CheckoutFormValues,
  type CheckoutValidationOptions,
} from '@/react/screens/checkout/validation';
import {
  CHECKOUT_STEP_COUNT,
  nextCheckoutStep,
  previousCheckoutStep,
  stepDefinition,
  stepIndex,
  type CheckoutStepId,
} from '@/react/screens/checkout/wizard';
import type { EmergencyScreenProps } from '@/react/screens/types';

function withValue(
  values: CheckoutFormValues,
  field: CheckoutField,
  value: CheckoutFormValues[CheckoutField],
): CheckoutFormValues {
  return { ...values, [field]: value };
}

function isFilled(value: unknown): boolean {
  if (typeof value === 'string') {
    return value.trim() !== '';
  }

  return value !== undefined && value !== null;
}

export function CheckoutScreen(props: EmergencyScreenProps) {
  const { back, navigate, params } = useScreenNavigation();
  const packId = params.packId ?? null;
  const pack =
    packId === null ? null : findCreditPack(props.pricing.packs, packId);
  const quote = props.checkout.quote;
  const [values, setValues] = useState<CheckoutFormValues>(() =>
    initialCheckoutForm(),
  );
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [touched, setTouched] = useState<ReadonlySet<CheckoutField>>(
    () => new Set(),
  );
  const [validFields, setValidFields] = useState<ReadonlySet<CheckoutField>>(
    () => new Set(),
  );
  const [step, setStep] = useState<CheckoutStepId>('summary');
  const [destinationBank, setDestinationBank] = useState('');
  const [emptyRails, setEmptyRails] = useState<ReadonlySet<CheckoutMethod>>(
    () => new Set(),
  );
  const [focusToken, setFocusToken] = useState(0);
  const [bankOptions, setBankOptions] = useState<
    readonly DestinationBankOption[]
  >([]);
  const inFlight =
    props.checkout.status === 'submitting' ||
    props.checkout.status === 'verifying';
  const submitting = props.checkout.status === 'submitting';
  const attemptedPack = useRef<string | null>(null);
  const previousPack = useRef<string | null>(packId);
  const loadDestinationsRef = useRef(props.onLoadPaymentDestinations);
  const cancelDestinationsRef = useRef(props.onCancelPaymentDestinations);
  const errorsRef = useRef(errors);
  const containerRef = useRef<HTMLDivElement>(null);
  const quoteAlertRef = useRef<HTMLDivElement>(null);

  errorsRef.current = errors;

  useEffect(() => {
    loadDestinationsRef.current = props.onLoadPaymentDestinations;
    cancelDestinationsRef.current = props.onCancelPaymentDestinations;
  }, [props.onLoadPaymentDestinations, props.onCancelPaymentDestinations]);

  const options: CheckoutValidationOptions = useMemo(
    () => ({
      expiresAt: quote?.expiresAt ?? null,
      bankCodes: props.checkout.banks.map((bank) => bank.code),
    }),
    [quote?.expiresAt, props.checkout.banks],
  );

  const resetWizard = () => {
    setStep('summary');
    setValues(initialCheckoutForm());
    setErrors({});
    setTouched(new Set());
    setValidFields(new Set());
    setDestinationBank('');
    setBankOptions([]);
    setEmptyRails(new Set());
  };

  useEffect(() => {
    attemptedPack.current = null;
  }, [packId]);

  useEffect(() => {
    if (previousPack.current === packId) {
      return;
    }

    previousPack.current = packId;
    resetWizard();
    // Reset the wizard when the selected pack changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packId]);

  useEffect(() => {
    if (
      packId === null ||
      props.checkout.packId === packId ||
      attemptedPack.current === packId
    ) {
      return;
    }

    attemptedPack.current = packId;
    void props.onBeginCheckout(packId);
  }, [packId, props.checkout.packId, props.onBeginCheckout]);

  useEffect(() => {
    if (focusToken === 0) {
      return;
    }

    const first = firstCheckoutError(errorsRef.current);

    if (first === null) {
      return;
    }

    if (first === 'quote') {
      quoteAlertRef.current?.focus();

      return;
    }

    containerRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [focusToken]);

  useEffect(() => {
    if (step !== 'billing' && step !== 'destination') {
      return;
    }

    if (
      props.checkout.destinationsRail === values.method &&
      props.checkout.destinationsStatus !== 'idle'
    ) {
      return;
    }

    void loadDestinationsRef.current(values.method);
  }, [
    step,
    values.method,
    props.checkout.destinationsRail,
    props.checkout.destinationsStatus,
  ]);

  useEffect(
    () => () => {
      cancelDestinationsRef.current();
    },
    [],
  );

  useEffect(() => {
    if (
      step !== 'destination' ||
      props.checkout.destinationsRail !== values.method ||
      props.checkout.destinationsStatus !== 'ready'
    ) {
      return;
    }

    const next: DestinationBankOption[] = [];
    const seen = new Set<string>();

    for (const destination of props.checkout.destinations) {
      if (destination.rail !== values.method) {
        continue;
      }

      if (destination.bankCode === '' || seen.has(destination.bankCode)) {
        continue;
      }

      seen.add(destination.bankCode);
      next.push({ code: destination.bankCode, name: destination.bankName });
    }

    if (next.length > 0) {
      setBankOptions((current) => {
        const merged = new Map(
          current.map((bank) => [bank.code, bank] as const),
        );

        for (const bank of next) {
          merged.set(bank.code, bank);
        }

        return [...merged.values()];
      });
    }

    if (
      (destinationBank === '' ||
        !next.some((bank) => bank.code === destinationBank)) &&
      next.length > 0
    ) {
      const first = next[0];

      if (first !== undefined) {
        setDestinationBank(first.code);
      }
    }
  }, [
    step,
    values.method,
    props.checkout.destinations,
    props.checkout.destinationsRail,
    props.checkout.destinationsStatus,
    destinationBank,
  ]);

  useEffect(() => {
    if (
      step !== 'destination' ||
      props.checkout.destinationsRail !== values.method ||
      props.checkout.destinationsStatus !== 'ready'
    ) {
      return;
    }

    const empty = !props.checkout.destinations.some(
      (destination) => destination.rail === values.method,
    );

    setEmptyRails((current) => {
      if (current.has(values.method) === empty) {
        return current;
      }

      const next = new Set(current);

      if (empty) {
        next.add(values.method);
      } else {
        next.delete(values.method);
      }

      return next;
    });
  }, [
    step,
    values.method,
    props.checkout.destinations,
    props.checkout.destinationsRail,
    props.checkout.destinationsStatus,
  ]);

  const revalidate = (
    field: CheckoutField,
    nextValues: CheckoutFormValues,
    force: boolean,
  ) => {
    if (!force && !touched.has(field)) {
      return;
    }

    const error = validateField(field, nextValues, options);

    setErrors((current) => {
      const updated = { ...current };

      if (error === undefined) {
        delete updated[field];
      } else {
        updated[field] = error;
      }

      return updated;
    });
    setValidFields((current) => {
      const updated = new Set(current);
      const isValid = error === undefined && isFilled(nextValues[field]);

      if (isValid) {
        updated.add(field);
      } else {
        updated.delete(field);
      }

      return updated;
    });
  };

  const onChange = <K extends CheckoutField>(
    field: K,
    value: CheckoutFormValues[K],
  ) => {
    const nextValues = withValue(values, field, value);

    setValues(nextValues);
    revalidate(field, nextValues, false);
  };

  const onBlur = (field: CheckoutField) => {
    setTouched((current) => {
      const updated = new Set(current);
      updated.add(field);

      return updated;
    });
    revalidate(field, values, true);
  };

  const clearStepErrors = (target: CheckoutStepId) => {
    setErrors((current) => {
      const updated = { ...current };

      for (const field of CHECKOUT_STEP_FIELDS[target]) {
        delete updated[field];
      }

      return updated;
    });
  };

  const quoteExpiresAt =
    quote?.expiresAt === null || quote?.expiresAt === undefined
      ? null
      : Date.parse(quote.expiresAt);
  const quoteValid =
    quote !== null &&
    quote.ready &&
    (quoteExpiresAt === null ||
      Number.isNaN(quoteExpiresAt) ||
      quoteExpiresAt > Date.now());

  const billingValid =
    Object.keys(validateStep('billing', values, options)).length === 0;
  const railDestinations = props.checkout.destinations.filter(
    (destination) =>
      destination.rail === values.method &&
      (destinationBank === '' || destination.bankCode === destinationBank),
  );
  const destinationsLoaded = props.checkout.destinationsRail === values.method;
  const destinationStatus = destinationsLoaded
    ? props.checkout.destinationsStatus
    : 'loading';
  const destinationValid =
    destinationsLoaded &&
    props.checkout.destinationsStatus === 'ready' &&
    railDestinations.length > 0;
  const confirmationValid =
    Object.keys(validateStep('confirmation', values, options)).length === 0;

  const stepValid = (() => {
    switch (step) {
      case 'summary':
        return quoteValid && packId !== null;
      case 'billing':
        return billingValid;
      case 'destination':
        return destinationValid;
      case 'confirmation':
        return confirmationValid;
      default:
        return false;
    }
  })();

  const moveTo = (target: CheckoutStepId) => {
    clearStepErrors(target);
    setStep(target);
  };

  const advance = () => {
    const stepErrors = validateStep(step, values, options);
    const first = firstCheckoutError(stepErrors);

    if (first !== null) {
      setErrors((current) => ({ ...current, ...stepErrors }));
      setFocusToken((current) => current + 1);

      return;
    }

    if (step === 'summary' && !quoteValid) {
      return;
    }

    const next = nextCheckoutStep(step);

    if (next !== null) {
      moveTo(next);
    }
  };

  const goBackStep = () => {
    const previous = previousCheckoutStep(step);

    if (previous === null) {
      back();

      return;
    }

    moveTo(previous);
  };

  const submit = () => {
    if (packId === null) {
      return;
    }

    const nextErrors = validateCheckoutForm(values, options);

    setErrors(nextErrors);

    if (firstCheckoutError(nextErrors) !== null) {
      setFocusToken((current) => current + 1);

      return;
    }

    void props.onSubmitCheckout(toCheckoutSubmission(packId, values));
  };

  const onStepAction = () => {
    if (inFlight) {
      return;
    }

    if (step === 'confirmation') {
      submit();

      return;
    }

    advance();
  };

  const onSelectMethod = (method: CheckoutMethod) => {
    setValues((current) => ({ ...current, method }));
    setDestinationBank('');
    setBankOptions([]);
  };

  const reloadDestinations = () => {
    void props.onLoadPaymentDestinations(values.method);
  };

  const backToPricing = () => {
    props.onResetCheckout();
    navigate('pricing');
  };

  const done = () => {
    props.onResetCheckout();
    resetWizard();
    void props.onRefreshCredits();
    navigate('primary');
  };

  const refreshQuote = () => {
    setErrors({});

    if (packId !== null) {
      void props.onBeginCheckout(packId);
    }
  };

  const failureKind = props.checkout.failureKind;
  const quoteWarning =
    errors.quote ??
    (quote !== null && !quoteValid ? checkoutCopy.quoteExpired : undefined);
  const blockingError =
    props.checkout.status === 'error' &&
    failureKind !== null &&
    (failureKind === 'expired' ||
      failureKind === 'status' ||
      (failureKind === 'unavailable' && quote === null));
  const blocking =
    props.checkout.status === 'success' ||
    props.checkout.status === 'pending' ||
    props.checkout.status === 'verifying' ||
    blockingError;
  const inlineFailure =
    props.checkout.status === 'error' && failureKind !== null && !blockingError
      ? checkoutFailureCopy[failureKind]
      : null;
  const inlineError =
    inlineFailure === null
      ? null
      : checkoutFailureText(
          failureKind ?? 'retryable',
          props.checkout.error?.code ?? null,
        );

  const formId = useId();
  const definition = stepDefinition(step);
  const actionLabel =
    step === 'confirmation' && inFlight
      ? checkoutCopy.submitting
      : definition.nextLabel;

  return (
    <EmergencyScreenLayout
      screen="checkout"
      titleId={props.titleId}
      bodyClassName="emergency-panel__body--checkout"
      header={
        <EmergencyHeader
          titleId={props.titleId}
          title={checkoutCopy.title}
          variant="administrative"
          onClose={() => props.onClose('close')}
          onBack={inFlight ? undefined : goBackStep}
        />
      }
      footer={
        blocking ? null : (
          <footer
            className={cls(
              'emergency-panel__footer',
              'emergency-panel__footer--checkout',
            )}
          >
            <button
              type="submit"
              form={formId}
              className={cls('emergency-checkout__submit')}
              aria-busy={inFlight ? 'true' : undefined}
              disabled={inFlight || !stepValid}
            >
              {actionLabel}
            </button>
          </footer>
        )
      }
    >
      <div ref={containerRef} className={cls('emergency-checkout')}>
        {blocking ? (
          <CheckoutStateView
            checkout={props.checkout}
            onRefresh={() => {
              void props.onRefreshCheckout();
            }}
            onDone={done}
            onBackToPricing={backToPricing}
          />
        ) : (
          <form
            id={formId}
            className={cls('emergency-checkout__wizard')}
            onSubmit={(event) => {
              event.preventDefault();
              onStepAction();
            }}
            noValidate
          >
            <div className={cls('emergency-checkout__content')}>
              <div className={cls('emergency-checkout__progress')}>
                <span
                  className={cls('emergency-checkout__progress-label')}
                  aria-live="polite"
                >
                  <span className={cls('emergency-checkout__progress-step')}>
                    {interpolate(checkoutCopy.stepProgress, {
                      current: String(stepIndex(step) + 1),
                    })}
                    :
                  </span>{' '}
                  <span className={cls('emergency-checkout__progress-purpose')}>
                    {definition.purpose}
                  </span>
                </span>
                <ol className={cls('emergency-checkout__progress-dots')}>
                  {Array.from({ length: CHECKOUT_STEP_COUNT }, (_, index) => (
                    <li
                      key={index}
                      className={cls(
                        'emergency-checkout__progress-dot',
                        index === stepIndex(step) &&
                          'emergency-checkout__progress-dot--active',
                        index < stepIndex(step) &&
                          'emergency-checkout__progress-dot--done',
                      )}
                      aria-hidden="true"
                    />
                  ))}
                </ol>
              </div>

              {step === 'summary' ? (
                <CheckoutSummary
                  pack={pack}
                  quote={quote}
                  locale={props.locale}
                />
              ) : null}

              {step === 'billing' ? (
                <BuyerFields
                  values={values}
                  errors={errors}
                  validFields={validFields}
                  disabled={inFlight}
                  onChange={onChange}
                  onBlur={onBlur}
                />
              ) : null}

              {step === 'destination' ? (
                <PaymentDestinations
                  method={values.method}
                  destinations={railDestinations}
                  status={destinationStatus}
                  unavailableRails={emptyRails}
                  bankOptions={bankOptions}
                  selectedBank={destinationBank}
                  amount={quote?.total ?? ''}
                  locale={props.locale}
                  disabled={inFlight}
                  onSelectMethod={onSelectMethod}
                  onSelectBank={setDestinationBank}
                  onRetry={reloadDestinations}
                />
              ) : null}

              {step === 'confirmation' ? (
                <PaymentFields
                  values={values}
                  errors={errors}
                  validFields={validFields}
                  banks={props.checkout.banks}
                  banksStatus={props.checkout.banksStatus}
                  disabled={inFlight}
                  onChange={onChange}
                  onBlur={onBlur}
                />
              ) : null}

              {quoteWarning === undefined ? null : (
                <div
                  ref={quoteAlertRef}
                  className={cls('emergency-checkout__alert')}
                  role="alert"
                  tabIndex={-1}
                >
                  <p>{quoteWarning}</p>
                  <button
                    type="button"
                    className={cls('emergency-checkout__submit')}
                    onClick={refreshQuote}
                  >
                    {checkoutCopy.refreshQuote}
                  </button>
                </div>
              )}

              {quote === null && step === 'summary' ? (
                <p className={cls('emergency-checkout__note')} role="status">
                  {checkoutCopy.loading}
                </p>
              ) : null}

              {inlineFailure === null || inlineError === null ? null : (
                <div
                  className={cls('emergency-checkout__alert')}
                  role="alert"
                  aria-live="polite"
                >
                  <p>{inlineFailure.title}</p>
                  <p>{inlineError}</p>
                  {props.checkout.result?.expected_amount !== null &&
                  props.checkout.result?.expected_amount !== undefined ? (
                    <p className={cls('emergency-checkout__note')}>
                      {checkoutCopy.expectedAmount.replace(
                        '{amount}',
                        props.checkout.result.expected_amount,
                      )}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </form>
        )}

        {submitting ? <ProcessingOverlay /> : null}
      </div>
    </EmergencyScreenLayout>
  );
}
