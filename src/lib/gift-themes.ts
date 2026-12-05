export type GiftOccasionTheme =
  | 'christmas'
  | 'birthday'
  | 'hens'
  | 'congrats'
  | 'general';

export type GiftType = 'pack_pass' | 'store_credit';
export type GiftPackTier = 'basic' | 'premium' | 'grand';

export interface GiftThemeMeta {
  id: GiftOccasionTheme;
  label: string;
  emoji: string;
  badge: string;
  headline: string;
  subheadline: string;
  emailSubjectPrefix: string;
  cardGradient: string;
  accentHex: string;
  emailHeaderBg: string;
  emailBadgeBg: string;
  emailBadgeText: string;
  defaultMessage: string;
}

export const GIFT_OCCASION_THEMES: Record<GiftOccasionTheme, GiftThemeMeta> = {
  christmas: {
    id: 'christmas',
    label: 'Merry Christmas',
    emoji: '🎄',
    badge: 'Merry Christmas Gift',
    headline: 'A Murder Mystery Under the Tree!',
    subheadline: 'Unwrap your custom murder mystery night built around our real friends.',
    emailSubjectPrefix: '🎄 Merry Christmas!',
    cardGradient: 'from-[#0d2818] via-[#173b26] to-[#120914]',
    accentHex: '#f59e0b',
    emailHeaderBg: '#0f2d1e',
    emailBadgeBg: '#f59e0b',
    emailBadgeText: '#120914',
    defaultMessage:
      'Merry Christmas! Can’t wait to host a killer murder mystery night together soon — pick any theme you love and cast our friends!',
  },
  birthday: {
    id: 'birthday',
    label: 'Happy Birthday',
    emoji: '🎂',
    badge: 'Happy Birthday Gift',
    headline: 'Your Next Party Night Is On Me!',
    subheadline: 'Put all our friends inside a custom murder mystery with AI portraits & voice clues.',
    emailSubjectPrefix: '🎂 Happy Birthday!',
    cardGradient: 'from-[#2a0a2e] via-[#4a0d47] to-[#120914]',
    accentHex: '#fe04c6',
    emailHeaderBg: '#270a2b',
    emailBadgeBg: '#fe04c6',
    emailBadgeText: '#ffffff',
    defaultMessage:
      'Happy Birthday!! Thought we needed an unforgettable dinner party excuse — pick your favourite mystery theme and let the chaos begin!',
  },
  hens: {
    id: 'hens',
    label: 'Happy Hens / Bachelorette',
    emoji: '🥂',
    badge: 'Hens & Bachelorette Gift',
    headline: 'Murder, Prosecco & Maximum Drama!',
    subheadline: 'The ultimate custom mystery party starring the bride-to-be & the whole squad.',
    emailSubjectPrefix: '🥂 Happy Hens!',
    cardGradient: 'from-[#420c2c] via-[#70164a] to-[#1a0814]',
    accentHex: '#f472b6',
    emailHeaderBg: '#3e0c29',
    emailBadgeBg: '#f472b6',
    emailBadgeText: '#120914',
    defaultMessage:
      'Cheers to the bride-to-be! Get ready for champagne, wild accusations, and all our inside jokes woven into the crime scene!',
  },
  congrats: {
    id: 'congrats',
    label: 'Congratulations',
    emoji: '✨',
    badge: 'Celebration Gift',
    headline: 'Time to Celebrate (With a Murder)!',
    subheadline: 'You deserve a legendary night in — pick any mystery theme & cast your crew.',
    emailSubjectPrefix: '✨ Congratulations!',
    cardGradient: 'from-[#1c150c] via-[#382a13] to-[#120914]',
    accentHex: '#fbbf24',
    emailHeaderBg: '#231b0e',
    emailBadgeBg: '#fbbf24',
    emailBadgeText: '#120914',
    defaultMessage:
      'Huge congratulations! Treat yourself to a custom murder mystery night with our favourite people — my treat!',
  },
  general: {
    id: 'general',
    label: 'Just Because',
    emoji: '🎁',
    badge: 'Back Pocket Gift Pass',
    headline: 'Someone Picked Something Deadly Fun!',
    subheadline: 'Host a personalised murder mystery built around your real friends in ~20 mins.',
    emailSubjectPrefix: '🎁 You’ve Been Gifted a Murder Mystery!',
    cardGradient: 'from-[#180a1d] via-[#2b1033] to-[#0f0712]',
    accentHex: '#fe04c6',
    emailHeaderBg: '#120914',
    emailBadgeBg: '#fe04c6',
    emailBadgeText: '#ffffff',
    defaultMessage:
      'Saw this and immediately thought of you! Pick any murder mystery theme, drop in our friends’ names & inside jokes, and let’s play!',
  },
};

export const GIFT_OCCASION_LIST: GiftThemeMeta[] = [
  GIFT_OCCASION_THEMES.christmas,
  GIFT_OCCASION_THEMES.birthday,
  GIFT_OCCASION_THEMES.hens,
  GIFT_OCCASION_THEMES.congrats,
  GIFT_OCCASION_THEMES.general,
];

