import React, { Suspense } from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/server';
import GiftBuilderClient from '@/components/marketing/GiftBuilderClient';

export const metadata: Metadata = {
  title: 'Gift a Custom Murder Mystery Party | Christmas & Birthday Gift Passes | Back Pocket Mysteries',
  description:
    'Gift a personalised murder mystery party game or store credit to friends & family. Schedule delivery for Christmas Day, Birthdays, or Hens nights with a custom themed card.',
};

async function GiftBuilderWithUser({ locale }: { locale: string }) {
  let initialUserName = '';
  let initialUserEmail = '';
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      initialUserEmail = user.email || '';
      initialUserName = (user.user_metadata?.full_name as string) || '';
    }
  } catch {
    // Public guest shopper
  }

  return (
    <GiftBuilderClient
      locale={locale}
      initialUserName={initialUserName}
      initialUserEmail={initialUserEmail}
    />
  );
}

export default async function GiftPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  return (
    <div className="bg-[#faf7fc] min-h-screen py-10 lg:py-14">
      <div className="container mx-auto px-4 sm:px-6 max-w-7xl">
        {/* Top Hero Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-brand-pink text-[10px] font-black uppercase tracking-[0.2em] mb-3">
              <span>🎄</span>
              <span>Christmas · Birthdays · Hens &amp; Celebrations</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tighter text-brand-dark leading-none">
              Gift a <span className="text-brand-pink italic">Murder Mystery</span> Night
            </h1>
            <p className="text-sm sm:text-base text-gray-500 font-semibold mt-2 max-w-2xl">
              Buy a generic Mystery Pack Pass or flexible Store Credit for someone you love, pick a festive card theme, schedule delivery for Christmas morning (or any date), and print a keepsake card for under the tree.
            </p>
          </div>
          <Link
            href={`/${locale}/gift/claim`}
            className="px-5 py-2.5 rounded-full bg-white border-2 border-gray-200 hover:border-brand-pink text-brand-dark text-xs font-black uppercase tracking-wider transition-all shrink-0 text-center"
          >
            🎟️ Have a Gift Code? Claim It →
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="rounded-3xl bg-white border border-gray-100 p-10 text-center text-xs font-bold text-gray-400 animate-pulse">
              Loading Gift Builder…
            </div>
          }
        >
          <GiftBuilderWithUser locale={locale} />
        </Suspense>
      </div>
    </div>
  );
}
