import { ClueFormat } from '@/types/database';
import { inferClueFormat } from '@/utils/clue-format';
import {
  adaptOutfitForGuestGender,
  getBaseCharacterRoleTitle,
  getCharacterDisplayName,
  getCharacterRoleTitle,
  hydrateTextWithCharacters,
} from '@/utils/hydration';
import {
  embedBracketedJsonTag,
  extractBracketedJsonTag,
  stripBracketedJsonTag,
} from '@/utils/json-tag-codec';

export type CluePromptModality = 'photo' | 'audio' | 'text';

export interface AudioLineDirection {
  speaker: string;
  emotion: string;
  deliveryNote?: string;
  pauseAfterMs?: number;
}

export interface CluePromptSpec {
  version: 1;
  modality: CluePromptModality;
  /** Layer 1: Short, plain-English human-readable brief (uses {{Role}} tokens in Base Packs) */
  shortPrompt: string;
  /** Layer 2: Compiled strict AI production prompt (exact machine language for Gemini Image / ElevenLabs / Text Generator & Verifier) */
  fullAiPrompt: string;
  /** Explicit canonical {{Role}} tokens expected in this clue (or empty if Prop/Environment Only) */
  castRoles: string[];
  // Visual-specific structured checklist (used by both Photo Generator and 6-Point Photo Verifier)
  setting?: string;
  actionEmotion?: string;
  mustHaveProps?: string[];
  cameraStyle?: string;
  // Audio-specific structured checklist (used by both ElevenLabs Generator and 8-Point Audio Verifier)
  recordingType?: string;
  overallTone?: string;
  lineDirections?: AudioLineDirection[];
  // Text-specific structured checklist (used by both Text Generator and 7-Point Text Verifier)
  textFormat?: string;
  keyFactsToInclude?: string[];
  mustAvoidSpoilers?: string[];
  voiceTone?: string;
  spiceCeiling?: 'clean' | 'mild' | 'spicy' | 'filthy';
  // Sync metadata
  syncedAt: string;
  isCustomAiPrompt?: boolean;
}

export function inferClueModality(clueFormat?: ClueFormat | string | null, clue?: any): CluePromptModality {
  const fmt = String(clueFormat || (clue ? inferClueFormat(clue) : '') || '').toLowerCase();
  if (fmt === 'audio') return 'audio';
  if (fmt === 'cctv' || fmt === 'physical_prop') return 'photo';
  return 'text';
}

/**
 * Canonical UI-parser-verified formatting blueprint for EVERY text clue format in Back Pocket Mysteries.
 * Shared by Layer-2 Prompt Compilation, Text Generation (`generateClueDescriptionAction`), and Text Verification!
 */
