import { Locale, i18n } from '@/lib/i18n-config'

export type { Locale }
export { i18n }

export const CURRENCY_MAP: Record<string, string> = {
  US: 'USD',
  GB: 'GBP',
  AU: 'AUD',
  CA: 'CAD',
  EU: 'EUR',
}

export const DEFAULT_CURRENCY = 'USD'

// Pricing tiers in base USD, priced strictly by player count:
// basic: 4–6 players ($19)
// premium: 4–10 players ($25)
// grand: 4–16 players ($33)
// subscribe: Unlimited monthly pass ($39/mo USD / $59/mo AUD)
export const BASE_PRICES = {
  basic: 19,
  premium: 25,
  grand: 33,
  subscribe: 39,
}

export type PriceTierKey = keyof typeof BASE_PRICES

export const PLAYER_TIER_LIMITS: Record<
  'basic' | 'premium' | 'grand',
  { min: number; max: number; label: string; bracketLabel: string; requiredRounds: 3 | 4 | 5 }
> = {
  basic: { min: 5, max: 6, label: '5–6 Suspects (1–6 Players)', bracketLabel: '5–6 Suspects', requiredRounds: 3 },
  premium: { min: 5, max: 10, label: '5–10 Suspects (1–10 Players)', bracketLabel: '7–10 Suspects', requiredRounds: 4 },
  grand: { min: 5, max: 16, label: '5–16 Suspects (1–16 Players)', bracketLabel: '11–16 Suspects', requiredRounds: 5 },
}

// Fixed regional pricing across supported currencies
export const REGIONAL_PRICES: Record<string, Record<PriceTierKey, number>> = {
  USD: { basic: 19, premium: 25, grand: 33, subscribe: 39 },
  GBP: { basic: 15, premium: 20, grand: 25, subscribe: 30 },
  AUD: { basic: 29, premium: 39, grand: 49, subscribe: 59 },
  EUR: { basic: 18, premium: 23, grand: 30, subscribe: 36 },
  CAD: { basic: 25, premium: 34, grand: 45, subscribe: 55 },
  NZD: { basic: 32, premium: 42, grand: 55, subscribe: 65 },
}

export const STRIPE_PRODUCT_IDS: Record<PriceTierKey, string> = {
  basic: 'prod_VZJreupMPp4aPD',
  premium: 'prod_VZJrNTnOuWyTIx',
  grand: 'prod_VZJrAUMODWZBdF',
  subscribe: 'prod_VZJrlaKesck9tc',
}

export const STRIPE_PRICE_IDS: Record<PriceTierKey, Record<string, string>> = {
  basic: {
    USD: 'price_1UYBDmLci6gVVJa0bmmqxgeM',
    GBP: 'price_1UYBDmLci6gVVJa0OhATZAHS',
    AUD: 'price_1UYBDmLci6gVVJa0sLcC4Cfr',
    EUR: 'price_1UYBDnLci6gVVJa0WDhrCrwk',
    CAD: 'price_1UYBDnLci6gVVJa0C9XSxPRS',
    NZD: 'price_1UYBDnLci6gVVJa0c84fn8JB',
  },
  premium: {
    USD: 'price_1UYBDoLci6gVVJa0hx8386Ca',
    GBP: 'price_1UYBDoLci6gVVJa05RA499vM',
    AUD: 'price_1UYBDoLci6gVVJa0riwENCyN',
    EUR: 'price_1UYBDoLci6gVVJa09yMvcp14',
    CAD: 'price_1UYBDpLci6gVVJa0kR2MJRPd',
    NZD: 'price_1UYBDpLci6gVVJa0Z7D7yxFB',
  },
  grand: {
    USD: 'price_1UYBDqLci6gVVJa0dbwI6vxp',
    GBP: 'price_1UYBDqLci6gVVJa01YumFi7Z',
    AUD: 'price_1UYBDqLci6gVVJa00oaq0cRi',
    EUR: 'price_1UYBDqLci6gVVJa0b3DGFsXT',
    CAD: 'price_1UYBDrLci6gVVJa0bCFzt3C3',
    NZD: 'price_1UYBDrLci6gVVJa0vvvKiRbs',
  },
  subscribe: {
    USD: 'price_1UYBDsLci6gVVJa0cbXVCce4',
    GBP: 'price_1UYBDsLci6gVVJa0IkzdAXA6',
    AUD: 'price_1UYBDsLci6gVVJa0ffwibhoN',
    EUR: 'price_1UYBDsLci6gVVJa0LOtYjweN',
    CAD: 'price_1UYBDtLci6gVVJa0oSXFMk5y',
    NZD: 'price_1UYBDtLci6gVVJa02b54zUDv',
  },
}

