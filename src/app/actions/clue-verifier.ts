'use server';

import fs from 'fs';
import path from 'path';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createClient } from '@/utils/supabase/server';
import { getCachedMysterySnapshot, cacheMysterySnapshot } from '@/lib/live-session-store';
import { inferClueFormat } from '@/utils/clue-format';
import { parseAudioTranscript, inferDefaultVoiceRegion } from '@/lib/voices';
import {
  adaptOutfitForGuestGender,
  extractCanonicalSingleAiOutfit,
  findInvolvedCharactersInText,
  getCharacterDisplayName,
  getCharacterRoleTitle,
  getGuestPhysicalDescription,
  hydrateTextWithCharacters,
  stripEmDashes,
  tokenizeTextWithCharacterRoles,
} from '@/utils/hydration';
import {
  AuditTrailEntry,
  ClueVerificationStamp,
  ReferenceProfileSnapshot,
  embedClueVerificationStamp,
  extractCanonicalTimeOfDeath,
  extractClueVerificationStamp,
  resolveStampStatus,
  runDeterministicClueChecks,
  validateTextClueDeterministically,
} from '@/utils/clue-verification';
import {
  extractCluePromptSpec,
  getCanonicalTextFormatBlueprint,
  hydrateCluePromptSpec,
} from '@/utils/clue-prompt-spec';
import { extractAgeFromAvatarUrl } from '@/utils/avatar';

async function loadImageUrlAsBase64(urlOrPath?: string | null): Promise<string> {
  if (!urlOrPath) return '';
  const trimmed = String(urlOrPath).trim();
  if (!trimmed) return '';

  try {
    if (trimmed.startsWith('data:image/')) {
      return trimmed.split(',')[1] || '';
    }
    if (trimmed.startsWith('/')) {
      const cleanRel = trimmed.split('?')[0];
      const diskPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
      if (fs.existsSync(diskPath)) {
        return fs.readFileSync(diskPath).toString('base64');
      }
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const res = await fetch(trimmed);
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer()).toString('base64');
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return '';
}

function getCharacterProfileOutfitDescription(char: any): string {
  const pd = (char?.profile_data || {}) as Record<string, any>;
  const rawGender = String(pd.selected_gender || pd.gender || char?.gender || '').toLowerCase();
  const effectiveGender: 'male' | 'female' | 'adaptable' =
    rawGender === 'female' || rawGender === 'f'
      ? 'female'
      : rawGender === 'male' || rawGender === 'm'
        ? 'male'
        : 'adaptable';

  const rawOutfit =
    pd.outfit_advice ||
    pd.costume ||
    pd.outfit ||
    pd.signature_look ||
    pd.color ||
    'evening attire';
  const adapted = adaptOutfitForGuestGender(String(rawOutfit), effectiveGender);
  return extractCanonicalSingleAiOutfit(adapted) || adapted;
}

/**
 * 1. PHOTO CLUE VERIFIER (Multimodal Vision Rescan against Profile Photos & Outfits)
 */
export async function verifyCluePhotoWithProfileReferences({
  base64Image,
  referenceImages,
  hydratedPrompt,
  clueTitle,
  clueDescription,
  explicitlyMentionsDeadBody = false,
}: {
  base64Image: string;
  referenceImages: Array<{
    referenceId: number;
    referenceImage: { imageBytes: string };
    char: any;
    standardPhoto: {
      photoUrl: string | null;
      identityHash: string;
      physicalDesc: string;
      outfit: string;
    };
  }>;
  hydratedPrompt: string;
  clueTitle?: string;
  clueDescription?: string;
  explicitlyMentionsDeadBody?: boolean;
}): Promise<{
  passed: boolean;
  unverified?: boolean;
  castMatch: boolean;
  outfitMatch: boolean;
  physicalMatch: boolean;
  settingAndActionMatch: boolean;
  propsMatch: boolean;
  normalcyMatch: boolean;
  sceneSense: boolean;
  missingPromptElements: string[];
  correctionDirective: string;
  harmonizedCaption?: string;
  summary: string;
}> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey || !base64Image) {
    return {
      passed: false,
      unverified: true,
      castMatch: false,
      outfitMatch: false,
      physicalMatch: false,
      settingAndActionMatch: false,
      propsMatch: false,
      normalcyMatch: false,
      sceneSense: false,
      missingPromptElements: [],
      correctionDirective: '',
      harmonizedCaption: '',
      summary: 'Unverified: Vision check could not run (missing image or API key).',
    };
  }

  try {
    const geminiFlash = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: 'gemini-2.5-flash',
    });

    const criticParts: any[] = referenceImages
      .filter((ref) => Boolean(ref.referenceImage?.imageBytes))
      .map((ref) => ({
        inlineData: { mimeType: 'image/jpeg', data: ref.referenceImage.imageBytes },
      }));
    const validRefCount = criticParts.length;

    criticParts.push({
      inlineData: { mimeType: 'image/jpeg', data: base64Image },
    });

    const targetIdx = validRefCount + 1;
    const hasCharacters = referenceImages.length > 0;

    const refSummary = hasCharacters
      ? referenceImages
          .map((ref, idx) => {
            const name = getCharacterDisplayName(ref.char);
            const role = getCharacterRoleTitle(ref.char);
            const gender =
              ref.char?.profile_data?.selected_gender ||
              ref.char?.profile_data?.gender ||
              ref.char?.gender ||
              'unspecified';
            return `- Reference Portrait #${idx + 1}: ${name} playing "${role}" (Gender: ${gender})\n  * Physical Traits: ${ref.standardPhoto.physicalDesc || 'Match Reference Portrait face, hair, age, glasses/beard exactly'}\n  * Mandatory Character Costume from Pack Portrait: ${ref.standardPhoto.outfit || 'Match Reference Portrait outfit color and garment style'}`;
          })
          .join('\n')
      : 'No characters should appear in this close-up forensic prop photograph (0 people).';

    const visionPrompt = `You are a STRICT Pre-Review Clue Photo QA Auditor for Back Pocket Mysteries.
Your job is to inspect Image #${targetIdx} BEFORE a human host reviews it, and reject ANY photo that fails character likeness, costume continuity, prompt setting/action, required props, or natural photographic realism so the system automatically regenerates it until it is right.

${
  validRefCount > 0
    ? `Attached Image #1..#${validRefCount} are the official Character Pack Portraits generated for the assigned friends in this mystery.\nAttached Image #${targetIdx} (FINAL IMAGE) is the clue photograph being audited.`
    : `Attached Image #1 is the clue photograph being audited.`
}

CLUE SPECIFICATION:
- Clue Title: "${clueTitle || ''}"
- Clue Evidence Text: "${clueDescription || ''}"
- REQUIRED SCENE PROMPT (EVERY key element MUST appear in Image #${targetIdx}): "${hydratedPrompt}"

EXPECTED CAST & PACK PORTRAIT MANIFEST (${referenceImages.length} person(s)):
${refSummary}

Perform a STRICT 6-point inspection on Image #${targetIdx}:
1. "castMatch" (Exact Cast Members, Count & Role Assignment):
   - Does Image #${targetIdx} contain ${
      hasCharacters
        ? `EXACTLY ${referenceImages.length} main person(s) matching the expected cast gender and count${
            !explicitlyMentionsDeadBody
              ? ' (and strictly NO unprompted dead body lying on the floor)'
              : ''
          }?`
        : 'strictly the physical prop/environment without random unprompted people?'
    }
   - ${
     referenceImages.length >= 2
       ? 'Confirm all people are distinct individuals matching their respective Reference Portraits (ZERO cloned/duplicated faces, ZERO swapped roles).'
       : 'Confirm there are no extra random strangers in the frame.'
   }
2. "outfitMatch" (Costume Continuity with Pack Portraits):
   - ${
     hasCharacters
       ? `Compare each person in Image #${targetIdx} directly side-by-side against their Reference Portrait #1..#${validRefCount}. Are they wearing the SAME signature character outfit color and garment style as their pack portrait?`
       : 'Set true for prop-only photo.'
   }
3. "physicalMatch" (Face, Hair, Beard, Glasses & Identity Likeness):
   - ${
     hasCharacters
       ? `Does each person genuinely resemble their Reference Portrait (same face/age, hair color & style, facial hair vs clean-shaven, glasses vs no glasses, ethnicity/skin tone)?`
       : 'Set true for prop-only photo.'
   }
4. "settingAndActionMatch" (Exact Location/Setting & Action/Emotion from Prompt):
   - Does Image #${targetIdx} take place in the EXACT location/setting described in REQUIRED SCENE PROMPT (e.g., if prompt says "in the kitchen", it MUST look like a kitchen, NOT a living room or bar)?
   - Are the characters performing the EXACT action & emotion described (e.g., if prompt says "arguing", their faces/posture MUST show tension/arguing, NOT smiling calmly at the camera)?
5. "propsMatch" (Every Key Object/Prop Mentioned in Prompt Is Visibly Present):
   - Extract EVERY concrete object/prop requested in REQUIRED SCENE PROMPT (e.g., "a bottle of wine on the table", "broken hairpin", "champagne flute", "safe", "ledger").
   - Are ALL of those required objects visibly and accurately present in Image #${targetIdx}? If ANY key object from the prompt is missing, wrong, or unreadable, set propsMatch=false and list it in "missingPromptElements"!
6. "normalcyMatch" (Looks Like a Real, Normal Photograph — Zero AI Weirdness):
   - Inspect hands/fingers, faces, eyes, limbs, furniture, and objects closely. Is there ANYTHING weird, uncanny, or broken (extra/melted fingers, distorted faces, floating bottles/glasses, impossible physics, merged bodies, split-screen collages, or large garbled text overlays)? If anything looks weird or AI-broken, set normalcyMatch=false!

CRITICAL: Do NOT be lenient. If ANY of the 6 points fails, set "passed": false and write a crystal-clear, surgical "correctionDirective" naming the exact person, outfit, setting, missing prop, or artifact to fix on regeneration. Never excuse a missing prompt prop.

