'use server';

import fs from 'fs/promises';
import path from 'path';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { updateClue } from '@/services/mysteries';
import { logAiUsage } from '@/utils/ai-logger';
import {
  synthesizeSpeechLine,
  concatenateMp3BuffersWithGaps,
  extractEmotionCueAndCleanSpokenText,
  DEFAULT_ELEVENLABS_MODEL,
  ElevenLabsModelId,
} from '@/lib/elevenlabs';
import {
  VoiceRegion,
  VOICE_PROFILES,
  inferDefaultVoiceRegion,
  parseAudioTranscript,
} from '@/lib/voices';
import {
  inferClueFormat,
  extractFormatTagFromNotes,
  extractAudioUrlFromNotes,
  extractVoiceRegionFromNotes,
} from '@/utils/clue-format';
import { extractAccentFromAvatarUrl, extractAgeFromAvatarUrl } from '@/utils/avatar';
import { isUserAdmin, requireAdmin } from '@/utils/admin-auth';
import { getCachedMysterySnapshot, getAllCachedMysteries } from '@/lib/live-session-store';
import {
  AuditTrailEntry,
  ClueVerificationStamp,
  embedClueVerificationStamp,
  extractClueVerificationStamp,
  resolveStampStatus,
  runDeterministicClueChecks,
} from '@/utils/clue-verification';
import {
  extractCluePromptSpec,
  hydrateCluePromptSpec,
} from '@/utils/clue-prompt-spec';
import {
  getCharacterDisplayName,
  getCharacterRoleTitle,
  hydrateTextWithCharacters,
} from '@/utils/hydration';
import {
  verifyAndHealClueText,
  verifyGeneratedAudioMp3WithGemini,
} from '@/app/actions/clue-verifier';

export interface GenerateAudioClueInput {
  clueId: string;
  mysteryId: string;
  transcript: string;
  voiceRegion?: VoiceRegion;
  modelId?: ElevenLabsModelId;
  title?: string;
}

export interface GenerateAudioClueResult {
  success: boolean;
  audioUrl?: string;
  lineCount?: number;
  speakers?: Array<{ speaker: string; voiceName: string; tone: string }>;
  verificationStamp?: ClueVerificationStamp;
  error?: string;
}

/**
 * Generates a multi-speaker stitched MP3 recording for an audio clue using ElevenLabs TTS,
 * uploads the combined MP3 buffer to Supabase Storage (`mystery-audio/{mysteryId}/{clueId}.mp3`),
 * and persists `audio_url` on the clue record.
 */
