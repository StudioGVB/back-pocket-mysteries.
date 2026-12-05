// @ts-nocheck
import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { getDictionary } from '@/lib/get-dictionary';
import { Locale } from '@/lib/i18n-config';
import CurrencySwitcher from '@/components/marketing/CurrencySwitcher';
import MobileNav from '@/components/marketing/MobileNav';
import GlobalSpotlight from '@/components/marketing/GlobalSpotlight';
import FooterMarketingForm from '@/components/marketing/FooterMarketingForm';
import First50WaitlistBanner from '@/components/marketing/First50WaitlistBanner';
import CopyrightYear from '@/components/marketing/CopyrightYear';

export const metadata: Metadata = {
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

export default async function MarketingLayout(props: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const params = await props.params;
  const locale = params.locale;
  const dict = await getDictionary(locale as Locale);

  // Currency is now managed entirely client-side

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Suspense fallback={null}>
        <GlobalSpotlight />
      </Suspense>
      <Suspense fallback={null}>
        <First50WaitlistBanner />
      </Suspense>
      <header className="border-b border-gray-100 bg-white/80 backdrop-blur-xl sticky top-0 z-50 transition-all duration-300 py-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 xl:gap-8">
          <Link href={`/${locale}`} className="group flex items-center shrink-0">
            <Image 
              src="/logo-horizontal.png" 
              alt="Back Pocket Mysteries" 
              width={240} 
              height={40} 
              className="h-9 xl:h-10 w-auto object-contain group-hover:scale-105 transition-all duration-300 origin-left"
              priority
            />
          </Link>
          
          <nav className="hidden lg:flex items-center gap-4 xl:gap-6 text-[11px] xl:text-xs font-black uppercase tracking-[0.12em] xl:tracking-[0.15em] text-brand-dark/60 whitespace-nowrap">
            <Link href={`/${locale}/how-it-works`} className="hover:text-brand-pink transition-all whitespace-nowrap">{dict.common.howItWorks}</Link>
            <Link href={`/${locale}/themes`} className="hover:text-brand-pink transition-all whitespace-nowrap">{dict.common.themes}</Link>
            <Link href={`/${locale}/pricing`} className="hover:text-brand-pink transition-all whitespace-nowrap">{dict.common.pricing}</Link>
            <Link href={`/${locale}/gift`} className="text-brand-pink hover:text-brand-dark transition-all whitespace-nowrap">🎁 Gift</Link>
            <Link href={`/${locale}/faq`} className="hover:text-brand-pink transition-all whitespace-nowrap">{dict.common.faq}</Link>
            <Link href={`/${locale}/contact`} className="hover:text-brand-pink transition-all whitespace-nowrap">{dict.common.contact}</Link>
            <Link
              href={`/${locale}/free-murder-mystery-game`}
              className="px-3.5 py-1.5 rounded-full bg-brand-pink/10 text-brand-pink border border-brand-pink/25 hover:bg-brand-pink hover:text-white transition-all text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0"
            >
              🎁 Free Giveaway
            </Link>
          </nav>
          
          <Suspense fallback={<div className="h-11 w-44 bg-slate-100 rounded-full animate-pulse"></div>}>
            <div className="hidden lg:flex gap-3 xl:gap-4 items-center shrink-0 whitespace-nowrap">
              <div className="flex gap-2 items-center shrink-0">
                <CurrencySwitcher />
              </div>

              <Link href={`/${locale}/login`} className="text-[11px] xl:text-xs font-black uppercase tracking-widest text-brand-dark/60 hover:text-brand-pink px-2.5 xl:px-3 py-2 transition-colors whitespace-nowrap">
                {dict.common.login}
              </Link>
              <Link href={`/${locale}/login`} className="px-5 xl:px-7 py-3 xl:py-3.5 bg-brand-pink text-white rounded-full text-[11px] xl:text-xs font-black uppercase tracking-widest hover:bg-brand-dark transition-all duration-300 shadow-xl shadow-brand-pink/10 hover:shadow-brand-pink/20 hover:translate-y-[-2px] active:scale-95 whitespace-nowrap shrink-0">
                {dict.common.getStarted}
              </Link>
            </div>
            
            <MobileNav locale={locale as Locale} dict={dict} />
          </Suspense>
        </div>
      </header>
      
      <main className="flex-grow">{props.children}</main>
      
      <footer className="bg-brand-dark text-white py-24">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-16 mb-20">
            <div className="col-span-1 md:col-span-1 lg:col-span-1">
              <Link href={`/${locale}`} className="flex items-center mb-8 hover:opacity-90 transition-opacity">
                <Image 
                  src="/logo-horizontal-white.png" 
                  alt="Back Pocket Mysteries" 
                  width={200} 
                  height={40} 
                  className="h-10 w-auto object-contain"
                />
              </Link>
              <p className="text-gray-400 leading-relaxed mb-8 font-medium">
                {dict.common.footer.desc}
              </p>
            </div>
            
            <div>
              <h4 className="font-black text-white mb-8 uppercase tracking-[0.2em] text-[10px]">{dict.common.product}</h4>
              <ul className="space-y-4 text-sm font-bold text-gray-400">
                <li><Link href={`/${locale}/gift`} className="text-brand-pink hover:text-white transition-colors">🎁 Gift a Murder Mystery</Link></li>
                <li><Link href={`/${locale}/gift/claim`} className="text-white/90 hover:text-brand-pink transition-colors">🎟️ Claim a Gift Code</Link></li>
                <li><Link href={`/${locale}/custom-murder-mystery`} className="text-brand-pink hover:text-white transition-colors">Custom Murder Mystery</Link></li>
                <li><Link href={`/${locale}/play-online`} className="text-sky-400 hover:text-white transition-colors">🌍 Play Online (Zoom &amp; FaceTime)</Link></li>
                <li><Link href={`/${locale}/free-murder-mystery-game`} className="text-white hover:text-brand-pink transition-colors">🎁 Free Murder Mystery Game</Link></li>
                <li><Link href={`/${locale}/themes`} className="hover:text-brand-pink transition-colors">{dict.common.themes}</Link></li>
                <li><Link href={`/${locale}/how-it-works`} className="hover:text-brand-pink transition-colors">{dict.common.howItWorks}</Link></li>
                <li><Link href={`/${locale}/pricing`} className="hover:text-brand-pink transition-colors">{dict.common.pricing}</Link></li>
                <li><Link href={`/${locale}/tools/party-timeline-calculator`} className="text-emerald-400 hover:text-white transition-colors">🍽️ Free Party &amp; Cost Calculator</Link></li>
                <li><Link href={`/${locale}/tools/party-invitation-generator`} className="hover:text-brand-pink transition-colors">💌 Free Party Invitation Studio</Link></li>
                <li><Link href={`/${locale}/tools/party-icebreaker-generator`} className="hover:text-brand-pink transition-colors">🃏 Free Holiday Icebreaker Deck</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-black text-white mb-8 uppercase tracking-[0.2em] text-[10px]">By Player Count &amp; Company</h4>
              <ul className="space-y-3.5 text-sm font-bold text-gray-400">
                <li><Link href={`/${locale}/occasions/murder-mystery-game-for-6-players`} className="hover:text-brand-pink transition-colors">6-Player Murder Mystery</Link></li>
                <li><Link href={`/${locale}/occasions/murder-mystery-game-for-8-players`} className="hover:text-brand-pink transition-colors">8-Player Murder Mystery</Link></li>
                <li><Link href={`/${locale}/occasions/murder-mystery-game-for-10-players`} className="hover:text-brand-pink transition-colors">10-Player Murder Mystery</Link></li>
                <li><Link href={`/${locale}/occasions/murder-mystery-game-for-12-to-16-players`} className="hover:text-brand-pink transition-colors">Large Groups (12–16 Players)</Link></li>
                <li><Link href={`/${locale}/occasions/small-group-murder-mystery-games-4-6-8-players`} className="hover:text-brand-pink transition-colors">Small Groups (4–8 Players)</Link></li>
                <li><Link href={`/${locale}/blog`} className="hover:text-brand-pink transition-colors">{dict.common.blog}</Link></li>
                <li><Link href={`/${locale}/faq`} className="hover:text-brand-pink transition-colors">{dict.common.faq}</Link></li>
                <li><Link href={`/${locale}/contact`} className="hover:text-brand-pink transition-colors">{dict.common.contact}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="font-black text-white mb-8 uppercase tracking-[0.2em] text-[10px]">Occasions &amp; Compare</h4>
              <ul className="space-y-3 text-sm font-bold text-gray-400">
                <li><Link href={`/${locale}/occasions/christmas-murder-mystery-party-games`} className="hover:text-brand-pink transition-colors">🎄 Christmas Party Games</Link></li>
                <li><Link href={`/${locale}/occasions/last-minute-christmas-party-games`} className="hover:text-brand-pink transition-colors">⚡ Last-Minute Christmas (20 Mins)</Link></li>
                <li><Link href={`/${locale}/occasions/new-years-eve-murder-mystery-party-games`} className="hover:text-brand-pink transition-colors">🥂 New Year&apos;s Eve Parties</Link></li>
                <li><Link href={`/${locale}/occasions/office-christmas-party-murder-mystery-games`} className="hover:text-brand-pink transition-colors">🏢 Office Christmas Party (SFW)</Link></li>
                <li><Link href={`/${locale}/occasions/friendsmas-murder-mystery-party-games`} className="hover:text-brand-pink transition-colors">🍷 Friendsmas Dinner Parties</Link></li>
                <li><Link href={`/${locale}/occasions/family-christmas-boxing-day-murder-mystery-game`} className="hover:text-brand-pink transition-colors">🎁 Family Christmas &amp; Boxing Day</Link></li>
                <li><Link href={`/${locale}/occasions/christmas-experience-gift-murder-mystery`} className="hover:text-brand-pink transition-colors">🎀 Digital Christmas Gift (Under £20)</Link></li>
                <li><Link href={`/${locale}/occasions/hen-party-bachelorette-murder-mystery-games`} className="hover:text-brand-pink transition-colors">Hen Do &amp; Bachelorette</Link></li>
                <li><Link href={`/${locale}/occasions`} className="text-white hover:text-brand-pink transition-colors">All 18 Party Occasions →</Link></li>
                <li><Link href={`/${locale}/compare`} className="text-brand-pink hover:text-white transition-colors">All 9 Brand Comparisons →</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-black text-white mb-8 uppercase tracking-[0.2em] text-[10px]">{dict.common.newsletter.title}</h4>
              <p className="text-sm text-gray-400 mb-6 font-medium">{dict.common.newsletter.desc}</p>
              <FooterMarketingForm placeholder={dict.common.newsletter.placeholder} />
            </div>
          </div>
          
          <div className="pt-12 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-8 text-[11px] font-black uppercase tracking-widest text-gray-500">
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
              <p>&copy; <CopyrightYear /> {dict.common.footer.rights}</p>
              <span className="hidden sm:inline text-white/20">•</span>
              <p className="text-[10px] font-bold text-gray-400">
                Operated by{' '}
                <a
                  href="https://backpocketgames.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:text-brand-pink transition-colors underline underline-offset-4"
                >
                  Back Pocket Games
                </a>{' '}
                (ABN 76 756 351 480)
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-6 items-center">
              <Link href={`/${locale}/privacy`} className="hover:text-brand-pink transition-colors">Privacy</Link>
              <Link href={`/${locale}/terms`} className="hover:text-brand-pink transition-colors">Terms</Link>
              <Link href={`/${locale}/refund-policy`} className="hover:text-brand-pink transition-colors">Refunds</Link>
              <Link href={`/${locale}/cookies`} className="hover:text-brand-pink transition-colors">Cookies</Link>
              <a href="mailto:hello@backpocketgames.com" className="hover:text-brand-pink transition-colors lowercase">hello@backpocketgames.com</a>
              <Link href={`/${locale}/contact`} className="hover:text-brand-pink transition-colors">{dict.common.contact}</Link>
              <span className="w-1 h-1 rounded-full bg-white/10 hidden md:block"></span>
              <Link href={`/${locale}/admin`} className="text-white/20 hover:text-white transition-colors lowercase font-medium">{dict.common.footer.admin}</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