export function getCanonicalTextFormatBlueprint(
  format: string,
  clueTitle?: string
): string {
  const fmt = String(format || 'document').toLowerCase().trim();
  const safeTitle = clueTitle?.trim() || 'Exhibit';

  switch (fmt) {
    case 'chat':
      return `Format as an authentic 3 to 5 message SMS/DM thread so ChatClueView renders crisp bubbles:
[10:42 PM] {{Role A}}: Short, punchy in-character message
[10:43 PM] {{Role B}}: Defensive or damning reply
[10:44 PM] {{Role A}}: Sharp follow-up with key clue fact
[Status: SEEN]`;

    case 'receipt':
      return `Format as an itemized store/bar/hotel thermal receipt so ReceiptClueView renders itemized rows:
Venue: THE VELVET LOUNGE
Date: 10:15 PM
1x Item Description $140.00
2x Second Item $44.00
Total: $184.00
Note: 1-sentence forensic observation linking {{Role}} to this transaction.`;

    case 'search_log':
      return `Format as a recovered browser history or security system audit log so SearchLogClueView renders query/log entries:
Device: {{Role}}'s Smartphone
10:08 PM - "exact incriminating search query or system event"
10:12 PM - "second timestamped query or deleted file entry"
10:14 PM - "third query showing intent or panic"
Note: 1-sentence note explaining why this log contradicts {{Role}}'s alibi.`;

    case 'social_post':
      return `Format as a social media post or unposted draft so SocialClueView renders handle, metadata, and caption:
Handle: @character_handle
Draft Saved: 10:22 PM
Location: Venue / Room Name
Caption: Punchy, in-character caption revealing drama or timeline evidence involving {{Role}}.
Tags: #tag1 #tag2`;

    case 'handwritten_note':
      return `Format as a personal diary entry, torn note, or phone checklist so NoteClueView renders authentic lines:
Date: 9:50 PM
Recovered From: {{Role}}'s clutch / nightstand
- Bullet or handwritten line 1 with concrete detail
- Bullet or handwritten line 2 revealing secret motive or plan
Signed: {{Role}}`;

    case 'medical_rx':
      return `Format as a pharmacy prescription label or toxicology slip so MedicalClueView renders prescription fields:
Medication: Exact Drug / Compound Name (Dosage)
Prescribed To: {{Role}}
Issue Date: Date / Time
Ref: RX-4821
Warning: Critical dosage/interaction warning tying directly to the crime method.
Note: 1-sentence lab/forensic note linking this slip to the scene.`;

    case 'call_sheet':
      return `Format as a backstage/venue clipboard schedule with a pinned sticky note so CallSheetClueView renders directives:
Header: VENUE SCHEDULE & CALL SHEET
- 9:30 PM: Scheduled event or staff directive
- 10:00 PM: Key location/access directive involving {{Role}}
- 10:15 PM: Timeline checkpoint
Sticky Note: Urgent handwritten sticky note warning or secret reminder. - {{Role}}`;

    case 'cctv':
      return `Format as a security camera log entry:
Header: SECURITY CAM STILL • ROOM NAME
Timestamp: 10:15 PM
Visual: 1 to 2 sentences describing the exact movement or confrontation captured on camera involving {{Role}}.`;

    case 'audio':
      return `Format as a multi-speaker intercepted voice recording transcript (2 to 5 spoken lines):
Recording Duration: 26 Seconds
{{Role A}}: [hushed, tense] First spoken line addressing {{Role B}} naturally...
{{Role B}}: [panicked, defensive] Sharp spoken reply revealing a secret...`;

    case 'physical_prop':
      return `Write a concise, atmospheric 2 to 3 sentence forensic crime-scene observation describing the physical item, where it was found, and what concrete detail ties it to {{Role}}.`;

    case 'document':
    default:
      return `Format as an official forensic dossier, financial ledger, email, or formal memo so DocumentClueView renders structured metadata + body:
SUBJECT: ${safeTitle}
DATE: 10:15 PM
STATUS: CONFIDENTIAL EXHIBIT
Write 2 to 4 crisp sentences of concrete in-world evidence linking {{Role}} to the facts/timestamps.`;
  }
}

export function extractCluePromptSpec(
  internalNotes?: string | null
): CluePromptSpec | null {
  const parsed = extractBracketedJsonTag<CluePromptSpec>(internalNotes, 'PROMPT_SPEC');
  if (!parsed || typeof parsed !== 'object') return null;
  if (!parsed.shortPrompt && !parsed.fullAiPrompt) return null;
  return {
    ...parsed,
    version: 1,
    castRoles: Array.isArray(parsed.castRoles) ? parsed.castRoles : [],
    mustHaveProps: Array.isArray(parsed.mustHaveProps) ? parsed.mustHaveProps : undefined,
    lineDirections: Array.isArray(parsed.lineDirections) ? parsed.lineDirections : undefined,
  };
}

export function embedCluePromptSpec(
  existingNotes: string | null | undefined,
  spec: CluePromptSpec
): string {
  return embedBracketedJsonTag(existingNotes, 'PROMPT_SPEC', spec);
}

export function stripCluePromptSpecFromNotes(notes?: string | null): string {
  return stripBracketedJsonTag(notes, 'PROMPT_SPEC');
}

/**
 * Extracts canonical {{Role}} tokens mentioned in text.
 */
