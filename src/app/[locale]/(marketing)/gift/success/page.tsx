import React, { Suspense } from 'react';
import GiftSuccessClient from '@/components/marketing/GiftSuccessClient';

async function GiftSuccessContent({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ voucher?: string; manage?: string; print?: string; session_id?: string }>;
}) {
  const { locale } = await params;
  const search = await searchParams;

  return (
    <GiftSuccessClient
      locale={locale}
      voucherId={search.voucher || ''}
      manageToken={search.manage || ''}
      sessionId={search.session_id || ''}
      autoPrint={search.print === '1'}
    />
  );
}

export default function GiftSuccessPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ voucher?: string; manage?: string; print?: string; session_id?: string }>;
}) {
  return (
    <div className="bg-[#faf7fc] min-h-screen py-10 lg:py-14">
      <div className="container mx-auto px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="max-w-xl mx-auto bg-white rounded-3xl border border-gray-100 p-10 text-center text-xs font-bold text-gray-400 animate-pulse">
              Loading your gift voucher…
            </div>
          }
        >
          <GiftSuccessContent params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
