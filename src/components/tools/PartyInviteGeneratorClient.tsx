'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { sendFreeToolPlanEmailAction } from '@/app/actions/marketing';
import { useLivePricing } from '@/utils/use-live-pricing';

type TemplateStyleId =
  | 'evidence-receipt'
  | 'manor-supper'
  | 'gazette-tabloid'
  | 'swiss-noir'
  | 'evidence-film'
  | 'suspect-ticket';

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
  { label: '🍸 Christmas Cocktails', url: '/moodboard/christmas/christmas-cocktails.jpg' },
  { label: '🥂 Friends Toast', url: '/moodboard/christmas/christmas-friends-toast.jpg' },
  { label: '🎭 Masquerade', url: '/hero/05-masquerade.png' },
  { label: '🏔️ Winter Cabin', url: '/moodboard/christmas/main-christmas-cabin.jpg' },
  { label: '🕯️ Dinner Setting', url: '/moodboard/christmas/christmas-setting.jpg' },
];

const OCCASION_PRESETS: OccasionPreset[] = [
  {
    id: 'christmas-nightmare',
    emoji: '🎄',
    label: 'Christmas Nightmare',
    defaultStyle: 'manor-supper',
    defaultTone: 'dramatic',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: 'Murder & Supper Club',
    title: 'Christmas Eve Manor Dinner',
    subtitle: 'Poisoned negronis, roast ham & dark secrets',
    dressCode: 'Velvet, Black Tie & Gold',
    foodDrink: '3 courses on us • BYOB fizz',
    rsvpText: 'Kindly confirm your alibi by 14 Dec',
    extraNote: 'Dietary notes welcome',
  },
  {
    id: 'evidence-tab',
    emoji: '🧾',
    label: 'Bar Tab / Drinks Night',
    defaultStyle: 'evidence-receipt',
    defaultTone: 'funny',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: 'EVIDENCE #1912 • ALIBI REQUIRED',
    title: 'Christmas Nightmare',
    subtitle: 'Glazed Ham + Mulled Negronis',
    dressCode: 'Festive Black Tie',
    foodDrink: 'Mulled Negronis • BYOB Fizz',
    rsvpText: '14 Dec 2026',
    extraNote: 'Trust no one — no refunds on alibis',
  },
  {
    id: 'tabloid-mystery',
    emoji: '🗞️',
    label: 'Murder Mystery Night',
    defaultStyle: 'gazette-tabloid',
    defaultTone: 'dramatic',
    defaultPhoto: '/moodboard/christmas/christmas-friends-toast.jpg',
    kicker: 'THE BACK POCKET GAZETTE',
    title: "Murder at Gabby's!",
    subtitle: 'Local friends summoned for dinner, drinks & questioning',
    dressCode: 'Festive Black-Tie',
    foodDrink: 'Dinner & Negronis Provided',
    rsvpText: 'RSVP by 14 Dec or be cast as the victim',
    extraNote: 'Bring a charged phone for clues',
  },
  {
    id: 'nye-gala',
    emoji: '🪩',
    label: "New Year's Eve / Villa Glam",
    defaultStyle: 'swiss-noir',
    defaultTone: 'classy',
    defaultPhoto: '/hero/05-masquerade.png',
    kicker: 'CASE 2026',
    title: 'NYE Murder Gala',
    subtitle: 'CHAMPAGNE • SUSPECTS • MIDNIGHT REVEAL',
    dressCode: 'Black, Pink & Sequins',
    foodDrink: 'French 75s + BYOB Fizz',
    rsvpText: 'RSVP by 22 Dec',
    extraNote: 'Midnight countdown reveal',
  },
  {
    id: 'cocktail-film',
    emoji: '🎞️',
    label: 'Cocktails & Birthday',
    defaultStyle: 'evidence-film',
    defaultTone: 'funny',
    defaultPhoto: '/moodboard/christmas/christmas-cocktails.jpg',
    kicker: 'A GABBY MYSTERY NIGHT',
    title: 'Christmas Cocktails & Alibis',
    subtitle: 'Good pours, flash photography & zero chill',
    dressCode: 'Black Tie',
    foodDrink: 'Signature cocktails provided',
    rsvpText: 'RSVP 14 Dec',
    extraNote: 'Charged phone required',
  },
  {
    id: 'suspect-pass',
    emoji: '🏷️',
    label: 'Office / Boxing Day',
    defaultStyle: 'suspect-ticket',
    defaultTone: 'office-sfw',
    defaultPhoto: '/moodboard/christmas/main-christmas-cabin.jpg',
    kicker: 'SUSPECT PASS #01',
    title: 'Christmas Nightmare',
    subtitle: 'Glazed ham, mulled wine & murder',
    dressCode: 'Festive Glam',
    foodDrink: 'Charged phone required for live clues & voting',
    rsvpText: 'RSVP by 14 Dec',
    extraNote: 'Case #1224',
  },
];