export function extractRoleTokensFromText(text?: string | null): string[] {
  if (!text) return [];
  const matches = text.match(/\{\{([^}]+)\}\}/g) || [];
  const seen = new Set<string>();
  const roles: string[] = [];
  for (const m of matches) {
    const inner = m.slice(2, -2).trim();
    // Skip pronoun/relationship suffix tokens like {{The Wife_he}}
    if (/_(he|him|his|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|outfit|name|role)$/i.test(inner)) {
      const root = `{{${inner.replace(/_(he|him|his|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|outfit|name|role)$/i, '')}}}`;
      if (!seen.has(root.toLowerCase())) {
        seen.add(root.toLowerCase());
        roles.push(root);
      }
      continue;
    }
    const token = `{{${inner}}}`;
    if (!seen.has(token.toLowerCase())) {
      seen.add(token.toLowerCase());
      roles.push(token);
    }
  }
  return roles;
}

/**
 * Deterministically compiles a clean Layer 1 Human Scene Brief + structured checklist
 * into a strict Layer 2 AI Production Prompt (zero API latency, 100% consistent).
 */
export function compileCluePromptSpecDeterministically(input: {
  modality: CluePromptModality;
  clueFormat?: ClueFormat | string | null;
  clueTitle?: string;
  clueDescription?: string;
  shortPrompt: string;
  castRoles?: string[];
  setting?: string;
  actionEmotion?: string;
  mustHaveProps?: string[];
  cameraStyle?: string;
  recordingType?: string;
  overallTone?: string;
  lineDirections?: AudioLineDirection[];
  keyFactsToInclude?: string[];
  mustAvoidSpoilers?: string[];
  voiceTone?: string;
  spiceCeiling?: 'clean' | 'mild' | 'spicy' | 'filthy';
  roundNumber?: number | null;
  mysterySetting?: string;
}): CluePromptSpec {
  const shortPrompt = input.shortPrompt.trim();
  const inferredRoles = extractRoleTokensFromText(
    `${shortPrompt}\n${input.clueDescription || ''}`
  );
  const castRoles =
    input.castRoles && input.castRoles.length > 0
      ? input.castRoles.map((r) => (r.startsWith('{{') ? r : `{{${r}}}`))
      : inferredRoles;

  const fmt = String(input.clueFormat || '').toLowerCase();

  if (input.modality === 'audio') {
    const recordingType =
      input.recordingType?.trim() ||
      (/voicemail|leave a message|beep/i.test(`${input.clueTitle || ''} ${input.clueDescription || ''}`)
        ? 'Voicemail Recording'
        : /wiretap|bug|intercept/i.test(`${input.clueTitle || ''} ${input.clueDescription || ''}`)
        ? 'Hidden Wiretap Recording'
        : 'Voice Note / Overheard Audio');
    const overallTone =
      input.overallTone?.trim() ||
      (/scream|yell|furious|argu|fight|bitch|shut up/i.test(input.clueDescription || shortPrompt)
        ? 'Heated, confrontational, urgent'
        : /whisper|quiet|shh|hush|secret|listen/i.test(input.clueDescription || shortPrompt)
        ? 'Hushed, secretive, high-tension'
        : /panic|scared|help|hurry|bleed|dead|oh god/i.test(input.clueDescription || shortPrompt)
        ? 'Panicked, breathless, frantic'
        : 'Natural, dramatic in-character dialogue');

    // Auto-extract per-line emotion directions from transcript if not explicitly provided
    const lineDirections = input.lineDirections && input.lineDirections.length > 0
      ? input.lineDirections
      : [];

    if (lineDirections.length === 0 && input.clueDescription) {
      const lines = input.clueDescription
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^(?:Context|Recording Duration|Duration|Header):/i.test(l));
      for (const line of lines) {
        const m = line.match(/^(?:\[\d{1,2}:\d{2}(?::\d{2})?\]\s*)?([^:]{1,60}):\s*(.+)$/);
        if (!m) continue;
        const speaker = m[1].trim();
        const dialogue = m[2].trim();
        const tagMatch = dialogue.match(/(?:\[([^\]]+)\]|\(([^)]+)\)|\*([^*]+)\*)/);
        const rawEmotion = (tagMatch?.[1] || tagMatch?.[2] || tagMatch?.[3] || '').trim();
        let emotion = rawEmotion || overallTone.split(',')[0].trim();
        if (!rawEmotion) {
          if (/!{2,}|SHUT UP|DON'T YOU DARE|LIAR/i.test(dialogue)) emotion = 'furious, raised voice';
          else if (/\.\.\.|please|hurry|oh god/i.test(dialogue)) emotion = 'panicked, urgent';
          else if (/shh|quiet|lower your voice/i.test(dialogue)) emotion = 'hushed whisper, tense';
        }
        lineDirections.push({
          speaker,
          emotion,
          pauseAfterMs: /furious|heated|urgent|interrupt/i.test(emotion) ? 180 : 340,
        });
      }
    }

    const speakerLinesSummary =
      lineDirections.length > 0
        ? lineDirections
            .map(
              (ld, i) =>
                `  Line ${i + 1} — ${ld.speaker} [${ld.emotion}]${ld.deliveryNote ? ` (${ld.deliveryNote})` : ''}${ld.pauseAfterMs ? ` | pause after: ${ld.pauseAfterMs}ms` : ''}`
            )
            .join('\n')
        : '  Deliver every spoken dialogue line in order with natural conversational pacing.';

    const fullAiPrompt = [
      `AUDIO PRODUCTION SPEC (${recordingType.toUpperCase()}):`,
      `SCENE BRIEF: ${shortPrompt || input.clueTitle || 'In-character dialogue recording'}`,
      `CAST VOICE LOCK: ${
        castRoles.length > 0
          ? castRoles.join(', ') + ' — lock each speaker to their exact cast gender, age bracket, regional accent, and a single consistent voice across the entire mystery. Co-speakers must have audibly distinct vocal timbre.'
          : 'Match every speaker to their cast gender, age bracket, and regional accent.'
      }`,
      `OVERALL TONE & PACING: ${overallTone}.`,
      `LINE-BY-LINE ACTING DIRECTION:`,
      speakerLinesSummary,
      `STRICT SYNTHESIS RULES:`,
      `- Speak the exact transcript words verbatim with natural pronunciation of all custom friend names.`,
      `- NEVER speak stage directions in [brackets], (parentheses), *asterisks*, timestamps, {{tokens}}, or speaker labels aloud.`,
      `- Adapt ElevenLabs stability, style, speed, and inter-line pauses to the emotion of each line (never flat newsreader delivery).`,
    ].join('\n');

    return {
      version: 1,
      modality: 'audio',
      shortPrompt: shortPrompt || `${recordingType}: ${input.clueTitle || 'Audio clue'}`,
      fullAiPrompt,
      castRoles,
      recordingType,
      overallTone,
      lineDirections,
      syncedAt: new Date().toISOString(),
    };
  }

  if (input.modality === 'photo') {
    const cameraStyle =
      input.cameraStyle?.trim() ||
      (fmt === 'cctv'
        ? 'Overhead grainy security CCTV camera angle, subtle low-light surveillance grain, wide room view, 16:9'
        : fmt === 'physical_prop' && castRoles.length === 0
        ? 'Close-up forensic crime-scene evidence photograph, sharp focus on physical object, moody natural lighting, 16:9'
        : fmt === 'social_post'
        ? 'Candid 35mm flash smartphone party photo, natural night lighting, 16:9'
        : 'Candid photorealistic handheld photograph, natural dramatic ambient lighting, 16:9');

    const setting =
      input.setting?.trim() ||
      input.mysterySetting?.trim() ||
      'Authentic crime-scene venue interior matching the mystery theme';

    const actionEmotion =
      input.actionEmotion?.trim() ||
      shortPrompt;

    const mustHaveProps = (input.mustHaveProps || [])
      .map((p) => p.trim())
      .filter(Boolean);

    const castLockLines =
      castRoles.length > 0
        ? castRoles.map(
            (role, idx) =>
              `- Subject ${idx + 1}: ${role} — MUST match Reference Photo #${idx + 1} face, hair, skin tone, physical traits (glasses/beard/age), and adapted costume (${role.replace(/\}\}$/, '_outfit}}')}).`
          )
        : ['- NO PEOPLE IN FRAME: Pure physical prop / environment crime-scene evidence photograph only.'];

    const propsLine =
      mustHaveProps.length > 0
        ? `REQUIRED PROPS & VISUAL DETAILS (EVERY SINGLE ITEM MUST BE CLEARLY VISIBLE):\n${mustHaveProps.map((p) => `- ${p}`).join('\n')}`
        : `REQUIRED PROPS & VISUAL DETAILS: Show every physical object, glass, bottle, weapon, or evidence detail explicitly described in the scene brief.`;

    const fullAiPrompt = [
      `CAMERA & LIGHTING: ${cameraStyle}.`,
      `SCENE BRIEF: ${shortPrompt}`,
      `CAST VISUAL LOCK (NEVER HARDCODE GENERIC HAIR, GENDER, OR CLOTHING):`,
      ...castLockLines,
      `SETTING: ${setting}.`,
      `ACTION & EXPRESSION: ${actionEmotion}.`,
      propsLine,
      `STRICT IMAGE RULES:`,
      `- Photorealistic, physically plausible scene with normal human hands, faces, proportions, and gravity (zero AI glitches, warped limbs, or floating objects).`,
      `- ZERO text, ZERO captions, ZERO timestamps burned into the photo, ZERO watermarks.`,
      `- ZERO unprompted extra people or duplicate clones of the same person.`,
    ].join('\n');

    return {
      version: 1,
      modality: 'photo',
      shortPrompt,
      fullAiPrompt,
      castRoles,
      setting,
      actionEmotion,
      mustHaveProps,
      cameraStyle,
      syncedAt: new Date().toISOString(),
    };
  }

  // Text / Chat / Receipt / Document / Search Log / Social Post / Handwritten Note / Medical Rx / Call Sheet
  const textFormat = fmt || 'document';
  const formatBlueprint = getCanonicalTextFormatBlueprint(textFormat, input.clueTitle);

  // Auto-extract explicit clock timestamps & dollar amounts from description/brief if keyFactsToInclude wasn't passed
  const extractedFacts: string[] = [];
  if (!input.keyFactsToInclude || input.keyFactsToInclude.length === 0) {
    const sourceText = `${shortPrompt} ${input.clueDescription || ''}`;
    const times = sourceText.match(/\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi) || [];
    const money = sourceText.match(/\$\d[\d,]*(?:\.\d{2})?/g) || [];
    for (const item of [...times, ...money]) {
      const clean = item.trim();
      if (clean && !extractedFacts.some((f) => f.toLowerCase() === clean.toLowerCase())) {
        extractedFacts.push(clean);
      }
    }
  }
  const keyFactsToInclude = (
    input.keyFactsToInclude && input.keyFactsToInclude.length > 0
      ? input.keyFactsToInclude
      : extractedFacts
  )
    .map((f) => f.trim())
    .filter(Boolean);

  const spiceCeiling = input.spiceCeiling || 'mild';
  const spiceRuleText =
    spiceCeiling === 'clean'
      ? 'CLEAN (SFW & Family): 0 swearing/cussing AND 0 romantic love-affair/cheating subplots between players. Murder, blackmail, sabotage, and greed are allowed.'
      : spiceCeiling === 'mild'
      ? 'MILD (PG-13 Dialogue): Romantic affairs/betrayal allowed, but STRICTLY 0 swearing/cussing, 0 catfights/bitch slaps, 0 sex tapes.'
      : spiceCeiling === 'spicy'
      ? 'SPICY: Edgy drama & mild cussing allowed, but STRICTLY 0 heavy F-bombs and 0 hard drugs.'
      : 'FILTHY (18+ Unfiltered): Adults-only unfiltered dialogue permitted.';

  const mustAvoidSpoilers =
    input.mustAvoidSpoilers && input.mustAvoidSpoilers.length > 0
      ? input.mustAvoidSpoilers.map((s) => s.trim()).filter(Boolean)
      : [
          ...(input.roundNumber && input.roundNumber < 3
            ? [`Round ${input.roundNumber} Spoiler Lock: NEVER confess to the murder or uniquely name the killer early.`]
            : []),
          'Timeline Lock: NEVER have the Victim send texts, post online, or sign anything AFTER Time of Death.',
        ];

  const voiceTone =
    input.voiceTone?.trim() ||
    (textFormat === 'chat'
      ? 'Punchy, urgent, authentic SMS/DM texting voice'
      : textFormat === 'social_post'
      ? 'Dramatic, gossipy social media voice'
      : textFormat === 'handwritten_note'
      ? 'Personal, hurried, emotional in-character handwriting'
      : textFormat === 'receipt' || textFormat === 'search_log' || textFormat === 'medical_rx'
      ? 'Crisp, authentic real-world system/forensic record'
      : 'Authentic in-world document voice (zero AI narrator filler)');

  const fullAiPrompt = [
    `TEXT EVIDENCE PRODUCTION SPEC (${textFormat.toUpperCase()}):`,
    `SHORT BRIEF: ${shortPrompt || input.clueTitle || 'In-world text evidence'}`,
    `CAST ROLES LOCKED: ${castRoles.length > 0 ? castRoles.join(', ') : 'Context / environment only'}`,
    `IN-WORLD VOICE & TONE: ${voiceTone}.`,
    keyFactsToInclude.length > 0
      ? `REQUIRED FACTS & TIMESTAMPS (MUST ALL APPEAR VERBATIM IN THE TEXT):\n${keyFactsToInclude.map((f) => `- ${f}`).join('\n')}`
      : `REQUIRED FACTS & TIMESTAMPS: Include every concrete time, location, item, and motive detail from the short brief.`,
    `MANDATORY UI FORMAT BLUEPRINT (SO THE APP RENDERS THIS CLUE CLEANLY):\n${formatBlueprint}`,
    `SPICE CEILING: ${spiceRuleText}`,
    `SPOILER & TIMELINE GUARDRAILS:\n${mustAvoidSpoilers.map((s) => `- ${s}`).join('\n')}`,
    `STRICT WRITING & GENDER-FLEX TOKEN RULES:`,
    `- NEVER invent fake names or uncast characters. Use ONLY canonical {{Role}} tokens from the cast.`,
    `- NEVER hardcode third-person pronouns (he/she/him/her/his) or gendered family nouns (husband/wife/brother/sister) when referring to a {{Role}} — ALWAYS use {{Role_he}}, {{Role_him}}, {{Role_his}}, {{Role_himself}}, {{Role_spouse}}, {{Role_sibling}}, {{Role_inlaw}} so every mystery adapts cleanly to all-female or all-male parties.`,
    `- ZERO em-dashes (—) and ZERO robotic narrator phrases ("Interestingly,", "It appears that...", "As noted,").`,
  ].join('\n');

  return {
    version: 1,
    modality: 'text',
    textFormat,
    shortPrompt: shortPrompt || input.clueTitle || 'Text evidence clue',
    fullAiPrompt,
    castRoles,
    keyFactsToInclude,
    mustAvoidSpoilers,
    voiceTone,
    spiceCeiling,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Resolves a CluePromptSpec for any clue — returning its saved [PROMPT_SPEC] if present,
 * or deriving a clean backwards-compatible Layer 1 + Layer 2 pair on the fly for legacy clues.
 */
export function resolveCluePromptSpec(clue: {
  title?: string | null;
  description?: string | null;
  format?: ClueFormat | string | null;
  generation_prompt?: string | null;
  internal_notes?: string | null;
  round_number?: number | null;
}): CluePromptSpec & { isLegacyDerived?: boolean } {
  const saved = extractCluePromptSpec(clue.internal_notes);
  if (saved) {
    // If generation_prompt was edited externally and differs from saved.fullAiPrompt, respect it
    const genPrompt = (clue.generation_prompt || '').trim();
    return {
      ...saved,
      fullAiPrompt: saved.fullAiPrompt || genPrompt,
    };
  }

  const modality = inferClueModality(clue.format, clue);
  const rawGen = (clue.generation_prompt || '').trim();
  const rawDesc = (clue.description || '').trim();

  // Derive a clean short summary for legacy clues
  let derivedShort = rawGen;
  if (!derivedShort) {
    if (modality === 'audio') {
      const speakers = extractRoleTokensFromText(rawDesc);
      derivedShort = speakers.length > 0
        ? `Audio recording featuring ${speakers.join(' and ')} — ${(clue.title || 'Voice clue').trim()}`
        : `Audio recording: ${(clue.title || 'Voice clue').trim()}`;
    } else if (modality === 'text') {
      const roles = extractRoleTokensFromText(rawDesc);
      const fmtLabel = String(clue.format || inferClueFormat(clue) || 'document').replace(/_/g, ' ');
      derivedShort = roles.length > 0
        ? `${fmtLabel.charAt(0).toUpperCase() + fmtLabel.slice(1)} evidence involving ${roles.join(' and ')} — ${(clue.title || '').trim()}`
        : `${fmtLabel.charAt(0).toUpperCase() + fmtLabel.slice(1)}: ${(clue.title || rawDesc.slice(0, 120)).trim()}`;
    } else {
      const firstSentence = rawDesc.split(/(?<=[.!?])\s+/)[0] || clue.title || '';
      derivedShort = firstSentence.slice(0, 180);
    }
  } else if (derivedShort.length > 220) {
    // Trim overly verbose legacy AI prompts into a scannable 1-sentence short preview
    derivedShort = (derivedShort.split(/(?<=[.!?])\s+/)[0] || derivedShort).slice(0, 210);
  }

  const compiled = compileCluePromptSpecDeterministically({
    modality,
    clueFormat: clue.format || inferClueFormat(clue),
    clueTitle: clue.title || undefined,
    clueDescription: rawDesc,
    shortPrompt: derivedShort,
    roundNumber: clue.round_number,
  });

  return {
    ...compiled,
    // Keep the actual legacy generation_prompt visible in fullAiPrompt if it was already detailed
    fullAiPrompt: rawGen.length > 60 ? `${rawGen}\n\n---\n${compiled.fullAiPrompt}` : compiled.fullAiPrompt,
    isLegacyDerived: true,
  };
}

/**
 * Hydrates a CluePromptSpec with real cast friend names (for Admin Screener preview & Verifier).
 */
export function hydrateCluePromptSpec(
  spec: CluePromptSpec,
  characters: any[]
): CluePromptSpec {
  if (!characters || characters.length === 0) return spec;
  const h = (txt?: string) => (txt ? hydrateTextWithCharacters(txt, characters, 'print') : txt);

  // Also resolve {{Role_outfit}} tokens cleanly with bidirectional gender-flex adaptation
  const resolveOutfitTokens = (txt?: string) => {
    if (!txt) return txt;
    return txt.replace(/\{\{([^}]+)_outfit\}\}/gi, (_match, rawRole) => {
      const target = String(rawRole || '').trim().toLowerCase();
      const targetStripped = target.replace(/^the\s+/, '');
      const matched = characters.find((c: any) => {
        const baseRole = getBaseCharacterRoleTitle(c).toLowerCase();
        const r = getCharacterRoleTitle(c).toLowerCase();
        const n = getCharacterDisplayName(c).toLowerCase();
        const rawRoleProp = String(c?.profile_data?.role_title || c?.name || '').toLowerCase();
        return (
          baseRole === target ||
          baseRole.replace(/^the\s+/, '') === targetStripped ||
          r === target ||
          r.replace(/^the\s+/, '') === targetStripped ||
          rawRoleProp === target ||
          rawRoleProp.replace(/^the\s+/, '') === targetStripped ||
          n === target
        );
      });
      const rawOutfit =
        matched?.profile_data?.outfit ||
        matched?.profile_data?.costume ||
        matched?.profile_data?.attire ||
        'their signature party outfit';
      const guestGender =
        matched?.profile_data?.selected_gender ||
        matched?.profile_data?.gender ||
        matched?.gender ||
        null;
      return adaptOutfitForGuestGender(String(rawOutfit), guestGender);
    });
  };

  return {
    ...spec,
    shortPrompt: h(spec.shortPrompt) || spec.shortPrompt,
    fullAiPrompt: h(resolveOutfitTokens(spec.fullAiPrompt)) || spec.fullAiPrompt,
    castRoles: spec.castRoles.map((r) => h(r) || r),
    setting: h(spec.setting),
    actionEmotion: h(spec.actionEmotion),
    mustHaveProps: spec.mustHaveProps?.map((p) => h(p) || p),
    keyFactsToInclude: spec.keyFactsToInclude?.map((f) => h(f) || f),
    mustAvoidSpoilers: spec.mustAvoidSpoilers?.map((s) => h(s) || s),
    voiceTone: h(spec.voiceTone),
    lineDirections: spec.lineDirections?.map((ld) => ({
      ...ld,
      speaker: h(ld.speaker) || ld.speaker,
      deliveryNote: h(ld.deliveryNote),
    })),
  };
}
