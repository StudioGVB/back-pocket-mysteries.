'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';

type TemplateStyleId =
  | 'noir-gold'
  | 'festive-velvet'
  | 'editorial-ivory'
  | 'midnight-pink'
  | 'case-dossier'
  | 'scandi-cabin'
  | 'modern-slate';

type AspectFormat = '4:5' | '9:16' | '1:1';
type CopyTone = 'classy' | 'funny' | 'dramatic' | 'office-sfw';
type WordingTab = 'message' | 'email' | 'reminder';

interface OccasionPreset {
  id: string;
  emoji: string;
  label: string;
  defaultStyle: TemplateStyleId;
  defaultTone: CopyTone;
  kicker: string;
  title: string;
  subtitle: string;
  dressCode: string;
  foodDrink: string;
  rsvpText: string;
  extraNote: string;
}

const OCCASION_PRESETS: OccasionPreset[] = [
  {
    id: 'christmas',
    emoji: '🎄',
    label: 'Christmas / Friendsmas',
    defaultStyle: 'festive-velvet',
    defaultTone: 'classy',
    kicker: '🎄 Festive Dinner Invitation',
    title: 'Christmas Eve Manor Dinner',
    subtitle: 'Glazed Roast Ham, Mulled Wine & Holiday Chaos',
    dressCode: 'Festive Velvet & Sparkle',
    foodDrink: '3-Course Roast Provided • BYOB Wine or Fizz',
    rsvpText: 'Reply "IN" to Gabby by 14 Dec',
    extraNote: 'Dietary notes welcome!',
  },
  {
    id: 'nye',
    emoji: '🥂',
    label: "New Year's Eve",
    defaultStyle: 'noir-gold',
    defaultTone: 'classy',
    kicker: 'You Are Cordially Invited',
    title: "New Year's Eve Black-Tie Gala",
    subtitle: 'Champagne, Secrets & Midnight Toasts',
    dressCode: 'Black Tie & Gold Accents',
    foodDrink: 'French 75s & Canapés Provided • BYOB Fizz',
    rsvpText: 'RSVP to Gabby by 22 Dec',
    extraNote: 'Midnight champagne toast included',
  },
  {
    id: 'mystery',
    emoji: '🔪',
    label: 'Murder Mystery',
    defaultStyle: 'case-dossier',
    defaultTone: 'dramatic',
    kicker: 'CONFIDENTIAL SUMMONS',
    title: 'Case #1224: Christmas Nightmare',
    subtitle: 'Your Alibi Is Required In Person',
    dressCode: 'Festive Black-Tie / Suspect Chic',
    foodDrink: 'Dinner & Drinks Provided — Bring a Charged Phone!',
    rsvpText: 'Confirm Alibi by 14 Dec',
    extraNote: 'Private suspect dossiers drop 48 hrs before',
  },
  {
    id: 'birthday',
    emoji: '🎂',
    label: 'Birthday Dinner',
    defaultStyle: 'midnight-pink',
    defaultTone: 'funny',
    kicker: '💖 VIP Birthday Party Invite',
    title: "Chloe's 30th Cocktail Night",
    subtitle: 'Passionfruit Martinis & Main Character Energy',
    dressCode: 'Hot Pink, Sequins & Cocktail Attire',
    foodDrink: 'Grazing Table + Welcome Cocktails',
    rsvpText: 'Text Gabby "IN" by 8 Dec',
    extraNote: 'No gifts — just bring your best gossip!',
  },
  {
    id: 'dinner',
    emoji: '🍷',
    label: 'Dinner Party',
    defaultStyle: 'editorial-ivory',
    defaultTone: 'classy',
    kicker: 'A Dinner Party By Gabby',
    title: 'Winter Supper Club At Ours',
    subtitle: 'Good wine, long tables & great company',
    dressCode: 'Cosy Chic / Winter Neutrals',
    foodDrink: 'Dinner on us — bring your favourite bottle',
    rsvpText: 'RSVP by 12 Dec',
    extraNote: 'Let us know any allergies',
  },
  {
    id: 'cabin',
    emoji: '❄️',
    label: 'Boxing Day / Cabin',
    defaultStyle: 'scandi-cabin',
    defaultTone: 'funny',
    kicker: '❄️ Winter Gathering',
    title: 'Boxing Day Fondue & Games',
    subtitle: 'Warm cider, cosy jumpers & family laughs',
    dressCode: 'Cosy Knits & Slippers',
    foodDrink: 'Alpine Fondue & Spiced Cider Provided',
    rsvpText: 'Let Gabby Know by 20 Dec',
    extraNote: 'Family-friendly games all afternoon',
  },
  {
    id: 'office',
    emoji: '🏢',
    label: 'Office / Work Social',
    defaultStyle: 'modern-slate',
    defaultTone: 'office-sfw',
    kicker: 'Team End-Of-Year Social',
    title: 'Office Christmas Mystery Social',
    subtitle: 'Drinks, platters & a 100% SFW whodunnit',
    dressCode: 'Smart Casual / Festive Jumper',
    foodDrink: 'Platters, Fizz & 0% Spritzes Provided',
    rsvpText: 'Confirm Attendance by 11 Dec',
    extraNote: 'In-person + remote Zoom link available',
  },
];

