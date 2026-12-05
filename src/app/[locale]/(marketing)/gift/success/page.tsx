import React from 'react';
import GiftSuccessClient from '@/components/marketing/GiftSuccessClient';

export default async function GiftSuccessPage(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ voucher?: string; manage?: string; print?: string }>;
}) {
  const { locale } = await props.params;
  const search = await props.searchParams;

  return (
    <div className="bg-[#faf7fc] min-h-screen py-10 lg:py-14">
      <div className="container mx-auto px-4 sm:px-6">
        <GiftSuccessClient
          locale={locale}
          voucherId={search.voucher || ''}
          manageToken={search.manage || ''}
          autoPrint={search.print === '1'}
        />
      </div>
    </div>
  );
}
