import {
  findInvolvedCharactersInText,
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
import {
  inferClueFormat,
  parseCallSheetClue,
  parseChatClue,
  parseDocumentClue,
  parseMedicalClue,
  parseNoteClue,
  parseReceiptClue,
  parseSearchLogClue,
  parseSocialClue,
} from '@/utils/clue-format';

export type VerificationStatus = 'passed' | 'healed' | 'needs_review' | 'failed' | 'unverified';

export interface AuditTrailEntry {
  attempt: number;
  stage: 'deterministic' | 'text' | 'photo' | 'audio' | 'blind_detective';
  passed: boolean;
  healed?: boolean;
  note: string;
  timestamp: string;
}

export interface ReferenceProfileSnapshot {
  characterId: string;
  roleTitle: string;
  guestName: string;
  gender: string;
  outfit: string;
  portraitUrl: string | null;
}

export interface DeterministicClueCheck {
  passed: boolean;
  zeroTokenLeaks: boolean;
  tokenLeaks: string[];
  zeroGhostSuspects: boolean;
  ghostSuspectMentions: string[];
  mediaPresent: boolean;
  victimTimelineValid: boolean;
  victimTimelineWarning?: string;
  audioVoicesDistinct: boolean;
  issues: string[];
}

export interface DeterministicPackAudit {
  auditedAt: string;
  passed: boolean;
  totalCluesChecked: number;
  cluesPassingLayer1: number;
  tokenLeakCount: number;
  ghostSuspectLeakCount: number;
  missingMediaCount: number;
  victimPostMortemViolationCount: number;
  duplicateAudioVoiceCount: number;
  hostSpoilerLeakCount: number;
  hostSpoilerWarnings: string[];
  issues: Array<{
    clueId?: string;
    targetTitle: string;
    severity: 'critical' | 'warning';
    code: string;
    message: string;
  }>;
}

export interface ClueVerificationStamp {
  verifiedAt: string;
  passed: boolean;
  status?: VerificationStatus;
  deterministicCheck?: DeterministicClueCheck;
  auditTrail?: AuditTrailEntry[];
  textCheck?: {
    passed: boolean;
    unverified?: boolean;
    namesValid: boolean;
    pronounsValid: boolean;
    physicalTraitsValid?: boolean;
    plotAligned: boolean;
    formatStructureValid?: boolean;
    keyFactsCovered?: boolean;
    spiceLevelValid?: boolean;
    noPrematureSpoilers?: boolean;
    genderFlexValid?: boolean;
    missingKeyFacts?: string[];
    textIssues?: string[];
    retriedCount?: number;
    healed: boolean;
    involvedCharacters?: Array<{
      id: string;
      roleTitle: string;
      guestName: string;
      portraitUrl?: string | null;
    }>;
    summary: string;
  };
  photoCheck?: {
    passed: boolean;
    unverified?: boolean;
    castMatch: boolean;
    outfitMatch: boolean;
    physicalMatch: boolean;
    settingAndActionMatch?: boolean;
    propsMatch?: boolean;
    normalcyMatch?: boolean;
    sceneSense: boolean;
    missingPromptElements?: string[];
    retriedCount: number;
    referenceProfiles?: ReferenceProfileSnapshot[];
    summary: string;
  };
  audioCheck?: {
    passed: boolean;
    unverified?: boolean;
    speakerIdentityMatch: boolean;
    scriptFidelityMatch?: boolean;
    noStageDirectionsSpoken?: boolean;
    genderMatch: boolean;
    ageMatch?: boolean;
    accentMatch: boolean;
    toneAndEmotionMatch?: boolean;
    pronunciationMatch?: boolean;
    voicesDistinct?: boolean;
    audioClear: boolean;
    mispronouncedWords?: string[];
    failingIssues?: string[];
    retriedCount?: number;
    speakersVerified: Array<{
      speaker: string;
      gender: string;
      age?: string;
      accent: string;
      voiceName: string;
      portraitUrl?: string | null;
    }>;
    summary: string;
  };
}

export function extractClueVerificationStamp(
  internalNotes?: string | null
): ClueVerificationStamp | null {
  return extractBracketedJsonTag<ClueVerificationStamp>(internalNotes, 'QA_VERIFIED');
}

export function embedClueVerificationStamp(
  existingNotes: string | null | undefined,
  stamp: ClueVerificationStamp
): string {
  return embedBracketedJsonTag(existingNotes, 'QA_VERIFIED', stamp);
}

export function stripQaStampFromNotes(notes?: string | null): string {
  return stripBracketedJsonTag(notes, 'QA_VERIFIED');
}

export function resolveStampStatus(stamp?: ClueVerificationStamp | null): VerificationStatus {
  if (!stamp) return 'unverified';
  if (stamp.status) return stamp.status;

  const anyUnverified =
    stamp.textCheck?.unverified ||
    stamp.photoCheck?.unverified ||
    stamp.audioCheck?.unverified;
  if (anyUnverified) return 'unverified';

  const anyFailed =
    !stamp.passed ||
    stamp.deterministicCheck?.passed === false ||
    stamp.textCheck?.passed === false ||
    stamp.photoCheck?.passed === false ||
    stamp.audioCheck?.passed === false;
  if (anyFailed) return 'needs_review';

  const anyHealed =
    Boolean(stamp.textCheck?.healed) ||
    Boolean((stamp.photoCheck?.retriedCount || 0) > 0) ||
    Boolean((stamp.audioCheck?.retriedCount || 0) > 0);
  if (anyHealed) return 'healed';

  return 'passed';
}

/**
 * Parses a clock time like "9:45 PM" or "10:15 pm" into minutes from 12:00 PM (noon)
 * so evening murder party timelines (6:00 PM -> 2:00 AM) compare cleanly.
 */
function parsePartyClockMinutes(timeStr: string): number | null {
  const m = timeStr.match(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/i);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;

  if (ampm === 'PM') {
    hour = hour === 12 ? 12 : hour + 12;
  } else {
    // 12:00 AM - 4:59 AM treated as late-night after midnight (24..28)
    hour = hour === 12 ? 24 : hour < 5 ? hour + 24 : hour;
  }
  return hour * 60 + minute;
}

/**
 * Extracts the canonical Time of Death (in party clock minutes) from the plot beats if present.
 */
export function extractCanonicalTimeOfDeath(plotBeats: any[] = []): {
  label: string;
  minutes: number;
} | null {
  if (!Array.isArray(plotBeats) || plotBeats.length === 0) return null;

  const murderBeat =
    plotBeats.find((b) =>
      /\b(murder|killed|dies|dead|body found|fatal|poisoned|strangled|stabbed|shot|collapses)\b/i.test(
        `${b?.event_title || ''} ${b?.description || ''}`
      )
    ) || null;

  if (!murderBeat) return null;
  const searchStr = `${murderBeat.time_marker || ''} ${murderBeat.timestamp || ''} ${murderBeat.event_title || ''} ${murderBeat.description || ''}`;
  const match = searchStr.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b/i);
  if (!match) return null;
  const minutes = parsePartyClockMinutes(match[1]);
  if (minutes === null) return null;
  return { label: match[1].toUpperCase(), minutes };
}

