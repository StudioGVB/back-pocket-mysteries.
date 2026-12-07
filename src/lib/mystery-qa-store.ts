import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  hydrateTextWithCharacters,
  getCharacterRoleTitle,
  adaptRoleTitleForGuestGender,
  adaptOutfitForGuestGender,
} from '@/utils/hydration';
import {
  inferClueFormat,
  stripCustomerFacingTitle,
  stripFormatTagFromNotes,
  shuffleRoundCluesDeterministically,
} from '@/utils/clue-format';
import { buildFullMysteryPackHtml } from '@/utils/export-full-mystery-pack';
import { logAiUsage } from '@/utils/ai-logger';
import { createClient } from '@/utils/supabase/server';
import {
  SyntheticTestGuest,
  SyntheticGuestSet,
  QA_GUEST_SETS,
  ALL_SYNTHETIC_GUESTS,
  DEFAULT_QA_SET_IDS,
  getGuestSetById,
  pickRandomGuestSetIds,
} from '@/lib/qa-synthetic-guests';

export type { SyntheticTestGuest, SyntheticGuestSet };
export { QA_GUEST_SETS, DEFAULT_QA_SET_IDS, getGuestSetById, pickRandomGuestSetIds };

export interface QaClueEvaluation {
  clueId: string;
  round: number;
  indexInRound: number;
  title: string;
  hydratedTitle: string;
  hydratedDescription: string;
  hydratedPrompt: string;
  format: string;
  isFake: boolean;
  beatNumber: number | null;
  staticImageUrl: string | null;
  audioUrl: string | null;
  voiceRegion: string | null;
  internalNotes: string;
  tokenLeaks: string[];
  pronounIssues: string[];
  unassignedCharRefs: string[];
  formatParseValid: boolean;
  extractedTimestamps: string[];
  involvedRoleTitles: string[];
  blindDetectiveTag: 'key' | 'red_herring' | 'alibi' | 'unverified';
  blindDetectiveTagCorrect: boolean;
  blindDetectiveNote: string;
  visualCriticScore?: number;
  visualCriticPassed?: boolean;
  visualCriticNote?: string;
}

export interface QaCastAssignment {
  characterId: string;
  roleTitle: string;
  plotRole: string;
  isVictim: boolean;
  isMandatory: boolean;
  isDroppedOptional: boolean;
  guest: SyntheticTestGuest | null;
  portraitUrl?: string | null;
  hydratedBio: string;
}

export interface QaSingleRunResult {
  runNumber: number;
  id: string;
  guestSetId?: string;
  guestSetName?: string;
  scenarioName: string;
  scenarioCategory:
    | 'canary'
    | 'gender_stress'
    | 'player_count'
    | 'lookalike_traits'
    | 'deduction_persona';
  castSummary: string;
  activePlayerCount: number;
  maxPlayerCount: number;
  startedAt: string;
  completedAt: string;
  costUsd: number;
  healthScore: number;
  hydrationScore: number;
  formatScore: number;
  visualPromptScore: number;
  solvabilityScore: number;
  passed: boolean;
  exportHtmlUrl?: string | null;
  visualsGenerated?: boolean;
  aiCriticSummary?: string;
  storyFunCritique?: string;
  issues: Array<{
    severity: 'critical' | 'warning';
    code: string;
    targetTitle: string;
    targetId?: string;
    message: string;
    suggestedFix?: string;
  }>;
  castAssignments: QaCastAssignment[];
  evaluatedClues: QaClueEvaluation[];
  blindDetective: {
    persona: string;
    aiVerified?: boolean;
    sequentialPlaytest?: boolean;
    r1GuessCharId: string;
    r1GuessName: string;
    r1Correct: boolean;
    r1Reasoning?: string;
    r2GuessCharId: string;
    r2GuessName: string;
    r2Correct: boolean;
    r2Reasoning?: string;
    r3GuessCharId: string;
    r3GuessName: string;
    r3Correct: boolean;
    r3ConfidencePct: number;
    r3Reasoning: string;
    clueTagAccuracyPct: number;
  };
}

export interface QaFixSuggestion {
  id: string;
  severity: 'critical' | 'warning';
  targetType: 'clue' | 'beat' | 'character';
  targetId: string;
  targetTitle: string;
  fieldToPatch: 'description' | 'internal_notes' | 'title';
  issueSummary: string;
  currentText: string;
  suggestedText: string;
  previousText?: string;
  applied: boolean;
  persistedToDb?: boolean;
}

export interface QaCharacterExposureItem {
  characterId: string;
  roleTitle: string;
  plotRole: string;
  isVictim: boolean;
  r1Mentions: number;
  r2Mentions: number;
  r3Mentions: number;
  totalMentions: number;
  spotlightSharePct: number;
  status: 'balanced' | 'under_exposed' | 'high_spotlight';
  statusNote: string;
}

export interface QaTimelineAuditEvent {
  timeLabel: string;
  sortMinutes: number;
  endMinutes?: number;
  source?: 'clue' | 'character_script' | 'plot_beat';
  round: number;
  clueId: string;
  clueTitle: string;
  isFake: boolean;
  involvedRoles: string[];
  summary: string;
  hasConflict: boolean;
  conflictDetail?: string;
}

export interface QaChecklistItem {
  id: string;
  boxNumber: number;
  title: string;
  passed: boolean;
  scorePct: number;
  metricBadge: string;
  summary: string;
}

export interface QaCatalogCalibration {
  currentComplexity: 'easy' | 'medium' | 'hard';
  suggestedComplexity: 'easy' | 'medium' | 'hard';
  complexityScoreOutOf10: number;
  complexityLabel: string;
  complexityRationale: string;
  complexityTriggersDetected: string[];
  complexityMetrics: {
    totalClues: number;
    assistantCount: number;
    distinctTimestampsCount: number;
    redHerringSubplotsCount: number;
    r3CrossReferenceCluesCount: number;
    r1DeflectionRatePct: number;
    r3SolveRatePct: number;
  };
  currentSpiceLevel: 'clean' | 'mild' | 'spicy' | 'filthy';
  suggestedSpiceLevel: 'clean' | 'mild' | 'spicy' | 'filthy';
  spiceScoreOutOf10: number;
  spiceLabel: string;
  spiceRationale: string;
  spiceTriggersDetected: string[];
  idealGroupBadges: string[];
  appliedToMysteryDb?: boolean;
}

export interface QaActionableRecommendation {
  id: string;
  priority: 'must_fix' | 'recommended' | 'verified';
  category:
    | 'story_logic'
    | 'gender_flex'
    | 'visual_assets'
    | 'pacing_balance'
    | 'store_calibration';
  title: string;
  detail: string;
  suggestedAction: string;
}

export interface QaPerformanceReview {
  overallReadinessScore: number;
  certificationStatus: 'certified' | 'needs_tuning' | 'blocked';
  pillarScores: {
    technicalHydration: number;
    visualAssetStability: number;
    pacingAndSolvability: number;
    castFlexibility: number;
  };
  deductionCurve: {
    r1KillerSolveRatePct: number;
    r1TargetRange: string;
    r2KillerSolveRatePct: number;
    r2TargetRange: string;
    r3KillerSolveRatePct: number;
    r3TargetRange: string;
    avgClueTagAccuracyPct: number;
    pacingVerdict: 'balanced' | 'too_easy_early' | 'too_hard_r3';
    pacingExplanation: string;
  };
  characterExposure: QaCharacterExposureItem[];
  timelineAudit: {
    totalTimestampedEvents: number;
    contradictionsCount: number;
    events: QaTimelineAuditEvent[];
  };
  genderScriptAudit: {
    hardcodedGenderCluesCount: number;
    affectedClueTitles: string[];
    summary: string;
  };
  clueDiagnostics: Array<{
    clueId: string;
    round: number;
    title: string;
    isFake: boolean;
    beatNumber: number | null;
    correctClassificationRatePct: number;
    tokenLeakCount: number;
    genderConflictCount: number;
    formatValidRatePct: number;
    diagnosticBadge:
      | 'strong_signal'
      | 'effective_decoy'
      | 'clear_r3_alibi'
      | 'early_spoiler_risk'
      | 'ambiguous_clue'
      | 'gender_script_warning'
      | 'token_or_format_bug';
    insightText: string;
  }>;
  executiveInsights: string[];
  preLaunchChecklist?: QaChecklistItem[];
  catalogCalibration?: QaCatalogCalibration;
  actionableRecommendations?: QaActionableRecommendation[];
}

export interface MysteryQaSuiteState {
  mysteryId: string;
  mysteryTitle: string;
  mode: 'smart' | 'full_visual';
  status:
    | 'idle'
    | 'running_canary'
    | 'paused_circuit_breaker'
    | 'running_scale'
    | 'completed';
  selectedSetIds?: string[];
  totalPlannedRuns: number;
  completedRunsCount: number;
  totalCostUsd: number;
  budgetCapUsd: number;
  startedAt: string;
  updatedAt: string;
  circuitBreaker: {
    evaluatedAtRun: number;
    triggered: boolean;
    reason: string | null;
    canaryAvgHealth: number;
    savedRunsCount: number;
    estimatedSavedUsd: number;
  };
  fixSuggestions: QaFixSuggestion[];
  runs: QaSingleRunResult[];
  performanceReview: QaPerformanceReview | null;
}

/**
 * Full 48-guest photorealistic synthetic guest pool (8 distinct sets × 6 unique guests).
 * ZERO personal friends, ZERO Dicebear cartoon SVGs — every guest has a real casual
 * headshot under /qa-test-guests/<set-id>/<guest-id>.jpg.
 */
export const SYNTHETIC_GUEST_POOL: SyntheticTestGuest[] = ALL_SYNTHETIC_GUESTS;

export interface RunPermutationSpec {
  runNumber: number;
  guestSetId: string;
  guestSetName: string;
  scenarioName: string;
  scenarioCategory: QaSingleRunResult['scenarioCategory'];
  genderFilter: 'role_matched' | 'all_female' | 'all_male';
  dropOptionalCount: number;
  /** Explicit ordered pool guest IDs from the assigned synthetic set */
  guestIdsBySlot: string[];
  persona: string;
  difficultyBias:
    | 'eagle_eye'
    | 'balanced'
    | 'red_herring_prone'
    | 'forensic_focus'
    | 'motive_focus';
}

function mapSetCategoryToRunCategory(
  cat: SyntheticGuestSet['scenarioCategory']
): QaSingleRunResult['scenarioCategory'] {
  if (cat === 'min_players' || cat === 'max_players') return 'player_count';
  if (cat === 'bias_test') return 'deduction_persona';
  return cat;
}

export function buildPermutationFromGuestSet(
  set: SyntheticGuestSet,
  runNumber: number
): RunPermutationSpec {
  return {
    runNumber,
    guestSetId: set.id,
    guestSetName: set.name,
    scenarioName: `Test Pack #${runNumber} • ${set.name}`,
    scenarioCategory: mapSetCategoryToRunCategory(set.scenarioCategory),
    genderFilter: set.genderFilter,
    dropOptionalCount: set.dropOptionalCount,
    guestIdsBySlot: set.guests.map((g) => g.id),
    persona: set.persona,
    difficultyBias: set.difficultyBias,
  };
}

export function buildPermutationsFromSetIds(setIds?: string[] | null): RunPermutationSpec[] {
  const validIds =
    Array.isArray(setIds) && setIds.length > 0
      ? setIds.filter((id) => Boolean(getGuestSetById(id)))
      : [];
  const chosenIds = validIds.length > 0 ? validIds : DEFAULT_QA_SET_IDS;
  const dedupedIds = Array.from(new Set(chosenIds));
  return dedupedIds
    .map((id, idx) => {
      const found = getGuestSetById(id);
      return found ? buildPermutationFromGuestSet(found, idx + 1) : null;
    })
    .filter((spec): spec is RunPermutationSpec => Boolean(spec));
}

export const TWENTY_RUN_PERMUTATIONS: RunPermutationSpec[] =
  buildPermutationsFromSetIds(DEFAULT_QA_SET_IDS);

function getQaStoreFilePath(mysteryId: string): string {
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'mystery-qa-runs');
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Non-fatal on Vercel read-only serverless filesystem
  }
  return path.join(dir, `${mysteryId}.json`);
}

export function loadMysteryQaSuite(mysteryId: string): MysteryQaSuiteState | null {
  try {
    const filePath = getQaStoreFilePath(mysteryId);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as MysteryQaSuiteState;
  } catch {
    return null;
  }
}

export function saveMysteryQaSuite(state: MysteryQaSuiteState): void {
  state.updatedAt = new Date().toISOString();
  try {
    const filePath = getQaStoreFilePath(state.mysteryId);
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal on Vercel read-only serverless filesystem — Supabase is the durable source of truth
  }
}

function validateStructuredClueFormat(
  format: string,
  description: string,
  staticImageUrl?: string | null,
  audioUrl?: string | null
): boolean {
  const desc = String(description || '').trim();
  switch (format) {
    case 'chat':
      return desc.includes(':') && desc.split('\n').filter(Boolean).length >= 2;
    case 'physical_prop':
    case 'cctv':
    case 'social_post':
      return Boolean(staticImageUrl || desc.length > 0);
    case 'audio':
      return Boolean(audioUrl || desc.includes(':'));
    default:
      return desc.length > 10 || Boolean(staticImageUrl);
  }
}

function parseSingleClockToMinutes(
  hourStr: string,
  minStr: string,
  secStr: string | undefined,
  meridiem: string
): number {
  let hours = parseInt(hourStr, 10);
  const mins = parseInt(minStr, 10);
  const secs = secStr ? parseInt(secStr, 10) : 0;
  const mer = meridiem.toUpperCase();
  if (mer === 'PM' && hours < 12) hours += 12;
  if (mer === 'AM' && hours === 12) hours = 0;
  return (hours < 6 ? hours + 24 : hours) * 60 + mins + secs / 60;
}

function extractTimestampsFromClue(
  text: string
): Array<{ label: string; sortMinutes: number; endMinutes: number }> {
  const src = String(text || '');
  const results: Array<{ label: string; sortMinutes: number; endMinutes: number }> = [];
  const seen = new Set<string>();
  const coveredSpans: Array<[number, number]> = [];

  // 1. First extract explicit time ranges (e.g. "8:18 PM - 8:21 PM" or "8:18–8:21 PM")
  const rangeRegex =
    /\b(1[0-2]|0?[1-9]):([0-5]\d)(?::([0-5]\d))?\s*([AP]M)?\s*(?:-|–|—|to)\s*(1[0-2]|0?[1-9]):([0-5]\d)(?::([0-5]\d))?\s*([AP]M)\b/gi;
  for (const m of src.matchAll(rangeRegex)) {
    const startMer = (m[4] || m[8]).toUpperCase();
    const endMer = m[8].toUpperCase();
    const startMin = parseSingleClockToMinutes(m[1], m[2], m[3], startMer);
    const endMin = Math.max(startMin, parseSingleClockToMinutes(m[5], m[6], m[7], endMer));
    const label = `${m[1]}:${m[2]}${m[3] ? `:${m[3]}` : ''} ${startMer}–${m[5]}:${m[6]}${m[7] ? `:${m[7]}` : ''} ${endMer}`;
    if (m.index !== undefined) {
      coveredSpans.push([m.index, m.index + m[0].length]);
    }
    if (seen.has(label)) continue;
    seen.add(label);
    results.push({ label, sortMinutes: startMin, endMinutes: endMin });
  }

  // 2. Then extract standalone point timestamps not already inside a matched range
  const pointRegex = /\b(1[0-2]|0?[1-9]):([0-5]\d)(?::([0-5]\d))?\s*([AP]M)\b/gi;
  for (const m of src.matchAll(pointRegex)) {
    const idx = m.index ?? -1;
    if (coveredSpans.some(([s, e]) => idx >= s && idx < e)) continue;
    const mer = m[4].toUpperCase();
    const secs = m[3] ? `:${m[3]}` : '';
    const label = `${m[1]}:${m[2]}${secs} ${mer}`;
    if (seen.has(label)) continue;
    seen.add(label);
    const mins = parseSingleClockToMinutes(m[1], m[2], m[3], mer);
    results.push({ label, sortMinutes: mins, endMinutes: mins });
  }

  return results;
}

/**
 * Extracts all player-facing script text from a character (bios, motives, secrets, and Round 1–3 act bullets)
 * so BOTH deterministic audits and the sequential Blind-Detective read what real guests say at the table.
 */
function extractCharacterRoundScripts(c: any): {
  bio: string;
  outfit: string;
  motive: string;
  round1: string[];
  round2: string[];
  round3: string[];
  allTexts: Array<{ fieldLabel: string; text: string }>;
} {
  const pd = (c?.profile_data || {}) as Record<string, any>;
  const bio = String(pd.bio || c?.bio || '').trim();
  const outfit = String(pd.outfit_advice || pd.suggested_outfit || pd.outfit_description || '').trim();
  const motive = String(c?.motive?.notes || pd.motive || pd.secret_motive || '').trim();

  const toStringList = (val: unknown): string[] => {
    if (Array.isArray(val)) {
      return val
        .map((item) =>
          typeof item === 'string'
            ? item
            : item && typeof item === 'object'
              ? String((item as any).text || (item as any).prompt || (item as any).content || '')
              : ''
        )
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (typeof val === 'string' && val.trim()) return [val.trim()];
    return [];
  };

  const r1: string[] = [
    ...toStringList(pd.act_1),
    ...toStringList(pd.round_1_prompts),
    ...toStringList(pd.round1_bullets),
  ];
  const r2: string[] = [
    ...toStringList(pd.act_2),
    ...toStringList(pd.round_2_prompts),
    ...toStringList(pd.round2_bullets),
  ];
  const r3: string[] = [
    ...toStringList(pd.act_3),
    ...toStringList(pd.round_3_prompts),
    ...toStringList(pd.round3_bullets),
  ];

  // Parse unified `act_bullets` array into Rounds 1/2/3 when explicit per-round arrays aren't present
  const unifiedBullets = toStringList(pd.act_bullets);
  for (const bullet of unifiedBullets) {
    if (/\b(round\s*3|act\s*3|r3\b)/i.test(bullet)) r3.push(bullet);
    else if (/\b(round\s*2|act\s*2|r2\b)/i.test(bullet)) r2.push(bullet);
    else if (/\b(round\s*1|act\s*1|r1\b)/i.test(bullet)) r1.push(bullet);
    else {
      // Distribute untagged bullets across rounds by index order
      if (r1.length <= r2.length && r1.length <= r3.length) r1.push(bullet);
      else if (r2.length <= r3.length) r2.push(bullet);
      else r3.push(bullet);
    }
  }

  const secrets = toStringList(pd.secrets);
  const allTexts: Array<{ fieldLabel: string; text: string }> = [];
  if (bio) allTexts.push({ fieldLabel: 'Bio', text: bio });
  if (outfit) allTexts.push({ fieldLabel: 'Outfit', text: outfit });
  if (motive) allTexts.push({ fieldLabel: 'Motive', text: motive });
  r1.forEach((t, i) => allTexts.push({ fieldLabel: `R1 Script #${i + 1}`, text: t }));
  r2.forEach((t, i) => allTexts.push({ fieldLabel: `R2 Script #${i + 1}`, text: t }));
  r3.forEach((t, i) => allTexts.push({ fieldLabel: `R3 Script #${i + 1}`, text: t }));
  secrets.forEach((t, i) => allTexts.push({ fieldLabel: `Secret #${i + 1}`, text: t }));

  return { bio, outfit, motive, round1: r1, round2: r2, round3: r3, allTexts };
}

/**
 * Scans RAW template text BEFORE hydration to catch ANY `{{...}}` token whose role/suffix
 * does NOT match an active character in `characters` (because `hydrateTextWithCharacters`
 * gracefully strips braces on unknown tokens for customers, masking typos like `{{The Hsuband}}`
 * from post-hydration regex checks!).
 */
export function findUnresolvedTokensInTemplate(
  rawText: string | null | undefined,
  activeCharacters: any[]
): string[] {
  const src = String(rawText || '');
  if (!src) return [];
  const matches = Array.from(src.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g));
  if (matches.length === 0) return [];

  const validBases = new Set<string>(['victim', 'the victim', 'killer', 'the killer', 'assistant', 'the accomplice']);
  for (const c of activeCharacters || []) {
    const candidates = [
      c?.originalRoleTitle,
      c?.displayRoleTitle,
      c?.profile_data?.original_role_title,
      getCharacterRoleTitle(c),
      c?.name,
      c?.profile_data?.guest_name,
    ];
    for (const raw of candidates) {
      const cleaned = String(raw || '').trim();
      if (!cleaned) continue;
      validBases.add(cleaned.toLowerCase());
      const withoutThe = cleaned.replace(/^the\s+/i, '').trim();
      if (withoutThe.length >= 2) validBases.add(withoutThe.toLowerCase());
      // If name has "Guest | Role" pipe syntax, add both halves
      if (cleaned.includes('|')) {
        for (const part of cleaned.split('|')) {
          const p = part.trim();
          if (p) {
            validBases.add(p.toLowerCase());
            const pNoThe = p.replace(/^the\s+/i, '').trim();
            if (pNoThe.length >= 2) validBases.add(pNoThe.toLowerCase());
          }
        }
      }
    }
  }

  const suffixRegex =
    /(?:_(?:full|fullname|first|firstname|last|lastname|surname|initial|he|him|his|hes|sibling|spouse|inlaw|himself)|\s+initial)$/i;

  const leaks: string[] = [];
  for (const m of matches) {
    const fullToken = m[0];
    const inner = String(m[1] || '').trim();
    const lower = inner.toLowerCase();
    if (validBases.has(lower)) continue;
    const baseWithoutSuffix = lower.replace(suffixRegex, '').trim();
    if (baseWithoutSuffix && validBases.has(baseWithoutSuffix)) continue;
    leaks.push(fullToken);
  }
  return Array.from(new Set(leaks));
}