/**
 * Determines the package pricing tier strictly from the number of active suspects in the cast:
 * - 5–6 suspects -> 'basic' (3 Rounds)
 * - 7–10 suspects (5–10 suspect tier) -> 'premium' (4 Rounds)
 * - 11–16+ suspects (5–16 suspect tier) -> 'grand' (5 Rounds)
 */
export function getTierForPlayerCount(playerCount?: number | null): 'basic' | 'premium' | 'grand' {
  const count = typeof playerCount === 'number' && !isNaN(playerCount) ? playerCount : 8
  if (count <= 6) return 'basic'
  if (count <= 10) return 'premium'
  return 'grand'
}

export function getPackageInfoForMaxPlayers(maxPlayers?: number | null): {
  tier: 'basic' | 'premium' | 'grand'
  label: string
  rangeLabel: string
  requiredCharacters: number
  requiredRounds: 3 | 4 | 5
  baseUsd: number
} {
  const tier = getTierForPlayerCount(maxPlayers)
  if (tier === 'basic') {
    return {
      tier: 'basic',
      label: 'Basic Package',
      rangeLabel: '5–6 Suspects (1–6 Players)',
      requiredCharacters: 6,
      requiredRounds: 3,
      baseUsd: 19,
    }
  }
  if (tier === 'premium') {
    return {
      tier: 'premium',
      label: 'Premium Package',
      rangeLabel: '5–10 Suspects (1–10 Players)',
      requiredCharacters: 10,
      requiredRounds: 4,
      baseUsd: 25,
    }
  }
  return {
    tier: 'grand',
    label: 'Grand Package',
    rangeLabel: '5–16 Suspects (1–16 Players)',
    requiredCharacters: 16,
    requiredRounds: 5,
    baseUsd: 33,
  }
}

/**
 * Kept as a backwards-compatible alias if any caller passes complexity or player count.
 */
export function getTierForComplexity(
  complexityOrCount?: string | number | null
): 'basic' | 'premium' | 'grand' {
  if (typeof complexityOrCount === 'number') {
    return getTierForPlayerCount(complexityOrCount)
  }
  if (complexityOrCount === 'basic') return 'basic'
  if (complexityOrCount === 'grand') return 'grand'
  if (complexityOrCount === 'premium') return 'premium'
  return 'basic'
}

export function getCurrencyForCountry(countryCode: string | null, locale: Locale): string {
  if (!countryCode) return getCurrencyForLocale(locale)

  const code = countryCode.toUpperCase()
  if (code === 'GB' || code === 'UK') return 'GBP'
  if (code === 'AU') return 'AUD'
  if (code === 'NZ') return 'NZD'
  if (code === 'CA') return 'CAD'

  // Eurozone countries
  const eurozone = [
    'FR', 'DE', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'FI', 'IE',
    'GR', 'CY', 'EE', 'LV', 'LT', 'LU', 'MT', 'SK', 'SI',
  ]
  if (eurozone.includes(code)) return 'EUR'

  if (code === 'US') return 'USD'

  return getCurrencyForLocale(locale)
}