export async function generateAudioClueAction({
  clueId,
  mysteryId,
  transcript,
  voiceRegion,
  modelId = DEFAULT_ELEVENLABS_MODEL,
  title,
}: GenerateAudioClueInput): Promise<GenerateAudioClueResult> {
  try {
    if (!clueId || !mysteryId) {
      return { success: false, error: 'Missing clueId or mysteryId.' };
    }
    if (!transcript || !transcript.trim()) {
      return {
        success: false,
        error: 'Please enter a dialogue transcript in the Description field before generating audio.',
      };
    }

    const supabase = await createClient();

    // Fetch mystery, characters, clue, and the user's guest roster so live friend accents are always used
    const [
      { data: mystery },
      { data: charactersData },
      { data: clueRow },
      { data: authData },
    ] = await Promise.all([
      supabase.from('mysteries').select('*').eq('id', mysteryId).maybeSingle(),
      supabase
        .from('characters')
        .select('id, name, gender, profile_data')
        .eq('mystery_id', mysteryId)
        .order('created_at', { ascending: true }),
      supabase.from('clues').select('id, title, internal_notes').eq('id', clueId).maybeSingle(),
      supabase.auth.getUser(),
    ]);

    const authUser = authData?.user || null;
    const isAdmin = await isUserAdmin(supabase, authUser);
    const cachedMystery = getCachedMysterySnapshot(mysteryId);
    const effectiveOwnerId = cachedMystery?.created_by || mystery?.created_by;

    if (authUser && !isAdmin && effectiveOwnerId && effectiveOwnerId !== authUser.id) {
      return { success: false, error: 'Forbidden: You do not have permission to generate audio for this mystery.' };
    }

    const hostUserId = effectiveOwnerId || authUser?.id;
    let guestRoster: any[] = [];
    if (hostUserId) {
      const [{ data: guestsRows }, { data: hostProfile }] = await Promise.all([
        supabase.from('guests').select('*').eq('user_id', hostUserId),
        supabase.from('profiles').select('*').eq('id', hostUserId).maybeSingle(),
      ]);
      guestRoster = [...(guestsRows || [])];
      if (hostProfile) {
        const hp = hostProfile as any;
        guestRoster.push({
          id: hp.id,
          name: hp.full_name || 'Host',
          gender: hp.pronouns?.toLowerCase().includes('she')
            ? 'female'
            : hp.pronouns?.toLowerCase().includes('he')
            ? 'male'
            : 'adaptable',
          accent: hp.avatar_config?.accent,
          age: hp.avatar_config?.age,
          avatar_url: '',
        });
      }
    }

    // Also harvest known guests from cached mysteries if guestRoster is empty (e.g. when RLS hides guests outside user session)
    if (guestRoster.length === 0) {
      const seenGuestKeys = new Set<string>();
      for (const cm of getAllCachedMysteries()) {
        if (effectiveOwnerId && cm?.created_by && cm.created_by !== effectiveOwnerId) continue;
        for (const cc of cm?.characters || []) {
          const pd = cc?.profile_data || {};
          const guestKey = String(pd.guest_id || pd.guest_name || '').trim();
          const detectedAccent = extractAccentFromAvatarUrl(pd.avatar_url) || pd.accent;
          if ((guestKey || detectedAccent) && !seenGuestKeys.has(guestKey || String(cc.id))) {
            seenGuestKeys.add(guestKey || String(cc.id));
            guestRoster.push({
              id: pd.guest_id || cc.id,
              name: pd.guest_name || pd.name,
              gender: pd.selected_gender || pd.gender || (cc.gender !== 'adaptable' ? cc.gender : 'male'),
              accent: detectedAccent,
              age: extractAgeFromAvatarUrl(pd.avatar_url) || pd.age,
              avatar_url: pd.avatar_url || '',
            });
          }
        }
      }
    }

    const guestById = new Map<string, any>();
    const guestByName = new Map<string, any>();
    for (const g of guestRoster) {
      if (g?.id) guestById.set(g.id, g);
      if (g?.name) guestByName.set(String(g.name).trim().toLowerCase(), g);
    }

    const rawCharacters =
      charactersData && charactersData.length > 0
        ? charactersData
        : cachedMystery?.characters || [];

    const usedGuestIds = new Set<string>();
    for (const ch of rawCharacters) {
      const pd = (ch.profile_data as any) || {};
      if (pd.guest_id && guestById.has(pd.guest_id)) {
        usedGuestIds.add(pd.guest_id);
      } else if (pd.guest_name && guestByName.has(String(pd.guest_name).trim().toLowerCase())) {
        usedGuestIds.add(guestByName.get(String(pd.guest_name).trim().toLowerCase()).id);
      }
    }

    // Hydrate characters with their assigned friend's live accent/age/gender from the guest roster.
    // For unassigned draft characters, inherit only accent & age from the host's guest roster (preserving Role Titles).
    const characters = rawCharacters.map((char: any) => {
      const charProfile = (char.profile_data as any) || {};
      const guestNameKey = String(charProfile.guest_name || charProfile.name || '')
        .trim()
        .toLowerCase();
      const explicitlyAssignedGuest =
        (charProfile.guest_id && guestById.get(charProfile.guest_id)) ||
        (guestNameKey && guestByName.get(guestNameKey)) ||
        null;

      if (explicitlyAssignedGuest) {
        const guestAvatarUrl = explicitlyAssignedGuest.avatar_url || charProfile.avatar_url || '';
        const liveAccent =
          extractAccentFromAvatarUrl(guestAvatarUrl) ||
          explicitlyAssignedGuest.accent ||
          extractAccentFromAvatarUrl(charProfile.avatar_url) ||
          charProfile.accent;
        const liveAge =
          extractAgeFromAvatarUrl(guestAvatarUrl) ||
          explicitlyAssignedGuest.age ||
          extractAgeFromAvatarUrl(charProfile.avatar_url) ||
          charProfile.age;

        return {
          ...char,
          gender: explicitlyAssignedGuest.gender || char.gender,
          profile_data: {
            ...charProfile,
            guest_id: explicitlyAssignedGuest.id,
            guest_name: charProfile.guest_name || explicitlyAssignedGuest.name,
            gender: explicitlyAssignedGuest.gender || charProfile.gender || char.gender,
            avatar_url: guestAvatarUrl,
            ...(liveAccent ? { accent: liveAccent } : {}),
            ...(liveAge ? { age: liveAge } : {}),
          },
        };
      }

      // If character has no assigned guest yet, match an unused guest from the user's roster by gender
      // to inherit their accent & age while keeping the character's Role Title intact.
      if (!charProfile.guest_id && guestRoster.length > 0) {
        const charGenderRaw = String(charProfile.gender || char.gender || '').toLowerCase();
        const wantsFemale =
          charGenderRaw === 'female' || charGenderRaw === 'f' || charGenderRaw.includes('fem');
        const wantsMale =
          charGenderRaw === 'male' || charGenderRaw === 'm' || charGenderRaw.includes('masc');

        const rosterMatch =
          guestRoster.find((g: any) => {
            if (usedGuestIds.has(g.id)) return false;
            const gGen = String(g.gender || '').toLowerCase();
            if (wantsFemale) return gGen === 'female' || gGen === 'f' || gGen.includes('fem');
            if (wantsMale) return gGen === 'male' || gGen === 'm' || gGen.includes('masc');
            return true;
          }) || null;

        if (rosterMatch) {
          usedGuestIds.add(rosterMatch.id);
          const rosterAvatarUrl = rosterMatch.avatar_url || '';
          const rosterAccent =
            extractAccentFromAvatarUrl(rosterAvatarUrl) || rosterMatch.accent || charProfile.accent;
          const rosterAge =
            extractAgeFromAvatarUrl(rosterAvatarUrl) || rosterMatch.age || charProfile.age;

          return {
            ...char,
            profile_data: {
              ...charProfile,
              ...(rosterAccent ? { accent: rosterAccent } : {}),
              ...(rosterAge ? { age: rosterAge } : {}),
            },
          };
        }
      }

      return char;
    });

    const cachedClue = cachedMystery?.clues?.find((c: any) => c.id === clueId);
    const resolvedRegion: VoiceRegion =
      voiceRegion || inferDefaultVoiceRegion((mystery || cachedMystery) as any);
    const resolvedTitle = title || clueRow?.title || cachedClue?.title || '';
    const resolvedInternalNotes =
      clueRow?.internal_notes || cachedClue?.internal_notes || null;

    // 0. PRE-SYNTHESIS TEXT, SPEAKER NAME & PRONOUN AUDIT:
    // Verify the wiretap transcript talks about the right cast characters, uses the right gender pronouns,
    // and does not fabricate non-existent people before spending ElevenLabs TTS credits.
    const textVerification = await verifyAndHealClueText({
      clueTitle: resolvedTitle,
      clueDescription: transcript,
      clueFormat: 'audio',
      mysteryTitle: mystery?.title || cachedMystery?.title,
      mysterySetting: mystery?.theme || (cachedMystery as any)?.setting || cachedMystery?.theme,
      characters,
      preserveTokens: transcript.includes('{{'),
    });
    const activeTranscript = textVerification.finalDescription || transcript;

    // Hydrate transcript for voice synthesis so {{Role}} tokens become real cast friend names (never read raw tokens!)
    const hydratedAudioTranscript = hydrateTextWithCharacters(
      activeTranscript,
      characters,
      'print'
    );

    // Extract & hydrate Two-Layer CluePromptSpec (for line-by-line emotion & pacing directions!)
    const savedPromptSpec = extractCluePromptSpec(resolvedInternalNotes);
    const hydratedPromptSpec = savedPromptSpec
      ? hydrateCluePromptSpec(savedPromptSpec, characters)
      : null;

    // 1. Parse transcript into ordered speaker lines & filter out non-spoken pure stage-direction lines
    const rawParsedLines = parseAudioTranscript(hydratedAudioTranscript, {
      voiceRegion: resolvedRegion,
      title: resolvedTitle,
      internalNotes: resolvedInternalNotes,
      characters,
    });
    const parsedLines = rawParsedLines.filter((line) => {
      const ex = extractEmotionCueAndCleanSpokenText(line.spokenDialogue || line.dialogue || '');
      return ex.cleanSpokenText.length > 0;
    });

    if (parsedLines.length === 0) {
      return {
        success: false,
        error:
          'No spoken dialogue lines detected in transcript. Format lines as "Name: dialogue" or "[00:04] Name: dialogue".',
      };
    }

    // Helper: normalize age bracket to 'young' | 'middle_aged' | 'old'
    const normalizeAgeBracket = (rawAge?: any): 'young' | 'middle_aged' | 'old' => {
      const s = String(rawAge || '').toLowerCase().trim();
      if (/\b(old|elder|senior|retir|6[0-9]|7[0-9]|8[0-9])\b/.test(s)) return 'old';
      if (/\b(middle|mid|4[0-9]|5[0-9]|mature)\b/.test(s)) return 'middle_aged';
      return 'young';
    };

    const allVoiceProfiles = Object.values(VOICE_PROFILES);

    // CROSS-CLUE MYSTERY-WIDE VOICE CONSISTENCY LOCK:
    // Deterministically assign EVERY character in this mystery a stable, unique ElevenLabs voice profile
    // matching their exact gender + age bracket + accent so the same friend keeps the EXACT SAME voice
    // across Round 1, Round 2, and Round 3 audio clues, while co-speakers remain audibly distinct!
    const mysteryCharacterVoiceMap = new Map<
      string,
      { profile: (typeof allVoiceProfiles)[number]; ageBracket: 'young' | 'middle_aged' | 'old' }
    >();
    const mysteryClaimedVoiceIds = new Set<string>();

    const pickBestVoiceProfile = (
      targetGender: string,
      targetAge: 'young' | 'middle_aged' | 'old',
      targetAccent: string,
      excludeIds: Set<string>,
      preferredId?: string
    ): (typeof allVoiceProfiles)[number] => {
      const g = targetGender === 'male' ? 'male' : 'female';
      if (preferredId && !excludeIds.has(preferredId)) {
        const pref = VOICE_PROFILES[preferredId];
        if (
          pref &&
          pref.gender === g &&
          pref.accent === targetAccent &&
          normalizeAgeBracket((pref as any).age) === targetAge
        ) {
          return pref;
        }
      }
      return (
        allVoiceProfiles.find(
          (vp) =>
            !excludeIds.has(vp.id) &&
            vp.gender === g &&
            vp.accent === targetAccent &&
            normalizeAgeBracket((vp as any).age) === targetAge
        ) ||
        allVoiceProfiles.find(
          (vp) =>
            !excludeIds.has(vp.id) &&
            vp.gender === g &&
            vp.accent === targetAccent
        ) ||
        allVoiceProfiles.find(
          (vp) =>
            !excludeIds.has(vp.id) &&
            vp.gender === g &&
            normalizeAgeBracket((vp as any).age) === targetAge
        ) ||
        allVoiceProfiles.find((vp) => !excludeIds.has(vp.id) && vp.gender === g) ||
        allVoiceProfiles[0]
      );
    };

    for (const c of characters) {
      const pd = (c.profile_data || {}) as Record<string, any>;
      const charGender =
        String(pd.selected_gender || pd.gender || c.gender || 'female').toLowerCase().includes('male') &&
        !String(pd.selected_gender || pd.gender || c.gender || 'female').toLowerCase().includes('female')
          ? 'male'
          : 'female';
      const charAge = normalizeAgeBracket(
        pd.age || pd.age_range || extractAgeFromAvatarUrl(pd.avatar_url || c.image_url)
      );
      const charAccent =
        pd.accent ||
        extractAccentFromAvatarUrl(pd.avatar_url || c.image_url) ||
        resolvedRegion;
      const chosen = pickBestVoiceProfile(
        charGender,
        charAge,
        String(charAccent),
        mysteryClaimedVoiceIds,
        pd.locked_voice_id
      );
      mysteryClaimedVoiceIds.add(chosen.id);
      const roleKey = getCharacterRoleTitle(c).toLowerCase().trim();
      const nameKey = getCharacterDisplayName(c).toLowerCase().trim();
      const firstKey = nameKey.split(/\s+/)[0];
      const entry = { profile: chosen, ageBracket: charAge };
      if (roleKey) mysteryCharacterVoiceMap.set(roleKey, entry);
      if (roleKey.startsWith('the ')) mysteryCharacterVoiceMap.set(roleKey.slice(4), entry);
      if (nameKey) mysteryCharacterVoiceMap.set(nameKey, entry);
      if (firstKey) mysteryCharacterVoiceMap.set(firstKey, entry);
    }

    // Bind each speaker in this clue to their mystery-wide locked voice (or a unique age/gender/accent profile)
    const speakerToVoiceProfile = new Map<string, (typeof allVoiceProfiles)[number]>();
    const speakerToAgeBracket = new Map<string, 'young' | 'middle_aged' | 'old'>();
    const speakerTriedVoiceIds = new Map<string, Set<string>>();
    const clueClaimedVoiceIds = new Set<string>();

    for (const line of parsedLines) {
      const speakerLabel = line.speaker || line.displaySpeaker || line.rawSpeaker || 'Speaker';
      const key = speakerLabel.trim().toLowerCase();

      if (!speakerToVoiceProfile.has(key)) {
        const mysteryLock =
          mysteryCharacterVoiceMap.get(key) ||
          mysteryCharacterVoiceMap.get(key.replace(/^the\s+/, '')) ||
          mysteryCharacterVoiceMap.get(key.split(/\s+/)[0]);

        let chosen = mysteryLock ? mysteryLock.profile : line.voiceProfile;
        const targetAge = mysteryLock
          ? mysteryLock.ageBracket
          : normalizeAgeBracket((line.voiceProfile as any).age);
        const targetGender = chosen.gender;
        const targetAccent = (chosen as any).accent || resolvedRegion;

        if (clueClaimedVoiceIds.has(chosen.id)) {
          chosen = pickBestVoiceProfile(targetGender, targetAge, targetAccent, clueClaimedVoiceIds);
        }

        clueClaimedVoiceIds.add(chosen.id);
        speakerToVoiceProfile.set(key, chosen);
        speakerToAgeBracket.set(key, targetAge);
        speakerTriedVoiceIds.set(key, new Set([chosen.id]));
      }

      const lockedProfile = speakerToVoiceProfile.get(key)!;
      line.voiceProfile = lockedProfile;
      line.voiceId = lockedProfile.id;
    }

    const buildSpeakersManifest = () => {
      const sMap = new Map<string, { speaker: string; voiceName: string; tone: string }>();
      const sVerified: Array<{
        speaker: string;
        gender: string;
        age: string;
        accent: string;
        voiceName: string;
        portraitUrl?: string | null;
      }> = [];
      const voicePairs: Array<{ speaker: string; voiceId: string }> = [];

      for (const line of parsedLines) {
        const speakerLabel = line.speaker || line.displaySpeaker || line.rawSpeaker || 'Speaker';
        const key = speakerLabel.trim().toLowerCase();
        if (!sMap.has(key)) {
          const vp = speakerToVoiceProfile.get(key) || line.voiceProfile;
          const ageBracket = speakerToAgeBracket.get(key) || normalizeAgeBracket((vp as any).age);
          const matchedChar = characters.find((c: any) => {
            const r = getCharacterRoleTitle(c).toLowerCase();
            const n = getCharacterDisplayName(c).toLowerCase();
            return key === r || key === n || r.includes(key) || key.includes(r.replace(/^the\s+/, ''));
          });
          const pd = (matchedChar?.profile_data || {}) as Record<string, any>;
          sMap.set(key, {
            speaker: speakerLabel,
            voiceName: vp.name,
            tone: vp.tone,
          });
          sVerified.push({
            speaker: speakerLabel,
            gender: vp.gender,
            age: ageBracket,
            accent: (vp as any).accent || resolvedRegion,
            voiceName: vp.name,
            portraitUrl:
              pd.standard_character_photo_url ||
              pd.outfit_image_url ||
              matchedChar?.image_url ||
              pd.avatar_url ||
              null,
          });
          voicePairs.push({ speaker: speakerLabel, voiceId: vp.id });
        }
      }
      return { sMap, sVerified, voicePairs };
    };

    const audioDirectionPayload =
      hydratedPromptSpec?.modality === 'audio'
        ? {
            shortPrompt: hydratedPromptSpec.shortPrompt,
            recordingType: hydratedPromptSpec.recordingType,
            overallTone: hydratedPromptSpec.overallTone,
            lineDirections: hydratedPromptSpec.lineDirections,
          }
        : undefined;

    const auditTrail: AuditTrailEntry[] = [
      {
        attempt: 1,
        stage: 'text',
        passed: textVerification.passed,
        healed: textVerification.healed,
        note: textVerification.healed
          ? `Auto-healed audio transcript: ${textVerification.summary}`
          : textVerification.summary,
        timestamp: new Date().toISOString(),
      },
    ];

    let totalCharactersSynthesized = 0;

    // Helper: synthesize all lines sequentially with emotion cues, phonetic overrides & dynamic inter-line pacing
    const renderFullAudioTake = async (opts: {
      activeModelId: ElevenLabsModelId;
      phoneticOverrides: Record<string, string>;
      expressiveBoost: boolean;
    }): Promise<Buffer> => {
      const segments: Array<{ buffer: ArrayBuffer; gapAfterMs: number }> = [];

      for (let i = 0; i < parsedLines.length; i++) {
        const line = parsedLines[i];
        const speakerLabel = line.speaker || line.displaySpeaker || line.rawSpeaker || 'Speaker';
        const key = speakerLabel.trim().toLowerCase();
        const activeVoice = speakerToVoiceProfile.get(key) || line.voiceProfile;
        const textToSynthesize = line.spokenDialogue || line.dialogue;
        const prevLine = i > 0 ? parsedLines[i - 1]?.dialogue : undefined;
        const nextLine = i < parsedLines.length - 1 ? parsedLines[i + 1]?.dialogue : undefined;

        const dirForLine = audioDirectionPayload?.lineDirections?.[i];
        const combinedEmotionHint = [
          dirForLine?.emotion,
          dirForLine?.deliveryNote,
          audioDirectionPayload?.overallTone,
        ]
          .filter(Boolean)
          .join(', ');

        const extracted = extractEmotionCueAndCleanSpokenText(textToSynthesize, {
          emotionHint: combinedEmotionHint,
          phoneticOverrides: opts.phoneticOverrides,
        });

        totalCharactersSynthesized += extracted.cleanSpokenText.length;

        const lineAudio = await synthesizeSpeechLine({
          voiceId: activeVoice.id,
          text: textToSynthesize,
          modelId: opts.activeModelId,
          previousText: prevLine,
          nextText: nextLine,
          emotionHint: combinedEmotionHint,
          phoneticOverrides: opts.phoneticOverrides,
          expressiveBoost: opts.expressiveBoost,
        });

        const pauseMs =
          typeof dirForLine?.pauseAfterMs === 'number'
            ? dirForLine.pauseAfterMs
            : extracted.gapAfterMs;
        segments.push({ buffer: lineAudio, gapAfterMs: pauseMs });
      }

      return concatenateMp3BuffersWithGaps(segments);
    };

    // 2. Attempt #1 Synthesis + 8-Point Multimodal Audio Listener Audit + Targeted Self-Healing Loop (up to 4 total shots)
    const MAX_AUDIO_ATTEMPTS = 4;
    const accumulatedPhoneticOverrides: Record<string, string> = {};
    let expressiveBoost = false;
    let activeModel: ElevenLabsModelId =
      modelId === DEFAULT_ELEVENLABS_MODEL && (voiceRegion === 'en-AU' || voiceRegion === 'en-GB')
        ? 'eleven_v3'
        : modelId;

    let mergedMp3Buffer = await renderFullAudioTake({
      activeModelId: activeModel,
      phoneticOverrides: accumulatedPhoneticOverrides,
      expressiveBoost,
    });

    if (mergedMp3Buffer.length === 0) {
      return {
        success: false,
        error: 'ElevenLabs returned an empty audio buffer.',
      };
    }

    let manifest = buildSpeakersManifest();
    let audioListenVerification = await verifyGeneratedAudioMp3WithGemini({
      mp3Buffer: mergedMp3Buffer,
      expectedTranscript: hydratedAudioTranscript,
      speakersManifest: manifest.sVerified,
      audioDirection: audioDirectionPayload,
    });
    let audioRetriedCount = 0;

    auditTrail.push({
      attempt: 1,
      stage: 'audio',
      passed: audioListenVerification.passed,
      note: audioListenVerification.summary,
      timestamp: new Date().toISOString(),
    });

    for (let attempt = 2; attempt <= MAX_AUDIO_ATTEMPTS; attempt++) {
      if (audioListenVerification.passed || audioListenVerification.unverified) {
        break;
      }

      console.warn(
        `[POST-GEN AUDIO VERIFIER] Clue ${clueId} failed attempt ${attempt - 1}/${MAX_AUDIO_ATTEMPTS}: "${audioListenVerification.summary}" (issues: ${audioListenVerification.failingIssues.join('; ')})`
      );

      // 1. Absorb any phonetic spelling fixes for mispronounced friend names
      for (const [orig, phon] of Object.entries(audioListenVerification.phoneticSuggestions || {})) {
        if (orig && phon) {
          accumulatedPhoneticOverrides[orig] = phon;
        }
      }

      // 2. If accent drifted (e.g. multilingual_v2 flattening en-AU/en-GB toward en-US), immediately upgrade to eleven_v3
      if (!audioListenVerification.accentMatch && activeModel !== 'eleven_v3') {
        activeModel = 'eleven_v3';
      }

      // 2b. If tone/emotion sounded flat, boost expressiveness (and upgrade to eleven_v3 on later attempts)
      if (audioListenVerification.toneTooFlat || !audioListenVerification.toneAndEmotionMatch) {
        expressiveBoost = true;
        if (attempt >= MAX_AUDIO_ATTEMPTS - 1 && activeModel !== 'eleven_v3') {
          activeModel = 'eleven_v3';
        }
      }

      // 3. Surgically swap voices ONLY for speakers flagged for gender/age/accent/clarity or if voices weren't distinct
      const flaggedLower = new Set(
        [
          ...audioListenVerification.failedSpeakers,
          ...audioListenVerification.ageMismatchSpeakers,
          ...audioListenVerification.accentMismatchSpeakers,
        ].map((s) => s.toLowerCase())
      );
      const swapAll =
        !audioListenVerification.voicesAudiblyDistinct ||
        (flaggedLower.size === 0 &&
          (!audioListenVerification.genderMatch ||
            !audioListenVerification.ageMatch ||
            !audioListenVerification.accentMatch));

      const currentlyUsed = new Set(
        Array.from(speakerToVoiceProfile.values()).map((vp) => vp.id)
      );

      for (const [spKey, currentVp] of speakerToVoiceProfile.entries()) {
        const isFlagged =
          swapAll ||
          Array.from(flaggedLower).some(
            (fl) => fl === spKey || fl.includes(spKey) || spKey.includes(fl)
          );
        if (!isFlagged) continue;

        const triedSet = speakerTriedVoiceIds.get(spKey) || new Set([currentVp.id]);
        const excludeSet = new Set<string>([...triedSet, ...currentlyUsed]);
        const targetAge = speakerToAgeBracket.get(spKey) || 'young';
        const targetAccent = (currentVp as any).accent || resolvedRegion;

        const altVoice = pickBestVoiceProfile(
          currentVp.gender,
          targetAge,
          targetAccent,
          excludeSet
        );
        if (altVoice && altVoice.id !== currentVp.id) {
          currentlyUsed.delete(currentVp.id);
          currentlyUsed.add(altVoice.id);
          triedSet.add(altVoice.id);
          speakerTriedVoiceIds.set(spKey, triedSet);
          speakerToVoiceProfile.set(spKey, altVoice);
        }
      }

      try {
        const retriedBuffer = await renderFullAudioTake({
          activeModelId: activeModel,
          phoneticOverrides: accumulatedPhoneticOverrides,
          expressiveBoost,
        });

        if (retriedBuffer.length > 200) {
          mergedMp3Buffer = retriedBuffer;
          audioRetriedCount = attempt - 1;
          manifest = buildSpeakersManifest();
          audioListenVerification = await verifyGeneratedAudioMp3WithGemini({
            mp3Buffer: mergedMp3Buffer,
            expectedTranscript: hydratedAudioTranscript,
            speakersManifest: manifest.sVerified,
            audioDirection: audioDirectionPayload,
          });
          auditTrail.push({
            attempt,
            stage: 'audio',
            passed: audioListenVerification.passed,
            healed: audioListenVerification.passed,
            note: audioListenVerification.passed
              ? `Retry #${attempt - 1} PASSED 8-point audio audit: ${audioListenVerification.summary}`
              : `Retry #${attempt - 1} still flagged: ${audioListenVerification.summary}`,
            timestamp: new Date().toISOString(),
          });
        } else {
          break;
        }
      } catch (retryAudioErr) {
        console.warn(`[POST-GEN AUDIO VERIFIER] Audio retry #${attempt - 1} warning:`, retryAudioErr);
        break;
      }
    }

    const speakerMap = manifest.sMap;
    const speakersVerified = manifest.sVerified;
    const audioVoicePairs = manifest.voicePairs;

    const detCheck = runDeterministicClueChecks({
      clue: {
        id: clueId,
        title: resolvedTitle,
        description: activeTranscript,
        format: 'audio',
        audio_url: 'pending',
        internal_notes: resolvedInternalNotes,
      },
      characters,
      audioVoiceIds: audioVoicePairs,
    });

    const existingStamp = extractClueVerificationStamp(resolvedInternalNotes);
    const verificationStamp: ClueVerificationStamp = {
      verifiedAt: new Date().toISOString(),
      passed:
        detCheck.passed &&
        textVerification.passed &&
        audioListenVerification.passed &&
        audioListenVerification.voicesAudiblyDistinct,
      deterministicCheck: detCheck,
      auditTrail,
      textCheck: {
        passed: textVerification.passed,
        unverified: textVerification.unverified,
        namesValid: textVerification.namesValid,
        pronounsValid: textVerification.pronounsValid,
        physicalTraitsValid: textVerification.physicalTraitsValid,
        plotAligned: textVerification.plotAligned,
        healed: textVerification.healed,
        summary: textVerification.summary,
      },
      photoCheck: existingStamp?.photoCheck,
      audioCheck: {
        passed:
          audioListenVerification.passed &&
          detCheck.audioVoicesDistinct &&
          audioListenVerification.voicesAudiblyDistinct,
        unverified: audioListenVerification.unverified,
        speakerIdentityMatch: audioListenVerification.speakerIdentityMatch,
        scriptFidelityMatch: audioListenVerification.scriptFidelityMatch,
        noStageDirectionsSpoken: audioListenVerification.noStageDirectionsSpoken,
        genderMatch: audioListenVerification.genderMatch,
        ageMatch: audioListenVerification.ageMatch,
        accentMatch: audioListenVerification.accentMatch,
        toneAndEmotionMatch: audioListenVerification.toneAndEmotionMatch,
        pronunciationMatch: audioListenVerification.pronunciationMatch,
        voicesDistinct:
          detCheck.audioVoicesDistinct && audioListenVerification.voicesAudiblyDistinct,
        audioClear: audioListenVerification.audioClear,
        mispronouncedWords: audioListenVerification.mispronouncedWords,
        failingIssues: audioListenVerification.failingIssues,
        retriedCount: audioRetriedCount,
        speakersVerified,
        summary: audioListenVerification.summary,
      },
    };
    verificationStamp.status = resolveStampStatus(verificationStamp);

    const updatedInternalNotes = embedClueVerificationStamp(
      resolvedInternalNotes,
      verificationStamp
    );

    // 4. Save to local static file (`public/mystery-audio/{mysteryId}/{clueId}.mp3`) AND upload to Supabase Storage
    const storagePath = `${mysteryId}/${clueId}.mp3`;
    let publicUrl = '';
    const versionTs = Date.now();

    try {
      const publicAudioDir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'mystery-audio', mysteryId);
      await fs.mkdir(publicAudioDir, { recursive: true });
      const localFilePath = path.join(/*turbopackIgnore: true*/ publicAudioDir, `${clueId}.mp3`);
      await fs.writeFile(localFilePath, mergedMp3Buffer);
      publicUrl = `/mystery-audio/${mysteryId}/${clueId}.mp3?v=${versionTs}`;
    } catch (fsErr) {
      console.warn('[AUDIO UPLOAD] Local filesystem write skipped:', fsErr);
    }

    const { error: primaryUploadErr } = await supabase.storage
      .from('mystery-audio')
      .upload(storagePath, mergedMp3Buffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });

    if (!primaryUploadErr) {
      const { data: urlData } = supabase.storage
        .from('mystery-audio')
        .getPublicUrl(storagePath);
      if (!publicUrl) {
        publicUrl = `${urlData.publicUrl}?v=${versionTs}`;
      }
    } else {
      const fallbackPath = `mystery-audio/${storagePath}`;
      const { error: fallbackUploadErr } = await supabase.storage
        .from('character-images')
        .upload(fallbackPath, mergedMp3Buffer, {
          contentType: 'audio/mpeg',
          upsert: true,
        });

      if (!fallbackUploadErr) {
        const { data: urlData } = supabase.storage
          .from('character-images')
          .getPublicUrl(fallbackPath);
        if (!publicUrl) {
          publicUrl = `${urlData.publicUrl}?v=${versionTs}`;
        }
      } else if (!publicUrl) {
        publicUrl = `data:audio/mpeg;base64,${mergedMp3Buffer.toString('base64')}`;
      }
    }

    // 5. Persist `clues.audio_url`, `voice_region`, healed transcript, and QA verification stamp
    if (!publicUrl.startsWith('data:')) {
      await updateClue(clueId, {
        audio_url: publicUrl,
        voice_region: resolvedRegion,
        format: 'audio',
        ...(textVerification.healed ? { description: activeTranscript } : {}),
        internal_notes: updatedInternalNotes,
        updated_at: new Date().toISOString(),
      });
    }

    // 5b. Persist winning verified `locked_voice_id` onto each matched character's profile_data
    // so the same friend keeps the EXACT SAME verified voice across Round 1, 2, and 3 audio clues!
    if (audioListenVerification.passed && audioVoicePairs.length > 0) {
      for (const pair of audioVoicePairs) {
        const spKey = pair.speaker.trim().toLowerCase();
        const matchedChar = characters.find((c: any) => {
          const r = getCharacterRoleTitle(c).toLowerCase();
          const n = getCharacterDisplayName(c).toLowerCase();
          const first = n.split(/\s+/)[0];
          return (
            spKey === r ||
            spKey === n ||
            (first && spKey === first) ||
            r.replace(/^the\s+/, '') === spKey.replace(/^the\s+/, '')
          );
        });
        if (matchedChar?.id && matchedChar?.profile_data?.locked_voice_id !== pair.voiceId) {
          const nextProfileData = {
            ...(matchedChar.profile_data || {}),
            locked_voice_id: pair.voiceId,
          };
          await supabase
            .from('characters')
            .update({ profile_data: nextProfileData })
            .eq('id', matchedChar.id);
        }
      }
    }

    // 6. Log AI usage
    await logAiUsage({
      model_name: `elevenlabs:${modelId}`,
      prompt_tokens: totalCharactersSynthesized,
      completion_tokens: parsedLines.length,
      feature_name: 'generate_audio_clue',
      mystery_id: mysteryId,
    });

    try {
      revalidatePath(`/builder/mysteries/${mysteryId}/clues`);
      revalidatePath(`/play/${mysteryId}`);
      revalidatePath('/', 'layout');
    } catch {
      // Safe when invoked from detached background package generation
    }

    return {
      success: true,
      audioUrl: publicUrl,
      lineCount: parsedLines.length,
      speakers: Array.from(speakerMap.values()),
      verificationStamp,
    };
  } catch (err: any) {
    console.error('[generateAudioClueAction] Error:', err);
    return {
      success: false,
      error: err?.message || 'Failed to generate audio clue.',
    };
  }
}

