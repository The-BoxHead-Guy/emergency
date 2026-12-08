import type {
  CheckoutRequestPayload,
  CheckoutStatusResponse,
} from '@/core/bff-types';
import { createBffClient } from '@/core/bff-client';
import { createCreditPacksClient } from '@/core/credit-packs-client';
import { isRecord } from '@/core/guards';
import { copy } from '@/core/copy';
import { createEmergencyError, toEmergencyError } from '@/core/errors';
import { createEventEmitter, type EmergencyEventEmitter } from '@/core/events';
import {
  createBrowserGeolocationProvider,
  type GeolocationProvider,
} from '@/core/geolocation';
import {
  payloadToSnapshot,
  resultToSnapshot,
  toFailure,
  toResponder,
} from '@/core/mappers';
import {
  createCreditsState,
  creditHistoryPage,
  findCreditPack,
  readCheckoutCredits,
  resolveCheckoutCreditsPhase,
  toCheckoutBanks,
  toCheckoutDestinations,
  toCreditHistoryPage,
  toCreditSummary,
} from '@/core/credits';
import type {
  CheckoutCreditsOutcome,
  CreditPack,
  CreditsState,
} from '@/core/credits';
import {
  createPusherRealtimeProvider,
  type RealtimeProvider,
  type RealtimeSubscription,
} from '@/core/realtime';
import { canTransition } from '@/core/state-machine';
import {
  createCheckoutState,
  createEmergencyStore,
  createPricingState,
  type EmergencyStore,
} from '@/core/store';
import type {
  AbortResult,
  CheckoutFailureKind,
  CheckoutMethod,
  CheckoutState,
  CheckoutSubmission,
  CreditsFetchOptions,
  EmergencyClient,
  EmergencyClientState,
  EmergencyConfig,
  EmergencyError,
  EmergencyFailure,
  EmergencyOperation,
  EmergencyPhase,
  EmergencySnapshot,
  Message,
  MessageKind,
  PanelCloseReason,
  PanelOpenReason,
  PricingFetchOptions,
  PricingState,
  RealtimeStatus,
  Responder,
  SimulationResult,
} from '@/core/types';
import {
  PRICING_QUERY_STALE_TIME_MS,
  makePricingQueryKey,
  type PricingCache,
  type PricingQueryDescriptor,
} from '@/core/pricing-cache';

const MAX_MESSAGES = 20;
const RECONCILE_THROTTLE_MS = 1500;
const DEFAULT_CHECKOUT_POLL_DELAYS_MS = [2000, 3000, 5000, 8000, 10000];
const CHECKOUT_POLL_BUDGET_MS = 120000;
const DEFAULT_CREDITS_POLL_DELAYS_MS = [
  0, 1000, 1000, 2000, 2000, 3000, 10000, 15000,
];
const CREDITS_RETRY_AFTER_MS = 9000;

interface PollTick {
  readonly index: number;
  readonly elapsed: number;
  readonly isCurrent: () => boolean;
}

interface PollLoop<TPayload> {
  start(payload: TPayload): void;
  stop(): void;
}

/**
 * Timer/token loop shared by the purchase and credits pollers. `poll` returns
 * `true` to schedule the next tick and `false` to stop the loop.
 */
function createPollLoop<TPayload>(config: {
  readonly delaysMs: readonly number[];
  readonly fallbackDelayMs: number;
  readonly poll: (payload: TPayload, tick: PollTick) => Promise<boolean>;
}): PollLoop<TPayload> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let token = 0;

  const stop = (): void => {
    token += 1;

    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const run = (
    payload: TPayload,
    runToken: number,
    index: number,
    elapsed: number,
  ): void => {
    const delay =
      config.delaysMs[index] ??
      config.delaysMs[config.delaysMs.length - 1] ??
      config.fallbackDelayMs;

    timer = setTimeout(() => {
      timer = null;

      if (runToken !== token) {
        return;
      }

      const nextElapsed = elapsed + delay;

      void config
        .poll(payload, {
          index: index + 1,
          elapsed: nextElapsed,
          isCurrent: () => runToken === token,
        })
        .then((keepGoing) => {
          if (keepGoing && runToken === token) {
            run(payload, runToken, index + 1, nextElapsed);
          }
        })
        .catch(() => undefined);
    }, delay);
  };

  return {
    stop,
    start(payload: TPayload): void {
      stop();
      const runToken = token;

      run(payload, runToken, 0, 0);
    },
  };
}

export interface EmergencyControllerDeps {
  readonly config: EmergencyConfig;
  readonly bff?: ReturnType<typeof createBffClient>;
  readonly geolocation?: GeolocationProvider;
  readonly realtime?: RealtimeProvider;
  readonly events?: EmergencyEventEmitter;
  /** Delays between purchase status polls. */
  readonly checkoutPollDelaysMs?: readonly number[];
  /** Maximum time spent polling a purchase status. */
  readonly checkoutPollBudgetMs?: number;
  /** Delays between background credit-status polls after a confirmed purchase. */
  readonly creditsPollDelaysMs?: readonly number[];
  /** Time without a confirmed grant before the credits copy turns to retrying. */
  readonly creditsRetryAfterMs?: number;
  /** Pack catalog client; the default reads the BFF. */
  readonly packs?: ReturnType<typeof createCreditPacksClient>;
  /** Optional query cache; TanStack Query is injected by the mount root. */
  readonly pricingCache?: PricingCache;
}

export interface EmergencyController {
  readonly client: EmergencyClient;
  readonly store: EmergencyStore;
  readonly events: EmergencyEventEmitter;
  readonly pricingQuery: PricingQueryDescriptor;
}

interface FailOptions {
  /** `null` keeps the current phase; `undefined` moves to `error`. */
  readonly phase?: EmergencyPhase | null;
  /** `null` suppresses the message; `undefined` uses the error message. */
  readonly message?: string | null;
}