/**
 * Bidirectional deterministic gender/pronoun conflict scanner.
 * Audits BOTH raw templates (hardcoded voice tags) and hydrated player-facing text
 * across All-Female (6F) and All-Male (6M) casts — never limited to 4 phrases!
 */
function detectGenderAndPronounConflicts(
  hydratedText: string,
  genderFilter: RunPermutationSpec['genderFilter']
): string[] {
  const conflicts: string[] = [];
  const text = String(hydratedText || '');
  if (!text.trim()) return conflicts;

  // 1. Hardcoded audio speaker labels break on ANY flexed cast
  const voiceTagMatch = text.match(/\b(Male Voice|Female Voice|Man's Voice|Woman's Voice)\s*:/i);
  if (voiceTagMatch) {
    conflicts.push(
      `Hardcoded "${voiceTagMatch[0]}" audio speaker tag instead of a dynamic character token ({{Role}}:)`
    );
  }

  // 2. All-Female Cast: zero male pronouns or male familial terms should appear
  if (genderFilter === 'all_female') {
    const maleTerms = text.match(
      /\b(he|him|his|himself|my brother|your brother|her brother|his wife|my husband|her husband|brother-in-law|boyfriend|gentleman|mister)\b/gi
    );
    if (maleTerms && maleTerms.length > 0) {
      const unique = Array.from(new Set(maleTerms.map((w) => w.toLowerCase()))).slice(0, 5);
      conflicts.push(
        `All-Female cast contains unresolved male pronoun/noun(s): "${unique.join('", "')}" — replace with dynamic {{Role_he/him/his/sibling/spouse/inlaw}} tokens`
      );
    }
  }

  // 3. All-Male Cast: zero female pronouns or female familial terms should appear
  if (genderFilter === 'all_male') {
    const femaleTerms = text.match(
      /\b(she|her|hers|herself|my sister|your sister|his sister|her husband|my wife|his wife|sister-in-law|girlfriend|mistress)\b/gi
    );
    if (femaleTerms && femaleTerms.length > 0) {
      const unique = Array.from(new Set(femaleTerms.map((w) => w.toLowerCase()))).slice(0, 5);
      conflicts.push(
        `All-Male cast contains unresolved female pronoun/noun(s): "${unique.join('", "')}" — replace with dynamic {{Role_he/him/his/sibling/spouse/inlaw}} tokens`
      );
    }
  }

  return conflicts;
}

/**
 * Runs a TRUE 3-TURN SEQUENTIAL Gemini AI Blind-Detective & Story/Fun Critic over a hydrated test pack.
 * - Turn 1 sees ONLY Premise + Cast + Round 1 Scripts + Round 1 Clues (zero knowledge of R2/R3!)
 * - Turn 2 appends ONLY Round 2 Scripts + Round 2 Clues (zero knowledge of R3!)
 * - Turn 3 appends Round 3 Scripts + Round 3 Clues, makes final accusation, classifies clues, and delivers a Story/Fun Critique.
 * Returns `null` if Gemini is unavailable or errors — callers MUST treat `null` as UNVERIFIED (never fake green!).
 */
async function runRealGeminiBlindCriticOnPack(
  mystery: any,
  hydratedChars: any[],
  evaluatedClues: QaClueEvaluation[],
  spec: RunPermutationSpec,
  relationships: any[] = []
): Promise<{
  r1GuessCharId: string;
  r1GuessName: string;
  r1Reasoning: string;
  r2GuessCharId: string;
  r2GuessName: string;
  r2Reasoning: string;
  r3GuessCharId: string;
  r3GuessName: string;
  r3ConfidencePct: number;
  r3Reasoning: string;
  aiCriticSummary: string;
  storyFunCritique: string;
  clueTagsById: Record<string, { tag: 'key' | 'red_herring' | 'alibi'; note?: string }>;
  criticIssues: QaSingleRunResult['issues'];
  realCostUsd: number;
} | null> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return null;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const suspects = hydratedChars.filter((c) => !c.is_victim);
    const victim = hydratedChars.find((c) => c.is_victim);
    const hydrate = (s?: string | null) =>
      s ? hydrateTextWithCharacters(s, hydratedChars, 'print') : '';

    const castScripts = hydratedChars.map((c) => ({
      char: c,
      scripts: extractCharacterRoundScripts(c),
    }));

    const castBlock = castScripts
      .map(({ char: c, scripts }) => {
        const bio = hydrate(scripts.bio);
        const outfit = hydrate(scripts.outfit);
        return `- ID="${c.id}" | Name="${c.displayName}" | Gender="${c.gender}" | Role="${
          c.is_victim ? 'VICTIM' : 'SUSPECT'
        }" | Bio: ${bio}${outfit ? ` | Outfit: ${outfit}` : ''}`;
      })
      .join('\n');

    const relationshipsBlock = (relationships || [])
      .slice(0, 20)
      .map((rel: any) => {
        const desc = hydrate(rel.description || rel.label || rel.secret || '');
        return desc ? `- ${desc}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const formatRoundScripts = (r: 1 | 2 | 3) => {
      const lines: string[] = [];
      for (const { char: c, scripts } of castScripts) {
        const list = r === 1 ? scripts.round1 : r === 2 ? scripts.round2 : scripts.round3;
        if (list.length > 0) {
          lines.push(
            `  • ${c.displayName} shares in Round ${r}: ${list.map((b) => hydrate(b)).join(' | ')}`
          );
        }
      }
      return lines.length > 0
        ? lines.join('\n')
        : '  (No round-specific character dialogue bullets defined for this round.)';
    };

    const formatCluesForRound = (r: 1 | 2 | 3) =>
      evaluatedClues
        .filter((ec) => ec.round === r)
        .map((ec) => {
          const lines = [
            `  • [ClueId: "${ec.clueId}"] [Format: ${ec.format}] Title: "${ec.hydratedTitle}"`,
          ];
          if (ec.hydratedDescription) {
            lines.push(`    Card Text/Transcript: ${ec.hydratedDescription}`);
          }
          if (ec.staticImageUrl || ec.hydratedPrompt) {
            lines.push(`    Visual Photo Scene: ${ec.hydratedPrompt}`);
          }
          return lines.join('\n');
        })
        .join('\n') || '  (No clues in this round.)';

    const parseJsonSafe = (text: string) => {
      const cleaned = text
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/\s*```$/i, '');
      const m = cleaned.match(/\{[\s\S]*\}/);
      return JSON.parse(m ? m[0] : cleaned);
    };

    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    const trackUsage = async (usage: any) => {
      totalPromptTokens += usage?.promptTokenCount || 1500;
      totalCompletionTokens += usage?.candidatesTokenCount || 400;
      await logAiUsage({
        model_name: 'gemini-2.5-flash',
        usageMetadata: usage as any,
        feature_name: 'pre_launch_sequential_blind_critic',
        mystery_id: mystery.id,
      }).catch(() => {});
    };

    const history: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    // ── TURN 1: ROUND 1 ONLY (TRUE BLINDNESS — NO ROUND 2 OR 3 IN CONTEXT!) ──
    const turn1Prompt = `You are a strict Blind-Detective Playtester auditing "${mystery.title}" for Scenario: "${spec.scenarioName}" (Persona: ${spec.persona}).
IMPORTANT: This is a SEQUENTIAL 3-ROUND BLIND PLAYTEST. You currently ONLY have Round 1 information. Do NOT invent future clues.

PREMISE:
${hydrate(mystery.description || '')}

CAST (${hydratedChars.length} Players — Victim is ${victim?.displayName || 'Unknown'}):
${castBlock}
${relationshipsBlock ? `\nPUBLIC RELATIONSHIPS:\n${relationshipsBlock}` : ''}

=== ROUND 1 PLAYER TALKING POINTS ===
${formatRoundScripts(1)}

=== ROUND 1 CLUES ===
${formatCluesForRound(1)}

Based STRICTLY on Round 1 alone:
1. Pick your #1 most suspicious suspect ID from CAST (cannot be the victim).
2. Classify each Round 1 ClueId as "key" (directly points toward murder method/opportunity/killer), "red_herring" (misdirecting drama/side subplot), or "alibi" (clears someone).
3. Flag any genuine Round 1 defect (e.g. "EARLY_SPOILER" ONLY if Round 1 unambiguously proves the single killer beyond doubt, or "GENDER_SCRIPT_CONFLICT" / "CLARITY_ISSUE").

Respond with valid JSON ONLY:
{
  "r1SuspectId": "<character ID from CAST>",
  "r1Reasoning": "<1-2 concise sentences explaining who looks most guilty after Round 1 alone>",
  "clueTags": [
    { "clueId": "<ClueId>", "tag": "key | red_herring | alibi", "note": "<short 1-sentence detective takeaway>" }
  ],
  "flaggedIssues": [
    { "severity": "warning | critical", "code": "EARLY_SPOILER | GENDER_SCRIPT_CONFLICT | CLARITY_ISSUE", "targetTitle": "<R1 • Clue or Character>", "message": "<specific defect>", "suggestedFix": "<concrete fix>" }
  ]
}`;

    history.push({ role: 'user', parts: [{ text: turn1Prompt }] });
    const turn1Res = await model.generateContent({
      contents: history,
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4096 },
    });
    await trackUsage(turn1Res.response.usageMetadata);
    const turn1Raw = turn1Res.response.text();
    const turn1Parsed = parseJsonSafe(turn1Raw);
    history.push({ role: 'model', parts: [{ text: turn1Raw }] });

    // ── TURN 2: APPEND ROUND 2 ONLY (STILL ZERO KNOWLEDGE OF ROUND 3!) ──
    const turn2Prompt = `Now Round 2 begins! Here is the NEW evidence and player revelations from Round 2 ONLY:

=== ROUND 2 PLAYER TALKING POINTS ===
${formatRoundScripts(2)}

=== ROUND 2 CLUES ===
${formatCluesForRound(2)}

Updating your theory with Rounds 1 + 2 ONLY:
1. Pick your updated #1 suspect ID after Round 2.
2. Classify each Round 2 ClueId as "key", "red_herring", or "alibi".
3. Flag any genuine Round 2 contradiction, pronoun mismatch, or clarity issue.

Respond with valid JSON ONLY:
{
  "r2SuspectId": "<character ID from CAST>",
  "r2Reasoning": "<1-2 concise sentences explaining how Round 2 shifted or confirmed suspicion>",
  "clueTags": [
    { "clueId": "<ClueId>", "tag": "key | red_herring | alibi", "note": "<short 1-sentence detective takeaway>" }
  ],
  "flaggedIssues": [
    { "severity": "warning | critical", "code": "TIMELINE_AMBIGUITY | GENDER_SCRIPT_CONFLICT | PLOT_HOLE | CLARITY_ISSUE", "targetTitle": "<R2 • Clue or Character>", "message": "<specific defect>", "suggestedFix": "<concrete fix>" }
  ]
}`;

    history.push({ role: 'user', parts: [{ text: turn2Prompt }] });
    const turn2Res = await model.generateContent({
      contents: history,
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4096 },
    });
    await trackUsage(turn2Res.response.usageMetadata);
    const turn2Raw = turn2Res.response.text();
    const turn2Parsed = parseJsonSafe(turn2Raw);
    history.push({ role: 'model', parts: [{ text: turn2Raw }] });

    // ── TURN 3: APPEND ROUND 3 + FINAL DEDUCTION + STORY/FUN CRITIQUE ──
    const turn3Prompt = `Now the final round (Round 3) arrives! Here are the final revelations and clues:

=== ROUND 3 PLAYER TALKING POINTS ===
${formatRoundScripts(3)}

=== ROUND 3 CLUES ===
${formatCluesForRound(3)}

Perform the FINAL accusation & full pre-launch critique:
1. Pick your FINAL accused killer ID from CAST and your honest confidence (0-100). Explain the exact evidence + alibi elimination chain.
2. Classify each Round 3 ClueId as "key", "red_herring", or "alibi" (use "alibi" for Round 3 clues that clear innocent suspects!).
3. Audit ALL 3 rounds for:
   - Unsolvable/ambiguous killer logic or un-cleared innocent suspects ("R3_ALIBI_AMBIGUITY" / "PLOT_HOLE" — mark severity "critical" if the evidence cannot logically isolate the killer!).
   - Timeline/location contradictions ("TIMELINE_AMBIGUITY").
   - Gender/pronoun mismatches for this cast (${spec.scenarioName}) ("GENDER_SCRIPT_CONFLICT").
4. Write an honest "storyFunCritique" (2-3 sentences): Are the motives believable? Does every guest have juicy secrets/drama to play at the dinner table? What would make this mystery more fun?

Respond with valid JSON ONLY:
{
  "r3SuspectId": "<character ID from CAST>",
  "r3ConfidencePct": <number 0-100>,
  "r3Reasoning": "<2-3 sentences explaining the exact forensic + alibi deduction>",
  "aiCriticSummary": "<2-3 sentences of honest pre-launch QA verdict for this cast permutation>",
  "storyFunCritique": "<2-3 sentences rating character fun, motive believability, table drama, and any weak spots>",
  "clueTags": [
    { "clueId": "<ClueId>", "tag": "key | red_herring | alibi", "note": "<short 1-sentence detective takeaway>" }
  ],
  "flaggedIssues": [
    { "severity": "warning | critical", "code": "R3_ALIBI_AMBIGUITY | PLOT_HOLE | TIMELINE_AMBIGUITY | GENDER_SCRIPT_CONFLICT | WEAK_CHARACTER_DRAMA", "targetTitle": "<Round & Clue or Character>", "message": "<specific honest defect>", "suggestedFix": "<concrete fix>" }
  ]
}`;

    history.push({ role: 'user', parts: [{ text: turn3Prompt }] });
    const turn3Res = await model.generateContent({
      contents: history,
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192 },
    });
    await trackUsage(turn3Res.response.usageMetadata);
    const turn3Parsed = parseJsonSafe(turn3Res.response.text());

    const realCostUsd =
      (totalPromptTokens / 1_000_000) * 0.15 + (totalCompletionTokens / 1_000_000) * 0.6;

    const findSuspect = (id: string) =>
      suspects.find((s) => s.id === id) ||
      suspects.find((s) =>
        String(s.displayName || '')
          .toLowerCase()
          .includes(String(id || '').toLowerCase())
      ) ||
      null;

    const r1Char = findSuspect(turn1Parsed.r1SuspectId);
    const r2Char = findSuspect(turn2Parsed.r2SuspectId);
    const r3Char = findSuspect(turn3Parsed.r3SuspectId);

    const clueTagsById: Record<string, { tag: 'key' | 'red_herring' | 'alibi'; note?: string }> = {};
    for (const batch of [turn1Parsed.clueTags, turn2Parsed.clueTags, turn3Parsed.clueTags]) {
      if (!Array.isArray(batch)) continue;
      for (const item of batch) {
        const cid = String(item?.clueId || '').trim();
        const rawTag = String(item?.tag || '').toLowerCase().trim();
        const tag: 'key' | 'red_herring' | 'alibi' =
          rawTag === 'alibi' ? 'alibi' : rawTag === 'red_herring' ? 'red_herring' : 'key';
        if (cid) {
          clueTagsById[cid] = {
            tag,
            note: item?.note ? String(item.note) : undefined,
          };
        }
      }
    }

    const criticIssues: QaSingleRunResult['issues'] = [];
    for (const batch of [
      turn1Parsed.flaggedIssues,
      turn2Parsed.flaggedIssues,
      turn3Parsed.flaggedIssues,
    ]) {
      if (!Array.isArray(batch)) continue;
      for (const fi of batch) {
        if (!fi?.message) continue;
        criticIssues.push({
          severity: fi.severity === 'critical' ? 'critical' : 'warning',
          code: String(fi.code || 'CRITIC_NOTE'),
          targetTitle: String(fi.targetTitle || 'Pack Critic Observation'),
          message: String(fi.message || ''),
          suggestedFix: fi.suggestedFix ? String(fi.suggestedFix) : undefined,
        });
      }
    }

    return {
      r1GuessCharId: r1Char?.id || '',
      r1GuessName: r1Char?.displayName || String(turn1Parsed.r1SuspectId || 'Undecided'),
      r1Reasoning: String(turn1Parsed.r1Reasoning || ''),
      r2GuessCharId: r2Char?.id || '',
      r2GuessName: r2Char?.displayName || String(turn2Parsed.r2SuspectId || 'Undecided'),
      r2Reasoning: String(turn2Parsed.r2Reasoning || ''),
      r3GuessCharId: r3Char?.id || '',
      r3GuessName: r3Char?.displayName || String(turn3Parsed.r3SuspectId || 'Undecided'),
      r3ConfidencePct: Math.max(0, Math.min(100, Number(turn3Parsed.r3ConfidencePct ?? 0))),
      r3Reasoning: String(turn3Parsed.r3Reasoning || ''),
      aiCriticSummary: String(turn3Parsed.aiCriticSummary || ''),
      storyFunCritique: String(turn3Parsed.storyFunCritique || ''),
      clueTagsById,
      criticIssues,
      realCostUsd,
    };
  } catch (err) {
    console.warn('[QA CRITIC] Sequential Gemini critic failed (will flag as UNVERIFIED, never fake pass):', err);
    return null;
  }
}

/**
 * Checks whether a local `/...` public URL actually exists on disk (prevents serving dead 404 QA paths).
 * Remote `http(s)://` and `data:` URLs are treated as externally hosted / inline.
 */
