'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';

type InviteTone = 'noir' | 'hilarious' | 'festive' | 'office-sfw';

const TONE_OPTIONS: Array<{ id: InviteTone; emoji: string; label: string; desc: string }> = [
  { id: 'festive', emoji: '🎄', label: 'Festive & Dramatic', desc: 'Christmas / NYE black-tie scandal' },
  { id: 'hilarious', emoji: '😂', label: 'Group-Chat Roast', desc: 'Cheeky banter for close mates' },
  { id: 'noir', emoji: '🕵️', label: 'Classic Murder Noir', desc: 'Mysterious, moody & suspenseful' },
  { id: 'office-sfw', emoji: '🏢', label: 'Work / HR-Safe (SFW)', desc: 'Polished, witty & team-friendly' },
];

export default function PartyInviteGeneratorClient({ locale = 'en' }: { locale?: string }) {
  const [partyTitle, setPartyTitle] = useState('Christmas Nightmare Dinner Party');
  const [hostName, setHostName] = useState('Gabby');
  const [partyDate, setPartyDate] = useState('Saturday 19th December');
  const [partyTime, setPartyTime] = useState('7:00 PM');
  const [location, setLocation] = useState('My Flat (42 Oxford St)');
  const [dressCode, setDressCode] = useState('Festive Black-Tie / Dramatic Suspect Chic');
  const [byobNote, setByobNote] = useState('Welcome mulled negronis provided — BYOB extra fizz!');
  const [rsvpDate, setRsvpDate] = useState('Tuesday 15th Dec');
  const [tone, setTone] = useState<InviteTone>('festive');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // Lead magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  const generated = useMemo(() => {
    if (tone === 'festive') {
      return {
        whatsapp: `🎄🔪 *YOU ARE OFFICIALLY A SUSPECT* 🔪🎄\n\nJoin ${hostName} for *${partyTitle}* — a night of mulled wine, suspicious alibis, and festive murder.\n\n📅 *When:* ${partyDate} at ${partyTime}\n📍 *Where:* ${location}\n👗 *Dress Code:* ${dressCode}\n🥂 *Drinks:* ${byobNote}\n\n📱 Zero prep needed — once you RSVP, I’ll send your private suspect dossier & secret motive straight to your phone!\n\n👉 *Reply IN by ${rsvpDate}* before someone else steals the best alibi.`,
        reminder: `🚨 *24 HOURS UNTIL MURDER* 🚨\n\nJust a reminder that *${partyTitle}* kicks off tomorrow (${partyDate}) at *${partyTime}* at ${location}!\n\n✅ Check your secret character sheet\n✅ Dress code: ${dressCode}\n✅ Bring a fully charged phone for live CCTV clues & voting!\n\nTrust no one tomorrow night 👀🍷`,
        email: `Subject: You're Invited: ${partyTitle} (${partyDate})\n\nDear Suspect,\n\nYou are cordially summoned to ${hostName}'s ${partyTitle} on ${partyDate} at ${partyTime} (${location}).\n\nDress Code: ${dressCode}\nFood & Drinks: ${byobNote}\n\nPlease RSVP by ${rsvpDate} so your personalised character role, costume prompt, and secret alibi can be dispatched before the evening begins.\n\nWatch your back,\n${hostName}`,
        cardKicker: '🎄 YOU ARE OFFICIALLY A SUSPECT',
      };
    }

    if (tone === 'hilarious') {
      return {
        whatsapp: `🚨 *GROUP CHAT EMERGENCY: SOMEONE’S GETTING MURDERED* 🚨\n\n${hostName} is hosting *${partyTitle}* and yes, your actual inside jokes are going in the evidence.\n\n📅 *Date:* ${partyDate} @ ${partyTime}\n📍 *Spot:* ${location}\n💅 *Wear:* ${dressCode}\n🍷 *Fuel:* ${byobNote}\n\nNo awkward acting required — just turn up, point fingers at your friends, and try not to look guilty.\n\nReply *IN* by ${rsvpDate} or we’re making you the victim 💀`,
        reminder: `👀 *TOMORROW NIGHT = ALIBI CHECK* 👀\n\nReminder: *${partyTitle}* is tomorrow at *${partyTime}* (${location}).\n\nDon’t forget:\n1. Your outfit (${dressCode})\n2. Charged phone (for leaked chats & voting)\n3. Your best poker face 🃏🥂`,
        email: `Subject: RSVP before we make you the victim: ${partyTitle}\n\nHey!\n\nYou're invited to ${partyTitle}, hosted by ${hostName} on ${partyDate} at ${partyTime} at ${location}.\n\nDress code: ${dressCode}\nDrinks: ${byobNote}\n\nLet me know if you're in by ${rsvpDate} so I can lock in your custom suspect character!\n\nSee you there,\n${hostName}`,
        cardKicker: '🚨 SOMEONE IN THIS CHAT IS GUILTY',
      };
    }

    if (tone === 'office-sfw') {
      return {
        whatsapp: `🕵️‍♂️ *Team Social Invite: ${partyTitle}* 🕵️‍♀️\n\nSkip the awkward small talk—we’re hosting an interactive (100% work-friendly!) murder mystery social!\n\n📅 *Date:* ${partyDate} at ${partyTime}\n📍 *Location:* ${location}\n👔 *Dress Code:* ${dressCode}\n🥂 *Refreshments:* ${byobNote}\n\n📱 Everything runs on your phone/laptop with a 6-digit Game PIN—no prep required.\n\nPlease confirm attendance by *${rsvpDate}* so we can assign your suspect (or Detective!) role.`,
        reminder: `🔎 *Team Mystery Reminder — Tomorrow at ${partyTime}!*\n\nLooking forward to seeing everyone at *${partyTitle}* (${location}).\n\nQuick checklist:\n• Dress code: ${dressCode}\n• Bring your phone/laptop to join the live clue room\n• Sharpen your detective instincts—there’s a prize for Best Sleuth! 🏆`,
        email: `Subject: Team Social Invitation: ${partyTitle} — ${partyDate}\n\nHi Team,\n\nYou are invited to join us for ${partyTitle}, hosted by ${hostName} on ${partyDate} at ${partyTime} (${location}).\n\nDress Code: ${dressCode}\nRefreshments: ${byobNote}\n\nPlease RSVP by ${rsvpDate} so we can allocate your custom character briefing ahead of the session.\n\nBest regards,\n${hostName}`,
        cardKicker: '🕵️ TEAM MYSTERY SOCIAL INVITATION',
      };
    }

    return {
      whatsapp: `🕯️ *CONFIDENTIAL CASE SUMMONS* 🕯️\n\nYour presence is requested at *${partyTitle}*, hosted by ${hostName}.\n\n📅 *Date:* ${partyDate}\n⏰ *Doors Open:* ${partyTime}\n📍 *Venue:* ${location}\n🎩 *Attire:* ${dressCode}\n🍸 *Provisions:* ${byobNote}\n\nYour private suspect dossier will arrive ahead of the night. Confirm your attendance by *${rsvpDate}*.\n\n_Leave your conscience at the door._`,
      reminder: `🕯️ *THE CLOCK IS TICKING...*\n\nTomorrow at *${partyTime}*, the doors lock at ${location} for *${partyTitle}*.\n\nReview your character secrets, dress to impress (${dressCode}), and ensure your phone is charged for the investigation.`,
      email: `Subject: Confidential Summons: ${partyTitle}\n\nGuest,\n\nYou are summoned to ${partyTitle} on ${partyDate} at ${partyTime}, held at ${location}.\n\nAttire: ${dressCode}\nDetails: ${byobNote}\n\nConfirm your presence to ${hostName} no later than ${rsvpDate}.\n\nTrust no one.`,
      cardKicker: '🕯️ CONFIDENTIAL CASE SUMMONS',
    };
  }, [byobNote, dressCode, hostName, location, partyDate, partyTime, partyTitle, rsvpDate, tone]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      // ignore
    }
  };

  const handleDownloadInviteCard = () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dark luxury noir background
      ctx.fillStyle = '#120914';
      ctx.fillRect(0, 0, 1080, 1350);

      // Radial brand pink glow
      const glow = ctx.createRadialGradient(540, 260, 40, 540, 260, 650);
      glow.addColorStop(0, 'rgba(254, 4, 198, 0.28)');
      glow.addColorStop(1, 'rgba(18, 9, 20, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1080, 1350);

      // Outer gold/pink double frame
      ctx.strokeStyle = 'rgba(254, 4, 198, 0.7)';
      ctx.lineWidth = 4;
      ctx.strokeRect(48, 48, 984, 1254);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(64, 64, 952, 1222);

      // Top Pill
      ctx.fillStyle = 'rgba(254, 4, 198, 0.2)';
      ctx.beginPath();
      ctx.roundRect(190, 120, 700, 62, 31);
      ctx.fill();
      ctx.fillStyle = '#ff6de0';
      ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(generated.cardKicker, 540, 160);

      // Party Title (wrapped cleanly)
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 72px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const words = partyTitle.toUpperCase().split(' ');
      const lines: string[] = [];
      let current = '';
      for (const w of words) {
        const test = current ? `${current} ${w}` : w;
        if (ctx.measureText(test).width > 840 && current) {
          lines.push(current);
          current = w;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);

      let y = 300;
      for (const line of lines.slice(0, 3)) {
        ctx.fillText(line, 540, y);
        y += 84;
      }

      ctx.fillStyle = '#fe04c6';
      ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`HOSTED BY ${hostName.toUpperCase()}`, 540, y + 20);

      // Details Box
      const boxY = y + 80;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(110, boxY, 860, 420, 28);
      ctx.fill();
      ctx.stroke();

      const rows = [
        ['WHEN', `${partyDate}  •  ${partyTime}`],
        ['WHERE', location],
        ['DRESS CODE', dressCode],
        ['DRINKS & FOOD', byobNote],
      ];
      let ry = boxY + 68;
      for (const [k, v] of rows) {
        ctx.fillStyle = '#fe04c6';
        ctx.font = '900 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(k, 540, ry);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const trimmed = v.length > 48 ? `${v.slice(0, 45)}...` : v;
        ctx.fillText(trimmed, 540, ry + 38);
        ry += 96;
      }

      // RSVP footer
      ctx.fillStyle = '#fcd34d';
      ctx.font = '900 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`REPLY "IN" BY ${rsvpDate.toUpperCase()}`, 540, boxY + 495);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('CUSTOM MURDER MYSTERY NIGHT • BACKPOCKETMYSTERIES.COM', 540, 1235);

      const link = document.createElement('a');
      link.download = `party-invite-${partyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendEmailPack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    setLeadSubmitting(true);
    setLeadError('');

    const summaryHtml = `
      <p style="margin:0 0 14px 0;color:#334155;font-size:14px;">Here are your ready-to-send invites for <strong>${partyTitle}</strong>:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;">
        <p style="margin:0 0 6px 0;color:#fe04c6;font-size:10px;font-weight:800;text-transform:uppercase;">WHATSAPP / GROUP CHAT INVITE</p>
        <pre style="margin:0;white-space:pre-wrap;font-family:sans-serif;font-size:13px;color:#1e191c;">${generated.whatsapp}</pre>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;">
        <p style="margin:0 0 6px 0;color:#fe04c6;font-size:10px;font-weight:800;text-transform:uppercase;">24-HOUR REMINDER TEXT</p>
        <pre style="margin:0;white-space:pre-wrap;font-family:sans-serif;font-size:13px;color:#1e191c;">${generated.reminder}</pre>
      </div>
    `;

    const res = await sendFreeToolPlanEmailAction({
      email: leadEmail,
      firstName: hostName,
      toolSource: 'tool_invite_generator',
      subject: `💌 Your Ready-To-Send Invites for ${partyTitle}`,
      kicker: 'FREE INVITE PACK • BACK POCKET MYSTERIES',
      headline: `Your ${partyTitle} Invite Pack Is Ready!`,
      summaryHtml,
      ctaText: 'Create Your Custom Murder Mystery (~20 Mins) →',
      ctaUrl: `https://backpocketmysteries.com/${locale}/themes/christmas-nightmare?utm_source=tool_invite_generator&utm_medium=email`,
    });

    setLeadSubmitting(false);
    if (!res.success) setLeadError(res.error || 'Could not send invite pack.');
    else setLeadSent(true);
  };

  return (
    <div className="grid lg:grid-cols-12 gap-7 items-start">
      {/* LEFT 5 COLUMNS: Inputs */}
      <div className="lg:col-span-5 bg-[#120914] text-white rounded-3xl border-2 border-white/15 p-6 space-y-5 shadow-2xl">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
            1. Pick Your Invite Vibe
          </span>
          <div className="grid grid-cols-2 gap-2 mt-2.5">
            {TONE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTone(opt.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  tone === opt.id
                    ? 'bg-brand-pink text-white border-brand-pink'
                    : 'bg-white/5 text-white/75 border-white/10 hover:border-white/30'
                }`}
              >
                <span className="text-lg block">{opt.emoji}</span>
                <span className="text-xs font-black block mt-0.5">{opt.label}</span>
                <span className="text-[10px] opacity-75 block">{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink block">
            2. Your Party Details
          </span>

          <div>
            <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Party Name</label>
            <input
              value={partyTitle}
              onChange={(e) => setPartyTitle(e.target.value)}
              className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Host Name</label>
              <input
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">RSVP Deadline</label>
              <input
                value={rsvpDate}
                onChange={(e) => setRsvpDate(e.target.value)}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Date</label>
              <input
                value={partyDate}
                onChange={(e) => setPartyDate(e.target.value)}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Start Time</label>
              <input
                value={partyTime}
                onChange={(e) => setPartyTime(e.target.value)}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Address / Location</label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">Dress Code</label>
            <input
              value={dressCode}
              onChange={(e) => setDressCode(e.target.value)}
              className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-white/60 mb-1">BYOB / Food Note</label>
            <input
              value={byobNote}
              onChange={(e) => setByobNote(e.target.value)}
              className="w-full rounded-xl bg-black/50 border border-white/20 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-brand-pink"
            />
          </div>
        </div>
      </div>

      {/* RIGHT 7 COLUMNS: Ready-to-Paste Messages + Downloadable Card + Lead Capture */}
      <div className="lg:col-span-7 space-y-5">
        {/* Card 1: WhatsApp / Group Chat Invite */}
        <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-600">
                Ready For WhatsApp &amp; iMessage
              </span>
              <h2 className="text-xl font-black text-brand-dark uppercase tracking-tight">
                💬 Group-Chat Invite Text
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(generated.whatsapp)}`,
                    '_blank',
                    'noopener,noreferrer'
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black uppercase tracking-wider cursor-pointer"
              >
                💬 Send on WhatsApp
              </button>
              <button
                type="button"
                onClick={() => copyText('wa', generated.whatsapp)}
                className="px-3.5 py-2 rounded-xl bg-brand-dark hover:bg-brand-pink text-white text-[11px] font-black uppercase tracking-wider cursor-pointer"
              >
                {copiedKey === 'wa' ? 'Copied ✓' : '📋 Copy Text'}
              </button>
            </div>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-emerald-50/50 border border-emerald-200/70 rounded-2xl p-4 leading-relaxed">
            {generated.whatsapp}
          </pre>
        </div>

        {/* Card 2: Download Branded 1080x1350 Digital Invite Image */}
        <div className="bg-gradient-to-r from-[#120914] to-[#26112b] text-white rounded-3xl p-6 border-2 border-brand-pink/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Free High-Res 1080×1350 Graphic
            </span>
            <h3 className="text-xl font-black uppercase tracking-tight">
              📸 Download Your Digital Invite Card
            </h3>
            <p className="text-xs text-white/75 font-medium">
              Drop a sleek, noir branded invite image straight into WhatsApp, iMessage, or Instagram Close Friends.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadInviteCard}
            disabled={isDownloading}
            className="px-6 py-3.5 rounded-2xl bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-widest text-xs transition-all cursor-pointer shrink-0 shadow-xl"
          >
            {isDownloading ? 'Rendering...' : '⬇️ Download PNG Card'}
          </button>
        </div>

        {/* Card 3: 24-Hour Reminder & Formal Email Tabs */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase text-brand-dark">⏰ 24-Hour Reminder Text</h3>
              <button
                type="button"
                onClick={() => copyText('rem', generated.reminder)}
                className="text-[10px] font-black uppercase text-brand-pink hover:underline cursor-pointer"
              >
                {copiedKey === 'rem' ? 'Copied ✓' : 'Copy'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 bg-slate-50 rounded-xl p-3.5 leading-relaxed">
              {generated.reminder}
            </pre>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase text-brand-dark">✉️ Formal Email Invite</h3>
              <button
                type="button"
                onClick={() => copyText('em', generated.email)}
                className="text-[10px] font-black uppercase text-brand-pink hover:underline cursor-pointer"
              >
                {copiedKey === 'em' ? 'Copied ✓' : 'Copy'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-600 bg-slate-50 rounded-xl p-3.5 leading-relaxed">
              {generated.email}
            </pre>
          </div>
        </div>

        {/* Lead Magnet + Product Bridge */}
        <div className="bg-pink-50/70 rounded-3xl border-2 border-brand-pink/25 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-black text-brand-dark uppercase tracking-tight">
                📧 Email Myself This Full Invite Pack
              </h3>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                Save your invite &amp; 24-hour reminder in your inbox—or let Back Pocket Mysteries auto-generate private character invites for every guest!
              </p>
            </div>
          </div>

          {leadSent ? (
            <p className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
              ✓ Invite pack sent to {leadEmail}!
            </p>
          ) : (
            <form onSubmit={handleSendEmailPack} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink"
              />
              <button
                type="submit"
                disabled={leadSubmitting}
                className="px-6 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-black uppercase tracking-widest text-xs cursor-pointer transition-all"
              >
                {leadSubmitting ? 'Sending...' : 'Email Pack →'}
              </button>
            </form>
          )}
          {leadError && <p className="text-xs font-bold text-red-600">{leadError}</p>}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-brand-pink/15 text-xs font-black">
            <Link href={`/${locale}/tools/party-timeline-calculator`} className="text-slate-700 hover:text-brand-pink">
              ← Plan Menu, Oven Timings &amp; Cost Split
            </Link>
            <Link href={`/${locale}/themes`} className="text-brand-pink hover:underline">
              Auto-Send Custom Character Invites (From £15) →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
