'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  GIFT_OCCASION_THEMES,
  GIFT_PACK_OPTIONS,
  GiftOccasionTheme,
} from '@/lib/gift-themes';
import {
  reclaimGiftVoucherAction,
  updateUnclaimedGiftAction,
} from '@/app/actions/gifts';

interface SanitizedGift {
  id: string;
  status: string;
  gift_type: string;
  pack_tier: string | null;
  credit_amount_gbp: number;
  recipient_name: string;
  recipient_email: string;
  purchaser_name: string;
  occasion_theme: GiftOccasionTheme;
  custom_message?: string | null;
  scheduled_send_at: string;
  recipient_timezone: string;
  sent_at?: string | null;
  claimed_at?: string | null;
  giftLabel: string;
}

interface PackPassEntitlement {
  id: string;
  pack_tier?: string | null;
  note?: string | null;
  created_at: string;
}

export default function AccountGiftsClient({
  locale = 'en',
  sentGifts: initialSentGifts,
  claimedGifts,
  activePackPasses,
  giftCreditBalanceGbp,
}: {
  locale?: string;
  sentGifts: SanitizedGift[];
  claimedGifts: SanitizedGift[];
  activePackPasses: PackPassEntitlement[];
  giftCreditBalanceGbp: number;
}) {
  const router = useRouter();
  const [sentGifts, setSentGifts] = useState<SanitizedGift[]>(initialSentGifts);
  const [redeemInput, setRedeemInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editDate, setEditDate] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const handleOpenEdit = (g: SanitizedGift) => {
    setEditingId(g.id);
    setEditEmail(g.recipient_email);
    setEditDate(g.scheduled_send_at.slice(0, 10));
    setStatusBanner(null);
    setErrorBanner(null);
  };

  const handleSaveEdit = async (voucherId: string, sendNow = false) => {
    setBusyId(voucherId);
    setStatusBanner(null);
    setErrorBanner(null);
    const res = await updateUnclaimedGiftAction({
      voucherId,
      recipientEmail: editEmail,
      scheduledDate: editDate,
      sendNow,
      locale,
    });
    setBusyId(null);
    if (!res.success) {
      setErrorBanner(res.error || 'Could not update gift.');
      return;
    }
    setSentGifts((prev) =>
      prev.map((g) =>
        g.id === voucherId
          ? {
              ...g,
              recipient_email: editEmail,
              scheduled_send_at: `${editDate}T08:00:00.000Z`,
              status: res.status || g.status,
            }
          : g
      )
    );
    setEditingId(null);
    setStatusBanner(
      sendNow
        ? '✓ Gift email sent immediately to recipient!'
        : '✓ Gift updated safely! (Any changed recipient email rotated the claim link.)'
    );
  };

  const handleReclaim = async (voucherId: string, recipientName: string) => {
    if (
      !window.confirm(
        `Reclaim this unclaimed gift from ${recipientName} into your own account wallet? Their gift link will be permanently deactivated.`
      )
    ) {
      return;
    }
    setBusyId(voucherId);
    setStatusBanner(null);
    setErrorBanner(null);
    const res = await reclaimGiftVoucherAction(voucherId);
    setBusyId(null);
    if (!res.success) {
      setErrorBanner(res.error || 'Could not reclaim gift.');
      return;
    }
    setStatusBanner('✓ Gift reclaimed! Its Pack Pass / Credit has been moved into your spendable wallet.');
    router.refresh();
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink mb-1">
            Gift Wallet &amp; Escrow Tracker
          </p>
          <h1 className="text-3xl font-black uppercase tracking-tight text-brand-dark">
            🎁 Gifts &amp; Mystery Passes
          </h1>
          <p className="text-sm text-slate-500 font-medium mt-1">
            Track gifts you&apos;ve sent (held safely in escrow until claimed) and spend any Pack Passes or Gift Credits you&apos;ve received.
          </p>
        </div>
        <Link
          href={`/${locale}/gift`}
          className="px-6 py-3 rounded-full bg-brand-pink hover:bg-brand-dark text-white text-xs font-black uppercase tracking-widest transition-all shadow-lg shrink-0 text-center"
        >
          🎁 Send a New Gift →
        </Link>
      </div>

      {statusBanner && (
        <div className="p-4 rounded-2xl bg-brand-pink/10 border border-brand-pink/25 text-brand-dark text-xs font-bold">
          {statusBanner}
        </div>
      )}
      {errorBanner && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {errorBanner}
        </div>
      )}

      {/* SECTION 1: MY SPENDABLE GIFT WALLET (PACK PASSES + STORE CREDIT) */}
      <div className="grid md:grid-cols-12 gap-5">
        <div className="md:col-span-7 bg-[#120914] text-white rounded-3xl p-6 border-2 border-brand-pink/40 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              My Spendable Gift Wallet
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-pink/20 text-brand-pink text-[10px] font-black uppercase">
              Auto-Applies at Checkout
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-white/60">
                Active Free Pack Passes
              </p>
              <p className="text-3xl font-black mt-1 text-white">
                {activePackPasses.length}
              </p>
              <p className="text-[11px] text-white/70 mt-0.5">
                {activePackPasses.length > 0
                  ? activePackPasses
                      .map((p) => {
                        const meta = GIFT_PACK_OPTIONS.find((o) => o.tier === p.pack_tier);
                        return meta ? meta.name : 'Mystery Pack';
                      })
                      .join(', ')
                  : 'Claim a gifted Pack Pass to unlock any mystery for $0'}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-white/60">
                Gift Store Credit Balance
              </p>
              <p className="text-3xl font-black mt-1 text-brand-pink">
                £{giftCreditBalanceGbp.toFixed(2)}
              </p>
              <p className="text-[11px] text-white/70 mt-0.5">
                Automatically converts to your checkout currency · Never expires
              </p>
            </div>
          </div>

          {(activePackPasses.length > 0 || giftCreditBalanceGbp > 0) && (
            <Link
              href={`/${locale}/themes`}
              className="inline-block px-6 py-2.5 rounded-full bg-brand-pink hover:bg-white text-white hover:text-brand-dark text-xs font-black uppercase tracking-widest transition-all"
            >
              🔍 Pick a Mystery Theme to Spend My Gift →
            </Link>
          )}
        </div>

        {/* Redeem a Gift Code Box */}
        <div className="md:col-span-5 bg-white rounded-3xl p-6 border-2 border-slate-100 shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Have a Gift Code?
            </span>
            <h2 className="text-lg font-black uppercase text-brand-dark mt-0.5">
              Redeem a Printed or Email Code
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your code (e.g. <code className="font-mono font-bold">BPM-XXXX-XXXX-XXXX</code>) to unwrap &amp; add it to your wallet.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!redeemInput.trim()) return;
              router.push(`/${locale}/gift/claim/${encodeURIComponent(redeemInput.trim())}`);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={redeemInput}
              onChange={(e) => setRedeemInput(e.target.value)}
              placeholder="BPM-XXXX-XXXX-XXXX"
              className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-slate-200 focus:border-brand-pink focus:outline-none font-mono text-xs font-black uppercase"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              Unwrap →
            </button>
          </form>
        </div>
      </div>

      {/* SECTION 2: GIFTS SENT (ESCROW TRACKER UNDER GIFTER'S ACCOUNT) */}
      <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-black uppercase text-brand-dark">
              📤 Gifts You&apos;ve Sent (Escrow Custody Tracker)
            </h2>
            <p className="text-xs text-slate-500">
              Unclaimed gifts stay protected under your account — edit recipient emails, reschedule, print keepsake cards, or reclaim them anytime before claim.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-black uppercase">
            {sentGifts.length} Sent
          </span>
        </div>

        {sentGifts.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-3xl">🎄</p>
            <p className="text-sm font-black uppercase text-brand-dark">No Gifts Sent Yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Want to surprise a friend or family member with a personalised murder mystery party for Christmas or their birthday?
            </p>
            <Link
              href={`/${locale}/gift`}
              className="inline-block px-5 py-2.5 rounded-full bg-brand-pink text-white text-xs font-black uppercase tracking-widest"
            >
              🎁 Create a Gift Pass →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {sentGifts.map((gift) => {
              const theme = GIFT_OCCASION_THEMES[gift.occasion_theme] || GIFT_OCCASION_THEMES.general;
              const isUnclaimed = gift.status === 'scheduled' || gift.status === 'sent';
              const isEditing = editingId === gift.id;

              return (
                <div
                  key={gift.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-brand-dark text-white text-[10px] font-black uppercase">
                          {theme.emoji} {theme.label}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            gift.status === 'claimed'
                              ? 'bg-brand-pink/10 text-brand-pink'
                              : gift.status === 'reclaimed' || gift.status === 'refunded'
                                ? 'bg-slate-200 text-slate-600'
                                : gift.status === 'sent'
                                  ? 'bg-brand-dark/10 text-brand-dark'
                                  : 'bg-brand-pink/5 text-brand-dark'
                          }`}
                        >
                          {gift.status === 'scheduled' && `⏰ Scheduled: ${gift.scheduled_send_at.slice(0, 10)}`}
                          {gift.status === 'sent' && '✉️ Sent — Unclaimed'}
                          {gift.status === 'claimed' && `🎉 Claimed ${gift.claimed_at ? new Date(gift.claimed_at).toLocaleDateString() : ''}`}
                          {gift.status === 'reclaimed' && '↩️ Reclaimed to Your Wallet'}
                          {gift.status === 'refunded' && 'Refunded'}
                        </span>
                      </div>
                      <p className="text-sm font-black text-brand-dark">
                        To: {gift.recipient_name}{' '}
                        <span className="font-semibold text-slate-500">({gift.recipient_email})</span>
                      </p>
                      <p className="text-xs font-bold text-brand-pink">{gift.giftLabel}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/${locale}/gift/success?voucher=${encodeURIComponent(gift.id)}&print=1`}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-brand-pink text-[11px] font-black uppercase text-brand-dark"
                      >
                        🖨️ Print Card
                      </Link>
                      {isUnclaimed && (
                        <>
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingId(null) : handleOpenEdit(gift))}
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-brand-pink text-[11px] font-black uppercase text-brand-dark cursor-pointer"
                          >
                            {isEditing ? 'Cancel' : '✏️ Edit / Resend'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === gift.id}
                            onClick={() => handleReclaim(gift.id, gift.recipient_name)}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-600 text-rose-700 hover:text-white text-[11px] font-black uppercase transition-all cursor-pointer"
                          >
                            ↩️ Reclaim to Me
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-slate-200 grid sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">
                          Recipient Email (Auto-Rotates Link)
                        </label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">
                          Send Date
                        </label>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === gift.id}
                          onClick={() => handleSaveEdit(gift.id, false)}
                          className="flex-1 py-2 px-3 rounded-xl bg-brand-dark text-white text-[11px] font-black uppercase cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          disabled={busyId === gift.id}
                          onClick={() => handleSaveEdit(gift.id, true)}
                          className="flex-1 py-2 px-3 rounded-xl bg-brand-pink text-white text-[11px] font-black uppercase cursor-pointer"
                        >
                          ⚡ Send Now
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: GIFTS CLAIMED BY ME */}
      {claimedGifts.length > 0 && (
        <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-3">
          <h2 className="text-lg font-black uppercase text-brand-dark">
            🎉 Gifts You&apos;ve Received
          </h2>
          <div className="space-y-2.5">
            {claimedGifts.map((gift) => {
              const theme = GIFT_OCCASION_THEMES[gift.occasion_theme] || GIFT_OCCASION_THEMES.general;
              return (
                <div
                  key={gift.id}
                  className="p-4 rounded-2xl bg-[#faf5fc] border border-brand-pink/25 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-black uppercase text-brand-pink">
                      {theme.emoji} Gifted by {gift.purchaser_name}
                    </p>
                    <p className="text-sm font-black text-brand-dark">{gift.giftLabel}</p>
                    {gift.custom_message && (
                      <p className="text-xs text-slate-600 italic mt-0.5">&ldquo;{gift.custom_message}&rdquo;</p>
                    )}
                  </div>
                  <span className="px-3 py-1 rounded-full bg-brand-pink/15 text-brand-pink text-[10px] font-black uppercase">
                    ✓ Added to Wallet
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