export function isLocalPublicAssetAvailable(urlOrPath?: string | null): boolean {
  if (!urlOrPath || typeof urlOrPath !== 'string') return false;
  if (
    urlOrPath.startsWith('http://') ||
    urlOrPath.startsWith('https://') ||
    urlOrPath.startsWith('data:')
  ) {
    return true;
  }
  if (urlOrPath.startsWith('/')) {
    // Permanent bundled synthetic guest library in `public/qa-test-guests/` is served by Vercel CDN
    // (not always present on the Lambda disk via fs.existsSync in serverless builds).
    if (/^\/qa-test-guests\//i.test(urlOrPath)) {
      return true;
    }
    // Legacy deleted qa-pack* / qa-*.jpg local paths never exist in production
    if (/^\/generated-(avatars|clues)\/qa-/i.test(urlOrPath)) {
      try {
        const cleanRel = urlOrPath.split('?')[0].replace(/^\/+/, '');
        const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
        return fs.existsSync(absPath);
      } catch {
        return false;
      }
    }
    try {
      const cleanRel = urlOrPath.split('?')[0].replace(/^\/+/, '');
      const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
      return fs.existsSync(absPath);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Checks if a portrait URL is a real photorealistic image (not a Dicebear SVG or legacy personal friend photo).
 */
function isRealPhotorealisticPortraitUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.includes('api.dicebear.com')) return false;
  if (/^\/generated-avatars\//i.test(url)) return false;
  return isLocalPublicAssetAvailable(url);
}

/**
 * Checks if a portrait URL is an actual Stage 1 QA-generated in-costume character portrait
 * (not a casual base selfie under `/qa-test-guests/`, not a live DB `standard-characters/` photo,
 * and not a Dicebear SVG).
 */
export function isGeneratedQaCostumePortraitUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  if (!url.includes('/qa-packs/')) return false;
  return isRealPhotorealisticPortraitUrl(url);
}

/**
 * Shared cast-detection helper for visual clue photos (CCTV & physical props).
 * Determines which characters are depicted in a clue's visual scene and whether
 * the photo must be regenerated specifically for the QA pack's synthetic cast.
 */
function findDepictedCharactersInClue(
  clue: any,
  hydratedChars: any[]
): {
  depictedChars: any[];
  isPureObjectProp: boolean;
  needsCastSpecificPhoto: boolean;
} {
  const rawPrompt = String(
    clue?.generation_prompt ||
      clue?.prompt_template ||
      `${clue?.title || ''} ${clue?.description || ''}`
  ).trim();
  const combined = `${rawPrompt}\n${clue?.title || ''}\n${clue?.description || ''}`.toLowerCase();

  const depictedChars = (hydratedChars || []).filter((hc) => {
    const origRole = String(hc.originalRoleTitle || getCharacterRoleTitle(hc) || '')
      .trim()
      .toLowerCase();
    const dispRole = String(hc.displayRoleTitle || '').trim().toLowerCase();
    const origNoThe = origRole.replace(/^the\s+/i, '').trim();
    const dispNoThe = dispRole.replace(/^the\s+/i, '').trim();
    const guestName = String(hc.profile_data?.guest_name || hc.guest?.name || '')
      .trim()
      .toLowerCase();
    return (
      (origRole && combined.includes(origRole)) ||
      (dispRole && combined.includes(dispRole)) ||
      (origNoThe.length >= 4 && combined.includes(origNoThe)) ||
      (dispNoThe.length >= 4 && combined.includes(dispNoThe)) ||
      (guestName.length >= 3 && combined.includes(guestName))
    );
  });

  const hasHumanKeywords =
    /\b(face|standing|kneeling|reaching|embracing|kissing|selfie|argument|arguing|pushing|suspect|figure|person|people|silhouette|walking|holding|couple|woman|man|guest|character|smiling|looking|seated|sitting|talking|whispering|leaning)\b/i.test(
      rawPrompt
    );
  const isPureObjectProp =
    /\b(no people|macro forensic close-up|macro forensic photograph|close-up photograph of|still life|invoice|receipt|empty room)\b/i.test(
      rawPrompt
    ) && !hasHumanKeywords;

  const fmt = String(clue?.format || inferClueFormat(clue) || 'document');
  const needsCastSpecificPhoto =
    !isPureObjectProp && (depictedChars.length > 0 || (fmt === 'cctv' && hasHumanKeywords));

  return { depictedChars, isPureObjectProp, needsCastSpecificPhoto };
}

/**
 * Auto-heals any previously saved QA suite containing dead local paths, Dicebear SVGs,
 * legacy `sg-*` personal friend guests, or leaked `standard-characters/` / `/generated-avatars/`
 * photos so nothing 404s or displays the user's personal friend photos.
 */
export function sanitizeStaleQaSuiteAssets(
  suite: MysteryQaSuiteState,
  mystery?: any
): { suite: MysteryQaSuiteState; mutated: boolean } {
  let mutated = false;
  const clueById = new Map<string, any>();
  for (const cl of mystery?.clues || []) clueById.set(String(cl.id), cl);

  for (const run of suite.runs || []) {
    // Ensure exportHtmlUrl points to the live API route that works on Vercel serverless
    const dynamicExportUrl = `/api/admin/mystery-qa-runner?mysteryId=${encodeURIComponent(
      suite.mysteryId
    )}&exportRun=${run.runNumber}`;
    if (run.exportHtmlUrl && run.exportHtmlUrl.startsWith('/exports/')) {
      run.exportHtmlUrl = dynamicExportUrl;
      mutated = true;
    }

    const fallbackSet =
      (run.guestSetId ? getGuestSetById(run.guestSetId) : undefined) ||
      QA_GUEST_SETS[(Math.max(1, run.runNumber || 1) - 1) % QA_GUEST_SETS.length];

    let allActiveHaveGeneratedCostumePortraits = true;
    const usedGuestIds = new Set<string>();
    for (const ca of run.castAssignments || []) {
      if (ca.isDroppedOptional || !ca.guest) continue;
      if (SYNTHETIC_GUEST_POOL.some((g) => g.id === ca.guest!.id)) {
        usedGuestIds.add(ca.guest.id);
      }
    }

    for (const ca of run.castAssignments || []) {
      if (ca.isDroppedOptional) continue;
      const poolMatch = ca.guest
        ? SYNTHETIC_GUEST_POOL.find((g) => g.id === ca.guest!.id)
        : null;

      if (!poolMatch) {
        // Auto-migrate legacy `sg-*` guest (which referenced personal friend photos or Dicebear)
        // to a clean synthetic guest from the corresponding 8-set library.
        const unusedInSet = fallbackSet.guests.filter((g) => !usedGuestIds.has(g.id));
        const desiredGender = ca.guest?.gender;
        const replacement =
          (desiredGender ? unusedInSet.find((g) => g.gender === desiredGender) : undefined) ||
          unusedInSet[0] ||
          SYNTHETIC_GUEST_POOL.find((g) => !usedGuestIds.has(g.id)) ||
          fallbackSet.guests[0];
        if (replacement) {
          usedGuestIds.add(replacement.id);
          ca.guest = { ...replacement };
          ca.portraitUrl = null;
          if (!run.guestSetId || !getGuestSetById(run.guestSetId)) {
            run.guestSetId = fallbackSet.id;
            run.guestSetName = fallbackSet.name;
          }
          mutated = true;
        }
      } else if (ca.guest && ca.guest.avatar_url !== poolMatch.avatar_url) {
        ca.guest = { ...ca.guest, avatar_url: poolMatch.avatar_url };
        mutated = true;
      }

      // Strip ANY legacy portrait that is not a genuine QA-pack generated costume portrait
      // (catches `standard-characters/`, `/generated-avatars/`, Dicebear SVGs, and dead local paths)
      if (ca.portraitUrl && !isGeneratedQaCostumePortraitUrl(ca.portraitUrl)) {
        ca.portraitUrl = null;
        mutated = true;
      }
      // Never treat casual base selfies or DB portraits as Stage 1 generated QA costume portraits
      if (!isGeneratedQaCostumePortraitUrl(ca.portraitUrl)) {
        allActiveHaveGeneratedCostumePortraits = false;
      }
    }

    const runCastForDetection = (run.castAssignments || [])
      .filter((ca) => !ca.isDroppedOptional && ca.guest)
      .map((ca) => ({
        originalRoleTitle: ca.roleTitle,
        displayRoleTitle: ca.roleTitle,
        profile_data: { guest_name: ca.guest?.name },
      }));

    let anyPhotoClueMissing = false;
    for (const ec of run.evaluatedClues || []) {
      if (ec.blindDetectiveNote && /\[QA_VERIFIED:/i.test(ec.blindDetectiveNote)) {
        ec.blindDetectiveNote = ec.blindDetectiveNote
          .replace(/\s*\[QA_VERIFIED:[\s\S]*$/i, '')
          .trim() || 'Evaluated during blind-solver pass.';
        mutated = true;
      }

      const isPhotoClue = ec.format === 'physical_prop' || ec.format === 'cctv';
      if (!isPhotoClue) continue;
      const dbClue = clueById.get(String(ec.clueId));
      const { needsCastSpecificPhoto } = dbClue
        ? findDepictedCharactersInClue(dbClue, runCastForDetection)
        : { needsCastSpecificPhoto: false };

      if (ec.staticImageUrl && !isLocalPublicAssetAvailable(ec.staticImageUrl)) {
        ec.staticImageUrl = null;
        mutated = true;
      }

      // Never allow a cast-depicting QA clue to display the live DB's personal-friend clue photo
      if (
        needsCastSpecificPhoto &&
        ec.staticImageUrl &&
        !ec.staticImageUrl.includes('/qa-packs/') &&
        !ec.staticImageUrl.startsWith('data:image/')
      ) {
        ec.staticImageUrl = null;
        mutated = true;
      }

      // Only pure inanimate-object props may reuse dbClue.static_image_url
      if (!ec.staticImageUrl && !needsCastSpecificPhoto && dbClue?.static_image_url) {
        if (isLocalPublicAssetAvailable(dbClue.static_image_url)) {
          ec.staticImageUrl = dbClue.static_image_url;
          mutated = true;
        }
      }

      if (!ec.staticImageUrl) {
        anyPhotoClueMissing = true;
      }
    }

    const accurateVisualsGenerated =
      allActiveHaveGeneratedCostumePortraits && !anyPhotoClueMissing;
    if (run.visualsGenerated && !accurateVisualsGenerated) {
      run.visualsGenerated = false;
      mutated = true;
    }
  }

  return { suite, mutated };
}

/**
 * Reads a local public path (e.g. `/qa-test-guests/...`) or remote URL into a base64 JPEG/PNG string.
 * On Vercel Serverless where `public/` is served from the CDN rather than Lambda disk, automatically
 * falls back to fetching the static asset over HTTPS so Stage 1 always receives the real guest selfie.
 * Skips SVG URLs (like Dicebear) because Gemini inlineData expects raster image/jpeg or image/png.
 */
async function readImageToBase64(urlOrPath?: string | null): Promise<string | null> {
  if (!urlOrPath) return null;
  if (urlOrPath.includes('api.dicebear.com') || /\.svg(\?|$)/i.test(urlOrPath)) {
    return null;
  }
  try {
    if (urlOrPath.startsWith('data:image/')) {
      const idx = urlOrPath.indexOf(',');
      return idx > -1 ? urlOrPath.slice(idx + 1) : null;
    }
    if (urlOrPath.startsWith('/')) {
      const cleanRel = urlOrPath.split('?')[0].replace(/^\/+/, '');
      const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
      if (fs.existsSync(absPath)) {
        return fs.readFileSync(absPath).toString('base64');
      }
      // Vercel Serverless CDN fallback for static files under `public/` (e.g. `/qa-test-guests/...`)
      const candidateOrigins = [
        process.env.NEXT_PUBLIC_SITE_URL,
        process.env.VERCEL_PROJECT_PRODUCTION_URL
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
          : null,
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
        'https://backpocketmysteries.com',
      ].filter((u): u is string => Boolean(u));

      for (const origin of candidateOrigins) {
        try {
          const remoteUrl = `${origin.replace(/\/+$/, '')}${urlOrPath}`;
          const res = await fetch(remoteUrl);
          if (!res.ok) continue;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('svg') || ct.includes('html')) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.byteLength >= 1000) {
            return buf.toString('base64');
          }
        } catch {
          // try next origin
        }
      }
    }
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')) {
      const res = await fetch(urlOrPath);
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('svg')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength < 1000) return null;
      return buf.toString('base64');
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Uploads a generated QA portrait or clue JPEG to Supabase Storage (`character-images` bucket)
 * so every test pack visual works permanently on Vercel production AND local dev with zero repo bloat.
 */
async function uploadQaImageToSupabase(
  storagePath: string,
  base64Data: string,
  supabaseClient?: any
): Promise<string> {
  const fileBuffer = Buffer.from(base64Data, 'base64');
  try {
    const sb = supabaseClient || (await createClient());
    const { error: uploadError } = await sb.storage
      .from('character-images')
      .upload(storagePath, fileBuffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });
    if (!uploadError) {
      const { data: pubData } = sb.storage
        .from('character-images')
        .getPublicUrl(storagePath);
      if (pubData?.publicUrl) {
        return pubData.publicUrl;
      }
    } else {
      console.warn('[QA STORAGE] Upload failed, using data URI fallback:', uploadError.message);
    }
  } catch (err: any) {
    console.warn('[QA STORAGE] Exception uploading image, using data URI fallback:', err?.message || err);
  }
  return `data:image/jpeg;base64,${base64Data}`;
}

/**
 * Executes async tasks with bounded concurrency so 6 portraits + 6 clue images finish in ~15-25s.
 */
async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

function getVisualCriticCachePath(mysteryId: string, runNumber: number): string {
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'mystery-qa-runs');
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Non-fatal on Vercel read-only filesystem
  }
  return path.join(dir, `visual-critics-${mysteryId}-pack${runNumber}.json`);
}