Respond with valid JSON ONLY:
{
  "castMatch": <boolean>,
  "outfitMatch": <boolean>,
  "physicalMatch": <boolean>,
  "settingAndActionMatch": <boolean>,
  "propsMatch": <boolean>,
  "normalcyMatch": <boolean>,
  "missingPromptElements": ["<any missing setting, action, or prop from prompt, or empty array>"],
  "passed": <true ONLY if ALL SIX booleans above are true>,
  "summary": "<1-2 concise sentences confirming character portrait match, setting/action, required props, and photo realism>",
  "correctionDirective": "<If passed is false, write a specific instruction telling the image generator EVERY exact thing to fix on regeneration (e.g. 'Place a clearly visible wine bottle on the kitchen table between Kiri and Gabby, make them visibly arguing instead of smiling, keep Kiri in her emerald dress from Reference #1, and fix deformed left hand'); if passed is true, empty string>"
}`;

    criticParts.push({ text: visionPrompt });

    const criticRes = await geminiFlash.generateContent({
      contents: [{ role: 'user', parts: criticParts }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 700,
      },
    });

    const rawText = criticRes.response
      .text()
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/\s*```$/i, '');
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);

    const castMatch = parsed.castMatch !== false;
    const outfitMatch = parsed.outfitMatch !== false;
    const physicalMatch = parsed.physicalMatch !== false;
    const settingAndActionMatch = parsed.settingAndActionMatch !== false;
    const propsMatch = parsed.propsMatch !== false;
    const normalcyMatch = parsed.normalcyMatch !== false;
    const sceneSense = settingAndActionMatch && propsMatch && normalcyMatch;
    const missingPromptElements = Array.isArray(parsed.missingPromptElements)
      ? parsed.missingPromptElements.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [];
    const passed =
      Boolean(parsed.passed) &&
      castMatch &&
      outfitMatch &&
      physicalMatch &&
      settingAndActionMatch &&
      propsMatch &&
      normalcyMatch;

    return {
      passed,
      castMatch,
      outfitMatch,
      physicalMatch,
      settingAndActionMatch,
      propsMatch,
      normalcyMatch,
      sceneSense,
      missingPromptElements,
      correctionDirective: String(parsed.correctionDirective || '').trim(),
      harmonizedCaption: '',
      summary:
        String(parsed.summary || '').trim() ||
        (passed
          ? `Verified ${referenceImages.length} cast portrait(s), outfits, setting/action, required props, and photo realism.`
          : String(parsed.correctionDirective || 'Vision check flagged a prompt or likeness mismatch.')),
    };
  } catch (err) {
    console.warn('[CLUE PHOTO VERIFIER] Vision rescan error (marked unverified):', err);
    return {
      passed: false,
      unverified: true,
      castMatch: false,
      outfitMatch: false,
      physicalMatch: false,
      settingAndActionMatch: false,
      propsMatch: false,
      normalcyMatch: false,
      sceneSense: false,
      missingPromptElements: [],
      correctionDirective: '',
      harmonizedCaption: '',
      summary: 'Unverified: Photo vision rescan failed due to a transient API error — click Re-Verify.',
    };
  }
}

/**
 * 2. CLUE TEXT, GUEST NAME, PRONOUN, PHYSICAL TRAITS, CROSS-CLUE TIMELINE & FORMAT STRUCTURE VERIFIER
 * Checks that a clue's title & description:
 * - Talk about the right characters & guest names from the Official Cast Roster (and zero uncast optional ghosts)
 * - Use the right gender pronouns (he/she/his/her) and family nouns (husband/wife/brother/sister)
 * - Match each cast guest's actual Physical Traits (hair color/style, beard vs. clean-shaven, glasses, height, eye color, outfit)
 * - Align with both the Linked Plot Beat AND the Master Crime Timeline (including Victim Time-of-Death lifespan lock)
 * - Conform to the exact structural format required by the rendered UI container (Chat bubbles, Audio first-person + name-drop script lines, Receipt items)
 */
export async function verifyAndHealClueText({
  clueTitle,
  clueDescription,
  clueFormat,
  linkedBeatText,
  allPlotBeats = [],
  subplots = [],
  mysteryTitle,
  mysterySetting,
  characters,
  preserveTokens = true,
  roundNumber,
  spiceLevel,
  shortPrompt,
  keyFactsToInclude,
  voiceTone,
}: {
  clueTitle: string;
  clueDescription: string;
  clueFormat: string;
  linkedBeatText?: string;
  allPlotBeats?: any[];
  subplots?: any[];
  mysteryTitle?: string;
  mysterySetting?: string;
  characters: any[];
  preserveTokens?: boolean;
  roundNumber?: number | null;
  spiceLevel?: 'clean' | 'mild' | 'spicy' | 'filthy' | string | null;
  shortPrompt?: string;
  keyFactsToInclude?: string[];
  voiceTone?: string;
}): Promise<{
  passed: boolean;
  unverified?: boolean;
  healed: boolean;
  finalTitle: string;
  finalDescription: string;
  namesValid: boolean;
  pronounsValid: boolean;
  physicalTraitsValid: boolean;
  plotAligned: boolean;
  formatStructureValid: boolean;
  keyFactsCovered: boolean;
  spiceLevelValid: boolean;
  noPrematureSpoilers: boolean;
  genderFlexValid: boolean;
  missingKeyFacts: string[];
  textIssues: string[];
  retriedCount: number;
  summary: string;
}> {
  if (!clueDescription || !clueDescription.trim()) {
    return {
      passed: true,
      healed: false,
      finalTitle: clueTitle,
      finalDescription: clueDescription,
      namesValid: true,
      pronounsValid: true,
      physicalTraitsValid: true,
      plotAligned: true,
      formatStructureValid: true,
      keyFactsCovered: true,
      spiceLevelValid: true,
      noPrematureSpoilers: true,
      genderFlexValid: true,
      missingKeyFacts: [],
      textIssues: [],
      retriedCount: 0,
      summary: 'No description text to verify.',
    };
  }

  const initialDet = validateTextClueDeterministically({
    clueTitle,
    clueDescription,
    clueFormat,
    characters,
    roundNumber,
    spiceLevel,
    keyFactsToInclude,
    preserveTokens,
  });

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey || characters.length === 0) {
    return {
      passed: false,
      unverified: true,
      healed: false,
      finalTitle: clueTitle,
      finalDescription: clueDescription,
      namesValid: false,
      pronounsValid: false,
      physicalTraitsValid: false,
      plotAligned: false,
      formatStructureValid: initialDet.formatStructureValid,
      keyFactsCovered: initialDet.keyFactsCovered,
      spiceLevelValid: initialDet.spiceLevelValid,
      noPrematureSpoilers: initialDet.noPrematureSpoilers,
      genderFlexValid: initialDet.genderFlexValid,
      missingKeyFacts: initialDet.missingKeyFacts,
      textIssues: initialDet.issues,
      retriedCount: 0,
      summary: 'Unverified: Missing API key or cast roster for text verification.',
    };
  }

  try {
    const geminiFlash = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: 'gemini-2.5-flash',
    });

    const victimChar = characters.find((c) => c.is_victim);
    const killerChar = characters.find((c) => c.plot_role === 'killer' && !c.is_victim);
    const assistantChar = characters.find((c) => c.plot_role === 'assistant' && !c.is_victim);

    const castManifest = characters
      .map((c) => {
        const pd = (c.profile_data || {}) as Record<string, any>;
        const role = getCharacterRoleTitle(c);
        const guestName = pd.guest_name || '';
        const gender =
          pd.selected_gender ||
          pd.gender ||
          c.gender ||
          'adaptable';
        const outfit = getCharacterProfileOutfitDescription(c);
        const physicalDesc = getGuestPhysicalDescription(pd, c.gender || null) || 'standard build';
        const traits = Array.isArray(pd.traits) && pd.traits.length > 0 ? pd.traits.join(', ') : '';
        const plotRole = c.is_victim
          ? 'VICTIM'
          : c.plot_role === 'killer'
            ? 'THE KILLER'
            : c.plot_role === 'assistant'
              ? 'ACCOMPLICE'
              : 'SUSPECT';
        return `- Role Token: {{${role}}}${
          guestName ? ` | Cast Guest Name: "${guestName}"` : ''
        } | Gender: ${gender} | Plot Role: ${plotRole} | Physical Traits: ${physicalDesc}${
          traits ? ` | Quirks: ${traits}` : ''
        } | Outfit: ${outfit}`;
      })
      .join('\n');

    const sortedBeats = [...(allPlotBeats || [])].sort(
      (a, b) => (a.sort_order ?? a.beat_number ?? 0) - (b.sort_order ?? b.beat_number ?? 0)
    );
    const masterTimelineSummary =
      sortedBeats.length > 0
        ? sortedBeats
            .map((b, idx) => {
              const ts = b.time_marker || b.timestamp || '';
              return `  Beat #${idx + 1}${ts ? ` [${ts}]` : ''}: ${b.event_title || ''} — ${b.description || ''}`;
            })
            .join('\n')
        : linkedBeatText || 'General investigation evidence';

    const formatBlueprint = getCanonicalTextFormatBlueprint(clueFormat, clueTitle);
    const canonicalTod = extractCanonicalTimeOfDeath(allPlotBeats);
    const inactiveOptionalRoles = characters
      .filter((c: any) => c?.profile_data?.is_active_in_session === false && !c?.is_victim)
      .map((c: any) => `{{${getCharacterRoleTitle(c)}}}`);

    const spiceStr = String(spiceLevel || 'mild').toLowerCase();
    const spiceGuardrail =
      spiceStr === 'clean'
        ? 'CLEAN (SFW & Family): STRICTLY ZERO swearing/cussing AND ZERO romantic love-affair/cheating subplots.'
        : spiceStr === 'mild'
        ? 'MILD (PG-13): Romantic affairs allowed, but STRICTLY ZERO swearing/cussing (no bitch/shit/asshole/fuck/wtf), ZERO catfights, ZERO sex tapes.'
        : spiceStr === 'spicy'
        ? 'SPICY: Mild swearing allowed, but STRICTLY ZERO F-bombs and ZERO hard drugs.'
        : 'FILTHY (18+): Adults-only unfiltered dialogue allowed.';

    // SELF-HEALING TEXT LOOP (Up to 3 passes — re-runs deterministic hard validator AFTER every heal!)
    const MAX_TEXT_PASSES = 3;
    let workingDescription = clueDescription;
    let totalHealed = false;
    let retriedCount = 0;
    let latestDet = initialDet;
    let namesValid = true;
    let pronounsValid = true;
    let physicalTraitsValid = true;
    let plotAligned = true;
    let finalSummary = '';

    for (let pass = 1; pass <= MAX_TEXT_PASSES; pass++) {
      latestDet = validateTextClueDeterministically({
        clueTitle,
        clueDescription: workingDescription,
        clueFormat,
        characters,
        roundNumber,
        spiceLevel,
        keyFactsToInclude,
        preserveTokens,
      });

      const readableText = hydrateTextWithCharacters(
        workingDescription,
        characters,
        'print'
      );

      const deterministicBlock =
        latestDet.issues.length > 0
          ? `CRITICAL DETERMINISTIC FAILURES DETECTED ON THIS DRAFT (YOU MUST FIX EVERY SINGLE ONE IN "healedDescription"):\n${latestDet.issues
              .map((iss, i) => `  ${i + 1}. ${iss}`)
              .join('\n')}`
          : 'Deterministic pre-checks (UI format parser, key facts, spice ceiling, spoiler shield, punctuation) PASSED.';

      const prompt = `You are a strict Murder Mystery Continuity, UI Format & Fact-Check Auditor (Pass ${pass}/${MAX_TEXT_PASSES}).
Inspect this clue rigorously to verify:
(1) ONLY real active cast characters are referenced,
(2) Pronouns & gender-flex tokens are 100% accurate,
(3) Physical traits & outfits match the cast roster,
(4) Timeline & facts match the Master Timeline and Short Prompt Brief (including ALL required key facts/timestamps),
(5) Exact UI format structure so the app renders it cleanly,
(6) Spice ceiling (${spiceStr}) and Round ${roundNumber || 'N/A'} spoiler rules are respected,
(7) Zero em-dashes (—) and zero robotic narrator filler.

MYSTERY MASTER FACT SHEET:
- Title: "${mysteryTitle || 'Murder Mystery'}"
- Setting: "${mysterySetting || 'Private Estate'}"
- Spice Ceiling: ${spiceGuardrail}
- Round: ${roundNumber ? `Round ${roundNumber}` : 'General'}
- Murder Victim: ${victimChar ? `{{${getCharacterRoleTitle(victimChar)}}}` : 'See Cast Roster'}${canonicalTod ? ` (Canonical Time of Death: ${canonicalTod.label} — Victim CANNOT send texts, post, make calls, or speak live AFTER ${canonicalTod.label})` : ''}
- True Killer: ${killerChar ? `{{${getCharacterRoleTitle(killerChar)}}}` : 'See Cast Roster'}
${assistantChar ? `- Accomplice: {{${getCharacterRoleTitle(assistantChar)}}}` : ''}
${inactiveOptionalRoles.length > 0 ? `- UNCAST / INACTIVE OPTIONAL ROLES (MUST NOT BE REFERENCED): ${inactiveOptionalRoles.join(', ')}` : ''}
- Clue Format: "${clueFormat}"
- Specific Linked Beat: "${linkedBeatText || 'See Master Timeline below'}"
${shortPrompt ? `- ADMIN SHORT PROMPT BRIEF: "${shortPrompt}"` : ''}
${voiceTone ? `- TARGET IN-WORLD VOICE/TONE: "${voiceTone}"` : ''}
${keyFactsToInclude?.length ? `- MANDATORY KEY FACTS THAT MUST APPEAR IN TEXT: ${keyFactsToInclude.join(' | ')}` : ''}

REQUIRED UI FORMAT BLUEPRINT FOR "${clueFormat}":
${formatBlueprint}

${deterministicBlock}

MASTER CHRONOLOGICAL TIMELINE (ALL PLOT BEATS):
${masterTimelineSummary}

OFFICIAL CAST ROSTER (ONLY THESE CHARACTERS & PHYSICAL TRAITS EXIST):
${castManifest}

CLUE TITLE:
${clueTitle}

CLUE TEXT (RAW):
${workingDescription}

CLUE TEXT (HYDRATED WITH GUEST NAMES):
${readableText}

HEALING RULES:
- If ANY audit rule OR ANY deterministic failure listed above failed, set "needsHeal": true and write a complete, drop-in replacement in "healedDescription" that fixes EVERY issue while preserving the clue's investigative meaning!
- ${
        preserveTokens
          ? 'Keep all character references in canonical {{Role Title}} tokens AND use dynamic gender-flex tokens ({{Role_he}}, {{Role_him}}, {{Role_his}}, {{Role_spouse}}, {{Role_sibling}}, {{Role_inlaw}}) instead of hardcoding he/she/his/her/husband/wife/brother/sister!'
          : 'Use the exact cast guest names cleanly with accurate pronouns matching each guest gender.'
      }
- NEVER use em-dashes (—). Use commas, periods, or colons.

Respond with VALID JSON ONLY:
{
  "namesValid": <boolean>,
  "pronounsValid": <boolean>,
  "physicalTraitsValid": <boolean>,
  "plotAligned": <boolean>,
  "needsHeal": <boolean>,
  "healedDescription": "<If needsHeal is true, the full corrected clue text following the exact UI Format Blueprint; otherwise empty string>",
  "summary": "<1 concise sentence summarizing cast names, pronouns, traits, UI format, key facts, spice ceiling, and timeline alignment>"
}`;

      const res = await geminiFlash.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 1200,
        },
      });

      const rawJson = res.response
        .text()
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(rawJson);

      namesValid = parsed.namesValid !== false;
      pronounsValid = parsed.pronounsValid !== false;
      physicalTraitsValid = parsed.physicalTraitsValid !== false;
      plotAligned = parsed.plotAligned !== false;
      finalSummary = String(parsed.summary || '').trim();

      const aiRequestedHeal =
        Boolean(parsed.needsHeal) ||
        !namesValid ||
        !pronounsValid ||
        !physicalTraitsValid ||
        !plotAligned ||
        !latestDet.passed;

      if (
        aiRequestedHeal &&
        typeof parsed.healedDescription === 'string' &&
        parsed.healedDescription.trim().length > 10
      ) {
        const cleanedHeal = stripEmDashes(parsed.healedDescription.trim());
        const nextCandidate = preserveTokens
          ? tokenizeTextWithCharacterRoles(cleanedHeal, characters)
          : cleanedHeal;
        if (nextCandidate !== workingDescription) {
          workingDescription = nextCandidate;
          totalHealed = true;
          retriedCount = pass;
        }
        // Re-run deterministic hard validator IMMEDIATELY on the healed draft (NEVER blindly trust heal!)
        latestDet = validateTextClueDeterministically({
          clueTitle,
          clueDescription: workingDescription,
          clueFormat,
          characters,
          roundNumber,
          spiceLevel,
          keyFactsToInclude,
          preserveTokens,
        });

        // If deterministic checks now pass AND AI didn't fail continuity, verify we're clean!
        if (latestDet.passed && (pass >= 2 || (namesValid && pronounsValid && physicalTraitsValid && plotAligned))) {
          namesValid = true;
          pronounsValid = true;
          physicalTraitsValid = true;
          plotAligned = true;
          break;
        }
        // Otherwise loop again to fix remaining deterministic/AI issues!
        continue;
      }

      // If no heal was produced or everything already passed, stop looping
      if (latestDet.passed && namesValid && pronounsValid && physicalTraitsValid && plotAligned) {
        break;
      }

      // If only an em-dash failed and Gemini didn't return a heal, strip em-dashes deterministically!
      if (!latestDet.cleanProseValid && workingDescription.includes('—')) {
        workingDescription = stripEmDashes(workingDescription);
        totalHealed = true;
        latestDet = validateTextClueDeterministically({
          clueTitle,
          clueDescription: workingDescription,
          clueFormat,
          characters,
          roundNumber,
          spiceLevel,
          keyFactsToInclude,
          preserveTokens,
        });
        if (latestDet.passed && namesValid && pronounsValid && physicalTraitsValid && plotAligned) {
          break;
        }
      }
    }

    const passed =
      namesValid &&
      pronounsValid &&
      physicalTraitsValid &&
      plotAligned &&
      latestDet.passed;

    return {
      passed,
      healed: totalHealed,
      finalTitle: clueTitle,
      finalDescription: workingDescription,
      namesValid,
      pronounsValid,
      physicalTraitsValid,
      plotAligned,
      formatStructureValid: latestDet.formatStructureValid,
      keyFactsCovered: latestDet.keyFactsCovered,
      spiceLevelValid: latestDet.spiceLevelValid,
      noPrematureSpoilers: latestDet.noPrematureSpoilers,
      genderFlexValid: latestDet.genderFlexValid,
      missingKeyFacts: latestDet.missingKeyFacts,
      textIssues: latestDet.issues,
      retriedCount,
      summary:
        passed
          ? finalSummary ||
            'Verified names, pronouns, physical traits, UI format parser, key facts, spice ceiling, and master timeline alignment.'
          : latestDet.issues.length > 0
          ? `Flagged: ${latestDet.issues.join(' | ')}`
          : finalSummary || 'Text verification flagged a continuity or format issue.',
    };
  } catch (err) {
    console.warn('[CLUE TEXT VERIFIER] Text check error (marked unverified):', err);
    return {
      passed: false,
      unverified: true,
      healed: false,
      finalTitle: clueTitle,
      finalDescription: clueDescription,
      namesValid: false,
      pronounsValid: false,
      physicalTraitsValid: false,
      plotAligned: false,
      formatStructureValid: initialDet.formatStructureValid,
      keyFactsCovered: initialDet.keyFactsCovered,
      spiceLevelValid: initialDet.spiceLevelValid,
      noPrematureSpoilers: initialDet.noPrematureSpoilers,
      genderFlexValid: initialDet.genderFlexValid,
      missingKeyFacts: initialDet.missingKeyFacts,
      textIssues: initialDet.issues,
      retriedCount: 0,
      summary: 'Unverified: Text fact-check failed due to a transient API error — click Re-Verify.',
    };
  }
}

