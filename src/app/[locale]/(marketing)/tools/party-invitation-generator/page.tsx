import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import PartyInviteGeneratorClient from '@/components/tools/PartyInviteGeneratorClient';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const canonicalUrl = `https://backpocketmysteries.com/${locale}/tools/party-invitation-generator`;
  const title =
    'Free Murder Mystery & Dinner Party Invitation Wording + WhatsApp Card Generator | Back Pocket Mysteries';
  const description =
    'Generate ready-to-send WhatsApp group chat invites, 24-hour reminders, formal email wording, and a downloadable 1080×1350 branded digital invite card for Christmas, NYE, Office & Murder Mystery parties.';

  const dynamicOgUrl = `/api/og?${new URLSearchParams({
    title: 'Party Invite Wording &',
    highlight: 'WhatsApp Card Generator',
    badge: 'FREE HOST TOOL • WHATSAPP TEXT • DOWNLOADABLE PNG CARD',
    subtitle:
      'Generate dramatic, hilarious, or work-safe murder mystery & holiday dinner invites in 10 seconds.',
    chip: '100% Free Host Tool',
  }).toString()}`;

  return {
    title,
    description,
    keywords: [
      'murder mystery party invitation wording',
      'christmas dinner party invitation text',
      'whatsapp party invite generator',
      'new years eve party invite wording',
      'office christmas party invitation template',
      'funny dinner party invite message',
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

export default async function PartyInvitationGeneratorPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Back Pocket Party Invitation & WhatsApp Card Generator',
      description:
        'Free generator for murder mystery and holiday dinner party WhatsApp invite texts, 24-hour reminders, and downloadable digital invitation cards.',
      url: `https://backpocketmysteries.com/${locale}/tools/party-invitation-generator`,
      applicationCategory: 'LifestyleApplication',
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
          name: 'Party Invitation Generator',
          item: 'https://backpocketmysteries.com/en/tools/party-invitation-generator',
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
          <span className="text-brand-dark">Party Invitation &amp; WhatsApp Card Generator</span>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10 lg:py-14 space-y-10">
        <div className="max-w-4xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            <span>💌</span>
            <span>Free Host Tool • WhatsApp Copy + 1080×1350 Invite Card</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-[0.95]">
            Murder Mystery &amp; Party{' '}
            <span className="text-brand-pink italic">Invitation Generator</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-semibold leading-relaxed max-w-3xl">
            Stop staring at a blank WhatsApp chat. Enter your date, dress code, and BYOB notes to instantly generate festive, hilarious, noir, or work-safe invite wording, a 24-hour reminder text, and a downloadable digital invite card.
          </p>
        </div>

        <PartyInviteGeneratorClient locale={locale} />
      </div>
    </div>
  );
}