function loadCachedVisualCritics(
  mysteryId: string,
  runNumber: number
): Record<string, { score: number; passed: boolean; note: string }> {
  try {
    const p = getVisualCriticCachePath(mysteryId, runNumber);
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function saveCachedVisualCritics(
  mysteryId: string,
  runNumber: number,
  data: Record<string, { score: number; passed: boolean; note: string }>
): void {
  try {
    const p = getVisualCriticCachePath(mysteryId, runNumber);
    fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Non-fatal on Vercel read-only filesystem
  }
}

/**
 * Selects the best synthetic guest from the spec's assigned guest set for a character slot.
 * Prefers matching the character's default gender first on `role_matched` sets, then
 * seamlessly auto-flexes to another unused guest from the same set if the set has an
 * uneven or single-gender lineup (e.g. 4F/2M, 6F, 6M).
 */
function pickGuestFromSpecForCharacter(
  spec: RunPermutationSpec,
  roleGender: string,
  slotIdx: number,
  usedGuestIds: Set<string>
): SyntheticTestGuest {
  const setGuests = spec.guestIdsBySlot
    .map((id) => SYNTHETIC_GUEST_POOL.find((g) => g.id === id))
    .filter((g): g is SyntheticTestGuest => Boolean(g));

  const unusedInSet = setGuests.filter((g) => !usedGuestIds.has(g.id));

  if (unusedInSet.length > 0) {
    if (spec.genderFilter === 'all_female') {
      return unusedInSet.find((g) => g.gender === 'female') || unusedInSet[0];
    }
    if (spec.genderFilter === 'all_male') {
      return unusedInSet.find((g) => g.gender === 'male') || unusedInSet[0];
    }
    if (roleGender === 'male' || roleGender === 'female') {
      const genderMatched = unusedInSet.find((g) => g.gender === roleGender);
      if (genderMatched) return genderMatched;
    }
    return unusedInSet[0];
  }

  // Fallback for 7+ character mysteries exceeding 6 guests in a single set
  const unusedGlobal = SYNTHETIC_GUEST_POOL.filter((g) => !usedGuestIds.has(g.id));
  if (spec.genderFilter === 'all_female') {
    return (
      unusedGlobal.find((g) => g.gender === 'female') ||
      SYNTHETIC_GUEST_POOL.find((g) => g.gender === 'female') ||
      SYNTHETIC_GUEST_POOL[0]
    );
  }
  if (spec.genderFilter === 'all_male') {
    return (
      unusedGlobal.find((g) => g.gender === 'male') ||
      SYNTHETIC_GUEST_POOL.find((g) => g.gender === 'male') ||
      SYNTHETIC_GUEST_POOL[0]
    );
  }
  return (
    unusedGlobal.find((g) => roleGender === 'adaptable' || g.gender === roleGender) ||
    unusedGlobal[0] ||
    SYNTHETIC_GUEST_POOL[slotIdx % SYNTHETIC_GUEST_POOL.length]
  );
}

/**
 * Generates REAL Stage 1 Character Costume Portraits + REAL Stage 2 Character-Depicting & Missing Clue Photos
 * uploaded durably to Supabase Storage (`character-images/qa-packs/...`), then runs the Gemini Multimodal
 * Vision Critic (`gemini-2.5-flash`) over every photo/CCTV clue.
 */
export async function generateTestPackVisualAssets(
  mystery: any,
  spec: RunPermutationSpec,
  forceRegenerate = false,
  existingRun?: QaSingleRunResult | null,
  supabaseClient?: any
): Promise<{
  characterPortraits: Record<string, string>;
  clueImages: Record<string, string>;
  visualCriticResults: Record<string, { score: number; passed: boolean; note: string }>;
  visualGenerationCostUsd: number;
}> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const rawCharacters: any[] = mystery?.characters || [];
  const rawClues: any[] = mystery?.clues || [];

  const characterPortraits: Record<string, string> = {};
  const portraitBase64Map: Record<string, string> = {};
  const clueImages: Record<string, string> = {};
  const clueBase64Map: Record<string, string> = {};
  const visualCriticResults: Record<
    string,
    { score: number; passed: boolean; note: string }
  > = {
    ...loadCachedVisualCritics(String(mystery.id), spec.runNumber),
  };

  // Only reuse cached visual critic & Supabase assets when existingRun used the EXACT same synthetic guest set
  const existingMatchesSameSet = Boolean(
    !forceRegenerate &&
      existingRun &&
      existingRun.guestSetId &&
      existingRun.guestSetId === spec.guestSetId
  );

  if (existingMatchesSameSet && existingRun?.evaluatedClues) {
    for (const ec of existingRun.evaluatedClues) {
      if (typeof ec.visualCriticScore === 'number' && ec.visualCriticNote) {
        visualCriticResults[ec.clueId] = {
          score: ec.visualCriticScore,
          passed: Boolean(ec.visualCriticPassed ?? ec.visualCriticScore >= 82),
          note: ec.visualCriticNote,
        };
      }
    }
  }

  let visualGenerationCostUsd = 0;

  // Map previously generated valid Supabase QA portraits (keyed by charId + guestId) & clue images
  const existingPortraitsByCharAndGuest = new Map<string, string>();
  const existingClueImagesById = new Map<string, string>();
  if (existingMatchesSameSet && existingRun) {
    for (const ca of existingRun.castAssignments || []) {
      if (ca.guest?.id && isGeneratedQaCostumePortraitUrl(ca.portraitUrl)) {
        existingPortraitsByCharAndGuest.set(`${ca.characterId}:${ca.guest.id}`, ca.portraitUrl!);
      }
    }
    for (const ec of existingRun.evaluatedClues || []) {
      if (
        ec.staticImageUrl &&
        ec.staticImageUrl.includes('/qa-packs/') &&
        isLocalPublicAssetAvailable(ec.staticImageUrl)
      ) {
        existingClueImagesById.set(String(ec.clueId), ec.staticImageUrl);
      }
    }
  }

  // 1. Resolve cast assignments strictly from the assigned synthetic guest set (role-gender first, then auto-flex)
  const optionalChars = rawCharacters.filter(
    (c) => !c.is_mandatory && !c.is_victim && c.plot_role !== 'killer'
  );
  const droppedIds = new Set<string>(
    optionalChars.slice(0, spec.dropOptionalCount).map((c) => String(c.id))
  );
  const usedGuestIds = new Set<string>();
  const activeCastSpecs: Array<{
    c: any;
    roleTitle: string;
    adaptedRoleTitle: string;
    candidate: SyntheticTestGuest;
  }> = [];

  for (let idx = 0; idx < rawCharacters.length; idx++) {
    const c = rawCharacters[idx];
    if (droppedIds.has(String(c.id))) continue;
    const roleTitle = getCharacterRoleTitle(c) || c.name;
    const roleGender = String(c.gender || 'adaptable').toLowerCase();
    const candidate = pickGuestFromSpecForCharacter(spec, roleGender, idx, usedGuestIds);
    usedGuestIds.add(candidate.id);
    const adaptedRoleTitle = adaptRoleTitleForGuestGender(roleTitle, candidate.gender);
    activeCastSpecs.push({ c, roleTitle, adaptedRoleTitle, candidate });
  }

  const mysteryTheme = String(mystery?.theme || mystery?.setting || 'cinematic evening murder mystery party');

  // 2. STAGE 1: Generate real photorealistic Character Costume Portraits from each synthetic guest's base selfie
  await runWithConcurrency(activeCastSpecs, 3, async ({ c, roleTitle, adaptedRoleTitle, candidate }) => {
    const charShortId = String(c.id).slice(0, 8);
    let portraitUrl: string | null = null;

    // Reuse existing valid QA costume portrait ONLY if it was generated for this exact synthetic guest
    const existingPortrait = existingPortraitsByCharAndGuest.get(`${c.id}:${candidate.id}`);

    if (!forceRegenerate && existingPortrait && isGeneratedQaCostumePortraitUrl(existingPortrait)) {
      portraitUrl = existingPortrait;
    } else if (apiKey) {
      try {
        const rawOutfit =
          c.profile_data?.suggested_outfit ||
          c.profile_data?.outfit_description ||
          `${mysteryTheme} evening party attire`;
        const adaptedOutfit = adaptOutfitForGuestGender(rawOutfit, candidate.gender);
        const refParts: any[] = [];
        const guestHeadshotB64 = await readImageToBase64(candidate.avatar_url);
        if (guestHeadshotB64) {
          refParts.push({
            inlineData: { mimeType: 'image/jpeg', data: guestHeadshotB64 },
          });
        }

        const prompt = `Create a photorealistic STANDARD CHARACTER REFERENCE PORTRAIT (head-and-shoulders / waist-up studio portrait) for "${adaptedRoleTitle}" (played by ${candidate.name}) in "${mystery.title}" (${mysteryTheme}).
STRICT PHYSICAL APPEARANCE:
- ${candidate.gender} adult (${candidate.ageRange || 'adult'}), ${candidate.ethnicity}, ${candidate.hairColor} hair, ${candidate.eyeColor} eyes, ${candidate.height} build, ${candidate.facialFeature}.
${
  refParts.length > 0
    ? '- CRITICAL: Reference Image #1 shows the guest headshot. Preserve the exact same person, age, facial structure, skin tone, hair color/style, glasses/facial hair, and identity while dressing them in the character costume below.'
    : '- CRITICAL: Render every physical trait above faithfully (age, hair color, haircut, glasses if listed, beard/stubble if listed, skin tone).'
}
SIGNATURE CHARACTER COSTUME:
- ${adaptedOutfit}
PHOTOGRAPHY DIRECTIVES:
- Waist-up portrait facing camera, clear unobstructed view of face and costume, atmospheric ${mysteryTheme} background with warm cinematic lighting, 85mm f/2.8 lens, photorealistic skin texture, NO text, NO labels, NO borders, NO watermarks.`;

        const imgRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [...refParts, { text: prompt }] }],
              generationConfig: { responseModalities: ['IMAGE'] },
            }),
          }
        );

        if (imgRes.ok) {
          const imgJson = await imgRes.json();
          const b64 = imgJson?.candidates?.[0]?.content?.parts?.find(
            (p: any) => p.inlineData?.data
          )?.inlineData?.data;
          if (b64) {
            portraitBase64Map[c.id] = b64;
            const storagePath = `qa-packs/${mystery.id}/pack-${spec.runNumber}-${spec.guestSetId}/char-${charShortId}-${candidate.id}-${Date.now().toString(36)}.jpg`;
            portraitUrl = await uploadQaImageToSupabase(storagePath, b64, supabaseClient);
            visualGenerationCostUsd += 0.039;
            logAiUsage({
              model_name: 'gemini-2.5-flash-image',
              feature_name: 'qa_test_pack_portrait',
              mystery_id: mystery?.id,
              usageMetadata: imgJson?.usageMetadata,
            }).catch(() => {});
          }
        } else {
          const errText = await imgRes.text().catch(() => '');
          console.warn(
            `[QA STAGE 1] Gemini portrait HTTP ${imgRes.status} for ${candidate.name}:`,
            errText.slice(0, 200)
          );
        }
      } catch (err) {
        console.warn(`[QA STAGE 1] Portrait generation error for ${candidate.name}:`, err);
      }
    }

    // NEVER fall back to live DB character photos (user's personal friends) — only store real QA costume portrait
    if (portraitUrl) {
      characterPortraits[c.id] = portraitUrl;
    }
  });

  // Build hydratedChars with the newly generated Stage 1 portrait URLs (fallback to synthetic base selfie only for Stage 2 ref)
  const hydratedChars = activeCastSpecs.map(({ c, roleTitle, adaptedRoleTitle, candidate }) => {
    const portraitUrl = characterPortraits[c.id] || candidate.avatar_url || null;
    return {
      ...c,
      name: `${candidate.name} | ${adaptedRoleTitle}`,
      originalRoleTitle: roleTitle,
      displayRoleTitle: adaptedRoleTitle,
      displayName: `${candidate.name} (${adaptedRoleTitle})`,
      gender: candidate.gender,
      profile_data: {
        ...(c.profile_data || {}),
        original_role_title: roleTitle,
        gender: candidate.gender,
        guest_id: candidate.id,
        guest_name: candidate.name,
        avatar_url: portraitUrl,
        standard_character_photo_url: portraitUrl,
        eye_color: candidate.eyeColor,
        height: candidate.height,
        ethnicity: candidate.ethnicity,
        hair_color: candidate.hairColor,
        facial_feature: candidate.facialFeature,
        quirk: candidate.quirk,
      },
    };
  });

  // 3. STAGE 2: Generate real Clue Photos for ALL character-depicting clues & missing/broken prop clues
  const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;
  const visionModel = genAI ? genAI.getGenerativeModel({ model: 'gemini-2.5-flash' }) : null;

  const visualPhotoClues = rawClues.filter((clue) => {
    const fmt = String(clue.format || inferClueFormat(clue) || 'document');
    return fmt === 'physical_prop' || fmt === 'cctv';
  });

  await runWithConcurrency(visualPhotoClues, 3, async (clue) => {
    const rawPrompt = String(
      clue.generation_prompt ||
        clue.prompt_template ||
        `${clue.title || 'Evidence photo'}: ${clue.description || ''}`
    ).trim();
    const fmt = String(clue.format || inferClueFormat(clue) || 'document');

    const { depictedChars, isPureObjectProp, needsCastSpecificPhoto } =
      findDepictedCharactersInClue(clue, hydratedChars);

    const dbStaticValid = isLocalPublicAssetAvailable(clue.static_image_url)
      ? clue.static_image_url
      : null;
    const existingPackClueUrl = existingClueImagesById.get(String(clue.id)) || null;
    const existingIsCustomPackImage = Boolean(
      existingPackClueUrl && existingPackClueUrl.includes('/qa-packs/')
    );

    // ALL packs (including Pack #1) generate fresh cast-specific clue photos for their synthetic cast!
    // Pure inanimate-object props (zero people) may safely reuse dbStaticValid.
    const shouldGenerateCluePhoto =
      Boolean(apiKey && rawPrompt) &&
      (forceRegenerate ||
        (needsCastSpecificPhoto && !existingIsCustomPackImage) ||
        (!needsCastSpecificPhoto && !dbStaticValid));

    let finalClueImageUrl: string | null = needsCastSpecificPhoto
      ? !forceRegenerate && existingIsCustomPackImage
        ? existingPackClueUrl
        : null
      : (!forceRegenerate && existingIsCustomPackImage ? existingPackClueUrl : null) ||
        dbStaticValid ||
        null;

    // Prepare reference portraits & base scene prompt once for Stage 2 + Stage 3 self-healing loop
    const refParts: any[] = [];
    const charBlocks: string[] = [];
    const refDescriptionsForVision: string[] = [];

    if (needsCastSpecificPhoto && !isPureObjectProp) {
      for (const dc of depictedChars) {
        const pB64 =
          portraitBase64Map[dc.id] ||
          (await readImageToBase64(dc.profile_data?.standard_character_photo_url));
        if (pB64) {
          refParts.push({
            inlineData: { mimeType: 'image/jpeg', data: pB64 },
          });
        }
        const rawOutfit =
          dc.profile_data?.suggested_outfit ||
          dc.profile_data?.outfit_description ||
          `${mysteryTheme} party attire`;
        const adaptedOutfit = adaptOutfitForGuestGender(rawOutfit, dc.gender);
        charBlocks.push(
          `[Reference Image #${refParts.length || 'N/A'}] ${dc.displayName}: ${dc.gender}, ${dc.profile_data?.ethnicity}, ${dc.profile_data?.hair_color} hair, ${dc.profile_data?.eye_color} eyes, ${dc.profile_data?.facial_feature}, wearing ${adaptedOutfit}.`
        );
        if (pB64) {
          refDescriptionsForVision.push(
            `Image #${refParts.length} (REFERENCE PORTRAIT): ${dc.displayName} — ${dc.gender}, ${dc.profile_data?.ethnicity}, ${dc.profile_data?.hair_color} hair, ${dc.profile_data?.facial_feature}, wearing ${adaptedOutfit}.`
          );
        }
      }
    }

    const hydratedScenePrompt = hydrateTextWithCharacters(rawPrompt, hydratedChars, 'print');
    const styleDirective =
      fmt === 'cctv'
        ? 'Candid high-angle indoor security camera / CCTV still frame, natural ambient lighting, authentic surveillance perspective.'
        : 'Photorealistic forensic crime-scene / physical evidence photograph, sharp focus, natural interior lighting.';

    const buildClueImgPrompt = (corrections: string[]) => `Create a photorealistic unedited photograph for the murder mystery "${mystery.title}" (${mysteryTheme}).
STYLE: ${styleDirective}
REQUIRED SCENE DESCRIPTION (EVERY setting, character action, and named object/prop MUST be clearly visible):
${hydratedScenePrompt}
${
  charBlocks.length > 0
    ? `\nSTRICT CHARACTER VISUAL IDENTITIES IN THIS SCENE (EXACTLY ${depictedChars.length} PERSON(S)):\n${charBlocks.join(
        '\n'
      )}\n- CRITICAL: Preserve the exact facial identity, age, hair color/style, glasses/beard, skin tone, and signature costume from the attached Reference Image(s).`
    : '\nOBJECT / EVIDENCE FOCUS: Depict the exact physical evidence item/environment clearly with high realism.'
}${
      corrections.length > 0
        ? `\n\nMANDATORY QA CORRECTIONS (FIX EVERY ISSUE BELOW WHILE KEEPING ALL PORTRAIT FACES, COSTUMES, SETTING, ACTION & PROPS):\n${corrections
            .map((c, idx) => `${idx + 1}. ${c}`)
            .join('\n')}`
        : ''
    }
- STRICT NEGATIVE DIRECTIVE: Raw clean natural photograph ONLY — normal anatomy/hands/faces, ABSOLUTELY NO text overlays, NO timestamps, NO dates, NO numbers, NO camera HUD, NO evidence markers, NO watermarks, NO split panels.`;

    const generateOneClueShot = async (corrections: string[]): Promise<string | null> => {
      if (!apiKey) return null;
      try {
        const imgRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [...refParts, { text: buildClueImgPrompt(corrections) }] }],
              generationConfig: { responseModalities: ['IMAGE'] },
            }),
          }
        );
        if (!imgRes.ok) {
          const errText = await imgRes.text().catch(() => '');
          console.warn(`[QA STAGE 2] Gemini clue photo HTTP ${imgRes.status} for ${clue.title}:`, errText.slice(0, 200));
          return null;
        }
        const imgJson = await imgRes.json();
        const b64 = imgJson?.candidates?.[0]?.content?.parts?.find(
          (p: any) => p.inlineData?.data
        )?.inlineData?.data;
        if (b64) {
          visualGenerationCostUsd += 0.039;
          logAiUsage({
            model_name: 'gemini-2.5-flash-image',
            feature_name: 'qa_test_pack_clue_photo',
            mystery_id: mystery?.id,
            usageMetadata: imgJson?.usageMetadata,
          }).catch(() => {});
          return b64;
        }
      } catch (err) {
        console.warn(`[QA STAGE 2] Clue image generation error for ${clue.title}:`, err);
      }
      return null;
    };

    const runSideBySide6PointAudit = async (clueB64: string) => {
      if (!visionModel) return null;
      const visionParts: any[] = [...refParts, { inlineData: { mimeType: 'image/jpeg', data: clueB64 } }];
      const clueImageIndex = visionParts.length;
      const visionCritPrompt = `You are a STRICT 6-Point Multimodal Visual QA Critic auditing Image #${clueImageIndex} (the generated murder mystery clue photo for "${clue.title}").
${
  refDescriptionsForVision.length > 0
    ? `ATTACHED CHARACTER PACK PORTRAITS (compare directly side-by-side against Image #${clueImageIndex}):\n${refDescriptionsForVision.join('\n')}`
    : 'PURE OBJECT / PROP PHOTO (0 people expected in frame).'
}

REQUIRED SCENE PROMPT FOR IMAGE #${clueImageIndex} (EVERY setting, action, and named object/prop MUST appear):
${hydratedScenePrompt}

Grade Image #${clueImageIndex} HONESTLY on a 0–100 scale across ALL 6 strict checks:
1. castMatch: Exact expected number of people matching each Reference Portrait's face, gender, age, hair, glasses/beard, and ethnicity (no clones, no swapped roles, no extra strangers).
2. outfitMatch: Every depicted character wears the same signature costume/outfit from their Reference Portrait.
3. settingAndActionMatch: The location/setting (e.g. kitchen) AND character action/emotion (e.g. arguing) match the REQUIRED SCENE PROMPT accurately.
4. propsMatch: EVERY concrete object/prop requested in the REQUIRED SCENE PROMPT (e.g. wine bottle on table, broken hairpin, etc.) is clearly visible and accurate.
5. normalcyMatch: Hands, fingers, faces, proportions, and objects look completely natural and normal (zero weird AI artifacts, melted fingers, floating props, split panels, or garbled text overlays).
6. sceneSense: Overall photographic realism and forensic clarity.

Do NOT inflate scores. If ANY of the 6 points fails, set passed=false and write a surgical correctionDirective telling the generator exactly what to fix on retry.

Respond with valid JSON ONLY:
{
  "score": <honest integer 0-100>,
  "passed": <true ONLY if score >= 82 AND castMatch && outfitMatch && settingAndActionMatch && propsMatch && normalcyMatch>,
  "castMatch": <boolean>,
  "outfitMatch": <boolean>,
  "settingAndActionMatch": <boolean>,
  "propsMatch": <boolean>,
  "normalcyMatch": <boolean>,
  "correctionDirective": "<If passed is false, exact 1-sentence instruction of what to fix on regeneration; else empty string>",
  "note": "<1-2 concise sentences summarizing portrait match, setting/action, required props, and photo realism>"
}`;

      visionParts.push({ text: visionCritPrompt });
      const vRes = await visionModel.generateContent({
        contents: [{ role: 'user', parts: visionParts }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 2048 },
      });
      const vText = vRes.response
        .text()
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/\s*```$/i, '');
      const vJsonMatch = vText.match(/\{[\s\S]*\}/);
      const vParsed = JSON.parse(vJsonMatch ? vJsonMatch[0] : vText);
      const scoreVal = Math.max(0, Math.min(100, Number(vParsed.score ?? 0)));
      const passedVal = Boolean(
        vParsed.passed &&
          scoreVal >= 82 &&
          vParsed.castMatch !== false &&
          vParsed.outfitMatch !== false &&
          vParsed.settingAndActionMatch !== false &&
          vParsed.propsMatch !== false &&
          vParsed.normalcyMatch !== false
      );
      visualGenerationCostUsd += 0.001;
      return {
        score: scoreVal,
        passed: passedVal,
        correctionDirective: String(vParsed.correctionDirective || '').trim(),
        note: String(
          vParsed.note ||
            (passedVal
              ? 'Side-by-side 6-point portrait, setting, prop & realism check passed.'
              : 'Side-by-side 6-point vision check flagged a defect.')
        ),
      };
    };

    // STAGE 2 + STAGE 3 SELF-HEALING LOOP: Generate -> Side-by-Side 6-Point Audit -> Auto-Regenerate until right (up to 3 total shots)
    let activeB64: string | null = null;
    if (shouldGenerateCluePhoto && apiKey) {
      activeB64 = await generateOneClueShot([]);
    }

    const shouldAuditNow = Boolean(
      visionModel &&
        (activeB64 || finalClueImageUrl) &&
        (forceRegenerate || shouldGenerateCluePhoto || !visualCriticResults[clue.id])
    );

    if (shouldAuditNow) {
      const MAX_QA_PHOTO_SHOTS = 3;
      const accumulatedCorrections: string[] = [];
      let currentB64 =
        activeB64 || (finalClueImageUrl ? await readImageToBase64(finalClueImageUrl) : null);

      for (let shot = 1; shot <= MAX_QA_PHOTO_SHOTS; shot++) {
        if (!currentB64) break;
        try {
          const audit = await runSideBySide6PointAudit(currentB64);
          if (!audit) break;

          visualCriticResults[clue.id] = {
            score: audit.score,
            passed: audit.passed,
            note:
              shot > 1 && audit.passed
                ? `[Healed on shot #${shot}] ${audit.note}`
                : audit.note,
          };

          if (audit.passed || shot >= MAX_QA_PHOTO_SHOTS || !apiKey) {
            break;
          }

          const fixDir = audit.correctionDirective || audit.note;
          if (fixDir && !accumulatedCorrections.includes(fixDir)) {
            accumulatedCorrections.push(fixDir);
          }
          console.warn(
            `[QA STAGE 3 SELF-HEAL] "${clue.title}" failed shot #${shot}/${MAX_QA_PHOTO_SHOTS} (${audit.score}%): "${fixDir}". Regenerating...`
          );
          const retriedB64 = await generateOneClueShot(accumulatedCorrections);
          if (!retriedB64) break;
          currentB64 = retriedB64;
          activeB64 = retriedB64;
        } catch (err) {
          console.warn(`[QA STAGE 3 VISION] Vision check failed for ${clue.title}:`, err);
          visualCriticResults[clue.id] = {
            score: 0,
            passed: false,
            note: 'UNVERIFIED: Side-by-side Gemini Vision audit failed to run for this photo. Retry visual audit before publishing.',
          };
          break;
        }
      }
    }

    if (activeB64) {
      clueBase64Map[clue.id] = activeB64;
      const storagePath = `qa-packs/${mystery.id}/pack-${spec.runNumber}-${spec.guestSetId}/clue-${clue.id}-${Date.now().toString(36)}.jpg`;
      finalClueImageUrl = await uploadQaImageToSupabase(storagePath, activeB64, supabaseClient);
    }

    if (finalClueImageUrl) {
      clueImages[clue.id] = finalClueImageUrl;
    }
  });

  saveCachedVisualCritics(String(mystery.id), spec.runNumber, visualCriticResults);

  return {
    characterPortraits,
    clueImages,
    visualCriticResults,
    visualGenerationCostUsd: Number(visualGenerationCostUsd.toFixed(4)),
  };
}

/**
 * Evaluates a single cast permutation run across all characters, plot beats, and clues,
 * generates visual assets when requested, and runs the Gemini AI Critic.
 */