const TEMPLATE_STYLES: Array<{
  id: TemplateStyleId;
  emoji: string;
  label: string;
  swatch: string;
  hasPhoto?: boolean;
}> = [
  { id: 'evidence-receipt', emoji: '🧾', label: 'Evidence Receipt', swatch: '#faf8f5' },
  { id: 'manor-supper', emoji: '🍸', label: 'Manor Supper Club', swatch: '#5a101f' },
  { id: 'gazette-tabloid', emoji: '🗞️', label: 'Gazette Tabloid', swatch: '#ece7dc', hasPhoto: true },
  { id: 'swiss-noir', emoji: '🪩', label: 'Swiss Noir & Pink', swatch: '#120d11' },
  { id: 'evidence-film', emoji: '🎞️', label: '35mm Evidence', swatch: '#fe04c6', hasPhoto: true },
  { id: 'suspect-ticket', emoji: '🏷️', label: 'Suspect Ticket', swatch: '#f5efe4' },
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
  const { gbp: liveGbp } = useLivePricing();
  const [presetId, setPresetId] = useState('christmas-nightmare');
  const [styleId, setStyleId] = useState<TemplateStyleId>('manor-supper');
  const [aspect, setAspect] = useState<AspectFormat>('4:5');
  const [tone, setTone] = useState<CopyTone>('dramatic');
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
  const [prefilledFromCalc, setPrefilledFromCalc] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Lead magnet state
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const [leadError, setLeadError] = useState('');

  useEffect(() => {
    const id = 'bpm-editorial-invite-fonts';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Anton&family=Caveat:wght@600;700&family=Instrument+Serif:ital@0;1&family=Playfair+Display:ital,wght@0,500;0,700;0,900;1,500;1,700&family=Space+Grotesk:wght@400;600;700&family=Space+Mono:wght@400;700&family=Syne:wght@700;800&display=swap';
      document.head.appendChild(link);
    }

    // Hydrate from Host Calculator 1-click hand-off query params if present
    const params = new URLSearchParams(window.location.search);
    if (params.size === 0) return;
    const presetParam = params.get('preset');
    if (presetParam) {
      const foundPreset = OCCASION_PRESETS.find((p) => p.id === presetParam);
      if (foundPreset) {
        setPresetId(foundPreset.id);
        setStyleId(foundPreset.defaultStyle);
        setTone(foundPreset.defaultTone);
        setPhotoUrl(foundPreset.defaultPhoto);
        setKicker(foundPreset.kicker);
        setDressCode(foundPreset.dressCode);
      }
    }
    const styleParam = params.get('style') as TemplateStyleId | null;
    if (styleParam && TEMPLATE_STYLES.some((s) => s.id === styleParam)) {
      setStyleId(styleParam);
    }
    const titleParam = params.get('title');
    if (titleParam) setPartyTitle(titleParam);
    const subtitleParam = params.get('subtitle');
    if (subtitleParam) setSubtitle(subtitleParam);
    const timeParam = params.get('time');
    if (timeParam) setTimeText(timeParam);
    const dateParam = params.get('date');
    if (dateParam) setDateIso(dateParam);
    const foodParam = params.get('food');
    if (foodParam) setFoodDrink(foodParam);
    const dressParam = params.get('dress');
    if (dressParam) setDressCode(dressParam);
    const noteParam = params.get('note');
    if (noteParam) setExtraNote(noteParam);
    if (params.get('from') === 'calculator') {
      setPrefilledFromCalc(true);
    }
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
        message: `🚨 YOU'RE INVITED: ${partyTitle.toUpperCase()} 🚨\n${subtitle ? `${subtitle}\n` : ''}\nHosted by ${hostName}!\n\n📅 When: ${prettyDate} • ${timeText}\n📍 Where: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Reply IN asap!'} (or we’re casting you as the victim 😉)`,
        email: `Subject: You're Invited: ${partyTitle} (${prettyDate})\n\nHey!\n\n${hostName} is hosting ${partyTitle}${subtitle ? ` — ${subtitle}` : ''}, and we'd love to see you there!\n\nWhen: ${prettyDate} at ${timeText}\nWhere: ${displayLocation}\n${dressCode ? `Dress Code: ${dressCode}\n` : ''}${foodDrink ? `Food & Drinks: ${foodDrink}\n` : ''}${extraNote ? `Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nCan't wait,\n${hostName}`,
        reminder: `👀 TOMORROW NIGHT! Quick reminder that ${partyTitle} kicks off tomorrow (${prettyDate}) at ${timeText} (${displayLocation}).${dressCode ? `\n👗 Dress code: ${dressCode}` : ''}\nBring a charged phone & your best poker face! 🥂`,
      };
    }

    if (tone === 'dramatic') {
      return {
        message: `🕯️ CONFIDENTIAL SUMMONS: ${partyTitle.toUpperCase()} 🕯️\n${subtitle ? `_${subtitle}_\n` : ''}\nYour presence is requested by ${hostName}.\n\n📅 Date: ${prettyDate} at ${timeText}\n📍 Scene: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Confirm your alibi immediately.'}\nTrust no one.`,
        email: `Subject: Confidential Summons: ${partyTitle} (${prettyDate})\n\nDear Suspect,\n\nYou are summoned to ${partyTitle}, hosted by ${hostName} on ${prettyDate} at ${timeText} (${displayLocation}).\n\n${dressCode ? `Attire: ${dressCode}\n` : ''}${foodDrink ? `Provisions: ${foodDrink}\n` : ''}${extraNote ? `Briefing Note: ${extraNote}\n` : ''}\n${rsvpText}\n\nWatch your back,\n${hostName}`,
        reminder: `🚨 24 HOURS TO GO — ${partyTitle} begins tomorrow (${prettyDate}) at ${timeText} at ${displayLocation}.${dressCode ? `\n🎭 Attire: ${dressCode}` : ''}\nBring a charged phone for live clues & voting! 🕵️‍♀️`,
      };
    }

    if (tone === 'office-sfw') {
      return {
        message: `✨ Team Social Invite: ${partyTitle} ✨\n${subtitle ? `${subtitle}\n` : ''}\n📅 Date: ${prettyDate} • ${timeText}\n📍 Location: ${displayLocation}\n${optionalLines}\n\n👉 ${rsvpText || 'Please confirm attendance so we can finalise roles.'}`,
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

  // High-Res Pixel-Faithful On-Brand Canvas Renderer for All 6 Editorial Designs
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
    const PINK = '#fe04c6';
    const NOIR = '#141013';

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const im = new window.Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = src;
      });

    const [logoDarkImg, logoWhiteImg] = await Promise.all([
      loadImg('/logo-horizontal.png'),
      loadImg('/logo-horizontal-white.png'),
    ]);

    const drawLogo = (
      img: HTMLImageElement | null,
      x: number,
      y: number,
      targetH: number,
      align: 'left' | 'center' | 'right' = 'center',
      alpha = 1
    ) => {
      if (!img || !img.naturalHeight) return;
      const w = (img.naturalWidth / img.naturalHeight) * targetH;
      const drawX = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, drawX, y, w, targetH);
      ctx.restore();
    };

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
    // 1. CASE EVIDENCE RECEIPT (ON-BRAND NOIR + #FE04C6)
    // -----------------------------------------------------------------------
    if (styleId === 'evidence-receipt') {
      ctx.fillStyle = '#e6e2dc';
      ctx.fillRect(0, 0, W, H);

      const padX = 80;
      const padY = 64;
      const rx = padX;
      const ry = padY;
      const rw = W - padX * 2;
      const rh = H - padY * 2;
      const tooth = 24;

      ctx.save();
      ctx.shadowColor = 'rgba(20,16,19,0.18)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = '#faf8f5';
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

      drawLogo(logoDarkImg, cx, ry + 56, 54, 'center');

      // Hot-pink rectangular evidence stamp
      const stampText = (kicker || 'EVIDENCE #1912 • ALIBI REQUIRED').toUpperCase().slice(0, 34);
      ctx.strokeStyle = PINK;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(cx - 290, ry + 130, 580, 48);
      ctx.fillStyle = PINK;
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.fillText(stampText, cx, ry + 162);

      ctx.fillStyle = NOIR;
      ctx.font = '700 50px "Space Mono", monospace';
      const titleLines = wrapLines(ctx, partyTitle.toUpperCase(), rw - 110, 2);
      let y = ry + 242;
      for (const l of titleLines) {
        ctx.fillText(l, cx, y);
        y += 58;
      }

      ctx.font = '400 22px "Space Mono", monospace';
      ctx.fillStyle = '#57534e';
      ctx.fillText(`HOST: ${(hostName || 'YOUR HOST').toUpperCase()}  •  TABLE 01`, cx, y + 6);

      const drawDash = (dy: number) => {
        ctx.save();
        ctx.strokeStyle = 'rgba(20,16,19,0.45)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(rx + 60, dy);
        ctx.lineTo(rx + rw - 60, dy);
        ctx.stroke();
        ctx.restore();
      };

      let rowY = y + 54;
      drawDash(rowY);
      rowY += 56;

      const rows: Array<[string, string]> = [
        ['01 DATE', shortDate.short],
        ['01 DOORS', timeText.toUpperCase()],
        ['01 SCENE', displayLocation.toUpperCase()],
      ];
      if (dressCode.trim()) rows.push(['01 DISGUISE', dressCode.toUpperCase()]);
      if (foodDrink.trim()) rows.push(['01 BAR TAB', foodDrink.toUpperCase()]);

      ctx.fillStyle = NOIR;
      const lineStep = aspect === '1:1' ? 52 : 66;
      for (const [k, v] of rows) {
        ctx.textAlign = 'left';
        ctx.font = '700 24px "Space Mono", monospace';
        ctx.fillText(k, rx + 64, rowY);
        ctx.textAlign = 'right';
        ctx.font = '400 24px "Space Mono", monospace';
        ctx.fillText(v.length > 26 ? `${v.slice(0, 23)}...` : v, rx + rw - 64, rowY);
        rowY += lineStep;
      }

      drawDash(rowY - 12);
      rowY += 52;
      ctx.fillStyle = PINK;
      ctx.textAlign = 'left';
      ctx.font = '700 30px "Space Mono", monospace';
      ctx.fillText('SUSPECT FEE', rx + 64, rowY);
      ctx.textAlign = 'right';
      ctx.fillText('YOUR PRESENCE', rx + rw - 64, rowY);

      if (rsvpText.trim()) {
        rowY += 44;
        ctx.fillStyle = NOIR;
        ctx.font = '400 22px "Space Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('CONFIRM ALIBI', rx + 64, rowY);
        ctx.textAlign = 'right';
        ctx.fillText(rsvpText.toUpperCase().slice(0, 26), rx + rw - 64, rowY);
      }

      const barY = ry + rh - 175;
      drawDash(barY - 36);
      ctx.fillStyle = NOIR;
      ctx.textAlign = 'center';
      ctx.font = '700 21px "Space Mono", monospace';
      ctx.fillText((extraNote || 'TRUST NO ONE — NO REFUNDS ON ALIBIS').toUpperCase().slice(0, 42), cx, barY);

      let bx = rx + 80;
      const bw = rw - 160;
      const pattern = [4, 5, 2, 4, 8, 3, 2, 6, 4, 3, 7, 4, 2, 5, 3, 8, 2, 4];
      let idx = 0;
      while (bx < rx + 80 + bw) {
        const wBar = pattern[idx % pattern.length] * 2;
        if (idx % 2 === 0) ctx.fillRect(bx, barY + 22, wBar, 72);
        bx += wBar;
        idx++;
      }
      ctx.font = '400 20px "Space Mono", monospace';
      ctx.fillText('*BACKPOCKETMYSTERIES.COM*', cx, barY + 122);
    }

    // -----------------------------------------------------------------------
    // 2. CHRISTMAS MANOR SUPPER CLUB (OXBLOOD + NOIR + PINK OLIVE + LOGO)
    // -----------------------------------------------------------------------
    else if (styleId === 'manor-supper') {
      ctx.fillStyle = '#f7f1e6';
      ctx.fillRect(0, 0, W, H);
      const ox = '#5a101f';

      ctx.strokeStyle = ox;
      ctx.lineWidth = 4;
      ctx.strokeRect(34, 34, W - 68, H - 68);
      ctx.strokeStyle = 'rgba(90,16,31,0.4)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48, 48, W - 96, H - 96);

      // Martini Coupe with Brand-Pink Olive
      ctx.save();
      ctx.strokeStyle = ox;
      ctx.lineWidth = 3.5;
      const my = aspect === '1:1' ? 88 : 114;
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
      ctx.fillStyle = PINK;
      ctx.beginPath();
      ctx.arc(cx + 8, my + 8, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = ox;
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Grotesk", sans-serif';
      ctx.fillText((kicker || 'MURDER & SUPPER CLUB').toUpperCase(), cx, my + 146);

      ctx.fillStyle = NOIR;
      ctx.font = `italic 400 ${aspect === '1:1' ? 102 : 122}px "Instrument Serif", Georgia, serif`;
      const lines = wrapLines(ctx, partyTitle, W - 180, 2);
      let y = my + 256;
      for (const l of lines) {
        ctx.fillText(l, cx, y);
        y += aspect === '1:1' ? 98 : 114;
      }

      if (subtitle.trim()) {
        ctx.fillStyle = ox;
        ctx.font = 'italic 500 29px "Playfair Display", Georgia, serif';
        ctx.fillText(subtitle.slice(0, 56), cx, y + 6);
        y += 52;
      }

      const listY = Math.max(y + 24, H * 0.47);
      ctx.strokeStyle = 'rgba(90,16,31,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(100, listY);
      ctx.lineTo(W - 100, listY);
      ctx.stroke();

      const items: Array<[string, string]> = [
        ['DATE', prettyDate],
        ['DOORS', timeText],
        ['MANOR', displayLocation],
      ];
      if (dressCode.trim()) items.push(['ATTIRE', dressCode]);
      if (foodDrink.trim()) items.push(['NOTES', foodDrink]);

      let ry = listY + 56;
      const step = aspect === '1:1' ? 56 : 72;
      for (const [k, v] of items) {
        ctx.fillStyle = ox;
        ctx.textAlign = 'left';
        ctx.font = '700 21px "Space Grotesk", sans-serif';
        ctx.globalAlpha = 0.72;
        ctx.fillText(k, 108, ry);
        ctx.globalAlpha = 1;
        ctx.fillStyle = NOIR;
        ctx.textAlign = 'right';
        ctx.font = '600 31px "Playfair Display", Georgia, serif';
        ctx.fillText(v.length > 32 ? `${v.slice(0, 29)}...` : v, W - 108, ry);
        ry += step;
      }

      ctx.beginPath();
      ctx.moveTo(100, ry - 12);
      ctx.lineTo(W - 100, ry - 12);
      ctx.stroke();

      ctx.fillStyle = ox;
      ctx.textAlign = 'center';
      ctx.font = '700 21px "Space Grotesk", sans-serif';
      ctx.fillText((rsvpText || 'KINDLY CONFIRM YOUR ALIBI').toUpperCase(), cx, H - 178);

      ctx.font = '700 66px "Caveat", cursive';
      ctx.fillText(`Watch your back, ${hostName || 'Your Host'}`, cx, H - 114);

      drawLogo(logoDarkImg, cx, H - 94, 34, 'center', 0.8);
    }

    // -----------------------------------------------------------------------
    // 3. BACK POCKET GAZETTE TABLOID FRONT PAGE
    // -----------------------------------------------------------------------
    else if (styleId === 'gazette-tabloid') {
      ctx.fillStyle = '#ece7dc';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = NOIR;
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

      ctx.fillStyle = NOIR;
      ctx.font = '700 21px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('VOL. XXVI • SPECIAL EDITION', 52, 80);
      ctx.textAlign = 'right';
      ctx.fillText('PRICE: 1 BOTTLE', W - 52, 80);

      ctx.textAlign = 'center';
      ctx.font = '900 58px "Playfair Display", Georgia, serif';
      ctx.fillText((kicker || 'THE BACK POCKET GAZETTE').toUpperCase().slice(0, 26), cx, 160);

      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(52, 180);
      ctx.lineTo(W - 52, 180);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(52, 189);
      ctx.lineTo(W - 52, 189);
      ctx.stroke();

      ctx.font = `400 ${aspect === '1:1' ? 96 : 112}px "Anton", Impact, sans-serif`;
      const hLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 110, 2);
      let hy = 290;
      for (const l of hLines) {
        ctx.fillText(l, cx, hy);
        hy += aspect === '1:1' ? 96 : 108;
      }

      if (subtitle.trim()) {
        ctx.font = 'italic 600 29px "Playfair Display", Georgia, serif';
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
      if (img) drawCoverImage(img, 52, colTop + 26, photoW, colH - 44, true);
      ctx.strokeStyle = NOIR;
      ctx.lineWidth = 3;
      ctx.strokeRect(52, colTop + 26, photoW, colH - 44);

      const rx = 52 + photoW + 34;
      const rw = W - 52 - rx;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - 17, colTop + 26);
      ctx.lineTo(rx - 17, colTop + colH - 18);
      ctx.stroke();

      // Brand-Pink Prime Suspect Stamp
      ctx.fillStyle = PINK;
      ctx.fillRect(rx, colTop + 26, rw, 52);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Space Mono", monospace';
      ctx.fillText('PRIME SUSPECT', rx + rw / 2, colTop + 60);

      ctx.fillStyle = NOIR;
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
        dy += 16;
      }

      ctx.font = '700 21px "Space Mono", monospace';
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
      ctx.fillText(`HOSTED BY ${(hostName || 'HOST').toUpperCase()}`, 52, H - 38);
      drawLogo(logoDarkImg, W - 52, H - 64, 34, 'right');
    }

    // -----------------------------------------------------------------------
    // 4. SWISS NOIR & HOT PINK FLYER
    // -----------------------------------------------------------------------
    else if (styleId === 'swiss-noir') {
      ctx.fillStyle = '#120d11';
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      const topH = 98;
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

      drawLogo(logoWhiteImg, 42, 30, 38, 'left');
      ctx.fillStyle = '#f4f4f5';
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText((kicker || 'CASE 2026').toUpperCase().slice(0, 18), W - 42, 58);

      // Brand-Pink Starburst
      ctx.save();
      ctx.translate(W - 108, topH + 96);
      ctx.fillStyle = PINK;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.lineTo(11, -11);
      ctx.lineTo(58, 0);
      ctx.lineTo(11, 11);
      ctx.lineTo(0, 58);
      ctx.lineTo(-11, 11);
      ctx.lineTo(-58, 0);
      ctx.lineTo(-11, -11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = `800 ${aspect === '1:1' ? 94 : 108}px "Syne", sans-serif`;
      const tLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 230, 3);
      let y = topH + 130;
      for (const l of tLines) {
        ctx.fillText(l, 42, y);
        y += aspect === '1:1' ? 92 : 104;
      }

      if (subtitle.trim()) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '700 27px "Space Grotesk", sans-serif';
        ctx.fillText(subtitle.toUpperCase().slice(0, 48), 42, midTop - 36);
      }

      ctx.fillStyle = '#a1a1aa';
      ctx.font = '400 22px "Space Mono", monospace';
      ctx.fillText('DATE / DOORS', 42, midTop + 52);

      ctx.fillStyle = PINK;
      ctx.font = '400 164px "Anton", Impact, sans-serif';
      ctx.fillText(shortDate.numeric, 42, midTop + midH * 0.62);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px "Space Grotesk", sans-serif';
      ctx.fillText(timeText.toUpperCase().slice(0, 18), 42, midTop + midH - 42);

      let ry = midTop + 52;
      const rightItems: Array<[string, string]> = [['SCENE', displayLocation]];
      if (dressCode.trim()) rightItems.push(['DRESS', dressCode]);
      if (foodDrink.trim()) rightItems.push(['BAR', foodDrink]);
      for (const [rk, rv] of rightItems) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '400 22px "Space Mono", monospace';
        ctx.fillText(rk, cx + 42, ry);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 32px "Space Grotesk", sans-serif';
        ctx.fillText(rv.slice(0, 24), cx + 42, ry + 40);
        ry += Math.floor((midH - 50) / Math.max(2, rightItems.length));
      }

      const splitX = W * 0.58;
      ctx.fillStyle = PINK;
      ctx.fillRect(0, H - footH, splitX, footH);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 31px "Space Mono", monospace';
      ctx.fillText(`${(rsvpText || 'RSVP SOON').toUpperCase().slice(0, 22)} ↗`, splitX / 2, H - footH / 2 + 12);

      ctx.fillStyle = '#ffffff';
      ctx.font = '400 26px "Space Mono", monospace';
      ctx.fillText(`HOST: ${(hostName || 'HOST').toUpperCase().slice(0, 14)}`, splitX + (W - splitX) / 2, H - footH / 2 + 12);
    }

    // -----------------------------------------------------------------------
    // 5. 35MM EVIDENCE FILM POSTER
    // -----------------------------------------------------------------------
    else if (styleId === 'evidence-film') {
      ctx.fillStyle = '#120d11';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = PINK;
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('EVIDENCE 400', 48, 62);
      ctx.textAlign = 'center';
      ctx.fillText('◀ EXHIBIT A ▶', cx, 62);
      ctx.textAlign = 'right';
      ctx.fillText('35MM', W - 48, 62);

      const px = 48;
      const py = 92;
      const pw = W - 96;
      const ph = H - 270;
      const img = await loadImg(photoUrl);
      if (img) drawCoverImage(img, px, py, pw, ph, false);
      else {
        ctx.fillStyle = '#1f1a1c';
        ctx.fillRect(px, py, pw, ph);
      }

      const grad = ctx.createLinearGradient(0, py, 0, py + ph);
      grad.addColorStop(0, 'rgba(18,13,17,0.2)');
      grad.addColorStop(0.45, 'rgba(18,13,17,0.05)');
      grad.addColorStop(1, 'rgba(18,13,17,0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, pw, ph);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px, py, pw, ph);

      ctx.save();
      ctx.fillStyle = '#ff6a00';
      ctx.shadowColor = 'rgba(255,106,0,0.9)';
      ctx.shadowBlur = 18;
      ctx.textAlign = 'right';
      ctx.font = '700 36px "Space Mono", monospace';
      ctx.fillText(shortDate.led, px + pw - 36, py + 62);
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.fillStyle = PINK;
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.fillText((kicker || `A ${hostName} MYSTERY NIGHT`).toUpperCase(), px + 40, py + ph - 215);

      ctx.fillStyle = '#ffffff';
      ctx.font = '400 108px "Instrument Serif", Georgia, serif';
      const lines = wrapLines(ctx, partyTitle, pw - 80, 2);
      let ty = py + ph - (lines.length === 2 ? 115 : 40);
      for (const l of lines) {
        ctx.fillText(l, px + 40, ty);
        ty += 98;
      }

      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '400 24px "Space Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${shortDate.short} · ${timeText.toUpperCase()}`, 48, H - 110);
      ctx.textAlign = 'right';
      ctx.fillText(displayLocation.toUpperCase().slice(0, 26), W - 48, H - 110);

      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.textAlign = 'left';
      ctx.fillText(
        `ATTIRE: ${(dressCode || 'BLACK TIE').toUpperCase().slice(0, 18)} · ${(rsvpText || 'RSVP').toUpperCase().slice(0, 14)}`,
        48,
        H - 54
      );
      drawLogo(logoWhiteImg, W - 48, H - 82, 34, 'right');
    }

    // -----------------------------------------------------------------------
    // 6. SUSPECT ADMIT-ONE TICKET (NOIR + HOT PINK + BRAND LOGO)
    // -----------------------------------------------------------------------
    else {
      ctx.fillStyle = '#f5efe4';
      ctx.fillRect(0, 0, W, H);

      const stubY = H - 265;
      ctx.strokeStyle = NOIR;
      ctx.lineWidth = 6;
      ctx.strokeRect(56, 56, W - 112, stubY - 96);

      drawLogo(logoDarkImg, 96, 84, 38, 'left');
      ctx.fillStyle = NOIR;
      ctx.font = '700 24px "Space Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText((kicker || 'SUSPECT PASS #01').toUpperCase().slice(0, 24), W - 96, 112);

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(96, 140);
      ctx.lineTo(W - 96, 140);
      ctx.stroke();

      ctx.fillStyle = PINK;
      ctx.textAlign = 'left';
      ctx.font = `400 ${aspect === '1:1' ? 96 : 112}px "Anton", Impact, sans-serif`;
      const tLines = wrapLines(ctx, partyTitle.toUpperCase(), W - 192, 2);
      let y = 266;
      for (const l of tLines) {
        ctx.fillText(l, 96, y);
        y += aspect === '1:1' ? 96 : 112;
      }

      ctx.fillStyle = NOIR;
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
        [110, tblY + tblH / 2 + 38, 'SCENE', displayLocation],
        [cx + 24, tblY + tblH / 2 + 38, 'DISGUISE', dressCode || 'Festive Glam'],
      ];
      for (const [x, cy, ck, cv] of cells) {
        ctx.font = '700 20px "Space Mono", monospace';
        ctx.globalAlpha = 0.65;
        ctx.fillText(ck, x, cy);
        ctx.globalAlpha = 1;
        ctx.font = '700 30px "Space Grotesk", sans-serif';
        ctx.fillText(cv.slice(0, 20), x, cy + 40);
      }

      ctx.textAlign = 'center';
      ctx.font = '700 25px "Space Grotesk", sans-serif';
      ctx.fillText(
        (foodDrink || 'CHARGED PHONE REQUIRED FOR LIVE CLUES & VOTING').toUpperCase().slice(0, 52),
        cx,
        stubY - 82
      );

      ctx.save();
      ctx.strokeStyle = NOIR;
      ctx.lineWidth = 5;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(40, stubY);
      ctx.lineTo(W - 40, stubY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#e6e2dc';
      ctx.beginPath();
      ctx.arc(0, stubY, 44, 0, Math.PI * 2);
      ctx.arc(W, stubY, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = NOIR;
      ctx.textAlign = 'left';
      ctx.font = '400 66px "Anton", Impact, sans-serif';
      ctx.fillText('ADMIT ONE SUSPECT', 72, stubY + 122);
      ctx.font = '700 24px "Space Mono", monospace';
      ctx.fillText((rsvpText || 'RSVP SOON').toUpperCase().slice(0, 26), 72, stubY + 172);

      ctx.fillStyle = PINK;
      ctx.textAlign = 'right';
      ctx.font = '700 25px "Space Mono", monospace';
      ctx.fillText((extraNote || 'CASE #1224').toUpperCase().slice(0, 16), W - 72, stubY + 114);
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
      a.download = `back-pocket-invite-${partyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${styleId}.png`;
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
        const file = new File([blob], 'back-pocket-invitation.png', { type: 'image/png' });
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
      ctaText: `Turn This Dinner Into A Custom Murder Mystery (From £${liveGbp.basic}) →`,
      ctaUrl: `https://backpocketmysteries.com/${locale}/themes?utm_source=tool_invite_generator&utm_medium=email`,
    });

    setLeadSubmitting(false);
    if (!res.success) setLeadError(res.error || 'Could not send invite pack.');
    else setLeadSent(true);
  };

  const activeWordingText = wording[wordingTab];

  // Live On-Brand Editorial Preview Card
  const renderLiveCard = () => {
    const sizeClasses = `${aspect === '9:16' ? 'max-w-[320px]' : 'max-w-[390px]'} w-full ${ASPECT_DIMS[aspect].cssAspect} relative overflow-hidden shadow-2xl transition-all duration-300`;

    // 1. CASE EVIDENCE RECEIPT
    if (styleId === 'evidence-receipt') {
      return (
        <div
          className={`${sizeClasses} bg-[#faf8f5] text-[#141013] p-6 sm:p-7 flex flex-col justify-between`}
          style={{
            fontFamily: '"Space Mono", monospace',
            clipPath:
              'polygon(0% 10px, 5% 0%, 10% 10px, 15% 0%, 20% 10px, 25% 0%, 30% 10px, 35% 0%, 40% 10px, 45% 0%, 50% 10px, 55% 0%, 60% 10px, 65% 0%, 70% 10px, 75% 0%, 80% 10px, 85% 0%, 90% 10px, 95% 0%, 100% 10px, 100% calc(100% - 10px), 95% 100%, 90% calc(100% - 10px), 85% 100%, 80% calc(100% - 10px), 75% 100%, 70% calc(100% - 10px), 65% 100%, 60% calc(100% - 10px), 55% 100%, 50% calc(100% - 10px), 45% 100%, 40% calc(100% - 10px), 35% 100%, 30% calc(100% - 10px), 25% 100%, 20% calc(100% - 10px), 15% 100%, 10% calc(100% - 10px), 5% 100%, 0% calc(100% - 10px))',
          }}
        >
          <div className="text-center pt-1.5">
            <img src="/logo-horizontal.png" alt="Back Pocket Mysteries" className="h-5 mx-auto object-contain mb-1.5" />
            <div className="inline-block border border-[#fe04c6] text-[#fe04c6] text-[9px] font-bold px-2 py-0.5 tracking-[0.14em] uppercase">
              {kicker || 'EVIDENCE #1912 • ALIBI REQUIRED'}
            </div>
            <h2 className="text-lg font-bold tracking-[0.05em] uppercase mt-1.5 leading-tight">
              {partyTitle || 'CHRISTMAS NIGHTMARE'}
            </h2>
            <p className="text-[9.5px] text-stone-500 mt-0.5 uppercase">
              HOST: {hostName || 'HOST'} • TABLE 01
            </p>
          </div>

          <div className="my-1.5">
            <div className="border-t border-dashed border-[#141013]/50 my-2.5" />
            <div className="space-y-1.5 text-[10.5px]">
              <div className="flex justify-between gap-2"><span className="font-bold">01 DATE</span><span className="text-right">{shortDate.short}</span></div>
              <div className="flex justify-between gap-2"><span className="font-bold">01 DOORS</span><span className="text-right uppercase">{timeText}</span></div>
              <div className="flex justify-between gap-2"><span className="font-bold">01 SCENE</span><span className="text-right uppercase">{displayLocation}</span></div>
              {dressCode.trim() && <div className="flex justify-between gap-2"><span className="font-bold">01 DISGUISE</span><span className="text-right uppercase">{dressCode}</span></div>}
              {foodDrink.trim() && <div className="flex justify-between gap-2"><span className="font-bold">01 BAR TAB</span><span className="text-right uppercase">{foodDrink}</span></div>}
            </div>
            <div className="border-t border-dashed border-[#141013]/50 my-2.5" />
            <div className="flex justify-between text-xs font-bold text-[#fe04c6]">
              <span>SUSPECT FEE</span>
              <span>YOUR PRESENCE</span>
            </div>
            {rsvpText.trim() && (
              <div className="flex justify-between text-[9.5px] mt-1">
                <span>CONFIRM ALIBI</span>
                <span className="uppercase">{rsvpText}</span>
              </div>
            )}
            <div className="border-t border-dashed border-[#141013]/50 my-2.5" />
          </div>

          <div className="text-center pb-1.5">
            <p className="text-[9px] font-bold uppercase">
              {extraNote || 'TRUST NO ONE — NO REFUNDS ON ALIBIS'}
            </p>
            <div
              className="h-8 w-full my-1.5"
              style={{
                background:
                  'repeating-linear-gradient(90deg, #141013 0 2px, transparent 2px 5px, #141013 5px 6px, transparent 6px 8px, #141013 8px 12px, transparent 12px 15px, #141013 15px 16px, transparent 16px 20px)',
              }}
            />
            <p className="text-[8px] tracking-[0.2em]">*BACKPOCKETMYSTERIES.COM*</p>
          </div>
        </div>
      );
    }

    // 2. CHRISTMAS MANOR SUPPER CLUB
    if (styleId === 'manor-supper') {
      return (
        <div
          className={`${sizeClasses} bg-[#f7f1e6] text-[#5a101f] p-7 flex flex-col justify-between text-center`}
          style={{ fontFamily: '"Space Grotesk", sans-serif' }}
        >
          <div className="absolute inset-3 border border-[#5a101f] pointer-events-none" />
          <div className="absolute inset-4 border border-[#5a101f]/40 pointer-events-none" />

          <div className="relative z-10 pt-1">
            <svg width="34" height="42" viewBox="0 0 36 44" fill="none" stroke="#5a101f" strokeWidth="1.35" className="mx-auto mb-1">
              <path d="M5 7h26L18 23 5 7Z" />
              <line x1="18" y1="23" x2="18" y2="39" />
              <line x1="11" y1="39" x2="25" y2="39" />
              <line x1="25" y1="2" x2="16" y2="16" />
              <circle cx="19" cy="11.5" r="2.6" fill="#fe04c6" stroke="#5a101f" />
            </svg>
            <div className="text-[9px] font-bold tracking-[0.24em] uppercase">{kicker || 'Murder & Supper Club'}</div>
            <h2
              className="text-[42px] leading-[0.92] mt-1.5 italic font-normal text-[#141013]"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              {partyTitle || 'Christmas Eve Manor Dinner'}
            </h2>
            {subtitle.trim() && (
              <p className="text-[11.5px] italic mt-1.5 text-[#5a101f]" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>
                {subtitle}
              </p>
            )}
          </div>

          <div className="relative z-10 border-y border-[#5a101f]/30 py-3 my-2 space-y-1.5 text-left">
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[8.5px] font-bold tracking-[0.18em] uppercase opacity-70">Date</span>
              <span className="text-xs font-semibold text-[#141013] text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{prettyDate}</span>
            </div>
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[8.5px] font-bold tracking-[0.18em] uppercase opacity-70">Doors</span>
              <span className="text-xs font-semibold text-[#141013] text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{timeText}</span>
            </div>
            <div className="flex justify-between items-baseline gap-2">
              <span className="text-[8.5px] font-bold tracking-[0.18em] uppercase opacity-70">Manor</span>
              <span className="text-xs font-semibold text-[#141013] text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{displayLocation}</span>
            </div>
            {dressCode.trim() && (
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[8.5px] font-bold tracking-[0.18em] uppercase opacity-70">Attire</span>
                <span className="text-xs font-semibold text-[#141013] text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{dressCode}</span>
              </div>
            )}
            {foodDrink.trim() && (
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-[8.5px] font-bold tracking-[0.18em] uppercase opacity-70">Notes</span>
                <span className="text-xs font-semibold text-[#141013] text-right" style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{foodDrink}</span>
              </div>
            )}
          </div>

          <div className="relative z-10 pb-0.5">
            <div className="text-[8.5px] font-bold tracking-[0.2em] uppercase mb-1">
              {rsvpText || 'Kindly Confirm Your Alibi'}
            </div>
            <div className="text-2xl leading-none" style={{ fontFamily: '"Caveat", cursive' }}>
              Watch your back, {hostName || 'Your Host'}
            </div>
            <img src="/logo-horizontal.png" alt="Back Pocket" className="h-3.5 mx-auto mt-1.5 opacity-75 object-contain" />
          </div>
        </div>
      );
    }

    // 3. BACK POCKET GAZETTE TABLOID
    if (styleId === 'gazette-tabloid') {
      return (
        <div className={`${sizeClasses} bg-[#ece7dc] text-[#141013] p-5 flex flex-col justify-between`}>
          <div>
            <div
              className="flex justify-between text-[8px] font-bold uppercase border-t-[2.5px] border-b border-[#141013] py-1"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <span>VOL. XXVI • SPECIAL EDITION</span>
              <span>PRICE: 1 BOTTLE</span>
            </div>
            <div
              className="text-center text-xl font-black uppercase tracking-[0.04em] py-1 border-b-[3px] border-double border-[#141013]"
              style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
            >
              {kicker || 'THE BACK POCKET GAZETTE'}
            </div>
            <h2
              className="text-center text-4xl leading-[0.94] uppercase mt-2 mb-1"
              style={{ fontFamily: '"Anton", Impact, sans-serif' }}
            >
              {partyTitle || "MURDER AT GABBY'S!"}
            </h2>
            {subtitle.trim() && (
              <p
                className="text-center text-[11px] italic pb-2 border-b border-[#141013]"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                {subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-12 gap-2.5 flex-1 py-2.5 min-h-0">
            <div className="col-span-6 h-full min-h-[160px] overflow-hidden border border-[#141013]">
              <img
                src={photoUrl}
                alt={partyTitle}
                className="w-full h-full object-cover grayscale contrast-125"
              />
            </div>
            <div
              className="col-span-6 border-l border-[#141013] pl-2.5 text-[9.5px] leading-snug flex flex-col justify-between text-left"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <div className="space-y-1.5">
                <div className="bg-[#fe04c6] text-white py-1 px-1.5 text-center font-bold text-[9px] tracking-[0.1em]">
                  PRIME SUSPECT
                </div>
                <div><strong>WHEN:</strong><br />{shortDate.short} · {timeText}</div>
                <div><strong>SCENE:</strong><br />{displayLocation}</div>
                {dressCode.trim() && <div><strong>DISGUISE:</strong><br />{dressCode}</div>}
                {foodDrink.trim() && <div><strong>BAR:</strong><br />{foodDrink}</div>}
              </div>
              <div className="border-t border-[#141013] pt-1 font-bold uppercase text-[8.5px]">
                {rsvpText || 'RSVP BEFORE IT IS TOO LATE.'}
              </div>
            </div>
          </div>

          <div
            className="border-t-2 border-[#141013] pt-1.5 flex justify-between items-center text-[8.5px] font-bold uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <span>HOSTED BY {hostName || 'HOST'}</span>
            <img src="/logo-horizontal.png" alt="Back Pocket" className="h-3.5 object-contain" />
          </div>
        </div>
      );
    }

    // 4. SWISS NOIR & HOT PINK FLYER
    if (styleId === 'swiss-noir') {
      return (
        <div
          className={`${sizeClasses} bg-[#120d11] text-white grid border border-white/80`}
          style={{ gridTemplateRows: '38px 1.2fr 1fr 54px' }}
        >
          <div
            className="flex justify-between items-center px-3.5 border-b border-white/40 text-[9px] tracking-[0.14em] uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <img src="/logo-horizontal-white.png" alt="Back Pocket" className="h-3.5 object-contain" />
            <span className="truncate ml-2">{kicker || 'CASE 2026'}</span>
          </div>

          <div className="p-3.5 border-b border-white/40 flex flex-col justify-between text-left overflow-hidden">
            <div className="flex justify-between items-start gap-2">
              <h2
                className="text-3xl sm:text-[34px] font-extrabold uppercase leading-[0.9] tracking-tight break-words min-w-0"
                style={{ fontFamily: '"Syne", sans-serif' }}
              >
                {partyTitle || 'NYE MURDER GALA'}
              </h2>
              <svg width="34" height="34" viewBox="0 0 42 42" fill="#fe04c6" className="shrink-0">
                <path d="M21 0 L24 17 L42 21 L24 25 L21 42 L18 25 L0 21 L18 17 Z" />
              </svg>
            </div>
            {subtitle.trim() && (
              <p className="text-[10px] font-semibold uppercase text-zinc-400 tracking-wider">
                {subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 border-b border-white/40 text-left">
            <div className="p-3 border-r border-white/40 flex flex-col justify-between">
              <span className="text-[8.5px] uppercase tracking-[0.16em] text-zinc-400" style={{ fontFamily: '"Space Mono", monospace' }}>
                DATE / DOORS
              </span>
              <div className="text-5xl leading-none text-[#fe04c6]" style={{ fontFamily: '"Anton", Impact, sans-serif' }}>
                {shortDate.numeric}
              </div>
              <div className="text-xs font-bold uppercase">{timeText}</div>
            </div>
            <div className="p-3 flex flex-col justify-between text-xs">
              <div>
                <span className="text-[8px] uppercase tracking-[0.16em] text-zinc-400 block" style={{ fontFamily: '"Space Mono", monospace' }}>SCENE</span>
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
                  <span className="text-[8px] uppercase tracking-[0.16em] text-zinc-400 block" style={{ fontFamily: '"Space Mono", monospace' }}>BAR</span>
                  <span className="font-bold leading-tight block">{foodDrink}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-12" style={{ fontFamily: '"Space Mono", monospace' }}>
            <div className="col-span-7 bg-[#fe04c6] text-white flex items-center justify-center text-[10px] font-bold uppercase px-2 text-center">
              {rsvpText || 'RSVP SOON'} ↗
            </div>
            <div className="col-span-5 flex items-center justify-center text-[9.5px] uppercase tracking-wider px-2 truncate">
              HOST: {hostName || 'HOST'}
            </div>
          </div>
        </div>
      );
    }

    // 5. 35MM EVIDENCE FILM POSTER
    if (styleId === 'evidence-film') {
      return (
        <div className={`${sizeClasses} bg-[#120d11] text-white p-4 flex flex-col justify-between`}>
          <div
            className="flex justify-between text-[8.5px] text-[#fe04c6] tracking-[0.16em] pb-2"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <span>EVIDENCE 400</span>
            <span>◀ EXHIBIT A ▶</span>
            <span>35MM</span>
          </div>

          <div className="relative flex-1 overflow-hidden border border-white/20">
            <img src={photoUrl} alt={partyTitle} className="w-full h-full object-cover contrast-105" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#120d11]/20 via-transparent to-[#120d11]/90" />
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
                className="text-[9px] tracking-[0.2em] text-[#fe04c6] uppercase mb-1"
                style={{ fontFamily: '"Space Mono", monospace' }}
              >
                {kicker || `A ${hostName} MYSTERY NIGHT`}
              </div>
              <h2
                className="text-4xl leading-[0.94] text-white"
                style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
              >
                {partyTitle || 'Cocktails & Alibis'}
              </h2>
            </div>
          </div>

          <div
            className="pt-2.5 space-y-1.5 text-[8.5px] tracking-[0.11em] uppercase"
            style={{ fontFamily: '"Space Mono", monospace' }}
          >
            <div className="flex justify-between gap-2 text-white/90">
              <span>{shortDate.short} · {timeText}</span>
              <span className="truncate">{displayLocation}</span>
            </div>
            <div className="flex justify-between items-center gap-2 text-white/60">
              <span className="truncate">ATTIRE: {dressCode || 'BLACK TIE'} · {rsvpText || 'RSVP'}</span>
              <img src="/logo-horizontal-white.png" alt="Back Pocket" className="h-3 object-contain shrink-0" />
            </div>
          </div>
        </div>
      );
    }

    // 6. SUSPECT ADMIT-ONE TICKET
    return (
      <div
        className={`${sizeClasses} bg-[#f5efe4] text-[#141013] p-5 flex flex-col justify-between text-left`}
        style={{ fontFamily: '"Space Grotesk", sans-serif' }}
      >
        <div className="border-2 border-[#141013] p-4 flex-1 flex flex-col justify-between">
          <div>
            <div
              className="flex justify-between items-center text-[8.5px] font-bold border-b border-[#141013] pb-1.5 uppercase"
              style={{ fontFamily: '"Space Mono", monospace' }}
            >
              <img src="/logo-horizontal.png" alt="Back Pocket" className="h-3.5 object-contain" />
              <span>{kicker || 'SUSPECT PASS #01'}</span>
            </div>
            <h2
              className="text-4xl leading-[0.95] uppercase text-[#fe04c6] mt-3 mb-1"
              style={{ fontFamily: '"Anton", Impact, sans-serif' }}
            >
              {partyTitle || 'CHRISTMAS NIGHTMARE'}
            </h2>
            <p className="text-[11px] font-bold">
              Hosted by {hostName}{subtitle ? ` • ${subtitle}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-2 border-y border-[#141013] my-2 text-xs">
            <div className="p-2 border-r border-b border-[#141013]/30">
              <span className="text-[8px] opacity-65 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DATE</span>
              <span className="font-extrabold">{shortDate.short}</span>
            </div>
            <div className="p-2 border-b border-[#141013]/30">
              <span className="text-[8px] opacity-65 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DOORS</span>
              <span className="font-extrabold">{timeText}</span>
            </div>
            <div className="p-2 border-r border-[#141013]/30">
              <span className="text-[8px] opacity-65 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>SCENE</span>
              <span className="font-extrabold">{displayLocation}</span>
            </div>
            <div className="p-2">
              <span className="text-[8px] opacity-65 block uppercase" style={{ fontFamily: '"Space Mono", monospace' }}>DISGUISE</span>
              <span className="font-extrabold">{dressCode || 'Festive Glam'}</span>
            </div>
          </div>

          <p className="text-[9.5px] font-bold text-center uppercase opacity-80">
            {foodDrink || 'CHARGED PHONE REQUIRED FOR LIVE CLUES & VOTING'}
          </p>
        </div>

        <div className="border-t-2 border-dashed border-[#141013] my-3.5 relative">
          <span className="w-6 h-6 rounded-full bg-slate-100 absolute -left-8 -top-3" />
          <span className="w-6 h-6 rounded-full bg-slate-100 absolute -right-8 -top-3" />
        </div>

        <div className="flex justify-between items-center px-1">
          <div>
            <div className="text-2xl leading-none" style={{ fontFamily: '"Anton", Impact, sans-serif' }}>
              ADMIT ONE SUSPECT
            </div>
            <div className="text-[9px] font-bold uppercase mt-0.5" style={{ fontFamily: '"Space Mono", monospace' }}>
              {rsvpText || 'RSVP SOON'}
            </div>
          </div>
          <div className="text-right text-[9px] font-bold text-[#fe04c6]" style={{ fontFamily: '"Space Mono", monospace' }}>
            {extraNote || 'CASE #1224'}<br />★ VIP GUEST ★
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {prefilledFromCalc && (
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <p className="text-xs sm:text-sm font-bold text-emerald-900">
            ✨ Pre-filled straight from your <span className="font-black">Host Calculator</span> plan — tweak your address/date, flip through all 6 templates &amp; download!
          </p>
          <button
            type="button"
            onClick={() => setPrefilledFromCalc(false)}
            className="text-[11px] font-black uppercase tracking-wider text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            Dismiss ✕
          </button>
        </div>
      )}

      {/* Occasion Quick Presets Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 sm:p-5 shadow-sm print:hidden">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block mb-2.5">
          Quick-Start Preset (Works For Any Party Or Murder Mystery)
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
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Top Line / Stamp</label>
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

        {/* RIGHT 6 COLUMNS (STICKY): Style Picker + Live On-Brand Card + Export */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-5">
          <div className="bg-white rounded-3xl border-2 border-slate-100 p-5 shadow-sm space-y-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
                2. Pick Your Back Pocket Editorial Style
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

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TEMPLATE_STYLES.map((st) => {
                const active = st.id === styleId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyleId(st.id)}
                    className={`px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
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

          <div className="flex justify-center py-2">{renderLiveCard()}</div>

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
                Turn This Night Into A Murder Mystery (From £{liveGbp.basic}) →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