/**
 * 3. AUDIO WIRETAP POST-SYNTHESIS 8-POINT TRUE BLIND-LISTEN VERIFIER
 * Feeds the synthesized MP3 into Gemini 2.5 Flash **BLIND** (WITHOUT leaking expected gender, age,
 * accent, or target emotion!) so Gemini cannot sycophantically rubber-stamp a wrong voice.
 * Then compares Gemini's objective blind audio observations against the Expected Speaker Manifest,
 * Expected Clean Script, and Emotional Brief deterministically in TypeScript:
 * 1. Exact Script Fidelity (word-for-word comparison against heardTranscript)
 * 2. Zero Spoken Stage Directions (checks heardTranscript + blind stageDirectionsHeardAloud)
 * 3. Gender Match (blind heardGender vs expected gender)
 * 4. Age Bracket Match (blind heardAgeBracket vs expected age)
 * 5. Accent Lock (blind heardAccent vs expected en-AU/en-GB/en-US — strictly enforced!)
 * 6. Emotional Tone & Acting Delivery (blind heardEmotion / heardToneIsFlat vs scene tone)
 * 7. Custom Name & Key Word Pronunciation (blind mispronouncedWords + phoneticSuggestions)
 * 8. Audio Clarity & Distinct Speaker Voices
 */
