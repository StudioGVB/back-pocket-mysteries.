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
    'Free Party Invitation Maker & Visual Card Studio (Dinner, Christmas, NYE & Murder Mystery) | Back Pocket Mysteries';
  const description =
    'Design trendy, editorial party invitations in 10 seconds—Thermal Bar Receipt, Soho Oxblood Supper Club, Butter Yellow & Cobalt, Tabloid Front Page, Swiss Club Flyer, 35mm Film Poster & Vintage Ticket. Export PNG, Print PDF, or .ics Calendar free.';

  const dynamicOgUrl = `/api/og?${new URLSearchParams({
    title: 'Free Party Invitation',
    highlight: 'Visual Card Studio',
    badge: '7 DESIGNER TEMPLATES • PNG, PRINT PDF & CALENDAR .ICS EXPORT',
    subtitle:
      'Create dinner party, Christmas, NYE, birthday & murder mystery invites live in seconds—no sign-up needed.',
    chip: '100% Free Invite Studio',
  }).toString()}`;

  return {
    title,
    description,
    keywords: [
      'free dinner party invitation maker',
      'free christmas party invitation template',
      'new years eve party invitation maker free',
      'murder mystery party invitation template free',
      'digital party invite card maker',
      'birthday dinner party invitation generator',
      'office christmas party invite template',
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
      name: 'Back Pocket Free Party Invitation Maker & Visual Studio',
      description:
        'Free live visual party invitation studio with 7 designer templates, high-res PNG & Story downloads, .ics calendar invites, print PDFs, and ready-to-send text & email wording.',
      url: `https://backpocketmysteries.com/${locale}/tools/party-invitation-generator`,
      applicationCategory: 'DesignApplication',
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
          name: 'Free Party Invitation Studio',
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

      <div className="bg-white border-b border-slate-100 py-3 print:hidden">
        <div className="container mx-auto px-6 flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <Link href={`/${locale}`} className="hover:text-brand-pink">Home</Link>
          <span>/</span>
          <Link href={`/${locale}/tools`} className="hover:text-brand-pink">Free Hosting Tools</Link>
          <span>/</span>
          <span className="text-brand-dark">Free Party Invitation Studio</span>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10 lg:py-14 space-y-10">
        <div className="max-w-4xl space-y-3 print:hidden">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            <span>💌</span>
            <span>7 Visual Styles • Download PNG, Print PDF, .ics Calendar &amp; Text</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-[0.95]">
            Free Party{' '}
            <span className="text-brand-pink italic">Invitation Studio</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-semibold leading-relaxed max-w-3xl">
            Enter your party details once, flip through 7 trendy editorial templates live (Thermal Bar Receipt, Soho Oxblood Supper Club, Butter Yellow &amp; Cobalt, Tabloid Front Page, Swiss Club Flyer, 35mm Film Poster &amp; Vintage Ticket), upload your own photo, and export as a high-res PNG, Print PDF, or Calendar `.ics` file—100% free.
          </p>
        </div>

        <PartyInviteGeneratorClient locale={locale} />
      </div>
    </div>
  );
}
