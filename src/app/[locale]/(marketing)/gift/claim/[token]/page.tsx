import React, { Suspense } from 'react';
import Link from 'next/link';
import { getPublicGiftPreviewAction } from '@/app/actions/gifts';
import GiftClaimClient from '@/components/marketing/GiftClaimClient';

async function GiftClaimTokenContent({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  const decodedToken = decodeURIComponent(token || '');
  const res = await getPublicGiftPreviewAction(decodedToken);

  return res.found && res.preview ? (
    <GiftClaimClient locale={locale} rawToken={decodedToken} preview={res.preview} />
  ) : (
    <div className="max-w-lg mx-auto bg-white rounded-3xl border-2 border-gray-100 p-10 text-center space-y-4 shadow-sm">
      <p className="text-4xl">🔒</p>
      <h1 className="text-2xl font-black uppercase text-brand-dark">
        Gift Link Invalid or Already Claimed
      </h1>
      <p className="text-sm text-gray-500 font-medium">
        {res.error || 'Double-check your gift email link or enter your backup code below.'}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
        <Link
          href={`/${locale}/gift/claim`}
          className="px-6 py-3 rounded-full bg-brand-pink text-white font-black uppercase tracking-widest text-xs"
        >
          Enter Backup Gift Code →
        </Link>
        <Link
          href={`/${locale}/gift`}
          className="px-6 py-3 rounded-full bg-gray-100 text-brand-dark font-black uppercase tracking-widest text-xs"
        >
          Buy a Gift Pass
        </Link>
      </div>
    </div>
  );
}

export default function GiftClaimTokenPage(props: {
  params: Promise<{ locale: string; token: string }>;
}) {
  return (
    <div className="bg-[#faf7fc] min-h-screen py-12 lg:py-16">
      <div className="container mx-auto px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="max-w-lg mx-auto bg-white rounded-3xl border-2 border-gray-100 p-10 text-center text-xs font-bold text-gray-400 animate-pulse">
              Unwrapping your gift…
            </div>
          }
        >
          <GiftClaimTokenContent params={props.params} />
        </Suspense>
      </div>
    </div>
  );
}
