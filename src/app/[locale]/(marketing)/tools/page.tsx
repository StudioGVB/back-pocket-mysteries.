import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const canonicalUrl = `https://backpocketmysteries.com/${locale}/tools`;
  const title =
    'Free Murder Mystery & Dinner Party Hosting Tools (Calculators, Invites & Icebreakers) | Back Pocket Mysteries';
  const description =
    'Plan a stress-free Christmas, New Year’s Eve, or dinner party with our 100% free interactive host tools: Food, Booze & Oven Timeline Calculator (with per-head payback split), WhatsApp Invite Generator, and Holiday Icebreaker Deck.';

  const dynamicOgUrl = `/api/og?${new URLSearchParams({
    title: 'Free Dinner Party &',
    highlight: 'Murder Mystery Host Tools',
    badge: '100% FREE INTERACTIVE TOOLKIT • ZERO SIGN-UP REQUIRED',
    subtitle:
      'Food, booze & oven timeline calculator with payback split, WhatsApp invite cards & holiday icebreaker deck.',
    chip: '3 Free Interactive Tools',
  }).toString()}`;

  return {
    title,
    description,
    keywords: [
      'free dinner party planning tools',
      'murder mystery party calculator',
      'dinner party food and alcohol calculator',
      'whatsapp party invite generator',
      'christmas dinner party icebreaker questions',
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

const FREE_TOOLS = [
  {
    slug: 'party-timeline-calculator',
    emoji: '🍽️',
    badge: 'Most Popular • Oven + Booze + Split',
    title: 'Dinner Party & Mystery Host Calculator',
    description:
      'Dial in how many friends are coming vs. how many they actually eat like, pick your drunk level, and get a theme-matched menu, backward-engineered oven timeline (with a 45-min errand buffer & host get-ready window!), shopping list, and per-head WhatsApp payback split.',
    cta: 'Open Host Calculator →',
  },
  {
    slug: 'party-invitation-generator',
    emoji: '💌',
    badge: '6 Editorial Styles • PNG, Print & .ics',
    title: 'Free Party Invitation Studio',
    description:
      'Enter your details once and switch live between 6 on-brand Back Pocket editorial templates—Case Evidence Receipt, Christmas Manor Supper Club, Gazette Tabloid, Swiss Noir & Hot Pink Flyer, 35mm Evidence Film Poster & Suspect Admit-One Ticket.',
    cta: 'Open Invite Studio →',
  },
  {
    slug: 'party-icebreaker-generator',
    emoji: '🃏',
    badge: 'Clean (SFW), Mild & Spicy Filters',
    title: 'Holiday & Dinner Party Icebreaker Deck',
    description:
      'Kill awkward small talk in 5 seconds flat. Tap through funny “Who’s Most Likely To” and whodunnit table prompts tailored for Christmas, Office socials (100% SFW), Family Boxing Day, and New Year’s Eve.',
    cta: 'Open Icebreaker Deck →',
  },
];

export default async function FreeToolsHubPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Free Murder Mystery & Dinner Party Hosting Tools',
      url: `https://backpocketmysteries.com/${locale}/tools`,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: FREE_TOOLS.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: t.title,
          url: `https://backpocketmysteries.com/${locale}/tools/${t.slug}`,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://backpocketmysteries.com/en' },
        { '@type': 'ListItem', position: 2, name: 'Free Hosting Tools', item: 'https://backpocketmysteries.com/en/tools' },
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
          <span className="text-brand-dark">Free Hosting Tools</span>
        </div>
      </div>

      <section className="py-14 lg:py-20 bg-white border-b border-slate-100">
        <div className="container mx-auto px-6 max-w-5xl text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            <span>🧰</span>
            <span>100% Free Interactive Toolkit For Dinner &amp; Holiday Hosts</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-[0.95]">
            Free Party <span className="text-brand-pink italic">Hosting Tools</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-semibold max-w-2xl mx-auto leading-relaxed">
            Built for hosts who want a legendary Christmas dinner, New Year’s Eve bash, or murder mystery night without losing their mind in the kitchen.
          </p>
        </div>
      </section>

      <div className="container mx-auto px-6 max-w-6xl py-14 lg:py-20">
        <div className="grid md:grid-cols-3 gap-7">
          {FREE_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              href={`/${locale}/tools/${tool.slug}`}
              className="group bg-white rounded-3xl border-2 border-slate-100 hover:border-brand-pink p-7 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-4xl">{tool.emoji}</span>
                  <span className="px-3 py-1 rounded-full bg-pink-50 text-brand-pink text-[10px] font-black uppercase tracking-wider">
                    {tool.badge}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-brand-dark uppercase tracking-tight leading-tight group-hover:text-brand-pink transition-colors">
                  {tool.title}
                </h2>
                <p className="text-sm text-slate-600 font-medium leading-relaxed">
                  {tool.description}
                </p>
              </div>
              <span className="w-full py-3.5 px-4 rounded-xl bg-brand-dark group-hover:bg-brand-pink text-white text-center text-xs font-black uppercase tracking-widest transition-all">
                {tool.cta}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
