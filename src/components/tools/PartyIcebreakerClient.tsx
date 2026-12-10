'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';
import { useLivePricing } from '@/utils/use-live-pricing';

type CrowdFilter = 'all' | 'christmas' | 'office-sfw' | 'family' | 'nye' | 'mystery';
type SpiceFilter = 'clean' | 'mild' | 'spicy';

interface IcebreakerPrompt {
  id: string;
  category: Exclude<CrowdFilter, 'all'>;
  spice: SpiceFilter;
  type: 'Most Likely To' | 'Hot Take' | 'Alibi Check' | 'Table Debate';
  prompt: string;
}

const PROMPTS: IcebreakerPrompt[] = [
  // Clean (100% SFW & Family)
  { id: 'c1', category: 'christmas', spice: 'clean', type: 'Most Likely To', prompt: 'Who at this table is most likely to regift a present to the exact person who bought it for them?' },
  { id: 'c2', category: 'christmas', spice: 'clean', type: 'Hot Take', prompt: 'What is the most overrated Christmas food that everyone pretends to like?' },
  { id: 'c3', category: 'christmas', spice: 'clean', type: 'Alibi Check', prompt: 'If the Christmas pudding vanished before dessert, who would you interrogate first and why?' },
  { id: 'c4', category: 'christmas', spice: 'clean', type: 'Table Debate', prompt: 'Is Die Hard officially a Christmas movie—and should anyone who disagrees be kicked out of the living room?' },
  { id: 'c5', category: 'office-sfw', spice: 'clean', type: 'Most Likely To', prompt: 'Who on the team is most likely to reply-all to a company-wide email with a meme meant for a private chat?' },
  { id: 'c6', category: 'office-sfw', spice: 'clean', type: 'Alibi Check', prompt: 'If the office coffee machine mysteriously broke at 9:05 AM on a Monday, who is prime suspect #1?' },
  { id: 'c7', category: 'office-sfw', spice: 'clean', type: 'Table Debate', prompt: 'What corporate buzzword should be banned worldwide in 2027?' },
  { id: 'c8', category: 'office-sfw', spice: 'clean', type: 'Most Likely To', prompt: 'Who here would survive longest if our entire team got snowed in at the office Christmas retreat?' },
  { id: 'c9', category: 'family', spice: 'clean', type: 'Most Likely To', prompt: 'Who in this family is most likely to secretly peek at their Christmas presents a week early?' },
  { id: 'c10', category: 'family', spice: 'clean', type: 'Table Debate', prompt: 'Which board game has caused the single biggest holiday argument in our family history?' },
  { id: 'c11', category: 'family', spice: 'clean', type: 'Alibi Check', prompt: 'Someone left an empty wrapper back inside the Quality Street / chocolate tin. Point at the culprit on 3… 2… 1!' },
  { id: 'c12', category: 'nye', spice: 'clean', type: 'Hot Take', prompt: 'What is the funniest New Year’s resolution you abandoned before January 10th?' },
  { id: 'c13', category: 'nye', spice: 'clean', type: 'Most Likely To', prompt: 'Who at this table is most likely to fall asleep at 11:35 PM and swear they were "just resting their eyes"?' },
  { id: 'c14', category: 'mystery', spice: 'clean', type: 'Alibi Check', prompt: 'If you had to hide a stolen diamond somewhere in this house in 60 seconds, where would it go?' },
  { id: 'c15', category: 'mystery', spice: 'clean', type: 'Most Likely To', prompt: 'Who at this table would genuinely get away with murder because nobody would ever suspect them?' },
  { id: 'c16', category: 'mystery', spice: 'clean', type: 'Most Likely To', prompt: 'Who here would accidentally confess to a crime within 4 minutes of questioning?' },

  // Mild (Friends, Dinner Parties & Dating/Drama)
  { id: 'm1', category: 'christmas', spice: 'mild', type: 'Most Likely To', prompt: 'Who here is most likely to text their ex after three glasses of mulled wine?' },
  { id: 'm2', category: 'christmas', spice: 'mild', type: 'Hot Take', prompt: 'What is the pettiest reason you have ever silently judged someone’s Christmas decorations?' },
  { id: 'm3', category: 'nye', spice: 'mild', type: 'Most Likely To', prompt: 'Who at this table is most likely to book a chaotic impulsive holiday flight at 1:00 AM on New Year’s Day?' },
  { id: 'm4', category: 'nye', spice: 'mild', type: 'Alibi Check', prompt: 'What is one harmless lie you told in 2026 to get out of plans you didn’t want to attend?' },
  { id: 'm5', category: 'mystery', spice: 'mild', type: 'Alibi Check', prompt: 'If your group chat messages from this year were leaked as murder evidence, who would look the guiltiest?' },
  { id: 'm6', category: 'mystery', spice: 'mild', type: 'Most Likely To', prompt: 'Who here has the best poker face—and who gives themselves away by smiling immediately?' },
  { id: 'm7', category: 'christmas', spice: 'mild', type: 'Table Debate', prompt: 'Secret Santa £20 budget: thoughtful gift or pure chaotic comedy item?' },
  { id: 'm8', category: 'family', spice: 'mild', type: 'Hot Take', prompt: 'Who at this table is the undisputed champion of dramatically storming off during trivia?' },
  { id: 'm9', category: 'nye', spice: 'mild', type: 'Most Likely To', prompt: 'Who is most likely to start a dramatic midnight speech that lasts way too long?' },
  { id: 'm10', category: 'mystery', spice: 'mild', type: 'Alibi Check', prompt: 'You’re in a reality TV villa and someone gets eliminated—who here would secretly form a villain alliance on Day 1?' },

  // Spicy (Unfiltered Close Friends)
  { id: 's1', category: 'christmas', spice: 'spicy', type: 'Most Likely To', prompt: 'Who at this table is most likely to start an absolute scene at the work Christmas party and call in sick the next day?' },
  { id: 's2', category: 'nye', spice: 'spicy', type: 'Alibi Check', prompt: 'What is the wildest "plot twist" from your 2026 that half this table still doesn’t know the full story behind?' },
  { id: 's3', category: 'mystery', spice: 'spicy', type: 'Most Likely To', prompt: 'If we were trapped in a luxury manor for a weekend, who would snap first and poison the prosecco?' },
  { id: 's4', category: 'mystery', spice: 'spicy', type: 'Alibi Check', prompt: 'Who at this table is the absolute worst at keeping a secret once they’ve had two cocktails?' },
  { id: 's5', category: 'christmas', spice: 'spicy', type: 'Hot Take', prompt: 'What is a toxic holiday habit you 100% refuse to stop doing?' },
  { id: 's6', category: 'nye', spice: 'spicy', type: 'Most Likely To', prompt: 'Who here is most likely to disappear for 45 minutes on NYE and return with a completely unhinged side-quest story?' },
];