/**
 * Pre-generates all audio clues (`format === 'audio'`) for a mystery so that when the package
 * is ready and players open the Playroom, every voice recording plays out loud immediately on click.
 */
export async function pregenerateAllAudioCluesForMystery(
  mysteryId: string,
  options?: {
    forceRegenerate?: boolean;
    onProgress?: (completed: number, total: number) => void;
  }
): Promise<{ generatedCount: number; totalAudioClues: number }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { generatedCount: 0, totalAudioClues: 0 };
    }
    const { data: cluesData } = await supabase
      .from('clues')
      .select('*')
      .eq('mystery_id', mysteryId);

    const clues = (cluesData || []).map((c: any) => ({
      ...c,
      format: c.format || extractFormatTagFromNotes(c.internal_notes) || inferClueFormat(c),
      audio_url: c.audio_url || extractAudioUrlFromNotes(c.internal_notes) || null,
      voice_region: c.voice_region || extractVoiceRegionFromNotes(c.internal_notes) || null,
    }));

    const audioClues = clues.filter(
      (c: any) => c.format === 'audio' && c.description && String(c.description).trim().length > 0
    );

    let generatedCount = 0;
    for (let i = 0; i < audioClues.length; i++) {
      const clue = audioClues[i];
      if (!options?.forceRegenerate && clue.audio_url) {
        options?.onProgress?.(i + 1, audioClues.length);
        continue;
      }

      let succeeded = false;
      for (let attempt = 1; attempt <= 2; attempt++) {
        const res = await generateAudioClueAction({
          clueId: clue.id,
          mysteryId,
          transcript: clue.description,
          voiceRegion: clue.voice_region || undefined,
          title: clue.title || undefined,
        });

        if (res.success && res.audioUrl) {
          succeeded = true;
          generatedCount += 1;
          break;
        }
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 4000));
        }
      }

      if (!succeeded) {
        console.warn(`[pregenerateAllAudioCluesForMystery] Audio clue ${clue.id} did not succeed after 2 attempts.`);
      }

      options?.onProgress?.(i + 1, audioClues.length);
      if (i < audioClues.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    return {
      generatedCount,
      totalAudioClues: audioClues.length,
    };
  } catch (err) {
    console.error('[pregenerateAllAudioCluesForMystery] Error:', err);
    return { generatedCount: 0, totalAudioClues: 0 };
  }
}