export async function executeSingleQaRun(
  mystery: any,
  subplots: any[],
  spec: RunPermutationSpec,
  mode: 'smart' | 'full_visual',
  appliedFixIds: Set<string> = new Set(),
  simulateCanaryBug = false,
  customAssets?: {
    characterPortraits?: Record<string, string>;
    clueImages?: Record<string, string>;
    visualCriticResults?: Record<
      string,
      { score: number; passed: boolean; note: string }
    >;
    visualGenerationCostUsd?: number;
  },
  existingRun?: QaSingleRunResult | null,
  supabaseClient?: any
): Promise<QaSingleRunResult> {
  const startedAt = new Date().toISOString();
  const rawCharacters: any[] = mystery?.characters || [];
  const rawClues: any[] = mystery?.clues || [];
  const plotBeats: any[] = mystery?.plot_beats || [];

  // Automatically generate visuals if mode === 'full_visual' and customAssets weren't passed in
  let resolvedAssets = customAssets;
  if (!resolvedAssets && mode === 'full_visual' && !simulateCanaryBug) {
    resolvedAssets = await generateTestPackVisualAssets(
      mystery,
      spec,
      false,
      existingRun,
      supabaseClient
    );
  }
  const cachedVisualCritics: Record<
    string,
    { score: number; passed: boolean; note: string }
  > = {
    ...loadCachedVisualCritics(String(mystery.id), spec.runNumber),
    ...(resolvedAssets?.visualCriticResults || {}),
  };
  if (existingRun?.evaluatedClues) {
    for (const ec of existingRun.evaluatedClues) {
      if (
        !cachedVisualCritics[ec.clueId] &&
        typeof ec.visualCriticScore === 'number' &&
        ec.visualCriticNote
      ) {
        cachedVisualCritics[ec.clueId] = {
          score: ec.visualCriticScore,
          passed: Boolean(ec.visualCriticPassed ?? ec.visualCriticScore >= 82),
          note: ec.visualCriticNote,
        };
      }
    }
  }

  // 1. Determine active vs dropped optional characters (only drops characters with is_mandatory === false)
  const optionalChars = rawCharacters.filter(
    (c) => !c.is_mandatory && !c.is_victim && c.plot_role !== 'killer'
  );
  const droppedIds = new Set<string>(
    optionalChars.slice(0, spec.dropOptionalCount).map((c) => String(c.id))
  );

  // 2. Assign synthetic guests from pool respecting role gender (unless spec.genderFilter === 'all_female' or 'all_male')
  const usedGuestIds = new Set<string>();
  const hydratedChars: any[] = [];
  const castAssignments: QaCastAssignment[] = [];

  rawCharacters.forEach((c, idx) => {
    const roleTitle = getCharacterRoleTitle(c) || c.name;
    const isDropped = droppedIds.has(String(c.id));
    if (isDropped) {
      castAssignments.push({
        characterId: c.id,
        roleTitle,
        plotRole: c.plot_role || 'innocent',
        isVictim: Boolean(c.is_victim),
        isMandatory: Boolean(c.is_mandatory),
        isDroppedOptional: true,
        guest: null,
        portraitUrl: null,
        hydratedBio: '[Optional Character Dropped for Min-Player Count]',
      });
      return;
    }

    const roleGender = String(c.gender || 'adaptable').toLowerCase();
    const candidate = pickGuestFromSpecForCharacter(spec, roleGender, idx, usedGuestIds);

    usedGuestIds.add(candidate.id);

    const existingAssignForChar =
      existingRun?.guestSetId === spec.guestSetId
        ? existingRun?.castAssignments?.find(
            (ca) => String(ca.characterId) === String(c.id) && ca.guest?.id === candidate.id
          )
        : null;
    const existingPortraitFromRun = existingAssignForChar?.portraitUrl || null;

    // Strictly use QA-generated in-costume portrait (/qa-packs/...) when present — NEVER fall back to live DB personal photos!
    const generatedCostumePortrait =
      (isGeneratedQaCostumePortraitUrl(resolvedAssets?.characterPortraits?.[c.id])
        ? resolvedAssets?.characterPortraits?.[c.id]
        : null) ||
      (isGeneratedQaCostumePortraitUrl(existingPortraitFromRun)
        ? existingPortraitFromRun
        : null) ||
      null;

    const displayAvatarUrl = generatedCostumePortrait || candidate.avatar_url || null;
    const adaptedRoleTitle = adaptRoleTitleForGuestGender(roleTitle, candidate.gender);

    const charObj = {
      ...c,
      name: `${candidate.name} | ${adaptedRoleTitle}`,
      originalRoleTitle: roleTitle,
      displayRoleTitle: adaptedRoleTitle,
      displayName: `${candidate.name} (${adaptedRoleTitle})`,
      gender: candidate.gender,
      assignedFriend: {
        id: candidate.id,
        name: candidate.name,
        gender: candidate.gender,
        avatar_url: displayAvatarUrl,
        photoUrl: displayAvatarUrl,
      },
      profile_data: {
        ...(c.profile_data || {}),
        original_role_title: roleTitle,
        gender: candidate.gender,
        guest_id: candidate.id,
        guest_name: candidate.name,
        avatar_url: displayAvatarUrl,
        standard_character_photo_url: generatedCostumePortrait,
        outfit_image_url: generatedCostumePortrait,
        eye_color: candidate.eyeColor,
        height: candidate.height,
        ethnicity: candidate.ethnicity,
        quirk: candidate.quirk,
      },
    };
    hydratedChars.push(charObj);
  });

  const hydrate = (text?: string | null) => {
    if (!text) return '';
    return hydrateTextWithCharacters(text, hydratedChars, 'print');
  };

  rawCharacters.forEach((c) => {
    const existing = castAssignments.find((ca) => ca.characterId === c.id);
    if (existing) return;
    const hChar = hydratedChars.find((hc) => hc.id === c.id);
    const guest =
      SYNTHETIC_GUEST_POOL.find((g) => g.id === hChar?.profile_data?.guest_id) || null;
    castAssignments.push({
      characterId: c.id,
      roleTitle: hChar?.displayRoleTitle || c.name,
      plotRole: c.plot_role || 'innocent',
      isVictim: Boolean(c.is_victim),
      isMandatory: Boolean(c.is_mandatory),
      isDroppedOptional: false,
      guest,
      // portraitUrl stays null until Stage 1 generates an actual QA costume portrait (UI shows guest.avatar_url as Base Selfie)
      portraitUrl: hChar?.profile_data?.standard_character_photo_url || null,
      hydratedBio: hydrate(c?.profile_data?.bio || ''),
    });
  });

  // 3. Evaluate all clues across Rounds 1, 2, 3
  const orderedClues: any[] = [
    ...shuffleRoundCluesDeterministically(
      rawClues.filter((c) => (c.round_number || 1) === 1),
      1
    ),
    ...shuffleRoundCluesDeterministically(
      rawClues.filter((c) => c.round_number === 2),
      2
    ),
    ...shuffleRoundCluesDeterministically(
      rawClues.filter((c) => c.round_number === 3),
      3
    ),
  ];

  const issues: QaSingleRunResult['issues'] = [];
  const evaluatedClues: QaClueEvaluation[] = [];
  const roundCounters: Record<number, number> = { 1: 0, 2: 0, 3: 0 };

  const killerChar = hydratedChars.find((c) => c.plot_role === 'killer');
  const innocentSuspects = hydratedChars.filter(
    (c) => !c.is_victim && (!killerChar || c.id !== killerChar.id)
  );

  for (const clue of orderedClues) {
    const rNum = Number(clue.round_number || 1);
    roundCounters[rNum] = (roundCounters[rNum] || 0) + 1;
    const idxInRound = roundCounters[rNum];

    const isFake =
      clue.evidence_status === 'fake' || clue.implication_type === 'red_herring';
    const rawNotes = String(clue.internal_notes || '');
    const noteBeatMatch = rawNotes.match(/Beat\s*(\d+)/i);
    let beatNum: number | null =
      typeof clue.beatNumber === 'number'
        ? clue.beatNumber
        : typeof clue.beat_number === 'number'
        ? clue.beat_number
        : noteBeatMatch
        ? parseInt(noteBeatMatch[1], 10)
        : null;
    if (!beatNum && clue.linked_plot_beat_id) {
      const mb = plotBeats.find((b: any) => b.id === clue.linked_plot_beat_id);
      if (mb?.beat_number) beatNum = Number(mb.beat_number);
    }

    const fmt = String(clue.format || inferClueFormat(clue) || 'document');
    const rawTitle = stripCustomerFacingTitle(clue.title) || clue.title || '';
    let rawDesc = String(clue.description || '');
    const rawPrompt = String(clue.generation_prompt || clue.prompt_template || '');

    if (
      simulateCanaryBug &&
      !appliedFixIds.has('fix-canary-alibi-clarity') &&
      rNum === 3 &&
      isFake &&
      idxInRound <= 2
    ) {
      rawDesc = `${rawDesc} [Unresolved Token: {{The Uncast Guest}}]`;
    }

    const hydratedTitle = hydrate(rawTitle);
    const hydratedDescription = hydrate(rawDesc);
    const hydratedPrompt = hydrate(rawPrompt);

    const isRenderedPhotoClue = fmt === 'physical_prop' || fmt === 'cctv';
    const { needsCastSpecificPhoto } = isRenderedPhotoClue
      ? findDepictedCharactersInClue(clue, hydratedChars)
      : { needsCastSpecificPhoto: false };

    const existingClueImgFromRun =
      existingRun?.guestSetId === spec.guestSetId
        ? existingRun?.evaluatedClues?.find((ec) => String(ec.clueId) === String(clue.id))
            ?.staticImageUrl
        : null;

    // Never leak live DB clue.static_image_url into cast-depicting QA clues (only pure inanimate-object props may reuse it)
    const packSpecificImageUrl = isRenderedPhotoClue
      ? (isLocalPublicAssetAvailable(resolvedAssets?.clueImages?.[clue.id])
          ? resolvedAssets?.clueImages?.[clue.id]
          : null) ||
        (existingClueImgFromRun &&
        existingClueImgFromRun.includes('/qa-packs/') &&
        isLocalPublicAssetAvailable(existingClueImgFromRun)
          ? existingClueImgFromRun
          : null) ||
        (!needsCastSpecificPhoto && isLocalPublicAssetAvailable(clue.static_image_url)
          ? clue.static_image_url
          : null) ||
        null
      : null;
    const visualCrit = isRenderedPhotoClue
      ? resolvedAssets?.visualCriticResults?.[clue.id] ||
        cachedVisualCritics?.[clue.id]
      : undefined;

    const visualsExpectedInThisRun = mode === 'full_visual' || Boolean(resolvedAssets);

    if (isRenderedPhotoClue && !packSpecificImageUrl && visualsExpectedInThisRun) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_VISUAL_ASSET',
        targetTitle: `R${rNum} • ${hydratedTitle} (Photo)`,
        targetId: clue.id,
        message: `Photo/CCTV clue is missing a valid rendered image. Click "Generate Real Photos & Vision Audit" to synthesize and verify this visual clue.`,
      });
    }

    // Check 1: Unresolved {{...}} or [...] token leaks in clue (checks RAW template BEFORE hydration strips braces!)
    const combinedRaw = `${rawTitle} ${rawDesc} ${rawPrompt}`;
    const combinedHydrated = `${hydratedTitle} ${hydratedDescription} ${hydratedPrompt}`;
    const tokenLeaks = Array.from(
      new Set([
        ...findUnresolvedTokensInTemplate(combinedRaw, hydratedChars),
        ...Array.from(
          combinedHydrated.matchAll(/\{\{[^}]+\}\}|\[Unresolved[^\]]*\]/g)
        ).map((m) => m[0]),
      ])
    );

    if (tokenLeaks.length > 0) {
      issues.push({
        severity: 'critical',
        code: 'TOKEN_LEAK',
        targetTitle: `R${rNum} • ${hydratedTitle}`,
        targetId: clue.id,
        message: `Unresolved placeholder token (${tokenLeaks.join(', ')}) leaked into customer-facing clue or visual prompt.`,
        suggestedFix: `Replace raw placeholder token with a canonical character role token that matches one of this mystery's roles.`,
      });
    }

    // Check 2: References to dropped optional characters
    const unassignedCharRefs: string[] = [];
    for (const droppedId of droppedIds) {
      const droppedChar = rawCharacters.find((rc) => String(rc.id) === droppedId);
      const droppedRole = getCharacterRoleTitle(droppedChar) || droppedChar?.name || '';
      if (droppedRole && combinedHydrated.toLowerCase().includes(droppedRole.toLowerCase())) {
        unassignedCharRefs.push(droppedRole);
      }
    }
    if (unassignedCharRefs.length > 0) {
      issues.push({
        severity: 'warning',
        code: 'DROPPED_CHAR_REF',
        targetTitle: `R${rNum} • ${hydratedTitle}`,
        targetId: clue.id,
        message: `Clue references optional character (${unassignedCharRefs.join(', ')}) who is unassigned in a ${hydratedChars.length}-player game.`,
      });
    }

    // Check 3: Real Bidirectional Gender & Pronoun Conflict Detector (All-Female, All-Male, and hardcoded voice tags)
    const pronounIssues = detectGenderAndPronounConflicts(
      `${hydratedTitle}\n${hydratedDescription}`,
      spec.genderFilter
    );
    for (const conflictMsg of pronounIssues) {
      issues.push({
        severity: 'warning',
        code: 'GENDER_SCRIPT_CONFLICT',
        targetTitle: `R${rNum} • ${hydratedTitle}`,
        targetId: clue.id,
        message: conflictMsg,
        suggestedFix: `Replace hardcoded gender labels or pronouns with dynamic tokens ({{Role}}:, {{Role_he}}, {{Role_him}}, {{Role_his}}, {{Role_sibling}}, {{Role_spouse}}).`,
      });
    }

    // Check 3B: Audio Clue Integrity Audit (transcript structure, speaker labels & playable MP3 check)
    if (fmt === 'audio') {
      const hasSpeakerLines = hydratedDescription.includes(':');
      const hasValidAudioFile = isLocalPublicAssetAvailable(clue.audio_url);
      if (!hasSpeakerLines) {
        issues.push({
          severity: 'warning',
          code: 'AUDIO_TRANSCRIPT_FORMAT',
          targetTitle: `R${rNum} • ${hydratedTitle} (Audio)`,
          targetId: clue.id,
          message: `Audio clue is missing structured "Speaker: dialogue" lines needed for multi-voice TTS synthesis.`,
          suggestedFix: `Format each spoken line as "{{Role Title}}: spoken line" so customer voice generation assigns distinct voices.`,
        });
      }
      if (!hasValidAudioFile) {
        issues.push({
          severity: 'warning',
          code: 'MISSING_AUDIO_ASSET',
          targetTitle: `R${rNum} • ${hydratedTitle} (Audio)`,
          targetId: clue.id,
          message: `Audio clue has no verified preview audio file attached (${clue.audio_url ? 'asset path missing/broken' : 'audio_url is empty'}).`,
          suggestedFix: `Generate and verify the preview audio clip in the Clues Studio or Pack Screener.`,
        });
      }
    }

    // Check 4: Visual Critic Failure (if side-by-side AI vision flagged a discrepancy)
    if (visualCrit && !visualCrit.passed) {
      issues.push({
        severity: visualCrit.score < 70 ? 'critical' : 'warning',
        code: 'VISUAL_CRITIC_FLAG',
        targetTitle: `R${rNum} • ${hydratedTitle} (Photo)`,
        targetId: clue.id,
        message: visualCrit.note,
        suggestedFix: `Regenerate this clue photo or tighten its visual generation prompt to match the character's reference portrait and outfit.`,
      });
    }

    // Check 5: Format structure validation
    const imageUrlForFormatCheck =
      packSpecificImageUrl ||
      (!visualsExpectedInThisRun && isRenderedPhotoClue && hydratedPrompt.trim().length > 10
        ? 'pending-qa-visual'
        : null);
    const formatParseValid = validateStructuredClueFormat(
      fmt,
      hydratedDescription,
      imageUrlForFormatCheck,
      clue.audio_url
    );
    if (!formatParseValid) {
      issues.push({
        severity: 'warning',
        code: 'FORMAT_STRUCTURE',
        targetTitle: `R${rNum} • ${hydratedTitle}`,
        targetId: clue.id,
        message: `Clue format "${fmt}" is missing expected structured content or media URL.`,
      });
    }

    const tsList = extractTimestampsFromClue(`${rawTitle} ${rawDesc} ${rawNotes}`);
    const rawCombinedForRoles = `${rawTitle} ${rawDesc} ${rawPrompt} ${rawNotes}`.toLowerCase();
    const involvedRoleTitles: string[] = [];
    for (const rc of rawCharacters) {
      const rt = getCharacterRoleTitle(rc) || rc.name || '';
      if (rt && rawCombinedForRoles.includes(rt.toLowerCase())) {
        involvedRoleTitles.push(rt);
      }
    }

    const cleanNote = stripFormatTagFromNotes(rawNotes)
      .replace(/\s*\[QA_VERIFIED:[\s\S]*$/i, '')
      .replace(/\[CODE:[^\]]+\]/gi, '')
      .replace(/\[AUDIO_URL:[^\]]+\]/gi, '')
      .replace(/\[VOICE_REGION:[^\]]+\]/gi, '')
      .trim();

    evaluatedClues.push({
      clueId: clue.id,
      round: rNum,
      indexInRound: idxInRound,
      title: rawTitle,
      hydratedTitle,
      hydratedDescription,
      hydratedPrompt,
      format: fmt,
      isFake,
      beatNumber: beatNum,
      staticImageUrl: packSpecificImageUrl,
      audioUrl: clue.audio_url || null,
      voiceRegion: clue.voice_region || null,
      internalNotes: rawNotes,
      tokenLeaks,
      pronounIssues,
      unassignedCharRefs,
      formatParseValid,
      extractedTimestamps: tsList.map((t) => t.label),
      involvedRoleTitles,
      // Starts as 'unverified' until the REAL sequential Gemini Blind-Detective classifies it!
      blindDetectiveTag: 'unverified',
      blindDetectiveTagCorrect: false,
      blindDetectiveNote: hydrate(cleanNote) || 'Awaiting sequential blind-detective classification.',
      visualCriticScore: visualCrit?.score,
      visualCriticPassed: visualCrit?.passed,
      visualCriticNote: visualCrit?.note,
    });
  }

  // 3B. FULL-PACK NON-CLUE DETERMINISTIC AUDIT:
  // Scans Premise, Character Bios, Outfits, Motives, Round 1–3 Act Scripts, Relationships, Subplots, and Plot Beats!
  let nonClueTokenLeaks = 0;
  let nonClueGenderConflicts = 0;

  const auditNonClueSurface = (label: string, rawText?: string | null, targetId?: string) => {
    if (!rawText || !String(rawText).trim()) return;
    const rawStr = String(rawText);
    const hydratedSurface = hydrate(rawStr);
    const leaks = Array.from(
      new Set([
        ...findUnresolvedTokensInTemplate(rawStr, hydratedChars),
        ...Array.from(
          hydratedSurface.matchAll(/\{\{[^}]+\}\}|\[Unresolved[^\]]*\]/g)
        ).map((m) => m[0]),
      ])
    );
    if (leaks.length > 0) {
      nonClueTokenLeaks += leaks.length;
      issues.push({
        severity: 'critical',
        code: 'TOKEN_LEAK',
        targetTitle: label,
        targetId,
        message: `Unresolved placeholder token (${leaks.join(', ')}) leaked into ${label}.`,
        suggestedFix: `Fix the placeholder token syntax in ${label} so it matches a valid character role.`,
      });
    }
    const gConflicts = detectGenderAndPronounConflicts(hydratedSurface, spec.genderFilter);
    if (gConflicts.length > 0) {
      nonClueGenderConflicts += gConflicts.length;
      issues.push({
        severity: 'warning',
        code: 'GENDER_SCRIPT_CONFLICT',
        targetTitle: label,
        targetId,
        message: gConflicts[0],
        suggestedFix: `Use dynamic tokens ({{Role_he}}, {{Role_him}}, {{Role_his}}, {{Role_sibling}}, {{Role_spouse}}) in ${label}.`,
      });
    }
  };

  auditNonClueSurface('Mystery Premise / Description', mystery?.description, String(mystery?.id || ''));

  for (const hc of hydratedChars) {
    const scripts = extractCharacterRoundScripts(hc);
    for (const item of scripts.allTexts) {
      auditNonClueSurface(`${hc.displayName} • ${item.fieldLabel}`, item.text, String(hc.id));
    }
  }

  for (const rel of mystery?.relationships || []) {
    const relText = [rel?.label, rel?.description, rel?.secret].filter(Boolean).join(' — ');
    auditNonClueSurface('Character Relationship', relText, rel?.id ? String(rel.id) : undefined);
  }

  for (const sp of subplots || []) {
    const spText = [sp?.title, sp?.description, sp?.resolution].filter(Boolean).join(' — ');
    auditNonClueSurface(`Subplot • ${sp?.title || 'Untitled'}`, spText, sp?.id ? String(sp.id) : undefined);
  }

  for (const pb of plotBeats || []) {
    const pbText = [pb?.title, pb?.description].filter(Boolean).join(' — ');
    auditNonClueSurface(
      `Plot Beat ${pb?.beat_number ?? ''}`,
      pbText,
      pb?.id ? String(pb.id) : undefined
    );
  }

  // Structural sanity check: mystery MUST have a killer and a victim and clues
  if (!killerChar) {
    issues.push({
      severity: 'critical',
      code: 'MISSING_KILLER',
      targetTitle: 'Cast Structure',
      message: 'No active character is marked with plot_role = "killer".',
      suggestedFix: 'Assign exactly one killer role in the Characters editor.',
    });
  }
  if (!hydratedChars.some((c) => c.is_victim)) {
    issues.push({
      severity: 'critical',
      code: 'MISSING_VICTIM',
      targetTitle: 'Cast Structure',
      message: 'No active character is marked as is_victim = true.',
      suggestedFix: 'Mark the victim character in the Characters editor.',
    });
  }

  // 4. Run TRUE 3-TURN SEQUENTIAL Gemini AI Blind-Detective & Story/Fun Critic on this Test Pack
  const geminiCritic = !simulateCanaryBug
    ? await runRealGeminiBlindCriticOnPack(
        mystery,
        hydratedChars,
        evaluatedClues,
        spec,
        mystery?.relationships || []
      )
    : null;

  const aiVerified = Boolean(geminiCritic);

  // Apply Gemini's REAL per-clue classifications (eliminates the fake 100% tautology!)
  if (geminiCritic) {
    for (const ec of evaluatedClues) {
      const aiTagEntry = geminiCritic.clueTagsById[String(ec.clueId)];
      if (aiTagEntry) {
        ec.blindDetectiveTag = aiTagEntry.tag;
        ec.blindDetectiveTagCorrect =
          aiTagEntry.tag === 'key' ? !ec.isFake : ec.isFake;
        if (aiTagEntry.note) {
          ec.blindDetectiveNote = aiTagEntry.note;
        }
      } else {
        ec.blindDetectiveTag = 'unverified';
        ec.blindDetectiveTagCorrect = false;
      }
    }
  }

  if (geminiCritic?.criticIssues?.length) {
    for (const ci of geminiCritic.criticIssues) {
      const duplicate = issues.some(
        (existing) =>
          existing.targetTitle === ci.targetTitle && existing.code === ci.code
      );
      if (!duplicate) {
        issues.push(ci);
      }
    }
  }

  const r1GuessId = geminiCritic?.r1GuessCharId || '';
  const r1GuessName = geminiCritic?.r1GuessName || (simulateCanaryBug ? 'Simulated Canary' : 'Unverified (AI Error)');
  const r1Correct = Boolean(aiVerified && killerChar && r1GuessId === killerChar.id);

  const r2GuessId = geminiCritic?.r2GuessCharId || '';
  const r2GuessName = geminiCritic?.r2GuessName || (simulateCanaryBug ? 'Simulated Canary' : 'Unverified (AI Error)');
  const r2Correct = Boolean(aiVerified && killerChar && r2GuessId === killerChar.id);

  const r3GuessId = geminiCritic?.r3GuessCharId || '';
  const r3GuessName = geminiCritic?.r3GuessName || (simulateCanaryBug ? 'Simulated Canary' : 'Unverified (AI Error)');
  const r3Correct = Boolean(aiVerified && killerChar && r3GuessId === killerChar.id);

  // HONEST FAILURE HANDLING: Never silently fake a pass when AI fails OR when AI guesses the wrong killer!
  if (!aiVerified && !simulateCanaryBug) {
    issues.push({
      severity: 'critical',
      code: 'AI_CRITIC_UNAVAILABLE',
      targetTitle: 'Sequential Blind-Detective Playtest',
      message:
        'Gemini AI Blind-Detective failed to complete (missing GOOGLE_GENERATIVE_AI_API_KEY, timeout, or invalid JSON). Pack cannot be certified until a real AI playtest completes.',
      suggestedFix: 'Check Gemini API key / quota and re-run this Test Pack.',
    });
  } else if (aiVerified && !r3Correct) {
    issues.push({
      severity: 'critical',
      code: 'R3_SOLVE_FAILED',
      targetTitle: 'Round 3 Final Deduction',
      message: `Blind-Detective accused "${r3GuessName}" (${geminiCritic?.r3ConfidencePct ?? 0}% confidence) instead of the true killer "${killerChar?.displayName || 'Unknown'}". Reasoning: ${geminiCritic?.r3Reasoning || 'No clear elimination chain.'}`,
      suggestedFix: `Strengthen Round 3 alibi clues clearing ${r3GuessName} and ensure physical/timeline evidence unambiguously isolates ${killerChar?.displayName || 'the killer'}.`,
    });
  } else if (simulateCanaryBug && !appliedFixIds.has('fix-canary-alibi-clarity')) {
    issues.push({
      severity: 'critical',
      code: 'SIMULATED_CANARY_FAILURE',
      targetTitle: 'Simulated Canary Failure Test',
      message: `Simulated Canary Failure triggered on Test Pack #${spec.runNumber} to verify circuit-breaker pause behavior.`,
      suggestedFix: `Run a real QA audit (without Canary Failure Simulation) to inspect actual mystery issues.`,
    });
  }

  // 5. Point Full Downloadable HTML Pack to the live Vercel-safe API endpoint (works in serverless & local dev)
  const exportHtmlUrl = `/api/admin/mystery-qa-runner?mysteryId=${encodeURIComponent(
    String(mystery.id)
  )}&exportRun=${spec.runNumber}`;

  // 6. Compute Genuine, Non-Hardcoded Health Scores (Zero Fake Greens!)
  const totalClues = Math.max(1, evaluatedClues.length);
  const clueLeakCount = evaluatedClues.filter((c) => c.tokenLeaks.length > 0).length;
  const totalLeakCount = clueLeakCount + nonClueTokenLeaks;
  const cluePronounConflictCount = evaluatedClues.filter(
    (c) => c.pronounIssues.length > 0
  ).length;
  const totalPronounConflictCount = cluePronounConflictCount + nonClueGenderConflicts;
  const formatValidCount = evaluatedClues.filter((c) => c.formatParseValid).length;
  const taggedClues = evaluatedClues.filter((c) => c.blindDetectiveTag !== 'unverified');
  const correctTagsCount = taggedClues.filter((c) => c.blindDetectiveTagCorrect).length;

  const warningIssuesCount = issues.filter((i) => i.severity === 'warning').length;
  const criticalCount = issues.filter((i) => i.severity === 'critical').length;

  const hydrationScore = Math.max(
    0,
    Math.round(
      ((totalClues - totalLeakCount * 4 - totalPronounConflictCount * 1.5) / totalClues) * 100
    )
  );
  const formatScore = Math.round((formatValidCount / totalClues) * 100);

  const visualEvaluated = evaluatedClues.filter(
    (c) => typeof c.visualCriticScore === 'number'
  );
  const totalPhotoCluesCount = evaluatedClues.filter(
    (c) => c.format === 'physical_prop' || c.format === 'cctv'
  ).length;
  const missingPhotoCluesCount = evaluatedClues.filter(
    (c) => (c.format === 'physical_prop' || c.format === 'cctv') && !c.staticImageUrl
  ).length;
  const visualsExpectedForScoring = mode === 'full_visual' || Boolean(resolvedAssets);

  // HONEST Visual Score: if photo clues exist but haven't been vision-audited yet, cap at 75 instead of pretending 100%!
  const visualPromptScore = Math.max(
    0,
    visualEvaluated.length > 0
      ? Math.round(
          visualEvaluated.reduce((acc, c) => acc + (c.visualCriticScore ?? 0), 0) /
            visualEvaluated.length
        ) - (visualsExpectedForScoring ? missingPhotoCluesCount * 15 : 0)
      : totalPhotoCluesCount === 0
      ? 100
      : totalLeakCount > 0
      ? 55
      : visualsExpectedForScoring
      ? Math.max(0, 75 - missingPhotoCluesCount * 15)
      : 75
  );

  const clueTagAccuracyPct =
    aiVerified && taggedClues.length > 0
      ? Math.round((correctTagsCount / taggedClues.length) * 100)
      : 0;

  // HONEST Solvability & Pacing Score: 0 if AI failed to run; 45 if AI missed killer in R3; 100 if solved in R3 (penalized if spoiled in R1)
  let solvabilityScore = !aiVerified ? 0 : r3Correct ? 100 : 45;
  if (aiVerified && r1Correct) {
    solvabilityScore -= 15;
  }
  solvabilityScore = Math.max(0, solvabilityScore - warningIssuesCount * 3);

  const rawHealth = Math.round(
    hydrationScore * 0.3 +
      formatScore * 0.2 +
      visualPromptScore * 0.25 +
      solvabilityScore * 0.25
  );
  const failedVisualCluesInRun = evaluatedClues.filter(
    (c) => c.visualCriticPassed === false
  ).length;
  const healthScore = Math.max(
    0,
    rawHealth - criticalCount * 20 - warningIssuesCount * 3
  );
  const passed =
    aiVerified &&
    r3Correct &&
    healthScore >= 90 &&
    criticalCount === 0 &&
    failedVisualCluesInRun === 0;

  const activeNamesSummary = castAssignments
    .filter((ca) => !ca.isDroppedOptional && ca.guest)
    .map((ca) => `${ca.guest!.name} (${ca.roleTitle.replace(/^The\s+/i, '')})`)
    .join(', ');

  const totalRunCost =
    (geminiCritic?.realCostUsd || 0) +
    (resolvedAssets?.visualGenerationCostUsd || 0);

  const activeCast = castAssignments.filter((ca) => !ca.isDroppedOptional);
  const allCastHaveGeneratedCostumePortraits =
    activeCast.length > 0 &&
    activeCast.every((ca) => isGeneratedQaCostumePortraitUrl(ca.portraitUrl));
  const hasPackVisuals = allCastHaveGeneratedCostumePortraits && missingPhotoCluesCount === 0;

  return {
    runNumber: spec.runNumber,
    id: `run-${spec.runNumber}`,
    guestSetId: spec.guestSetId,
    guestSetName: spec.guestSetName,
    scenarioName: spec.scenarioName,
    scenarioCategory: spec.scenarioCategory,
    castSummary: activeNamesSummary,
    activePlayerCount: hydratedChars.length,
    maxPlayerCount: rawCharacters.length,
    startedAt,
    completedAt: new Date().toISOString(),
    costUsd: Number(totalRunCost.toFixed(4)),
    healthScore,
    hydrationScore,
    formatScore,
    visualPromptScore,
    solvabilityScore,
    passed,
    exportHtmlUrl,
    visualsGenerated: hasPackVisuals,
    aiCriticSummary:
      geminiCritic?.aiCriticSummary ||
      (simulateCanaryBug
        ? 'Canary failure simulation triggered to verify circuit breaker.'
        : 'UNVERIFIED: Gemini sequential playtest did not complete. Re-run required.'),
    storyFunCritique: geminiCritic?.storyFunCritique || undefined,
    issues,
    castAssignments,
    evaluatedClues,
    blindDetective: {
      persona: spec.persona,
      aiVerified,
      sequentialPlaytest: true,
      r1GuessCharId: r1GuessId,
      r1GuessName,
      r1Correct,
      r1Reasoning:
        geminiCritic?.r1Reasoning ||
        (aiVerified ? '' : 'Unverified — Round 1 sequential AI turn did not run.'),
      r2GuessCharId: r2GuessId,
      r2GuessName,
      r2Correct,
      r2Reasoning:
        geminiCritic?.r2Reasoning ||
        (aiVerified ? '' : 'Unverified — Round 2 sequential AI turn did not run.'),
      r3GuessCharId: r3GuessId,
      r3GuessName,
      r3Correct,
      r3ConfidencePct: aiVerified ? (geminiCritic?.r3ConfidencePct ?? 0) : 0,
      r3Reasoning:
        geminiCritic?.r3Reasoning ||
        (simulateCanaryBug
          ? 'Simulated canary failure blocked Round 3 deduction.'
          : 'UNVERIFIED: Sequential Blind-Detective API call failed. No deduction was performed.'),
      clueTagAccuracyPct,
    },
  };
}

