import { useCallback, useMemo } from 'react';
import type { CreditPack, CreditPackQuote } from '@/core/credits';
import { isEmergencyError } from '@/core/errors';
import type { EmergencyError, PricingStatus } from '@/core/types';
import { useEmergencyContext } from '@/react/context';
import { useEmergencyStore } from '@/react/hooks/useEmergencyStore';
import { usePricingQuery } from '@/react/hooks/usePricingQuery';
import { pricingCopy } from '@/react/screens/pricing/copy';
import {
  formatPriceLabel,
  formatQuotedAt,
  formatRateLabel,
  formatVesAmount,
} from '@/react/screens/pricing/format';

/** View model rendered by the pricing cards. */
export interface PricingPackage {
  readonly id: string;
  readonly label: string;
  readonly messages: number;
  readonly priceLabel: string;
  readonly priceCaption: string;
  readonly perMessageLabel: string;
  readonly totalLabel: string;
  readonly rateLabel: string;
  readonly quotedAtLabel: string;
  readonly quotedAtIso: string;
  readonly rounds: number;
  readonly roundsNote: string;
  readonly highlighted: boolean;
  readonly badge?: string;
  readonly checkoutReady: boolean;
  readonly disabledReason: string;
}

export interface PricingReference {
  readonly rateLabel: string;
  readonly quotedAtLabel: string;
  readonly quotedAtIso: string;
  readonly present: boolean;
}

export interface PricingPackagesState {
  readonly status: PricingStatus;
  readonly packages: readonly PricingPackage[];
  readonly reference: PricingReference;
  readonly error: EmergencyError | null;
  readonly retry: () => void;
}

function quoteDisabledReason(
  quote: CreditPackQuote,
  checkoutEnabled: boolean | null,
): string {
  if (checkoutEnabled === false) {
    return pricingCopy.checkoutDisabled;
  }

  if (quote.reason === 'product_not_configured') {
    return pricingCopy.productNotConfigured;
  }

  if (quote.reason === 'checkout_disabled' || !quote.ready) {
    return pricingCopy.checkoutDisabled;
  }

  if (quote.total.trim() === '') {
    return pricingCopy.quoteUnavailable;
  }

  return '';
}

export function toPricingPackage(
  pack: CreditPack,
  checkoutEnabled: boolean | null = null,
  locale = 'es',
): PricingPackage {
  const quote = pack.checkout;
  const disabledReason =
    quote === null
      ? pricingCopy.quoteUnavailable
      : quoteDisabledReason(quote, checkoutEnabled);

  return {
    id: pack.displayableId || pack.id,
    label: pack.name,
    messages: pack.alerts,
    priceLabel: formatPriceLabel(pack.price),
    priceCaption: pack.taxIncluded ? pricingCopy.taxIncluded : '',
    perMessageLabel: formatPriceLabel(pack.pricePerAlert),
    totalLabel: quote === null ? '' : formatVesAmount(quote.total, locale),
    rateLabel:
      quote === null ? '' : formatRateLabel(quote.exchangeRate, locale),
    quotedAtLabel: quote === null ? '' : formatQuotedAt(quote.quotedAt),
    quotedAtIso: quote === null ? '' : (quote.quotedAt ?? ''),
    rounds: pack.rounds,
    roundsNote:
      pack.roundsNote !== null && pack.roundsNote.trim() !== ''
        ? pack.roundsNote
        : pricingCopy.footnote,
    highlighted: pack.isFeatured,
    badge: pack.badgeText ?? undefined,
    checkoutReady: quote !== null && disabledReason === '',
    disabledReason,
  };
}

export function usePricingPackages(): PricingPackagesState {
  const { client, config, queryClient } = useEmergencyContext();
  const query = usePricingQuery({ enabled: false });
  const checkoutConfig = useEmergencyStore((state) => state.checkout.config);
  const packs = query.data ?? [];

  const status: PricingStatus = query.isError
    ? 'error'
    : query.data !== undefined
      ? 'ready'
      : query.isFetching
        ? 'loading'
        : 'idle';

  const packages = useMemo(
    () =>
      packs.map((pack) =>
        toPricingPackage(
          pack,
          checkoutConfig === null ? null : checkoutConfig.enabled,
          config.locale ?? 'es',
        ),
      ),
    [checkoutConfig, config.locale, packs],
  );

  const reference = useMemo<PricingReference>(() => {
    const quoted = packages.find((pkg) => pkg.rateLabel !== '');

    if (quoted === undefined) {
      return {
        rateLabel: '',
        quotedAtLabel: '',
        quotedAtIso: '',
        present: false,
      };
    }

    return {
      rateLabel: quoted.rateLabel,
      quotedAtLabel: quoted.quotedAtLabel,
      quotedAtIso: quoted.quotedAtIso,
      present: true,
    };
  }, [packages]);

  const retry = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: client.pricingQuery.queryKey,
    });
  }, [client, queryClient]);

  return {
    status,
    packages,
    reference,
    error: isEmergencyError(query.error) ? query.error : null,
    retry,
  };
}