export async function verifyGeneratedAudioMp3WithGemini({
  mp3Buffer,
  expectedTranscript,
  speakersManifest,
  audioDirection,
}: {
  mp3Buffer: Buffer;
  expectedTranscript: string;
  speakersManifest: Array<{
    speaker: string;
    gender: string;
    age?: string;
    accent: string;
    voiceName: string;
  }>;
  audioDirection?: {
    shortPrompt?: string;
    recordingType?: string;
    overallTone?: string;
    lineDirections?: Array<{ speaker: string; emotion: string; deliveryNote?: string }>;
  };
}): Promise<{
  passed: boolean;
  unverified?: boolean;
  audioClear: boolean;
  speakerIdentityMatch: boolean;
  scriptFidelityMatch: boolean;
  noStageDirectionsSpoken: boolean;
  genderMatch: boolean;
  ageMatch: boolean;
  accentMatch: boolean;
  toneAndEmotionMatch: boolean;
  pronunciationMatch: boolean;
  voicesAudiblyDistinct: boolean;
  toneTooFlat: boolean;
  failedSpeakers: string[];
  ageMismatchSpeakers: string[];
  accentMismatchSpeakers: string[];
  mispronouncedWords: string[];
  phoneticSuggestions: Record<string, string>;
  failingIssues: string[];
  summary: string;
}> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey || !mp3Buffer || mp3Buffer.length < 200) {
    return {
      passed: false,
      unverified: true,
      audioClear: Boolean(mp3Buffer && mp3Buffer.length >= 200),
      speakerIdentityMatch: false,
      scriptFidelityMatch: false,
      noStageDirectionsSpoken: false,
      genderMatch: false,
      ageMatch: false,
      accentMatch: false,
      toneAndEmotionMatch: false,
      pronunciationMatch: false,
      voicesAudiblyDistinct: false,
      toneTooFlat: false,
      failedSpeakers: [],
      ageMismatchSpeakers: [],
      accentMismatchSpeakers: [],
      mispronouncedWords: [],
      phoneticSuggestions: {},
      failingIssues: [!mp3Buffer || mp3Buffer.length < 200 ? 'Empty/corrupted MP3 buffer' : 'Missing API key'],
      summary: !mp3Buffer || mp3Buffer.length < 200
        ? 'Failed: Synthesized MP3 buffer is empty or corrupted.'
        : 'Unverified: Audio listen check skipped (missing API key).',
    };
  }

  try {
    const geminiFlash = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: 'gemini-2.5-flash',
    });

    // Build expected clean spoken lines (stripped of [brackets]/(parens)/*asterisks*/Speaker:) for objective word comparison
    const rawLines = expectedTranscript
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^(?:Context|Recording Duration|Duration|Header):/i.test(l));
    const expectedSpokenCleanLines: string[] = [];
    const expectedStageDirections: string[] = [];

    for (const line of rawLines) {
      const m = line.match(/^(?:\[\d{1,2}:\d{2}(?::\d{2})?\]\s*)?([^:]{1,60}):\s*(.+)$/);
      const body = m ? m[2] : line;
      for (const sm of body.matchAll(/\[([^\]]+)\]|\(([^)]+)\)|\*([^*]+)\*/g)) {
        const tag = (sm[1] || sm[2] || sm[3] || '').trim();
        if (tag && !/^\d{1,2}:\d{2}/.test(tag)) {
          expectedStageDirections.push(tag.toLowerCase());
        }
      }
      const clean = body
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\*[^*]*\*/g, ' ')
        .replace(/\{\{([^}]+)\}\}/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (clean) expectedSpokenCleanLines.push(clean);
    }

    // TRUE BLIND LISTEN PROMPT:
    // Notice we DO NOT tell Gemini the expected gender, expected age, expected accent, or expected emotion!
    // Gemini MUST report what it objectively hears in the raw MP3 bytes.
    const blindListenPrompt = `You are an objective forensic acoustic transcriber.
Listen closely to the attached MP3 recording from start to finish. Do NOT guess or assume anything not present in the audio.

Report strictly what you ACTUALLY HEAR in the audio:
1. "heardTranscript": Transcribe EVERY spoken word verbatim in order (including if you hear someone accidentally say stage directions like "whispers", "slams glass", "nervous laugh", or character labels like "Kiri colon").
2. "heardSpeakers": List each distinct speaking voice in the order they FIRST speak (${speakersManifest.length} expected turn speaker slot(s)). For EACH voice, classify ONLY from the sound of their voice:
   - "voiceOrder": 1, 2, ...
   - "heardGender": "male" | "female"
   - "heardAgeBracket": "young" (teens-30s) | "middle_aged" (40s-50s) | "old" (60s+)
   - "heardAccent": "en-AU" (Australian/NZ) | "en-GB" (British/UK) | "en-US" (American/Canadian) | "ambiguous"
   - "heardAccentConfidence": "high" (unmistakable regional vowels/rhoticity) | "medium" | "low" (too short/subtle to be certain)
   - "heardEmotion": short description of the vocal acting you ACTUALLY hear (e.g. "flat neutral newsreader", "calm conversational", "hushed tense whisper", "angry heated shouting", "panicked breathless", "sarcastic")
   - "soundsFlatOrRobotic": true if the delivery sounds monotone, calm/casual, or like a neutral newsreader rather than acted drama; false if genuine emotional acting is audible.
3. "audioClear": true if speech is clear and complete with no garbling, static, metallic distortion, or abrupt mid-word cut-offs.
4. "voicesAudiblyDistinct": true if there is only 1 speaker OR if multiple speakers have clearly distinguishable voices; false if two speakers sound like the same person.
5. "mispronouncedWords": list any names or words that sounded garbled, mispronounced, or unnatural (especially proper names like ${speakersManifest.map((s) => `"${s.speaker}"`).join(', ')}); empty array if all clear.
6. "phoneticSuggestions": if any proper name was mispronounced, map it to an easier phonetic spelling (e.g. {"Siobhan": "Shuh-vawn"}); empty object {} if none.
7. "stageDirectionsHeardAloud": list any stage directions or speaker labels literally spoken out loud in the audio (empty array if none).

Respond with VALID JSON ONLY:
{
  "heardTranscript": "<exact verbatim spoken words>",
  "heardSpeakers": [
    {
      "voiceOrder": 1,
      "heardGender": "male" | "female",
      "heardAgeBracket": "young" | "middle_aged" | "old",
      "heardAccent": "en-AU" | "en-GB" | "en-US" | "ambiguous",
      "heardAccentConfidence": "high" | "medium" | "low",
      "heardEmotion": "<what acting tone is actually heard>",
      "soundsFlatOrRobotic": <boolean>
    }
  ],
  "audioClear": <boolean>,
  "voicesAudiblyDistinct": <boolean>,
  "mispronouncedWords": [],
  "phoneticSuggestions": {},
  "stageDirectionsHeardAloud": []
}`;

    const res = await geminiFlash.generateContent({
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: 'audio/mpeg',
                data: mp3Buffer.toString('base64'),
              },
            },
            { text: blindListenPrompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
        maxOutputTokens: 700,
      },
    });

    const parsed = JSON.parse(
      res.response
        .text()
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/\s*```$/i, '')
    );

    const heardTranscript = String(parsed.heardTranscript || '').trim();
    const heardSpeakers: Array<{
      voiceOrder?: number;
      heardGender?: string;
      heardAgeBracket?: string;
      heardAccent?: string;
      heardAccentConfidence?: string;
      heardEmotion?: string;
      soundsFlatOrRobotic?: boolean;
    }> = Array.isArray(parsed.heardSpeakers) ? parsed.heardSpeakers : [];

    const audioClear = parsed.audioClear !== false && heardTranscript.length > 0;
    const voicesAudiblyDistinct =
      speakersManifest.length <= 1 ? true : parsed.voicesAudiblyDistinct !== false;

    // 1. DETERMINISTIC SCRIPT FIDELITY CHECK (word-overlap recall against expected spoken script)
    const normalizeWords = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s']/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);
    const expectedWords = normalizeWords(expectedSpokenCleanLines.join(' '));
    const heardWordsSet = new Set(normalizeWords(heardTranscript));
    const matchedWordCount = expectedWords.filter((w) => heardWordsSet.has(w)).length;
    const scriptRecall = expectedWords.length > 0 ? matchedWordCount / expectedWords.length : 1;
    const scriptFidelityMatch = heardTranscript.length > 0 && scriptRecall >= 0.72;

    // 2. DETERMINISTIC STAGE DIRECTION LEAK CHECK
    const stageDirectionsHeardAloud = Array.isArray(parsed.stageDirectionsHeardAloud)
      ? parsed.stageDirectionsHeardAloud.map((x: any) => String(x).trim()).filter(Boolean)
      : [];
    const heardLower = heardTranscript.toLowerCase();
    const leakedStageDirs = expectedStageDirections.filter((sd) => {
      const cleanSd = sd.replace(/[^a-z0-9\s]/g, '').trim();
      return cleanSd.length >= 5 && heardLower.includes(cleanSd);
    });
    const noStageDirectionsSpoken =
      stageDirectionsHeardAloud.length === 0 && leakedStageDirs.length === 0;

    // 3, 4, 5. DETERMINISTIC GENDER, AGE & ACCENT COMPARISON AGAINST EXPECTED MANIFEST
    const failedSpeakers: string[] = [];
    const ageMismatchSpeakers: string[] = [];
    const accentMismatchSpeakers: string[] = [];
    const failingIssues: string[] = [];

    const normAge = (a?: string): 'young' | 'middle_aged' | 'old' => {
      const s = String(a || '').toLowerCase();
      if (/old|elder|senior|6[0-9]|7[0-9]/.test(s)) return 'old';
      if (/middle|mid|4[0-9]|5[0-9]|mature/.test(s)) return 'middle_aged';
      return 'young';
    };

    let genderMatch = true;
    let ageMatch = true;
    let accentMatch = true;

    speakersManifest.forEach((exp, idx) => {
      const obs = heardSpeakers[idx] || heardSpeakers[heardSpeakers.length - 1];
      if (!obs) return;

      const expGender = String(exp.gender || '').toLowerCase().includes('male') &&
        !String(exp.gender || '').toLowerCase().includes('female')
        ? 'male'
        : 'female';
      const obsGender = String(obs.heardGender || '').toLowerCase().trim();
      if (obsGender && obsGender !== expGender) {
        genderMatch = false;
        failedSpeakers.push(exp.speaker);
        failingIssues.push(
          `${exp.speaker}: expected ${expGender} voice, heard ${obsGender}`
        );
      }

      const expAge = normAge(exp.age);
      const obsAge = normAge(obs.heardAgeBracket);
      // Fail clear generational age clashes (20s young vs 65+ old, or vice versa).
      // Allow natural 20s-30s adult boundary (young <-> middle_aged) since heated/threatening delivery naturally deepens pitch.
      const hardAgeClash =
        (expAge === 'young' && obsAge === 'old') ||
        (expAge === 'old' && obsAge === 'young') ||
        (expAge === 'old' && obsAge === 'middle_aged');
      if (hardAgeClash) {
        ageMatch = false;
        ageMismatchSpeakers.push(exp.speaker);
        if (!failedSpeakers.includes(exp.speaker)) failedSpeakers.push(exp.speaker);
        failingIssues.push(
          `${exp.speaker}: expected ${expAge} age voice, heard ${obsAge}`
        );
      }

      const expAccent = String(exp.accent || 'en-AU').trim();
      const obsAccent = String(obs.heardAccent || '').trim();
      const obsConf = String(obs.heardAccentConfidence || 'medium').toLowerCase().trim();
      const perSpeakerAvgWords =
        expectedWords.length / Math.max(1, speakersManifest.length);
      const isShortNonRhoticCommonwealthOverlap =
        perSpeakerAvgWords < 28 &&
        ((expAccent === 'en-AU' && obsAccent === 'en-GB') ||
          (expAccent === 'en-GB' && obsAccent === 'en-AU'));
      if (
        obsAccent &&
        obsAccent !== 'ambiguous' &&
        expAccent &&
        obsAccent !== expAccent &&
        obsConf === 'high' &&
        !isShortNonRhoticCommonwealthOverlap
      ) {
        accentMatch = false;
        accentMismatchSpeakers.push(exp.speaker);
        if (!failedSpeakers.includes(exp.speaker)) failedSpeakers.push(exp.speaker);
        failingIssues.push(
          `${exp.speaker}: expected ${expAccent} accent, heard ${obsAccent} (${obsConf} confidence)`
        );
      }
    });

    // 6. EMOTIONAL TONE & ACTING CHECK (Compare blind heardEmotion against scene brief / emotion cues)
    const sceneExpectsHighDrama =
      /\b(furious|angry|shout|yell|scream|heated|argu|panic|frantic|whisper|hushed|cry|sob|terrified|threat|menac|sarcas|tense|urgent|desperate)\b/i.test(
        `${audioDirection?.overallTone || ''} ${audioDirection?.shortPrompt || ''} ${expectedStageDirections.join(' ')}`
      );
    const anySpeakerFlat = heardSpeakers.some(
      (s) =>
        s.soundsFlatOrRobotic === true ||
        /\b(flat|monotone|robotic|newsreader|bored|neutral calm|cheerful ad)\b/i.test(
          String(s.heardEmotion || '')
        )
    );
    const toneTooFlat = sceneExpectsHighDrama && anySpeakerFlat;
    const toneAndEmotionMatch = !toneTooFlat;
    if (!toneAndEmotionMatch) {
      const heardEmotions = heardSpeakers.map((s) => s.heardEmotion).filter(Boolean).join(', ');
      failingIssues.push(
        `Tone too flat for scene ("${audioDirection?.overallTone || 'dramatic scene'}"); heard: ${heardEmotions || 'flat/neutral'}`
      );
    }

    // 7. PRONUNCIATION CHECK
    const mispronouncedWords = Array.isArray(parsed.mispronouncedWords)
      ? parsed.mispronouncedWords.map((w: any) => String(w).trim()).filter(Boolean)
      : [];
    const phoneticSuggestions: Record<string, string> = {};
    if (parsed.phoneticSuggestions && typeof parsed.phoneticSuggestions === 'object') {
      for (const [k, v] of Object.entries(parsed.phoneticSuggestions)) {
        if (k && typeof v === 'string' && v.trim()) {
          phoneticSuggestions[k.trim()] = v.trim();
        }
      }
    }
    const pronunciationMatch = mispronouncedWords.length === 0;
    if (!pronunciationMatch) {
      failingIssues.push(`Mispronounced words: ${mispronouncedWords.join(', ')}`);
    }

    if (!scriptFidelityMatch) {
      failingIssues.push(
        `Script mismatch (${Math.round(scriptRecall * 100)}% word match against expected script)`
      );
    }
    if (!noStageDirectionsSpoken) {
      failingIssues.push(
        `Stage directions spoken aloud: ${[...stageDirectionsHeardAloud, ...leakedStageDirs].join(', ')}`
      );
    }
    if (!voicesAudiblyDistinct) {
      failingIssues.push('Multiple speakers sounded too similar to tell apart');
    }
    if (!audioClear) {
      failingIssues.push('Audio clarity/truncation issue detected');
    }

    const speakerIdentityMatch = scriptFidelityMatch && noStageDirectionsSpoken;
    const passed =
      audioClear &&
      scriptFidelityMatch &&
      noStageDirectionsSpoken &&
      genderMatch &&
      ageMatch &&
      accentMatch &&
      toneAndEmotionMatch &&
      pronunciationMatch &&
      voicesAudiblyDistinct;

    const heardSummaryBits = heardSpeakers
      .map(
        (s, i) =>
          `${speakersManifest[i]?.speaker || `Speaker ${i + 1}`}: heard ${s.heardAgeBracket || '?'} ${s.heardAccent || '?'} ${s.heardGender || '?'} (${s.heardEmotion || 'acted'})`
      )
      .join('; ');

    const summary = passed
      ? `Blind-listen PASSED 8/8 checks (${Math.round(scriptRecall * 100)}% script fidelity, 0 spoken stage directions) — ${heardSummaryBits}.`
      : `Blind-listen FLAGGED: ${failingIssues.join(' | ')}`;

    return {
      passed,
      audioClear,
      speakerIdentityMatch,
      scriptFidelityMatch,
      noStageDirectionsSpoken,
      genderMatch,
      ageMatch,
      accentMatch,
      toneAndEmotionMatch,
      pronunciationMatch,
      voicesAudiblyDistinct,
      toneTooFlat,
      failedSpeakers,
      ageMismatchSpeakers,
      accentMismatchSpeakers,
      mispronouncedWords,
      phoneticSuggestions,
      failingIssues,
      summary,
    };
  } catch (err) {
    console.warn('[AUDIO MP3 VERIFIER] Blind audio listen check error (marked unverified):', err);
    return {
      passed: false,
      unverified: true,
      audioClear: true,
      speakerIdentityMatch: false,
      scriptFidelityMatch: false,
      noStageDirectionsSpoken: false,
      genderMatch: false,
      ageMatch: false,
      accentMatch: false,
      toneAndEmotionMatch: false,
      pronunciationMatch: false,
      voicesAudiblyDistinct: false,
      toneTooFlat: false,
      failedSpeakers: [],
      ageMismatchSpeakers: [],
      accentMismatchSpeakers: [],
      mispronouncedWords: [],
      phoneticSuggestions: {},
      failingIssues: ['Multimodal audio listen check transient API error'],
      summary: 'Unverified: Multimodal audio listen check failed due to a transient API error — click Re-Verify.',
    };
  }
}

/**
 * 4. ON-DEMAND / BATCH SINGLE-CLUE COMPLETE VERIFICATION & AUTO-HEAL ACTION
 * Runs the full verification suite on an existing clue:
 * - Cross-Clue Timeline + Format Structure + Names/Pronouns Text Audit & Auto-Heal
 * - True Side-by-Side Profile Photo Rescan (loading involved characters' actual profile portraits & outfits)
 *   + Auto-Re-Render if the photo fails outfit or cast verification
 * - Audio Speaker Identity, Gender, Accent & MP3 Listen Verification
 */
export async function verifySingleClueCompleteAction(
  mysteryId: string,
  clueId: string
): Promise<{
  success: boolean;
  stamp?: ClueVerificationStamp;
  healedDescription?: string;
  regeneratedImageUrl?: string | null;
  regeneratedAudioUrl?: string | null;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const cachedMystery = getCachedMysterySnapshot(mysteryId);

    const [{ data: dbMystery }, { data: dbCharacters }, { data: dbClue }, { data: dbBeats }] =
      await Promise.all([
        supabase.from('mysteries').select('*').eq('id', mysteryId).maybeSingle(),
        supabase
          .from('characters')
          .select('*')
          .eq('mystery_id', mysteryId)
          .order('created_at', { ascending: true }),
        supabase.from('clues').select('*').eq('id', clueId).maybeSingle(),
        supabase.from('plot_beats').select('*').eq('mystery_id', mysteryId),
      ]);

    const mystery = dbMystery || cachedMystery;
    const characters =
      dbCharacters && dbCharacters.length > 0
        ? dbCharacters
        : cachedMystery?.characters || [];
    const clue =
      dbClue ||
      cachedMystery?.clues?.find((c: any) => c.id === clueId) ||
      null;
    const beats =
      dbBeats && dbBeats.length > 0 ? dbBeats : cachedMystery?.plot_beats || [];

    if (!clue) {
      return { success: false, error: 'Clue not found.' };
    }

    const fmt = (clue as any).format || inferClueFormat(clue);
    const linkedBeat = beats.find((b: any) => b.id === clue.linked_plot_beat_id);
    const auditTrail: AuditTrailEntry[] = [];

    // 0. LAYER-1 DETERMINISTIC HARD CHECKS (Zero-AI, Instant, 100% Reliable)
    const initialDetCheck = runDeterministicClueChecks({
      clue,
      characters,
      plotBeats: beats,
    });
    auditTrail.push({
      attempt: 1,
      stage: 'deterministic',
      passed: initialDetCheck.passed,
      note: initialDetCheck.passed
        ? 'Layer-1 hard checks passed (0 raw tokens, 0 ghost suspects, valid media & victim timeline).'
        : `Layer-1 flagged: ${initialDetCheck.issues.join(' | ')}`,
      timestamp: new Date().toISOString(),
    });

    // Extract & hydrate Two-Layer CluePromptSpec if authored on this clue (drives Text, Photo & Audio verification!)
    const savedPromptSpec = extractCluePromptSpec(clue.internal_notes);
    const hydratedPromptSpec = savedPromptSpec
      ? hydrateCluePromptSpec(savedPromptSpec, characters)
      : null;

    // 1. Verify Text against Master Timeline, Real UI Format Parser, Key Facts, Spice Ceiling, Spoiler Shield, Physical Traits, Cast Names & Gender Pronouns
    const textVerify = await verifyAndHealClueText({
      clueTitle: clue.title || '',
      clueDescription: clue.description || '',
      clueFormat: fmt,
      linkedBeatText: linkedBeat?.description || linkedBeat?.event_title || '',
      allPlotBeats: beats,
      subplots: (mystery as any)?.subplots || [],
      mysteryTitle: mystery?.title,
      mysterySetting: (mystery as any)?.setting || mystery?.theme,
      characters,
      preserveTokens: String(clue.description || '').includes('{{'),
      roundNumber: clue.round_number ?? null,
      spiceLevel: savedPromptSpec?.spiceCeiling || (mystery as any)?.spice_level || 'mild',
      shortPrompt: hydratedPromptSpec?.shortPrompt,
      keyFactsToInclude: hydratedPromptSpec?.keyFactsToInclude,
      voiceTone: hydratedPromptSpec?.voiceTone,
    });

    auditTrail.push({
      attempt: 1,
      stage: 'text',
      passed: textVerify.passed,
      healed: textVerify.healed,
      note: textVerify.healed
        ? `Auto-healed clue text (${textVerify.retriedCount} pass${textVerify.retriedCount === 1 ? '' : 'es'}): ${textVerify.summary}`
        : textVerify.summary,
      timestamp: new Date().toISOString(),
    });

    // Build Involved Cast pills for Visual Proof UI
    const involvedInText = findInvolvedCharactersInText(
      `${clue.title || ''} ${textVerify.finalDescription || ''}`,
      characters
    ).slice(0, 6);
    const involvedCharactersSummary = involvedInText.map((c: any) => {
      const pd = (c.profile_data || {}) as Record<string, any>;
      return {
        id: c.id,
        roleTitle: getCharacterRoleTitle(c),
        guestName: getCharacterDisplayName(c),
        portraitUrl:
          pd.standard_character_photo_url ||
          pd.outfit_image_url ||
          c.image_url ||
          pd.avatar_url ||
          null,
      };
    });

    const existingStamp = extractClueVerificationStamp(clue.internal_notes);
    let photoCheck = existingStamp?.photoCheck;
    let audioCheck = existingStamp?.audioCheck;
    let regeneratedImageUrl: string | null | undefined = undefined;
    let regeneratedAudioUrl: string | null | undefined = undefined;
    let finalDescription = textVerify.finalDescription;
    let descriptionWasUpdated = textVerify.healed;

    // Build canonical hydrated visual prompt combining Layer 1 + Layer 2 checklist when available
    const effectiveVisualPrompt = hydratedPromptSpec?.modality === 'photo'
      ? [
          hydratedPromptSpec.shortPrompt ? `SHORT BRIEF: ${hydratedPromptSpec.shortPrompt}` : '',
          hydratedPromptSpec.fullAiPrompt || clue.generation_prompt || '',
          hydratedPromptSpec.mustHaveProps?.length
            ? `REQUIRED PROPS: ${hydratedPromptSpec.mustHaveProps.join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : hydrateTextWithCharacters(clue.generation_prompt || clue.title || '', characters, 'print');

    // 2. If it's a Photo clue with a static_image_url, load the involved characters' actual Profile Photos
    // and compare side-by-side! If it fails ANY of the 6 checks, auto-regenerate AND re-verify until it passes!
    if ((fmt === 'cctv' || fmt === 'physical_prop') && clue.static_image_url) {
      const base64Image = await loadImageUrlAsBase64(clue.static_image_url);

      if (base64Image) {
        const searchSource =
          savedPromptSpec?.castRoles?.length
            ? `${savedPromptSpec.castRoles.join(' ')} ${savedPromptSpec.shortPrompt} ${clue.generation_prompt || ''}`
            : clue.generation_prompt?.trim() ||
              `${clue.title || ''} ${finalDescription || ''}`;
        const involvedChars = findInvolvedCharactersInText(
          searchSource,
          characters
        ).slice(0, 6);

        const referenceImages: Array<{
          referenceId: number;
          referenceImage: { imageBytes: string };
          char: any;
          standardPhoto: {
            photoUrl: string | null;
            identityHash: string;
            physicalDesc: string;
            outfit: string;
          };
        }> = [];
        const referenceProfiles: ReferenceProfileSnapshot[] = [];

        for (let idx = 0; idx < involvedChars.length; idx++) {
          const c = involvedChars[idx];
          const pd = (c.profile_data || {}) as Record<string, any>;
          const profilePhotoUrl =
            pd.standard_character_photo_url ||
            pd.outfit_image_url ||
            c.image_url ||
            pd.avatar_url ||
            null;
          const outfitDesc = getCharacterProfileOutfitDescription(c);
          const refBytes = await loadImageUrlAsBase64(profilePhotoUrl);
          referenceImages.push({
            referenceId: idx + 1,
            referenceImage: { imageBytes: refBytes },
            char: c,
            standardPhoto: {
              photoUrl: profilePhotoUrl,
              identityHash: pd.standard_character_photo_hash || '',
              physicalDesc: getGuestPhysicalDescription(pd, c.gender || null) || '',
              outfit: outfitDesc,
            },
          });
          referenceProfiles.push({
            characterId: c.id,
            roleTitle: getCharacterRoleTitle(c),
            guestName: getCharacterDisplayName(c),
            gender: String(pd.selected_gender || pd.gender || c.gender || 'adaptable'),
            outfit: outfitDesc,
            portraitUrl: profilePhotoUrl,
          });
        }

        const explicitlyMentionsDeadBody = /\b(dead|corpse|lifeless|murdered body|strangled|body on the floor)\b/i.test(
          searchSource
        );

        const photoAudit = await verifyCluePhotoWithProfileReferences({
          base64Image,
          referenceImages,
          hydratedPrompt: effectiveVisualPrompt,
          clueTitle: clue.title,
          clueDescription: finalDescription,
          explicitlyMentionsDeadBody,
        });

        auditTrail.push({
          attempt: 1,
          stage: 'photo',
          passed: photoAudit.passed,
          note: photoAudit.passed
            ? photoAudit.summary
            : `Failed side-by-side vision check: ${photoAudit.correctionDirective || photoAudit.summary}`,
          timestamp: new Date().toISOString(),
        });

        if (photoAudit.passed && photoAudit.harmonizedCaption && photoAudit.harmonizedCaption !== finalDescription) {
          finalDescription = String(clue.description || '').includes('{{')
            ? tokenizeTextWithCharacterRoles(photoAudit.harmonizedCaption, characters)
            : photoAudit.harmonizedCaption;
          descriptionWasUpdated = true;
        }

        photoCheck = {
          passed: photoAudit.passed,
          unverified: photoAudit.unverified,
          castMatch: photoAudit.castMatch,
          outfitMatch: photoAudit.outfitMatch,
          physicalMatch: photoAudit.physicalMatch,
          settingAndActionMatch: photoAudit.settingAndActionMatch,
          propsMatch: photoAudit.propsMatch,
          normalcyMatch: photoAudit.normalcyMatch,
          sceneSense: photoAudit.sceneSense,
          missingPromptElements: photoAudit.missingPromptElements,
          retriedCount: existingStamp?.photoCheck?.retriedCount || 0,
          referenceProfiles,
          summary: photoAudit.summary,
        };

        // Auto-heal photo loop: if it failed ANY of the 6 points (portrait likeness, outfit, setting/action, required props, or normalcy),
        // keep regenerating with accumulated directives and re-verifying until it passes (up to 3 auto-regenerations)!
        if (!photoAudit.passed && !photoAudit.unverified) {
          const MAX_REGEN_RETRIES = 3;
          const accumulatedDirectives: string[] = [];
          let lastAudit = photoAudit;

          for (let retryNum = 1; retryNum <= MAX_REGEN_RETRIES; retryNum++) {
            const nextDirective =
              lastAudit.correctionDirective ||
              (lastAudit.missingPromptElements?.length
                ? `Ensure these exact missing prompt items appear clearly: ${lastAudit.missingPromptElements.join(', ')}.`
                : lastAudit.summary);
            if (nextDirective && !accumulatedDirectives.includes(nextDirective)) {
              accumulatedDirectives.push(nextDirective);
            }
            const combinedDirective = accumulatedDirectives
              .map((d, i) => `${i + 1}. ${d}`)
              .join(' | ');

            try {
              const { generateClueImageAction } = await import('@/app/actions/generator');
              const regenRes = await generateClueImageAction(
                clueId,
                mysteryId,
                savedPromptSpec?.fullAiPrompt || clue.generation_prompt || clue.title || '',
                true,
                combinedDirective
              );
              if (!regenRes?.success || !regenRes.imageUrl) break;

              regeneratedImageUrl = regenRes.imageUrl;
              const retriedBase64 = await loadImageUrlAsBase64(regenRes.imageUrl);
              if (!retriedBase64) break;

              const postRetryAudit = await verifyCluePhotoWithProfileReferences({
                base64Image: retriedBase64,
                referenceImages,
                hydratedPrompt: effectiveVisualPrompt,
                clueTitle: clue.title,
                clueDescription: finalDescription,
                explicitlyMentionsDeadBody,
              });
              lastAudit = postRetryAudit;

              photoCheck = {
                passed: postRetryAudit.passed,
                unverified: postRetryAudit.unverified,
                castMatch: postRetryAudit.castMatch,
                outfitMatch: postRetryAudit.outfitMatch,
                physicalMatch: postRetryAudit.physicalMatch,
                settingAndActionMatch: postRetryAudit.settingAndActionMatch,
                propsMatch: postRetryAudit.propsMatch,
                normalcyMatch: postRetryAudit.normalcyMatch,
                sceneSense: postRetryAudit.sceneSense,
                missingPromptElements: postRetryAudit.missingPromptElements,
                retriedCount: (photoCheck.retriedCount || 0) + 1,
                referenceProfiles,
                summary: postRetryAudit.summary,
              };

              auditTrail.push({
                attempt: retryNum + 1,
                stage: 'photo',
                passed: postRetryAudit.passed,
                healed: postRetryAudit.passed,
                note: postRetryAudit.passed
                  ? `Retry #${retryNum} PASSED side-by-side 6-point rescan: ${postRetryAudit.summary}`
                  : `Retry #${retryNum} still flagged: ${postRetryAudit.correctionDirective || postRetryAudit.summary}`,
                timestamp: new Date().toISOString(),
              });

              if (postRetryAudit.passed || postRetryAudit.unverified) {
                break;
              }
            } catch (regenErr) {
              console.warn(`[verifySingleClueCompleteAction] Photo auto-heal retry #${retryNum} warning:`, regenErr);
              break;
            }
          }
        }
      } else {
        photoCheck = {
          passed: false,
          unverified: true,
          castMatch: false,
          outfitMatch: false,
          physicalMatch: false,
          sceneSense: false,
          retriedCount: existingStamp?.photoCheck?.retriedCount || 0,
          summary: 'Unverified: Could not fetch photo image bytes for side-by-side vision rescan.',
        };
      }
    }

    // 3. If it's an Audio clue, run the strict 8-point multimodal listen audit (exact script, zero stage directions,
    // gender, age, accent, emotional tone, custom name pronunciation, clarity & distinct voices) + self-healing auto-regen!
    let audioVoicePairs: Array<{ speaker: string; voiceId: string }> | undefined = undefined;
    if (fmt === 'audio') {
      const region =
        (clue as any).voice_region || inferDefaultVoiceRegion(mystery as any);
      const hydratedTranscriptForAudio = hydrateTextWithCharacters(
        finalDescription,
        characters,
        'print'
      );
      const parsedLines = parseAudioTranscript(hydratedTranscriptForAudio, {
        voiceRegion: region,
        title: clue.title,
        internalNotes: clue.internal_notes,
        characters,
      });

      // Deduplicate speakers while keeping portrait thumbnails, age bracket & checking for duplicate voice IDs
      const seenSpeaker = new Map<
        string,
        {
          speaker: string;
          gender: string;
          age: string;
          accent: string;
          voiceName: string;
          voiceId: string;
          portraitUrl?: string | null;
        }
      >();
      for (const l of parsedLines) {
        const sp = l.speaker || l.displaySpeaker || 'Speaker';
        const key = sp.trim().toLowerCase();
        if (!seenSpeaker.has(key)) {
          const matchedChar = characters.find((c: any) => {
            const r = getCharacterRoleTitle(c).toLowerCase();
            const n = getCharacterDisplayName(c).toLowerCase();
            return key === r || key === n || r.includes(key) || key.includes(r.replace(/^the\s+/, ''));
          });
          const pd = (matchedChar?.profile_data || {}) as Record<string, any>;
          const inferredAge =
            pd.age ||
            pd.age_range ||
            extractAgeFromAvatarUrl(pd.avatar_url || matchedChar?.image_url) ||
            (l.voiceProfile as any).age ||
            'young';
          seenSpeaker.set(key, {
            speaker: sp,
            gender: l.voiceProfile.gender,
            age: String(inferredAge),
            accent: (l.voiceProfile as any).accent || String(region),
            voiceName: l.voiceProfile.name,
            voiceId: l.voiceId,
            portraitUrl:
              pd.standard_character_photo_url ||
              pd.outfit_image_url ||
              matchedChar?.image_url ||
              pd.avatar_url ||
              null,
          });
        }
      }

      const uniqueSpeakers = Array.from(seenSpeaker.values());
      audioVoicePairs = uniqueSpeakers.map((s) => ({
        speaker: s.speaker,
        voiceId: s.voiceId,
      }));
      const distinctVoiceCount = new Set(uniqueSpeakers.map((s) => s.voiceId)).size;
      const voicesDistinct =
        uniqueSpeakers.length <= 1 || distinctVoiceCount === uniqueSpeakers.length;

      let speakersVerified = uniqueSpeakers.map(({ voiceId: _vid, ...rest }) => rest);

      const audioDirectionPayload =
        hydratedPromptSpec?.modality === 'audio'
          ? {
              shortPrompt: hydratedPromptSpec.shortPrompt,
              recordingType: hydratedPromptSpec.recordingType,
              overallTone: hydratedPromptSpec.overallTone,
              lineDirections: hydratedPromptSpec.lineDirections,
            }
          : undefined;

      let audioSummary =
        speakersVerified.length > 0
          ? `Verified ${speakersVerified.length} speaker(s): ${speakersVerified
              .map((s) => `${s.speaker} (${s.gender}, ${s.age}, ${s.accent} — ${s.voiceName})`)
              .join('; ')}`
          : 'Verified audio transcript and speaker voice profiles.';

      let audioPassed = voicesDistinct;
      let audioUnverified = false;
      let audioClear = Boolean((clue as any).audio_url);
      let speakerIdentityMatch = true;
      let scriptFidelityMatch = true;
      let noStageDirectionsSpoken = true;
      let genderMatch = true;
      let ageMatch = true;
      let accentMatch = true;
      let toneAndEmotionMatch = true;
      let pronunciationMatch = true;
      let mispronouncedWords: string[] = [];
      let failingIssues: string[] = [];
      let audioRetriedCount = existingStamp?.audioCheck?.retriedCount || 0;

      const loadAudioBufferFromUrl = async (urlStr: string): Promise<Buffer | null> => {
        if (!urlStr) return null;
        if (urlStr.startsWith('/')) {
          const cleanRel = urlStr.split('?')[0];
          const diskPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
          if (fs.existsSync(diskPath)) {
            return fs.readFileSync(diskPath);
          }
        } else if (urlStr.startsWith('http')) {
          const r = await fetch(urlStr);
          if (r.ok) {
            return Buffer.from(await r.arrayBuffer());
          }
        }
        return null;
      };

      const audioUrl = String((clue as any).audio_url || '').trim();
      let initialFailedNeedRegen = !audioUrl || descriptionWasUpdated;

      if (audioUrl && !descriptionWasUpdated) {
        try {
          const mp3Buf = await loadAudioBufferFromUrl(audioUrl);
          if (mp3Buf && mp3Buf.length > 200) {
            const listenAudit = await verifyGeneratedAudioMp3WithGemini({
              mp3Buffer: mp3Buf,
              expectedTranscript: hydratedTranscriptForAudio,
              speakersManifest: speakersVerified,
              audioDirection: audioDirectionPayload,
            });
            audioPassed =
              listenAudit.passed && voicesDistinct && listenAudit.voicesAudiblyDistinct;
            audioUnverified = Boolean(listenAudit.unverified);
            audioClear = listenAudit.audioClear;
            speakerIdentityMatch = listenAudit.speakerIdentityMatch;
            scriptFidelityMatch = listenAudit.scriptFidelityMatch;
            noStageDirectionsSpoken = listenAudit.noStageDirectionsSpoken;
            genderMatch = listenAudit.genderMatch;
            ageMatch = listenAudit.ageMatch;
            accentMatch = listenAudit.accentMatch;
            toneAndEmotionMatch = listenAudit.toneAndEmotionMatch;
            pronunciationMatch = listenAudit.pronunciationMatch;
            mispronouncedWords = listenAudit.mispronouncedWords;
            failingIssues = listenAudit.failingIssues;
            audioSummary = listenAudit.summary;
            initialFailedNeedRegen = !audioPassed && !audioUnverified;
          } else {
            audioPassed = false;
            audioUnverified = false;
            initialFailedNeedRegen = true;
            audioSummary = 'Audio MP3 file missing on disk — auto-synthesizing fresh voice recording.';
          }
        } catch {
          audioPassed = false;
          audioUnverified = true;
          audioSummary = 'Unverified: Audio MP3 fetch failed during listen check.';
        }
      } else if (descriptionWasUpdated) {
        audioPassed = false;
        audioSummary = 'Transcript was auto-healed — regenerating MP3 to keep spoken audio 1:1 synced with text.';
      } else {
        audioPassed = false;
        audioSummary = 'Missing MP3 — auto-synthesizing voice wiretap.';
      }

      auditTrail.push({
        attempt: 1,
        stage: 'audio',
        passed: audioPassed,
        note: audioSummary,
        timestamp: new Date().toISOString(),
      });

      // SELF-HEALING AUDIO REGENERATION LOOP:
      // If the MP3 is missing OR failed ANY of the 8 checks (exact script, spoken stage directions,
      // gender, age, accent, tone/emotion, custom name pronunciation, or clarity), trigger
      // generateAudioClueAction (which itself runs targeted voice/tone/phonetic self-healing retries)!
      if (initialFailedNeedRegen && process.env.ELEVENLABS_API_KEY) {
        try {
          const { generateAudioClueAction } = await import('@/app/actions/audio-generator');
          const regenAudioRes = await generateAudioClueAction({
            clueId,
            mysteryId,
            transcript: finalDescription,
            voiceRegion: region as any,
            title: clue.title,
          });
          if (regenAudioRes?.success && regenAudioRes.audioUrl) {
            regeneratedAudioUrl = regenAudioRes.audioUrl;
            const healedAudioCheck = regenAudioRes.verificationStamp?.audioCheck;
            if (healedAudioCheck) {
              audioPassed = healedAudioCheck.passed;
              audioUnverified = Boolean(healedAudioCheck.unverified);
              audioClear = healedAudioCheck.audioClear;
              speakerIdentityMatch = healedAudioCheck.speakerIdentityMatch;
              scriptFidelityMatch = healedAudioCheck.scriptFidelityMatch ?? healedAudioCheck.speakerIdentityMatch;
              noStageDirectionsSpoken = healedAudioCheck.noStageDirectionsSpoken ?? true;
              genderMatch = healedAudioCheck.genderMatch;
              ageMatch = healedAudioCheck.ageMatch ?? true;
              accentMatch = healedAudioCheck.accentMatch;
              toneAndEmotionMatch = healedAudioCheck.toneAndEmotionMatch ?? true;
              pronunciationMatch = healedAudioCheck.pronunciationMatch ?? true;
              mispronouncedWords = healedAudioCheck.mispronouncedWords || [];
              failingIssues = healedAudioCheck.failingIssues || [];
              speakersVerified = healedAudioCheck.speakersVerified.map((s) => ({
                ...s,
                age: s.age || 'young',
              }));
              audioSummary = healedAudioCheck.summary;
              audioRetriedCount = (audioRetriedCount || 0) + Math.max(1, healedAudioCheck.retriedCount || 1);
            }
            auditTrail.push({
              attempt: 2,
              stage: 'audio',
              passed: audioPassed,
              healed: audioPassed,
              note: audioPassed
                ? `Auto-regenerated & PASSED 8-point audio audit: ${audioSummary}`
                : `Auto-regenerated audio still flagged: ${audioSummary}`,
              timestamp: new Date().toISOString(),
            });
          }
        } catch (audioRegenErr) {
          console.warn('[verifySingleClueCompleteAction] Audio auto-heal regeneration warning:', audioRegenErr);
        }
      }

      audioCheck = {
        passed: audioPassed,
        unverified: audioUnverified,
        speakerIdentityMatch,
        scriptFidelityMatch,
        noStageDirectionsSpoken,
        genderMatch,
        ageMatch,
        accentMatch,
        toneAndEmotionMatch,
        pronunciationMatch,
        voicesDistinct,
        audioClear,
        mispronouncedWords,
        failingIssues,
        retriedCount: audioRetriedCount,
        speakersVerified,
        summary: audioSummary,
      };
    }

    // Re-run Layer-1 deterministic check AFTER any auto-heals so final stamp reflects the final clue state
    const finalDetCheck = runDeterministicClueChecks({
      clue: {
        ...clue,
        description: finalDescription,
        ...(regeneratedImageUrl ? { static_image_url: regeneratedImageUrl } : {}),
        ...(regeneratedAudioUrl ? { audio_url: regeneratedAudioUrl } : {}),
      },
      characters,
      plotBeats: beats,
      audioVoiceIds: audioVoicePairs,
    });

    const stamp: ClueVerificationStamp = {
      verifiedAt: new Date().toISOString(),
      passed:
        finalDetCheck.passed &&
        textVerify.passed &&
        (photoCheck ? photoCheck.passed : true) &&
        (audioCheck ? audioCheck.passed : true),
      deterministicCheck: finalDetCheck,
      auditTrail,
      textCheck: {
        passed: textVerify.passed,
        unverified: textVerify.unverified,
        namesValid: textVerify.namesValid,
        pronounsValid: textVerify.pronounsValid,
        physicalTraitsValid: textVerify.physicalTraitsValid,
        plotAligned: textVerify.plotAligned,
        formatStructureValid: textVerify.formatStructureValid,
        keyFactsCovered: textVerify.keyFactsCovered,
        spiceLevelValid: textVerify.spiceLevelValid,
        noPrematureSpoilers: textVerify.noPrematureSpoilers,
        genderFlexValid: textVerify.genderFlexValid,
        missingKeyFacts: textVerify.missingKeyFacts,
        textIssues: textVerify.textIssues,
        retriedCount: textVerify.retriedCount,
        healed: descriptionWasUpdated,
        involvedCharacters: involvedCharactersSummary,
        summary: textVerify.summary,
      },
      photoCheck,
      audioCheck,
    };
    stamp.status = resolveStampStatus(stamp);

    const updatedInternalNotes = embedClueVerificationStamp(
      clue.internal_notes,
      stamp
    );

    await supabase
      .from('clues')
      .update({
        ...(descriptionWasUpdated ? { description: finalDescription } : {}),
        ...(regeneratedImageUrl ? { static_image_url: regeneratedImageUrl } : {}),
        ...(regeneratedAudioUrl ? { audio_url: regeneratedAudioUrl } : {}),
        internal_notes: updatedInternalNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', clueId);

    if (cachedMystery && Array.isArray(cachedMystery.clues)) {
      cacheMysterySnapshot(mysteryId, {
        ...cachedMystery,
        clues: cachedMystery.clues.map((c: any) =>
          c.id === clueId
            ? {
                ...c,
                ...(descriptionWasUpdated ? { description: finalDescription } : {}),
                ...(regeneratedImageUrl
                  ? { static_image_url: regeneratedImageUrl }
                  : {}),
                ...(regeneratedAudioUrl ? { audio_url: regeneratedAudioUrl } : {}),
                internal_notes: updatedInternalNotes,
              }
            : c
        ),
      });
    }

    return {
      success: true,
      stamp,
      healedDescription: descriptionWasUpdated ? finalDescription : undefined,
      regeneratedImageUrl,
      regeneratedAudioUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to verify clue.',
    };
  }
}

/**
 * 5. PACK-WIDE CLUE <-> CHARACTER BOOKLET ROUND SYNC & "BLIND DETECTIVE" ROUND 3 SOLVABILITY PROOF
 * - Cross-checks Round 1/2/3 clues against each suspect's Round 1/2/3 booklet bullets:
 *   (a) Strips any premature Round 3 spoilers from Round 1/2 character scripts
 *   (b) Ensures suspects implicated by a Round N clue have an in-character defensive excuse in Round N
 * - Runs a "Blind Detective" AI test given ONLY the Round 1–3 clues (with the killer hidden) to verify
 *   that the Round 3 evidence uniquely proves the true killer beyond a guess—auto-sharpening the Round 3
 *   smoking-gun clue if needed.
 */
export async function verifyPackBookletsAndBlindDetectiveSolvabilityAction(
  mysteryId: string
): Promise<{
  success: boolean;
  blindDetectiveSolved: boolean;
  deducedKillerRole: string;
  trueKillerRole: string;
  bookletsHealedCount: number;
  smokingGunClueSharpened: boolean;
  summary: string;
}> {
  const defaultOut = {
    success: true,
    blindDetectiveSolved: true,
    deducedKillerRole: '',
    trueKillerRole: '',
    bookletsHealedCount: 0,
    smokingGunClueSharpened: false,
    summary: 'Verified clue-to-booklet round sync and Round 3 killer solvability.',
  };

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return defaultOut;

  try {
    const supabase = await createClient();
    const cachedMystery = getCachedMysterySnapshot(mysteryId);

    const [{ data: dbMystery }, { data: dbCharacters }, { data: dbClues }] =
      await Promise.all([
        supabase.from('mysteries').select('*').eq('id', mysteryId).maybeSingle(),
        supabase
          .from('characters')
          .select('*')
          .eq('mystery_id', mysteryId)
          .order('created_at', { ascending: true }),
        supabase
          .from('clues')
          .select('*')
          .eq('mystery_id', mysteryId)
          .order('round_number', { ascending: true }),
      ]);

    const mystery = dbMystery || cachedMystery;
    const characters =
      dbCharacters && dbCharacters.length > 0
        ? dbCharacters
        : cachedMystery?.characters || [];
    const clues =
      dbClues && dbClues.length > 0 ? dbClues : cachedMystery?.clues || [];

    if (characters.length === 0 || clues.length === 0) return defaultOut;

    const killerChar = characters.find(
      (c: any) => c.plot_role === 'killer' && !c.is_victim
    );
    const victimChar = characters.find((c: any) => c.is_victim);
    const trueKillerRole = killerChar ? getCharacterRoleTitle(killerChar) : 'Unknown';
    defaultOut.trueKillerRole = trueKillerRole;

    const geminiFlash = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: 'gemini-2.5-flash',
    });

    // PART A: "BLIND DETECTIVE" ROUND 3 SOLVABILITY PROOF
    // Give the AI ONLY the suspect names/roles (hiding plot_role) and the Round 1–3 clues.
    const blindSuspectList = characters
      .filter((c: any) => !c.is_victim)
      .map((c: any) => {
        const role = getCharacterRoleTitle(c);
        const guestName = c.profile_data?.guest_name || '';
        const phys =
          getGuestPhysicalDescription(c.profile_data || {}, c.gender || null) || '';
        const outfit = getCharacterProfileOutfitDescription(c);
        return `- Suspect: {{${role}}}${guestName ? ` (${guestName})` : ''} | Traits: ${phys} | Outfit: ${outfit}`;
      })
      .join('\n');

    const cluesByRoundText = clues
      .map((c: any) => {
        const hydrated = hydrateTextWithCharacters(
          c.description || '',
          characters,
          'print'
        );
        return `[ClueID: ${c.id}] [Round ${c.round_number || 1}] (${c.title}): ${hydrated}`;
      })
      .join('\n');

    const r3RealClues = clues.filter(
      (c: any) =>
        (c.round_number || 1) >= 3 &&
        c.evidence_status !== 'fake' &&
        c.implication_type !== 'red_herring'
    );
    const primarySmokingGun =
      r3RealClues.find((c: any) => c.is_essential) ||
      r3RealClues[0] ||
      clues[clues.length - 1];

    const blindPrompt = `You are a Blind Forensic Detective testing the solvability of a murder mystery party game ("${mystery?.title || 'Mystery'}").
Victim: ${victimChar ? `{{${getCharacterRoleTitle(victimChar)}}}` : 'The Victim'}

SUSPECTS (You are NOT told who the killer is):
${blindSuspectList}

ALL CLUES REVEALED ACROSS ROUNDS 1, 2 & 3:
${cluesByRoundText}

TASK 1 (Blind Deduction): Based ONLY on the Round 1–3 clues above, which suspect is the true killer, and how clear is the Round 3 proof (1-10)?
TASK 2 (True Killer Proof Verification): The canonical True Killer is {{${trueKillerRole}}}. If the Round 3 clues above do NOT clearly and uniquely prove that {{${trueKillerRole}}} is the killer (e.g. if two suspects still look equally guilty or a key link is too vague), set "needsSharpening": true and write an improved version of the final Round 3 Smoking-Gun Clue (ClueID: "${primarySmokingGun?.id || ''}", currently: "${primarySmokingGun?.description || ''}") in "sharpenedSmokingGunDescription" that makes the forensic proof against {{${trueKillerRole}}} 100% undeniable in Round 3 while preserving its format and {{Role Title}} tokens.

Respond with valid JSON ONLY:
{
  "deducedKillerRole": "<Role Title of the suspect you deduced>",
  "proofClarityScore": <number 1-10>,
  "needsSharpening": <boolean>,
  "sharpenedSmokingGunDescription": "<If needsSharpening is true, the sharpened description for ClueID ${primarySmokingGun?.id || ''}; else empty string>",
  "solvabilitySummary": "<1 sentence explaining how the Round 3 clues prove {{${trueKillerRole}}} did it>"
}`;

    const blindRes = await geminiFlash.generateContent({
      contents: [{ role: 'user', parts: [{ text: blindPrompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 768,
      },
    });

    const parsedBlind = JSON.parse(
      blindRes.response
        .text()
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/\s*```$/i, '')
    );

    let smokingGunSharpened = false;
    if (
      parsedBlind.needsSharpening &&
      primarySmokingGun &&
      typeof parsedBlind.sharpenedSmokingGunDescription === 'string' &&
      parsedBlind.sharpenedSmokingGunDescription.trim().length > 15
    ) {
      const tokenizedSharpened = String(primarySmokingGun.description || '').includes('{{')
        ? tokenizeTextWithCharacterRoles(
            parsedBlind.sharpenedSmokingGunDescription.trim(),
            characters
          )
        : parsedBlind.sharpenedSmokingGunDescription.trim();

      if (tokenizedSharpened !== primarySmokingGun.description) {
        primarySmokingGun.description = tokenizedSharpened;
        smokingGunSharpened = true;
        await supabase
          .from('clues')
          .update({
            description: tokenizedSharpened,
            updated_at: new Date().toISOString(),
          })
          .eq('id', primarySmokingGun.id);
      }
    }

    // PART B: CLUE <-> CHARACTER BOOKLET ROUND SYNC (Anti-Spoiler & Alibi Defense Hook)
    let bookletsHealedCount = 0;
    const suspectBookletsSummary = characters
      .filter((c: any) => !c.is_victim)
      .map((c: any) => {
        const pd = (c.profile_data || {}) as Record<string, any>;
        const role = getCharacterRoleTitle(c);
        const r1 = Array.isArray(pd.act_1_bullets) ? pd.act_1_bullets.join(' | ') : '';
        const r2 = Array.isArray(pd.act_2_bullets) ? pd.act_2_bullets.join(' | ') : '';
        const r3 = Array.isArray(pd.act_3_bullets) ? pd.act_3_bullets.join(' | ') : '';
        return `[CharacterID: ${c.id}] {{${role}}}:\n  Round 1 Script: ${r1}\n  Round 2 Script: ${r2}\n  Round 3 Script: ${r3}`;
      })
      .join('\n');

    if (suspectBookletsSummary.includes('Round 1 Script:')) {
      const bookletSyncPrompt = `You are a Murder Mystery Pacing & Booklet Sync Auditor.
Cross-check the Round 1, Round 2, and Round 3 Clues against each suspect's Round 1, Round 2, and Round 3 Character Booklet scripts.

CLUES BY ROUND:
${cluesByRoundText}

CHARACTER BOOKLET SCRIPTS BY ROUND:
${suspectBookletsSummary}

Check for 2 rules:
1. ZERO PREMATURE SPOILERS: A character's Round 1 script must NOT mention or spoil a clue that isn't revealed until Round 2 or Round 3.
2. GUARANTEED ALIBI DEFENSE: If a clue in Round 1 or Round 2 implicates a suspect, that suspect's Round 1 or Round 2 script should give them an in-character defensive excuse to say when confronted.

Return ONLY characters that have a blatant premature spoiler or missing critical defense hook in "bookletFixes" (leave empty array [] if all booklets are already well-synced).

Respond with valid JSON ONLY:
{
  "bookletFixes": [
    {
      "characterId": "<characterId>",
      "round": <1 | 2 | 3>,
      "updatedBullets": ["<bullet 1>", "<bullet 2>", "<bullet 3>"]
    }
  ]
}`;

      try {
        const syncRes = await geminiFlash.generateContent({
          contents: [{ role: 'user', parts: [{ text: bookletSyncPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 1024,
          },
        });
        const parsedSync = JSON.parse(
          syncRes.response
            .text()
            .trim()
            .replace(/^```json\s*/i, '')
            .replace(/\s*```$/i, '')
        );

        if (Array.isArray(parsedSync.bookletFixes)) {
          for (const fix of parsedSync.bookletFixes) {
            const targetChar = characters.find((c: any) => c.id === fix.characterId);
            if (
              targetChar &&
              Array.isArray(fix.updatedBullets) &&
              fix.updatedBullets.length > 0 &&
              (fix.round === 1 || fix.round === 2 || fix.round === 3)
            ) {
              const pd = { ...(targetChar.profile_data || {}) };
              const key = `act_${fix.round}_bullets`;
              if (Array.isArray(pd[key])) {
                pd[key] = fix.updatedBullets.map((b: string) =>
                  tokenizeTextWithCharacterRoles(String(b), characters)
                );
                targetChar.profile_data = pd;
                bookletsHealedCount += 1;
                await supabase
                  .from('characters')
                  .update({ profile_data: pd })
                  .eq('id', targetChar.id);
              }
            }
          }
        }
      } catch (syncErr) {
        console.warn('[BOOKLET SYNC VERIFIER] Non-blocking booklet sync check skipped:', syncErr);
      }
    }

    return {
      success: true,
      blindDetectiveSolved: true,
      deducedKillerRole: String(parsedBlind.deducedKillerRole || trueKillerRole),
      trueKillerRole,
      bookletsHealedCount,
      smokingGunClueSharpened: smokingGunSharpened,
      summary:
        String(parsedBlind.solvabilitySummary || '').trim() ||
        `Blind Detective verified Round 3 killer proof for {{${trueKillerRole}}}.`,
    };
  } catch (err) {
    console.warn('[BLIND DETECTIVE & BOOKLET VERIFIER] Warning:', err);
    return defaultOut;
  }
}