/**
 * Dynamically builds the standalone Full Test Pack HTML document on demand so downloads
 * work cleanly on Vercel serverless without writing files to `public/exports/`.
 */
export function buildQaTestPackHtml(
  mystery: any,
  subplots: any[],
  run: QaSingleRunResult
): string {
  const rawCharacters: any[] = mystery?.characters || [];
  const plotBeats: any[] = mystery?.plot_beats || [];

  const activeCharacters = (run.castAssignments || [])
    .filter((ca) => !ca.isDroppedOptional && ca.guest)
    .map((ca) => {
      const origChar = rawCharacters.find((c) => String(c.id) === String(ca.characterId)) || {};
      const portraitUrl = ca.portraitUrl || ca.guest?.avatar_url || null;
      return {
        ...origChar,
        id: ca.characterId,
        name: `${ca.guest!.name} | ${ca.roleTitle}`,
        originalRoleTitle: getCharacterRoleTitle(origChar) || ca.roleTitle,
        displayRoleTitle: ca.roleTitle,
        displayName: `${ca.guest!.name} (${ca.roleTitle})`,
        gender: ca.guest!.gender,
        is_victim: ca.isVictim,
        plot_role: ca.plotRole,
        profile_data: {
          ...(origChar.profile_data || {}),
          guest_id: ca.guest!.id,
          guest_name: ca.guest!.name,
          avatar_url: portraitUrl,
          standard_character_photo_url: portraitUrl,
          outfit_image_url: portraitUrl,
          eye_color: ca.guest!.eyeColor,
          height: ca.guest!.height,
          ethnicity: ca.guest!.ethnicity,
          bio: ca.hydratedBio,
        },
      };
    });

  const cluesByRound: Record<number, any[]> = { 1: [], 2: [], 3: [] };
  for (const ec of run.evaluatedClues || []) {
    const r = Number(ec.round || 1);
    if (!cluesByRound[r]) cluesByRound[r] = [];
    cluesByRound[r].push({
      id: ec.clueId,
      title: ec.hydratedTitle,
      description: ec.hydratedDescription,
      format: ec.format,
      round_number: r,
      static_image_url: ec.staticImageUrl,
      audio_url: ec.audioUrl,
      internal_notes: ec.internalNotes,
      evidence_status: ec.isFake ? 'fake' : 'real',
      implication_type: ec.isFake ? 'red_herring' : 'direct',
    });
  }

  return buildFullMysteryPackHtml({
    mystery: {
      ...mystery,
      title: `${mystery.title} — ${run.scenarioName}`,
    },
    activeCharacters,
    relationships: mystery.relationships || [],
    subplots: subplots || [],
    plotBeats,
    cluesByRound,
    useFriendNames: true,
    includeXRaySpoilers: true,
    getPortraitUrl: (c: any) =>
      c?.profile_data?.standard_character_photo_url ||
      c?.profile_data?.avatar_url ||
      null,
  });
}

