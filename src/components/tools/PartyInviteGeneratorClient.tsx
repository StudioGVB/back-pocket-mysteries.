'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';

type TemplateStyleId =
  | 'bar-receipt'
  | 'supper-club'
  | 'butter-bistro'
  | 'tabloid-front'
  | 'swiss-flyer'
  | 'film-flash'
  | 'vip-ticket';

type AspectFormat = '4:5' | '9:16' | '1:1';
type CopyTone = 'classy' | 'funny' | 'dramatic' | 'office-sfw';
type WordingTab = 'message' | 'email' | 'reminder';

interface OccasionPreset {
  id: string;
  emoji: string;
  label: string;
  defaultStyle: TemplateStyleId;
  defaultTone: CopyTone;
  defaultPhoto: string;
  kicker: string;
  title: string;
  subtitle: string;
  dressCode: string;
  foodDrink: string;
  rsvpText: string;
  extraNote: string;
}

const CURATED_PHOTOS = [
  { label: '🍸 Cocktails', url: '/moodboard/christmas/christmas-cocktails.jpg' },
  { label: '🥂 Friends Toast', url: '/moodboard/christmas/christmas-friends-toast.jpg' },
  { label: '🎭 Masquerade', url: '/hero/05-masquerade.png' },
  { label: '🏔️ Winter Cabin', url: '/moodboard/christmas/main-christmas-cabin.jpg' },
  { label: '🕯️ Dinner Setting', url: '/moodboard/christmas/christmas-setting.jpg' },
];

const OCCASION_PRESETS: OccasionPreset[] = [
  {
    id: 'christmas',
    emoji: '🎄',
    label: 'Christmas / Friendsmas',
    defaultStyle: 'supper-club',
    defaultTone: 'classy',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: 'Supper Club Invitation',
    title: 'Christmas Eve Manor Dinner',
    subtitle: 'Mulled negronis, roast ham & candlelit gossip',
    dressCode: 'Velvet, Black Tie & Gold',
    foodDrink: '3 courses on us • BYOB fizz',
    rsvpText: 'Kindly reply by 14 Dec',
    extraNote: 'Dietary notes welcome',
  },
  {
    id: 'receipt',
    emoji: '🧾',
    label: 'Bar Tab / Drinks Night',
    defaultStyle: 'bar-receipt',
    defaultTone: 'funny',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: '*** ADMIT ONE ***',
    title: "Gabby's Xmas Dinner",
    subtitle: 'Glazed Ham + Mulled Negronis',
    dressCode: 'Festive Black Tie',
    foodDrink: 'Extra fizz welcome',
    rsvpText: 'RSVP by 14 Dec',
    extraNote: 'No refunds on bad alibis',
  },
  {
    id: 'friendsmas',
    emoji: '🧈',
    label: 'Chic Dinner Party',
    defaultStyle: 'butter-bistro',
    defaultTone: 'classy',
    defaultPhoto: '/moodboard/christmas/christmas-setting.jpg',
    kicker: "YOU'RE INVITED",
    title: 'Friendsmas at Ours',
    subtitle: 'Good wine, loud tables & terrible alibis.',
    dressCode: 'Cosy Chic / Winter Neutrals',
    foodDrink: 'Bring your favourite bottle of wine',
    rsvpText: 'Text Gabby "IN" by 12 Dec',
    extraNote: 'Dinner starts promptly at 8',
  },
  {
    id: 'mystery',
    emoji: '🗞️',
    label: 'Murder Mystery',
    defaultStyle: 'tabloid-front',
    defaultTone: 'dramatic',
    defaultPhoto: '/moodboard/christmas/christmas-friends-toast.jpg',
    kicker: 'THE EVENING SCANDAL',
    title: "Murder at Gabby's!",
    subtitle: 'Local friends summoned for dinner, drinks & questioning',
    dressCode: 'Festive Black-Tie',
    foodDrink: 'Dinner & Negronis Provided',
    rsvpText: 'RSVP by 14 Dec or be cast as the victim',
    extraNote: 'Bring a charged phone for clues',
  },
  {
    id: 'nye',
    emoji: '🪩',
    label: "New Year's Eve",
    defaultStyle: 'swiss-flyer',
    defaultTone: 'classy',
    defaultPhoto: '/hero/05-masquerade.png',
    kicker: '2026 → 2027',
    title: 'NYE House Gala',
    subtitle: 'CHAMPAGNE TOWER • DISCO • MIDNIGHT REVEAL',
    dressCode: 'Silver, Black & Sequins',
    foodDrink: 'French 75s + BYOB Fizz',
    rsvpText: 'RSVP by 22 Dec',
    extraNote: 'Countdown toast at midnight',
  },
  {
    id: 'film',
    emoji: '🎞️',
    label: 'Cocktail / Birthday',
    defaultStyle: 'film-flash',
    defaultTone: 'funny',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: 'A GABBY PRODUCTION',
    title: 'Christmas Cocktails & Chaos',
    subtitle: 'Good pours, flash photography & zero chill',
    dressCode: 'Black Tie / Festive Glam',
    foodDrink: 'Signature cocktails provided',
    rsvpText: 'RSVP by 14 Dec',
    extraNote: 'Disposable cameras on the table',
  },
  {
    id: 'ticket',
    emoji: '🏷️',
    label: 'Boxing Day / Office',
    defaultStyle: 'vip-ticket',
    defaultTone: 'office-sfw',
    defaultPhoto: '/moodboard/christmas/main-christmas-cabin.jpg',
    kicker: 'VALID FOR ONE GUEST',
    title: 'Boxing Day Fondue & Games',
    subtitle: 'Warm cider, melted cheese & family whodunnit',
    dressCode: 'Cosy Knits & Smart Casual',
    foodDrink: 'Fondue & Spiced Cider Provided',
    rsvpText: 'RSVP by 20 Dec',
    extraNote: 'Just bring your best poker face',
  },
];

const TEMPLATE_STYLES: Array<{
  id: TemplateStyleId;
  emoji: string;
  label: string;
  swatch: string;
  hasPhoto?: boolean;
}> = [
  { id: 'bar-receipt', emoji: '🧾', label: 'Bar Receipt', swatch: '#faf8f4' },
  { id: 'supper-club', emoji: '🍸', label: 'Soho Oxblood', swatch: '#5e1120' },
  { id: 'butter-bistro', emoji: '🧈', label: 'Butter & Cobalt', swatch: '#f6e79c' },
  { id: 'tabloid-front', emoji: '🗞️', label: 'Tabloid Paper', swatch: '#ece7dc', hasPhoto: true },
  { id: 'swiss-flyer', emoji: '🪩', label: 'Swiss Club Flyer', swatch: '#0b0b0d' },
  { id: 'film-flash', emoji: '🎞️', label: '35mm Film Poster', swatch: '#ff6a00', hasPhoto: true },
  { id: 'vip-ticket', emoji: '🏷️', label: 'Admit-One Ticket', swatch: '#14422e' },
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

function formatShortDate(isoDate: string): { short: string; numeric: string; led: string } {
  const [y, m, d] = (isoDate || '2026-12-19').split('-').map(Number);
  const dt = new Date(y || 2026, (m || 12) - 1, d || 19);
  const wd = dt.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase();
  const mo = dt.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase();
  const dd = String(d || 19).padStart(2, '0');
  const mm = String(m || 12).padStart(2, '0');
  const yy = String(y || 2026).slice(-2);
  return {
    short: `${wd} ${dd} ${mo}`,
    numeric: `${dd}.${mm}`,
    led: `${dd} ${mm} '${yy}`,
  };
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines = 3): string[] {
  const words = (text || '').trim().split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, maxLines);
}