function geolocationFailure(error: unknown): EmergencyError {
  const attached = isRecord(error) ? error['emergencyError'] : undefined;

  if (attached) {
    return toEmergencyError(attached, 'geolocation_unavailable');
  }

  return toEmergencyError(error, 'geolocation_unavailable');
}

export function createEmergencyController(
  deps: EmergencyControllerDeps,
): EmergencyController {
  const config = deps.config;
  const bff =
    deps.bff ??
    createBffClient({
      bffBaseUrl: config.bffBaseUrl,
      timeoutMs: config.requestTimeoutMs,
    });
  const geolocation = deps.geolocation ?? createBrowserGeolocationProvider();
  const realtimeProvider = deps.realtime ?? createPusherRealtimeProvider();
  const events = deps.events ?? createEventEmitter();
  const store = createEmergencyStore(config);
  const packsClient =
    deps.packs ??
    createCreditPacksClient({
      bffBaseUrl: config.bffBaseUrl,
      timeoutMs: config.requestTimeoutMs,
      ...(deps.pricingCache === undefined ? {} : { cacheTtlMs: 0 }),
    });
  const checkoutPollDelaysMs =
    deps.checkoutPollDelaysMs ?? DEFAULT_CHECKOUT_POLL_DELAYS_MS;
  const checkoutPollBudgetMs =
    deps.checkoutPollBudgetMs ?? CHECKOUT_POLL_BUDGET_MS;
  const creditsPollDelaysMs =
    deps.creditsPollDelaysMs ?? DEFAULT_CREDITS_POLL_DELAYS_MS;
  const creditsRetryAfterMs =
    deps.creditsRetryAfterMs ?? CREDITS_RETRY_AFTER_MS;

  let sessionPromise: Promise<void> | null = null;
  const checkoutPollLoop = createPollLoop<string>({
    delaysMs: checkoutPollDelaysMs,
    fallbackDelayMs: 10000,
    poll: pollCheckout,
  });
  const creditsPollLoop = createPollLoop<string>({
    delaysMs: creditsPollDelaysMs,
    fallbackDelayMs: 15000,
    poll: pollCredits,
  });
  let destinationsToken = 0;
  let creditsRequest: Promise<void> | null = null;
  let historyRequest: Promise<void> | null = null;
  let refreshing = false;
  let realtimeSubscription: RealtimeSubscription | null = null;
  let subscribedPhones: readonly string[] = [];
  let messageSequence = 0;
  let lastReconcileAt = 0;
  let reconcileTimer: ReturnType<typeof setTimeout> | null = null;

  const get = (): EmergencyClientState => store.getState();

  function patch(partial: Partial<EmergencyClientState>): void {
    store.setState(partial);
  }

  function patchCredits(partial: Partial<CreditsState>): void {
    patch({ credits: { ...get().credits, ...partial } });
  }

  function patchPricing(partial: Partial<PricingState>): void {
    patch({ pricing: { ...get().pricing, ...partial } });
  }

  function patchCheckout(partial: Partial<CheckoutState>): void {
    patch({ checkout: { ...get().checkout, ...partial } });
  }

  async function performCreditsFetch(
    options: CreditsFetchOptions,
  ): Promise<void> {
    const silent = options.silent === true;

    if (!silent) {
      patchCredits({ summaryStatus: 'loading', error: null });
    }

    try {
      const response = await bff.credits();

      if (get().destroyed) {
        return;
      }

      patchCredits({
        credit: toCreditSummary(response.credit),
        summaryStatus: 'ready',
        error: null,
      });
    } catch (error) {
      if (get().destroyed) {
        return;
      }

      if (silent && get().credits.credit !== null) {
        return;
      }

      patchCredits({
        summaryStatus: 'error',
        error: toEmergencyError(error, 'network'),
      });
    }
  }

  function fetchCredits(options: CreditsFetchOptions = {}): Promise<void> {
    if (get().destroyed || !get().sessionReady) {
      return Promise.resolve();
    }

    if (creditsRequest) {
      return creditsRequest;
    }

    creditsRequest = performCreditsFetch(options).finally(() => {
      creditsRequest = null;
    });

    return creditsRequest;
  }

  async function performHistoryFetch(
    page: number,
    perPage: number | undefined,
    options: CreditsFetchOptions,
  ): Promise<void> {
    const silent = options.silent === true;
    const hasHistory = get().credits.historyStatus !== 'idle';

    if (!silent) {
      patchCredits({ historyStatus: 'loading' });
    }

    try {
      const response = await bff.creditHistory({ page, perPage });

      if (get().destroyed) {
        return;
      }

      const history = toCreditHistoryPage(response);

      patchCredits({
        history: history.entries,
        pagination: history.pagination,
        historyStatus: 'ready',
      });
    } catch (error) {
      if (get().destroyed) {
        return;
      }

      if (silent && hasHistory) {
        return;
      }

      patchCredits({
        historyStatus: 'error',
        error: toEmergencyError(error, 'network'),
      });
    }
  }

  function fetchCreditHistory(
    page = 1,
    perPage?: number,
    options: CreditsFetchOptions = {},
  ): Promise<void> {
    if (get().destroyed || !get().sessionReady) {
      return Promise.resolve();
    }

    if (historyRequest) {
      return historyRequest;
    }

    historyRequest = performHistoryFetch(page, perPage, options).finally(() => {
      historyRequest = null;
    });

    return historyRequest;
  }

  function refreshLoadedHistory(): Promise<void> {
    if (get().credits.historyStatus === 'idle') {
      return Promise.resolve();
    }

    return fetchCreditHistory(creditHistoryPage(get().credits), undefined, {
      silent: true,
    });
  }

  function transition(next: EmergencyPhase): boolean {
    const current = get().phase;

    if (current.kind === next.kind) {
      patch({ phase: next });

      return true;
    }

    if (!canTransition(current.kind, next.kind)) {
      events.emit('emergency:failed', {
        error: createEmergencyError(
          'invalid_transition',
          `Cannot move from ${current.kind} to ${next.kind}.`,
        ),
        operation: 'mount',
      });

      return false;
    }

    patch({ phase: next });

    return true;
  }

  function pushMessage(kind: MessageKind, text: string): void {
    messageSequence += 1;

    const message: Message = {
      id: `${Date.now()}-${messageSequence}`,
      kind,
      text,
      createdAt: Date.now(),
    };

    patch({ messages: [...get().messages, message].slice(-MAX_MESSAGES) });
  }

  function fail(
    error: EmergencyError,
    operation: EmergencyOperation,
    options: FailOptions = {},
  ): void {
    patch({ lastError: error });

    if (options.message !== null) {
      pushMessage('error', options.message ?? error.message);
    }

    if (options.phase !== null) {
      transition(options.phase ?? { kind: 'error', error });
    }

    events.emit('emergency:failed', { error, operation });
  }

  function emitFallback(error: EmergencyError): void {
    events.emit('emergency:fallback', {
      error,
      fallback: config.fallback ?? null,
    });
  }

  function stopRealtime(): void {
    realtimeSubscription?.disconnect();
    realtimeSubscription = null;
    subscribedPhones = [];
  }

  function startRealtime(responders: readonly Responder[]): void {
    const realtime = config.realtime ?? null;

    if (!realtime) {
      if (responders.length > 0) {
        patch({ realtimeStatus: 'unavailable' });
      }

      return;
    }

    const phones = [...new Set(responders.map((responder) => responder.phone))];

    if (
      realtimeSubscription &&
      phones.length === subscribedPhones.length &&
      phones.every((phone, index) => phone === subscribedPhones[index])
    ) {
      return;
    }

    realtimeSubscription?.disconnect();
    subscribedPhones = phones;

    if (phones.length === 0) {
      patch({ realtimeStatus: 'unavailable' });

      return;
    }

    realtimeSubscription = realtimeProvider.subscribe(realtime, phones, {
      onStatus(status: RealtimeStatus) {
        const previous = get().realtimeStatus;
        patch({ realtimeStatus: status });

        if (status === 'connected' && previous !== 'connected') {
          scheduleReconcile();
        }
      },
      onEvent() {
        scheduleReconcile();
      },
    });

    if (!realtimeSubscription) {
      patch({ realtimeStatus: 'unavailable' });
    }
  }

  function scheduleReconcile(): void {
    if (reconcileTimer !== null) {
      return;
    }

    const wait = Math.max(
      0,
      RECONCILE_THROTTLE_MS - (Date.now() - lastReconcileAt),
    );

    reconcileTimer = setTimeout(() => {
      reconcileTimer = null;
      lastReconcileAt = Date.now();
      void refresh(true);
    }, wait);
  }

  async function performSession(): Promise<void> {
    const phase = get().phase.kind;

    if (phase === 'idle' || phase === 'error') {
      transition({ kind: 'initializing' });
    }

    try {
      // `/config` hands out the first CSRF token; the BFF rejects `POST /session`
      // without it. Realtime settings come from the mount configuration.
      await bff.config();

      const session = await bff.session(config.code);

      patch({ sessionReady: true, lastError: null });

      if (get().phase.kind === 'initializing') {
        transition({ kind: 'ready' });
      }

      events.emit('session:ready', {
        code: session.code,
        expiresIn: session.expires_in,
      });

      void fetchCredits();
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');
      patch({ sessionReady: false });
      fail(normalized, 'session', {
        phase: { kind: 'error', error: normalized },
      });
    }
  }

  async function ensureSession(): Promise<void> {
    if (get().destroyed || get().sessionReady) {
      return;
    }

    if (!sessionPromise) {
      sessionPromise = performSession().finally(() => {
        sessionPromise = null;
      });
    }

    return sessionPromise;
  }

  async function hydrateCurrent(): Promise<void> {
    try {
      const current = await bff.current();

      if (current.active && current.emergency) {
        const snapshot = payloadToSnapshot(current.emergency, {
          code: config.code,
        });

        patch({
          snapshot,
          responders: snapshot.responders,
          resumeAvailable: !get().panelOpen,
          failures: [],
          lastError: null,
          geolocationError: null,
        });
        transition({
          kind: 'active',
          emergencyId: snapshot.emergencyId,
          simulated: snapshot.simulated,
        });
        startRealtime(snapshot.responders);
        events.emit('emergency:resumed', { snapshot });

        return;
      }

      patch({ resumeAvailable: false, snapshot: null, responders: [] });

      if (get().phase.kind !== 'ready') {
        transition({ kind: 'ready' });
      }
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');
      patch({ resumeAvailable: false });

      if (normalized.code === 'unauthenticated') {
        return;
      }

      fail(normalized, 'resume', {
        phase:
          get().phase.kind === 'active'
            ? null
            : { kind: 'error', error: normalized },
      });
    }
  }

  async function resume(): Promise<void> {
    if (get().destroyed) {
      return;
    }

    await ensureSession();

    if (!get().sessionReady) {
      return;
    }

    await hydrateCurrent();
    await fetchCredits();
  }

  async function activate(): Promise<void> {
    if (get().destroyed) {
      return;
    }

    const phase = get().phase.kind;

    if (phase === 'activating' || phase === 'active') {
      open('activate');

      return;
    }

    open('activate');
    await ensureSession();

    if (!get().sessionReady || !transition({ kind: 'activating' })) {
      return;
    }

    patch({ lastError: null, geolocationError: null, abortResult: null });

    let position;

    try {
      position = await geolocation.getCurrentPosition(
        config.geolocationTimeoutMs ?? 8000,
      );
      patch({ geolocation: position });
      events.emit('emergency:location', { geolocation: position });
    } catch (error) {
      const normalized = geolocationFailure(error);
      patch({ geolocation: null, geolocationError: normalized });
      transition({ kind: 'ready' });
      events.emit('emergency:failed', {
        error: normalized,
        operation: 'geolocation',
      });
      emitFallback(normalized);

      return;
    }

    try {
      const contactPhone = get().contactPhone;
      const result = await bff.activate(
        contactPhone === null
          ? { geolocation: position }
          : { geolocation: position, reporter_phone: contactPhone },
      );
      const snapshot = resultToSnapshot(result, config.code);
      const responders = result.responders.map(toResponder);
      const failures = result.failures.map(toFailure);
      const hydrated: EmergencySnapshot = {
        ...snapshot,
        responders,
        reporterPhone: result.reporter_phone ?? get().contactPhone,
      };

      patch({
        snapshot: hydrated,
        responders,
        failures,
        resumeAvailable: false,
        lastError: null,
      });
      transition({
        kind: 'active',
        emergencyId: hydrated.emergencyId,
        simulated: result.simulated,
      });
      pushMessage(
        failures.length > 0 ? 'warning' : 'success',
        failures.length > 0 ? copy.partialFailure : copy.activeBanner,
      );
      events.emit('emergency:activated', {
        snapshot: hydrated,
        geolocation: position,
      });
      startRealtime(responders);
      await fetchCredits();
      await refreshLoadedHistory();
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');

      if (normalized.code === 'emergency_already_active') {
        pushMessage('info', copy.emergencyActiveError);
        await hydrateCurrent();

        return;
      }

      if (normalized.code === 'insufficient_credits') {
        fail(normalized, 'activate', {
          phase: { kind: 'ready' },
          message: copy.insufficientCredits,
        });
        emitFallback(normalized);

        return;
      }

      fail(normalized, 'activate', { phase: { kind: 'ready' } });
      emitFallback(normalized);
    }
  }

  async function simulate(): Promise<void> {
    if (get().destroyed) {
      return;
    }

    const snapshot = get().snapshot;

    if (snapshot?.active && !snapshot.simulated) {
      pushMessage('warning', copy.emergencyActiveError);

      return;
    }

    if (['simulating', 'activating', 'aborting'].includes(get().phase.kind)) {
      return;
    }

    await ensureSession();

    if (!get().sessionReady || !transition({ kind: 'simulating' })) {
      return;
    }

    patch({
      lastError: null,
      simulationResult: null,
      geolocationError: null,
    });

    let position;

    try {
      position = await geolocation.getCurrentPosition(
        config.geolocationTimeoutMs ?? 8000,
      );
      patch({ geolocation: position });
      events.emit('emergency:location', { geolocation: position });
    } catch (error) {
      const normalized = geolocationFailure(error);
      patch({ geolocation: null, geolocationError: normalized });
      transition({ kind: 'ready' });
      events.emit('emergency:failed', {
        error: normalized,
        operation: 'geolocation',
      });
      emitFallback(normalized);

      return;
    }

    try {
      const result = await bff.simulacrum({ geolocation: position });
      const responders = result.responders.map(toResponder);
      const failures = result.failures.map(toFailure);
      const simulationResult: SimulationResult = {
        ok: true,
        message:
          failures.length > 0 ? copy.partialFailure : copy.simulateResultOk,
        at: Date.now(),
        partial: failures.length > 0,
      };

      patch({
        responders,
        failures,
        simulationResult,
        simulationConfirmation: false,
      });
      transition({ kind: 'ready' });
      pushMessage(
        failures.length > 0 ? 'warning' : 'success',
        simulationResult.message,
      );
      events.emit('emergency:simulated', {
        responders,
        failures,
        geolocation: position,
      });
      await fetchCredits();
      await refreshLoadedHistory();
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');
      const insufficientCredits = normalized.code === 'insufficient_credits';
      const simulationResult: SimulationResult = {
        ok: false,
        message: insufficientCredits
          ? copy.insufficientCredits
          : copy.simulateResultFail,
        at: Date.now(),
        code: normalized.code,
      };

      patch({ simulationResult });
      transition({ kind: 'ready' });
      fail(normalized, 'simulate', {
        phase: null,
        message: insufficientCredits ? copy.insufficientCredits : undefined,
      });
    }
  }

  async function refresh(silent = false): Promise<void> {
    const snapshot = get().snapshot;

    if (
      get().destroyed ||
      !snapshot ||
      snapshot.simulated ||
      snapshot.emergencyId === ''
    ) {
      return;
    }

    if (refreshing) {
      return;
    }

    refreshing = true;

    if (!silent) {
      transition({ kind: 'refreshing', emergencyId: snapshot.emergencyId });
    }

    try {
      const result = await bff.refresh(snapshot.emergencyId);
      const next = payloadToSnapshot(result.emergency, {
        code: config.code,
        simulated: snapshot.simulated,
      });
      const responders =
        next.responders.length > 0 ? next.responders : get().responders;
      const updated: EmergencySnapshot = { ...next, responders };

      patch({ snapshot: updated, responders, lastError: null });

      if (get().phase.kind === 'refreshing') {
        transition({
          kind: 'active',
          emergencyId: updated.emergencyId,
          simulated: updated.simulated,
        });
      }

      startRealtime(responders);
      events.emit('emergency:updated', { snapshot: updated });
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');

      if (get().phase.kind === 'refreshing') {
        transition({
          kind: 'active',
          emergencyId: snapshot.emergencyId,
          simulated: snapshot.simulated,
        });
      }

      fail(normalized, 'refresh', {
        phase: null,
        message: silent ? null : undefined,
      });
    } finally {
      refreshing = false;
    }
  }

  function keepEmergencyAfterAbort(
    abortResult: AbortResult,
    snapshot: EmergencySnapshot,
    options: {
      readonly error: EmergencyError;
      readonly message?: string;
      readonly responders?: readonly Responder[];
      readonly failures?: readonly EmergencyFailure[];
    },
  ): void {
    const responders = options.responders ?? snapshot.responders;

    patch({
      abortResult,
      abortConfirmation: false,
      ...(options.responders
        ? {
            responders: options.responders,
            snapshot: { ...snapshot, responders },
          }
        : {}),
      ...(options.failures ? { failures: options.failures } : {}),
    });
    transition({
      kind: 'active',
      emergencyId: snapshot.emergencyId,
      simulated: snapshot.simulated,
    });
    fail(options.error, 'abort', {
      phase: null,
      message: options.message,
    });
  }

  function clearAfterAbort(
    abortResult: AbortResult,
    options: {
      readonly emergencyId: string;
      readonly responders: readonly Responder[];
      readonly failures: readonly EmergencyFailure[];
      readonly pushKind: MessageKind;
    },
  ): void {
    patch({
      abortResult,
      responders: options.responders,
      failures: options.failures,
      abortConfirmation: false,
      snapshot: null,
      resumeAvailable: false,
    });
    stopRealtime();
    transition({ kind: 'ready' });
    pushMessage(options.pushKind, abortResult.message);
    events.emit('emergency:aborted', {
      emergencyId: options.emergencyId,
      responders: options.responders,
    });
  }

  async function abort(): Promise<void> {
    if (get().destroyed) {
      return;
    }

    const snapshot = get().snapshot;

    if (get().phase.kind !== 'active' || !snapshot) {
      return;
    }

    if (!get().abortConfirmation) {
      patch({ abortConfirmation: true });

      return;
    }

    if (snapshot.simulated || snapshot.emergencyId === '') {
      patch({
        snapshot: null,
        responders: [],
        resumeAvailable: false,
        abortConfirmation: false,
      });
      transition({ kind: 'ready' });
      pushMessage('info', 'No hay una emergencia real activa.');

      return;
    }

    if (!transition({ kind: 'aborting', emergencyId: snapshot.emergencyId })) {
      return;
    }

    patch({ lastError: null, abortResult: null });

    try {
      const result = await bff.abort(snapshot.emergencyId);
      const responders = result.responders.map(toResponder);
      const failures = result.failures.map(toFailure);

      if (!result.deleted) {
        const abortResult: AbortResult = {
          ok: false,
          message: copy.abortResultFail,
          at: Date.now(),
          code: 'unknown',
        };

        keepEmergencyAfterAbort(abortResult, snapshot, {
          responders,
          failures,
          error: createEmergencyError('unknown', copy.abortResultFail, {
            status: null,
          }),
          message: copy.abortResultFail,
        });

        return;
      }

      const partial = failures.length > 0 || result.total_failure === true;
      const abortResult: AbortResult = {
        ok: true,
        message: partial ? copy.abortResultPartial : copy.abortResultOk,
        at: Date.now(),
        partial,
      };

      clearAfterAbort(abortResult, {
        emergencyId: snapshot.emergencyId,
        responders,
        failures,
        pushKind: partial ? 'warning' : 'success',
      });
      await fetchCredits();
      await refreshLoadedHistory();
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');

      if (normalized.code === 'emergency_not_found') {
        const abortResult: AbortResult = {
          ok: true,
          message: copy.abortAlreadyDone,
          at: Date.now(),
          code: 'emergency_not_found',
        };

        clearAfterAbort(abortResult, {
          emergencyId: snapshot.emergencyId,
          responders: [],
          failures: [],
          pushKind: 'info',
        });
        await fetchCredits();
        await refreshLoadedHistory();

        return;
      }

      const insufficientCredits = normalized.code === 'insufficient_credits';
      const abortResult: AbortResult = {
        ok: false,
        message: insufficientCredits
          ? copy.abortCreditsText
          : copy.abortResultFail,
        at: Date.now(),
        code: normalized.code,
      };

      keepEmergencyAfterAbort(abortResult, snapshot, {
        error: normalized,
        message: insufficientCredits ? copy.abortCreditsText : undefined,
      });
    }
  }

  async function loadPricing(): Promise<readonly CreditPack[]> {
    try {
      const [packs] = await Promise.all([
        packsClient.fetchCreditPacks(),
        bff.checkoutConfig().then(
          (next) => {
            if (!get().destroyed) {
              patchCheckout({ config: next });
            }
          },
          () => undefined,
        ),
      ]);

      if (!get().destroyed) {
        patchPricing({ status: 'ready', packs, error: null });
      }

      return packs;
    } catch (error) {
      const normalized = toEmergencyError(error, 'network');

      if (!get().destroyed) {
        patchPricing({ status: 'error', error: normalized });
      }

      throw normalized;
    }
  }

  const pricingQuery: PricingQueryDescriptor = {
    queryKey: makePricingQueryKey(config.bffBaseUrl, config.code),
    queryFn: loadPricing,
    staleTime: PRICING_QUERY_STALE_TIME_MS,
  };

  async function fetchPacks(options: PricingFetchOptions = {}): Promise<void> {
    if (get().destroyed) {
      return;
    }

    if (options.silent !== true) {
      patchPricing({ status: 'loading', error: null });
    }

    const descriptor: PricingQueryDescriptor =
      options.force === true ? { ...pricingQuery, staleTime: 0 } : pricingQuery;

    try {
      const packs = deps.pricingCache
        ? await deps.pricingCache.fetchQuery(descriptor)
        : await descriptor.queryFn();

      if (!get().destroyed) {
        const current = get().pricing;

        // Keeps the store in sync with the resolved catalog.
        if (current.status !== 'ready' || current.packs !== packs) {
          patchPricing({ status: 'ready', packs, error: null });
        }
      }
    } catch {
      if (options.silent === true && get().pricing.packs.length > 0) {
        patchPricing({ status: 'ready', error: null });
      }
    }
  }

  function checkoutFailureKind(code: string): CheckoutFailureKind {
    switch (code) {
      case 'checkout_validation_failed':
      case 'validation_failed':
        return 'validation';
      case 'payment_mismatch':
      case 'payment_not_found':
      case 'payment_not_settled':
        return 'refused';
      case 'payment_already_claimed':
        return 'conflict';
      case 'checkout_not_available':
      case 'pack_unavailable':
      case 'currency_unsupported':
      case 'delivery_limit':
        return 'unavailable';
      case 'quote_expired':
        return 'expired';
      case 'purchase_not_found':
      case 'status_not_allowed':
        return 'status';
      default:
        return 'retryable';
    }
  }

  function applyCheckoutError(error: EmergencyError): void {
    stopCheckoutPolling();
    patchCheckout({
      status: 'error',
      error,
      failureKind: checkoutFailureKind(error.code),
    });
    events.emit('emergency:failed', { error, operation: 'checkout' });
  }

  function findQuote(displayableId: string) {
    return findCreditPack(get().pricing.packs, displayableId)?.checkout ?? null;
  }

  function quoteIsFresh(expiresAt: string | null): boolean {
    if (expiresAt === null) {
      return true;
    }

    const parsed = Date.parse(expiresAt);

    return Number.isNaN(parsed) || parsed > Date.now();
  }

  async function resolveFreshQuote(displayableId: string) {
    let quote = findQuote(displayableId);

    if (quote !== null && quoteIsFresh(quote.expiresAt)) {
      return quote;
    }

    await fetchPacks({ force: true, silent: true });
    quote = findQuote(displayableId);

    return quote !== null && quoteIsFresh(quote.expiresAt) ? quote : null;
  }

  async function fetchCheckoutBanks(): Promise<void> {
    patchCheckout({ banksStatus: 'loading' });

    try {
      const response = await bff.banks();

      if (get().destroyed) {
        return;
      }

      patchCheckout({
        banks: toCheckoutBanks(response),
        banksStatus: 'ready',
      });
    } catch {
      if (get().destroyed) {
        return;
      }

      patchCheckout({ banksStatus: 'error' });
    }
  }

  function loadCheckoutConfig() {
    return bff.checkoutConfig();
  }

  async function loadPaymentDestinations(
    rail: CheckoutMethod,
    bank?: string,
  ): Promise<void> {
    if (get().destroyed) {
      return;
    }

    const token = destinationsToken + 1;

    destinationsToken = token;
    patchCheckout({ destinationsStatus: 'loading', destinationsRail: rail });

    try {
      const response = await bff.paymentDestinations({ rail, bank });

      if (get().destroyed || token !== destinationsToken) {
        return;
      }

      patchCheckout({
        destinations: toCheckoutDestinations(response),
        destinationsStatus: 'ready',
        destinationsRail: rail,
      });
    } catch {
      if (get().destroyed || token !== destinationsToken) {
        return;
      }

      patchCheckout({
        destinations: [],
        destinationsStatus: 'error',
        destinationsRail: rail,
      });
    }
  }

  function cancelPaymentDestinations(): void {
    destinationsToken += 1;

    if (get().checkout.destinationsStatus === 'loading') {
      patchCheckout({
        destinations: [],
        destinationsStatus: 'idle',
        destinationsRail: null,
      });
    }
  }

  async function beginCheckout(displayableId: string): Promise<boolean> {
    if (get().destroyed) {
      return false;
    }

    await ensureSession();

    if (!get().sessionReady) {
      return false;
    }

    if (get().pricing.packs.length === 0) {
      await fetchPacks();
    }

    const quote = await resolveFreshQuote(displayableId);
    const pack = findCreditPack(get().pricing.packs, displayableId);
    const packId = pack?.displayableId ?? displayableId;

    let config = get().checkout.config;

    if (config === null) {
      try {
        config = await loadCheckoutConfig();
      } catch {
        config = null;
      }
    }

    stopCheckoutPolling();
    stopCreditsPolling();
    destinationsToken += 1;
    patchCheckout({
      ...createCheckoutState(),
      packId,
      quote,
      config,
    });

    if (quote === null) {
      applyCheckoutError(
        createEmergencyError(
          'pack_unavailable',
          'El paquete no está disponible para compra.',
        ),
      );

      return false;
    }

    if (!quote.ready) {
      applyCheckoutError(
        createEmergencyError(
          'pack_unavailable',
          quote.reason === 'product_not_configured'
            ? 'Este paquete aún no tiene un producto de compra configurado.'
            : 'La compra de paquetes está deshabilitada.',
        ),
      );

      return false;
    }

    if (config !== null && !config.enabled) {
      applyCheckoutError(
        createEmergencyError(
          'checkout_not_available',
          'Esta recarga aún no está disponible.',
        ),
      );

      return false;
    }

    void fetchCheckoutBanks();

    return true;
  }

  function toCheckoutPayload(
    submission: CheckoutSubmission,
    quoteTotal: string,
  ): CheckoutRequestPayload {
    const { buyer, payment } = submission;

    return {
      pack: submission.pack,
      quote_total: quoteTotal,
      buyer: {
        name: buyer.name,
        document_type: buyer.documentType,
        document_number: buyer.documentNumber,
        email: buyer.email,
        phone: buyer.phone,
        billing_address: buyer.billingAddress,
      },
      payment: {
        method: payment.method,
        bank_code: payment.bankCode,
        bank_reference: payment.bankReference,
        payer_phone: payment.payerPhone,
        paid_at: payment.paidAt,
      },
    };
  }

  function applyConfirmedCredits(outcome: CheckoutCreditsOutcome): void {
    if (outcome.balance === null) {
      return;
    }

    const current = get().credits.credit;

    patchCredits({
      credit: {
        code: current?.code ?? '',
        domain: current?.domain ?? 'emergency',
        balance: outcome.balance,
        contactsCount: current?.contactsCount ?? 0,
        rounds: outcome.rounds ?? current?.rounds ?? 0,
        extraAlerts: current?.extraAlerts ?? 0,
        roundsLabel: current?.roundsLabel ?? '',
      },
    });
  }

  function checkoutPurchaseId(
    checkout: CheckoutState = get().checkout,
  ): string | undefined {
    return checkout.result?.purchase_id ?? checkout.statusDetail?.purchase_id;
  }

  async function finalizeCredits(
    detail: CheckoutStatusResponse,
  ): Promise<void> {
    const outcome = readCheckoutCredits(detail);

    patchCheckout({
      statusDetail: detail,
      creditsStatus: 'confirmed',
    });
    stopCreditsPolling();
    applyConfirmedCredits(outcome);
    await fetchCredits({ silent: true });

    if (get().destroyed) {
      return;
    }

    applyConfirmedCredits(outcome);
  }

  /** Confirms a purchase whose `POST` was not verified yet. */
  async function finalizeCheckout(
    detail: CheckoutStatusResponse | null,
  ): Promise<void> {
    const purchaseId = detail?.purchase_id ?? null;

    if (detail !== null) {
      const outcome = readCheckoutCredits(detail);

      patchCheckout({ statusDetail: detail, creditsStatus: 'confirmed' });
      applyConfirmedCredits(outcome);
    }

    stopCheckoutPolling();

    await fetchCredits();

    if (get().destroyed) {
      return;
    }

    if (purchaseId !== null && checkoutPurchaseId() !== purchaseId) {
      return;
    }

    patchCheckout({
      status: 'success',
      error: null,
      failureKind: null,
    });
  }

  async function pollCheckout(
    purchaseId: string,
    tick: PollTick,
  ): Promise<boolean> {
    const alive = (): boolean => !get().destroyed && tick.isCurrent();

    if (!alive()) {
      return false;
    }

    try {
      const detail = await bff.fetchCheckoutStatus(purchaseId);

      if (!alive() || get().checkout.status === 'success') {
        return false;
      }

      patchCheckout({ statusDetail: detail });

      if (readCheckoutCredits(detail).confirmed) {
        await finalizeCheckout(detail);

        return false;
      }
    } catch (error) {
      if (!alive() || get().checkout.status === 'success') {
        return false;
      }

      const normalized = toEmergencyError(error, 'network');

      if (checkoutFailureKind(normalized.code) === 'status') {
        applyCheckoutError(normalized);

        return false;
      }
    }

    if (tick.elapsed >= checkoutPollBudgetMs) {
      patchCheckout({ status: 'pending', error: null });

      return false;
    }

    return true;
  }

  /**
   * Reads the credit status and updates only the credits sub-state.
   */
  async function pollCredits(
    purchaseId: string,
    tick: PollTick,
  ): Promise<boolean> {
    const alive = (): boolean => !get().destroyed && tick.isCurrent();

    if (!alive() || get().checkout.status !== 'success') {
      return false;
    }

    const before = get().checkout.creditsStatus;

    try {
      const detail = await bff.fetchCheckoutStatus(purchaseId);

      if (!alive()) {
        return false;
      }

      patchCheckout({ statusDetail: detail });

      const phase = resolveCheckoutCreditsPhase(
        readCheckoutCredits(detail),
        before,
        tick.elapsed,
        creditsRetryAfterMs,
      );

      if (phase === 'confirmed') {
        await finalizeCredits(detail);

        return false;
      }

      if (phase === 'failed') {
        patchCheckout({ creditsStatus: 'failed' });

        return false;
      }

      if (phase === 'retrying') {
        patchCheckout({ creditsStatus: 'retrying' });
      }
    } catch {
      if (!alive()) {
        return false;
      }

      if (before !== 'confirmed' && before !== 'failed') {
        patchCheckout({ creditsStatus: 'retrying' });
      }
    }

    return true;
  }

  function startCheckoutPolling(purchaseId: string): void {
    checkoutPollLoop.start(purchaseId);
  }

  function stopCheckoutPolling(): void {
    checkoutPollLoop.stop();
  }

  function stopCreditsPolling(): void {
    creditsPollLoop.stop();
  }

  function startCreditsPolling(purchaseId: string): void {
    creditsPollLoop.start(purchaseId);
  }

  function resumeCreditsPolling(): void {
    const checkout = get().checkout;

    if (
      checkout.status !== 'success' ||
      (checkout.creditsStatus !== 'pending' &&
        checkout.creditsStatus !== 'retrying')
    ) {
      return;
    }

    const purchaseId = checkoutPurchaseId(checkout);

    if (purchaseId === undefined) {
      return;
    }

    startCreditsPolling(purchaseId);
  }

  async function submitCheckout(submission: CheckoutSubmission): Promise<void> {
    if (get().destroyed) {
      return;
    }

    const status = get().checkout.status;

    if (status === 'submitting' || status === 'verifying') {
      return;
    }

    stopCheckoutPolling();
    stopCreditsPolling();

    patchCheckout({
      status: 'submitting',
      creditsStatus: 'idle',
      packId: submission.pack,
      result: null,
      statusDetail: null,
      error: null,
      failureKind: null,
    });

    const quote = findQuote(submission.pack);

    if (quote === null || !quoteIsFresh(quote.expiresAt)) {
      applyCheckoutError(
        createEmergencyError(
          'quote_expired',
          'La cotización cambió. Actualiza el paquete e intenta de nuevo.',
        ),
      );

      return;
    }

    patchCheckout({ quote });

    try {
      const result = await bff.submitCheckout(
        toCheckoutPayload(submission, quote.total),
      );

      if (get().destroyed) {
        return;
      }

      patchCheckout({ result });

      if (result.status === 'verified') {
        stopCheckoutPolling();
        patchCheckout({
          status: 'success',
          creditsStatus: 'pending',
          error: null,
          failureKind: null,
        });
        void fetchCredits({ silent: true });
        startCreditsPolling(result.purchase_id);

        return;
      }

      patchCheckout({ status: 'verifying' });
      startCheckoutPolling(result.purchase_id);
    } catch (error) {
      if (get().destroyed) {
        return;
      }

      applyCheckoutError(toEmergencyError(error, 'network'));
    }
  }

  async function refreshCheckoutStatus(): Promise<void> {
    const purchaseId = checkoutPurchaseId();

    if (get().destroyed || purchaseId === undefined) {
      return;
    }

    const isCurrent = (): boolean => checkoutPurchaseId() === purchaseId;

    try {
      const detail = await bff.fetchCheckoutStatus(purchaseId);

      if (get().destroyed || !isCurrent()) {
        return;
      }

      const live = get().checkout;

      if (live.status === 'success') {
        patchCheckout({ statusDetail: detail });

        const phase = resolveCheckoutCreditsPhase(
          readCheckoutCredits(detail),
          live.creditsStatus,
          Number.POSITIVE_INFINITY,
          0,
        );

        if (phase === 'confirmed') {
          await finalizeCredits(detail);
        } else if (phase === 'failed') {
          patchCheckout({ creditsStatus: 'failed' });
        } else if (phase === 'retrying') {
          patchCheckout({ creditsStatus: 'retrying' });
        }

        return;
      }

      if (readCheckoutCredits(detail).confirmed) {
        await finalizeCheckout(detail);
      } else {
        patchCheckout({
          status: 'pending',
          statusDetail: detail,
          error: null,
        });
      }
    } catch (error) {
      if (get().destroyed || !isCurrent()) {
        return;
      }

      if (get().checkout.status === 'success') {
        if (get().checkout.creditsStatus === 'pending') {
          patchCheckout({ creditsStatus: 'retrying' });
        }

        return;
      }

      applyCheckoutError(toEmergencyError(error, 'network'));
    }
  }

  function resetCheckout(): void {
    stopCheckoutPolling();
    stopCreditsPolling();
    destinationsToken += 1;
    patchCheckout(createCheckoutState());
  }

  function open(reason: PanelOpenReason = 'manual'): void {
    if (get().destroyed) {
      return;
    }

    patch({ panelOpen: true, resumeAvailable: false });
    events.emit('panel:opened', { reason });
    void fetchCredits();
    resumeCreditsPolling();
  }

  function close(reason: PanelCloseReason = 'close'): void {
    if (!get().panelOpen) {
      return;
    }

    patch({
      panelOpen: false,
      abortConfirmation: false,
      simulationConfirmation: false,
      contactPhone: null,
    });
    stopCreditsPolling();
    events.emit('panel:closed', { reason });
  }

  function reconcileNow(): void {
    const snapshot = get().snapshot;

    if (!snapshot || snapshot.simulated || snapshot.emergencyId === '') {
      return;
    }

    lastReconcileAt = Date.now();
    void refresh(true);
  }

  function onVisibilityChange(): void {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible'
    ) {
      scheduleReconcile();
    }
  }

  function registerReconcileListeners(): () => void {
    if (typeof window === 'undefined') {
      return () => undefined;
    }

    window.addEventListener('focus', scheduleReconcile);
    window.addEventListener('online', reconcileNow);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      window.removeEventListener('focus', scheduleReconcile);
      window.removeEventListener('online', reconcileNow);

      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }

  const removeReconcileListeners = registerReconcileListeners();

  function destroy(): void {
    if (get().destroyed) {
      return;
    }

    removeReconcileListeners();
    stopCheckoutPolling();
    stopCreditsPolling();

    if (reconcileTimer !== null) {
      clearTimeout(reconcileTimer);
      reconcileTimer = null;
    }

    bff.destroy();
    deps.pricingCache?.clear(pricingQuery.queryKey);
    realtimeSubscription?.disconnect();
    realtimeSubscription = null;
    subscribedPhones = [];

    patch({
      destroyed: true,
      phase: { kind: 'idle' },
      panelOpen: false,
      sessionReady: false,
      resumeAvailable: false,
      snapshot: null,
      responders: [],
      failures: [],
      messages: [],
      credits: createCreditsState(),
      pricing: createPricingState(),
      checkout: createCheckoutState(),
      lastError: null,
      geolocation: null,
      geolocationError: null,
      contactPhone: null,
      realtimeStatus: 'idle',
      abortResult: null,
      simulationResult: null,
      abortConfirmation: false,
      simulationConfirmation: false,
    });
    events.emit('panel:closed', { reason: 'destroy' });
    events.clear();
  }

  const client: EmergencyClient = {
    pricingQuery,
    open,
    close,
    destroy,
    getState: get,
    subscribe: (listener) => store.subscribe(listener),
    on: (event, handler) => events.on(event, handler),
    off: (event, handler) => events.off(event, handler),
    ensureSession,
    resume,
    refreshCredits: (options) => fetchCredits(options),
    loadCreditHistory: (page, perPage, options) =>
      fetchCreditHistory(page, perPage, options),
    fetchPacks: (options) => fetchPacks(options),
    beginCheckout,
    loadPaymentDestinations,
    cancelPaymentDestinations,
    submitCheckout,
    refreshCheckoutStatus,
    resetCheckout,
    dismissResume: () => patch({ resumeAvailable: false }),
    activate,
    simulate,
    refresh: () => refresh(false),
    abort,
    requestAbortConfirmation: () => {
      if (get().phase.kind === 'active') {
        patch({ abortConfirmation: true });
      }
    },
    cancelAbortConfirmation: () => patch({ abortConfirmation: false }),
    requestSimulationConfirmation: () => {
      if (!get().snapshot?.active) {
        patch({ simulationConfirmation: true });
      }
    },
    cancelSimulationConfirmation: () =>
      patch({ simulationConfirmation: false }),
    dismissFeedback: () => {
      const state = get();
      const dismissedFailure =
        state.geolocationError !== null ||
        state.abortResult?.ok === false ||
        state.simulationResult?.ok === false ||
        (state.phase.kind === 'ready' && state.lastError !== null);

      patch({
        abortResult: null,
        simulationResult: null,
        geolocationError: null,
        ...(dismissedFailure ? { lastError: null } : {}),
      });
    },
    setContactPhone: (phone) => patch({ contactPhone: phone }),
  };

  return { client, store, events, pricingQuery };
}