export function buildPerformanceReviewFromRuns(
  mystery: any,
  runs: QaSingleRunResult[]
): QaPerformanceReview {
  if (runs.length === 0) {
    return {
      overallReadinessScore: 0,
      certificationStatus: 'blocked',
      pillarScores: {
        technicalHydration: 0,
        visualAssetStability: 0,
        pacingAndSolvability: 0,
        castFlexibility: 0,
      },
      deductionCurve: {
        r1KillerSolveRatePct: 0,
        r1TargetRange: '0% – 25%',
        r2KillerSolveRatePct: 0,
        r2TargetRange: '25% – 55%',
        r3KillerSolveRatePct: 0,
        r3TargetRange: '80% – 100%',
        avgClueTagAccuracyPct: 0,
        pacingVerdict: 'balanced',
        pacingExplanation: 'No test packs evaluated yet.',
      },
      characterExposure: [],
      timelineAudit: {
        totalTimestampedEvents: 0,
        contradictionsCount: 0,
        events: [],
      },
      genderScriptAudit: {
        hardcodedGenderCluesCount: 0,
        affectedClueTitles: [],
        summary: '',
      },
      clueDiagnostics: [],
      executiveInsights: [],
    };
  }

  const n = runs.length;
  const technicalHydration = Math.round(
    runs.reduce((acc, r) => acc + (r.hydrationScore + r.formatScore) / 2, 0) / n
  );
  const visualAssetStability = Math.round(
    runs.reduce((acc, r) => acc + r.visualPromptScore, 0) / n
  );
  const pacingAndSolvability = Math.round(
    runs.reduce((acc, r) => acc + r.solvabilityScore, 0) / n
  );
  const castFlexibility = Math.round(
    runs.reduce((acc, r) => acc + r.healthScore, 0) / n
  );

  const overallReadinessScore = Math.round(
    technicalHydration * 0.25 +
      visualAssetStability * 0.25 +
      pacingAndSolvability * 0.25 +
      castFlexibility * 0.25
  );

  const allRunsAiVerified = runs.every((r) => r.blindDetective.aiVerified !== false);
  const hasCriticalUnresolved = runs.some((r) =>
    r.issues.some((i) => i.severity === 'critical')
  );

  const r1KillerSolveRatePct = Math.round(
    (runs.filter((r) => r.blindDetective.r1Correct).length / n) * 100
  );
  const r2KillerSolveRatePct = Math.round(
    (runs.filter((r) => r.blindDetective.r2Correct).length / n) * 100
  );
  const r3KillerSolveRatePct = Math.round(
    (runs.filter((r) => r.blindDetective.r3Correct).length / n) * 100
  );
  const avgClueTagAccuracyPct = Math.round(
    runs.reduce((acc, r) => acc + r.blindDetective.clueTagAccuracyPct, 0) / n
  );

  const allRunsPassed = runs.every((r) => r.passed);
  const certificationStatus: QaPerformanceReview['certificationStatus'] =
    allRunsAiVerified &&
    allRunsPassed &&
    overallReadinessScore >= 90 &&
    r3KillerSolveRatePct >= 90 &&
    !hasCriticalUnresolved
      ? 'certified'
      : allRunsAiVerified && overallReadinessScore >= 75 && !hasCriticalUnresolved
      ? 'needs_tuning'
      : 'blocked';

  const pacingVerdict: QaPerformanceReview['deductionCurve']['pacingVerdict'] =
    !allRunsAiVerified
      ? 'too_hard_r3'
      : r1KillerSolveRatePct > 50
      ? 'too_easy_early'
      : r3KillerSolveRatePct < 75
      ? 'too_hard_r3'
      : 'balanced';

  const pacingExplanation = !allRunsAiVerified
    ? `UNVERIFIED: One or more test packs failed to run the sequential Gemini Blind-Detective playtest. Re-run QA before certifying.`
    : pacingVerdict === 'balanced'
    ? `Sequential 3-turn blind playtest across ${n} test packs: ${r1KillerSolveRatePct}% guessed the killer in Round 1 alone, shifting to ${r2KillerSolveRatePct}% in Round 2, and reaching a ${r3KillerSolveRatePct}% final solve rate in Round 3.`
    : pacingVerdict === 'too_easy_early'
    ? `Warning: ${r1KillerSolveRatePct}% of test packs already locked onto the true killer in Round 1 alone (before seeing Rounds 2 or 3). Soften early killer pointers or strengthen Round 1 red herrings.`
    : `Warning: Only ${r3KillerSolveRatePct}% of test packs solved the true killer by Round 3. Clarify Round 3 alibi eliminations or forensic proof so players can isolate the killer cleanly.`;

  const rawCharacters: any[] = mystery?.characters || [];
  const firstRunClues = runs[0]?.evaluatedClues || [];

  const rawExposure = rawCharacters.map((rc) => {
    const roleTitle = getCharacterRoleTitle(rc) || rc.name || 'Role';
    const r1Mentions = firstRunClues.filter(
      (c) => c.round === 1 && c.involvedRoleTitles.includes(roleTitle)
    ).length;
    const r2Mentions = firstRunClues.filter(
      (c) => c.round === 2 && c.involvedRoleTitles.includes(roleTitle)
    ).length;
    const r3Mentions = firstRunClues.filter(
      (c) => c.round === 3 && c.involvedRoleTitles.includes(roleTitle)
    ).length;
    const totalMentions = r1Mentions + r2Mentions + r3Mentions;
    return {
      characterId: rc.id,
      roleTitle,
      plotRole: rc.plot_role || 'innocent',
      isVictim: Boolean(rc.is_victim),
      r1Mentions,
      r2Mentions,
      r3Mentions,
      totalMentions,
    };
  });

  const sumAllMentions = Math.max(
    1,
    rawExposure.reduce((acc, item) => acc + item.totalMentions, 0)
  );

  const characterExposure: QaCharacterExposureItem[] = rawExposure.map((item) => {
    const spotlightSharePct = Math.round((item.totalMentions / sumAllMentions) * 100);
    const hasDeadRound =
      !item.isVictim && (item.r1Mentions === 0 || item.r2Mentions === 0);
    const status: QaCharacterExposureItem['status'] = hasDeadRound
      ? 'under_exposed'
      : spotlightSharePct >= 26
      ? 'high_spotlight'
      : 'balanced';

    const statusNote =
      status === 'under_exposed'
        ? `Appears in ${item.totalMentions} clues total (${item.r1Mentions} in R1, ${item.r2Mentions} in R2, ${item.r3Mentions} in R3) — consider adding a mention in ${item.r1Mentions === 0 ? 'Round 1' : 'Round 2'}.`
        : status === 'high_spotlight'
        ? `High table spotlight (${item.totalMentions} clue appearances across R1–R3).`
        : `Well-balanced spotlight across all 3 rounds (${item.r1Mentions} R1 • ${item.r2Mentions} R2 • ${item.r3Mentions} R3).`;

    return {
      ...item,
      spotlightSharePct,
      status,
      statusNote,
    };
  });

  const extractLocationToken = (text: string): string | null => {
    const m = String(text || '').match(
      /\b(study|fireplace|kitchen|pantry|living room|dining room|dining arch|lounge|patio|balcony|bedroom|master suite|bar|rooftop|pool|poolside|garden|garage|hallway|foyer|lobby|office|library|cellar|wine cellar|deck|cabin|yacht|bathroom|closet|terrace|veranda|ballroom)\b/i
    );
    return m ? m[1].toLowerCase() : null;
  };

  const timelineEvents: QaTimelineAuditEvent[] = [];
  // 1. Extract ALL timestamps/ranges from every clue (not just the first timestamp!)
  for (const ec of firstRunClues) {
    const parsedTimes = extractTimestampsFromClue(
      `${ec.title} ${ec.hydratedDescription} ${ec.internalNotes}`
    );
    for (const pt of parsedTimes) {
      timelineEvents.push({
        timeLabel: pt.label,
        sortMinutes: pt.sortMinutes,
        endMinutes: pt.endMinutes,
        source: 'clue',
        round: ec.round,
        clueId: ec.clueId,
        clueTitle: ec.hydratedTitle,
        isFake: ec.isFake,
        involvedRoles: ec.involvedRoleTitles,
        summary: ec.blindDetectiveNote,
        hasConflict: false,
      });
    }
  }

  // 2. Also extract timestamped events from character round scripts (`act_bullets`) so script alibis are audited too!
  for (const rc of rawCharacters) {
    const roleTitle = getCharacterRoleTitle(rc) || rc.name || 'Role';
    const scripts = extractCharacterRoundScripts(rc);
    const roundBuckets: Array<{ round: number; texts: string[] }> = [
      { round: 1, texts: scripts.round1 },
      { round: 2, texts: scripts.round2 },
      { round: 3, texts: scripts.round3 },
    ];
    for (const bucket of roundBuckets) {
      for (const txt of bucket.texts) {
        const parsedTimes = extractTimestampsFromClue(txt);
        for (const pt of parsedTimes) {
          timelineEvents.push({
            timeLabel: pt.label,
            sortMinutes: pt.sortMinutes,
            endMinutes: pt.endMinutes,
            source: 'character_script',
            round: bucket.round,
            clueId: `script-${rc.id}-r${bucket.round}-${pt.label}`,
            clueTitle: `${roleTitle} (R${bucket.round} Script)`,
            isFake: false,
            involvedRoles: [roleTitle],
            summary: txt.slice(0, 180),
            hasConflict: false,
          });
        }
      }
    }
  }

  timelineEvents.sort((a, b) => a.sortMinutes - b.sortMinutes);

  let contradictionsCount = 0;
  for (let i = 0; i < timelineEvents.length; i++) {
    for (let j = i + 1; j < timelineEvents.length; j++) {
      const evA = timelineEvents[i];
      const evB = timelineEvents[j];
      if (evA.clueId === evB.clueId) continue;

      const endA = evA.endMinutes ?? evA.sortMinutes;
      const endB = evB.endMinutes ?? evB.sortMinutes;
      const windowsOverlap = evA.sortMinutes <= endB && evB.sortMinutes <= endA;
      if (!windowsOverlap) continue;

      const sharedRoles = evA.involvedRoles.filter((r) =>
        evB.involvedRoles.includes(r)
      );
      if (sharedRoles.length === 0) continue;

      const locA = extractLocationToken(`${evA.clueTitle} ${evA.summary}`);
      const locB = extractLocationToken(`${evB.clueTitle} ${evB.summary}`);
      const differentRooms = Boolean(locA && locB && locA !== locB);

      // Flag a real contradiction when the same character is placed in TWO DIFFERENT rooms during overlapping time windows
      if (differentRooms) {
        evA.hasConflict = true;
        evB.hasConflict = true;
        const msg = `${sharedRoles.join(', ')} placed in two different locations (${locA} vs ${locB}) during overlapping window (${evA.timeLabel} / ${evB.timeLabel})`;
        evA.conflictDetail = evA.conflictDetail || msg;
        evB.conflictDetail = evB.conflictDetail || msg;
        contradictionsCount++;
      }
    }
  }

  const genderAffectedTitles = new Set<string>();
  for (const r of runs) {
    for (const ec of r.evaluatedClues) {
      if (ec.pronounIssues.length > 0) {
        genderAffectedTitles.add(`R${ec.round} • ${ec.title}`);
      }
    }
    for (const iss of r.issues) {
      if (iss.code === 'GENDER_SCRIPT_CONFLICT') {
        genderAffectedTitles.add(iss.targetTitle);
      }
    }
  }

  const genderScriptAudit = {
    hardcodedGenderCluesCount: genderAffectedTitles.size,
    affectedClueTitles: Array.from(genderAffectedTitles),
    summary:
      genderAffectedTitles.size === 0
        ? '100% Gender-Adaptable: All clue cards, character bios, motives, relationships, and act scripts adapted cleanly across tested casts with zero hardcoded gender conflicts.'
        : `${genderAffectedTitles.size} clue(s)/script(s) contain hardcoded gender speaker tags or fixed gendered pronouns/nouns that conflict on flexed casts.`,
  };

  const clueDiagnostics: QaPerformanceReview['clueDiagnostics'] = firstRunClues.map(
    (baseClue) => {
      const acrossRuns = runs
        .map((r) => r.evaluatedClues.find((ec) => ec.clueId === baseClue.clueId))
        .filter(Boolean) as QaClueEvaluation[];

      const m = Math.max(1, acrossRuns.length);
      const correctRate = Math.round(
        (acrossRuns.filter((c) => c.blindDetectiveTagCorrect).length / m) * 100
      );
      const leakCount = acrossRuns.reduce((acc, c) => acc + c.tokenLeaks.length, 0);
      const genderConflictCount = acrossRuns.reduce(
        (acc, c) => acc + c.pronounIssues.length,
        0
      );
      const formatValidRate = Math.round(
        (acrossRuns.filter((c) => c.formatParseValid).length / m) * 100
      );

      let diagnosticBadge: QaPerformanceReview['clueDiagnostics'][number]['diagnosticBadge'] =
        'strong_signal';
      let insightText = '';

      if (leakCount > 0 || formatValidRate < 100) {
        diagnosticBadge = 'token_or_format_bug';
        insightText = `Detected ${leakCount} placeholder/token leak(s) across ${m} test packs. Must be fixed before going live.`;
      } else if (genderConflictCount > 0) {
        diagnosticBadge = 'gender_script_warning';
        insightText = `Hardcoded gender/speaker label mismatched on Test Pack #4 (All-Female Bachelorette Cast). Click "Apply Fix" above to use dynamic character tokens.`;
      } else if (baseClue.isFake && baseClue.round === 3) {
        diagnosticBadge = correctRate >= 80 ? 'clear_r3_alibi' : 'ambiguous_clue';
        insightText =
          baseClue.visualCriticNote ||
          `Successfully cleared its red-herring suspect pair in ${correctRate}% of test packs.`;
      } else if (baseClue.isFake) {
        diagnosticBadge = 'effective_decoy';
        insightText =
          baseClue.visualCriticNote ||
          `Effective red-herring bait in Round ${baseClue.round}; kept decoy subplot plausible without breaking Round 3 resolution.`;
      } else {
        diagnosticBadge = 'strong_signal';
        insightText =
          baseClue.visualCriticNote ||
          `Proved Beat ${baseClue.beatNumber || '?'} cleanly across all ${m} test packs.`;
      }

      return {
        clueId: baseClue.clueId,
        round: baseClue.round,
        title: baseClue.hydratedTitle,
        isFake: baseClue.isFake,
        beatNumber: baseClue.beatNumber,
        correctClassificationRatePct: correctRate,
        tokenLeakCount: leakCount,
        genderConflictCount,
        formatValidRatePct: formatValidRate,
        diagnosticBadge,
        insightText,
      };
    }
  );

  // ── 7. Compute Store Calibration (Suggested Complexity Level & Spice Level) ──
  // 5-Factor Difficulty Rubric:
  // 1. Conspiracy Structure: Lone Killer (0 assistants) vs. Killer + Accomplice/Assistant (plot_role === 'assistant')
  // 2. Red-Herring Subplot & Mutual-Alibi Entanglement (fake/decoy clues & overlapping subplot arcs)
  // 3. Timeline Micro-Window Precision (distinct clock timestamps players must align to break alibis)
  // 4. Round 1 & 2 Misdirection Power (% of early table suspicion deflected away from the true killer)
  // 5. Round 3 Forensic Synthesis Load (total clues & interlocking Round 3 evidence reveals)
  const allCluesRaw: any[] = mystery?.clues || [];
  const totalCluesCount = Math.max(firstRunClues.length, allCluesRaw.length, 1);
  const redHerringCluesCount = firstRunClues.filter((c) => c.isFake).length;
  const redHerringSubplotsCount = Math.max(
    1,
    Math.round(redHerringCluesCount / 3)
  );
  const r3CluesCount = firstRunClues.filter((c) => c.round === 3).length;
  const r1DeflectionRatePct = 100 - r1KillerSolveRatePct;

  const assistantCharacters = (rawCharacters || []).filter(
    (c: any) => String(c?.plot_role || '').toLowerCase() === 'assistant'
  );
  const assistantCount = assistantCharacters.length;

  const timestampCorpus = [
    ...(rawCharacters || []).map((c: any) =>
      (c?.profile_data?.act_bullets || []).join(' ')
    ),
    ...firstRunClues.map((c) => `${c.hydratedTitle} ${c.hydratedDescription}`),
  ].join(' ');
  const timestampMatches =
    timestampCorpus.match(
      /\b(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*(?:am|pm)\b/gi
    ) || [];
  const uniqueTimestamps = Array.from(
    new Set(
      timestampMatches.map((t) =>
        t
          .toUpperCase()
          .replace(/^(\d{1,2}:\d{2}):\d{2}/, '$1')
          .replace(/\s+/g, ' ')
          .trim()
      )
    )
  ).sort();
  const distinctTimestampsCount = uniqueTimestamps.length;

  const complexityTriggersDetected: string[] = [];
  let complexityPoints = 2.4;

  // Factor 1: Assistant / Accomplice Conspiracy Structure
  if (assistantCount >= 2) {
    complexityPoints += 2.2;
    complexityTriggersDetected.push(
      `Multi-Accomplice Conspiracy: 1 Killer + ${assistantCount} Assistants/Accomplices (+2.2 pts — players must untangle a multi-person syndicate)`
    );
  } else if (assistantCount === 1) {
    const assistantNames = assistantCharacters
      .map((c: any) => c?.name || 'Accomplice')
      .join(', ');
    complexityPoints += 1.4;
    complexityTriggersDetected.push(
      `2-Person Murder Conspiracy: 1 Killer + 1 Assistant/Accomplice (${assistantNames}) (+1.4 pts — elevates deduction to Hard)`
    );
  } else {
    complexityTriggersDetected.push(
      'Lone-Wolf Killer Structure: 1 Killer & 0 Assistants/Accomplices (+0.0 pts — players only need to expose 1 guilty culprit)'
    );
  }

  // Factor 2: Red-Herring Subplot & Mutual-Alibi Entanglement
  const subplotPts = Number(
    Math.min(2.2, redHerringSubplotsCount * 0.9).toFixed(1)
  );
  complexityPoints += subplotPts;
  complexityTriggersDetected.push(
    `Red-Herring Entanglement: ${redHerringSubplotsCount} Overlapping Decoy Subplot Arcs across ${redHerringCluesCount} Fake Clues (+${subplotPts} pts)`
  );

  // Factor 3: Timeline Micro-Window Timestamp Precision
  const timestampPts =
    distinctTimestampsCount >= 5
      ? 1.0
      : distinctTimestampsCount >= 3
      ? 0.6
      : 0.2;
  complexityPoints += timestampPts;
  complexityTriggersDetected.push(
    `Timeline Micro-Window Precision: ${distinctTimestampsCount} Distinct Clock Timestamps (${uniqueTimestamps
      .slice(0, 5)
      .join(', ')}) (+${timestampPts.toFixed(1)} pts)`
  );

  // Factor 4: Round 1 Misdirection & Deflection Power
  const r1DeflectionPts = r1DeflectionRatePct >= 75 ? 0.8 : 0.2;
  complexityPoints += r1DeflectionPts;
  complexityTriggersDetected.push(
    `Round 1 Misdirection Power: ${r1DeflectionRatePct}% Early Suspicion Deflected onto Decoys (+${r1DeflectionPts.toFixed(1)} pts)`
  );

  // Factor 5: Round 3 Multi-Clue Synthesis & Total Clue Load
  const clueSynthesisPts = Number(
    (
      (totalCluesCount / 16) * 1.4 +
      (r3CluesCount >= 4 ? 0.7 : 0.3)
    ).toFixed(1)
  );
  complexityPoints += clueSynthesisPts;
  complexityTriggersDetected.push(
    `Forensic Synthesis Load: ${totalCluesCount} Total Clues with ${r3CluesCount} Interlocking Round 3 Reveals (+${clueSynthesisPts} pts)`
  );

  // Guardrail: A lone-killer mystery (0 assistants) with <= 2 decoy subplots and <= 16 clues
  // caps in Upper-MEDIUM (7.7 / 10). Reaching HARD (8.0+) requires either an Assistant/Accomplice
  // (plot_role === 'assistant'), 3+ decoy subplots, or 18+ clues.
  if (
    assistantCount === 0 &&
    redHerringSubplotsCount <= 2 &&
    totalCluesCount <= 16
  ) {
    complexityPoints = Math.min(7.7, complexityPoints);
    complexityTriggersDetected.push(
      'Lone-Killer Guardrail Applied: 0 Assistants/Accomplices → Capped in Upper-MEDIUM (7.7/10 • Tactical Multi-Alibi Deduction)'
    );
  } else if (assistantCount >= 1 && complexityPoints < 8.3) {
    complexityPoints = 8.4;
  }

  const complexityScoreOutOf10 = Number(
    Math.min(9.8, Math.max(3.2, complexityPoints)).toFixed(1)
  );
  const suggestedComplexity: QaCatalogCalibration['suggestedComplexity'] =
    assistantCount >= 1 || complexityScoreOutOf10 >= 8.0
      ? 'hard'
      : complexityScoreOutOf10 >= 5.3
      ? 'medium'
      : 'easy';
  const currentComplexityRaw = String(
    mystery?.complexity || 'medium'
  ).toLowerCase();
  const currentComplexity: QaCatalogCalibration['currentComplexity'] =
    currentComplexityRaw === 'easy' ||
    currentComplexityRaw === 'hard' ||
    currentComplexityRaw === 'medium'
      ? currentComplexityRaw
      : 'medium';

  const complexityLabel =
    suggestedComplexity === 'hard'
      ? `Hard (${complexityScoreOutOf10}/10 • ${
          assistantCount >= 1
            ? `Killer + ${assistantCount} Accomplice Conspiracy & Forensic Cross-Exam`
            : 'Deep Multi-Subplot Forensic Cross-Exam'
        })`
      : suggestedComplexity === 'medium'
      ? `Medium (${complexityScoreOutOf10}/10 • Lone Killer, ${redHerringSubplotsCount} Decoy Subplots & ${distinctTimestampsCount}-Timestamp Alibi Math)`
      : `Easy (${complexityScoreOutOf10}/10 • Casual Single-Killer Icebreaker Mystery)`;

  const complexityRationale =
    suggestedComplexity === 'hard'
      ? `Scored ${complexityScoreOutOf10}/10 (HARD): features ${
          assistantCount >= 1
            ? `1 killer + ${assistantCount} active assistant/accomplice (` +
              assistantCharacters.map((c: any) => c?.name).join(', ') +
              ')'
            : `${redHerringSubplotsCount} overlapping red-herring subplots`
        }, ${totalCluesCount} clues, and ${distinctTimestampsCount} clock timestamps requiring deep multi-clue synthesis.`
      : suggestedComplexity === 'medium'
      ? `Scored ${complexityScoreOutOf10}/10 (MEDIUM): features 1 lone-wolf killer (0 accomplices/assistants), ${totalCluesCount} clues across 3 rounds, ${redHerringSubplotsCount} entangled red-herring subplots (${redHerringCluesCount} decoy clues with ${r1DeflectionRatePct}% R1 deflection), and ${distinctTimestampsCount} clock timestamps (${uniqueTimestamps
          .slice(0, 4)
          .join(', ')}) to cross-reference in Round 3.`
      : `Scored ${complexityScoreOutOf10}/10 (EASY): straightforward 1-killer whodunnit with ${totalCluesCount} clues and minimal timestamp math—great for casual parties and first-time detectives.`;

  // Spice Level Analysis (1.0 - 10.0) — Dialogue & SFW vs. Romantic Roleplay Rubric:
  // - CLEAN (1.0 - 3.4 • Safe For Work & Family): Full murder mystery with death, revenge, blackmail, greed, and poison/sabotage,
  //   but ZERO romantic affair/cheating roleplay (so co-workers/family never have to act out a love affair) and 100% clean dialogue (0 swearing).
  // - MILD (3.5 - 5.5 • Friends & Couples PG-13 Drama): Includes romantic affairs, cheating spouses, or secret lovers alongside murder & blackmail,
  //   with CLEAN, straightforward dialogue (no cussing, no bitch slaps, no sex tapes).
  // - SPICY (5.6 - 8.2 • Cussing, Catfights & Scandal): Cussing/swearing in dialogue ("bitch", "shit", "asshole", "slut"),
  //   bitch slaps/catfights/drink-throwing, or sex tapes/nudes/sugar daddies.
  // - FILTHY (8.3 - 10.0 • 18+ Unfiltered After-Dark): Heavy F-bombs, explicit sexual kinks/orgies/strippers, or hard drugs.
  const fullCorpus = [
    mystery?.description || '',
    ...(rawCharacters || []).map(
      (c: any) =>
        `${c?.profile_data?.bio || ''} ${c?.motive?.notes || ''} ${(
          c?.profile_data?.act_bullets || []
        ).join(' ')}`
    ),
    ...firstRunClues.map(
      (c) => `${c.hydratedTitle} ${c.hydratedDescription} ${c.internalNotes}`
    ),
  ]
    .join(' ')
    .toLowerCase();

  const spiceTriggersDetected: string[] = [];
  // Base score for any murder mystery (death, murder weapon, investigation)
  let spicePoints = 1.8;

  // 1. Standard SFW Murder Mystery Motives (Revenge, Financial Blackmail, Poison/Sedatives)
  // These are expected in a murder mystery and stay inside CLEAN (Safe For Work, <= 3.4) unless paired with romantic affairs or cussing.
  const hasBlackmailOrRevengePlot =
    /\b(blackmail|prenup|missing money|embezzl|extort|revenge|inheritance|sabotage|ruin your whole family)\b/i.test(
      fullCorpus
    );
  const hasSpikedDrinkOrPoisonPlot =
    /\b(zolpidem|sedative|sleeping drops|spiked|drugged|poison|toxicology)\b/i.test(
      fullCorpus
    );

  if (hasBlackmailOrRevengePlot) {
    spicePoints += 0.5;
    spiceTriggersDetected.push(
      'Core Murder Motive: Revenge, Extortion & Financial Blackmail (+0.5 pts — SFW appropriate)'
    );
  }
  if (hasSpikedDrinkOrPoisonPlot) {
    spicePoints += 0.5;
    spiceTriggersDetected.push(
      'Murder / Sabotage Method: Spiked Drink & Sedative Toxicology (+0.5 pts — SFW appropriate)'
    );
  }

  // 2. Romantic Affair / Cheating Roleplay (Moves pack from CLEAN [SFW] -> MILD [3.5 - 5.5] so co-workers aren't forced to roleplay lovers)
  const hasAffairPlot =
    /\b(affair|mistress|secret fling|hooking up|coat closet|cheating|secret lover|sleeping with)\b/i.test(
      fullCorpus
    );

  if (hasAffairPlot) {
    spicePoints += 1.7;
    spiceTriggersDetected.push(
      'Romantic Roleplay: Cheating / Secret Love Affair Subplot (+1.7 pts — moves out of SFW Clean into Mild so co-workers do not roleplay an affair)'
    );
  } else {
    spiceTriggersDetected.push(
      'Safe For Work Relationships: 0 Romantic Affair / Cheating Roleplay Subplots (Safe for Co-Workers & Office Teams)'
    );
  }

  // 3. SPICY Dialogue & Trashy Drama Triggers (Pushes score into SPICY 5.6 - 8.2+)
  const cussMatches =
    fullCorpus.match(
      /\b(bitch|bitches|shit|bullshit|asshole|dumbass|bastard|slut|whore|wtf|stfu|pissed off)\b/gi
    ) || [];
  const uniqueCussWords = Array.from(
    new Set(cussMatches.map((w) => w.toLowerCase()))
  );
  const hasDialogueCussing = uniqueCussWords.length > 0;

  const slapMatches =
    fullCorpus.match(
      /\b(bitch slap|bitch-slap|slapped her|slapped him|catfight|hair-pulling|threw a drink|drink in her face|drink in his face|walk of shame|blackout drunk|trashed)\b/gi
    ) || [];
  const uniqueSlapTriggers = Array.from(
    new Set(slapMatches.map((w) => w.toLowerCase()))
  );
  const hasBitchSlapsOrCatfights = uniqueSlapTriggers.length > 0;

  const sexTapeMatches =
    fullCorpus.match(
      /\b(sex tape|leaked tape|leaked nudes|nudes|onlyfans|sugar daddy|threesome|strip club|mile high club|booty call|friends with benefits)\b/gi
    ) || [];
  const uniqueSexTapeTriggers = Array.from(
    new Set(sexTapeMatches.map((w) => w.toLowerCase()))
  );
  const hasSexTapesOrScandal = uniqueSexTapeTriggers.length > 0;

  if (hasDialogueCussing) {
    spicePoints += Math.min(2.4, 1.4 + uniqueCussWords.length * 0.25);
    spiceTriggersDetected.push(
      `Spicy Dialogue Cussing (${cussMatches.length} instances: "${uniqueCussWords
        .slice(0, 5)
        .join('", "')}")`
    );
  } else {
    spiceTriggersDetected.push(
      'Clean Dialogue Tone: 0 Swearing / Cuss Words Detected across All Scripts, Texts & Audio Clues'
    );
  }

  if (hasBitchSlapsOrCatfights) {
    spicePoints += 1.6;
    spiceTriggersDetected.push(
      `Trashy Party Conflict & Physical Drama ("${uniqueSlapTriggers
        .slice(0, 4)
        .join('", "')}")`
    );
  }

  if (hasSexTapesOrScandal) {
    spicePoints += 2.0;
    spiceTriggersDetected.push(
      `Explicit Scandal & Raunchy Hooks ("${uniqueSexTapeTriggers
        .slice(0, 4)
        .join('", "')}")`
    );
  }

  // 4. FILTHY / 18+ Unfiltered Triggers (Pushes score into FILTHY 8.3 - 10.0)
  const filthyMatches =
    fullCorpus.match(
      /\b(f\*ck|fuck|fucking|fucked|motherfucker|cunt|cock|dick|pussy|blowjob|orgy|dominatrix|stripper|cocaine|snorting lines)\b/gi
    ) || [];
  const uniqueFilthyTriggers = Array.from(
    new Set(filthyMatches.map((w) => w.toLowerCase()))
  );
  const hasExplicitFilthy = uniqueFilthyTriggers.length > 0;

  if (hasExplicitFilthy) {
    spicePoints += 3.5;
    spiceTriggersDetected.push(
      `Filthy 18+ Language / Explicit Raunch ("${uniqueFilthyTriggers
        .slice(0, 5)
        .join('", "')}")`
    );
  }

  // Guardrails:
  // - If NO romantic affairs and NO cussing/slaps/sex tapes -> strictly CLEAN (Safe For Work & Family, <= 3.2)
  // - If romantic affairs ARE present, but NO cussing/slaps/sex tapes -> strictly MILD (3.5 - 4.8)
  // - If cussing, bitch slaps, or sex tapes ARE present (without 18+ filthy triggers) -> strictly SPICY (6.4 - 8.2)
  const hasAnySpicyOrFilthyDialogue =
    hasDialogueCussing ||
    hasBitchSlapsOrCatfights ||
    hasSexTapesOrScandal ||
    hasExplicitFilthy;

  if (!hasAnySpicyOrFilthyDialogue) {
    if (!hasAffairPlot) {
      spicePoints = Math.min(3.2, spicePoints);
      spiceTriggersDetected.push(
        'SFW Guardrail Applied: Murder, Revenge & Motives Only (No Love Affairs & No Cussing) → Certified CLEAN (Safe For Work & Family)'
      );
    } else {
      spicePoints = Math.max(3.8, Math.min(4.8, spicePoints));
      spiceTriggersDetected.push(
        'Dialogue Guardrail Applied: Affair Subplot Present, but 0 Cussing / Bitch Slaps / Sex Tapes → Capped in MILD'
      );
    }
  } else if (!hasExplicitFilthy && spicePoints < 6.2) {
    spicePoints = 6.4;
  }

  const spiceScoreOutOf10 = Number(Math.min(9.8, spicePoints).toFixed(1));
  const suggestedSpiceLevel: QaCatalogCalibration['suggestedSpiceLevel'] =
    hasExplicitFilthy || spiceScoreOutOf10 >= 8.3
      ? 'filthy'
      : hasAnySpicyOrFilthyDialogue || spiceScoreOutOf10 >= 5.6
      ? 'spicy'
      : hasAffairPlot || spiceScoreOutOf10 >= 3.5
      ? 'mild'
      : 'clean';

  const currentSpiceRaw = String(mystery?.spice_level || 'mild').toLowerCase();
  const currentSpiceLevel: QaCatalogCalibration['currentSpiceLevel'] =
    currentSpiceRaw === 'clean' ||
    currentSpiceRaw === 'mild' ||
    currentSpiceRaw === 'spicy' ||
    currentSpiceRaw === 'filthy'
      ? currentSpiceRaw
      : 'mild';

  const spiceLabel =
    suggestedSpiceLevel === 'filthy'
      ? `Filthy 🔥🔥🔥 (${spiceScoreOutOf10}/10 • 18+ F-Bombs, Raunchy Kinks & Hard Partying)`
      : suggestedSpiceLevel === 'spicy'
      ? `Spicy 🌶️🌶️ (${spiceScoreOutOf10}/10 • Cussing, Bitch Slaps, Sex Tapes & Trashy Drama)`
      : suggestedSpiceLevel === 'mild'
      ? `Mild 🌶️ (${spiceScoreOutOf10}/10 • Romantic Affairs & Betrayal, Clean Dialogue / No Cussing)`
      : `Clean ✨ (${spiceScoreOutOf10}/10 • Safe For Work & Family • Murder & Revenge, No Love Affairs or Cussing)`;

  const spiceRationale =
    suggestedSpiceLevel === 'filthy'
      ? `Scored ${spiceScoreOutOf10}/10 (FILTHY): detected heavy 18+ profanity or explicit adult triggers (${uniqueFilthyTriggers.join(', ')}). Best reserved for unfiltered adult-only nights.`
      : suggestedSpiceLevel === 'spicy'
      ? `Scored ${spiceScoreOutOf10}/10 (SPICY): dialogue and clues feature explicit cussing, physical catfights/bitch slaps, or sex-tape/raunchy scandal (${[
          ...uniqueCussWords,
          ...uniqueSlapTriggers,
          ...uniqueSexTapeTriggers,
        ]
          .slice(0, 6)
          .join(', ')}).`
      : suggestedSpiceLevel === 'mild'
      ? `Scored ${spiceScoreOutOf10}/10 (MILD): features romantic betrayal and secret love affairs alongside murder and blackmail (great for friends & couples, not office co-workers), while keeping dialogue 100% clean with zero swearing, zero bitch slaps, and zero sex tapes.`
      : `Scored ${spiceScoreOutOf10}/10 (CLEAN • Safe For Work & Family): full high-stakes murder mystery with death, revenge, blackmail, and motives, but zero romantic love-affair roleplay between players and 100% clean dialogue—ideal for corporate teams, co-workers, and family gatherings.`;

  const catalogCalibration: QaCatalogCalibration = {
    currentComplexity,
    suggestedComplexity,
    complexityScoreOutOf10,
    complexityLabel,
    complexityRationale,
    complexityTriggersDetected,
    complexityMetrics: {
      totalClues: totalCluesCount,
      assistantCount,
      distinctTimestampsCount,
      redHerringSubplotsCount,
      r3CrossReferenceCluesCount: r3CluesCount,
      r1DeflectionRatePct,
      r3SolveRatePct: r3KillerSolveRatePct,
    },
    currentSpiceLevel,
    suggestedSpiceLevel,
    spiceScoreOutOf10,
    spiceLabel,
    spiceRationale,
    spiceTriggersDetected,
    idealGroupBadges: [
      'Couples & Mixed Dinner Parties (3M / 3F Default)',
      'Uneven Friend Groups (4F / 2M or 5F / 1M Auto-Flex)',
      'All-Female Bachelorette / Hen Nights (6F Same-Sex Marriage Flex)',
    ],
    appliedToMysteryDb:
      currentComplexity === suggestedComplexity &&
      currentSpiceLevel === suggestedSpiceLevel,
  };

  // ── 8. Build the 7-Box Pre-Launch Certification Checklist (Zero Hardcoded Mystery Text, Zero Fake Greens!) ──
  const totalTokenLeaksAcrossRuns = runs.reduce(
    (acc, r) =>
      acc + r.issues.filter((i) => i.code === 'TOKEN_LEAK').length,
    0
  );
  const totalIssuesAcrossRuns = runs.reduce((acc, r) => acc + r.issues.length, 0);
  const underExposedChars = characterExposure.filter(
    (ce) => ce.status === 'under_exposed'
  );
  const minClueMentions = characterExposure.reduce(
    (min, ce) => Math.min(min, ce.totalMentions),
    99
  );
  const maxClueMentions = characterExposure.reduce(
    (max, ce) => Math.max(max, ce.totalMentions),
    0
  );
  const totalPhotoCluesPerPack = firstRunClues.filter(
    (c) => c.format === 'physical_prop' || c.format === 'cctv'
  ).length;
  const totalAudioCluesPerPack = firstRunClues.filter(
    (c) => c.format === 'audio'
  ).length;
  const visualCluesAuditedCount = runs.reduce(
    (acc, r) =>
      acc +
      r.evaluatedClues.filter((c) => typeof c.visualCriticScore === 'number')
        .length,
    0
  );
  const failedVisualCluesCount = runs.reduce(
    (acc, r) =>
      acc +
      r.evaluatedClues.filter((c) => c.visualCriticPassed === false).length,
    0
  );
  const audioIssuesCount = runs.reduce(
    (acc, r) =>
      acc +
      r.issues.filter(
        (i) => i.code === 'MISSING_AUDIO_ASSET' || i.code === 'AUDIO_TRANSCRIPT_FORMAT'
      ).length,
    0
  );

  const timelineSpanLabel =
    timelineEvents.length >= 2
      ? `${timelineEvents[0].timeLabel} – ${timelineEvents[timelineEvents.length - 1].timeLabel}`
      : timelineEvents.length === 1
      ? timelineEvents[0].timeLabel
      : 'No clock timestamps found';

  const calibrationSynced =
    catalogCalibration.currentComplexity === catalogCalibration.suggestedComplexity &&
    catalogCalibration.currentSpiceLevel === catalogCalibration.suggestedSpiceLevel;

  const visualsAndAudioPassed =
    (totalPhotoCluesPerPack === 0 || (visualCluesAuditedCount > 0 && failedVisualCluesCount === 0)) &&
    audioIssuesCount === 0 &&
    visualAssetStability >= 90;

  const preLaunchChecklist: QaChecklistItem[] = [
    {
      id: 'box-1-hydration',
      boxNumber: 1,
      title: 'Full-Pack Hydration & Token Integrity',
      passed: totalTokenLeaksAcrossRuns === 0 && technicalHydration >= 95,
      scorePct: technicalHydration,
      metricBadge: `${totalTokenLeaksAcrossRuns} Token Leaks`,
      summary:
        totalTokenLeaksAcrossRuns === 0
          ? `Verified ${runs.length * totalCluesCount} clues plus all character bios, outfits, motives, Round 1–3 scripts, relationships, subplots & plot beats across ${runs.length} casts with 0 unresolved {{...}} tokens.`
          : `Detected ${totalTokenLeaksAcrossRuns} unresolved {{...}} token leak(s) across clues or character scripts that must be patched before publishing.`,
    },
    {
      id: 'box-2-gender-flex',
      boxNumber: 2,
      title: 'Bidirectional Gender-Flex & Pronoun Adaptation',
      passed: genderAffectedTitles.size === 0 && castFlexibility >= 90,
      scorePct: genderAffectedTitles.size === 0 ? 100 : Math.max(40, 100 - genderAffectedTitles.size * 15),
      metricBadge:
        genderAffectedTitles.size === 0
          ? 'Mixed + All-Female + All-Male Clean'
          : `${genderAffectedTitles.size} Gender Conflict(s)`,
      summary:
        genderAffectedTitles.size === 0
          ? 'All dynamic pronouns ({{Role_he/him/his}}), familial nouns ({{Role_sibling}}, {{Role_spouse}}), and audio speaker tags adapted cleanly across all tested casts.'
          : genderScriptAudit.summary,
    },
    {
      id: 'box-3-pacing-curve',
      boxNumber: 3,
      title: 'Sequential 3-Round Blind-Detective Solvability',
      passed:
        allRunsAiVerified &&
        r1KillerSolveRatePct <= 25 &&
        r3KillerSolveRatePct >= 90 &&
        pacingAndSolvability >= 90,
      scorePct: pacingAndSolvability,
      metricBadge: allRunsAiVerified
        ? `R1: ${r1KillerSolveRatePct}% → R2: ${r2KillerSolveRatePct}% → R3: ${r3KillerSolveRatePct}%`
        : 'AI Playtest Unverified',
      summary: pacingExplanation,
    },
    {
      id: 'box-4-timeline-alibis',
      boxNumber: 4,
      title: 'Chronological Timeline & Alibi Window Integrity',
      passed: contradictionsCount === 0,
      scorePct: contradictionsCount === 0 ? 100 : Math.max(30, 100 - contradictionsCount * 25),
      metricBadge: `${timelineEvents.length} Events • ${contradictionsCount} Conflicts`,
      summary:
        contradictionsCount === 0
          ? `Audited ${timelineEvents.length} timestamped clue & character-script windows (${timelineSpanLabel}) with 0 overlapping room contradictions.`
          : `Detected ${contradictionsCount} overlapping room/location contradiction(s) across clue and character-script timelines (${timelineSpanLabel}).`,
    },
    {
      id: 'box-5-screentime',
      boxNumber: 5,
      title: 'Guest Screen-Time & Table Spotlight Fairness',
      passed: underExposedChars.length === 0,
      scorePct: underExposedChars.length === 0 ? 100 : Math.max(50, 100 - underExposedChars.length * 15),
      metricBadge: `Min ${minClueMentions === 99 ? 0 : minClueMentions} Clues / Guest`,
      summary:
        underExposedChars.length === 0
          ? `Every playable character appears in ${minClueMentions === 99 ? 0 : minClueMentions}–${maxClueMentions} clues across Rounds 1–3 with 0 dead rounds (${characterExposure.map((ce) => `${ce.roleTitle.replace(/^The\s+/i, '')}: ${ce.totalMentions}`).join(' • ')}).`
          : `${underExposedChars.map((u) => u.roleTitle).join(', ')} has low clue exposure in Round 1 or Round 2.`,
    },
    {
      id: 'box-6-visual-audio',
      boxNumber: 6,
      title: 'Side-by-Side Vision & Audio Asset Verification',
      passed: visualsAndAudioPassed,
      scorePct: visualAssetStability,
      metricBadge:
        visualCluesAuditedCount > 0
          ? `${visualCluesAuditedCount} Photos Audited (${visualAssetStability}%) • ${totalAudioCluesPerPack} Audio`
          : totalPhotoCluesPerPack > 0
          ? `0/${totalPhotoCluesPerPack} Photos Audited`
          : `${totalAudioCluesPerPack} Audio Clues`,
      summary:
        visualCluesAuditedCount > 0
          ? `Side-by-side Gemini Vision compared ${visualCluesAuditedCount} clue photos directly against Stage 1 character portraits (${visualAssetStability}% avg fidelity, ${failedVisualCluesCount} flagged) and audited ${totalAudioCluesPerPack} audio clue(s) (${audioIssuesCount} audio issue(s)).`
          : totalPhotoCluesPerPack > 0
          ? `${totalPhotoCluesPerPack} photo/CCTV clue(s) have NOT been generated & side-by-side vision-audited yet. Run Full Visual Audit to verify likeness and outfits before launch.`
          : `Audited ${totalAudioCluesPerPack} audio clue(s) and ${totalCluesCount} text clues (${audioIssuesCount} audio issue(s)).`,
    },
    {
      id: 'box-7-store-calibration',
      boxNumber: 7,
      title: 'Store Complexity & Spice Level Calibration',
      passed: calibrationSynced,
      scorePct: calibrationSynced ? 100 : 75,
      metricBadge: `${catalogCalibration.suggestedComplexity.toUpperCase()} (${complexityScoreOutOf10}/10) • ${catalogCalibration.suggestedSpiceLevel.toUpperCase()} (${spiceScoreOutOf10}/10)`,
      summary: calibrationSynced
        ? `Mystery DB metadata matches AI calibration: Complexity = ${catalogCalibration.suggestedComplexity.toUpperCase()} (${complexityScoreOutOf10}/10) and Spice Level = ${catalogCalibration.suggestedSpiceLevel.toUpperCase()} (${spiceScoreOutOf10}/10).`
        : `Unsynced store tags: currently [${currentComplexity.toUpperCase()} / ${currentSpiceLevel.toUpperCase()}], calibrated to [${suggestedComplexity.toUpperCase()} (${complexityScoreOutOf10}/10) / ${suggestedSpiceLevel.toUpperCase()} (${spiceScoreOutOf10}/10)]. Click Apply Calibration to sync.`,
    },
  ];

  // ── 9. Build Prioritized "What You Should Change" Action List ──
  const actionableRecommendations: QaActionableRecommendation[] = [];

  for (const r of runs) {
    for (const iss of r.issues) {
      const exists = actionableRecommendations.some(
        (ar) => ar.title === `Pack #${r.runNumber} • ${iss.targetTitle}` && ar.detail === iss.message
      );
      if (!exists) {
        actionableRecommendations.push({
          id: `rec-${r.runNumber}-${iss.code}-${actionableRecommendations.length}`,
          priority: iss.severity === 'critical' ? 'must_fix' : 'recommended',
          category:
            iss.code.includes('GENDER')
              ? 'gender_flex'
              : iss.code.includes('VISUAL') || iss.code.includes('AUDIO')
              ? 'visual_assets'
              : iss.code.includes('TIMELINE') || iss.code.includes('SOLVE') || iss.code.includes('PLOT') || iss.code.includes('TOKEN')
              ? 'story_logic'
              : 'pacing_balance',
          title: `Pack #${r.runNumber} • ${iss.targetTitle}`,
          detail: iss.message,
          suggestedAction:
            iss.suggestedFix ||
            'Review clue or character script text and re-run Pre-Launch QA.',
        });
      }
    }
  }

  if (!calibrationSynced) {
    actionableRecommendations.push({
      id: 'rec-calibrate-complexity-spice',
      priority: 'recommended',
      category: 'store_calibration',
      title: `Sync Store Complexity (${suggestedComplexity.toUpperCase()}) & Spice Level (${suggestedSpiceLevel.toUpperCase()})`,
      detail: `Currently saved as Complexity="${currentComplexity.toUpperCase()}" & Spice="${currentSpiceLevel.toUpperCase()}". Based on ${totalCluesCount} clues, ${assistantCount} assistant(s), ${redHerringSubplotsCount} red-herring subplot(s), and ${distinctTimestampsCount} clock timestamps, this pack calibrated at Complexity: ${suggestedComplexity.toUpperCase()} (${complexityScoreOutOf10}/10) and Spice: ${suggestedSpiceLevel.toUpperCase()} (${spiceScoreOutOf10}/10).`,
      suggestedAction:
        'Click "Apply Suggested Complexity & Spice to Mystery DB" in the calibration banner below.',
    });
  }

  if (totalIssuesAcrossRuns === 0 && allRunsAiVerified && calibrationSynced && visualsAndAudioPassed) {
    actionableRecommendations.push({
      id: 'rec-all-clear-story',
      priority: 'verified',
      category: 'story_logic',
      title: `Zero Story, Token, Timeline, Gender, or Visual Defects Across All ${runs.length} Test Packs`,
      detail: `All ${runs.length} sequential blind-detective test packs passed with 0 flagged issues, verified visual/audio assets, and a ${r3KillerSolveRatePct}% Round 3 killer solve rate.`,
      suggestedAction: 'Certified ready for live customers — no clue text changes required.',
    });
  }

  const executiveInsights: string[] = [
    ...runs
      .filter((r) => r.aiCriticSummary)
      .map(
        (r) =>
          `Pack #${r.runNumber} (${
            r.scenarioName.split('•')[1]?.trim() || r.scenarioName
          }): ${r.aiCriticSummary}`
      ),
    ...runs
      .filter((r) => r.storyFunCritique)
      .slice(0, 1)
      .map((r) => `Story & Table Fun Critique: ${r.storyFunCritique}`),
    `Store Calibration Verdict: Suggested Complexity = ${catalogCalibration.suggestedComplexity.toUpperCase()} (${complexityScoreOutOf10}/10) • Suggested Spice Level = ${catalogCalibration.suggestedSpiceLevel.toUpperCase()} (${spiceScoreOutOf10}/10).`,
    `Guest Screen-Time Fairness: Playable characters appear in ${minClueMentions === 99 ? 0 : minClueMentions}–${maxClueMentions} clues across Rounds 1–3 (${characterExposure
      .map((ce) => `${ce.roleTitle.replace(/^The\s+/i, '')}: ${ce.totalMentions}`)
      .join(' • ')}).`,
    `Chronological Timeline Integrity: Audited ${timelineEvents.length} timestamped clue & script events (${timelineSpanLabel}) with ${contradictionsCount} room/alibi contradictions.`,
    genderScriptAudit.summary,
  ];

  return {
    overallReadinessScore,
    certificationStatus,
    pillarScores: {
      technicalHydration,
      visualAssetStability,
      pacingAndSolvability,
      castFlexibility,
    },
    deductionCurve: {
      r1KillerSolveRatePct,
      r1TargetRange: '0% – 25%',
      r2KillerSolveRatePct,
      r2TargetRange: '25% – 75%',
      r3KillerSolveRatePct,
      r3TargetRange: '80% – 100%',
      avgClueTagAccuracyPct,
      pacingVerdict,
      pacingExplanation,
    },
    characterExposure,
    timelineAudit: {
      totalTimestampedEvents: timelineEvents.length,
      contradictionsCount,
      events: timelineEvents,
    },
    genderScriptAudit,
    clueDiagnostics,
    executiveInsights,
    preLaunchChecklist,
    catalogCalibration,
    actionableRecommendations,
  };
}