const TEMPLATE_STYLES: Array<{
  id: TemplateStyleId;
  emoji: string;
  label: string;
  swatch: string;
}> = [
  { id: 'noir-gold', emoji: '🕯️', label: 'Noir & Gold', swatch: '#14110f' },
  { id: 'festive-velvet', emoji: '🎄', label: 'Festive Velvet', swatch: '#0e3525' },
  { id: 'editorial-ivory', emoji: '🥂', label: 'Editorial Ivory', swatch: '#f5efe2' },
  { id: 'midnight-pink', emoji: '💖', label: 'Plum & Pink', swatch: '#fe04c6' },
  { id: 'case-dossier', emoji: '📰', label: 'Case Dossier', swatch: '#e5d7ba' },
  { id: 'scandi-cabin', emoji: '❄️', label: 'Scandi Cabin', swatch: '#dbeafe' },
  { id: 'modern-slate', emoji: '🏢', label: 'Modern Slate', swatch: '#1e293b' },
];

const ASPECT_DIMS: Record<AspectFormat, { w: number; h: number; label: string; cssAspect: string }> = {
  '4:5': { w: 1080, h: 1350, label: '4:5 Card', cssAspect: 'aspect-[4/5]' },
  '9:16': { w: 1080, h: 1920, label: '9:16 Story', cssAspect: 'aspect-[9/16]' },
  '1:1': { w: 1080, h: 1080, label: '1:1 Square', cssAspect: 'aspect-square' },
};