export default function PartyIcebreakerClient({ locale = 'en' }: { locale?: string }) {
  const { gbp: liveGbp } = useLivePricing();
  const [crowd, setCrowd] = useState<CrowdFilter>('all');
  const [spice, setSpice] = useState<SpiceFilter>('clean');
  const [cardIndex, setCardIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  // Lead magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  const deck = useMemo(() => {
    const allowedSpices: SpiceFilter[] =
      spice === 'clean' ? ['clean'] : spice === 'mild' ? ['clean', 'mild'] : ['clean', 'mild', 'spicy'];
    const filtered = PROMPTS.filter(
      (p) => (crowd === 'all' || p.category === crowd) && allowedSpices.includes(p.spice)
    );
    return filtered.length > 0 ? filtered : PROMPTS.filter((p) => p.spice === 'clean');
  }, [crowd, spice]);

  const currentCard = deck[cardIndex % deck.length] || deck[0];

  const handleNext = () => setCardIndex((i) => (i + 1) % deck.length);
  const handleShuffle = () => {
    if (deck.length <= 1) return;
    let next = Math.floor(Math.random() * deck.length);
    if (next === cardIndex % deck.length) next = (next + 1) % deck.length;
    setCardIndex(next);
  };

  const handleShareWhatsApp = () => {
    const text = `🃏 DINNER TABLE ICEBREAKER (${currentCard.type}):\n"${currentCard.prompt}"\n\nTry the free holiday & murder mystery icebreaker deck: https://backpocketmysteries.com/${locale}/tools/party-icebreaker-generator`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(currentCard.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSendDeckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    setLeadSubmitting(true);
    setLeadError('');

    const cardsHtml = deck
      .map(
        (c, idx) =>
          `<li style="margin-bottom:8px;"><strong>${idx + 1}. [${c.type}]</strong> ${c.prompt}</li>`
      )
      .join('');

    const res = await sendFreeToolPlanEmailAction({
      email: leadEmail,
      toolSource: 'tool_icebreaker_deck',
      subject: `🃏 Your Free Holiday & Dinner Party Icebreaker Deck (${deck.length} Cards)`,
      kicker: `FREE TABLE DECK • ${spice.toUpperCase()} MODE`,
      headline: `Your ${deck.length}-Card Party Icebreaker Deck!`,
      summaryHtml: `<p style="margin:0 0 14px 0;color:#334155;font-size:14px;">Keep these prompts handy on your phone for Christmas dinner, office socials, or NYE drinks:</p><ol style="margin:0 0 16px 18px;padding:0;color:#1e191c;font-size:13px;line-height:1.6;">${cardsHtml}</ol>`,
      ctaText: `Upgrade Dinner To A Full Custom Murder Mystery (From £${liveGbp.basic}) →`,
      ctaUrl: `https://backpocketmysteries.com/${locale}/themes/christmas-nightmare?utm_source=tool_icebreaker_deck&utm_medium=email`,
    });

    setLeadSubmitting(false);
    if (!res.success) setLeadError(res.error || 'Could not send deck.');
    else setLeadSent(true);
  };

  return (
    <div className="space-y-8">
      {/* Filter Controls */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block">
            Filter By Occasion
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all' as const, label: '✨ All Cards' },
              { id: 'christmas' as const, label: '🎄 Christmas / Friendsmas' },
              { id: 'office-sfw' as const, label: '🏢 Office Party' },
              { id: 'family' as const, label: '🎁 Family / Boxing Day' },
              { id: 'nye' as const, label: '🥂 New Year’s Eve' },
              { id: 'mystery' as const, label: '🔪 Whodunnit Warm-Up' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCrowd(opt.id);
                  setCardIndex(0);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  crowd === opt.id
                    ? 'bg-brand-dark text-white border-brand-dark'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-pink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 shrink-0">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink block">
            Spice Level
          </span>
          <div className="flex gap-2">
            {[
              { id: 'clean' as const, label: '✨ Clean (SFW)' },
              { id: 'mild' as const, label: '🌶️ Mild Drama' },
              { id: 'spicy' as const, label: '🔥 Spicy Friends' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSpice(s.id);
                  setCardIndex(0);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  spice === s.id
                    ? 'bg-brand-pink text-white border-brand-pink shadow-md'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-pink'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Interactive Card Stage */}
      <div className="grid lg:grid-cols-12 gap-7 items-stretch">
        <div className="lg:col-span-7 bg-[#120914] text-white rounded-[2rem] border-2 border-brand-pink p-8 sm:p-12 shadow-[0_24px_70px_rgba(254,4,198,0.18)] flex flex-col justify-between min-h-[360px] relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 relative z-10">
            <span className="px-3.5 py-1.5 rounded-full bg-brand-pink/20 border border-brand-pink/50 text-brand-pink text-[11px] font-black uppercase tracking-widest">
              {currentCard.type}
            </span>
            <span className="text-xs font-black uppercase tracking-widest text-white/45">
              Card {(cardIndex % deck.length) + 1} of {deck.length}
            </span>
          </div>

          <div className="py-8 relative z-10">
            <p className="text-2xl sm:text-4xl font-black tracking-tight leading-snug text-white">
              &ldquo;{currentCard.prompt}&rdquo;
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10 relative z-10">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleNext}
                className="px-6 py-3.5 rounded-xl bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-widest text-xs transition-all cursor-pointer shadow-lg"
              >
                Next Card →
              </button>
              <button
                type="button"
                onClick={handleShuffle}
                className="px-4 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black uppercase tracking-widest text-xs transition-all cursor-pointer"
              >
                🔀 Shuffle
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-white border border-emerald-400/40 font-black uppercase text-[10px] tracking-wider cursor-pointer"
              >
                💬 WhatsApp
              </button>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black uppercase text-[10px] tracking-wider cursor-pointer"
              >
                {copied ? 'Copied ✓' : '📋 Copy'}
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 Columns: Email Full Deck Lead Magnet + Murder Mystery Upgrade */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5">
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-brand-pink/10 text-brand-pink text-[10px] font-black uppercase tracking-widest">
              Free Phone &amp; Printable Deck
            </span>
            <h2 className="text-2xl font-black text-brand-dark uppercase tracking-tight">
              📧 Email Me All {deck.length} Cards
            </h2>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Get the full filtered list of <strong>{spice.toUpperCase()}</strong> holiday &amp; dinner party prompts sent straight to your inbox so you can pull them up between courses.
            </p>

            {leadSent ? (
              <p className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                ✓ Sent all {deck.length} icebreaker cards to {leadEmail}!
              </p>
            ) : (
              <form onSubmit={handleSendDeckEmail} className="space-y-2.5">
                <input
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
                {leadError && <p className="text-xs font-bold text-red-600">{leadError}</p>}
                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="w-full py-3.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-black uppercase tracking-widest text-xs transition-all cursor-pointer shadow-lg"
                >
                  {leadSubmitting ? 'Sending Deck...' : `Email Me The ${deck.length}-Card Deck →`}
                </button>
              </form>
            )}
          </div>

          <div className="bg-gradient-to-br from-brand-pink/10 via-white to-slate-50 rounded-3xl border-2 border-brand-pink/25 p-6 space-y-3">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Want Something Bigger Than Icebreakers?
            </p>
            <h3 className="text-xl font-black text-brand-dark uppercase tracking-tight">
              Turn Your Real Friends Into Suspects In ~20 Mins
            </h3>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Pick Clean (SFW/Family), Mild, Spicy, or Filthy drama—cast 5 to 16 guests with illustrated portraits, leaked group chats, and voice-acted clues, with one-time packs from £{liveGbp.basic} (Basic) to £{liveGbp.grand} (Grand).
            </p>
            <Link
              href={`/${locale}/themes/christmas-nightmare`}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-widest text-xs transition-all flex items-center justify-center gap-2 shadow-lg"
            >
              <span>🎄 Explore Christmas Nightmare (From £{liveGbp.basic}) →</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
