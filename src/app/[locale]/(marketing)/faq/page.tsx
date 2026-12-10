import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { getDictionary } from '@/lib/get-dictionary';
import { Locale } from '@/lib/i18n-config';
import JsonLd from '@/components/marketing/JsonLd';
import FAQSearch from '@/components/marketing/FAQSearch';
import { faqsData } from '@/data/faqs';
import { getLivePricingServer } from '@/lib/live-pricing';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const params = await props.params;
  const locale = params.locale;
  const dict = await getDictionary(locale as Locale);
  
  const title = `Murder Mystery Hosting FAQ | Back Pocket Mysteries`;
  const description = dict.faqPage?.seoDescription || "Frequently Asked Questions about our custom murder mystery parties.";
  const canonicalUrl = `https://backpocketmysteries.com/en/faq`;

  return {
    title,
    description,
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

export default async function FAQPage(props: {
  params: Promise<{ locale: string }>;
}) {
  const [{ locale }, livePricing] = await Promise.all([
    props.params,
    getLivePricingServer(),
  ]);
  const dict = await getDictionary(locale as Locale);

  const liveFaqs = faqsData.map((faq) => {
    if (faq.a.includes('£15 / $19')) {
      return {
        ...faq,
        a: `We charge a one-time pack price per event based on the mystery's character cast bracket: Basic (up to 6 characters • 3 rounds — £${livePricing.gbp.basic} / $${livePricing.regional.USD?.basic ?? 19}), Premium (up to 10 characters • 4 rounds — £${livePricing.gbp.premium} / $${livePricing.regional.USD?.premium ?? 25}), or Grand (up to 16 characters • 5 rounds — £${livePricing.gbp.grand} / $${livePricing.regional.USD?.grand ?? 33}). There are zero per-player add-on fees and no subscriptions required.`,
      };
    }
    return faq;
  });

  const jsonLdData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": liveFaqs.map((faq) => ({
      "@type": "Question",
      "name": faq.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.a
      }
    }))
  };

  return (
    <div className="bg-white min-h-screen">
      <JsonLd data={jsonLdData} />
      
      {/* Header section */}
      <div className="relative pt-16 pb-20 lg:pt-24 lg:pb-32 overflow-hidden bg-brand-dark">
        <div className="absolute inset-0 opacity-20 pointer-events-none bg-[url('/noise.png')] mix-blend-overlay"></div>
        <div className="container mx-auto px-6 relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 mb-8 text-[11px] font-black tracking-[0.2em] uppercase text-brand-pink bg-brand-pink/10 rounded-full border border-brand-pink/20">
              {dict.common.faq}
            </div>
            <h1 className="text-5xl lg:text-7xl font-black text-white mb-8 tracking-tighter uppercase leading-[0.9]">
              {dict.faqPage?.title ? dict.faqPage.title.replace('Questions.', '') : 'Frequently Asked '} <br className="hidden md:block" />
              <span className="text-brand-pink italic">Questions.</span>
            </h1>
            <p className="text-lg lg:text-xl text-gray-400 font-bold max-w-2xl mx-auto text-center">
              {dict.faqPage?.subtitle || 'Everything you need to know about hosting.'}
            </p>
          </div>
        </div>
      </div>

      {/* FAQ content */}
      <div className="container mx-auto px-6 py-16 lg:py-24">
        <div className="max-w-5xl mx-auto">
          
          <FAQSearch faqs={liveFaqs} />

          {/* Still Have Questions / Support Ticket Callout */}
          <div className="mt-20 p-10 lg:p-14 rounded-[2.5rem] bg-brand-dark text-white border-2 border-brand-pink/30 relative overflow-hidden">
            <div className="max-w-3xl mx-auto text-center relative z-10">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 mb-4 text-[10px] font-black tracking-[0.2em] uppercase text-brand-pink bg-brand-pink/15 rounded-full border border-brand-pink/30">
                Support Desk • 48h Response Guarantee
              </div>
              <h2 className="text-2xl lg:text-4xl font-black text-white mb-4 uppercase tracking-tight">
                Still can&apos;t find your <span className="text-brand-pink italic">answer?</span>
              </h2>
              <p className="text-gray-300 font-medium text-base lg:text-lg mb-8">
                Send us a message on our Contact page, raise a ticket inside your Host Support Portal, or email us at{' '}
                <a href="mailto:hello@backpocketgames.com" className="text-brand-pink font-bold underline">
                  hello@backpocketgames.com
                </a>
                . We respond to all inquiries within 48 hours.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  href={`/${locale}/contact`}
                  className="px-8 py-4 bg-brand-pink text-white rounded-full font-black uppercase tracking-[0.15em] text-xs hover:bg-white hover:text-brand-dark transition-all shadow-xl"
                >
                  Contact Support
                </Link>
                <a
                  href="mailto:hello@backpocketgames.com"
                  className="px-8 py-4 bg-white/10 text-white border border-white/20 rounded-full font-black uppercase tracking-[0.15em] text-xs hover:border-brand-pink hover:text-brand-pink transition-all"
                >
                  Email hello@backpocketgames.com
                </a>
              </div>
            </div>
          </div>

          {/* CTA Section */}
          <div className="mt-16 text-center p-12 lg:p-16 rounded-[3rem] bg-gray-50 border-2 border-gray-100 relative overflow-hidden group">
            <div className="absolute inset-0 bg-brand-pink/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
            <h2 className="text-3xl lg:text-5xl font-black text-brand-dark mb-6 uppercase tracking-tight relative z-10">
              Ready to <span className="text-brand-pink italic">host?</span>
            </h2>
            <p className="text-gray-500 font-bold text-lg max-w-xl mx-auto mb-10 relative z-10">
              Your party is happening either way. Let&apos;s make it one they actually remember.
            </p>
            <Link href={`/${locale}/themes`} className="relative z-10 inline-block px-12 py-5 bg-brand-pink text-white rounded-full font-black uppercase tracking-[0.2em] text-sm hover:bg-brand-dark transition-all shadow-2xl hover:translate-y-[-4px] active:scale-95">
              {dict.common.browseThemes}
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}
