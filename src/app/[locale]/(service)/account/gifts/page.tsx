import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getMyAccountGiftsAction } from '@/app/actions/gifts';
import AccountGiftsClient from '@/components/account/AccountGiftsClient';

async function AccountGiftsContent({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const data = await getMyAccountGiftsAction();

  if (!data.authenticated) {
    redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/account/gifts`)}`);
  }

  return (
    <AccountGiftsClient
      locale={locale}
      sentGifts={data.sentGifts}
      claimedGifts={data.claimedGifts}
      activePackPasses={data.activePackPasses}
      giftCreditBalanceGbp={data.giftCreditBalanceGbp}
    />
  );
}

export default function AccountGiftsPage(props: {
  params: Promise<{ locale: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs font-bold text-slate-400 animate-pulse">
          Loading your gifts &amp; credits…
        </div>
      }
    >
      <AccountGiftsContent params={props.params} />
    </Suspense>
  );
}
