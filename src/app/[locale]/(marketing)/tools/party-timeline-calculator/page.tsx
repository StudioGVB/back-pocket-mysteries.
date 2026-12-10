import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import PartyCalculatorClient from '@/components/tools/PartyCalculatorClient';
import { getLivePricingServer } from '@/lib/live-pricing';

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await props.params;
  const canonicalUrl = `https://backpocketmysteries.com/${locale}/tools/party-timeline-calculator`;
  const title =
    'Free Dinner Party & Murder Mystery Calculator (Food, Booze, Oven Timeline & Cost Split) | Back Pocket Mysteries';
  const description =
    'Calculate exact food portions, booze quantities, panic-proof oven & prep timelines (with errand buffers!), theme-matched menus, and per-person payback splits for 4–24 guests.';

  const dynamicOgUrl = `/api/og?${new URLSearchParams({
    title: 'Dinner Party & Mystery',
    highlight: 'Food, Booze & Timeline Calculator',
    badge: 'FREE INTERACTIVE HOST TOOL • OVEN TIMINGS • PER-HEAD SPLIT',
    subtitle:
      'Dial in appetite, drunk level & start time for instant theme menus, errand buffers & WhatsApp payback splits.',
    chip: '100% Free Host Tool',
  }).toString()}`;

  return {
    title,
    description,
    keywords: [
      'dinner party timeline calculator',
      'party food and drink calculator',
      'how much alcohol for dinner party calculator',
      'murder mystery party schedule planner',
      'christmas dinner oven timeline calculator',
      'new years eve party schedule and booze calculator',
      'dinner party cost split per person calculator',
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

export default async function PartyTimelineCalculatorPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const [{ locale }, livePricing] = await Promise.all([
    props.params,
    getLivePricingServer(),
  ]);

  const CALCULATOR_FAQS = [
    {
      question: 'How much alcohol should I buy for a murder mystery dinner party?',
      answer:
        'For a standard 3-hour dinner party buzz, plan ~4 drinks per guest (roughly 0.8 bottles of wine/prosecco per person, or a mix of 2 welcome cocktails + half a bottle of wine each). If your crew is aiming for a late New Year’s Eve or Friendsmas session, bump up to 6–8 drinks per person and always grab 0.5 kg of ice per guest.',
    },
    {
      question: 'How do I time dinner so I’m not stuck in the kitchen during the mystery?',
      answer:
        'Pick a resting-friendly main (like Glazed Roast Ham, Beef Bourguignon, or Baked Lasagne) that comes out of the oven 20–30 minutes before serving. Always lock in a 45-minute panic buffer for unexpected errands plus a 35-minute no-cooking Host Get-Ready window right before doors open.',
    },
    {
      question: 'How do I split dinner party & murder mystery costs with friends politely?',
      answer:
        `Use our Per-Head Split calculator above to combine food, booze, decor, and the one-time £${livePricing.gbp.basic}–£${livePricing.gbp.grand} Back Pocket Mystery pack, then tap “WhatsApp Split” to send a friendly, transparent menu & cost-per-person message ahead of the night.`,
    },
  ];

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Back Pocket Dinner Party & Murder Mystery Host Calculator',
      description:
        'Free interactive calculator for dinner party food & alcohol quantities, backward-engineered oven timelines with host prep buffers, theme-matched menus, and per-person payback splits.',
      url: `https://backpocketmysteries.com/${locale}/tools/party-timeline-calculator`,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'All',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'GBP',
      },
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
          name: 'Party Timeline & Cost Split Calculator',
          item: 'https://backpocketmysteries.com/en/tools/party-timeline-calculator',
        },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: CALCULATOR_FAQS.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    },
  ];

  return (
    <div className="bg-slate-50/70 min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb */}
      <div className="bg-white border-b border-slate-100 py-3 print:hidden">
        <div className="container mx-auto px-6 flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <Link href={`/${locale}`} className="hover:text-brand-pink transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href={`/${locale}/tools`} className="hover:text-brand-pink transition-colors">
            Free Hosting Tools
          </Link>
          <span>/</span>
          <span className="text-brand-dark">Party Timeline, Booze &amp; Cost Split Calculator</span>
        </div>
      </div>

      {/* Hero + Calculator */}
      <div className="container mx-auto px-4 sm:px-6 max-w-7xl py-10 lg:py-14 space-y-10">
        <div className="max-w-4xl space-y-3 print:mb-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-pink/10 border border-brand-pink/20 text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            <span>🍽️</span>
            <span>Free Interactive Host Tool • Built-In Errand Buffer &amp; Payback Split</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-brand-dark uppercase tracking-tighter leading-[0.95]">
            Dinner Party &amp; Murder Mystery{' '}
            <span className="text-brand-pink italic">Host Calculator</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 font-semibold leading-relaxed max-w-3xl">
            Tell us how many friends are coming (and how many they <em>actually</em> eat like), dial in how wild the drinks should get, and pick your mystery theme—we’ll generate your matched menu, exact oven timings, panic-proof errand buffer, shopping list, and per-head payback split.
          </p>
        </div>

        <PartyCalculatorClient locale={locale} />

        {/* SEO Hosting Guide & FAQs Below The Fold */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-8 sm:p-12 space-y-8 print:hidden">
          <div className="max-w-3xl space-y-3">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Panic-Proof Hosting Playbook
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-brand-dark uppercase tracking-tight">
              Why Most Dinner Party Hosts Burn Out Before Round 1
            </h2>
            <p className="text-sm text-slate-600 font-medium leading-relaxed">
              The #1 hosting mistake isn’t picking the wrong recipe—it’s scheduling your roast to finish at the exact minute guests ring the doorbell, leaving zero time for forgotten ice runs, changing into your outfit, or pouring yourself a glass of wine. Our calculator automatically locks in a <strong>45-minute unexpected errand buffer</strong> plus a <strong>35-minute strictly no-cooking Host Get-Ready window</strong> before doors open.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {CALCULATOR_FAQS.map((faq) => (
              <div key={faq.question} className="p-6 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <h3 className="text-sm font-black text-brand-dark leading-snug">{faq.question}</h3>
                <p className="text-xs text-slate-600 font-medium leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-3 text-xs font-black uppercase tracking-wider">
              <Link href={`/${locale}/tools/party-invitation-generator`} className="text-brand-pink hover:underline">
                💌 Next: Generate WhatsApp Invites →
              </Link>
              <Link href={`/${locale}/tools/party-icebreaker-generator`} className="text-slate-700 hover:text-brand-pink">
                🃏 Holiday Icebreaker Deck →
              </Link>
            </div>
            <Link
              href={`/${locale}/themes/christmas-nightmare`}
              className="px-6 py-3 rounded-full bg-brand-dark hover:bg-brand-pink text-white text-xs font-black uppercase tracking-widest transition-all"
            >
              🎄 Browse Christmas Nightmare →
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