export function resolveCurrency(
  countryCode: string | null,
  cookieCurrency: string | undefined | null,
  locale: Locale
): string {
  if (cookieCurrency) {
    return cookieCurrency.toUpperCase()
  }
  return getCurrencyForCountry(countryCode, locale)
}

export function getCurrencyForLocale(locale: Locale | string): string {
  if (String(locale) === 'fr') return 'EUR'
  return 'USD'
}

export const CURRENCY_DISPLAY_PREFIX: Record<string, string> = {
  USD: 'US$',
  AUD: 'A$',
  CAD: 'C$',
  NZD: 'NZ$',
  GBP: '£',
  EUR: '€',
}

export function formatCurrency(amount: number, currency: string, locale: string = 'en-US') {
  const code = (currency || DEFAULT_CURRENCY).toUpperCase().trim()
  const prefix = CURRENCY_DISPLAY_PREFIX[code]
  const rounded = Math.round((Number(amount) || 0) * 100) / 100
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005

  if (prefix) {
    const numStr = new Intl.NumberFormat(locale, {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    }).format(isWhole ? Math.round(rounded) : rounded)
    return `${prefix}${numStr}`
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(rounded)
}

export interface TierPricesGbp {
  basic: number
  premium: number
  grand: number
  subscribe: number
}

export type RegionalPriceMatrix = Record<string, Record<PriceTierKey, number>>

export const CURRENCY_FROM_GBP_MULTIPLIERS: Record<string, number> = {
  GBP: 1,
  USD: 1.28,
  AUD: 1.95,
  EUR: 1.18,
  CAD: 1.72,
  NZD: 2.15,
}

/**
 * Derives a complete multi-currency price matrix directly from the Admin Settings GBP pack prices.
 * When a tier matches the factory GBP baseline (15 / 20 / 25 / 30), preserves the exact hand-tuned
 * regional pricing; whenever an admin changes any tier price, automatically scales all currencies cleanly.
 */
export function buildRegionalPricesFromGbp(
  gbp?: Partial<TierPricesGbp> | null
): RegionalPriceMatrix {
  const cleanGbp: TierPricesGbp = {
    basic: Number(gbp?.basic) > 0 ? Number(gbp!.basic) : REGIONAL_PRICES.GBP.basic,
    premium: Number(gbp?.premium) > 0 ? Number(gbp!.premium) : REGIONAL_PRICES.GBP.premium,
    grand: Number(gbp?.grand) > 0 ? Number(gbp!.grand) : REGIONAL_PRICES.GBP.grand,
    subscribe: Number(gbp?.subscribe) > 0 ? Number(gbp!.subscribe) : REGIONAL_PRICES.GBP.subscribe,
  }

  const tiers: PriceTierKey[] = ['basic', 'premium', 'grand', 'subscribe']
  const matrix: RegionalPriceMatrix = {}

  for (const [currency, mult] of Object.entries(CURRENCY_FROM_GBP_MULTIPLIERS)) {
    const row = {} as Record<PriceTierKey, number>
    for (const tier of tiers) {
      if (currency === 'GBP') {
        row[tier] = cleanGbp[tier]
      } else if (cleanGbp[tier] === REGIONAL_PRICES.GBP[tier] && REGIONAL_PRICES[currency]?.[tier]) {
        row[tier] = REGIONAL_PRICES[currency][tier]
      } else {
        row[tier] = Math.max(1, Math.round(cleanGbp[tier] * mult))
      }
    }
    matrix[currency] = row
  }

  return matrix
}

export function getRegionalPrice(
  tier: PriceTierKey,
  currency: string,
  priceMatrix?: RegionalPriceMatrix | null
) {
  const source = priceMatrix || REGIONAL_PRICES
  const code = (currency || DEFAULT_CURRENCY).toUpperCase().trim()
  const prices = source[code] || source[DEFAULT_CURRENCY] || REGIONAL_PRICES[DEFAULT_CURRENCY]
  return prices[tier] ?? REGIONAL_PRICES[DEFAULT_CURRENCY][tier]
}

export const REFERRAL_CREDIT_GBP = 5

/**
 * Converts a canonical GBP (£) account credit balance into the active checkout currency.
 * When currency is GBP, 1:1 (£5 -> £5). For other currencies, scales proportionally by basic tier price.
 */
export function convertGbpCreditToCurrency(
  amountGbp: number,
  targetCurrency: string,
  priceMatrix?: RegionalPriceMatrix | null
): number {
  const cleanGbp = Math.max(0, Number(amountGbp) || 0)
  if (cleanGbp === 0) return 0
  const code = (targetCurrency || 'GBP').toUpperCase().trim()
  if (code === 'GBP') return Number(cleanGbp.toFixed(2))
  const source = priceMatrix || REGIONAL_PRICES
  const gbpBase = source.GBP?.basic || 15
  const targetBase = (source[code] || source.GBP)?.basic || gbpBase
  return Number(((cleanGbp * targetBase) / gbpBase).toFixed(2))
}

export function convertCurrencyCreditToGbp(
  amountInCurrency: number,
  sourceCurrency: string,
  priceMatrix?: RegionalPriceMatrix | null
): number {
  const cleanAmt = Math.max(0, Number(amountInCurrency) || 0)
  if (cleanAmt === 0) return 0
  const code = (sourceCurrency || 'GBP').toUpperCase().trim()
  if (code === 'GBP') return Number(cleanAmt.toFixed(2))
  const source = priceMatrix || REGIONAL_PRICES
  const gbpBase = source.GBP?.basic || 15
  const sourceBase = (source[code] || source.GBP)?.basic || gbpBase
  return Number(((cleanAmt * gbpBase) / sourceBase).toFixed(2))
}

export function formatDateTime(
  date: Date | string,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions
) {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(locale, options).format(d)
}

export function getFormattedPrice(
  tier: PriceTierKey,
  locale: Locale,
  currency?: string,
  priceMatrix?: RegionalPriceMatrix | null
) {
  const activeCurrency = currency || getCurrencyForLocale(locale)
  const amount = getRegionalPrice(tier, activeCurrency, priceMatrix)
  return formatCurrency(amount, activeCurrency, locale === 'en' ? 'en-US' : 'fr-FR')
}

/**
 * Client-side helper: reads NEXT_CURRENCY cookie if set, otherwise auto-detects
 * native currency from the user's browser timezone / language (GBP, AUD, NZD, CAD, EUR, USD).
 */
export function detectBrowserCurrency(fallbackLocale: Locale = 'en'): string {
  if (typeof window === 'undefined') {
    return getCurrencyForLocale(fallbackLocale)
  }
  try {
    const match = document.cookie.match(/(^| )NEXT_CURRENCY=([^;]+)/)
    if (match && match[2]) {
      const code = match[2].toUpperCase()
      if (REGIONAL_PRICES[code]) return code
    }

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    if (tz.startsWith('Australia/')) return 'AUD'
    if (tz.startsWith('Pacific/Auckland') || tz.startsWith('Pacific/Chatham')) return 'NZD'
    if (tz === 'Europe/London' || tz === 'Europe/Belfast') return 'GBP'
    if (
      tz.startsWith('America/Toronto') ||
      tz.startsWith('America/Vancouver') ||
      tz.startsWith('America/Montreal') ||
      tz.startsWith('America/Edmonton') ||
      tz.startsWith('America/Winnipeg') ||
      tz.startsWith('America/Halifax')
    ) {
      return 'CAD'
    }
    if (tz.startsWith('Europe/')) return 'EUR'

    const lang = (navigator.language || '').toUpperCase()
    if (lang.endsWith('-GB') || lang.endsWith('-UK')) return 'GBP'
    if (lang.endsWith('-AU')) return 'AUD'
    if (lang.endsWith('-NZ')) return 'NZD'
    if (lang.endsWith('-CA')) return 'CAD'
  } catch {
    // ignore
  }
  return getCurrencyForLocale(fallbackLocale)
}
