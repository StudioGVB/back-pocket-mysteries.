'use client';

import { useState, useEffect, useCallback } from 'react';
import { Locale } from '@/lib/i18n-config';
import {
  REGIONAL_PRICES,
  RegionalPriceMatrix,
  TierPricesGbp,
  PriceTierKey,
  getRegionalPrice,
  getFormattedPrice,
  buildRegionalPricesFromGbp,
} from '@/utils/localization';

interface LivePricingState {
  gbp: TierPricesGbp;
  regional: RegionalPriceMatrix;
  updatedAt: string;
}

const DEFAULT_STATE: LivePricingState = {
  gbp: {
    basic: REGIONAL_PRICES.GBP.basic,
    premium: REGIONAL_PRICES.GBP.premium,
    grand: REGIONAL_PRICES.GBP.grand,
    subscribe: REGIONAL_PRICES.GBP.subscribe,
  },
  regional: REGIONAL_PRICES,
  updatedAt: '',
};

let cachedPricing: LivePricingState | null = null;
let inflightPromise: Promise<LivePricingState> | null = null;
let lastFetchTimestamp = 0;
const CACHE_TTL_MS = 15_000;

export function invalidateLivePricingCache() {
  cachedPricing = null;
  lastFetchTimestamp = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('bpm:pricing-updated'));
  }
}

async function fetchLivePricingOnce(force = false): Promise<LivePricingState> {
  const now = Date.now();
  if (!force && cachedPricing && now - lastFetchTimestamp < CACHE_TTL_MS) {
    return cachedPricing;
  }

  if (!inflightPromise || force) {
    inflightPromise = fetch('/api/pricing', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.gbp && data?.regional) {
          const next: LivePricingState = {
            gbp: data.gbp,
            regional: data.regional,
            updatedAt: data.updatedAt || '',
          };
          cachedPricing = next;
          lastFetchTimestamp = Date.now();
          inflightPromise = null;
          return next;
        }
        inflightPromise = null;
        return cachedPricing || DEFAULT_STATE;
      })
      .catch(() => {
        inflightPromise = null;
        return cachedPricing || DEFAULT_STATE;
      });
  }

  return inflightPromise;
}

/**
 * Client hook that subscribes every storefront component, calculator, checkout screen,
 * gift builder, and free tool to the authoritative Admin Settings pack prices.
 */
export function useLivePricing() {
  const [state, setState] = useState<LivePricingState>(cachedPricing || DEFAULT_STATE);

  useEffect(() => {
    let active = true;
    fetchLivePricingOnce(false).then((next) => {
      if (active) setState(next);
    });

    const onUpdated = () => {
      fetchLivePricingOnce(true).then((next) => {
        if (active) setState(next);
      });
    };
    window.addEventListener('bpm:pricing-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('bpm:pricing-updated', onUpdated);
    };
  }, []);

  const getPrice = useCallback(
    (tier: PriceTierKey, currency: string) => getRegionalPrice(tier, currency, state.regional),
    [state.regional]
  );

  const formatPrice = useCallback(
    (tier: PriceTierKey, locale: Locale = 'en', currency?: string) =>
      getFormattedPrice(tier, locale, currency, state.regional),
    [state.regional]
  );

  return {
    gbp: state.gbp,
    regional: state.regional,
    updatedAt: state.updatedAt,
    getPrice,
    formatPrice,
    buildRegionalPricesFromGbp,
  };
}
