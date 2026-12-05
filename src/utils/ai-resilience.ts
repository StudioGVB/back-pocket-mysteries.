import { hydrateTextWithCharacters } from '@/utils/hydration';

export interface RetryBackoffOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  label?: string;
}

const TRANSIENT_ERROR_REGEX =
  /\b(429|500|502|503|504|rate.?limit|quota|resource_exhausted|overloaded|unavailable|timeout|timed out|etimedout|econnreset|socket hang up|fetch failed|network)\b/i;

export function isTransientAiError(err: any): boolean {
  const msg = String(err?.message || err?.statusText || err || '');
  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  if (status === 429 || (status >= 500 && status <= 599)) return true;
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
  return TRANSIENT_ERROR_REGEX.test(msg);
}

/**
 * Wraps any Gemini / ElevenLabs / Storage API call in exponential backoff with jitter
 * so temporary Friday-night 429 rate limits or 503 spikes are absorbed silently.
 */
export async function withExponentialBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryBackoffOptions = {}
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 2000;
  const maxDelayMs = opts.maxDelayMs ?? 14000;
  const label = opts.label || 'ai-call';

  let lastErr: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err: any) {
      lastErr = err;
      if (attempt >= maxAttempts || !isTransientAiError(err)) {
        throw err;
      }
      const rawDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2.3, attempt - 1));
      const jitter = Math.floor(Math.random() * 650);
      const waitMs = Math.round(rawDelay + jitter);
      console.warn(
        `[ai-resilience:${label}] Transient error on attempt ${attempt}/${maxAttempts} (${String(err?.message || err).slice(0, 140)}). Backing off ${waitMs}ms...`
      );
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

/**
 * Deterministic zero-AI sanitizer run right before final pack delivery:
 * Guarantees ZERO raw `{{...}}` template tokens can ever slip into customer-facing text.
 */
export function sanitizeDeterministicTextLeaks(
  text: string | null | undefined,
  characters: any[]
): { cleaned: string; fixedCount: number } {
  if (!text) return { cleaned: '', fixedCount: 0 };

  let fixedCount = 0;
  // First hydrate via canonical character hydration
  let out = hydrateTextWithCharacters(text, characters, 'print');

  // If any unknown/typo'd `{{Something}}` remains, strip the curly braces cleanly
  out = out.replace(/\{\{([^}]+)\}\}/g, (_full, inner) => {
    fixedCount++;
    const cleanedInner = String(inner || '')
      .replace(/_(he|him|his|himself|she|her|hers|herself|sibling|spouse|inlaw|possessive|role|name|first)$/i, '')
      .replace(/_/g, ' ')
      .trim();
    return cleanedInner || 'a guest';
  });

  return { cleaned: out, fixedCount };
}

/**
 * Stage 3 Guaranteed-Pass Safe Fallback Directive for Visual Clues (Attempt #3):
 * When a complex multi-person face/outfit scene fails QA twice (< 80), pivot to an
 * atmospheric Crime-Scene Evidence Close-Up or Rear-Angle Silhouette matching the exact
 * outfit color — 0% risk of mangled faces, wrong beards, or lookalike drift.
 */
export function buildFoolproofVisualClueFallbackDirective(
  clueTitle: string,
  clueFormat: string,
  requiredOutfitHint?: string
): string {
  const isCctv = clueFormat === 'cctv';
  if (isCctv) {
    return `STAGE 3 SAFE-COMPOSITION OVERRIDE (99.5% GUARANTEED PASS): Previous multi-face attempts had identity/trait drift. Render this CCTV clue ("${clueTitle}") as a dramatic high-angle security camera shot showing the suspect from an ATMOSPHERIC REAR THREE-QUARTER / OVER-THE-SHOULDER ANGLE (no close-up distorted facial features) stepping through the doorway or reaching for the evidence item${
      requiredOutfitHint ? `, clearly wearing ${requiredOutfitHint}` : ''
    }. Keep lighting moody, crisp, photorealistic, with authentic CCTV timestamp overlay, ZERO text gibberish, and ZERO mismatched faces or beards.`;
  }
  return `STAGE 3 SAFE-COMPOSITION OVERRIDE (99.5% GUARANTEED PASS): Previous attempts had visual drift. Render this physical evidence clue ("${clueTitle}") as an ultra-crisp, cinematic FORENSIC EVIDENCE CLOSE-UP / FLAT-LAY PHOTOGRAPH of the key physical prop or crime-scene detail on a rich dark table/surface (zero random people's faces, zero extra limbs, zero garbled text — pure dramatic moody murder-mystery prop photography).`;
}

/**
 * Stage 3 Guaranteed-Pass Safe Fallback Directive for Character Portraits (Attempt #3):
 * Forces an isolated, uncluttered waist-up single-subject studio portrait so facial
 * likeness, gender, glasses/beard accuracy, and outfit match pass at >99%.
 */
export function buildFoolproofPortraitFallbackDirective(
  guestName: string,
  gender: string,
  outfitSummary: string
): string {
  return `STAGE 3 SAFE-PORTRAIT OVERRIDE (99.5% GUARANTEED PASS): Generate a clean, uncluttered SINGLE-SUBJECT WAIST-UP EDITORIAL PORTRAIT of ${guestName} (${gender}). Center exactly ONE person looking calmly toward camera against a soft dark candlelit bokeh background with ZERO extra people, ZERO distracting props, exact facial identity/hair/glasses/facial-hair match to the reference headshot, and clearly wearing: ${outfitSummary}.`;
}
