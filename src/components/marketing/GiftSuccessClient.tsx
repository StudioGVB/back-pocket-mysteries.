'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Check, Lock, Printer, Send, Pencil, X } from 'lucide-react';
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
import BespokeGiftCard from '@/components/marketing/BespokeGiftCard';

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
  sessionId,
  autoPrint = false,
}: {
  locale?: string;
  voucherId: string;
  manageToken?: string;
  sessionId?: string;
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
      sessionId,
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
  }, [voucherId, manageToken, sessionId]);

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
        ? `Sent immediately to ${recipientEmail}.`
        : 'Gift details updated safely — any email change automatically rotated the security link.'
    );
    await loadVoucher();
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto bg-white rounded-2xl p-12 text-center border border-[#e7e0ec]">
        <div className="w-8 h-8 rounded-full border-2 border-brand-pink border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-dark">
          Confirming your gift escrow...
        </p>
      </div>
    );
  }

  if (!voucher) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl p-10 text-center border border-[#e7e0ec] space-y-4">
        <div className="w-11 h-11 rounded-full bg-brand-dark text-white flex items-center justify-center mx-auto">
          <Lock className="w-4 h-4" />
        </div>
        <h1 className="text-2xl font-black text-brand-dark">Gift Order Not Found</h1>
        <p className="text-sm text-gray-500">{errorMsg}</p>
        <Link
          href={`/${locale}/account/gifts`}
          className="inline-block px-6 py-3 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-bold uppercase tracking-[0.14em] text-xs transition-colors"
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
      <div className="print:hidden bg-white rounded-2xl border border-[#e7e0ec] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-pink mb-2">
              <Check className="w-3.5 h-3.5" />
              Payment Confirmed · Held Safely in Escrow
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-brand-dark tracking-tight">
              Your {theme.label} Gift for {voucher.recipientName} Is Ready
            </h1>
            <p className="text-sm text-gray-500 mt-1.5">
              We&apos;ve emailed a receipt &amp; management link to <strong className="text-brand-dark">{voucher.purchaserEmail}</strong>. Until {voucher.recipientName} claims it, you stay in full control.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white text-xs font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Keepsake Card
            </button>
            <Link
              href={`/${locale}/account/gifts`}
              className="inline-flex items-center px-4 py-2.5 rounded-xl bg-white border border-[#ddd5e3] hover:border-brand-dark text-brand-dark text-xs font-bold uppercase tracking-[0.12em] transition-colors"
            >
              My Gifts →
            </Link>
          </div>
        </div>

        {/* Status Summary Grid */}
        <div className="grid sm:grid-cols-3 gap-4 pt-5 border-t border-[#efe9f2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
              Current Status
            </p>
            <p className="text-sm font-bold text-brand-dark mt-1">
              {voucher.status === 'scheduled' && `Scheduled · ${voucher.scheduledSendAt.slice(0, 10)}`}
              {voucher.status === 'sent' && 'Sent — Awaiting Unwrap'}
              {voucher.status === 'claimed' && 'Claimed & Added to Account'}
              {voucher.status === 'reclaimed' && 'Reclaimed to Your Account'}
              {voucher.status === 'pending_payment' && 'Finalising Payment...'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
              Recipient
            </p>
            <p className="text-sm font-bold text-brand-dark mt-1 truncate">
              {voucher.recipientName}
            </p>
            <p className="text-xs text-gray-500 truncate">{voucher.recipientEmail}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
              Gift Value
            </p>
            <p className="text-sm font-bold text-brand-pink mt-1">{voucher.giftLabel}</p>
          </div>
        </div>

        {feedbackMsg && (
          <div className="p-3.5 rounded-xl bg-brand-pink/[0.06] border border-brand-pink/20 text-brand-dark text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-brand-pink shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Quick Gifter Controls while Unclaimed */}
        {isUnclaimed && (
          <div className="pt-4 border-t border-[#efe9f2] space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#ddd5e3] hover:border-brand-dark text-brand-dark text-xs font-bold uppercase tracking-[0.1em] transition-colors cursor-pointer"
              >
                {editing ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    Cancel Edit
                  </>
                ) : (
                  <>
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Recipient / Date / Note
                  </>
                )}
              </button>
              {voucher.status === 'scheduled' && (
                <button
                  type="button"
                  onClick={() => handleSaveEdit(true)}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-pink hover:bg-brand-dark text-white text-xs font-bold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Email Now Instead
                </button>
              )}
            </div>

            {editing && (
              <div className="p-5 rounded-xl bg-[#faf8fb] border border-[#e7e0ec] space-y-4">
                <p className="text-xs font-medium text-gray-600 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-brand-pink shrink-0" />
                  Changing the recipient&apos;s email automatically rotates the security link so the old address can never claim this gift.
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

      {/* PRINTABLE KEEPSAKE GIFT CARD */}
      <BespokeGiftCard
        occasionTheme={voucher.occasionTheme}
        recipientName={voucher.recipientName}
        purchaserName={voucher.purchaserName}
        giftHeadlineValue={voucher.giftLabel}
        customMessage={voucher.customMessage}
        deliveryLabel={
          voucher.deliveryMode === 'instant'
            ? 'Sent immediately'
            : voucher.scheduledSendAt.slice(0, 10)
        }
        maskedEmail={voucher.recipientEmail}
        qrUrl={qrUrl}
        backupCode={voucher.printableBackupCode}
      />
    </div>
  );
}