/**
 * LAYER 1: Deterministic Zero-AI Hard Checks for a Single Clue.
 * Runs instantly, costs $0, never hallucinates, and catches structural defects before AI verification.
 */
export function runDeterministicClueChecks({
  clue,
  characters,
  plotBeats = [],
  audioVoiceIds,
}: {
  clue: any;
  characters: any[];
  plotBeats?: any[];
  audioVoiceIds?: Array<{ speaker: string; voiceId: string }>;
}): DeterministicClueCheck {
  const issues: string[] = [];
  const fmt = (clue?.format || inferClueFormat(clue)) as string;

  const rawTitle = String(clue?.title || '');
  const rawDesc = String(clue?.description || '');
  const hydratedTitle = hydrateTextWithCharacters(rawTitle, characters, 'print');
  const hydratedDesc = hydrateTextWithCharacters(rawDesc, characters, 'print');
  const combinedHydrated = `${hydratedTitle}\n${hydratedDesc}`;

  // 1. Raw Token Leak Check (catches BOTH unresolved {{...}} after hydration AND unknown/typo'd {{Role}} tokens in raw text)
  const hydratedTokenMatches = combinedHydrated.match(/\{\{[^}]+\}\}/g) || [];
  const rawTokenMatches = `${rawTitle}\n${rawDesc}`.match(/\{\{([^}]+)\}\}/g) || [];
  const knownRoleRoots = new Set([
    'victim',
    'the victim',
    'killer',
    'the killer',
    'assistant',
    'the accomplice',
    ...characters.flatMap((c: any) => {
      const baseRole = getBaseCharacterRoleTitle(c).toLowerCase().trim();
      const role = getCharacterRoleTitle(c).toLowerCase().trim();
      const rawRoleProp = String(c?.profile_data?.role_title || '').toLowerCase().trim();
      const rawName = String(c?.name || '').toLowerCase().trim();
      const guest = getCharacterDisplayName(c).toLowerCase().trim();
      return [
        baseRole,
        baseRole.replace(/^the\s+/, ''),
        role,
        role.replace(/^the\s+/, ''),
        rawRoleProp,
        rawRoleProp.replace(/^the\s+/, ''),
        rawName,
        rawName.replace(/^the\s+/, ''),
        guest,
      ].filter(Boolean);
    }),
  ]);
  const unknownRawTokens = rawTokenMatches.filter((tok) => {
    const inner = tok.slice(2, -2).trim().toLowerCase();
    const root = inner
      .replace(
        /(?:_|\s+)(he|him|his|hes|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|role|name|first|firstname|last|lastname|surname|full|fullname|initial|outfit)$/i,
        ''
      )
      .trim();
    if (!root) return true;
    const stripped = root.replace(/^the\s+/, '');
    return !knownRoleRoots.has(root) && !knownRoleRoots.has(stripped);
  });
  const tokenLeaks = Array.from(new Set([...hydratedTokenMatches, ...unknownRawTokens]));
  const zeroTokenLeaks = tokenLeaks.length === 0;
  if (!zeroTokenLeaks) {
    issues.push(`Unresolved or unknown template token(s) leaked: ${tokenLeaks.join(', ')}`);
  }

  // 2. Uncast Optional ("Ghost Suspect") Leak Check
  const inactiveCharacters = characters.filter(
    (c: any) => c?.profile_data?.is_active_in_session === false && !c?.is_victim
  );
  const ghostSuspectMentions: string[] = [];
  if (inactiveCharacters.length > 0) {
    const mentionedInactive = findInvolvedCharactersInText(
      `${rawTitle} ${rawDesc}`,
      inactiveCharacters
    );
    for (const ghost of mentionedInactive) {
      ghostSuspectMentions.push(getCharacterRoleTitle(ghost));
    }
  }
  const zeroGhostSuspects = ghostSuspectMentions.length === 0;
  if (!zeroGhostSuspects) {
    issues.push(
      `Mentions uncast optional suspect(s) not playing at this table: ${ghostSuspectMentions.join(', ')}`
    );
  }

  // 3. Required Media Presence Check
  let mediaPresent = true;
  if ((fmt === 'cctv' || fmt === 'physical_prop') && !clue?.static_image_url) {
    mediaPresent = false;
    issues.push(`Photo clue (${fmt}) is missing its generated static_image_url.`);
  }
  if (fmt === 'audio' && !clue?.audio_url && !/\[AUDIO_URL:[^\]]+\]/i.test(String(clue?.internal_notes || ''))) {
    mediaPresent = false;
    issues.push('Audio wiretap clue is missing its synthesized MP3 audio_url.');
  }

  // 4. Victim Time-of-Death Lifespan Check (Victim cannot actively text, speak, or walk around AFTER Time of Death)
  let victimTimelineValid = true;
  let victimTimelineWarning: string | undefined;
  const victim = characters.find((c: any) => c?.is_victim);
  const tod = extractCanonicalTimeOfDeath(plotBeats);
  if (victim && tod) {
    const victimRole = getCharacterRoleTitle(victim).toLowerCase();
    const victimRoleShort = victimRole.replace(/^the\s+/, '');
    const victimName = getCharacterDisplayName(victim).toLowerCase();
    const lines = hydratedDesc.split('\n');
    for (const line of lines) {
      const timeMatch = line.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b/i);
      if (!timeMatch) continue;
      const lineMins = parsePartyClockMinutes(timeMatch[1]);
      if (lineMins === null || lineMins <= tod.minutes + 5) continue;

      const lowerLine = line.toLowerCase();
      // Ignore forensic/post-mortem discovery lines ("body found", "corpse", "autopsy", "dead")
      if (/\b(body|corpse|dead|deceased|discovered|found|autopsy|murdered|killed|time of death)\b/i.test(lowerLine)) {
        continue;
      }

      if (fmt === 'chat' || fmt === 'audio' || fmt === 'call_sheet') {
        // Check if this line is spoken/sent BY the victim (e.g. "[10:35 PM] Marcus: ...")
        const speakerMatch = line.match(/(?:\[[^\]]+\]\s*)?([^:]{2,40}):/);
        if (speakerMatch) {
          const speakerLower = speakerMatch[1].toLowerCase();
          if (
            (victimRoleShort && speakerLower.includes(victimRoleShort)) ||
            (victimName && speakerLower.includes(victimName))
          ) {
            victimTimelineValid = false;
            victimTimelineWarning = `Victim (${getCharacterDisplayName(victim)}) appears to send/speak a line at ${timeMatch[1].toUpperCase()}, which is after Time of Death (${tod.label}).`;
            issues.push(victimTimelineWarning);
            break;
          }
        }
      } else {
        // For CCTV / documents / physical props, flag if victim is shown performing live actions after ToD
        const mentionsVictim =
          (victimName && lowerLine.includes(victimName)) ||
          (victimRole && lowerLine.includes(victimRole));
        const liveActionVerb =
          /\b(walked|walks|entered|enters|left|leaves|arrived|arrives|argued|argues|spoke|speaks|called|calls|texted|texts|ran|runs|handed|signed|unlocked|opened|poured|drank)\b/i.test(
            lowerLine
          );
        if (mentionsVictim && liveActionVerb) {
          victimTimelineValid = false;
          victimTimelineWarning = `Victim (${getCharacterDisplayName(victim)}) is described performing a live action at ${timeMatch[1].toUpperCase()}, which is after Time of Death (${tod.label}).`;
          issues.push(victimTimelineWarning);
          break;
        }
      }
    }
  }

  // 5. Distinct Multi-Speaker Audio Voice Check
  let audioVoicesDistinct = true;
  if (fmt === 'audio' && Array.isArray(audioVoiceIds) && audioVoiceIds.length > 1) {
    const speakerToVoice = new Map<string, string>();
    const voiceToSpeaker = new Map<string, string>();
    for (const item of audioVoiceIds) {
      const spKey = item.speaker.trim().toLowerCase();
      if (!spKey || !item.voiceId) continue;
      speakerToVoice.set(spKey, item.voiceId);
    }
    for (const [spKey, vId] of speakerToVoice.entries()) {
      const existingSp = voiceToSpeaker.get(vId);
      if (existingSp && existingSp !== spKey) {
        audioVoicesDistinct = false;
        issues.push(
          `Audio voice collision: "${existingSp}" and "${spKey}" were assigned the same ElevenLabs voice ID (${vId}).`
        );
      } else {
        voiceToSpeaker.set(vId, spKey);
      }
    }
  }

  const passed =
    zeroTokenLeaks &&
    zeroGhostSuspects &&
    mediaPresent &&
    victimTimelineValid &&
    audioVoicesDistinct;

  return {
    passed,
    zeroTokenLeaks,
    tokenLeaks,
    zeroGhostSuspects,
    ghostSuspectMentions,
    mediaPresent,
    victimTimelineValid,
    victimTimelineWarning,
    audioVoicesDistinct,
    issues,
  };
}

