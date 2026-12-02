import { useCallback, useEffect, useMemo } from 'react';
import type { CreditPack, CreditPackQuote } from '@/core/credits';
import type { EmergencyError, PricingStatus } from '@/core/types';
import { useEmergencyContext } from '@/react/context';
import { useEmergencyStore } from '@/react/hooks/useEmergencyStore';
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
  readonly rounds: number;
  readonly roundsNote: string;
  readonly highlighted: boolean;
  readonly badge?: string;
  readonly checkoutReady: boolean;
  readonly disabledReason: string;
}

export interface PricingPackagesState {
  readonly status: PricingStatus;
  readonly packages: readonly PricingPackage[];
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
  const { client, config } = useEmergencyContext();
  const pricing = useEmergencyStore((state) => state.pricing);
  const checkoutConfig = useEmergencyStore((state) => state.checkout.config);

  useEffect(() => {
    void client.fetchPacks();
  }, [client]);

  const packages = useMemo(
    () =>
      pricing.packs.map((pack) =>
        toPricingPackage(
          pack,
          checkoutConfig === null ? null : checkoutConfig.enabled,
          config.locale ?? 'es',
        ),
      ),
    [checkoutConfig, config.locale, pricing.packs],
  );

  const retry = useCallback(() => {
    void client.fetchPacks();
  }, [client]);

  return {
    status: pricing.status,
    packages,
    error: pricing.error,
    retry,
  };
}