export default function PartyInviteGeneratorClient({ locale = 'en' }: { locale?: string }) {
  const [presetId, setPresetId] = useState('christmas');
  const [styleId, setStyleId] = useState<TemplateStyleId>('supper-club');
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
  const [photoUrl, setPhotoUrl] = useState(OCCASION_PRESETS[0].defaultPhoto);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Lead magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  // Load curated editorial Google Fonts dynamically so both live preview & PNG export look crisp!
  useEffect(() => {
    const id = 'bpm-editorial-invite-fonts';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Anton&family=Caveat:wght@600;700&family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@0,500;0,700;0,900;1,500;1,700&family=Space+Grotesk:wght@400;600;700&family=Space+Mono:wght@400;700&family=Syne:wght@700;800&display=swap';
    document.head.appendChild(link);
  }, []);

  const prettyDate = useMemo(() => formatPrettyDate(dateIso), [dateIso]);
  const shortDate = useMemo(() => formatShortDate(dateIso), [dateIso]);
  const displayLocation = hideAddressUntilRsvp
    ? 'Address Sent on RSVP'
    : location.trim() || 'Location TBC';

  const currentStyleMeta = TEMPLATE_STYLES.find((s) => s.id === styleId) || TEMPLATE_STYLES[0];

  const applyPreset = (p: OccasionPreset) => {
    setPresetId(p.id);
    setStyleId(p.defaultStyle);
    setTone(p.defaultTone);
    setPhotoUrl(p.defaultPhoto);
    setKicker(p.kicker);
    setPartyTitle(p.title);
    setSubtitle(p.subtitle);
    setDressCode(p.dressCode);
    setFoodDrink(p.foodDrink);
    setRsvpText(p.rsvpText);
    setExtraNote(p.extraNote);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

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
        reminder: `👀 TOMORROW NIGHT! Quick reminder that ${partyTitle} kicks off tomorrow (${prettyDate}) at ${timeText} (${displayLocation}).${dressCode ? `\n👗 Dress code: ${dressCode}` : ''}\nCan't wait to see everyone! 🥂`,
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

    return {
      message: `✨ You're Invited: ${partyTitle} ✨\n${subtitle ? `${subtitle}\n` : ''}\nHosted by ${hostName}\n\n📅 When: ${prettyDate} • ${timeText}\n📍 Where: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Please RSVP when you can!'}`,
      email: `Subject: You're Invited: ${partyTitle} (${prettyDate})\n\nDear Friend,\n\nYou are warmly invited to ${partyTitle}, hosted by ${hostName} on ${prettyDate} at ${timeText}.\n\nLocation: ${displayLocation}\n${dressCode ? `Dress Code: ${dressCode}\n` : ''}${foodDrink ? `Food & Drinks: ${foodDrink}\n` : ''}${extraNote ? `Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nWarmly,\n${hostName}`,
      reminder: `✨ Looking forward to tomorrow! Quick reminder that ${partyTitle} starts at ${timeText} (${displayLocation}).${dressCode ? `\n👗 Dress code: ${dressCode}` : ''}\nSee you soon! 🥂`,
    };
  }, [displayLocation, dressCode, extraNote, foodDrink, hostName, partyTitle, prettyDate, rsvpText, subtitle, timeText, tone]);

  // High-Res Pixel-Faithful Canvas Renderer for All 7 Editorial Designs
  const renderInviteToBlob = async (): Promise<Blob | null> => {
    if (document.fonts) {
      await document.fonts.ready;
    }
    const dims = ASPECT_DIMS[aspect];
    const canvas = document.createElement('canvas');
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const W = dims.w;
    const H = dims.h;
    const cx = W / 2;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const im = new window.Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = src;
      });

    const drawCoverImage = (
      img: HTMLImageElement,
      x: number,
      y: number,
      w: number,
      h: number,
      grayscale = false
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      if (grayscale) ctx.filter = 'grayscale(100%) contrast(1.22)';
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      ctx.restore();
    };

    // -----------------------------------------------------------------------
    // 1. THERMAL BAR RECEIPT
    // -----------------------------------------------------------------------
    if (styleId === 'bar-receipt') {
      ctx.fillStyle = '#e5e2dc';
      ctx.fillRect(0, 0, W, H);

      const padX = 80;
      const padY = 64;
      const rx = padX;
      const ry = padY;
      const rw = W - padX * 2;
      const rh = H - padY * 2;
      const tooth = 24;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.16)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = '#faf8f4';
      ctx.beginPath();
      ctx.moveTo(rx, ry + tooth);
      const steps = Math.floor(rw / 36);
      const stepW = rw / steps;
      for (let i = 0; i < steps; i++) {
        ctx.lineTo(rx + i * stepW + stepW / 2, ry);
        ctx.lineTo(rx + (i + 1) * stepW, ry + tooth);
      }
      ctx.lineTo(rx + rw, ry + rh - tooth);
      for (let i = steps; i > 0; i--) {
        ctx.lineTo(rx + i * stepW - stepW / 2, ry + rh);
        ctx.lineTo(rx + (i - 1) * stepW, ry + rh - tooth);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const ink = '#1c1917';
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.font = '700 26px "Space Mono", monospace';
      ctx.fillText((kicker || '*** ADMIT ONE ***').toUpperCase().slice(0, 32), cx, ry + 95);

      ctx.font = '700 54px "Space Mono", monospace';
      const titleLines = wrapLines(ctx, partyTitle.toUpperCase(), rw - 110, 2);
      let y = ry + 170;
      for (const l of titleLines) {
        ctx.fillText(l, cx, y);
        y += 62;
      }

      ctx.font = '400 24px "Space Mono", monospace';
      ctx.fillStyle = '#57534e';
      ctx.fillText(`HOST: ${(hostName || 'YOUR HOST').toUpperCase()}  •  EST. 2026`, cx, y + 10);

      const drawDash = (dy: number) => {
        ctx.save();
        ctx.strokeStyle = 'rgba(28,25,23,0.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(rx + 60, dy);
        ctx.lineTo(rx + rw - 60, dy);
        ctx.stroke();
        ctx.restore();
      };

      let rowY = y + 65;
      drawDash(rowY);
      rowY += 62;

      const rows: Array<[string, string]> = [
        ['01 DATE', shortDate.short],
        ['01 DOORS', timeText.toUpperCase()],
        ['01 VENUE', displayLocation.toUpperCase()],
      ];
      if (dressCode.trim()) rows.push(['01 DRESS', dressCode.toUpperCase()]);
      if (foodDrink.trim()) rows.push(['01 BAR/MENU', foodDrink.toUpperCase()]);
      if (extraNote.trim()) rows.push(['01 NOTE', extraNote.toUpperCase()]);

      ctx.fillStyle = ink;
      const lineStep = aspect === '1:1' ? 56 : 68;
      for (const [k, v] of rows) {
        ctx.textAlign = 'left';
        ctx.font = '700 25px "Space Mono", monospace';
        ctx.fillText(k, rx + 64, rowY);
        ctx.textAlign = 'right';
        ctx.font = '400 25px "Space Mono", monospace';
        ctx.fillText(v.length > 26 ? `${v.slice(0, 23)}...` : v, rx + rw - 64, rowY);
        rowY += lineStep;
      }

      drawDash(rowY - 12);
      rowY += 54;
      ctx.textAlign = 'left';
      ctx.font = '700 32px "Space Mono", monospace';
      ctx.fillText('TOTAL DUE', rx + 64, rowY);
      ctx.textAlign = 'right';
      ctx.fillText('YOUR PRESENCE', rx + rw - 64, rowY);

      if (rsvpText.trim()) {
        rowY += 46;
        ctx.font = '400 24px "Space Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('RSVP', rx + 64, rowY);
        ctx.textAlign = 'right';
        ctx.fillText(rsvpText.toUpperCase().slice(0, 26), rx + rw - 64, rowY);
      }

      const barY = ry + rh - 180;
      drawDash(barY - 38);
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.fillText('THANK YOU — NO REFUNDS ON ALIBIS', cx, barY);

      // Authentic Barcode
      let bx = rx + 80;
      const bw = rw - 160;
      const pattern = [4, 5, 2, 4, 8, 3, 2, 6, 4, 3, 7, 4, 2, 5, 3, 8, 2, 4];
      let idx = 0;
      while (bx < rx + 80 + bw) {
        const wBar = pattern[idx % pattern.length] * 2;
        if (idx % 2 === 0) ctx.fillRect(bx, barY + 22, wBar, 74);
        bx += wBar;
        idx++;
      }
      ctx.font = '400 20px "Space Mono", monospace';
      ctx.fillText('*BACKPOCKETMYSTERIES.COM*', cx, barY + 124);
    }

    // -----------------------------------------------------------------------
    // 2. SOHO OXBLOOD SUPPER CLUB
    // -----------------------------------------------------------------------
    else if (styleId === 'supper-club') {
      ctx.fillStyle = '#f7f1e5';
      ctx.fillRect(0, 0, W, H);
      const ox = '#5e1120';

      ctx.strokeStyle = ox;
      ctx.lineWidth = 3;
      ctx.strokeRect(34, 34, W - 68, H - 68);
      ctx.strokeStyle = 'rgba(94,17,32,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48, 48, W - 96, H - 96);

      // Hand-drawn Martini Coupe + Olive Pick
      ctx.save();
      ctx.strokeStyle = ox;
      ctx.fillStyle = ox;
      ctx.lineWidth = 3.5;
      const my = aspect === '1:1' ? 92 : 120;
      ctx.beginPath();
      ctx.moveTo(cx - 42, my);
      ctx.lineTo(cx + 42, my);
      ctx.lineTo(cx, my + 48);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, my + 48);
      ctx.lineTo(cx, my + 96);
      ctx.moveTo(cx - 24, my + 96);
      ctx.lineTo(cx + 24, my + 96);
      ctx.moveTo(cx + 26, my - 18);
      ctx.lineTo(cx - 4, my + 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 8, my + 8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = ox;
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Grotesk", sans-serif';
      ctx.fillText((kicker || 'SUPPER CLUB INVITATION').toUpperCase(), cx, my + 148);

      ctx.font = `italic 400 ${aspect === '1:1' ? 104 : 124}px "Instrument Serif", Georgia, serif`;
      const lines = wrapLines(ctx, partyTitle, W - 180, 2);
      let y = my + 260;
      for (const l of lines) {
        ctx.fillText(l, cx, y);
        y += aspect === '1:1' ? 100 : 118;
      }

      if (subtitle.trim()) {
        ctx.font = 'italic 500 30px "Playfair Display", Georgia, serif';
        ctx.fillText(subtitle.slice(0, 56), cx, y + 8);
        y += 56;
      }

      const listY = Math.max(y + 26, H * 0.48);
      ctx.strokeStyle = 'rgba(94,17,32,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(100, listY);
      ctx.lineTo(W - 100, listY);
      ctx.stroke();

      const items: Array<[string, string]> = [
        ['DATE', prettyDate],
        ['TIME', timeText],
        ['ADDRESS', displayLocation],
      ];
      if (dressCode.trim()) items.push(['ATTIRE', dressCode]);
      if (foodDrink.trim()) items.push(['NOTES', foodDrink]);

      let ry = listY + 58;
      const step = aspect === '1:1' ? 58 : 74;
      for (const [k, v] of items) {
        ctx.textAlign = 'left';
        ctx.font = '700 21px "Space Grotesk", sans-serif';
        ctx.globalAlpha = 0.72;
        ctx.fillText(k, 108, ry);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'right';
        ctx.font = '600 32px "Playfair Display", Georgia, serif';
        ctx.fillText(v.length > 32 ? `${v.slice(0, 29)}...` : v, W - 108, ry);
        ry += step;
      }

      ctx.beginPath();
      ctx.moveTo(100, ry - 12);
      ctx.lineTo(W - 100, ry - 12);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Grotesk", sans-serif';
      ctx.fillText((rsvpText || 'KINDLY REPLY SOON').toUpperCase(), cx, H - 150);

      ctx.font = '700 72px "Caveat", cursive';
      ctx.fillText(`Love, ${hostName || 'Your Host'}`, cx, H - 82);
    }

    // -----------------------------------------------------------------------
    // 3. BUTTER YELLOW & COBALT BISTRO
    // -----------------------------------------------------------------------
    else if (styleId === 'butter-bistro') {
      ctx.fillStyle = '#f6e79c';
      ctx.fillRect(0, 0, W, H);
      const blue = '#1638b8';

      ctx.strokeStyle = blue;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(38, 38, W - 76, H - 76, 56);
      ctx.stroke();

      ctx.fillStyle = blue;
      ctx.font = '700 24px "Space Grotesk", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`✦ ${(kicker || "YOU'RE INVITED").toUpperCase().slice(0, 20)}`, 84, 106);
      ctx.textAlign = 'right';
      ctx.fillText(`HOSTED BY ${(hostName || 'HOST').toUpperCase().slice(0, 16)}`, W - 84, 106);

      // Minimalist Bow Icon
      ctx.save();
      ctx.strokeStyle = blue;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx - 26, 98, 22, 13, 0.2, 0, Math.PI * 2);
      ctx.ellipse(cx + 26, 98, 22, 13, -0.2, 0, Math.PI * 2);
      ctx.moveTo(cx, 104);
      ctx.lineTo(cx - 14, 130);
      ctx.moveTo(cx, 104);
      ctx.lineTo(cx + 14, 130);
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.font = `italic 400 ${aspect === '1:1' ? 124 : 150}px "Instrument Serif", Georgia, serif`;
      const tLines = wrapLines(ctx, partyTitle, W - 168, 2);
      let y = aspect === '1:1' ? 280 : 340;
      for (const l of tLines) {
        ctx.fillText(l, 84, y);
        y += aspect === '1:1' ? 116 : 138;
      }

      if (subtitle.trim()) {
        ctx.font = '700 32px "Space Grotesk", sans-serif';
        ctx.fillText(subtitle.slice(0, 50), 84, y + 18);
      }

      const stripY = H * 0.54;
      ctx.strokeStyle = blue;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(84, stripY);
      ctx.lineTo(W - 84, stripY);
      ctx.moveTo(84, stripY + 94);
      ctx.lineTo(W - 84, stripY + 94);
      ctx.stroke();

      ctx.font = '800 38px "Syne", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(shortDate.short, 84, stripY + 60);
      ctx.textAlign = 'center';
      ctx.fillText('✦', cx, stripY + 60);
      ctx.textAlign = 'right';
      ctx.fillText(timeText.toUpperCase().slice(0, 14), W - 84, stripY + 60);

      let my = stripY + 158;
      ctx.textAlign = 'left';
      ctx.font = '700 30px "Space Grotesk", sans-serif';
      ctx.fillText(`WHERE: ${displayLocation.slice(0, 38)}`, 84, my);
      if (dressCode.trim()) {
        my += 52;
        ctx.fillText(`WEAR: ${dressCode.slice(0, 38)}`, 84, my);
      }
      if (foodDrink.trim()) {
        my += 52;
        ctx.fillText(`BRING: ${foodDrink.slice(0, 38)}`, 84, my);
      }

      ctx.fillStyle = blue;
      ctx.fillRect(84, H - 156, W - 168, 76);
      ctx.fillStyle = '#f6e79c';
      ctx.textAlign = 'center';
      ctx.font = '700 28px "Space Grotesk", sans-serif';
      ctx.fillText(`${(rsvpText || 'RSVP SOON').toUpperCase().slice(0, 36)} →`, cx, H - 108);
    }

    // -----------------------------------------------------------------------
    // 4. TABLOID NEWSPAPER FRONT PAGE
    // -----------------------------------------------------------------------
    else if (styleId === 'tabloid-front') {
      ctx.fillStyle = '#ece7dc';
      ctx.fillRect(0, 0, W, H);
      const ink = '#141413';

      ctx.strokeStyle = ink;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(52, 54);
      ctx.lineTo(W - 52, 54);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(52, 92);
      ctx.lineTo(W - 52, 92);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 21px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('VOL. XXVI • SPECIAL EDITION', 52, 80);
      ctx.textAlign = 'right';
      ctx.fillText('PRICE: 1 BOTTLE', W - 52, 80);

      ctx.textAlign = 'center';
      ctx.font = '900 66px "Playfair Display", Georgia, serif';
      ctx.fillText((kicker || 'THE EVENING SCANDAL').toUpperCase().slice(0, 24), cx, 164);

      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(52, 184);
      ctx.lineTo(W - 52, 184);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(52, 193);
      ctx.lineTo(W - 52, 193);
      ctx.stroke();

      ctx.font = `400 ${aspect === '1:1' ? 98 : 114}px "Anton", Impact, sans-serif`;
      const hLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 110, 2);
      let hy = 296;
      for (const l of hLines) {
        ctx.fillText(l, cx, hy);
        hy += aspect === '1:1' ? 98 : 110;
      }

      if (subtitle.trim()) {
        ctx.font = 'italic 600 30px "Playfair Display", Georgia, serif';
        ctx.fillText(subtitle.slice(0, 56), cx, hy);
      }

      const colTop = hy + 34;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(52, colTop);
      ctx.lineTo(W - 52, colTop);
      ctx.stroke();

      const colH = H - colTop - 105;
      const photoW = (W - 140) * 0.52;
      const img = await loadImg(photoUrl);
      if (img) {
        drawCoverImage(img, 52, colTop + 26, photoW, colH - 44, true);
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(52, colTop + 26, photoW, colH - 44);

      const rx = 52 + photoW + 34;
      const rw = W - 52 - rx;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - 17, colTop + 26);
      ctx.lineTo(rx - 17, colTop + colH - 18);
      ctx.stroke();

      // Crimson Stamp
      ctx.fillStyle = '#c81e1e';
      ctx.fillRect(rx, colTop + 26, rw, 50);
      ctx.fillStyle = '#ece7dc';
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.fillText('ALIBI REQUIRED', rx + rw / 2, colTop + 59);

      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      let dy = colTop + 124;
      const fields: Array<[string, string]> = [
        ['WHEN:', `${shortDate.short} • ${timeText}`],
        ['SCENE:', displayLocation],
      ];
      if (dressCode.trim()) fields.push(['DISGUISE:', dressCode]);
      if (foodDrink.trim()) fields.push(['PROVISIONS:', foodDrink]);

      for (const [fk, fv] of fields) {
        ctx.font = '700 22px "Space Mono", monospace';
        ctx.fillText(fk, rx, dy);
        ctx.font = '400 24px "Space Mono", monospace';
        const vLines = wrapLines(ctx, fv, rw, 2);
        dy += 32;
        for (const vl of vLines) {
          ctx.fillText(vl, rx, dy);
          dy += 30;
        }
        dy += 18;
      }

      ctx.font = '700 22px "Space Mono", monospace';
      const rLines = wrapLines(ctx, (rsvpText || 'RSVP NOW').toUpperCase(), rw, 2);
      let ry = colTop + colH - 58;
      for (const rl of rLines) {
        ctx.fillText(rl, rx, ry);
        ry += 28;
      }

      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(52, H - 78);
      ctx.lineTo(W - 52, H - 78);
      ctx.stroke();
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`HOSTED BY ${(hostName || 'HOST').toUpperCase()}`, 52, H - 40);
      ctx.textAlign = 'right';
      ctx.fillText('BACKPOCKETMYSTERIES.COM', W - 52, H - 40);
    }

    // -----------------------------------------------------------------------
    // 5. SWISS BRUTALIST CLUB / NYE FLYER
    // -----------------------------------------------------------------------
    else if (styleId === 'swiss-flyer') {
      ctx.fillStyle = '#0b0b0d';
      ctx.fillRect(0, 0, W, H);
      const lime = '#e2ff3b';

      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      const topH = 92;
      const heroH = H * 0.44;
      const footH = 148;
      const midTop = topH + heroH;
      const midH = H - midTop - footH;

      ctx.beginPath();
      ctx.moveTo(0, topH);
      ctx.lineTo(W, topH);
      ctx.moveTo(0, midTop);
      ctx.lineTo(W, midTop);
      ctx.moveTo(0, H - footH);
      ctx.lineTo(W, H - footH);
      ctx.moveTo(cx, midTop);
      ctx.lineTo(cx, H - footH);
      ctx.stroke();

      ctx.fillStyle = '#f4f4f5';
      ctx.font = '400 26px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText((kicker || '2026 → 2027').toUpperCase(), 42, 58);
      ctx.textAlign = 'right';
      ctx.fillText('INVITATION', W - 42, 58);

      // Acid Lime Starburst
      ctx.save();
      ctx.translate(W - 115, topH + 100);
      ctx.fillStyle = lime;
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(12, -12);
      ctx.lineTo(64, 0);
      ctx.lineTo(12, 12);
      ctx.lineTo(0, 64);
      ctx.lineTo(-12, 12);
      ctx.lineTo(-64, 0);
      ctx.lineTo(-12, -12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#f4f4f5';
      ctx.textAlign = 'left';
      ctx.font = `800 ${aspect === '1:1' ? 104 : 124}px "Syne", sans-serif`;
      const tLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 210, 3);
      let y = topH + 140;
      for (const l of tLines) {
        ctx.fillText(l, 42, y);
        y += aspect === '1:1' ? 100 : 118;
      }

      if (subtitle.trim()) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '700 28px "Space Grotesk", sans-serif';
        ctx.fillText(subtitle.toUpperCase().slice(0, 48), 42, midTop - 36);
      }

      // Left Mid Cell: Oversized Numeric Date
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '400 22px "Space Mono", monospace';
      ctx.fillText('DATE / DOORS', 42, midTop + 52);

      ctx.fillStyle = lime;
      ctx.font = '400 164px "Anton", Impact, sans-serif';
      ctx.fillText(shortDate.numeric, 42, midTop + midH * 0.62);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px "Space Grotesk", sans-serif';
      ctx.fillText(timeText.toUpperCase().slice(0, 18), 42, midTop + midH - 42);

      // Right Mid Cell: Venue / Dress / Drinks
      let ry = midTop + 52;
      const rightItems: Array<[string, string]> = [['LOCATION', displayLocation]];
      if (dressCode.trim()) rightItems.push(['DRESS', dressCode]);
      if (foodDrink.trim()) rightItems.push(['DRINKS', foodDrink]);
      for (const [rk, rv] of rightItems) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '400 22px "Space Mono", monospace';
        ctx.fillText(rk, cx + 42, ry);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 32px "Space Grotesk", sans-serif';
        ctx.fillText(rv.slice(0, 24), cx + 42, ry + 40);
        ry += Math.floor((midH - 50) / Math.max(2, rightItems.length));
      }

      // Bottom Split Footer
      const splitX = W * 0.58;
      ctx.fillStyle = lime;
      ctx.fillRect(0, H - footH, splitX, footH);
      ctx.fillStyle = '#0b0b0d';
      ctx.textAlign = 'center';
      ctx.font = '700 32px "Space Mono", monospace';
      ctx.fillText(`${(rsvpText || 'RSVP SOON').toUpperCase().slice(0, 22)} ↗`, splitX / 2, H - footH / 2 + 12);

      ctx.fillStyle = '#ffffff';
      ctx.font = '400 28px "Space Mono", monospace';
      ctx.fillText(`HOST: ${(hostName || 'HOST').toUpperCase().slice(0, 14)}`, splitX + (W - splitX) / 2, H - footH / 2 + 12);
    }

    // -----------------------------------------------------------------------
    // 6. 35MM DISPOSABLE FILM / A24 POSTER
    // -----------------------------------------------------------------------
    else if (styleId === 'film-flash') {
      ctx.fillStyle = '#0d0d0e';
      ctx.fillRect(0, 0, W, H);

      // Kodak Top Strip
      ctx.fillStyle = '#f59e0b';
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PORTRA 400', 48, 62);
      ctx.textAlign = 'center';
      ctx.fillText('◀ 26A ▶', cx, 62);
      ctx.textAlign = 'right';
      ctx.fillText('35MM', W - 48, 62);

      const px = 48;
      const py = 92;
      const pw = W - 96;
      const ph = H - 270;
      const img = await loadImg(photoUrl);
      if (img) {
        drawCoverImage(img, px, py, pw, ph, false);
      } else {
        ctx.fillStyle = '#1f1a1c';
        ctx.fillRect(px, py, pw, ph);
      }

      const grad = ctx.createLinearGradient(0, py, 0, py + ph);
      grad.addColorStop(0, 'rgba(0,0,0,0.18)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.06)');
      grad.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, pw, ph);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px, py, pw, ph);

      // Glowing Retro Orange LED Date Stamp
      ctx.save();
      ctx.fillStyle = '#ff6a00';
      ctx.shadowColor = 'rgba(255,106,0,0.9)';
      ctx.shadowBlur = 18;
      ctx.textAlign = 'right';
      ctx.font = '700 38px "Space Mono", monospace';
      ctx.fillText(shortDate.led, px + pw - 36, py + 62);
      ctx.restore();

      // Editorial A24 Movie Title Bottom-Left of Photo
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f59e0b';
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.fillText((kicker || `A ${hostName} PRODUCTION`).toUpperCase(), px + 40, py + ph - 215);

      ctx.fillStyle = '#ffffff';
      ctx.font = '400 108px "Instrument Serif", Georgia, serif';
      const lines = wrapLines(ctx, partyTitle, pw - 80, 2);
      let ty = py + ph - (lines.length === 2 ? 115 : 40);
      for (const l of lines) {
        ctx.fillText(l, px + 40, ty);
        ty += 98;
      }

      // Credits Strip Bottom
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '400 25px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${shortDate.short} · ${timeText.toUpperCase()}`, 48, H - 108);
      ctx.textAlign = 'right';
      ctx.fillText(displayLocation.toUpperCase().slice(0, 26), W - 48, H - 108);

      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.textAlign = 'left';
      ctx.fillText(`ATTIRE: ${(dressCode || 'DRESS TO IMPRESS').toUpperCase().slice(0, 22)}`, 48, H - 56);
      ctx.textAlign = 'right';
      ctx.fillText((rsvpText || 'RSVP SOON').toUpperCase().slice(0, 24), W - 48, H - 56);
    }

    // -----------------------------------------------------------------------
    // 7. VINTAGE ADMIT-ONE TICKET STUB
    // -----------------------------------------------------------------------
    else {
      ctx.fillStyle = '#f3ead8';
      ctx.fillRect(0, 0, W, H);
      const green = '#14422e';
      const red = '#c43424';

      const stubY = H - 265;
      ctx.strokeStyle = green;
      ctx.lineWidth = 6;
      ctx.strokeRect(56, 56, W - 112, stubY - 96);

      ctx.fillStyle = green;
      ctx.font = '700 24px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('NO. 001926', 96, 118);
      ctx.textAlign = 'right';
      ctx.fillText((kicker || 'VALID FOR ONE GUEST').toUpperCase().slice(0, 24), W - 96, 118);

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(96, 140);
      ctx.lineTo(W - 96, 140);
      ctx.stroke();

      ctx.fillStyle = red;
      ctx.textAlign = 'left';
      ctx.font = `400 ${aspect === '1:1' ? 96 : 112}px "Anton", Impact, sans-serif`;
      const tLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 192, 2);
      let y = 266;
      for (const l of tLines) {
        ctx.fillText(l, 96, y);
        y += aspect === '1:1' ? 96 : 112;
      }

      ctx.fillStyle = green;
      ctx.font = '700 30px "Space Grotesk", sans-serif';
      ctx.fillText(`Hosted by ${hostName}${subtitle ? ` • ${subtitle}` : ''}`.slice(0, 56), 96, y + 10);

      const tblY = Math.max(y + 72, H * 0.44);
      const tblH = 220;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(96, tblY);
      ctx.lineTo(W - 96, tblY);
      ctx.moveTo(96, tblY + tblH / 2);
      ctx.lineTo(W - 96, tblY + tblH / 2);
      ctx.moveTo(96, tblY + tblH);
      ctx.lineTo(W - 96, tblY + tblH);
      ctx.moveTo(cx, tblY);
      ctx.lineTo(cx, tblY + tblH);
      ctx.stroke();

      const cells: Array<[number, number, string, string]> = [
        [110, tblY + 38, 'DATE', shortDate.short],
        [cx + 24, tblY + 38, 'DOORS', timeText],
        [110, tblY + tblH / 2 + 38, 'VENUE', displayLocation],
        [cx + 24, tblY + tblH / 2 + 38, 'DRESS', dressCode || 'Come As You Are'],
      ];
      for (const [x, cy, ck, cv] of cells) {
        ctx.font = '700 20px "Space Mono", monospace';
        ctx.globalAlpha = 0.72;
        ctx.fillText(ck, x, cy);
        ctx.globalAlpha = 1;
        ctx.font = '700 30px "Space Grotesk", sans-serif';
        ctx.fillText(cv.slice(0, 20), x, cy + 40);
      }

      ctx.textAlign = 'center';
      ctx.font = '700 26px "Space Grotesk", sans-serif';
      ctx.fillText((foodDrink || extraNote || 'FOOD & DRINKS PROVIDED').toUpperCase().slice(0, 52), cx, stubY - 82);

      // Perforated Tear Line + Side Notches
      ctx.save();
      ctx.strokeStyle = green;
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(40, stubY);
      ctx.lineTo(W - 40, stubY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#e5e2dc';
      ctx.beginPath();
      ctx.arc(0, stubY, 44, 0, Math.PI * 2);
      ctx.arc(W, stubY, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = green;
      ctx.textAlign = 'left';
      ctx.font = '400 72px "Anton", Impact, sans-serif';
      ctx.fillText('ADMIT ONE', 72, stubY + 124);
      ctx.font = '700 24px "Space Mono", monospace';
      ctx.fillText((rsvpText || 'RSVP SOON').toUpperCase().slice(0, 26), 72, stubY + 174);

      ctx.fillStyle = red;
      ctx.textAlign = 'right';
      ctx.font = '700 26px "Space Mono", monospace';
      ctx.fillText('ROW A · SEAT 01', W - 72, stubY + 114);
      ctx.fillText('★ VIP GUEST ★', W - 72, stubY + 158);
    }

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
      a.download = `invite-${partyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${styleId}.png`;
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
          await nav.share({ title: partyTitle, text: wording.message, files: [file] });
          return;
        }
        await nav.share({ title: partyTitle, text: wording.message });
        return;
      }
      await navigator.clipboard.writeText(wording.message);
      setCopiedKey('share');
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      // cancelled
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
    const desc = [subtitle, dressCode ? `Dress Code: ${dressCode}` : '', foodDrink ? `Food & Drinks: ${foodDrink}` : '', extraNote]
      .filter(Boolean)
      .join('\\n');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Back Pocket Mysteries//Party Invite Studio//EN',
      'BEGIN:VEVENT',
      `DTSTART:${cleanDate}T${pad(hh)}${pad(mm)}00`,
      `DTEND:${cleanDate}T${pad(endH)}${pad(mm)}00`,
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

  const activeWordingText = wording[wordingTab];

  // Render the exact live bespoke graphic invite preview
  const renderLiveCard = () => {
    const sizeClasses = `${aspect === '9:16' ? 'max-w-[320px]' : 'max-w-[390px]'} w-full ${ASPECT_DIMS[aspect].cssAspect} relative overflow-hidden shadow-2xl transition-all duration-300`;

    // 1. THERMAL BAR RECEIPT
    if (styleId === 'bar-receipt') {
      return (
        <div
          className={`${sizeClasses} bg-[#faf8f4] text-[#1c1917] p-6 sm:p-7 flex flex-col justify-between`}
          style={{
            fontFamily: '"Space Mono", monospace',
            clipPath:
              'polygon(0% 10px, 5% 0%, 10% 10px, 15% 0%, 20% 10px, 25% 0%, 30% 10px, 35% 0%, 40% 10px, 45% 0%, 50% 10px, 55% 0%, 60% 10px, 65% 0%, 70% 10px, 75% 0%, 80% 10px, 85% 0%, 90% 10px, 95% 0%, 100% 10px, 100% calc(100% - 10px), 95% 100%, 90% calc(100% - 10px), 85% 100%, 80% calc(100% - 10px), 75% 100%, 70% calc(100% - 10px), 65% 100%, 60% calc(100% - 10px), 55% 100%, 50% calc(100% - 10px), 45% 100%, 40% calc(100% - 10px), 35% 100%, 30% calc(100% - 10px), 25% 100%, 20% calc(100% - 10px), 15% 100%, 10% calc(100% - 10px), 5% 100%, 0% calc(100% - 10px))',
          }}
        >
          <div className="text-center pt-2">
            <div className="text-[10px] tracking-[0.2em] uppercase">{kicker || '*** ADMIT ONE ***'}</div>
            <h2 className="text-xl font-bold tracking-[0.06em] uppercase mt-1 leading-tight">
              {partyTitle || "GABBY'S DINNER"}
            </h2>
            <p className="text-[10px] text-stone-500 mt-1 uppercase">
              HOST: {hostName || 'HOST'} • EST. 2026
            </p>
          </div>

          <div className="my-2">
            <div className="border-t border-dashed border-stone-800/60 my-3" />
            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-2"><span className="font-bold">01 DATE</span><span className="text-right">{shortDate.short}</span></div>
              <div className="flex justify-between gap-2"><span className="font-bold">01 DOORS</span><span className="text-right uppercase">{timeText}</span></div>
              <div className="flex justify-between gap-2"><span className="font-bold">01 VENUE</span><span className="text-right uppercase">{displayLocation}</span></div>
              {dressCode.trim() && <div className="flex justify-between gap-2"><span className="font-bold">01 DRESS</span><span className="text-right uppercase">{dressCode}</span></div>}
              {foodDrink.trim() && <div className="flex justify-between gap-2"><span className="font-bold">01 BAR</span><span className="text-right uppercase">{foodDrink}</span></div>}
            </div>
            <div className="border-t border-dashed border-stone-800/60 my-3" />
            <div className="flex justify-between text-xs font-bold">
              <span>TOTAL DUE</span>
              <span>YOUR PRESENCE</span>
            </div>
            {rsvpText.trim() && (
              <div className="flex justify-between text-[10px] mt-1">
                <span>RSVP</span>
                <span className="uppercase">{rsvpText}</span>
              </div>
            )}
            <div className="border-t border-dashed border-stone-800/60 my-3" />
          </div>

          <div className="text-center pb-2">
            <p className="text-[9.5px] font-bold uppercase">
              {extraNote || 'THANK YOU — NO REFUNDS ON ALIBIS'}
            </p>
            <div
              className="h-9 w-full my-1.5"
              style={{
                background:
                  'repeating-linear-gradient(90deg, #1c1917 0 2px, transparent 2px 5px, #1c1917 5px 6px, transparent 6px 8px, #1c1917 8px 12px, transparent 12px 15px, #1c1917 15px 16px, transparent 16px 20px)',
              }}
            />
            <p className="text-[8.5px] tracking-[0.22em]">*BACKPOCKETMYSTERIES.COM*</p>
          </div>
        </div>
      );
    }

    // 2. SOHO OXBLOOD SUPPER CLUB
    if (styleId === 'supper-club') {
      return (
        <div
          className={`${sizeClasses} bg-[#f7f1e5] text-[#5e1120] p-7 flex flex-col justify-between text-center`}
          style={{ fontFamily: '"Space Grotesk", sans-serif' }}
        >
          <div className="absolute inset-3 border border-[#5e1120] pointer-events-none" />
          <div className="absolute inset-4 border border-[#5e1120]/40 pointer-events-none" />

          <div className="relative z-10 pt-1">
            <svg width="34" height="42" viewBox="0 0 36 44" fill="none" stroke="#5e1120" strokeWidth="1.35" className="mx-auto mb-1.5">
              <path d="M5 7h26L18 23 5 7Z" />
              <line x1="18" y1="23" x2="18" y2="39" />
              <line x1="11" y1="39" x2="25" y2="39" />
              <line x1="25" y1="2" x2="16" y2="16" />
              <circle cx="19" cy="11.5" r="2.6" fill="#5e1120" />
            </svg>
            <div className="text-[9px] font-bold tracking-[0.24em] uppercase">{kicker || 'Supper Club Invitation'}</div>
            <h2
              className="text-[44px] leading-[0.92] mt-2 italic font-normal"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              {partyTitle || 'Christmas Dinner'}
            </h2>
            {subtitle.trim() && (
              <p className="text-xs italic mt-2 opacity-85" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>
                {subtitle}
              </p>
            )}
          </div>

          <div className="relative z-10 border-y border-[#5e1120]/30 py-3 my-2 space-y-2 text-left">
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-70">Date</span>
              <span className="text-xs font-semibold text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{prettyDate}</span>
            </div>
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-70">Time</span>
              <span className="text-xs font-semibold text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{timeText}</span>
            </div>
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-70">Address</span>
              <span className="text-xs font-semibold text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{displayLocation}</span>
            </div>
            {dressCode.trim() && (
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-70">Attire</span>
                <span className="text-xs font-semibold text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{dressCode}</span>
              </div>
            )}
            {foodDrink.trim() && (
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[9px] font-bold tracking-[0.18em] uppercase opacity-70">Notes</span>
                <span className="text-xs font-semibold text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{foodDrink}</span>
              </div>
            )}
          </div>

          <div className="relative z-10 pb-1">
            <div className="text-[9px] font-bold tracking-[0.22em] uppercase mb-1">
              {rsvpText || 'Kindly Reply Soon'}
            </div>
            <div className="text-2xl leading-none" style={{ fontFamily: '"Caveat", cursive' }}>
              Love, {hostName || 'Your Host'}
            </div>
          </div>
        </div>
      );
    }

    // 3. BUTTER YELLOW & COBALT BISTRO
    if (styleId === 'butter-bistro') {
      return (
        <div
          className={`${sizeClasses} bg-[#f6e79c] text-[#1638b8] p-7 flex flex-col justify-between text-left`}
          style={{ fontFamily: '"Space Grotesk", sans-serif' }}
        >
          <div className="absolute inset-3 border-2 border-[#1638b8] rounded-[22px] pointer-events-none" />

          <div className="relative z-10 flex justify-between items-center text-[9.5px] font-bold tracking-[0.14em] uppercase">
            <span>✦ {kicker || "YOU'RE INVITED"}</span>
            <svg width="32" height="18" viewBox="0 0 34 20" fill="none" stroke="#1638b8" strokeWidth="1.8">
              <path d="M17 10 C12 2, 3 2, 4 10 C5 17, 13 15, 17 10 Z" />
              <path d="M17 10 C22 2, 31 2, 30 10 C29 17, 21 15, 17 10 Z" />
              <path d="M17 11 L13 19 M17 11 L21 19" />
            </svg>
            <span>BY {hostName || 'HOST'}</span>
          </div>

          <div className="relative z-10">
            <h2
              className="text-[52px] leading-[0.88] italic font-normal"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              {partyTitle || 'Friendsmas at Ours'}
            </h2>
            {subtitle.trim() && <p className="text-xs font-bold mt-2.5">{subtitle}</p>}
          </div>

          <div className="relative z-10 space-y-3">
            <div
              className="flex justify-between items-center border-y-2 border-[#1638b8] py-2.5 text-sm font-extrabold uppercase"
              style={{ fontFamily: '"Syne", sans-serif' }}
            >
              <span>{shortDate.short}</span>
              <span>✦</span>
              <span>{timeText}</span>
            </div>
            <div className="text-xs font-semibold space-y-1 leading-snug">
              <div><strong>WHERE:</strong> {displayLocation}</div>
              {dressCode.trim() && <div><strong>WEAR:</strong> {dressCode}</div>}
              {foodDrink.trim() && <div><strong>BRING:</strong> {foodDrink}</div>}
            </div>
          </div>

          <div className="relative z-10 bg-[#1638b8] text-[#f6e79c] py-2.5 px-3 text-center text-[11px] font-bold uppercase tracking-[0.14em]">
            {rsvpText || 'RSVP SOON'} →
          </div>
        </div>
      );
    }

    // 4. TABLOID NEWSPAPER FRONT PAGE
    if (styleId === 'tabloid-front') {
      return (
        <div className={`${sizeClasses} bg-[#ece7dc] text-[#141413] p-5 flex flex-col justify-between`}>
          <div>
            <div
              className="flex justify-between text-[8px] font-bold uppercase border-t-[2.5px] border-b border-[#141413] py-1"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <span>VOL. XXVI • SPECIAL EDITION</span>
              <span>PRICE: 1 BOTTLE</span>
            </div>
            <div
              className="text-center text-2xl font-black uppercase tracking-[0.04em] py-1 border-b-[3px] border-double border-[#141413]"
              style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              {kicker || 'THE EVENING SCANDAL'}
            </div>
            <h2
              className="text-center text-4xl leading-[0.94] uppercase mt-2 mb-1"
              style={{ fontFamily: '"Anton", Impact, sans-serif' }}
            >
              {partyTitle || "MURDER AT GABBY'S!"}
            </h2>
            {subtitle.trim() && (
              <p
                className="text-center text-[11px] italic pb-2 border-b border-[#141413]"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                {subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-12 gap-2.5 flex-1 py-2.5 min-h-0">
            <div className="col-span-6 h-full min-h-[160px] overflow-hidden border border-[#141413]">
              <img
                src={photoUrl}
                alt={partyTitle}
                className="w-full h-full object-cover grayscale contrast-125"
              />
            </div>
            <div
              className="col-span-6 border-l border-[#141413] pl-2.5 text-[9.5px] leading-snug flex flex-col justify-between text-left"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <div className="space-y-1.5">
                <div className="bg-[#c81e1e] text-[#ece7dc] py-1 px-1.5 text-center font-bold text-[9px] tracking-[0.1em]">
                  ALIBI REQUIRED
                </div>
                <div><strong>WHEN:</strong><br />{shortDate.short} · {timeText}</div>
                <div><strong>SCENE:</strong><br />{displayLocation}</div>
                {dressCode.trim() && <div><strong>DISGUISE:</strong><br />{dressCode}</div>}
                {foodDrink.trim() && <div><strong>BAR:</strong><br />{foodDrink}</div>}
              </div>
              <div className="border-t border-[#141413] pt-1 font-bold uppercase text-[8.5px]">
                {rsvpText || 'RSVP BEFORE IT IS TOO LATE.'}
              </div>
            </div>
          </div>

          <div
            className="border-t-2 border-[#141413] pt-1.5 flex justify-between text-[8.5px] font-bold uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <span>HOSTED BY {hostName || 'HOST'}</span>
            <span>BACKPOCKETMYSTERIES.COM</span>
          </div>
        </div>
      );
    }

    // 5. SWISS BRUTALIST CLUB / NYE FLYER
    if (styleId === 'swiss-flyer') {
      return (
        <div
          className={`${sizeClasses} bg-[#0b0b0d] text-[#f4f4f5] grid border border-white/70`}
          style={{ gridTemplateRows: '34px 1.2fr 1fr 54px' }}
        >
          <div
            className="flex justify-between items-center px-3.5 border-b border-white/40 text-[9.5px] tracking-[0.14em] uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <span>{kicker || '2026 → 2027'}</span>
            <span>INVITATION</span>
          </div>

          <div className="p-3.5 border-b border-white/40 flex flex-col justify-between text-left">
            <div className="flex justify-between items-start gap-2">
              <h2
                className="text-4xl font-extrabold uppercase leading-[0.88] tracking-tight"
                style={{ fontFamily: '"Syne", sans-serif' }}
              >
                {partyTitle || 'NYE HOUSE GALA'}
              </h2>
              <svg width="36" height="36" viewBox="0 0 42 42" fill="#e2ff3b" className="shrink-0">
                <path d="M21 0 L24 17 L42 21 L24 25 L21 42 L18 25 L0 21 L18 17 Z" />
              </svg>
            </div>
            {subtitle.trim() && (
              <p className="text-[10.5px] font-semibold uppercase text-zinc-400 tracking-wider">
                {subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 border-b border-white/40 text-left">
            <div className="p-3 border-r border-white/40 flex flex-col justify-between">
              <span className="text-[8.5px] uppercase tracking-[0.16em] text-zinc-400" style={{ fontFamily: '"Space Mono", monospace' }}>
                DATE / DOORS
              </span>
              <div className="text-5xl leading-none text-[#e2ff3b]" style={{ fontFamily: '"Anton", Impact, sans-serif' }}>
                {shortDate.numeric}
              </div>
              <div className="text-xs font-bold uppercase">{timeText}</div>
            </div>
            <div className="p-3 flex flex-col justify-between text-xs">
              <div>
                <span className="text-[8px] uppercase tracking-[0.16em] text-zinc-400 block" style={{ fontFamily: '"Space Mono", monospace' }}>LOCATION</span>
                <span className="font-bold leading-tight block">{displayLocation}</span>
              </div>
              {dressCode.trim() && (
                <div>
                  <span className="text-[8px] uppercase tracking-[0.16em] text-zinc-400 block" style={{ fontFamily: '"Space Mono", monospace' }}>DRESS</span>
                  <span className="font-bold leading-tight block">{dressCode}</span>
                </div>
              )}
              {foodDrink.trim() && (
                <div>
                  <span className="text-[8px] uppercase tracking-[0.16em] text-zinc-400 block" style={{ fontFamily: '"Space Mono", monospace' }}>DRINKS</span>
                  <span className="font-bold leading-tight block">{foodDrink}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-12" style={{ fontFamily: '"Space Mono", monospace' }}>
            <div className="col-span-7 bg-[#e2ff3b] text-[#0b0b0d] flex items-center justify-center text-[10px] font-bold uppercase px-2 text-center">
              {rsvpText || 'RSVP SOON'} ↗
            </div>
            <div className="col-span-5 flex items-center justify-center text-[9.5px] uppercase tracking-wider px-2 truncate">
              HOST: {hostName || 'HOST'}
            </div>
          </div>
        </div>
      );
    }

    // 6. 35MM DISPOSABLE FILM / A24 POSTER
    if (styleId === 'film-flash') {
      return (
        <div className={`${sizeClasses} bg-[#0d0d0e] text-white p-4 flex flex-col justify-between`}>
          <div
            className="flex justify-between text-[8.5px] text-amber-400 tracking-[0.16em] pb-2"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <span>PORTRA 400</span>
            <span>◀ 26A ▶</span>
            <span>35MM</span>
          </div>

          <div className="relative flex-1 overflow-hidden border border-white/20">
            <img src={photoUrl} alt={partyTitle} className="w-full h-full object-cover contrast-105" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/85" />
            <div
              className="absolute top-2.5 right-3 text-xs font-bold tracking-wider"
              style={{
                fontFamily: '"Space Mono", monospace',
                color: '#ff6a00',
                textShadow: '0 0 8px rgba(255,106,0,0.85)',
              }}
            >
              {shortDate.led}
            </div>
            <div className="absolute left-3.5 right-3.5 bottom-3.5 text-left">
              <div
                className="text-[9px] tracking-[0.2em] text-amber-400 uppercase mb-1"
                style={{ fontFamily: '"Space Mono", monospace' }}
              >
                {kicker || `A ${hostName} PRODUCTION`}
              </div>
              <h2
                className="text-4xl leading-[0.94] text-white"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                {partyTitle || 'Cocktails & Chaos'}
              </h2>
            </div>
          </div>

          <div
            className="pt-3 space-y-1.5 text-[9px] tracking-[0.12em] uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <div className="flex justify-between gap-2 text-white/90">
              <span>{shortDate.short} · {timeText}</span>
              <span className="truncate">{displayLocation}</span>
            </div>
            <div className="flex justify-between gap-2 text-white/55">
              <span className="truncate">ATTIRE: {dressCode || 'DRESS TO IMPRESS'}</span>
              <span className="truncate">{rsvpText || 'RSVP SOON'}</span>
            </div>
          </div>
        </div>
      );
    }

    // 7. VINTAGE ADMIT-ONE TICKET STUB
    return (
      <div
        className={`${sizeClasses} bg-[#f3ead8] text-[#14422e] p-5 flex flex-col justify-between text-left`}
        style={{ fontFamily: '"Space Grotesk", sans-serif' }}
      >
        <div className="border-2 border-[#14422e] p-4 flex-1 flex flex-col justify-between">
          <div>
            <div
              className="flex justify-between text-[9px] font-bold border-b border-[#14422e] pb-1.5 uppercase"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <span>NO. 001926</span>
              <span>{kicker || 'VALID FOR ONE GUEST'}</span>
            </div>
            <h2
              className="text-4xl leading-[0.95] uppercase text-[#c43424] mt-3 mb-1"
              style={{ fontFamily: '"Anton", Impact, sans-serif' }}
            >
              {partyTitle || 'BOXING DAY FONDUE'}
            </h2>
            <p className="text-[11px] font-bold">
              Hosted by {hostName}{subtitle ? ` • ${subtitle}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-2 border-y border-[#14422e] my-2 text-xs">
            <div className="p-2 border-r border-b border-[#14422e]/40">
              <span className="text-[8px] opacity-70 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DATE</span>
              <span className="font-extrabold">{shortDate.short}</span>
            </div>
            <div className="p-2 border-b border-[#14422e]/40">
              <span className="text-[8px] opacity-70 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DOORS</span>
              <span className="font-extrabold">{timeText}</span>
            </div>
            <div className="p-2 border-r border-[#14422e]/40">
              <span className="text-[8px] opacity-70 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>VENUE</span>
              <span className="font-extrabold">{displayLocation}</span>
            </div>
            <div className="p-2">
              <span className="text-[8px] opacity-70 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DRESS</span>
              <span className="font-extrabold">{dressCode || 'Smart Casual'}</span>
            </div>
          </div>

          <p className="text-[9.5px] font-bold text-center uppercase opacity-80">
            {foodDrink || extraNote || 'FOOD & DRINKS PROVIDED'}
          </p>
        </div>

        <div className="border-t-2 border-dashed border-[#14422e] my-3.5 relative">
          <span className="w-6 h-6 rounded-full bg-slate-100 absolute -left-8 -top-3" />
          <span className="w-6 h-6 rounded-full bg-slate-100 absolute -right-8 -top-3" />
        </div>

        <div className="flex justify-between items-center px-1">
          <div>
            <div className="text-2xl leading-none" style={{ fontFamily: '"Anton", Impact, sans-serif' }}>
              ADMIT ONE
            </div>
            <div className="text-[9px] font-bold uppercase mt-0.5" style={{ fontFamily: '"Space Mono", monospace' }}>
              {rsvpText || 'RSVP SOON'}
            </div>
          </div>
          <div className="text-right text-[9px] font-bold text-[#c43424]" style={{ fontFamily: '"Space Mono", monospace' }}>
            ROW A · SEAT 01<br />★ VIP GUEST ★
          </div>
        </div>
      </div>
    );
  };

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
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Top Line / Masthead</label>
                <input
                  value={kicker}
                  onChange={(e) => setKicker(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Hosted By</label>
                <input
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Party Headline</label>
              <input
                value={partyTitle}
                onChange={(e) => setPartyTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-black text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Subtitle / Vibe Line (Optional)</label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-pink focus:bg-white disabled:opacity-50"
              />
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideAddressUntilRsvp}
                  onChange={(e) => setHideAddressUntilRsvp(e.target.checked)}
                  className="accent-[#fe04c6]"
                />
                <span>Privacy mode: Show &ldquo;Address Sent on RSVP&rdquo;</span>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Dress Code (Optional)</label>
                <input
                  value={dressCode}
                  onChange={(e) => setDressCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">RSVP Instructions</label>
                <input
                  value={rsvpText}
                  onChange={(e) => setRsvpText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Food &amp; Drinks / BYOB Note (Optional)</label>
              <input
                value={foodDrink}
                onChange={(e) => setFoodDrink(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-brand-pink focus:bg-white"
              />
            </div>

            {/* Photo Picker for Photo-Based Templates (Tabloid & 35mm Film Poster) */}
            {currentStyleMeta.hasPhoto && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-brand-dark">
                    📸 Photo For {currentStyleMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1 rounded-lg bg-brand-dark hover:bg-brand-pink text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                  >
                    Upload Your Own Photo
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CURATED_PHOTOS.map((cp) => (
                    <button
                      key={cp.url}
                      type="button"
                      onClick={() => setPhotoUrl(cp.url)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        photoUrl === cp.url
                          ? 'bg-brand-pink text-white border-brand-pink'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-brand-pink'
                      }`}
                    >
                      {cp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Matching Copy-Paste Wording */}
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
                    wordingTab === tab.id ? 'bg-pink-50 text-brand-pink' : 'text-slate-500 hover:text-brand-dark'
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

        {/* RIGHT 6 COLUMNS (STICKY): Style Picker + Live Editorial Card + Multi-Channel Export */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-5">
          {/* Style & Aspect Ratio Picker */}
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-5 shadow-sm space-y-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                2. Pick Your Editorial Style (Live Preview)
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

          {/* LIVE EDITORIAL CARD STAGE */}
          <div className="flex justify-center py-2">{renderLiveCard()}</div>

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
