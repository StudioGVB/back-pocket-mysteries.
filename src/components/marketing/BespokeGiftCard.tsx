'use client';

import React from 'react';
import { GIFT_OCCASION_THEMES, GiftOccasionTheme } from '@/lib/gift-themes';

interface BespokeGiftCardProps {
  occasionTheme: GiftOccasionTheme;
  recipientName: string;
  purchaserName: string;
  giftHeadlineValue: string;
  giftSubline?: string;
  customMessage?: string | null;
  deliveryLabel: string;
  maskedEmail?: string;
  qrUrl?: string | null;
  backupCode?: string | null;
  footerAction?: React.ReactNode;
}

/**
 * Bespoke editorial invitation / luxury stationery gift card.
 * Intentionally avoids nested translucent cards, neon borders, and emoji clutter
 * in favour of crisp hairline framing, generous whitespace, and tactile print typography.
 */
export default function BespokeGiftCard({
  occasionTheme,
  recipientName,
  purchaserName,
  giftHeadlineValue,
  giftSubline = 'Redeemable for any mystery theme · Never expires',
  customMessage,
  deliveryLabel,
  maskedEmail,
  qrUrl,
  backupCode,
  footerAction,
}: BespokeGiftCardProps) {
  const theme = GIFT_OCCASION_THEMES[occasionTheme] || GIFT_OCCASION_THEMES.general;
  const displayMessage = (customMessage || '').trim() || theme.defaultMessage;

  return (
    <div className="rounded-[1.5rem] overflow-hidden shadow-[0_24px_64px_rgba(18,9,20,0.18)] border border-black/10 bg-white">
      {/* TOP HALF: Signature Back Pocket Noir Pass Face */}
      <div className="relative bg-[#120914] text-white px-7 py-8 sm:px-9 sm:py-9 overflow-hidden">
        {/* Subtle editorial radial warmth (not loud neon) */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
          style={{ background: '#fe04c6' }}
        />

        {/* Delicate inner stationery hairline */}
        <div className="relative border border-white/12 rounded-2xl p-6 sm:p-7 space-y-6">
          {/* Top Metadata Row */}
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <span className="text-[10px] font-black uppercase tracking-[0.26em] text-brand-pink">
              {theme.badge}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">
              Back Pocket Mysteries
            </span>
          </div>

          {/* Recipient & Main Value */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-medium tracking-[0.14em] uppercase text-white/55">
              For <span className="text-white font-bold">{recipientName || 'Your Loved One'}</span>
            </p>
            <h3 className="text-2xl sm:text-[1.75rem] font-black uppercase tracking-tight leading-[1.08] text-white">
              {theme.headline}
            </h3>
          </div>

          {/* Clean Hairline Gift Entitlement Strip (No nested box!) */}
          <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/45 mb-1">
                Gift Entitlement
              </p>
              <p className="text-base sm:text-lg font-black tracking-tight text-white">
                {giftHeadlineValue}
              </p>
              <p className="text-xs text-white/55 mt-0.5">{giftSubline}</p>
            </div>
            <div className="sm:text-right shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                Delivery
              </p>
              <p className="text-xs font-semibold text-white/85 mt-0.5">{deliveryLabel}</p>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM HALF: Crisp Stationery Note Card (Clean white paper contrast!) */}
      <div className="bg-white px-7 py-6 sm:px-9 sm:py-7 text-brand-dark">
        <div className={`grid ${qrUrl ? 'sm:grid-cols-12' : ''} gap-6 items-center`}>
          <div className={qrUrl ? 'sm:col-span-8 space-y-4' : 'space-y-4'}>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-gray-400">
              Personal Note
            </p>
            <p className="text-sm sm:text-[15px] text-brand-dark/90 leading-relaxed font-medium italic">
              &ldquo;{displayMessage}&rdquo;
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
              <p className="text-xs font-bold text-brand-dark">
                — {purchaserName || 'Someone Special'}
              </p>
              {maskedEmail && (
                <p className="text-[11px] text-gray-400 font-medium">
                  Reserved for {maskedEmail}
                </p>
              )}
            </div>
          </div>

          {qrUrl && (
            <div className="sm:col-span-4 flex flex-col items-center justify-center sm:border-l sm:border-gray-100 sm:pl-6 text-center space-y-2">
              <img src={qrUrl} alt="Scan to unwrap gift" className="w-28 h-28 rounded-lg" />
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-dark">
                Scan to Unwrap
              </p>
              {backupCode && (
                <p className="text-[11px] font-mono font-bold text-gray-500 tracking-wider">
                  {backupCode}
                </p>
              )}
            </div>
          )}
        </div>

        {footerAction && (
          <div className="mt-6 pt-5 border-t border-gray-100">{footerAction}</div>
        )}
      </div>
    </div>
  );
}