/**
 * Deletes the generated audio file from Supabase Storage and clears `clues.audio_url`.
 */
export async function deleteAudioClueAction({
  clueId,
  mysteryId,
}: {
  clueId: string;
  mysteryId: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { supabase } = await requireAdmin();
    const storagePath = `${mysteryId}/${clueId}.mp3`;

    await Promise.allSettled([
      supabase.storage.from('mystery-audio').remove([storagePath]),
      supabase.storage.from('character-images').remove([`mystery-audio/${storagePath}`]),
    ]);

    await updateClue(clueId, {
      audio_url: null,
      updated_at: new Date().toISOString(),
    });

    try {
      revalidatePath(`/builder/mysteries/${mysteryId}/clues`);
      revalidatePath(`/play/${mysteryId}`);
      revalidatePath('/', 'layout');
    } catch {
      // Safe when invoked outside request context
    }

    return { success: true };
  } catch (err: any) {
    console.error('[deleteAudioClueAction] Error:', err);
    return {
      success: false,
      error: err?.message || 'Failed to delete audio recording.',
    };
  }
}

export interface GenerateLandingDemoVoiceInput {
  firstName: string;
  lastName?: string;
  gender: string;
  age: string;
  accent: string;
  trait: string;
}

export interface GenerateLandingDemoVoiceResult {
  success: boolean;
  audioUrl: string;
  transcript: string;
  voiceName: string;
  voiceBadge: string;
  error?: string;
}