export const GIFT_PACK_OPTIONS: Array<{
  tier: GiftPackTier;
  name: string;
  players: string;
  tagline: string;
  popular?: boolean;
  gbpBaseValue: number;
}> = [
  {
    tier: 'basic',
    name: 'Basic Mystery Pack',
    players: '4–6 Players',
    tagline: 'Intimate dinner party + unlimited Extra Detectives',
    gbpBaseValue: 15,
  },
  {
    tier: 'premium',
    name: 'Premium Mystery Pack',
    players: '4–10 Players',
    tagline: 'Most popular! Full cast + voice wiretaps & crime photos',
    popular: true,
    gbpBaseValue: 20,
  },
  {
    tier: 'grand',
    name: 'Grand Mystery Pack',
    players: '4–16 Players',
    tagline: 'Full house party with up to 16 suspect roles & subplots',
    gbpBaseValue: 25,
  },
];

// Preset Monetary Store Credit options denominated in GBP base + localized display/charge prices
export const GIFT_CREDIT_PRESETS: Array<{
  id: string;
  gbpAmount: number;
  regionalPrices: Record<string, number>;
  label: string;
}> = [
  {
    id: 'credit_15',
    gbpAmount: 15,
    regionalPrices: { GBP: 15, USD: 19, AUD: 29, EUR: 18, CAD: 25, NZD: 32 },
    label: 'Covers a Basic Pack',
  },
  {
    id: 'credit_25',
    gbpAmount: 25,
    regionalPrices: { GBP: 25, USD: 33, AUD: 49, EUR: 30, CAD: 45, NZD: 55 },
    label: 'Covers up to a Grand Pack',
  },
  {
    id: 'credit_40',
    gbpAmount: 40,
    regionalPrices: { GBP: 40, USD: 50, AUD: 75, EUR: 46, CAD: 68, NZD: 82 },
    label: '2× Mystery Party Nights',
  },
  {
    id: 'credit_60',
    gbpAmount: 60,
    regionalPrices: { GBP: 60, USD: 75, AUD: 110, EUR: 69, CAD: 99, NZD: 120 },
    label: 'Ultimate Host Bundle',
  },
];

export const GIFT_TIMEZONE_OPTIONS = [
  { value: 'Europe/London', label: '🇬🇧 UK / London (GMT/BST)', offsetHours: 0 },
  { value: 'Australia/Sydney', label: '🇦🇺 Sydney / Melbourne (AEDT)', offsetHours: 11 },
  { value: 'Australia/Perth', label: '🇦🇺 Perth (AWST)', offsetHours: 8 },
  { value: 'Pacific/Auckland', label: '🇳🇿 New Zealand (NZDT)', offsetHours: 13 },
  { value: 'America/New_York', label: '🇺🇸 US Eastern (EST)', offsetHours: -5 },
  { value: 'America/Chicago', label: '🇺🇸 US Central (CST)', offsetHours: -6 },
  { value: 'America/Los_Angeles', label: '🇺🇸 US Pacific (PST)', offsetHours: -8 },
  { value: 'Europe/Paris', label: '🇪🇺 Central Europe (CET)', offsetHours: 1 },
] as const;

export function formatGiftValueLabel(params: {
  giftType: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp?: number;
  purchaseCurrency?: string;
  purchaseAmountMinor?: number;
}): string {
  if (params.giftType === 'pack_pass') {
    const opt = GIFT_PACK_OPTIONS.find((p) => p.tier === params.packTier);
    return opt
      ? `1× ${opt.name} (${opt.players} · Any Theme)`
      : '1× Custom Murder Mystery Pack (Any Theme)';
  }
  const currency = (params.purchaseCurrency || 'GBP').toUpperCase();
  const symbols: Record<string, string> = {
    GBP: '£',
    USD: '$',
    AUD: 'A$',
    EUR: '€',
    CAD: 'C$',
    NZD: 'NZ$',
  };
  const sym = symbols[currency] || '£';
  if (params.purchaseAmountMinor && params.purchaseAmountMinor > 0) {
    const major = (params.purchaseAmountMinor / 100).toFixed(
      params.purchaseAmountMinor % 100 === 0 ? 0 : 2
    );
    return `${sym}${major} ${currency} Back Pocket Gift Credit`;
  }
  return `£${Number(params.creditAmountGbp || 20).toFixed(0)} Back Pocket Gift Credit`;
}

/**
 * Converts a local date string ("YYYY-MM-DD") + 08:00 AM morning delivery in the chosen timezone
 * into a UTC ISO timestamp.
 */
export function buildScheduledSendIso(dateStr: string, timezone: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  const tzEntry = GIFT_TIMEZONE_OPTIONS.find((t) => t.value === timezone);
  const offsetHours = tzEntry ? tzEntry.offsetHours : 0;
  // Target 08:00 local morning time on the chosen date
  const [y, m, d] = cleanDate.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, 8 - offsetHours, 0, 0);
  return new Date(utcMs).toISOString();
}
