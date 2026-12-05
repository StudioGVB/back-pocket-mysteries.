import React from 'react';
import { redirect } from 'next/navigation';
import { getMyAccountGiftsAction } from '@/app/actions/gifts';
import AccountGiftsClient from '@/components/account/AccountGiftsClient';

export default async function AccountGiftsPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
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
