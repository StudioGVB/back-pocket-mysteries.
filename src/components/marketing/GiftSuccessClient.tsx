'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  GIFT_OCCASION_THEMES,
  GIFT_TIMEZONE_OPTIONS,
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
} from '@/lib/gift-themes';
import {
  getGiftReceiptAndPrintableCardAction,
  updateUnclaimedGiftAction,
} from '@/app/actions/gifts';

interface VoucherReceiptData {
  id: string;
  status: string;
  giftType: GiftType;
  packTier: GiftPackTier | null;
  giftLabel: string;
  occasionTheme: GiftOccasionTheme;
  purchaserName: string;
  purchaserEmail: string;
  recipientName: string;
  recipientEmail: string;
  customMessage: string | null;
  deliveryMode: 'instant' | 'scheduled';
  scheduledSendAt: string;
  recipientTimezone: string;
  sentAt: string | null;
  claimedAt: string | null;
  printableClaimUrl: string | null;
  printableBackupCode: string | null;
}

export default function GiftSuccessClient({
  locale = 'en',
  voucherId,
  manageToken,
  autoPrint = false,
}: {
  locale?: string;
  voucherId: string;
  manageToken?: string;
  autoPrint?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [voucher, setVoucher] = useState<VoucherReceiptData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit state
  const [editing, setEditing] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [recipientTimezone, setRecipientTimezone] = useState('Europe/London');
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadVoucher = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await getGiftReceiptAndPrintableCardAction({
      voucherId,
      manageToken,
      locale,
    });
    if (!res.authorized || !res.voucher) {
      setErrorMsg(res.error || 'Could not load gift confirmation.');
      setLoading(false);
      return;
    }
    setVoucher(res.voucher);
    setRecipientName(res.voucher.recipientName);
    setRecipientEmail(res.voucher.recipientEmail);
    setCustomMessage(res.voucher.customMessage || '');
    setScheduledDate(res.voucher.scheduledSendAt.slice(0, 10));
    setRecipientTimezone(res.voucher.recipientTimezone || 'Europe/London');
    setLoading(false);
  };

  useEffect(() => {
    loadVoucher();
  }, [voucherId, manageToken]);

  useEffect(() => {
    if (autoPrint && voucher && !loading) {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
  }, [autoPrint, voucher, loading]);

  const handleSaveEdit = async (sendNow = false) => {
    if (!voucher || isSaving) return;
    setIsSaving(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    const res = await updateUnclaimedGiftAction({
      voucherId: voucher.id,
      manageToken,
      recipientName,
      recipientEmail,
      customMessage,
      scheduledDate,
      recipientTimezone,
      sendNow,
      locale,
    });
    setIsSaving(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Could not update gift.');
      return;
    }
    setEditing(false);
    setFeedbackMsg(
      sendNow
        ? `🎉 Sent immediately to ${recipientEmail}!`
        : '✓ Gift details updated safely (any changed recipient email rotated the security link).'
    );
    await loadVoucher();
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto bg-white rounded-3xl p-12 text-center border-2 border-gray-100 shadow-sm">
        <div className="w-10 h-10 rounded-full border-4 border-brand-pink border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-sm font-black uppercase tracking-widest text-brand-dark">
          Confirming Your Secure Gift Escrow...
        </p>
      </div>
    );
  }

  if (!voucher) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-3xl p-10 text-center border-2 border-rose-100 space-y-4">
        <p className="text-3xl">🔒</p>
        <h1 className="text-2xl font-black uppercase text-brand-dark">Gift Order Not Found</h1>
        <p className="text-sm text-gray-500 font-medium">{errorMsg}</p>
        <Link
          href={`/${locale}/account/gifts`}
          className="inline-block px-6 py-3 rounded-full bg-brand-pink text-white font-black uppercase tracking-widest text-xs"
        >
          Go to My Gifts Dashboard →
        </Link>
      </div>
    );
  }

  const theme = GIFT_OCCASION_THEMES[voucher.occasionTheme] || GIFT_OCCASION_THEMES.general;
  const isUnclaimed = voucher.status === 'scheduled' || voucher.status === 'sent';
  const qrUrl = voucher.printableClaimUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
        voucher.printableClaimUrl
      )}`
    : null;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Screen-only Header & Escrow Status Banner */}
      <div className="print:hidden bg-white rounded-3xl border-2 border-gray-100 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-pink/10 border border-brand-pink/25 text-brand-pink text-[10px] font-black uppercase tracking-widest mb-2">
              ✓ Payment Confirmed &amp; Held Safely in Escrow
            </span>
            <h1 className="text-2xl sm:text-3xl font-black uppercase text-brand-dark">
              Your {theme.emoji} Gift for {voucher.recipientName} Is Ready!
            </h1>
            <p className="text-sm text-gray-500 font-medium mt-1">
              We&apos;ve emailed a receipt &amp; management link to <strong>{voucher.purchaserEmail}</strong>. Until {voucher.recipientName} claims it, you stay in full control.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-full bg-brand-dark hover:bg-brand-pink text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              🖨️ Print Keepsake Card
            </button>
            <Link
              href={`/${locale}/account/gifts`}
              className="px-4 py-2.5 rounded-full bg-gray-100 hover:bg-gray-200 text-brand-dark text-xs font-black uppercase tracking-wider transition-all"
            >
              My Gifts Dashboard →
            </Link>
          </div>
        </div>

        {/* Status Summary Grid */}
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Current Status
            </p>
            <p className="text-sm font-black uppercase text-brand-dark mt-1">
              {voucher.status === 'scheduled' && `⏰ Scheduled (${voucher.scheduledSendAt.slice(0, 10)})`}
              {voucher.status === 'sent' && '✉️ Sent — Awaiting Unwrap'}
              {voucher.status === 'claimed' && '🎉 Claimed & Added to Account'}
              {voucher.status === 'reclaimed' && '↩️ Reclaimed to Your Account'}
              {voucher.status === 'pending_payment' && '⏳ Finalising Payment...'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Recipient
            </p>
            <p className="text-sm font-black text-brand-dark mt-1 truncate">
              {voucher.recipientName}
            </p>
            <p className="text-xs text-gray-500 truncate">{voucher.recipientEmail}</p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Gift Value
            </p>
            <p className="text-sm font-black text-brand-pink mt-1">{voucher.giftLabel}</p>
          </div>
        </div>

        {feedbackMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {feedbackMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {/* Quick Gifter Controls while Unclaimed */}
        {isUnclaimed && (
          <div className="pt-3 border-t border-gray-100 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="px-4 py-2 rounded-full border-2 border-gray-200 hover:border-brand-pink text-brand-dark text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
              >
                {editing ? '✕ Cancel Edit' : '✏️ Edit Recipient Email / Date / Note'}
              </button>
              {voucher.status === 'scheduled' && (
                <button
                  type="button"
                  onClick={() => handleSaveEdit(true)}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-full bg-brand-pink hover:bg-brand-dark text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                >
                  ⚡ Send Email Now Instead
                </button>
              )}
            </div>

            {editing && (
              <div className="p-5 rounded-2xl bg-gray-50 border border-gray-200 space-y-4">
                <p className="text-xs font-bold text-gray-600">
                  🔒 Changing the recipient&apos;s email automatically rotates the security link so the old address can never claim this gift.
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">
                      Recipient Name
                    </label>
                    <input
                      type="text"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-bold text-brand-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-bold text-brand-dark"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">
                      Scheduled Send Date
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-bold text-brand-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">
                      Recipient Timezone
                    </label>
                    <select
                      value={recipientTimezone}
                      onChange={(e) => setRecipientTimezone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-bold text-brand-dark"
                    >
                      {GIFT_TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-gray-500 mb-1">
                    Personal Note
                  </label>
                  <textarea
                    rows={2}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-gray-300 text-sm font-medium text-brand-dark"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveEdit(false)}
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-full bg-brand-pink text-white text-xs font-black uppercase tracking-widest cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Updated Gift Details'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* PRINTABLE KEEPSAKE GIFT CARD (Looks gorgeous printed on A4/Letter or folded into a Christmas Card!) */}
      <div
        className={`rounded-[2rem] bg-gradient-to-br ${theme.cardGradient} text-white p-8 sm:p-10 border-4 border-brand-pink shadow-2xl space-y-6`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-4">
          <div>
            <span
              className="inline-block px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-widest"
              style={{ backgroundColor: theme.emailBadgeBg, color: theme.emailBadgeText }}
            >
              {theme.emoji} {theme.badge}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight mt-2">
              {theme.headline}
            </h2>
          </div>
          <div className="text-right hidden sm:block">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Back Pocket Mysteries
            </p>
            <p className="text-xs text-white/70 font-bold">Official Gift Pass</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-12 gap-6 items-center">
          <div className="sm:col-span-8 space-y-4">
            <p className="text-sm font-bold text-white/80">
              To: <strong className="text-white text-base">{voucher.recipientName}</strong> · From:{' '}
              <strong className="text-white text-base">{voucher.purchaserName}</strong>
            </p>
            <div className="rounded-2xl bg-black/45 border border-brand-pink/50 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                You&apos;ve Been Gifted
              </p>
              <p className="text-xl font-black text-white mt-0.5">{voucher.giftLabel}</p>
              <p className="text-xs text-white/70 mt-1">
                Pick any murder mystery theme, customise with your real friends&apos; names, AI suspect portraits &amp; voice clues — never expires.
              </p>
            </div>
            {voucher.customMessage && (
              <div className="rounded-xl bg-white/10 border-l-4 border-brand-pink p-4">
                <p className="text-sm text-white italic leading-relaxed">
                  &ldquo;{voucher.customMessage}&rdquo;
                </p>
              </div>
            )}
          </div>

          <div className="sm:col-span-4 flex flex-col items-center justify-center bg-white rounded-2xl p-4 text-brand-dark text-center space-y-2">
            {qrUrl ? (
              <>
                <img src={qrUrl} alt="Scan to unwrap gift" className="w-32 h-32 rounded-lg" />
                <p className="text-[10px] font-black uppercase tracking-widest text-brand-pink">
                  Scan to Unwrap
                </p>
                {voucher.printableBackupCode && (
                  <p className="text-xs font-mono font-black bg-gray-100 px-2.5 py-1 rounded-md">
                    {voucher.printableBackupCode}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-3xl">✉️</p>
                <p className="text-xs font-black uppercase">Check Your Inbox!</p>
                <p className="text-[11px] text-gray-500">
                  Your private claim link was emailed securely to {voucher.recipientEmail}.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
