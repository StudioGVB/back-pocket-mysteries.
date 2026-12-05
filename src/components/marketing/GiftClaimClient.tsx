'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Gift, Lock } from 'lucide-react';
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
import BespokeGiftCard from '@/components/marketing/BespokeGiftCard';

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
        setErrorMsg(
          res.error || 'Verify ownership with a 6-digit code sent to the recipient email.'
        );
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

  const formattedDate = new Date(preview.scheduledSendAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Stage 1: Minimalist Luxury Noir Envelope (Tap to Unwrap)
  if (!unwrapped && preview.isClaimable && !claimedSuccess) {
    return (
      <div className="max-w-lg mx-auto">
        <div className="relative rounded-[1.75rem] bg-[#120914] text-white p-8 sm:p-11 shadow-[0_28px_70px_rgba(18,9,20,0.28)] overflow-hidden">
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
            style={{ background: '#fe04c6' }}
          />
          <div className="relative border border-white/12 rounded-2xl p-8 sm:p-10 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-brand-pink/15 border border-brand-pink/35 text-brand-pink flex items-center justify-center mx-auto">
              <Gift className="w-5 h-5" />
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-[0.26em] text-brand-pink">
                {theme.badge} · For {preview.recipientName}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight leading-tight">
                {preview.purchaserName} Sent You a Mystery Gift
              </h1>
              <p className="text-sm text-white/65 font-medium max-w-sm mx-auto">
                Open your invitation card below to read their note and add your gift to your account.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setUnwrapped(true)}
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-[0.14em] text-xs transition-all cursor-pointer"
            >
              <span>Open Invitation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Stage 3: Claimed Confirmation
  if (claimedSuccess) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-[1.75rem] border border-gray-200 p-8 sm:p-10 shadow-xl text-center space-y-6">
        <div className="w-12 h-12 rounded-full bg-brand-pink text-white flex items-center justify-center mx-auto">
          <Check className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.24em] text-brand-pink">
            Gift Claimed
          </p>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-brand-dark">
            Added to Your Account
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            <strong>{preview.giftLabel}</strong> is now in your host wallet and will apply automatically for <strong>$0.00</strong> at checkout on any mystery theme you pick.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            href={`/${locale}/themes`}
            className="px-7 py-3.5 rounded-full bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-[0.14em] text-xs transition-all"
          >
            Browse Mystery Themes
          </Link>
          <Link
            href={`/${locale}/account/gifts`}
            className="px-6 py-3.5 rounded-full bg-gray-100 hover:bg-gray-200 text-brand-dark font-black uppercase tracking-[0.14em] text-xs transition-all"
          >
            View Gift Wallet
          </Link>
        </div>
      </div>
    );
  }

  // Stage 2: Seamless Bespoke Gift Card + Claim Controls
  const claimFooterAction = !preview.isClaimable ? (
    <div className="text-center space-y-2">
      <p className="text-xs font-black uppercase tracking-wider text-brand-dark">
        {preview.status === 'claimed'
          ? 'This gift has already been claimed'
          : 'This gift link is no longer active'}
      </p>
      <Link
        href={`/${locale}/account/gifts`}
        className="inline-block text-xs font-bold text-brand-pink hover:underline"
      >
        Check your account gift wallet →
      </Link>
    </div>
  ) : !preview.signedInUserEmail ? (
    <div className="space-y-3">
      <Link
        href={signupWithGiftHref}
        className="w-full py-3.5 px-6 rounded-full bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-[0.14em] text-xs transition-all flex items-center justify-center gap-2 text-center shadow-md"
      >
        <span>Sign In or Create Free Account to Claim</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
      <p className="text-[11px] text-center text-gray-400">
        Takes 10 seconds · Reserved exclusively for{' '}
        <span className="font-semibold text-gray-600">{preview.maskedRecipientEmail}</span>
      </p>
    </div>
  ) : (
    <div className="space-y-4">
      {!preview.emailMatchesSignedInUser && !needsOtp && (
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600">
          Signed in as <strong className="text-brand-dark">{preview.signedInUserEmail}</strong>.
          Because this gift was addressed to{' '}
          <strong className="text-brand-dark">{preview.maskedRecipientEmail}</strong>, we&apos;ll
          verify ownership with a quick 6-digit code.
        </div>
      )}

      {needsOtp && (
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-brand-dark">
            <Lock className="w-3.5 h-3.5 text-brand-pink" />
            <span>Verify ownership for {preview.maskedRecipientEmail}</span>
          </div>
          {!otpSentTo ? (
            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={isSendingOtp}
              className="px-4 py-2 rounded-full bg-brand-dark text-white font-bold text-xs cursor-pointer"
            >
              {isSendingOtp
                ? 'Sending code...'
                : `Send 6-digit code to ${preview.maskedRecipientEmail}`}
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-brand-dark font-mono font-bold text-center tracking-[0.25em]"
              />
              <button
                type="button"
                onClick={handleRequestOtp}
                disabled={isSendingOtp}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 text-xs font-bold cursor-pointer"
              >
                Resend
              </button>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      <button
        type="button"
        onClick={handleClaim}
        disabled={isClaiming || (needsOtp && otpCode.length !== 6)}
        className="w-full py-3.5 px-6 rounded-full bg-brand-pink hover:bg-brand-dark disabled:opacity-50 text-white font-black uppercase tracking-[0.14em] text-xs transition-all shadow-md cursor-pointer"
      >
        {isClaiming ? 'Adding to Your Account...' : `Claim ${preview.giftLabel}`}
      </button>
    </div>
  );

  return (
    <div className="max-w-xl mx-auto">
      <BespokeGiftCard
        occasionTheme={preview.occasionTheme}
        recipientName={preview.recipientName}
        purchaserName={preview.purchaserName}
        giftHeadlineValue={preview.giftLabel}
        customMessage={preview.customMessage}
        deliveryLabel={formattedDate}
        maskedEmail={preview.maskedRecipientEmail}
        footerAction={claimFooterAction}
      />
    </div>
  );
}
