'use client';

import React, { useState, useEffect } from 'react';
import { Calendar, Check, Lock, Printer, Send, ShieldCheck } from 'lucide-react';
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
import BespokeGiftCard from '@/components/marketing/BespokeGiftCard';
import ThemedSelect from '@/components/ui/ThemedSelect';
import { useLivePricing } from '@/utils/use-live-pricing';

const CURRENCY_SYMBOLS: Record<string, string> = {
  GBP: '£',
  USD: '$',
  AUD: 'A$',
  EUR: '€',
  CAD: 'C$',
  NZD: 'NZ$',
};

function formatHumanDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function GiftBuilderClient({
  locale = 'en',
  initialUserName = '',
  initialUserEmail = '',
}: {
  locale?: string;
  initialUserName?: string;
  initialUserEmail?: string;
}) {
  const { regional: liveRegionalPrices } = useLivePricing();
  const [currency, setCurrency] = useState<string>('GBP');
  const [giftType, setGiftType] = useState<GiftType>('pack_pass');
  const [packTier, setPackTier] = useState<GiftPackTier>('premium');
  const [creditPresetId, setCreditPresetId] = useState<string>('credit_25');
  const [occasionTheme, setOccasionTheme] = useState<GiftOccasionTheme>('christmas');

  const [purchaserName, setPurchaserName] = useState(initialUserName);
  const [purchaserEmail, setPurchaserEmail] = useState(initialUserEmail);
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [customMessage, setCustomMessage] = useState(
    GIFT_OCCASION_THEMES.christmas.defaultMessage
  );

  const [deliveryMode, setDeliveryMode] = useState<'scheduled' | 'instant'>('scheduled');
  const [scheduledDate, setScheduledDate] = useState(() => {
    const now = new Date();
    const year =
      now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
    return `${year}-12-25`;
  });
  const [recipientTimezone, setRecipientTimezone] = useState('Europe/London');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const sym = CURRENCY_SYMBOLS[currency] || '£';
  const selectedPack = GIFT_PACK_OPTIONS.find((p) => p.tier === packTier)!;
  const selectedCredit = GIFT_CREDIT_PRESETS.find((c) => c.id === creditPresetId)!;

  const displayPrice =
    giftType === 'pack_pass'
      ? liveRegionalPrices[currency]?.[packTier as PriceTierKey] ??
        liveRegionalPrices.GBP?.[packTier] ??
        REGIONAL_PRICES.GBP[packTier]
      : selectedCredit.regionalPrices[currency] ?? selectedCredit.gbpAmount;

  const giftHeadlineValue =
    giftType === 'pack_pass'
      ? `1× ${selectedPack.name} (${selectedPack.players})`
      : `${sym}${displayPrice} ${currency} Gift Credit`;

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

  const christmasDate = `${
    new Date().getMonth() === 11 && new Date().getDate() > 25
      ? new Date().getFullYear() + 1
      : new Date().getFullYear()
  }-12-25`;

  return (
    <div className="grid lg:grid-cols-12 gap-10 items-start">
      {/* LEFT 7 COLUMNS: Clean Editorial Configurator */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white rounded-3xl border border-gray-200/80 shadow-sm divide-y divide-gray-100"
      >
        {/* Section 1: Gift Type & Amount */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-brand-pink">
                01 · Choose Gift
              </p>
              <h2 className="text-lg font-black uppercase tracking-tight text-brand-dark mt-0.5">
                Pack Pass or Store Credit
              </h2>
            </div>

            <ThemedSelect
              value={currency}
              onChange={(val) => setCurrency(val)}
              variant="light"
              size="sm"
              rounded="full"
              menuAlign="right"
              ariaLabel="Gift Currency"
              className="w-28"
              options={Object.keys(CURRENCY_SYMBOLS).map((c) => ({
                value: c,
                label: `${CURRENCY_SYMBOLS[c]} ${c}`,
              }))}
            />
          </div>

          {/* Segmented Control */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-gray-100/80 border border-gray-200/60">
            <button
              type="button"
              onClick={() => setGiftType('pack_pass')}
              className={`py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                giftType === 'pack_pass'
                  ? 'bg-white text-brand-dark shadow-xs'
                  : 'text-gray-500 hover:text-brand-dark'
              }`}
            >
              Generic Pack Pass
            </button>
            <button
              type="button"
              onClick={() => setGiftType('store_credit')}
              className={`py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                giftType === 'store_credit'
                  ? 'bg-white text-brand-dark shadow-xs'
                  : 'text-gray-500 hover:text-brand-dark'
              }`}
            >
              Flexible Store Credit
            </button>
          </div>

          {giftType === 'pack_pass' ? (
            <div className="grid sm:grid-cols-3 gap-3">
              {GIFT_PACK_OPTIONS.map((opt) => {
                const price =
                  liveRegionalPrices[currency]?.[opt.tier as PriceTierKey] ??
                  liveRegionalPrices.GBP?.[opt.tier] ??
                  REGIONAL_PRICES.GBP[opt.tier];
                const active = packTier === opt.tier;
                return (
                  <button
                    key={opt.tier}
                    type="button"
                    onClick={() => setPackTier(opt.tier)}
                    className={`p-4 rounded-2xl border text-left transition-all relative cursor-pointer ${
                      active
                        ? 'border-brand-dark bg-brand-dark text-white shadow-md'
                        : 'border-gray-200 bg-white text-brand-dark hover:border-gray-400'
                    }`}
                  >
                    {opt.popular && (
                      <span className="inline-block mb-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-brand-pink">
                        Most Popular
                      </span>
                    )}
                    <p className="font-black uppercase text-sm leading-none">
                      {opt.name.replace(' Mystery Pack', '')}
                    </p>
                    <p
                      className={`text-[11px] font-semibold mt-1 ${
                        active ? 'text-white/65' : 'text-gray-400'
                      }`}
                    >
                      {opt.players}
                    </p>
                    <p className="text-2xl font-black mt-3 tracking-tight">
                      {sym}
                      {price}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {GIFT_CREDIT_PRESETS.map((preset) => {
                const price = preset.regionalPrices[currency] ?? preset.gbpAmount;
                const active = creditPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCreditPresetId(preset.id)}
                    className={`p-4 rounded-2xl border text-center transition-all cursor-pointer ${
                      active
                        ? 'border-brand-dark bg-brand-dark text-white shadow-md'
                        : 'border-gray-200 bg-white text-brand-dark hover:border-gray-400'
                    }`}
                  >
                    <p className="text-xl font-black tracking-tight">
                      {sym}
                      {price}
                    </p>
                    <p
                      className={`text-[10px] font-medium mt-1 leading-tight ${
                        active ? 'text-white/70' : 'text-gray-500'
                      }`}
                    >
                      {preset.label}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 2: Occasion Theme */}
        <div className="p-6 sm:p-8 space-y-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-brand-pink">
              02 · Occasion
            </p>
            <h2 className="text-lg font-black uppercase tracking-tight text-brand-dark mt-0.5">
              Select a Card Theme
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
                  className={`px-4 py-2 rounded-full text-xs font-bold tracking-wide border transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-dark text-white border-brand-dark'
                      : 'bg-white text-brand-dark/80 border-gray-200 hover:border-brand-dark/40'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 3: Recipient, Sender, Message & Schedule */}
        <div className="p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-brand-pink">
              03 · Details &amp; Delivery
            </p>
            <h2 className="text-lg font-black uppercase tracking-tight text-brand-dark mt-0.5">
              Personalise Your Gift
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1.5">
                Recipient&apos;s Name
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Sarah"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-brand-dark focus:outline-none text-sm font-medium text-brand-dark"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1.5">
                Recipient&apos;s Email
              </label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="sarah@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-brand-dark focus:outline-none text-sm font-medium text-brand-dark"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1.5">
                Your Name
              </label>
              <input
                type="text"
                required
                value={purchaserName}
                onChange={(e) => setPurchaserName(e.target.value)}
                placeholder="Gabby"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-brand-dark focus:outline-none text-sm font-medium text-brand-dark"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1.5">
                Your Email (Receipt &amp; Escrow Control)
              </label>
              <input
                type="email"
                required
                value={purchaserEmail}
                onChange={(e) => setPurchaserEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-brand-dark focus:outline-none text-sm font-medium text-brand-dark"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1.5">
              Personal Note
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Write a personal note for the card..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-brand-dark focus:outline-none text-sm text-brand-dark leading-relaxed"
            />
          </div>

          {/* Delivery Timing */}
          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-gray-600">Delivery Timing</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('scheduled')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                    deliveryMode === 'scheduled'
                      ? 'bg-brand-dark text-white'
                      : 'bg-gray-100 text-gray-600 hover:text-brand-dark'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Schedule Date
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMode('instant')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                    deliveryMode === 'instant'
                      ? 'bg-brand-dark text-white'
                      : 'bg-gray-100 text-gray-600 hover:text-brand-dark'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Immediately
                </button>
              </div>
            </div>

            {deliveryMode === 'scheduled' && (
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-gray-600">Send Date</label>
                      <button
                        type="button"
                        onClick={() => {
                          setScheduledDate(christmasDate);
                          handleSelectTheme('christmas');
                        }}
                        className="text-[10px] font-black uppercase tracking-wider text-brand-pink hover:underline cursor-pointer"
                      >
                        Set to Dec 25
                      </button>
                    </div>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-gray-200 focus:border-brand-dark focus:outline-none text-sm font-medium text-brand-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">
                      Recipient Timezone (8:00 AM)
                    </label>
                    <ThemedSelect
                      value={recipientTimezone}
                      onChange={(val) => setRecipientTimezone(val)}
                      variant="light"
                      ariaLabel="Recipient Timezone"
                      options={GIFT_TIMEZONE_OPTIONS.map((tz) => ({
                        value: tz.value,
                        label: tz.label,
                      }))}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 px-6 rounded-full bg-brand-pink hover:bg-brand-dark disabled:opacity-50 text-white font-black uppercase tracking-[0.14em] text-xs transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Opening Secure Checkout...</span>
              </>
            ) : (
              <span>
                Pay {sym}
                {displayPrice} {currency} ·{' '}
                {deliveryMode === 'instant' ? 'Send Gift Now' : `Schedule for ${formatHumanDate(scheduledDate)}`}
              </span>
            )}
          </button>
        </div>
      </form>

      {/* RIGHT 5 COLUMNS: Seamless Bespoke Card Preview + Minimal Trust Line */}
      <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-gray-400">
            Live Card Preview
          </span>
          <span className="text-[11px] font-medium text-gray-400">
            Email · Unwrap Page · Printable PDF
          </span>
        </div>

        <BespokeGiftCard
          occasionTheme={occasionTheme}
          recipientName={recipientName.trim() || 'Your Loved One'}
          purchaserName={purchaserName.trim() || 'You'}
          giftHeadlineValue={giftHeadlineValue}
          customMessage={customMessage}
          deliveryLabel={
            deliveryMode === 'instant' ? 'Sent immediately' : formatHumanDate(scheduledDate)
          }
        />

        {/* Subtle, human editorial trust row (no boxy alert!) */}
        <div className="px-2 pt-1 grid grid-cols-1 gap-2.5 text-xs text-gray-500">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-brand-pink shrink-0 mt-0.5" />
            <p>
              <strong className="text-brand-dark">Held safely under your account until claimed</strong> — fix email typos, change dates, or reclaim anytime before it&apos;s opened.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <Printer className="w-4 h-4 text-brand-pink shrink-0 mt-0.5" />
            <p>
              <strong className="text-brand-dark">Printable keepsake card included</strong> with QR code right after checkout for physical gifting.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-brand-pink shrink-0 mt-0.5" />
            <p>
              <strong className="text-brand-dark">Single-use 256-bit security link</strong> — recipient email-verified and impossible to double-spend.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
