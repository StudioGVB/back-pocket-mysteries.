'use client';

import React, { useState, useEffect } from 'react';
import {
  GIFT_CREDIT_PRESETS,
  GIFT_OCCASION_LIST,
  GIFT_OCCASION_THEMES,
  GIFT_PACK_OPTIONS,
  GIFT_TIMEZONE_OPTIONS,
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
} from '@/lib/gift-themes';
import { REGIONAL_PRICES, PriceTierKey } from '@/utils/localization';
import { createGiftCheckoutAction } from '@/app/actions/gifts';

const CURRENCY_SYMBOLS: Record<string, string> = {
  GBP: '£',
  USD: '$',
  AUD: 'A$',
  EUR: '€',
  CAD: 'C$',
  NZD: 'NZ$',
};

export default function GiftBuilderClient({
  locale = 'en',
  initialUserName = '',
  initialUserEmail = '',
}: {
  locale?: string;
  initialUserName?: string;
  initialUserEmail?: string;
}) {
  const [currency, setCurrency] = useState<string>('GBP');
  const [giftType, setGiftType] = useState<GiftType>('pack_pass');
  const [packTier, setPackTier] = useState<GiftPackTier>('premium');
  const [creditPresetId, setCreditPresetId] = useState<string>('credit_25');
  const [occasionTheme, setOccasionTheme] = useState<GiftOccasionTheme>('christmas');

  const [purchaserName, setPurchaserName] = useState(initialUserName);
  const [purchaserEmail, setPurchaserEmail] = useState(initialUserEmail);
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [customMessage, setCustomMessage] = useState(GIFT_OCCASION_THEMES.christmas.defaultMessage);

  const [deliveryMode, setDeliveryMode] = useState<'scheduled' | 'instant'>('scheduled');
  const [scheduledDate, setScheduledDate] = useState(() => {
    const now = new Date();
    const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
    return `${year}-12-25`;
  });
  const [recipientTimezone, setRecipientTimezone] = useState('Europe/London');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync with the site's CurrencySwitcher cookie/localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored =
        window.localStorage.getItem('bpm_currency') ||
        document.cookie.match(/BPM_CURRENCY=([A-Z]{3})/)?.[1];
      if (stored && CURRENCY_SYMBOLS[stored]) {
        setCurrency(stored);
      }
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (GIFT_TIMEZONE_OPTIONS.some((t) => t.value === detectedTz)) {
        setRecipientTimezone(detectedTz);
      }
    } catch {
      // ignore
    }
  }, []);

  const theme = GIFT_OCCASION_THEMES[occasionTheme];
  const sym = CURRENCY_SYMBOLS[currency] || '£';

  const selectedPack = GIFT_PACK_OPTIONS.find((p) => p.tier === packTier)!;
  const selectedCredit = GIFT_CREDIT_PRESETS.find((c) => c.id === creditPresetId)!;

  const displayPrice =
    giftType === 'pack_pass'
      ? REGIONAL_PRICES[currency]?.[packTier as PriceTierKey] ?? REGIONAL_PRICES.GBP[packTier]
      : selectedCredit.regionalPrices[currency] ?? selectedCredit.gbpAmount;

  const giftHeadlineValue =
    giftType === 'pack_pass'
      ? `1× ${selectedPack.name} (${selectedPack.players})`
      : `${sym}${displayPrice} ${currency} Back Pocket Gift Credit`;

  const handleSelectTheme = (nextTheme: GiftOccasionTheme) => {
    const prevDefault = GIFT_OCCASION_THEMES[occasionTheme].defaultMessage;
    setOccasionTheme(nextTheme);
    if (!customMessage.trim() || customMessage.trim() === prevDefault.trim()) {
      setCustomMessage(GIFT_OCCASION_THEMES[nextTheme].defaultMessage);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await createGiftCheckoutAction({
        locale,
        giftType,
        packTier,
        creditPresetId,
        currency,
        occasionTheme,
        purchaserName,
        purchaserEmail,
        recipientName,
        recipientEmail,
        customMessage,
        deliveryMode,
        scheduledDate,
        recipientTimezone,
      });

      if (!res.success || !res.checkoutUrl) {
        setErrorMsg(res.error || 'Could not start gift checkout. Please check your details.');
        setIsSubmitting(false);
        return;
      }

      window.location.href = res.checkoutUrl;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error starting gift checkout.');
      setIsSubmitting(false);
    }
  };

  const christmasDate = `${new Date().getMonth() === 11 && new Date().getDate() > 25 ? new Date().getFullYear() + 1 : new Date().getFullYear()}-12-25`;

  return (
    <div className="grid lg:grid-cols-12 gap-8 items-start">
      {/* LEFT 7 COLUMNS: Interactive Gift Configurator */}
      <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-6">
        {/* STEP 1: Choose Gift Type (Generic Pack Pass vs Store Credit) */}
        <div className="bg-white rounded-3xl border-2 border-gray-100 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                Step 1 · Choose What to Gift
              </span>
              <h2 className="text-xl font-black uppercase text-brand-dark">
                Pick a Generic Pack Pass or Store Credit
              </h2>
            </div>

            {/* Currency quick selector */}
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              aria-label="Gift Currency"
              className="px-3 py-1.5 rounded-full bg-gray-100 text-brand-dark text-xs font-black uppercase tracking-wider border border-gray-200 focus:outline-none focus:border-brand-pink"
            >
              {Object.keys(CURRENCY_SYMBOLS).map((c) => (
                <option key={c} value={c}>
                  {CURRENCY_SYMBOLS[c]} {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setGiftType('pack_pass')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                giftType === 'pack_pass'
                  ? 'border-brand-pink bg-brand-pink/5 shadow-md'
                  : 'border-gray-100 bg-gray-50/50 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-lg">🎁</span>
                <span className="px-2 py-0.5 rounded-full bg-brand-pink text-white text-[9px] font-black uppercase">
                  Most Popular
                </span>
              </div>
              <p className="font-black uppercase text-sm text-brand-dark">Generic Mystery Pack</p>
              <p className="text-xs text-gray-500 font-medium mt-0.5">
                They pick ANY mystery theme later · Works in any currency!
              </p>
            </button>

            <button
              type="button"
              onClick={() => setGiftType('store_credit')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                giftType === 'store_credit'
                  ? 'border-brand-pink bg-brand-pink/5 shadow-md'
                  : 'border-gray-100 bg-gray-50/50 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-lg">💳</span>
                <span className="px-2 py-0.5 rounded-full bg-brand-dark text-white text-[9px] font-black uppercase">
                  Flexible
                </span>
              </div>
              <p className="font-black uppercase text-sm text-brand-dark">Gift Store Credit</p>
              <p className="text-xs text-gray-500 font-medium mt-0.5">
                Spendable balance for any pack or multiple mystery nights.
              </p>
            </button>
          </div>

          {giftType === 'pack_pass' ? (
            <div className="grid sm:grid-cols-3 gap-3 pt-1">
              {GIFT_PACK_OPTIONS.map((opt) => {
                const price =
                  REGIONAL_PRICES[currency]?.[opt.tier as PriceTierKey] ??
                  REGIONAL_PRICES.GBP[opt.tier];
                const active = packTier === opt.tier;
                return (
                  <button
                    key={opt.tier}
                    type="button"
                    onClick={() => setPackTier(opt.tier)}
                    className={`p-4 rounded-2xl border-2 text-left transition-all relative cursor-pointer ${
                      active
                        ? 'border-brand-pink bg-brand-dark text-white shadow-lg scale-[1.01]'
                        : 'border-gray-200 bg-white text-brand-dark hover:border-brand-pink/50'
                    }`}
                  >
                    {opt.popular && (
                      <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-brand-pink text-white text-[8px] font-black uppercase tracking-widest">
                        Best Seller
                      </span>
                    )}
                    <p
                      className={`text-[10px] font-black uppercase tracking-widest ${
                        active ? 'text-brand-pink' : 'text-gray-400'
                      }`}
                    >
                      {opt.players}
                    </p>
                    <p className="font-black uppercase text-sm mt-0.5">{opt.name.replace(' Mystery Pack', '')}</p>
                    <p className="text-2xl font-black mt-1">
                      {sym}
                      {price}
                    </p>
                    <p className={`text-[11px] mt-1 leading-snug ${active ? 'text-white/75' : 'text-gray-500'}`}>
                      {opt.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {GIFT_CREDIT_PRESETS.map((preset) => {
                const price = preset.regionalPrices[currency] ?? preset.gbpAmount;
                const active = creditPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCreditPresetId(preset.id)}
                    className={`p-3.5 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                      active
                        ? 'border-brand-pink bg-brand-dark text-white shadow-lg'
                        : 'border-gray-200 bg-white text-brand-dark hover:border-brand-pink/50'
                    }`}
                  >
                    <p className="text-2xl font-black">
                      {sym}
                      {price}
                    </p>
                    <p className={`text-[10px] font-bold mt-1 leading-tight ${active ? 'text-white/75' : 'text-gray-500'}`}>
                      {preset.label}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* STEP 2: Pick Occasion Theme */}
        <div className="bg-white rounded-3xl border-2 border-gray-100 p-6 shadow-sm space-y-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Step 2 · Pick a Card &amp; Email Theme
            </span>
            <h2 className="text-xl font-black uppercase text-brand-dark">
              What Are We Celebrating?
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {GIFT_OCCASION_LIST.map((item) => {
              const active = occasionTheme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  className={`px-4 py-2.5 rounded-full text-xs font-black uppercase tracking-wider border-2 transition-all flex items-center gap-2 cursor-pointer ${
                    active
                      ? 'bg-brand-dark text-white border-brand-pink shadow-md'
                      : 'bg-gray-50 text-brand-dark border-gray-200 hover:border-brand-pink/50'
                  }`}
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 3: Recipient, Sender, Custom Message & Delivery Date */}
        <div className="bg-white rounded-3xl border-2 border-gray-100 p-6 shadow-sm space-y-5">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Step 3 · Personalise &amp; Schedule Delivery
            </span>
            <h2 className="text-xl font-black uppercase text-brand-dark">
              Who Is This Gift For?
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
                Recipient&apos;s Name *
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. Sarah"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
                Recipient&apos;s Email *
              </label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="sarah@example.com"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
                Your Name (From) *
              </label>
              <input
                type="text"
                required
                value={purchaserName}
                onChange={(e) => setPurchaserName(e.target.value)}
                placeholder="e.g. Gabby"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
                Your Email (Receipt &amp; Escrow Control) *
              </label>
              <input
                type="email"
                required
                value={purchaserEmail}
                onChange={(e) => setPurchaserEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">
              Personal Message (Shown on Email &amp; Unwrap Card)
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Write something fun, sweet, or suspicious..."
              className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-medium text-brand-dark"
            />
          </div>

          {/* Delivery Timing */}
          <div className="pt-2 border-t border-gray-100 space-y-3">
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
              When Should We Email {recipientName.trim() || 'Them'}?
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryMode('scheduled')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMode === 'scheduled'
                    ? 'border-brand-pink bg-brand-pink/5'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className="text-xs font-black uppercase text-brand-dark">⏰ Schedule for a Special Day</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Delivered at 8:00 AM morning time on their exact date
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('instant')}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMode === 'instant'
                    ? 'border-brand-pink bg-brand-pink/5'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className="text-xs font-black uppercase text-brand-dark">⚡ Send Immediately</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Arrives in their inbox right after checkout
                </p>
              </button>
            </div>

            {deliveryMode === 'scheduled' && (
              <div className="bg-gray-50 rounded-2xl p-4 border border-gray-200 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
                    Quick Pick:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduledDate(christmasDate);
                      handleSelectTheme('christmas');
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                      scheduledDate === christmasDate
                        ? 'bg-brand-pink text-white shadow-sm'
                        : 'bg-white border border-gray-200 text-brand-dark hover:border-brand-pink'
                    }`}
                  >
                    🎄 Christmas Day (Dec 25)
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">
                      Send Date
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">
                      Recipient Timezone (8:00 AM Local)
                    </label>
                    <select
                      value={recipientTimezone}
                      onChange={(e) => setRecipientTimezone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-sm font-bold text-brand-dark"
                    >
                      {GIFT_TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 px-6 rounded-full bg-brand-pink hover:bg-brand-dark disabled:opacity-50 text-white font-black uppercase tracking-widest text-sm transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Preparing Secure Gift Checkout...</span>
              </>
            ) : (
              <>
                <span>🎁</span>
                <span>
                  Pay {sym}
                  {displayPrice} {currency} &amp;{' '}
                  {deliveryMode === 'instant' ? 'Send Gift Now' : 'Schedule Gift'} →
                </span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* RIGHT 5 COLUMNS: Live Gift Card Preview + Escrow Security Promise */}
      <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
        <div className="bg-white rounded-3xl border-2 border-gray-100 p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Live Recipient Preview
            </span>
            <span className="text-[10px] font-bold text-gray-400">
              Email + Animated Unwrap Page
            </span>
          </div>

          {/* Live Themed Gift Card */}
          <div
            className={`rounded-2xl bg-gradient-to-br ${theme.cardGradient} text-white p-6 border-2 border-brand-pink/50 shadow-2xl space-y-5`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest"
                style={{
                  backgroundColor: theme.emailBadgeBg,
                  color: theme.emailBadgeText,
                }}
              >
                {theme.emoji} {theme.badge}
              </span>
              <span className="text-[10px] font-mono uppercase text-white/60">
                NEVER EXPIRES
              </span>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-white/60">
                To: <strong className="text-white">{recipientName.trim() || 'Your Loved One'}</strong> · From:{' '}
                <strong className="text-white">{purchaserName.trim() || 'You'}</strong>
              </p>
              <h3 className="text-2xl font-black uppercase tracking-tight leading-tight mt-1.5">
                {theme.headline}
              </h3>
            </div>

            <div className="rounded-xl bg-black/40 border border-brand-pink/50 p-4 text-center">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-brand-pink">
                You&apos;ve Been Gifted
              </p>
              <p className="text-lg font-black text-white mt-0.5">{giftHeadlineValue}</p>
              <p className="text-[11px] text-white/70 mt-1">
                Custom AI suspect portraits, crime-scene clues &amp; voice wiretaps starring your friends
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border-l-4 border-brand-pink p-3.5">
              <p className="text-xs text-white/90 italic leading-relaxed">
                &ldquo;{customMessage.trim() || theme.defaultMessage}&rdquo;
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px] font-bold text-white/70">
              <span>
                {deliveryMode === 'instant'
                  ? '⚡ Delivered immediately'
                  : `⏰ Scheduled: ${scheduledDate}`}
              </span>
              <span className="px-3 py-1 rounded-full bg-brand-pink text-white font-black uppercase text-[9px]">
                Unwrap Gift →
              </span>
            </div>
          </div>

          {/* Escrow & Security Guarantee Card */}
          <div className="rounded-2xl bg-[#faf5fc] border-2 border-brand-pink/20 p-4 space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-brand-dark flex items-center gap-1.5">
              <span className="text-brand-pink">🔒</span>
              <span>100% Protected Gift Escrow</span>
            </p>
            <ul className="text-xs text-brand-dark/80 space-y-1.5 font-medium">
              <li>
                <span className="text-brand-pink font-black">✓</span> <strong>Tracked under your account until claimed:</strong> Never lose track of an unclaimed gift.
              </li>
              <li>
                <span className="text-brand-pink font-black">✓</span> <strong>Fix typos anytime:</strong> Change the recipient&apos;s email or delivery date before they open it (old link auto-revokes!).
              </li>
              <li>
                <span className="text-brand-pink font-black">✓</span> <strong>Printable Keepsake Card included:</strong> Print a physical card with a QR code right after checkout for under the tree.
              </li>
              <li>
                <span className="text-brand-pink font-black">✓</span> <strong>Cryptographic 256-bit single-use tokens:</strong> Email-verified &amp; impossible to hack or double-redeem.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