/**
 * LAYER 1: Deterministic Zero-AI Pack-Wide Audit (Clues + Host-As-Player Spoiler Shield).
 */
export function runDeterministicPackAudit({
  mystery,
  characters,
  clues,
  plotBeats = [],
}: {
  mystery: any;
  characters: any[];
  clues: any[];
  plotBeats?: any[];
}): DeterministicPackAudit {
  const issues: DeterministicPackAudit['issues'] = [];
  let cluesPassingLayer1 = 0;
  let tokenLeakCount = 0;
  let ghostSuspectLeakCount = 0;
  let missingMediaCount = 0;
  let victimPostMortemViolationCount = 0;
  let duplicateAudioVoiceCount = 0;
  const hostSpoilerWarnings: string[] = [];

  for (const clue of clues) {
    const check = runDeterministicClueChecks({ clue, characters, plotBeats });
    if (check.passed) {
      cluesPassingLayer1 += 1;
    }
    if (!check.zeroTokenLeaks) {
      tokenLeakCount += check.tokenLeaks.length;
      issues.push({
        clueId: clue.id,
        targetTitle: clue.title || 'Clue',
        severity: 'critical',
        code: 'TOKEN_LEAK',
        message: `Unresolved token(s): ${check.tokenLeaks.join(', ')}`,
      });
    }
    if (!check.zeroGhostSuspects) {
      ghostSuspectLeakCount += check.ghostSuspectMentions.length;
      issues.push({
        clueId: clue.id,
        targetTitle: clue.title || 'Clue',
        severity: 'warning',
        code: 'GHOST_SUSPECT',
        message: `Mentions uncast optional suspect(s): ${check.ghostSuspectMentions.join(', ')}`,
      });
    }
    if (!check.mediaPresent) {
      missingMediaCount += 1;
      issues.push({
        clueId: clue.id,
        targetTitle: clue.title || 'Clue',
        severity: 'critical',
        code: 'MISSING_MEDIA',
        message: check.issues.find((i) => i.includes('missing')) || 'Required media asset is missing.',
      });
    }
    if (!check.victimTimelineValid && check.victimTimelineWarning) {
      victimPostMortemViolationCount += 1;
      issues.push({
        clueId: clue.id,
        targetTitle: clue.title || 'Clue',
        severity: 'critical',
        code: 'VICTIM_POST_MORTEM',
        message: check.victimTimelineWarning,
      });
    }
    if (!check.audioVoicesDistinct) {
      duplicateAudioVoiceCount += 1;
    }
  }

  // Host-As-Player Spoiler Shield: Check mystery intro/description for killer leaks
  const killer = characters.find(
    (c: any) => (c?.plot_role === 'killer' || c?.plot_role === 'murderer' || c?.profile_data?.is_murderer) && !c?.is_victim
  );
  const hostIntroText = hydrateTextWithCharacters(
    String(mystery?.description || ''),
    characters,
    'print'
  );
  if (/\{\{[^}]+\}\}/.test(hostIntroText)) {
    tokenLeakCount += 1;
    issues.push({
      targetTitle: 'Host Intro / Mystery Description',
      severity: 'critical',
      code: 'HOST_INTRO_TOKEN_LEAK',
      message: 'Host intro description contains an unhydrated {{...}} token.',
    });
  }
  if (killer && hostIntroText) {
    const killerRole = getCharacterRoleTitle(killer);
    const killerName = getCharacterDisplayName(killer);
    const escapedTargets = [killerRole, killerName]
      .filter((s) => s && s.length > 2)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escapedTargets.length > 0) {
      const leakRegex = new RegExp(
        `(?:${escapedTargets.join('|')})\\s+(?:is\\s+the\\s+(?:killer|murderer)|committed\\s+the\\s+murder|poisoned|stabbed|strangled|murdered)\\b`,
        'i'
      );
      if (leakRegex.test(hostIntroText)) {
        const msg = `Host-visible mystery description may spoil that ${killerName} (${killerRole}) is the killer!`;
        hostSpoilerWarnings.push(msg);
        issues.push({
          targetTitle: 'Host Intro / Spoiler Shield',
          severity: 'critical',
          code: 'HOST_SPOILER_LEAK',
          message: msg,
        });
      }
    }
  }

  const passed =
    tokenLeakCount === 0 &&
    missingMediaCount === 0 &&
    victimPostMortemViolationCount === 0 &&
    hostSpoilerWarnings.length === 0;

  return {
    auditedAt: new Date().toISOString(),
    passed,
    totalCluesChecked: clues.length,
    cluesPassingLayer1,
    tokenLeakCount,
    ghostSuspectLeakCount,
    missingMediaCount,
    victimPostMortemViolationCount,
    duplicateAudioVoiceCount,
    hostSpoilerLeakCount: hostSpoilerWarnings.length,
    hostSpoilerWarnings,
    issues,
  };
}