/**
 * Public landing page demo action: synthesizes a dramatic caught-on-mic wiretap audio clue
 * in the exact voice (Gender, Age, and Regional Accent) of the guest the visitor just created.
 */
export async function generateLandingDemoVoiceClueAction(
  input: GenerateLandingDemoVoiceInput
): Promise<GenerateLandingDemoVoiceResult> {
  const firstName = (input.firstName || 'Gabby').trim().slice(0, 32);
  const rawGender = (input.gender || 'Feminine').toLowerCase();
  const isMale = rawGender.includes('masc') || rawGender === 'male' || rawGender === 'm';
  const genderKey: 'male' | 'female' = isMale ? 'male' : 'female';

  const rawAge = (input.age || 'young').toLowerCase();
  const isYoung = rawAge === 'young' || rawAge.includes('18');

  const rawAccent = (input.accent || 'Australian').toLowerCase();
  let regionKey: 'au' | 'gb' | 'us' = 'au';
  if (
    rawAccent.includes('aus') ||
    rawAccent.includes('kiwi') ||
    rawAccent.includes('new zealand') ||
    rawAccent.includes('nz')
  ) {
    regionKey = 'au';
  } else if (
    rawAccent.includes('brit') ||
    rawAccent.includes('uk') ||
    rawAccent.includes('irish') ||
    rawAccent.includes('scot') ||
    rawAccent.includes('euro')
  ) {
    regionKey = 'gb';
  } else if (
    rawAccent.includes('amer') ||
    rawAccent === 'us' ||
    rawAccent.includes('(us)') ||
    rawAccent.includes('global')
  ) {
    regionKey = 'us';
  } else {
    regionKey = 'au';
  }

  const cleanTrait = (input.trait || 'obsessed with espresso martinis')
    .trim()
    .replace(/\.$/, '');
  const traitPhrase = cleanTrait.toLowerCase().startsWith('always ') ||
    cleanTrait.toLowerCase().startsWith('obsessed ') ||
    cleanTrait.toLowerCase().startsWith('secretly ') ||
    cleanTrait.toLowerCase().startsWith('never ')
    ? cleanTrait.charAt(0).toLowerCase() + cleanTrait.slice(1)
    : `known for "${cleanTrait}"`;

  const dramaticTranscript = `Keep your voice down! It's ${firstName}. Someone just saw me by the study safe at eight-oh-four—everyone at this table knows I'm ${traitPhrase}, and if they find that poisoned glass by the bar before dessert, I'm going down for this murder! Delete our texts right now!`;

  // Pick the most dramatic curated ElevenLabs voice matching Gender + Age + Accent
  const voiceMap: Record<string, { id: string; label: string }> = {
    'au:female:young': {
      id: 'HMsHSO9iPieho74ZXn8A',
      label: 'Emma · Dramatic Australian Female (18–29)',
    },
    'au:female:adult': {
      id: 'zMK1eWY5DTw3Jjb8efU8',
      label: 'Emily · Sharp Australian Female (30+)',
    },
    'au:male:young': {
      id: '9TTaZrP6m0Cc554HW1PP',
      label: 'Michael · Intense Australian Male (18–29)',
    },
    'au:male:adult': {
      id: 'UVXT2nskVOynYCONC3Iy',
      label: 'Ryan · Calculating Australian Male (30+)',
    },
    'gb:female:young': {
      id: 'pFZP5JQG7iQjIQuC4Bku',
      label: 'Lily · Dramatic British Female',
    },
    'gb:female:adult': {
      id: 'Xb7hH8MSUJpSbSDYk0k2',
      label: 'Alice · Poised British Female',
    },
    'gb:male:young': {
      id: 'JBFqnCBsd6RMkjVDRZzb',
      label: 'George · Captivating British Male',
    },
    'gb:male:adult': {
      id: 'onwK4e9ZLuTAKqWW03F9',
      label: 'Daniel · Formal British Male',
    },
    'us:female:young': {
      id: 'EXAVITQu4vr4xnSDxMaL',
      label: 'Sarah · Dramatic American Female (18–29)',
    },
    'us:female:adult': {
      id: 'XrExE9yKIg1WjnnlVkGX',
      label: 'Matilda · Sharp American Female (30+)',
    },
    'us:male:young': {
      id: 'TX3LPaxmHKxFdv7VOQHJ',
      label: 'Liam · Intense American Male (18–29)',
    },
    'us:male:adult': {
      id: 'pNInz6obpgDQGcFmaJgB',
      label: 'Adam · Dominant American Male (30+)',
    },
  };

  const ageBucket = isYoung ? 'young' : 'adult';
  const lookupKey = `${regionKey}:${genderKey}:${ageBucket}`;
  const selectedVoice = voiceMap[lookupKey] || voiceMap['au:female:young'];
  const ageLabel = rawAge === 'old' ? '50+' : isYoung ? '18–29' : '30–49';
  const voiceBadge = `${isMale ? 'Masculine' : 'Feminine'} · ${input.accent || 'Australian'} · ${ageLabel}`;
  const fallbackStaticUrl = `/mystery-audio/landing-demo/${genderKey}-${regionKey}.mp3`;

  try {
    const audioBuffer = await synthesizeSpeechLine({
      voiceId: selectedVoice.id,
      text: dramaticTranscript,
      modelId: DEFAULT_ELEVENLABS_MODEL,
      voiceSettings: {
        stability: 0.36,
        similarity_boost: 0.90,
        style: 0.45,
        use_speaker_boost: true,
      },
      previousText: '[panicked, hushed urgent whisper into a phone in a dark hallway after a murder]',
    });

    const base64Audio = Buffer.from(audioBuffer).toString('base64');
    return {
      success: true,
      audioUrl: `data:audio/mpeg;base64,${base64Audio}`,
      transcript: dramaticTranscript,
      voiceName: selectedVoice.label,
      voiceBadge,
    };
  } catch (err: any) {
    console.warn('[generateLandingDemoVoiceClueAction] Falling back to pre-generated dramatic clip:', err?.message);
    return {
      success: true,
      audioUrl: fallbackStaticUrl,
      transcript: dramaticTranscript,
      voiceName: selectedVoice.label,
      voiceBadge,
    };
  }
}

