import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import PartyIcebreakerClient from '@/components/tools/PartyIcebreakerClient';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const canonicalUrl = `https://backpocketmysteries.com/${locale}/tools/party-icebreaker-generator`;
  const title =
    'Free Holiday & Dinner Party Icebreaker Questions Generator (Clean SFW, Family & Spicy) | Back Pocket Mysteries';
  const description =
    'Interactive Christmas, New Year’s Eve, Office (100% SFW) & dinner party icebreaker card deck. Filter by Clean, Mild, or Spicy and share prompts straight to your table or group chat.';

  const dynamicOgUrl = `/api/og?${new URLSearchParams({
    title: 'Holiday & Dinner Party',
    highlight: 'Icebreaker Card Deck',
    badge: 'FREE TABLE DECK • CLEAN (SFW), FAMILY & SPICY FILTERS',
    subtitle:
      'Tap through funny “Most Likely To” & whodunnit dinner prompts for Christmas, NYE & office socials.',
    chip: '100% Free Interactive Deck',
  }).toString()}`;

  return {
    title,
    description,
    keywords: [
      'christmas dinner party icebreaker questions',
      'office christmas party icebreakers sfw',
      'adult dinner party conversation starters',
      'new years eve party icebreaker questions',
      'whos most likely to christmas party questions',
      'boxing day family table questions',
    ],
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: 'Back Pocket Mysteries',
      type: 'website',
      images: [{ url: dynamicOgUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [dynamicOgUrl],
    },
  };
}

export default async function PartyIcebreakerGeneratorPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Back Pocket Holiday & Dinner Party Icebreaker Generator',
      description:
        'Free interactive deck of Christmas, NYE, Office SFW, and Murder Mystery dinner party icebreaker prompts.',
      url: `https://backpocketmysteries.com/${locale}/tools/party-icebreaker-generator`,
      applicationCategory: 'EntertainmentApplication',
      operatingSystem: 'All',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://backpocketmysteries.com/en' },
        { '@type': 'ListItem', position: 2, name: 'Free Hosting Tools', item: 'https://backpocketmysteries.com/en/tools' },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Party Icebreaker Deck',
          item: 'https://backpocketmysteries.com/en/tools/party-icebreaker-generator',
        },
      ],
    },
  ];

  return (
    <div className="bg-slate-50/70 min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="bg-white border-b border-slate-100 py-3">
        <div className="container mx-auto px-6 flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <Link href={`/${locale}`} className="hover:text-brand-pink">Home</Link>
          <span>/</span>
          <Link href={`/${locale}/tools`} className="hover:text-brand-pink">Free Hosting Tools</Link>
          <span>/</span>
          <span className="text-brand-dark">Holiday &amp; Dinner Party Icebreaker Deck</span>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10 lg:py-14 space-y-10">
        <div className="max-w-4xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            <span>🃏</span>
            <span>Free Interactive Table Deck • Clean (SFW), Mild &amp; Spicy</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-[0.95]">
            Holiday &amp; Dinner Party{' '}
            <span className="text-brand-pink italic">Icebreaker Deck</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-semibold leading-relaxed max-w-3xl">
            Kill awkward small talk in 5 seconds flat. Filter by Christmas, Office (100% SFW), Family Boxing Day, or New Year’s Eve—then pick Clean, Mild, or Spicy prompts for your dinner table.
          </p>
        </div>

        <PartyIcebreakerClient locale={locale} />
      </div>
    </div>
  );
}
