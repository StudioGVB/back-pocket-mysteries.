import {
  findInvolvedCharactersInText,
  getCharacterDisplayName,
  getCharacterRoleTitle,
  hydrateTextWithCharacters,
} from '@/utils/hydration';
import { inferClueFormat } from '@/utils/clue-format';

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

const QA_STAMP_REGEX = /\[QA_VERIFIED:(\{[\s\S]*?\})\]/i;

export function extractClueVerificationStamp(
  internalNotes?: string | null
): ClueVerificationStamp | null {
  if (!internalNotes) return null;
  const match = internalNotes.match(QA_STAMP_REGEX);
  if (!match || !match[1]) return null;
  try {
    return JSON.parse(match[1]) as ClueVerificationStamp;
  } catch {
    return null;
  }
}

export function embedClueVerificationStamp(
  existingNotes: string | null | undefined,
  stamp: ClueVerificationStamp
): string {
  const cleanNotes = (existingNotes || '').replace(QA_STAMP_REGEX, '').trim();
  const serialized = `[QA_VERIFIED:${JSON.stringify(stamp)}]`;
  return cleanNotes ? `${cleanNotes} ${serialized}` : serialized;
}

export function stripQaStampFromNotes(notes?: string | null): string {
  if (!notes) return '';
  return notes.replace(QA_STAMP_REGEX, '').trim();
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
  const knownRoleRoots = new Set(
    characters.flatMap((c: any) => {
      const role = getCharacterRoleTitle(c).toLowerCase().trim();
      const rawName = String(c?.name || '').toLowerCase().trim();
      const guest = getCharacterDisplayName(c).toLowerCase().trim();
      return [role, role.replace(/^the\s+/, ''), rawName, rawName.replace(/^the\s+/, ''), guest].filter(Boolean);
    })
  );
  const unknownRawTokens = rawTokenMatches.filter((tok) => {
    const inner = tok.slice(2, -2).trim().toLowerCase();
    const root = inner
      .replace(/_(he|him|his|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|role|name|first)$/i, '')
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
