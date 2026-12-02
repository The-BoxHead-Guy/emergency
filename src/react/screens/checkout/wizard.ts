/** Internal, English wizard ids. Visible labels stay in Spanish. */
export type CheckoutStepId =
  | 'summary'
  | 'billing'
  | 'destination'
  | 'confirmation';

export interface CheckoutStepDefinition {
  readonly id: CheckoutStepId;
  readonly nextLabel: string;
}

const SUMMARY: CheckoutStepDefinition = {
  id: 'summary',
  nextLabel: 'Siguiente',
};
const BILLING: CheckoutStepDefinition = {
  id: 'billing',
  nextLabel: 'Siguiente',
};
const DESTINATION: CheckoutStepDefinition = {
  id: 'destination',
  nextLabel: 'He realizado el pago',
};
const CONFIRMATION: CheckoutStepDefinition = {
  id: 'confirmation',
  nextLabel: 'Confirmar pago',
};

const STEPS_BY_ID: Record<CheckoutStepId, CheckoutStepDefinition> = {
  summary: SUMMARY,
  billing: BILLING,
  destination: DESTINATION,
  confirmation: CONFIRMATION,
};

export const CHECKOUT_STEPS: readonly CheckoutStepDefinition[] = [
  SUMMARY,
  BILLING,
  DESTINATION,
  CONFIRMATION,
];

export const CHECKOUT_STEP_COUNT = CHECKOUT_STEPS.length;

export function stepIndex(id: CheckoutStepId): number {
  return CHECKOUT_STEPS.indexOf(STEPS_BY_ID[id]);
}

export function stepDefinition(id: CheckoutStepId): CheckoutStepDefinition {
  return STEPS_BY_ID[id];
}

export function nextCheckoutStep(id: CheckoutStepId): CheckoutStepId | null {
  return CHECKOUT_STEPS[stepIndex(id) + 1]?.id ?? null;
}

export function previousCheckoutStep(
  id: CheckoutStepId,
): CheckoutStepId | null {
  return CHECKOUT_STEPS[stepIndex(id) - 1]?.id ?? null;
}
