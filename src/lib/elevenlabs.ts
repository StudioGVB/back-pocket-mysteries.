export const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

export type ElevenLabsModelId =
  | 'eleven_v3'
  | 'eleven_multilingual_v2'
  | 'eleven_turbo_v2_5';

export const DEFAULT_ELEVENLABS_MODEL: ElevenLabsModelId = 'eleven_multilingual_v2';

export interface ElevenLabsVoiceSettings {
  stability?: number;
  similarity_boost?: number;
  style?: number;
  use_speaker_boost?: boolean;
  speed?: number;
}

export interface SynthesizeSpeechOptions {
  voiceId: string;
  text: string;
  modelId?: ElevenLabsModelId;
  voiceSettings?: ElevenLabsVoiceSettings;
  previousText?: string;
  nextText?: string;
  emotionHint?: string;
  phoneticOverrides?: Record<string, string>;
  expressiveBoost?: boolean;
}

export interface ExtractedSpeechLine {
  cleanSpokenText: string;
  extractedEmotion: string;
  gapAfterMs: number;
}

/**
 * Extracts inline acting cues from [brackets], (parentheses), and *asterisks*
 * and strips ALL non-spoken stage directions so ElevenLabs NEVER reads them aloud.
 * Applies optional phoneticOverrides ONLY to TTS input (never altering the visible transcript).
 */
export function extractEmotionCueAndCleanSpokenText(
  rawText: string,
  options?: {
    emotionHint?: string;
    phoneticOverrides?: Record<string, string>;
  }
): ExtractedSpeechLine {
  const cues: string[] = [];
  if (options?.emotionHint?.trim()) {
    cues.push(options.emotionHint.trim());
  }

  let working = String(rawText || '').trim();

  // Strip leading timestamp like [00:14]
  working = working.replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/g, '');

  // Capture & strip [square bracket] stage directions
  working = working.replace(/\[([^\]]+)\]/g, (_m, inner) => {
    const val = String(inner || '').trim();
    if (val && !/^\d{1,2}:\d{2}/.test(val)) cues.push(val);
    return ' ';
  });

  // Capture & strip (parenthetical) stage directions like (whispers), (slams glass),
  // while preserving phone area codes like (555) and short ALL-CAPS acronyms like (VIP) / (CEO) / (CCTV)
  working = working.replace(/\(([^)]+)\)/g, (fullMatch, inner) => {
    const val = String(inner || '').trim();
    if (!val) return ' ';
    if (/^\d{2,5}$/.test(val)) return fullMatch;
    if (/^[A-Z0-9]{2,5}$/.test(val)) return val;
    cues.push(val);
    return ' ';
  });

  // Capture & strip *asterisk* stage directions like *sighs*, *nervous laugh*
  working = working.replace(/\*([^*]+)\*/g, (_m, inner) => {
    const val = String(inner || '').trim();
    if (val) cues.push(val);
    return ' ';
  });

  // Strip stray curly braces if any raw token accidentally remained
  working = working.replace(/\{\{([^}]+)\}\}/g, '$1');

  // Collapse whitespace
  working = working.replace(/\s+/g, ' ').trim();

  // Apply phonetic pronunciation overrides (word-boundary, case-insensitive) ONLY for TTS synthesis
  if (options?.phoneticOverrides) {
    for (const [original, phonetic] of Object.entries(options.phoneticOverrides)) {
      const origClean = original.trim();
      const phonClean = phonetic.trim();
      if (!origClean || !phonClean || origClean.toLowerCase() === phonClean.toLowerCase()) continue;
      const escaped = origClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      working = working.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), phonClean);
    }
  }

  const combinedCue = cues.join(', ');
  const profile = getVoiceSettingsForEmotion(combinedCue, working);

  return {
    cleanSpokenText: working,
    extractedEmotion: combinedCue,
    gapAfterMs: profile.gapAfterMs,
  };
}

/**
 * Maps an acting/emotion cue + dialogue punctuation into tuned ElevenLabs voice settings & pacing.
 */