function formatPrettyDate(isoDate: string): string {
  if (!isoDate) return 'Saturday, 19th December';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = dt.toLocaleDateString('en-GB', { month: 'long' });
  const suffix =
    d % 10 === 1 && d !== 11
      ? 'st'
      : d % 10 === 2 && d !== 12
      ? 'nd'
      : d % 10 === 3 && d !== 13
      ? 'rd'
      : 'th';
  return `${weekday}, ${d}${suffix} ${month}`;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export default function PartyInviteGeneratorClient({ locale = 'en' }: { locale?: string }) {
  const [presetId, setPresetId] = useState('christmas');
  const [styleId, setStyleId] = useState<TemplateStyleId>('festive-velvet');
  const [aspect, setAspect] = useState<AspectFormat>('4:5');
  const [tone, setTone] = useState<CopyTone>('classy');
  const [wordingTab, setWordingTab] = useState<WordingTab>('message');

  // Party Details
  const [kicker, setKicker] = useState(OCCASION_PRESETS[0].kicker);
  const [partyTitle, setPartyTitle] = useState(OCCASION_PRESETS[0].title);
  const [subtitle, setSubtitle] = useState(OCCASION_PRESETS[0].subtitle);
  const [hostName, setHostName] = useState('Gabby');
  const [dateIso, setDateIso] = useState('2026-12-19');
  const [timeText, setTimeText] = useState('7:00 PM till late');
  const [location, setLocation] = useState('42 Oxford St, Manchester');
  const [hideAddressUntilRsvp, setHideAddressUntilRsvp] = useState(false);
  const [dressCode, setDressCode] = useState(OCCASION_PRESETS[0].dressCode);
  const [foodDrink, setFoodDrink] = useState(OCCASION_PRESETS[0].foodDrink);
  const [rsvpText, setRsvpText] = useState(OCCASION_PRESETS[0].rsvpText);
  const [extraNote, setExtraNote] = useState(OCCASION_PRESETS[0].extraNote);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Lead magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  const prettyDate = useMemo(() => formatPrettyDate(dateIso), [dateIso]);
  const displayLocation = hideAddressUntilRsvp
    ? 'Private Address (Shared Upon RSVP)'
    : location.trim() || 'Location TBC';

  const applyPreset = (p: OccasionPreset) => {
    setPresetId(p.id);
    setStyleId(p.defaultStyle);
    setTone(p.defaultTone);
    setKicker(p.kicker);
    setPartyTitle(p.title);
    setSubtitle(p.subtitle);
    setDressCode(p.dressCode);
    setFoodDrink(p.foodDrink);
    setRsvpText(p.rsvpText);
    setExtraNote(p.extraNote);
  };

  // Generate matching multi-channel copy (Message, Email, 24-Hr Reminder)
  const wording = useMemo(() => {
    const optionalLines = [
      dressCode.trim() ? `👗 Dress Code: ${dressCode.trim()}` : '',
      foodDrink.trim() ? `🥂 Food & Drinks: ${foodDrink.trim()}` : '',
      extraNote.trim() ? `📝 Note: ${extraNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (tone === 'funny') {
      return {
        message: `🚨 YOU'RE INVITED: ${partyTitle.toUpperCase()} 🚨\n${subtitle ? `${subtitle}\n` : ''}\nHosted by ${hostName}!\n\n📅 When: ${prettyDate} • ${timeText}\n📍 Where: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Reply IN asap!'} (or we’re assigning you the worst seat at the table 😉)`,
        email: `Subject: You're Invited: ${partyTitle} (${prettyDate})\n\nHey!\n\n${hostName} is hosting ${partyTitle}${subtitle ? ` — ${subtitle}` : ''}, and we'd love to see you there!\n\nWhen: ${prettyDate} at ${timeText}\nWhere: ${displayLocation}\n${dressCode ? `Dress Code: ${dressCode}\n` : ''}${foodDrink ? `Food & Drinks: ${foodDrink}\n` : ''}${extraNote ? `Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nCan't wait,\n${hostName}`,
        reminder: `👀 TOMORROW NIGHT! Just a quick reminder that ${partyTitle} kicks off tomorrow (${prettyDate}) at ${timeText} (${displayLocation}).${dressCode ? `\n👗 Dress code: ${dressCode}` : ''}\nCan't wait to see everyone! 🥂`,
      };
    }

    if (tone === 'dramatic') {
      return {
        message: `🕯️ CONFIDENTIAL SUMMONS: ${partyTitle.toUpperCase()} 🕯️\n${subtitle ? `_${subtitle}_\n` : ''}\nYour presence is requested by ${hostName}.\n\n📅 Date: ${prettyDate} at ${timeText}\n📍 Venue: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Confirm your attendance immediately.'}\nTrust no one.`,
        email: `Subject: Confidential Summons: ${partyTitle} (${prettyDate})\n\nDear Guest,\n\nYou are summoned to ${partyTitle}, hosted by ${hostName} on ${prettyDate} at ${timeText} (${displayLocation}).\n\n${dressCode ? `Attire: ${dressCode}\n` : ''}${foodDrink ? `Provisions: ${foodDrink}\n` : ''}${extraNote ? `Briefing Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nWatch your back,\n${hostName}`,
        reminder: `🚨 24 HOURS TO GO — ${partyTitle} begins tomorrow (${prettyDate}) at ${timeText} at ${displayLocation}.${dressCode ? `\n🎭 Attire: ${dressCode}` : ''}\nBring a charged phone & your best poker face! 🕵️‍♀️`,
      };
    }

    if (tone === 'office-sfw') {
      return {
        message: `✨ Team Invitation: ${partyTitle} ✨\n${subtitle ? `${subtitle}\n` : ''}\n📅 Date: ${prettyDate} • ${timeText}\n📍 Location: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Please confirm attendance so we can finalise numbers.'}`,
        email: `Subject: Invitation: ${partyTitle} — ${prettyDate}\n\nHi Team,\n\nYou are invited to join us for ${partyTitle}, hosted by ${hostName}.\n\nDate & Time: ${prettyDate} at ${timeText}\nLocation: ${displayLocation}\n${dressCode ? `Dress Code: ${dressCode}\n` : ''}${foodDrink ? `Refreshments: ${foodDrink}\n` : ''}${extraNote ? `Additional Info: ${extraNote}\n` : ''}\n${rsvpText}\n\nBest regards,\n${hostName}`,
        reminder: `📅 Friendly Reminder: ${partyTitle} is tomorrow (${prettyDate}) at ${timeText} (${displayLocation}).${dressCode ? ` Dress code: ${dressCode}.` : ''} Looking forward to seeing everyone there!`,
      };
    }

    // Classy default
    return {
      message: `✨ You're Invited: ${partyTitle} ✨\n${subtitle ? `${subtitle}\n` : ''}\nHosted by ${hostName}\n\n📅 When: ${prettyDate} • ${timeText}\n📍 Where: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Please RSVP when you can!'}`,
      email: `Subject: You're Invited: ${partyTitle} (${prettyDate})\n\nDear Friend,\n\nYou are warmly invited to ${partyTitle}, hosted by ${hostName} on ${prettyDate} at ${timeText}.\n\nLocation: ${displayLocation}\n${dressCode ? `Dress Code: ${dressCode}\n` : ''}${foodDrink ? `Food & Drinks: ${foodDrink}\n` : ''}${extraNote ? `Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nWarmly,\n${hostName}`,
      reminder: `✨ Looking forward to tomorrow! Quick reminder that ${partyTitle} starts at ${timeText} (${displayLocation}).${dressCode ? `\n👗 Dress code: ${dressCode}` : ''}\nSee you soon! 🥂`,
    };
  }, [displayLocation, dressCode, extraNote, foodDrink, hostName, partyTitle, prettyDate, rsvpText, subtitle, timeText, tone]);

  // Render exact high-res PNG matching the selected visual template & aspect ratio
  const renderInviteToBlob = async (): Promise<Blob | null> => {
    const dims = ASPECT_DIMS[aspect];
    const canvas = document.createElement('canvas');
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const W = dims.w;
    const H = dims.h;
    const cx = W / 2;
    const isTall = aspect === '9:16';
    const isSquare = aspect === '1:1';

    // 1. Background & Palette per style
    let textColor = '#ffffff';
    let accentColor = '#d4af37';
    let subColor = 'rgba(255,255,255,0.78)';
    let boxBg = 'rgba(255,255,255,0.06)';
    let boxBorder = 'rgba(212,175,55,0.35)';
    let titleFont = '700';
    let fontFamily = 'Georgia, "Times New Roman", serif';
    let sansFont = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    if (styleId === 'noir-gold') {
      const g = ctx.createRadialGradient(cx, H * 0.16, 40, cx, H * 0.16, H * 0.78);
      g.addColorStop(0, '#2a231c');
      g.addColorStop(1, '#110f0d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(212,175,55,0.7)';
      ctx.lineWidth = 4;
      ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.strokeStyle = 'rgba(212,175,55,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(60, 60, W - 120, H - 120);
      textColor = '#f8f1e3';
      accentColor = '#d4af37';
      subColor = '#d8ccb8';
      boxBg = 'rgba(0,0,0,0.22)';
      boxBorder = 'rgba(212,175,55,0.36)';
    } else if (styleId === 'festive-velvet') {
      const g = ctx.createRadialGradient(cx, H * 0.12, 40, cx, H * 0.15, H * 0.8);
      g.addColorStop(0, '#18503a');
      g.addColorStop(1, '#0b291d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(226,189,112,0.75)';
      ctx.lineWidth = 5;
      ctx.strokeRect(42, 42, W - 84, H - 84);
      textColor = '#fdf8ee';
      accentColor = '#e2bd70';
      subColor = '#d1e7dd';
      boxBg = 'rgba(0,0,0,0.24)';
      boxBorder = 'rgba(226,189,112,0.4)';
    } else if (styleId === 'editorial-ivory') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#faf7f0');
      g.addColorStop(1, '#f2ece0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#181615';
      ctx.lineWidth = 3;
      ctx.strokeRect(46, 46, W - 92, H - 92);
      textColor = '#181615';
      accentColor = '#57534e';
      subColor = '#57534e';
      boxBg = 'rgba(24,22,21,0.03)';
      boxBorder = 'rgba(24,22,21,0.2)';
      titleFont = '400';
    } else if (styleId === 'midnight-pink') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1c0b26');
      g.addColorStop(1, '#0e0713');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W * 0.8, H * 0.12, 20, W * 0.8, H * 0.12, W * 0.65);
      glow.addColorStop(0, 'rgba(254,4,198,0.34)');
      glow.addColorStop(1, 'rgba(254,4,198,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fe04c6';
      ctx.fillRect(0, 0, W, 16);
      textColor = '#ffffff';
      accentColor = '#fe04c6';
      subColor = 'rgba(255,255,255,0.8)';
      boxBg = 'rgba(255,255,255,0.07)';
      boxBorder = 'rgba(254,4,198,0.4)';
      fontFamily = sansFont;
      titleFont = '900';
    } else if (styleId === 'case-dossier') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#eee4ce');
      g.addColorStop(1, '#e1d1b0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.strokeStyle = 'rgba(28,25,23,0.45)';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.restore();
      textColor = '#1c1917';
      accentColor = '#b91c1c';
      subColor = '#57534e';
      boxBg = 'rgba(255,255,255,0.45)';
      boxBorder = '#292524';
      fontFamily = '"Courier New", Courier, monospace';
      sansFont = fontFamily;
      titleFont = '900';
    } else if (styleId === 'scandi-cabin') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#e8f0f7');
      g.addColorStop(1, '#f8fafc');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(44, 44, W - 88, H - 88, 28);
      ctx.stroke();
      textColor = '#0f172a';
      accentColor = '#2563eb';
      subColor = '#475569';
      boxBg = '#ffffff';
      boxBorder = '#cbd5e1';
      fontFamily = sansFont;
      titleFont = '900';
    } else {
      // modern-slate
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const bar = ctx.createLinearGradient(0, 0, 0, H);
      bar.addColorStop(0, '#38bdf8');
      bar.addColorStop(1, '#818cf8');
      ctx.fillStyle = bar;
      ctx.fillRect(0, 0, 22, H);
      textColor = '#f8fafc';
      accentColor = '#38bdf8';
      subColor = '#94a3b8';
      boxBg = 'rgba(255,255,255,0.06)';
      boxBorder = 'rgba(148,163,184,0.28)';
      fontFamily = sansFont;
      titleFont = '900';
    }

    ctx.textAlign = 'center';
    const topY = isTall ? 210 : isSquare ? 115 : 140;

    // 2. Top Kicker / Stamp
    if (kicker.trim()) {
      if (styleId === 'case-dossier') {
        ctx.save();
        ctx.translate(cx, topY);
        ctx.rotate(-0.045);
        ctx.strokeStyle = '#b91c1c';
        ctx.lineWidth = 5;
        ctx.strokeRect(-260, -34, 520, 62);
        ctx.fillStyle = '#b91c1c';
        ctx.font = `900 28px ${fontFamily}`;
        ctx.fillText(kicker.toUpperCase().slice(0, 32), 0, 7);
        ctx.restore();
      } else if (styleId === 'festive-velvet' || styleId === 'midnight-pink' || styleId === 'scandi-cabin') {
        ctx.fillStyle =
          styleId === 'festive-velvet'
            ? 'rgba(153,27,27,0.88)'
            : styleId === 'midnight-pink'
            ? 'rgba(254,4,198,0.22)'
            : '#dbeafe';
        ctx.beginPath();
        ctx.roundRect(cx - 290, topY - 30, 580, 56, 28);
        ctx.fill();
        ctx.fillStyle = styleId === 'scandi-cabin' ? '#1e3a8a' : styleId === 'midnight-pink' ? '#ff6de0' : '#fdf8ee';
        ctx.font = `900 22px ${sansFont}`;
        ctx.fillText(kicker.toUpperCase().slice(0, 38), cx, topY + 6);
      } else {
        ctx.fillStyle = accentColor;
        ctx.font = `800 22px ${sansFont}`;
        ctx.fillText(kicker.toUpperCase().slice(0, 42), cx, topY);
      }
    }

    // 3. Party Title
    const titleSize = isSquare ? 68 : 80;
    ctx.fillStyle = textColor;
    ctx.font = `${titleFont} ${titleSize}px ${fontFamily}`;
    const displayTitle =
      styleId === 'midnight-pink' || styleId === 'editorial-ivory' || styleId === 'case-dossier'
        ? partyTitle.toUpperCase()
        : partyTitle;
    const titleLines = wrapCanvasLines(ctx, displayTitle || 'Party Invitation', W - 180, 3);
    let cursorY = topY + (isSquare ? 95 : 120);
    for (const line of titleLines) {
      ctx.fillText(line, cx, cursorY);
      cursorY += titleSize * 1.1;
    }

    // 4. Subtitle
    if (subtitle.trim()) {
      ctx.fillStyle = subColor;
      ctx.font = `${styleId === 'noir-gold' || styleId === 'festive-velvet' || styleId === 'editorial-ivory' ? 'italic ' : ''}600 30px ${fontFamily}`;
      const subLines = wrapCanvasLines(ctx, subtitle, W - 200, 2);
      cursorY += 10;
      for (const sl of subLines) {
        ctx.fillText(sl, cx, cursorY);
        cursorY += 40;
      }
    }

    // 5. Details Panel
    const details: Array<[string, string]> = [
      ['WHEN', `${prettyDate}  •  ${timeText}`],
      ['WHERE', displayLocation],
    ];
    if (dressCode.trim()) details.push(['DRESS CODE', dressCode.trim()]);
    if (foodDrink.trim()) details.push(['FOOD & DRINKS', foodDrink.trim()]);
    if (extraNote.trim() && !isSquare) details.push(['NOTE', extraNote.trim()]);

    const rowHeight = isSquare ? 92 : isTall ? 128 : 108;
    const boxH = details.length * rowHeight + 44;
    const boxW = W - 180;
    const boxX = 90;
    const boxY = Math.max(cursorY + 36, H * (isTall ? 0.38 : 0.42));

    ctx.fillStyle = boxBg;
    ctx.strokeStyle = boxBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, styleId === 'editorial-ivory' || styleId === 'case-dossier' ? 0 : 28);
    ctx.fill();
    ctx.stroke();

    let dy = boxY + 56;
    for (const [k, v] of details) {
      ctx.fillStyle = accentColor;
      ctx.font = `900 20px ${sansFont}`;
      ctx.fillText(k, cx, dy);
      ctx.fillStyle = textColor;
      ctx.font = `700 30px ${sansFont}`;
      const trimmed = v.length > 44 ? `${v.slice(0, 41)}...` : v;
      ctx.fillText(trimmed, cx, dy + 38);
      dy += rowHeight;
    }

    // 6. RSVP Banner & Host Footer
    const rsvpY = Math.min(H - 135, boxY + boxH + (isTall ? 110 : 78));
    if (rsvpText.trim()) {
      if (styleId === 'midnight-pink' || styleId === 'modern-slate' || styleId === 'case-dossier') {
        ctx.fillStyle = styleId === 'case-dossier' ? '#1c1917' : accentColor;
        ctx.beginPath();
        ctx.roundRect(cx - 300, rsvpY - 34, 600, 66, styleId === 'case-dossier' ? 4 : 33);
        ctx.fill();
        ctx.fillStyle = styleId === 'modern-slate' ? '#0f172a' : styleId === 'case-dossier' ? '#eee4ce' : '#ffffff';
        ctx.font = `900 25px ${sansFont}`;
        ctx.fillText(rsvpText.toUpperCase().slice(0, 38), cx, rsvpY + 8);
      } else {
        ctx.fillStyle = accentColor;
        ctx.font = `900 28px ${sansFont}`;
        ctx.fillText(rsvpText.toUpperCase().slice(0, 42), cx, rsvpY);
      }
    }

    ctx.fillStyle = subColor;
    ctx.globalAlpha = 0.65;
    ctx.font = `800 20px ${sansFont}`;
    ctx.fillText(
      `HOSTED BY ${(hostName || 'YOUR HOST').toUpperCase()}  •  BACKPOCKETMYSTERIES.COM`,
      cx,
      H - 64
    );
    ctx.globalAlpha = 1;

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1)
    );
  };

  const handleDownloadPng = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await renderInviteToBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invite-${partyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${aspect.replace(':', 'x')}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  const handleNativeShare = async () => {
    setIsExporting(true);
    try {
      const blob = await renderInviteToBlob();
      const nav = navigator as any;
      if (blob && nav.share) {
        const file = new File([blob], 'party-invitation.png', { type: 'image/png' });
        if (nav.canShare && nav.canShare({ files: [file] })) {
          await nav.share({
            title: partyTitle,
            text: wording.message,
            files: [file],
          });
          return;
        }
        await nav.share({ title: partyTitle, text: wording.message });
        return;
      }
      await navigator.clipboard.writeText(wording.message);
      setCopiedKey('share');
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      // user cancelled share sheet
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadIcs = () => {
    const cleanDate = (dateIso || '2026-12-19').replace(/-/g, '');
    const matchHour = timeText.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    let hh = 19;
    let mm = 0;
    if (matchHour) {
      hh = parseInt(matchHour[1], 10);
      mm = matchHour[2] ? parseInt(matchHour[2], 10) : 0;
      const mer = (matchHour[3] || '').toLowerCase();
      if (mer === 'pm' && hh < 12) hh += 12;
      if (mer === 'am' && hh === 12) hh = 0;
    }
    const endH = Math.min(23, hh + 3);
    const pad = (n: number) => String(n).padStart(2, '0');
    const dtStart = `${cleanDate}T${pad(hh)}${pad(mm)}00`;
    const dtEnd = `${cleanDate}T${pad(endH)}${pad(mm)}00`;
    const desc = [subtitle, dressCode ? `Dress Code: ${dressCode}` : '', foodDrink ? `Food & Drinks: ${foodDrink}` : '', extraNote]
      .filter(Boolean)
      .join('\\n');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Back Pocket Mysteries//Party Invite Studio//EN',
      'BEGIN:VEVENT',
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${partyTitle}`,
      `LOCATION:${displayLocation}`,
      `DESCRIPTION:${desc}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${partyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      // ignore
    }
  };

  const handleSendEmailPack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    setLeadSubmitting(true);
    setLeadError('');

    const summaryHtml = `
      <p style="margin:0 0 14px 0;color:#334155;font-size:14px;">Here is your ready-to-send invite pack for <strong>${partyTitle}</strong> (${prettyDate} at ${timeText}):</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:14px;">
        <p style="margin:0 0 6px 0;color:#fe04c6;font-size:10px;font-weight:800;text-transform:uppercase;">GROUP-CHAT / TEXT INVITE</p>
        <pre style="margin:0;white-space:pre-wrap;font-family:sans-serif;font-size:13px;color:#1e191c;">${wording.message}</pre>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;">
        <p style="margin:0 0 6px 0;color:#fe04c6;font-size:10px;font-weight:800;text-transform:uppercase;">24-HOUR REMINDER TEXT</p>
        <pre style="margin:0;white-space:pre-wrap;font-family:sans-serif;font-size:13px;color:#1e191c;">${wording.reminder}</pre>
      </div>
    `;

    const res = await sendFreeToolPlanEmailAction({
      email: leadEmail,
      firstName: hostName,
      toolSource: 'tool_invite_generator',
      subject: `💌 Your Ready-To-Send Invite Pack for ${partyTitle}`,
      kicker: 'FREE INVITE STUDIO • BACK POCKET MYSTERIES',
      headline: `Your ${partyTitle} Invite Pack Is Ready!`,
      summaryHtml,
      ctaText: 'Turn This Dinner Into A Custom Murder Mystery (£15) →',
      ctaUrl: `https://backpocketmysteries.com/${locale}/themes?utm_source=tool_invite_generator&utm_medium=email`,
    });

    setLeadSubmitting(false);
    if (!res.success) setLeadError(res.error || 'Could not send invite pack.');
    else setLeadSent(true);
  };

  // Visual Card Styling Classes per Template
  const cardTheme = useMemo(() => {
    switch (styleId) {
      case 'noir-gold':
        return {
          wrap: 'bg-gradient-to-b from-[#26201a] to-[#110f0d] text-[#f8f1e3] font-serif',
          frame: 'border border-[#d4af37]/65 rounded-xl',
          kicker: 'text-[#d4af37] font-sans tracking-[0.22em]',
          title: 'text-[#f8f1e3] font-bold',
          sub: 'italic text-[#d8ccb8]',
          box: 'border-y border-[#d4af37]/30 bg-black/20 font-sans',
          key: 'text-[#d4af37]',
          rsvp: 'text-[#f5d97b] font-sans tracking-[0.14em]',
        };
      case 'festive-velvet':
        return {
          wrap: 'bg-gradient-to-b from-[#164834] to-[#0b291d] text-[#fdf8ee] font-serif',
          frame: 'border-2 border-[#e2bd70]/70 rounded-xl',
          kicker: 'inline-block px-3 py-1 rounded-full bg-[#991b1b]/90 border border-[#e2bd70] text-[#fdf8ee] font-sans tracking-[0.16em]',
          title: 'text-[#fff8e7] font-bold',
          sub: 'italic text-[#d1e7dd]',
          box: 'rounded-xl bg-black/25 border border-[#e2bd70]/35 font-sans',
          key: 'text-[#e2bd70]',
          rsvp: 'text-[#f7d78c] font-sans tracking-[0.12em]',
        };
      case 'editorial-ivory':
        return {
          wrap: 'bg-gradient-to-b from-[#faf7f0] to-[#f3ede0] text-[#181615] font-serif',
          frame: 'border border-[#181615]',
          kicker: 'text-[#57534e] font-sans tracking-[0.26em]',
          title: 'text-[#181615] font-normal uppercase tracking-tight',
          sub: 'italic text-[#57534e]',
          box: 'border-y border-[#181615]/20 font-sans',
          key: 'text-[#78716c]',
          rsvp: 'inline-block px-4 py-1.5 border border-[#181615] text-[#181615] font-sans tracking-[0.16em]',
        };
      case 'midnight-pink':
        return {
          wrap: 'bg-gradient-to-br from-[#1b0b24] to-[#0f0714] text-white border-t-4 border-[#fe04c6]',
          frame: 'border border-[#fe04c6]/25 rounded-xl',
          kicker: 'inline-block px-3 py-1 rounded-full bg-[#fe04c6]/20 border border-[#fe04c6] text-[#ff6de0] tracking-[0.16em]',
          title: 'text-white font-black uppercase tracking-tight',
          sub: 'text-white/80 font-semibold',
          box: 'rounded-2xl bg-white/[0.07] border border-[#fe04c6]/35',
          key: 'text-[#ff6de0]',
          rsvp: 'inline-block px-4 py-1.5 rounded-full bg-[#fe04c6] text-white tracking-[0.14em]',
        };
      case 'case-dossier':
        return {
          wrap: 'bg-gradient-to-b from-[#ede3cc] to-[#e1d2b3] text-[#1c1917] font-mono',
          frame: 'border-2 border-dashed border-[#1c1917]/45',
          kicker: 'inline-block px-3 py-1 border-2 border-[#b91c1c] text-[#b91c1c] -rotate-2 tracking-[0.16em]',
          title: 'text-[#1c1917] font-black uppercase',
          sub: 'text-[#57534e] font-bold',
          box: 'bg-white/45 border border-[#292524] text-left',
          key: 'text-[#b91c1c]',
          rsvp: 'inline-block px-4 py-1.5 bg-[#1c1917] text-[#ede3cc] tracking-[0.12em]',
        };
      case 'scandi-cabin':
        return {
          wrap: 'bg-gradient-to-b from-[#e8f0f7] to-[#f8fafc] text-[#0f172a]',
          frame: 'border border-[#94a3b8] rounded-xl',
          kicker: 'inline-block px-3 py-1 rounded-full bg-[#dbeafe] text-[#1e3a8a] tracking-[0.16em]',
          title: 'text-[#0f172a] font-black tracking-tight',
          sub: 'text-[#475569] font-semibold',
          box: 'rounded-2xl bg-white border border-[#cbd5e1]',
          key: 'text-[#2563eb]',
          rsvp: 'text-[#0f172a] tracking-[0.12em]',
        };
      default:
        return {
          wrap: 'bg-gradient-to-br from-[#0f172a] to-[#1e293b] text-[#f8fafc] border-l-8 border-[#38bdf8]',
          frame: 'border border-white/10 rounded-xl',
          kicker: 'text-[#38bdf8] tracking-[0.2em]',
          title: 'text-white font-black tracking-tight',
          sub: 'text-[#94a3b8] font-medium',
          box: 'rounded-xl bg-white/[0.06] border border-[#94a3b8]/25 text-left',
          key: 'text-[#38bdf8]',
          rsvp: 'inline-block px-4 py-1.5 rounded-lg bg-[#38bdf8] text-[#0f172a] tracking-[0.12em]',
        };
    }
  }, [styleId]);

  const activeWordingText = wording[wordingTab];

  return (
    <div className="space-y-8">
      {/* Occasion Quick Presets Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 sm:p-5 shadow-sm print:hidden">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block mb-2.5">
          Quick-Start Preset (Works For Any Party)
        </span>
        <div className="flex flex-wrap gap-2">
          {OCCASION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                presetId === p.id
                  ? 'bg-brand-dark text-white border-brand-dark shadow-md'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-pink'
              }`}
            >
              {p.emoji} {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Live Visual Studio */}
      <div className="grid lg:grid-cols-12 gap-7 items-start">
        {/* LEFT 6 COLUMNS: Party Details Form */}
        <div className="lg:col-span-6 space-y-5 print:hidden">
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-4">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink block">
              1. Enter Your Party Details
            </span>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Top Kicker / Badge</label>
                <input
                  value={kicker}
                  onChange={(e) => setKicker(e.target.value)}
                  placeholder="You Are Cordially Invited"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Hosted By</label>
                <input
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="Gabby & Luke"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Party Headline</label>
              <input
                value={partyTitle}
                onChange={(e) => setPartyTitle(e.target.value)}
                placeholder="Christmas Eve Manor Dinner"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-black text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Subtitle / Vibe Line (Optional)</label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Glazed Roast Ham, Mulled Wine & Holiday Chaos"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  value={dateIso}
                  onChange={(e) => setDateIso(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Time</label>
                <input
                  value={timeText}
                  onChange={(e) => setTimeText(e.target.value)}
                  placeholder="7:00 PM till late"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-600">Location / Address</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                disabled={hideAddressUntilRsvp}
                placeholder="42 Oxford St, Manchester"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white disabled:opacity-50"
              />
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideAddressUntilRsvp}
                  onChange={(e) => setHideAddressUntilRsvp(e.target.checked)}
                  className="accent-[#fe04c6]"
                />
                <span>Privacy mode: Show &ldquo;Private Address (Shared Upon RSVP)&rdquo;</span>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Dress Code (Optional)</label>
                <input
                  value={dressCode}
                  onChange={(e) => setDressCode(e.target.value)}
                  placeholder="Festive Black-Tie"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">RSVP Instructions</label>
                <input
                  value={rsvpText}
                  onChange={(e) => setRsvpText(e.target.value)}
                  placeholder='Reply "IN" by 14 Dec'
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Food &amp; Drinks / BYOB Note (Optional)</label>
              <input
                value={foodDrink}
                onChange={(e) => setFoodDrink(e.target.value)}
                placeholder="3-Course Dinner Provided • BYOB Fizz"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Extra Note (Optional)</label>
              <input
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="Dietary notes welcome!"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>
          </div>

          {/* Matching Copy-Paste Wording (Text, Email & Reminder) */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                  Matching Copy-Paste Wording
                </span>
                <h2 className="text-lg font-black text-brand-dark uppercase tracking-tight">
                  ✍️ Text, Email &amp; Reminder Copy
                </h2>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {(['classy', 'funny', 'dramatic', 'office-sfw'] as CopyTone[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                      tone === t ? 'bg-brand-dark text-white' : 'text-slate-600 hover:text-brand-dark'
                    }`}
                  >
                    {t === 'office-sfw' ? 'Work SFW' : t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 border-b border-slate-100 pb-2">
              {[
                { id: 'message' as const, label: '💬 Text / Group Chat' },
                { id: 'email' as const, label: '✉️ Email Invite' },
                { id: 'reminder' as const, label: '⏰ 24-Hr Reminder' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWordingTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all ${
                    wordingTab === tab.id
                      ? 'bg-pink-50 text-brand-pink'
                      : 'text-slate-500 hover:text-brand-dark'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 leading-relaxed">
              {activeWordingText}
            </pre>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copyText(wordingTab, activeWordingText)}
                className="px-4 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
              >
                {copiedKey === wordingTab ? 'Copied ✓' : '📋 Copy Wording'}
              </button>
              <a
                href={`mailto:?subject=${encodeURIComponent(`You're Invited: ${partyTitle}`)}&body=${encodeURIComponent(wording.email.replace(/^Subject:.*\n\n/, ''))}`}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black uppercase tracking-wider transition-all"
              >
                ✉️ Open In Email App
              </a>
              <button
                type="button"
                onClick={() =>
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(wording.message)}`,
                    '_blank',
                    'noopener,noreferrer'
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
              >
                💬 WhatsApp
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT 6 COLUMNS (STICKY): Style Picker + Live Invite Preview + Multi-Channel Export */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-5">
          {/* Style & Aspect Ratio Picker */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-5 shadow-sm space-y-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                2. Pick Your Visual Style (Live Preview)
              </span>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {(['4:5', '9:16', '1:1'] as AspectFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setAspect(fmt)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      aspect === fmt ? 'bg-brand-dark text-white' : 'text-slate-600'
                    }`}
                  >
                    {ASPECT_DIMS[fmt].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TEMPLATE_STYLES.map((st) => {
                const active = st.id === styleId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyleId(st.id)}
                    className={`px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                      active
                        ? 'border-brand-pink bg-pink-50/70 ring-1 ring-brand-pink'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: st.swatch }}
                    />
                    <span className="text-[11px] font-black text-slate-800 truncate">
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* LIVE DESIGNED INVITATION PREVIEW CARD */}
          <div className="flex justify-center">
            <div
              className={`w-full ${
                aspect === '9:16' ? 'max-w-[330px]' : 'max-w-[410px]'
              } ${ASPECT_DIMS[aspect].cssAspect} rounded-2xl shadow-2xl relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between text-center transition-all duration-300 ${cardTheme.wrap}`}
            >
              <div className={`absolute inset-3 pointer-events-none ${cardTheme.frame}`} />

              {/* Top Section */}
              <div className="relative z-10 pt-2">
                {kicker.trim() && (
                  <div className={`text-[9px] font-black uppercase ${cardTheme.kicker}`}>
                    {kicker}
                  </div>
                )}
                <h2 className={`text-2xl sm:text-3xl leading-[1.06] mt-3 ${cardTheme.title}`}>
                  {partyTitle || 'Your Party Title'}
                </h2>
                {subtitle.trim() && (
                  <p className={`text-xs mt-2 leading-snug ${cardTheme.sub}`}>{subtitle}</p>
                )}
              </div>

              {/* Middle Details Box */}
              <div className={`relative z-10 p-3.5 sm:p-4 space-y-2.5 my-2 ${cardTheme.box}`}>
                <div>
                  <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${cardTheme.key}`}>
                    When
                  </p>
                  <p className="text-xs sm:text-sm font-bold mt-0.5">
                    {prettyDate} • {timeText}
                  </p>
                </div>
                <div>
                  <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${cardTheme.key}`}>
                    Where
                  </p>
                  <p className="text-xs sm:text-sm font-bold mt-0.5">{displayLocation}</p>
                </div>
                {dressCode.trim() && (
                  <div>
                    <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${cardTheme.key}`}>
                      Dress Code
                    </p>
                    <p className="text-xs sm:text-sm font-bold mt-0.5">{dressCode}</p>
                  </div>
                )}
                {foodDrink.trim() && (
                  <div>
                    <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${cardTheme.key}`}>
                      Food &amp; Drinks
                    </p>
                    <p className="text-xs sm:text-sm font-bold mt-0.5">{foodDrink}</p>
                  </div>
                )}
                {extraNote.trim() && aspect !== '1:1' && (
                  <div>
                    <p className={`text-[9px] font-black uppercase tracking-[0.18em] ${cardTheme.key}`}>
                      Note
                    </p>
                    <p className="text-xs font-bold mt-0.5">{extraNote}</p>
                  </div>
                )}
              </div>

              {/* Bottom RSVP + Brand Footer */}
              <div className="relative z-10 pb-1 space-y-2">
                {rsvpText.trim() && (
                  <div className={`text-[10px] font-black uppercase ${cardTheme.rsvp}`}>
                    {rsvpText}
                  </div>
                )}
                <p className="text-[8px] font-black uppercase tracking-[0.2em] opacity-55">
                  Hosted by {hostName || 'Your Host'} • BackPocketMysteries.com
                </p>
              </div>
            </div>
          </div>

          {/* Multi-Channel Export Bar */}
          <div className="bg-brand-dark text-white rounded-3xl p-5 border-2 border-brand-pink/50 space-y-3 shadow-xl print:hidden">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink block">
              3. Download Or Send Anywhere
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isExporting}
                className="py-3 px-4 rounded-xl bg-brand-pink hover:bg-white text-white hover:text-brand-dark font-black uppercase tracking-wider text-xs transition-all cursor-pointer shadow-lg"
              >
                {isExporting ? 'Rendering...' : `⬇️ Download ${aspect} PNG`}
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={isExporting}
                className="py-3 px-4 rounded-xl bg-white/15 hover:bg-white hover:text-brand-dark text-white font-black uppercase tracking-wider text-xs transition-all cursor-pointer"
              >
                {copiedKey === 'share' ? 'Copied ✓' : '📤 Share / AirDrop'}
              </button>
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all cursor-pointer"
              >
                📅 Save .ics Calendar File
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all cursor-pointer"
              >
                🖨️ Print / Save PDF
              </button>
            </div>
          </div>

          {/* Lead Magnet + Product Bridge */}
          <div className="bg-pink-50/70 rounded-3xl border-2 border-brand-pink/25 p-5 space-y-3 print:hidden">
            <h3 className="text-base font-black text-brand-dark uppercase tracking-tight">
              📧 Email Myself This Invite Pack + 24-Hr Reminder
            </h3>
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
                  className="px-5 py-2.5 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-black uppercase tracking-widest text-xs cursor-pointer transition-all"
                >
                  {leadSubmitting ? 'Sending...' : 'Email Pack →'}
                </button>
              </form>
            )}
            {leadError && <p className="text-xs font-bold text-red-600">{leadError}</p>}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-brand-pink/15 text-xs font-black">
              <Link href={`/${locale}/tools/party-timeline-calculator`} className="text-slate-700 hover:text-brand-pink">
                🍽️ Next: Food, Booze &amp; Cost Split →
              </Link>
              <Link href={`/${locale}/themes`} className="text-brand-pink hover:underline">
                Turn This Night Into A Murder Mystery (£15) →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
