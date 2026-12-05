'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  GIFT_OCCASION_THEMES,
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
} from '@/lib/gift-themes';
import {
  claimGiftVoucherAction,
  requestGiftClaimOtpAction,
} from '@/app/actions/gifts';

export interface GiftPublicPreview {
  voucherId: string;
  status: string;
  occasionTheme: GiftOccasionTheme;
  purchaserName: string;
  recipientName: string;
  maskedRecipientEmail: string;
  customMessage: string | null;
  giftType: GiftType;
  packTier: GiftPackTier | null;
  giftLabel: string;
  scheduledSendAt: string;
  claimedAt: string | null;
  isClaimable: boolean;
  signedInUserEmail: string | null;
  emailMatchesSignedInUser: boolean;
}

export default function GiftClaimClient({
  locale = 'en',
  rawToken,
  preview,
}: {
  locale?: string;
  rawToken: string;
  preview: GiftPublicPreview;
}) {
  const router = useRouter();
  const [unwrapped, setUnwrapped] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimedSuccess, setClaimedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cross-email 6-digit OTP verification state
  const [needsOtp, setNeedsOtp] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  const theme = GIFT_OCCASION_THEMES[preview.occasionTheme] || GIFT_OCCASION_THEMES.general;

  const signupWithGiftHref = `/${locale}/signup?giftToken=${encodeURIComponent(
    rawToken
  )}&next=${encodeURIComponent(`/${locale}/gift/claim/${encodeURIComponent(rawToken)}`)}`;

  const handleClaim = async () => {
    if (isClaiming) return;
    setErrorMsg(null);
    setIsClaiming(true);

    try {
      const res = await claimGiftVoucherAction({
        rawTokenOrCode: rawToken,
        otpCode: needsOtp ? otpCode : undefined,
      });

      if (res.success) {
        setClaimedSuccess(true);
        setIsClaiming(false);
        return;
      }

      if (res.code === 'AUTH_REQUIRED') {
        router.push(signupWithGiftHref);
        return;
      }

      if (res.code === 'EMAIL_MISMATCH_OTP_REQUIRED') {
        setNeedsOtp(true);
        setErrorMsg(res.error || 'Verify ownership with a 6-digit code sent to the recipient email.');
        setIsClaiming(false);
        return;
      }

      setErrorMsg(res.error || 'Could not claim this gift.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error claiming gift.');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleRequestOtp = async () => {
    if (isSendingOtp) return;
    setIsSendingOtp(true);
    setErrorMsg(null);
    const res = await requestGiftClaimOtpAction(rawToken);
    setIsSendingOtp(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Could not send security code.');
      return;
    }
    setOtpSentTo(res.maskedEmail || preview.maskedRecipientEmail);
  };

  // Stage 1: Sealed Gift Envelope ("Tap to Unwrap!")
  if (!unwrapped && preview.isClaimable && !claimedSuccess) {
    return (
      <div className="max-w-xl mx-auto">
        <div
          className={`rounded-[2.25rem] bg-gradient-to-br ${theme.cardGradient} text-white p-8 sm:p-12 border-2 border-brand-pink shadow-[0_30px_80px_rgba(18,9,20,0.35)] text-center space-y-6`}
        >
          <span
            className="inline-block px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest"
            style={{ backgroundColor: theme.emailBadgeBg, color: theme.emailBadgeText }}
          >
            {theme.emoji} {theme.badge}
          </span>

          <div className="text-7xl animate-bounce py-2">🎁</div>

          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-brand-pink">
              Special Delivery for {preview.recipientName}
            </p>
            <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight leading-tight">
              {preview.purchaserName} Sent You a Mystery Gift!
            </h1>
            <p className="text-sm text-white/75 font-medium">
              Tap below to unwrap your personalised card &amp; claim your Back Pocket Mystery pass.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setUnwrapped(true)}
            className="px-10 py-4 rounded-full bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-widest text-sm transition-all shadow-[0_12px_32px_rgba(254,4,198,0.45)] cursor-pointer"
          >
            ✨ Tap to Unwrap Your Gift →
          </button>
        </div>
      </div>
    );
  }

  // Stage 3: Successfully Claimed!
  if (claimedSuccess) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-[2.25rem] border-2 border-brand-pink/30 p-8 sm:p-10 shadow-xl text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-brand-pink/15 text-brand-pink text-3xl flex items-center justify-center mx-auto">
          🎉
        </div>
        <div className="space-y-2">
          <span className="inline-block px-3.5 py-1 rounded-full bg-brand-pink/10 border border-brand-pink/25 text-brand-pink text-[10px] font-black uppercase tracking-widest">
            ✓ Gift Added to Your Account
          </span>
          <h1 className="text-3xl font-black uppercase text-brand-dark">
            Your Gift Is Ready to Play!
          </h1>
          <p className="text-sm text-gray-600 font-medium">
            <strong>{preview.giftLabel}</strong> has been securely credited to your Back Pocket Mysteries host wallet. It will apply automatically for <strong>$0.00</strong> at checkout on any mystery theme you pick!
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            href={`/${locale}/themes`}
            className="px-8 py-4 rounded-full bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-widest text-xs transition-all shadow-lg"
          >
            🔍 Browse Mystery Themes →
          </Link>
          <Link
            href={`/${locale}/account/gifts`}
            className="px-6 py-4 rounded-full bg-gray-100 hover:bg-gray-200 text-brand-dark font-black uppercase tracking-widest text-xs transition-all"
          >
            View My Gift Wallet
          </Link>
        </div>
      </div>
    );
  }

  // Stage 2: Unwrapped Card + Claim Action
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div
        className={`rounded-[2.25rem] bg-gradient-to-br ${theme.cardGradient} text-white p-8 sm:p-10 border-2 border-brand-pink shadow-2xl space-y-6`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-widest"
            style={{ backgroundColor: theme.emailBadgeBg, color: theme.emailBadgeText }}
          >
            {theme.emoji} {theme.badge}
          </span>
          <span className="text-[10px] font-mono uppercase text-white/60">
            Reserved for {preview.maskedRecipientEmail}
          </span>
        </div>

        <div>
          <p className="text-xs font-black uppercase tracking-widest text-white/65">
            Hi {preview.recipientName} — Gifted by <strong className="text-white">{preview.purchaserName}</strong>
          </p>
          <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight mt-1.5 leading-tight">
            {theme.headline}
          </h1>
        </div>

        <div className="rounded-2xl bg-black/45 border-2 border-brand-pink/60 p-5 text-center space-y-1">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            You&apos;ve Been Gifted
          </p>
          <p className="text-2xl font-black text-white">{preview.giftLabel}</p>
          <p className="text-xs text-white/75">
            Pick any mystery theme · Custom AI suspect portraits &amp; voice clues · Never expires
          </p>
        </div>

        {preview.customMessage && (
          <div className="rounded-2xl bg-white/10 border-l-4 border-brand-pink p-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-white/60 mb-1">
              Personal Note from {preview.purchaserName}
            </p>
            <p className="text-base text-white italic leading-relaxed">
              &ldquo;{preview.customMessage}&rdquo;
            </p>
          </div>
        )}

        {/* Status / Claim Action Panel */}
        {!preview.isClaimable ? (
          <div className="rounded-2xl bg-black/50 border border-white/15 p-5 text-center space-y-2">
            <p className="text-sm font-black uppercase text-brand-pink">
              {preview.status === 'claimed'
                ? '✓ This gift has already been claimed!'
                : '🔒 This gift link is no longer active.'}
            </p>
            <Link
              href={`/${locale}/account/gifts`}
              className="inline-block text-xs font-black uppercase tracking-wider text-brand-pink hover:underline"
            >
              Check Your Account Gift Wallet →
            </Link>
          </div>
        ) : !preview.signedInUserEmail ? (
          <div className="space-y-3 pt-2">
            <Link
              href={signupWithGiftHref}
              className="w-full py-4 px-6 rounded-full bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-widest text-sm transition-all shadow-xl flex items-center justify-center gap-2 text-center"
            >
              <span>🎁</span>
              <span>Create Free Account / Sign In to Claim Gift →</span>
            </Link>
            <p className="text-[11px] text-center text-white/65 font-medium">
              Takes 10 seconds · Reserved securely for <strong>{preview.maskedRecipientEmail}</strong>
            </p>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            {!preview.emailMatchesSignedInUser && !needsOtp && (
              <div className="p-3.5 rounded-xl bg-brand-pink/15 border border-brand-pink/40 text-xs text-white/90 font-medium">
                You&apos;re signed in as <strong>{preview.signedInUserEmail}</strong>, while this gift was emailed to{' '}
                <strong>{preview.maskedRecipientEmail}</strong>. We&apos;ll send a quick 6-digit code to confirm it&apos;s yours!
              </div>
            )}

            {needsOtp && (
              <div className="p-4 rounded-2xl bg-black/50 border border-brand-pink/50 space-y-3">
                <p className="text-xs font-bold text-white">
                  🔒 Confirm ownership for <strong>{preview.maskedRecipientEmail}</strong>:
                </p>
                {!otpSentTo ? (
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={isSendingOtp}
                    className="px-4 py-2 rounded-full bg-white text-brand-dark font-black uppercase text-xs tracking-wider cursor-pointer"
                  >
                    {isSendingOtp
                      ? 'Sending Code...'
                      : `Send 6-Digit Code to ${preview.maskedRecipientEmail}`}
                  </button>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-white text-brand-dark font-mono font-black text-center tracking-[0.25em]"
                    />
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      disabled={isSendingOtp}
                      className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold"
                    >
                      Resend
                    </button>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleClaim}
              disabled={isClaiming || (needsOtp && otpCode.length !== 6)}
              className="w-full py-4 px-6 rounded-full bg-brand-pink hover:bg-white disabled:opacity-50 text-white hover:text-brand-dark font-black uppercase tracking-widest text-sm transition-all shadow-xl cursor-pointer"
            >
              {isClaiming
                ? 'Adding Gift to Your Account...'
                : `🎉 Claim ${preview.giftLabel} Now →`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
