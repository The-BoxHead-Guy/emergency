export type PricingTimelineStep =
  | 'fetch'
  | 'advance-minute'
  | 'advance-window'
  | 'advance-window-plus-one'
  | 'idle';

const STEPS: readonly PricingTimelineStep[] = [
  'fetch',
  'fetch',
  'advance-minute',
  'advance-window',
  'advance-window-plus-one',
  'idle',
];

/** Deterministic open/close and time-advance timeline for cache tests. */
export function generatePricingTimeline(
  seed: number,
  steps = 8,
): readonly PricingTimelineStep[] {
  return Array.from({ length: steps }, (_, step) => {
    const index = (seed * 7 + step * 13) % STEPS.length;

    return STEPS[index] ?? 'idle';
  });
}
