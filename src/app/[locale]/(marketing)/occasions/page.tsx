import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { OCCASION_SEO_PAGES } from '@/data/occasion-seo-pages';
import { Locale } from '@/lib/i18n-config';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const canonicalUrl = `https://backpocketmysteries.com/${locale}/occasions`;
  const title =
    'Murder Mystery Party Games by Occasion & Group Size (Christmas, NYE, Birthdays & 4–16 Players) | Back Pocket Mysteries';
  const description =
    'Browse custom, 100% online murder mystery party games for every occasion—Christmas, Last-Minute Holiday Parties, New Year’s Eve, Office Xmas Socials (SFW), Hen Dos, Birthdays, and 4 to 16+ players.';

  return {
    title,
    description,
    keywords: [
      'murder mystery party games by occasion',
      'christmas murder mystery party games',
      'last minute christmas party games for adults',
      'new years eve murder mystery party game',
      'office christmas party murder mystery',
      'hen party murder mystery game',
      'birthday murder mystery party',
      'murder mystery game for 6 8 10 12 16 players',
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: 'Back Pocket Mysteries',
      type: 'website',
      images: [{ url: '/og-image.png', width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.png'],
    },
  };
}

const HOLIDAY_SLUGS = new Set([
  'christmas-murder-mystery-party-games',
  'last-minute-christmas-party-games',
  'new-years-eve-murder-mystery-party-games',
  'office-christmas-party-murder-mystery-games',
  'friendsmas-murder-mystery-party-games',
  'family-christmas-boxing-day-murder-mystery-game',
  'christmas-experience-gift-murder-mystery',
]);

const GROUP_SIZE_SLUGS = new Set([
  'small-group-murder-mystery-games-4-6-8-players',
  'murder-mystery-game-for-6-players',
  'murder-mystery-game-for-8-players',
  'murder-mystery-game-for-10-players',
  'murder-mystery-game-for-12-to-16-players',
]);

export default async function OccasionsHubPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;

  const holidayPages = OCCASION_SEO_PAGES.filter((p) => HOLIDAY_SLUGS.has(p.slug));
  const groupSizePages = OCCASION_SEO_PAGES.filter((p) => GROUP_SIZE_SLUGS.has(p.slug));
  const celebrationPages = OCCASION_SEO_PAGES.filter(
    (p) => !HOLIDAY_SLUGS.has(p.slug) && !GROUP_SIZE_SLUGS.has(p.slug)
  );

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://backpocketmysteries.com/en',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Occasions & Group Sizes',
        item: 'https://backpocketmysteries.com/en/occasions',
      },
    ],
  };

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Murder Mystery Party Games by Occasion & Group Size',
    description:
      'Custom, 100% online murder mystery party games for Christmas, New Year’s Eve, Office Parties, Birthdays, Hen Dos, and 4 to 16+ players.',
    url: 'https://backpocketmysteries.com/en/occasions',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: OCCASION_SEO_PAGES.map((occ, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: `${occ.title} ${occ.titleHighlight}`,
        url: `https://backpocketmysteries.com/en/occasions/${occ.slug}`,
      })),
    },
  };

  const renderGrid = (items: typeof OCCASION_SEO_PAGES) => (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {items.map((occ) => (
        <Link
          key={occ.slug}
          href={`/${locale}/occasions/${occ.slug}`}
          className="group bg-white rounded-3xl p-7 border border-gray-100 shadow-sm hover:shadow-xl hover:border-brand-pink/30 transition-all flex flex-col justify-between gap-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-3xl">{occ.emoji}</span>
              <span className="px-3 py-1 rounded-full bg-slate-50 border border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-500">
                {occ.groupSizeLabel.split('(')[0].trim()}
              </span>
            </div>
            <h3 className="text-xl font-black text-brand-dark uppercase tracking-tight leading-tight group-hover:text-brand-pink transition-colors">
              {occ.title} <span className="text-brand-pink italic">{occ.titleHighlight}</span>
            </h3>
            <p className="text-sm text-gray-600 font-medium leading-relaxed line-clamp-3">
              {occ.subtitle}
            </p>
          </div>
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-black uppercase tracking-widest text-brand-dark group-hover:text-brand-pink transition-colors">
            <span>View Party Guide</span>
            <span>→</span>
          </div>
        </Link>
      ))}
    </div>
  );

  return (
    <div className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />

      {/* Breadcrumb Bar */}
      <div className="bg-slate-50 border-b border-gray-100 py-3">
        <div className="container mx-auto px-6 flex items-center gap-2 text-[11px] font-bold text-gray-400">
          <Link href={`/${locale}`} className="hover:text-brand-pink transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="text-brand-dark">Occasions &amp; Group Sizes</span>
        </div>
      </div>

      {/* Hero */}
      <section className="py-16 lg:py-24 bg-gradient-to-b from-slate-50 to-white border-b border-gray-100">
        <div className="container mx-auto px-6 max-w-5xl text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-2 text-[10px] font-black tracking-[0.2em] uppercase text-brand-pink bg-brand-pink/10 rounded-full border border-brand-pink/20">
            <span>🎄</span>
            <span>Christmas, NYE, Birthdays, Corporate &amp; 4–16+ Players</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black text-brand-dark tracking-tighter uppercase leading-[0.95]">
            Murder Mystery Parties For{' '}
            <span className="text-brand-pink italic">Every Occasion</span>
          </h1>
          <p className="text-lg text-gray-600 font-semibold max-w-2xl mx-auto leading-relaxed">
            Whether you’re hosting a last-minute Christmas Eve dinner, an HR-safe office party, a New Year’s Eve countdown, or a 6-to-16 player birthday—every pack is personalised around your real guests in ~20 minutes with zero printing.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/${locale}/themes/christmas-nightmare`}
              className="px-7 py-4 bg-brand-pink text-white rounded-full font-black uppercase tracking-widest text-xs hover:bg-brand-dark transition-all shadow-lg"
            >
              🎄 Explore Christmas Nightmare
            </Link>
            <Link
              href={`/${locale}/themes`}
              className="px-7 py-4 bg-brand-dark text-white rounded-full font-black uppercase tracking-widest text-xs hover:bg-brand-pink transition-all shadow-lg"
            >
              Browse All Themes →
            </Link>
          </div>
        </div>
      </section>

      {/* Sections */}
      <div className="container mx-auto px-6 py-16 lg:py-24 space-y-20 max-w-7xl">
        <section className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                Peak Holiday Season
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-brand-dark uppercase tracking-tight mt-1">
                🎄 Christmas &amp; New Year’s Eve Parties
              </h2>
            </div>
            <Link
              href={`/${locale}/free-murder-mystery-game`}
              className="text-xs font-black uppercase tracking-widest text-brand-pink hover:underline"
            >
              🎁 Claim Free 6-Player VIP Giveaway →
            </Link>
          </div>
          {renderGrid(holidayPages)}
        </section>

        <section className="space-y-8">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Tailored For Every Crowd
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-brand-dark uppercase tracking-tight mt-1">
              🎉 Parties, Celebrations &amp; Remote Teams
            </h2>
          </div>
          {renderGrid(celebrationPages)}
        </section>

        <section className="space-y-8">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              4 to 16 Core Suspects + Free Extra Detectives
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-brand-dark uppercase tracking-tight mt-1">
              👥 Shop By Group Size
            </h2>
          </div>
          {renderGrid(groupSizePages)}
        </section>
      </div>
    </div>
  );
}
