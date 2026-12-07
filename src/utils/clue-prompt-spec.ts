import { ClueFormat } from '@/types/database';
import { inferClueFormat } from '@/utils/clue-format';
import {
  getCharacterDisplayName,
  getCharacterRoleTitle,
  hydrateTextWithCharacters,
} from '@/utils/hydration';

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
  /** Layer 2: Compiled strict AI production prompt (exact machine language for Gemini Image / ElevenLabs / Verifier) */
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
  // Sync metadata
  syncedAt: string;
  isCustomAiPrompt?: boolean;
}

const PROMPT_SPEC_TAG_REGEX = /\[PROMPT_SPEC:(\{[\s\S]*?\})\]/i;

export function inferClueModality(clueFormat?: ClueFormat | string | null, clue?: any): CluePromptModality {
  const fmt = String(clueFormat || (clue ? inferClueFormat(clue) : '') || '').toLowerCase();
  if (fmt === 'audio') return 'audio';
  if (fmt === 'cctv' || fmt === 'physical_prop' || fmt === 'social_post') return 'photo';
  return 'text';
}

export function extractCluePromptSpec(
  internalNotes?: string | null
): CluePromptSpec | null {
  if (!internalNotes) return null;
  const match = internalNotes.match(PROMPT_SPEC_TAG_REGEX);
  if (!match || !match[1]) return null;
  try {
    const parsed = JSON.parse(match[1]) as CluePromptSpec;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.shortPrompt && !parsed.fullAiPrompt) return null;
    return {
      ...parsed,
      version: 1,
      castRoles: Array.isArray(parsed.castRoles) ? parsed.castRoles : [],
      mustHaveProps: Array.isArray(parsed.mustHaveProps) ? parsed.mustHaveProps : undefined,
      lineDirections: Array.isArray(parsed.lineDirections) ? parsed.lineDirections : undefined,
    };
  } catch {
    return null;
  }
}

export function embedCluePromptSpec(
  existingNotes: string | null | undefined,
  spec: CluePromptSpec
): string {
  const cleanNotes = (existingNotes || '').replace(PROMPT_SPEC_TAG_REGEX, '').trim();
  const serialized = `[PROMPT_SPEC:${JSON.stringify(spec)}]`;
  return cleanNotes ? `${cleanNotes} ${serialized}` : serialized;
}

export function stripCluePromptSpecFromNotes(notes?: string | null): string {
  if (!notes) return '';
  return notes.replace(PROMPT_SPEC_TAG_REGEX, '').trim();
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
    let lineDirections = input.lineDirections && input.lineDirections.length > 0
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

  // Text / Document / Chat / Receipt / Note / Search Log
  const fullAiPrompt = [
    `TEXT EVIDENCE SPEC (${(fmt || 'document').toUpperCase()}):`,
    `BRIEF: ${shortPrompt || input.clueTitle || 'In-world text evidence'}`,
    `CAST ROLES REFERENCED: ${castRoles.length > 0 ? castRoles.join(', ') : 'Context / environment only'}`,
    `STRICT RULES: Use only canonical {{Role}} and {{Role_he}}/{{Role_him}}/{{Role_his}} tokens (zero hardcoded pronouns or fake names). Stay 100% consistent with the mystery timeline and Victim Time of Death.`,
  ].join('\n');

  return {
    version: 1,
    modality: 'text',
    shortPrompt: shortPrompt || input.clueTitle || 'Text evidence clue',
    fullAiPrompt,
    castRoles,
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
    clueFormat: clue.format,
    clueTitle: clue.title || undefined,
    clueDescription: rawDesc,
    shortPrompt: derivedShort,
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

  // Also resolve {{Role_outfit}} tokens cleanly if present
  const resolveOutfitTokens = (txt?: string) => {
    if (!txt) return txt;
    return txt.replace(/\{\{([^}]+)_outfit\}\}/gi, (_match, rawRole) => {
      const target = String(rawRole || '').trim().toLowerCase();
      const matched = characters.find((c: any) => {
        const r = getCharacterRoleTitle(c).toLowerCase();
        const n = getCharacterDisplayName(c).toLowerCase();
        return r === target || r.replace(/^the\s+/, '') === target.replace(/^the\s+/, '') || n === target;
      });
      const outfit =
        matched?.profile_data?.outfit ||
        matched?.profile_data?.costume ||
        matched?.profile_data?.attire ||
        'their signature party outfit';
      return String(outfit);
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
    lineDirections: spec.lineDirections?.map((ld) => ({
      ...ld,
      speaker: h(ld.speaker) || ld.speaker,
      deliveryNote: h(ld.deliveryNote),
    })),
  };
}