export function getVoiceSettingsForEmotion(
  emotionHint?: string,
  spokenText?: string,
  expressiveBoost = false
): {
  voiceSettings: ElevenLabsVoiceSettings;
  gapAfterMs: number;
} {
  const cue = `${emotionHint || ''} ${spokenText || ''}`.toLowerCase();

  let stability = 0.48;
  const similarity_boost = 0.92;
  let style = 0.32;
  let speed = 1.0;
  let gapAfterMs = 300;

  if (/\b(furious|angry|shout|yell|scream|heated|argu|rage|snaps?|explod|livid|fight|shut up)\b|!{2,}/.test(cue)) {
    stability = 0.38;
    style = 0.52;
    speed = 1.05;
    gapAfterMs = 160;
  } else if (/\b(panic|frantic|scared|terrified|breathless|hurry|desperate|trembl|shaking|freaking)\b/.test(cue)) {
    stability = 0.38;
    style = 0.50;
    speed = 1.08;
    gapAfterMs = 175;
  } else if (/\b(whisper|hushed|quiet|shh|secret|low voice|under .* breath|mutter)\b/.test(cue)) {
    stability = 0.46;
    style = 0.42;
    speed = 0.95;
    gapAfterMs = 420;
  } else if (/\b(cry|sob|tear|chok|heartbroken|devastat|grief|plead)\b/.test(cue)) {
    stability = 0.38;
    style = 0.52;
    speed = 0.93;
    gapAfterMs = 480;
  } else if (/\b(sarcas|snark|smug|mock|flirt|teas|scoff|cocky|gossip|bitchy|catty)\b/.test(cue)) {
    stability = 0.42;
    style = 0.48;
    speed = 1.01;
    gapAfterMs = 260;
  } else if (/\b(cold|threat|menac|icy|warning|ominous|calculat|deadpan|sinister|stern)\b/.test(cue)) {
    stability = 0.52;
    style = 0.42;
    speed = 0.96;
    gapAfterMs = 460;
  } else if (/\b(drunk|tipsy|slur|champagne|wasted)\b/.test(cue)) {
    stability = 0.38;
    style = 0.48;
    speed = 0.92;
    gapAfterMs = 380;
  } else if (/\b(nervous|hesitant|awkward|guilty|stammer|defensive|caught)\b|\.\.\./.test(cue)) {
    stability = 0.42;
    style = 0.45;
    speed = 0.98;
    gapAfterMs = 360;
  }

  if (expressiveBoost) {
    stability = Math.max(0.32, Number((stability - 0.06).toFixed(2)));
    style = Math.min(0.72, Number((style + 0.16).toFixed(2)));
  }

  return {
    voiceSettings: {
      stability,
      similarity_boost,
      style,
      use_speaker_boost: true,
      speed,
    },
    gapAfterMs,
  };
}

/**
 * Validates and returns the server-side ElevenLabs API key.
 */
export function getElevenLabsApiKey(): string {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Missing ELEVENLABS_API_KEY environment variable. Add ELEVENLABS_API_KEY to .env.local and restart the dev server.'
    );
  }
  return apiKey;
}

/**
 * Calls the ElevenLabs Text-to-Speech API for a single dialogue line and returns the MP3 ArrayBuffer.
 * Strips ALL stage directions ([brackets], (parentheses), *asterisks*) so they are NEVER spoken aloud,
 * translates emotional acting cues into dynamic stability/style/speed settings, and preserves regional accents.
 */