export interface DeterministicTextClueAudit {
  passed: boolean;
  formatStructureValid: boolean;
  keyFactsCovered: boolean;
  spiceLevelValid: boolean;
  noPrematureSpoilers: boolean;
  genderFlexValid: boolean;
  cleanProseValid: boolean;
  missingKeyFacts: string[];
  issues: string[];
}

/**
 * DETERMINISTIC $0 HARD-VALIDATOR FOR TEXT CLUES (runs BOTH before AND after any AI heal!).
 * Guarantees Gemini can NEVER rubber-stamp a broken heal:
 * 1. Real UI Parser Check (ChatClueView bubbles, Receipt items, SearchLog queries, Social handle/caption, Medical Rx, CallSheet, Note, Document)
 * 2. Key Facts Coverage (verifies every required timestamp, dollar amount, or fact in CluePromptSpec.keyFactsToInclude appears)
 * 3. 4-Tier Spice Ceiling Guardrail (clean / mild / spicy / filthy)
 * 4. Round 1/2 Premature Spoiler Shield
 * 5. Base Pack Gender-Flex Token Hygiene (warns/fails if raw {{Role}} blueprint hardcodes he/she/his/her right next to a token)
 * 6. Clean Prose & Punctuation (zero em-dashes, zero robot narrator filler, zero unknown {{tokens}})
 */
export function validateTextClueDeterministically(input: {
  clueTitle: string;
  clueDescription: string;
  clueFormat: string;
  characters: any[];
  roundNumber?: number | null;
  spiceLevel?: 'clean' | 'mild' | 'spicy' | 'filthy' | string | null;
  keyFactsToInclude?: string[];
  preserveTokens?: boolean;
}): DeterministicTextClueAudit {
  const issues: string[] = [];
  const rawDesc = String(input.clueDescription || '').trim();
  const hydratedTitle = hydrateTextWithCharacters(input.clueTitle || '', input.characters || [], 'print');
  const hydratedDesc = hydrateTextWithCharacters(rawDesc, input.characters || [], 'print');
  const fmt = String(input.clueFormat || 'document').toLowerCase().trim();

  // 1. REAL UI PARSER VALIDATION
  let formatStructureValid = true;
  if (rawDesc.length < 12) {
    formatStructureValid = false;
    issues.push('Text clue body is too short or empty.');
  } else if (fmt === 'chat') {
    const parsed = parseChatClue(hydratedTitle, hydratedDesc);
    if (!parsed.bubbles || parsed.bubbles.length < 2) {
      formatStructureValid = false;
      issues.push(
        `Chat UI parser found only ${parsed.bubbles?.length || 0} bubble(s); needs >= 2 lines formatted as "[10:42 PM] {{Role}}: message" so ChatClueView renders bubbles cleanly.`
      );
    }
  } else if (fmt === 'receipt') {
    const parsed = parseReceiptClue(hydratedTitle, hydratedDesc);
    if ((!parsed.items || parsed.items.length === 0) && !parsed.total) {
      formatStructureValid = false;
      issues.push(
        'Receipt UI parser found 0 itemized rows and no Total; format items as "1x Item Name $25.00" so ReceiptClueView renders a thermal receipt.'
      );
    }
  } else if (fmt === 'search_log') {
    const parsed = parseSearchLogClue(hydratedTitle, hydratedDesc);
    if (
      (!parsed.queries || parsed.queries.length === 0) &&
      (!parsed.metaRows || parsed.metaRows.length === 0) &&
      !parsed.errorBanner
    ) {
      formatStructureValid = false;
      issues.push(
        'SearchLog UI parser found 0 timestamped queries or system log entries; format lines as `10:12 PM - "search query"`.'
      );
    }
  } else if (fmt === 'social_post') {
    const parsed = parseSocialClue(hydratedTitle, hydratedDesc);
    if (!parsed.mainCaption && (!parsed.captions || parsed.captions.length === 0) && !parsed.bio) {
      formatStructureValid = false;
      issues.push(
        'SocialClueView parser found no caption or post text; include "Handle: @..." and "Caption: ...".'
      );
    }
  } else if (fmt === 'medical_rx') {
    const parsed = parseMedicalClue(hydratedTitle, hydratedDesc);
    if (!parsed.medication && !parsed.prescribedTo && !parsed.warning) {
      formatStructureValid = false;
      issues.push(
        'MedicalClueView parser found no Medication/Prescribed To/Warning fields; structure as a real Rx label.'
      );
    }
  } else if (fmt === 'call_sheet') {
    const parsed = parseCallSheetClue(hydratedTitle, hydratedDesc);
    if ((!parsed.directives || parsed.directives.length === 0) && !parsed.stickyNote) {
      formatStructureValid = false;
      issues.push(
        'CallSheetClueView parser found 0 directives and no sticky note; include bulleted schedule directives or a "Sticky Note:" line.'
      );
    }
  } else if (fmt === 'handwritten_note') {
    const parsed = parseNoteClue(hydratedTitle, hydratedDesc);
    if ((!parsed.items || parsed.items.length === 0) && (!parsed.paragraphs || parsed.paragraphs.length === 0)) {
      formatStructureValid = false;
      issues.push('NoteClueView parser found no note lines or checklist items.');
    }
  } else if (fmt === 'document') {
    const parsed = parseDocumentClue(hydratedTitle, hydratedDesc);
    if (!parsed.body && (!parsed.sections || parsed.sections.length === 0)) {
      formatStructureValid = false;
      issues.push('DocumentClueView parser found no document body or sections.');
    }
  }

  // 2. KEY FACTS COVERAGE CHECK (against CluePromptSpec.keyFactsToInclude)
  const missingKeyFacts: string[] = [];
  const normSearch = `${hydratedTitle} ${hydratedDesc} ${rawDesc}`.toLowerCase().replace(/\s+/g, ' ');
  for (const fact of input.keyFactsToInclude || []) {
    const cleanFact = String(fact || '').trim();
    if (cleanFact.length < 2) continue;
    const normFact = cleanFact.toLowerCase().replace(/\s+/g, ' ');
    // Exact substring OR strong keyword match for multi-word facts
    if (normSearch.includes(normFact)) continue;
    const keyTokens = normFact
      .replace(/[^a-z0-9:$'\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 || /\d/.test(w));
    const hits = keyTokens.filter((tok) => normSearch.includes(tok));
    const covered = keyTokens.length > 0 && hits.length / keyTokens.length >= 0.7;
    if (!covered) {
      missingKeyFacts.push(cleanFact);
    }
  }
  const keyFactsCovered = missingKeyFacts.length === 0;
  if (!keyFactsCovered) {
    issues.push(`Missing required key fact(s) from prompt brief: ${missingKeyFacts.join(', ')}`);
  }

  // 3. 4-TIER SPICE LEVEL GUARDRAIL (AGENTS.md rubric)
  const spice = String(input.spiceLevel || 'mild').toLowerCase().trim();
  let spiceLevelValid = true;
  const fBombRegex = /\b(fuck(?:ing|ed|er|s)?|motherfuck(?:er|ing)?|cocaine|snorting\s+lines)\b/i;
  const spicySwearOrCatfightRegex =
    /\b(bitch(?:es|y)?|bullshit|shit(?:ty|ting)?|asshole|slut|whore|wtf|stfu|sex\s+tape|leaked\s+nudes|onlyfans|bitch\s+slap)\b/i;
  const cleanAffairRegex =
    /\b(secret\s+(?:affair|lover|fling)|cheating\s+on\s+(?:him|her|their|my|your)|sleeping\s+with|slept\s+with|mistress|one-night\s+stand)\b/i;

  if (spice === 'clean') {
    if (fBombRegex.test(hydratedDesc) || spicySwearOrCatfightRegex.test(hydratedDesc)) {
      spiceLevelValid = false;
      issues.push('Spice violation (Clean): contains swearing/explicit language not allowed in Clean/Family packs.');
    }
    if (cleanAffairRegex.test(hydratedDesc)) {
      spiceLevelValid = false;
      issues.push('Spice violation (Clean): contains romantic affair/cheating language forbidden in Clean/SFW packs.');
    }
  } else if (spice === 'mild') {
    if (fBombRegex.test(hydratedDesc) || spicySwearOrCatfightRegex.test(hydratedDesc)) {
      spiceLevelValid = false;
      issues.push('Spice violation (Mild): contains swearing/cussing or explicit phrasing (Mild dialogue must stay PG-13 with 0 cussing).');
    }
  } else if (spice === 'spicy') {
    if (fBombRegex.test(hydratedDesc)) {
      spiceLevelValid = false;
      issues.push('Spice violation (Spicy): contains heavy F-bombs or hard drugs reserved for Filthy (18+) packs.');
    }
  }

  // 4. ROUND 1 / ROUND 2 PREMATURE SPOILER SHIELD
  let noPrematureSpoilers = true;
  if (input.roundNumber && input.roundNumber < 3) {
    const prematureConfessionRegex =
      /\b(i\s+(?:killed|murdered|poisoned|strangled|stabbed|shot)\s+|confess(?:ed|ing)?\s+to\s+(?:the\s+)?murder|i\s+am\s+the\s+(?:killer|murderer)|yes,?\s+i\s+did\s+it\b.*\b(?:kill|murder|poison))\b/i;
    if (prematureConfessionRegex.test(hydratedDesc)) {
      noPrematureSpoilers = false;
      issues.push(
        `Round ${input.roundNumber} Spoiler Leak: clue appears to contain a direct murder confession before Round 3.`
      );
    }
  }

  // 5. BASE PACK GENDER-FLEX TOKEN HYGIENE (only when authoring tokenized Base Packs)
  let genderFlexValid = true;
  if (input.preserveTokens && rawDesc.includes('{{')) {
    // Strip leading speaker labels like "[10:15 PM] {{The Wife}}:" so first-person dialogue isn't misread as a third-person antecedent
    const descWithoutSpeakerLabels = rawDesc.replace(
      /^(?:\[\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\]\s*)?\{\{[^}]+\}\}\s*:/gim,
      ''
    );
    // Detect obvious third-person hardcoded pronouns right after a {{Role}} token on the same clause
    const hardcodedPronounAfterRole =
      /\{\{[^}_]+\}\}(?:[^.!?\n]{0,45})\b(?:he|she|him|her|his|hers|himself|herself|husband|wife|brother|sister|brother-in-law|sister-in-law)\b/i;
    if (hardcodedPronounAfterRole.test(descWithoutSpeakerLabels)) {
      genderFlexValid = false;
      issues.push(
        'Base Pack Gender-Flex warning: found a hardcoded pronoun/family noun (he/she/his/her/husband/wife/brother/sister) next to a {{Role}} token instead of {{Role_he}}/{{Role_his}}/{{Role_spouse}}/{{Role_sibling}}.'
      );
    }
  }

  // 6. CLEAN PROSE, ZERO EM-DASHES & ZERO ROBOT NARRATOR FILLER
  let cleanProseValid = true;
  if (rawDesc.includes('—')) {
    cleanProseValid = false;
    issues.push('Contains em-dash (—) punctuation; replace with commas, periods, or colons.');
  }
  if (/\b(interestingly,|it appears that|as the evidence clearly shows|notably,)\b/i.test(hydratedDesc)) {
    cleanProseValid = false;
    issues.push('Contains robotic AI narrator phrasing instead of authentic in-world evidence text.');
  }

  // Unknown {{token}} leak check
  const knownRoots = new Set([
    'victim',
    'the victim',
    'killer',
    'the killer',
    'assistant',
    'the accomplice',
    ...(input.characters || []).flatMap((c: any) => {
      const baseRole = getBaseCharacterRoleTitle(c).toLowerCase().trim();
      const r = getCharacterRoleTitle(c).toLowerCase().trim();
      const rawRoleProp = String(c?.profile_data?.role_title || '').toLowerCase().trim();
      const rawName = String(c?.name || '').toLowerCase().trim();
      const n = getCharacterDisplayName(c).toLowerCase().trim();
      return [
        baseRole,
        baseRole.replace(/^the\s+/, ''),
        r,
        r.replace(/^the\s+/, ''),
        rawRoleProp,
        rawRoleProp.replace(/^the\s+/, ''),
        rawName,
        rawName.replace(/^the\s+/, ''),
        n,
      ].filter(Boolean);
    }),
  ]);
  const rawTokens = rawDesc.match(/\{\{([^}]+)\}\}/g) || [];
  const unknownTokens = rawTokens.filter((tok) => {
    const inner = tok.slice(2, -2).trim().toLowerCase();
    const root = inner.replace(
      /(?:_|\s+)(he|him|his|hes|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|role|name|first|firstname|last|lastname|surname|full|fullname|initial|outfit)$/i,
      ''
    );
    return knownRoots.size > 0 && !knownRoots.has(root) && !knownRoots.has(root.replace(/^the\s+/, ''));
  });
  if (unknownTokens.length > 0) {
    cleanProseValid = false;
    issues.push(`Unknown/typo'd character token(s): ${unknownTokens.join(', ')}`);
  }

  const passed =
    formatStructureValid &&
    keyFactsCovered &&
    spiceLevelValid &&
    noPrematureSpoilers &&
    cleanProseValid;

  return {
    passed,
    formatStructureValid,
    keyFactsCovered,
    spiceLevelValid,
    noPrematureSpoilers,
    genderFlexValid,
    cleanProseValid,
    missingKeyFacts,
    issues,
  };
}