export async function synthesizeSpeechLine({
  voiceId,
  text,
  modelId = DEFAULT_ELEVENLABS_MODEL,
  voiceSettings,
  previousText,
  nextText,
  emotionHint,
  phoneticOverrides,
  expressiveBoost = false,
}: SynthesizeSpeechOptions): Promise<ArrayBuffer> {
  const apiKey = getElevenLabsApiKey();
  const rawText = text.trim();

  if (!rawText) {
    throw new Error('Cannot synthesize empty dialogue line.');
  }

  const isV3 = modelId === 'eleven_v3';
  const extracted = extractEmotionCueAndCleanSpokenText(rawText, {
    emotionHint,
    phoneticOverrides,
  });
  const cleanText = extracted.cleanSpokenText;

  if (!cleanText) {
    throw new Error('Dialogue line contained only stage directions with no spoken words.');
  }

  // For eleven_v3, optionally prepend a single concise vocal cue tag (never physical sound effects)
  const v3VocalCue =
    isV3 && extracted.extractedEmotion
      ? extracted.extractedEmotion
          .split(',')[0]
          .trim()
          .replace(/[^a-zA-Z\s-]/g, '')
          .trim()
      : '';
  const isPureVocalCue =
    Boolean(v3VocalCue) &&
    /\b(whisper|whispers|whispering|panicked|frantic|angry|furious|sighs|crying|sobbing|sarcastic|nervous|cold|hushed|tense|laughing|scoffing|shouting)\b/i.test(
      v3VocalCue
    );
  const finalTtsText = isV3 && isPureVocalCue ? `[${v3VocalCue.toLowerCase()}] ${cleanText}` : cleanText;

  const emotionPreset = getVoiceSettingsForEmotion(
    extracted.extractedEmotion,
    cleanText,
    expressiveBoost
  ).voiceSettings;

  const url = `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;

  const resolvedSettings: Record<string, any> = isV3
    ? {
        // ElevenLabs v3 expects discrete stability (0.0 Creative / 0.5 Natural / 1.0 Robust)
        // and style=0 so inline [emotion] vocal cues drive acting without drifting AU/GB accents to en-US.
        stability: voiceSettings?.stability ?? 0.5,
        similarity_boost: voiceSettings?.similarity_boost ?? 0.96,
        style: voiceSettings?.style ?? 0.0,
        use_speaker_boost: voiceSettings?.use_speaker_boost ?? true,
      }
    : {
        stability: voiceSettings?.stability ?? emotionPreset.stability ?? 0.44,
        similarity_boost: voiceSettings?.similarity_boost ?? emotionPreset.similarity_boost ?? 0.88,
        style: voiceSettings?.style ?? emotionPreset.style ?? 0.38,
        use_speaker_boost: voiceSettings?.use_speaker_boost ?? true,
      };
  if (typeof (voiceSettings?.speed ?? emotionPreset.speed) === 'number' && !isV3) {
    const spd = voiceSettings?.speed ?? emotionPreset.speed ?? 1.0;
    if (spd >= 0.7 && spd <= 1.2 && spd !== 1.0) {
      resolvedSettings.speed = spd;
    }
  }

  const payload: Record<string, any> = {
    text: finalTtsText,
    model_id: modelId,
    voice_settings: resolvedSettings,
  };

  // Feed clean prose context (with emotion cue in previous_text for v2 prosody continuity!)
  if (!isV3) {
    const cleanPrev = previousText
      ? extractEmotionCueAndCleanSpokenText(previousText).cleanSpokenText
      : '';
    const cleanNext = nextText
      ? extractEmotionCueAndCleanSpokenText(nextText).cleanSpokenText
      : '';
    if (cleanPrev) payload.previous_text = cleanPrev;
    if (cleanNext) payload.next_text = cleanNext;
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    // On final retry attempt, automatically fail over to eleven_turbo_v2_5 if the primary model had transient 429/5xx issues
    const activePayload =
      attempt === 3 && payload.model_id !== 'eleven_turbo_v2_5'
        ? { ...payload, model_id: 'eleven_turbo_v2_5' }
        : payload;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify(activePayload),
      });
    } catch (netErr: any) {
      lastError = new Error(`ElevenLabs network error: ${netErr?.message || netErr}`);
      if (attempt < 3) {
        const waitMs = Math.round(1800 * Math.pow(2.1, attempt) + Math.random() * 500);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      throw lastError;
    }

    if (response.ok) {
      return await response.arrayBuffer();
    }

    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      const waitMs = Math.round(1800 * Math.pow(2.1, attempt) + Math.random() * 500);
      console.warn(
        `[elevenlabs] HTTP ${response.status} on attempt ${attempt + 1}/4 (model=${activePayload.model_id}). Backing off ${waitMs}ms...`
      );
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    let detail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      detail =
        errJson?.detail?.message ||
        errJson?.detail ||
        errJson?.error ||
        JSON.stringify(errJson);
    } catch {
      try {
        detail = await response.text();
      } catch {
        // ignore
      }
    }

    if (response.status === 403 || response.status === 404) {
      const { VOICE_PROFILES } = await import('@/lib/voices');
      const requestedProfile = VOICE_PROFILES[voiceId];
      const fallbackByRegionAndGender: Record<string, string> = {
        'en-AU:female': 'VyyyOgRmsqOzaZXnKWnI',
        'en-AU:male': 'IKne3meq5aSn9XLyUdCD',
        'en-GB:female': 'pFZP5JQG7iQjIQuC4Bku',
        'en-GB:male': 'JBFqnCBsd6RMkjVDRZzb',
        'en-US:female': 'EXAVITQu4vr4xnSDxMaL',
        'en-US:male': 'iP95p4xoKVk53GoZ742B',
      };
      const fallbackKey = `${requestedProfile?.accent || 'en-AU'}:${
        requestedProfile?.gender === 'male' ? 'male' : 'female'
      }`;
      const fallbackVoiceId =
        fallbackByRegionAndGender[fallbackKey] || 'VyyyOgRmsqOzaZXnKWnI';

      if (voiceId !== fallbackVoiceId) {
        console.warn(
          `[ElevenLabs] Voice ${voiceId} returned ${response.status}; retrying with accent-matched voice ${fallbackVoiceId}`
        );
        return synthesizeSpeechLine({
          voiceId: fallbackVoiceId,
          text,
          modelId,
          voiceSettings,
          previousText,
          nextText,
          emotionHint,
          phoneticOverrides,
          expressiveBoost,
        });
      }
    }

    lastError = new Error(`ElevenLabs TTS failed (${response.status}): ${detail}`);
    break;
  }

  throw lastError || new Error('ElevenLabs TTS request failed.');
}

/**
 * Strips leading ID3v2 tags, initial Xing/Info VBR/CBR header frames, and trailing ID3v1 tags
 * from an MP3 buffer so multiple segments can be concatenated seamlessly with accurate HTML5 duration.
 */
export function stripMp3MetadataFrames(buffer: Buffer): Buffer {
  let offset = 0;
  let end = buffer.length;

  // 1. Strip leading ID3v2 tag ("ID3")
  if (
    end >= 10 &&
    buffer[0] === 0x49 && // 'I'
    buffer[1] === 0x44 && // 'D'
    buffer[2] === 0x33    // '3'
  ) {
    const flags = buffer[5];
    const footerSize = flags & 0x10 ? 10 : 0;
    const tagSize =
      ((buffer[6] & 0x7f) << 21) |
      ((buffer[7] & 0x7f) << 14) |
      ((buffer[8] & 0x7f) << 7) |
      (buffer[9] & 0x7f);
    const totalId3 = 10 + tagSize + footerSize;
    if (totalId3 < end) {
      offset = totalId3;
    }
  }

  // 2. Strip trailing ID3v1 tag ("TAG" in last 128 bytes)
  if (
    end - offset >= 128 &&
    buffer[end - 128] === 0x54 && // 'T'
    buffer[end - 127] === 0x41 && // 'A'
    buffer[end - 126] === 0x47    // 'G'
  ) {
    end -= 128;
  }

  // 3. Check if the first MPEG frame is a Xing / Info header frame (which would lock duration to only segment 1)
  if (end - offset >= 4 && buffer[offset] === 0xff && (buffer[offset + 1] & 0xe0) === 0xe0) {
    const padding = (buffer[offset + 2] >> 1) & 0x01;
    // Standard 44.1kHz 128kbps MPEG-1 Layer III frame is 417 + padding bytes
    const firstFrameLen = Math.min(end - offset, 417 + padding);
    const firstFrameSlice = buffer.subarray(offset, offset + firstFrameLen);
    if (
      firstFrameSlice.includes(Buffer.from('Info')) ||
      firstFrameSlice.includes(Buffer.from('Xing'))
    ) {
      offset += firstFrameLen;
    }
  }

  return buffer.subarray(offset, end);
}

/**
 * Generates a silent MPEG-1 Layer III (44.1kHz, 128kbps) buffer of the specified duration in ms.
 * Each frame is 417 bytes and spans ~26.122ms (1152 samples at 44,100Hz).
 */
export function createSilentMp3Buffer(durationMs = 350): Buffer {
  const frameDurationMs = (1152 / 44100) * 1000; // ~26.12245 ms
  const frameCount = Math.max(1, Math.round(durationMs / frameDurationMs));
  const frameSize = 417; // floor((144 * 128000) / 44100)

  const singleSilentFrame = Buffer.alloc(frameSize, 0x00);
  // MPEG-1 Layer 3, 128kbps, 44.1kHz, Joint Stereo/Mono silent frame header
  singleSilentFrame[0] = 0xff;
  singleSilentFrame[1] = 0xfb;
  singleSilentFrame[2] = 0x90;
  singleSilentFrame[3] = 0xc4;

  const frames: Buffer[] = [];
  for (let i = 0; i < frameCount; i++) {
    frames.push(singleSilentFrame);
  }
  return Buffer.concat(frames);
}

/**
 * Concatenates an array of raw MP3 ArrayBuffers sequentially, inserting a fixed silent gap between turns.
 */
export function concatenateMp3Buffers(
  lineBuffers: ArrayBuffer[],
  gapDurationMs = 350
): Buffer {
  return concatenateMp3BuffersWithGaps(
    lineBuffers.map((buffer) => ({ buffer, gapAfterMs: gapDurationMs }))
  );
}

/**
 * Concatenates MP3 segments with dynamic per-line silent pauses (e.g. 160ms for heated interruptions, 480ms for tense beats).
 */
export function concatenateMp3BuffersWithGaps(
  segments: Array<{ buffer: ArrayBuffer; gapAfterMs?: number }>
): Buffer {
  if (segments.length === 0) {
    return Buffer.alloc(0);
  }

  const chunks: Buffer[] = [];

  segments.forEach((seg, idx) => {
    const raw = Buffer.from(seg.buffer);
    const cleaned = stripMp3MetadataFrames(raw);
    if (cleaned.length > 0) {
      chunks.push(cleaned);
      const isLast = idx === segments.length - 1;
      const gapMs = seg.gapAfterMs ?? 320;
      if (!isLast && gapMs > 0) {
        chunks.push(createSilentMp3Buffer(gapMs));
      }
    } else if (raw.length > 0 && idx === 0) {
      chunks.push(raw);
    }
  });

  return Buffer.concat(chunks);
}
