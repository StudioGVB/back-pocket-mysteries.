import fs from 'fs';
import path from 'path';
import { Resend } from 'resend';
import { createClient } from '@/utils/supabase/server';
import type { DeterministicPackAudit } from '@/utils/clue-verification';

export interface PersistedPackQaRecord {
  mysteryId: string;
  mysteryTitle?: string;
  customerName?: string;
  customerEmail?: string | null;
  updatedAt: string;
  overallScore: number;
  passed: boolean;
  needsAdminReview: boolean;
  escalationReasons?: string[];
  estimatedQaCostUsd?: number;
  qaReport: any | null;
  deterministicAudit: DeterministicPackAudit | null;
  blindDetectiveProof?: {
    solved: boolean;
    deducedKillerRole: string;
    trueKillerRole: string;
    bookletsHealedCount: number;
    smokingGunClueSharpened: boolean;
    summary: string;
  } | null;
}

export interface AssetIntegrityCheckItem {
  targetType: 'portrait' | 'clue_photo' | 'clue_audio';
  targetId: string;
  targetTitle: string;
  url: string;
  ok: boolean;
  statusCode?: number;
  bytes?: number;
  minBytesRequired: number;
  error?: string;
}

export interface QaTelemetryFailureCategory {
  category: string;
  count: number;
  pct: number;
}

export interface QaTelemetrySummary {
  totalPacksAudited: number;
  packsPassing: number;
  packsNeedingReview: number;
  avgOverallScore: number;
  totalAssetsAudited: number;
  firstPassPassedAssets: number;
  finalPassedAssets: number;
  totalAssetsHealed: number;
  firstPassRatePct: number;
  finalPostHealRatePct: number;
  avgCostPerPackUsd: number;
  totalQaCostUsd: number;
  gateStats: {
    portraits: { audited: number; firstPass: number; healed: number; finalPassed: number };
    visualClues: { audited: number; firstPass: number; healed: number; finalPassed: number };
    audioClues: { audited: number; firstPass: number; healed: number; finalPassed: number };
    layer1: { checkedPacks: number; cleanPacks: number; totalCriticalIssues: number };
  };
  topFailureReasons: QaTelemetryFailureCategory[];
  flaggedPacks: Array<{
    mysteryId: string;
    mysteryTitle: string;
    overallScore: number;
    updatedAt: string;
    reasons: string[];
  }>;
  recentAudits: Array<{
    mysteryId: string;
    mysteryTitle: string;
    updatedAt: string;
    overallScore: number;
    passed: boolean;
    needsAdminReview: boolean;
    assetsAudited: number;
    assetsHealed: number;
    estimatedCostUsd: number;
    reasons: string[];
  }>;
}

function getLocalAuditDir(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), '.local-data', 'pack-qa-audits');
}

function getLocalAuditPath(prefix: string, mysteryId: string): string {
  const dir = getLocalAuditDir();
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Read-only serverless filesystem (Vercel) — ignore
  }
  const safeId = mysteryId.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(dir, `${prefix}-${safeId}.json`);
}

function writeLocalJson(filePath: string, data: any): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // Non-fatal on Vercel read-only filesystem
  }
}

function readLocalJson<T>(filePath: string): T | null {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch {
    // Ignore corrupt or missing local file
  }
  return null;
}

/**
 * LAYER 1.5: Real HTTP / Disk Asset Byte-Size Verification.
 * Confirms every generated portrait/photo returns valid image bytes (>= 15 KB)
 * and every audio MP3 returns valid audio bytes (>= 5 KB).
 */
export async function verifyAssetUrlIntegrity(
  url: string,
  kind: 'image' | 'audio'
): Promise<{ ok: boolean; statusCode?: number; bytes?: number; error?: string }> {
  const minBytes = kind === 'image' ? 15_000 : 5_000;
  if (!url || typeof url !== 'string') {
    return { ok: false, error: 'Missing asset URL' };
  }

  // 1. Data URI base64 byte-size check
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    if (commaIdx === -1) return { ok: false, error: 'Malformed data URI' };
    const b64 = url.slice(commaIdx + 1);
    const bytes = Math.floor((b64.length * 3) / 4);
    return bytes >= minBytes
      ? { ok: true, statusCode: 200, bytes }
      : { ok: false, statusCode: 200, bytes, error: `Data URI too small (${bytes} bytes < ${minBytes})` };
  }

  // 2. Local /public asset check
  if (url.startsWith('/') && !url.startsWith('//')) {
    const cleanRel = url.split('?')[0].replace(/^\/+/, '');
    const absPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', cleanRel);
    try {
      if (!fs.existsSync(absPath)) {
        return { ok: false, statusCode: 404, error: `Local file missing: ${cleanRel}` };
      }
      const stat = fs.statSync(absPath);
      return stat.size >= minBytes
        ? { ok: true, statusCode: 200, bytes: stat.size }
        : {
            ok: false,
            statusCode: 200,
            bytes: stat.size,
            error: `Local ${kind} file too small (${stat.size} bytes < ${minBytes})`,
          };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Local file read failed' };
    }
  }

  // 3. Remote HTTP/HTTPS check (HEAD first, fallback to ranged/full GET if content-length missing)
  if (url.startsWith('http://') || url.startsWith('https://')) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      let res = await fetch(url, { method: 'HEAD', signal: controller.signal });
      if (res.status === 405 || res.status === 403 || !res.headers.get('content-length')) {
        res = await fetch(url, { method: 'GET', signal: controller.signal });
        if (!res.ok) {
          return { ok: false, statusCode: res.status, error: `HTTP ${res.status} fetching ${kind}` };
        }
        const buf = await res.arrayBuffer();
        const bytes = buf.byteLength;
        return bytes >= minBytes
          ? { ok: true, statusCode: res.status, bytes }
          : {
              ok: false,
              statusCode: res.status,
              bytes,
              error: `Remote ${kind} too small (${bytes} bytes < ${minBytes})`,
            };
      }
      if (!res.ok) {
        return { ok: false, statusCode: res.status, error: `HTTP ${res.status} fetching ${kind}` };
      }
      const cl = Number(res.headers.get('content-length') || 0);
      return cl >= minBytes
        ? { ok: true, statusCode: res.status, bytes: cl }
        : {
            ok: false,
            statusCode: res.status,
            bytes: cl,
            error: `Remote ${kind} content-length too small (${cl} bytes < ${minBytes})`,
          };
    } catch (err: any) {
      return { ok: false, error: err?.name === 'AbortError' ? 'Timeout checking asset URL' : err?.message || 'Fetch error' };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { ok: false, error: `Unsupported URL protocol: ${url.slice(0, 32)}` };
}

/**
 * Checks all portraits, clue photos, and clue audio URLs in a pack in parallel batches.
 */
export async function verifyPackAssetUrlsIntegrity({
  characters,
  clues,
}: {
  characters: any[];
  clues: any[];
}): Promise<AssetIntegrityCheckItem[]> {
  const tasks: Array<() => Promise<AssetIntegrityCheckItem>> = [];

  for (const c of characters || []) {
    if (c?.profile_data?.is_active_in_session === false) continue;
    const portraitUrl =
      c?.profile_data?.standard_character_photo_url || c?.profile_data?.outfit_image_url;
    if (portraitUrl && !String(portraitUrl).includes('api.dicebear.com')) {
      const label = c?.profile_data?.guest_name || c?.name || 'Character';
      tasks.push(async () => {
        const res = await verifyAssetUrlIntegrity(portraitUrl, 'image');
        return {
          targetType: 'portrait',
          targetId: c.id,
          targetTitle: `${label} Portrait`,
          url: portraitUrl,
          minBytesRequired: 15_000,
          ...res,
        };
      });
    }
  }

  for (const clue of clues || []) {
    if (clue?.static_image_url) {
      tasks.push(async () => {
        const res = await verifyAssetUrlIntegrity(clue.static_image_url, 'image');
        return {
          targetType: 'clue_photo',
          targetId: clue.id,
          targetTitle: clue.title || 'Visual Clue',
          url: clue.static_image_url,
          minBytesRequired: 15_000,
          ...res,
        };
      });
    }
    const audioMatch = String(clue?.internal_notes || '').match(/\[AUDIO_URL:([^\]]+)\]/);
    const audioUrl = clue?.audio_url || (audioMatch ? audioMatch[1].trim() : null);
    if (audioUrl) {
      tasks.push(async () => {
        const res = await verifyAssetUrlIntegrity(audioUrl, 'audio');
        return {
          targetType: 'clue_audio',
          targetId: clue.id,
          targetTitle: clue.title || 'Audio Clue',
          url: audioUrl,
          minBytesRequired: 5_000,
          ...res,
        };
      });
    }
  }

  const results: AssetIntegrityCheckItem[] = [];
  const BATCH_SIZE = 6;
  for (let i = 0; i < tasks.length; i += BATCH_SIZE) {
    const batch = tasks.slice(i, i + BATCH_SIZE);
    const batchRes = await Promise.all(batch.map((fn) => fn()));
    results.push(...batchRes);
  }
  return results;
}

/**
 * Durably saves a customer/screener Pack QA Audit record to Supabase Postgres
 * (tries `pack_qa_audits`, falls back automatically to `platform_settings` keyed by `qa_audit:{mysteryId}`)
 * so Vercel serverless cold starts NEVER erase QA scorecards.
 */
export async function savePackQaAuditToSupabase(
  record: PersistedPackQaRecord,
  supabaseClient?: any
): Promise<boolean> {
  if (!record?.mysteryId) return false;

  // Always write local cache for instant local dev reads
  writeLocalJson(getLocalAuditPath('qa_audit', record.mysteryId), record);

  try {
    const supabase = supabaseClient || (await createClient());

    // 1. Try dedicated `pack_qa_audits` table first (if migration applied)
    const { error: dedicatedErr } = await (supabase as any)
      .from('pack_qa_audits')
      .upsert(
        {
          mystery_id: record.mysteryId,
          audit_type: 'customer_pack',
          overall_score: record.overallScore,
          passed: record.passed,
          status: record.needsAdminReview ? 'needs_review' : record.passed ? 'passed' : 'failed',
          needs_admin_review: record.needsAdminReview,
          qa_report: {
            ...(record.qaReport || {}),
            mysteryTitle: record.mysteryTitle,
            escalationReasons: record.escalationReasons || [],
            estimatedQaCostUsd: record.estimatedQaCostUsd,
          },
          deterministic_report: record.deterministicAudit,
          updated_at: record.updatedAt,
        },
        { onConflict: 'mystery_id' }
      );

    if (!dedicatedErr) {
      return true;
    }

    // 2. Seamless durable fallback: `platform_settings` JSONB key-value store (already live in production!)
    const { error: settingsErr } = await (supabase as any)
      .from('platform_settings')
      .upsert(
        {
          id: `qa_audit:${record.mysteryId}`,
          config_json: record,
          updated_at: record.updatedAt,
          updated_by: 'qa_engine',
        },
        { onConflict: 'id' }
      );

    return !settingsErr;
  } catch (err) {
    console.warn('[pack-qa-persistence] Non-fatal Supabase QA save warning:', err);
    return false;
  }
}

/**
 * Loads the durable Pack QA Audit record for a mystery from Supabase Postgres
 * (falling back to local dev cache if present).
 */
export async function loadPackQaAuditFromSupabase(
  mysteryId: string,
  supabaseClient?: any
): Promise<PersistedPackQaRecord | null> {
  if (!mysteryId) return null;

  try {
    const supabase = supabaseClient || (await createClient());

    // 1. Try dedicated `pack_qa_audits` table first
    const { data: dedicatedRow, error: dedicatedErr } = await (supabase as any)
      .from('pack_qa_audits')
      .select('*')
      .eq('mystery_id', mysteryId)
      .maybeSingle();

    if (!dedicatedErr && dedicatedRow && (dedicatedRow.qa_report || dedicatedRow.deterministic_report)) {
      return {
        mysteryId,
        mysteryTitle: dedicatedRow.qa_report?.mysteryTitle,
        updatedAt: dedicatedRow.updated_at || new Date().toISOString(),
        overallScore: dedicatedRow.overall_score ?? dedicatedRow.qa_report?.overallScore ?? 0,
        passed: Boolean(dedicatedRow.passed),
        needsAdminReview: Boolean(dedicatedRow.needs_admin_review),
        escalationReasons: dedicatedRow.qa_report?.escalationReasons || [],
        estimatedQaCostUsd: dedicatedRow.qa_report?.estimatedQaCostUsd,
        qaReport: dedicatedRow.qa_report || null,
        deterministicAudit: dedicatedRow.deterministic_report || null,
        blindDetectiveProof: dedicatedRow.qa_report?.blindDetectiveProof || null,
      };
    }

    // 2. Fallback: `platform_settings` keyed row (`qa_audit:{mysteryId}`)
    const { data: settingsRow, error: settingsErr } = await (supabase as any)
      .from('platform_settings')
      .select('config_json, updated_at')
      .eq('id', `qa_audit:${mysteryId}`)
      .maybeSingle();

    if (!settingsErr && settingsRow?.config_json) {
      return settingsRow.config_json as PersistedPackQaRecord;
    }
  } catch (err) {
    console.warn('[pack-qa-persistence] Non-fatal Supabase QA load warning:', err);
  }

  return readLocalJson<PersistedPackQaRecord>(getLocalAuditPath('qa_audit', mysteryId));
}

/**
 * Lists ALL persisted Pack QA Audit records across Supabase (`pack_qa_audits` / `platform_settings`)
 * and local dev cache, deduplicated by `mysteryId` and sorted newest-first.
 * Used by Admin Transactions (red-flag badges), Admin Sidebar (escalation count), and Admin QA Telemetry.
 */
export async function listAllPackQaAuditsFromSupabase(
  supabaseClient?: any
): Promise<PersistedPackQaRecord[]> {
  const byMystery = new Map<string, PersistedPackQaRecord>();

  const upsertNewest = (rec: PersistedPackQaRecord) => {
    if (!rec?.mysteryId) return;
    const prev = byMystery.get(rec.mysteryId);
    if (!prev || Date.parse(rec.updatedAt || '') >= Date.parse(prev.updatedAt || '')) {
      byMystery.set(rec.mysteryId, rec);
    }
  };

  try {
    const supabase = supabaseClient || (await createClient());

    // 1. Dedicated `pack_qa_audits` table
    const { data: dedicatedRows, error: dedicatedErr } = await (supabase as any)
      .from('pack_qa_audits')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);

    if (!dedicatedErr && Array.isArray(dedicatedRows)) {
      for (const row of dedicatedRows) {
        if (!row?.mystery_id || (!row.qa_report && !row.deterministic_report)) continue;
        upsertNewest({
          mysteryId: row.mystery_id,
          mysteryTitle: row.qa_report?.mysteryTitle,
          updatedAt: row.updated_at || new Date().toISOString(),
          overallScore: row.overall_score ?? row.qa_report?.overallScore ?? 0,
          passed: Boolean(row.passed),
          needsAdminReview: Boolean(row.needs_admin_review),
          escalationReasons: row.qa_report?.escalationReasons || [],
          estimatedQaCostUsd: row.qa_report?.estimatedQaCostUsd,
          qaReport: row.qa_report || null,
          deterministicAudit: row.deterministic_report || null,
          blindDetectiveProof: row.qa_report?.blindDetectiveProof || null,
        });
      }
    }

    // 2. Fallback `platform_settings` rows (`qa_audit:*`)
    const { data: settingsRows, error: settingsErr } = await (supabase as any)
      .from('platform_settings')
      .select('id, config_json, updated_at')
      .like('id', 'qa_audit:%')
      .order('updated_at', { ascending: false })
      .limit(200);

    if (!settingsErr && Array.isArray(settingsRows)) {
      for (const row of settingsRows) {
        if (row?.config_json?.mysteryId) {
          upsertNewest(row.config_json as PersistedPackQaRecord);
        }
      }
    }
  } catch (err) {
    console.warn('[pack-qa-persistence] Non-fatal listAllPackQaAudits warning:', err);
  }

  // 3. Also merge any local dev cache entries
  try {
    const dir = getLocalAuditDir();
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter((f) => f.startsWith('qa_audit-') && f.endsWith('.json'));
      for (const f of files) {
        const parsed = readLocalJson<PersistedPackQaRecord>(path.join(dir, f));
        if (parsed?.mysteryId) upsertNewest(parsed);
      }
    }
  } catch {
    // Ignore on serverless
  }

  return Array.from(byMystery.values()).sort(
    (a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0)
  );
}

/**
 * Categorizes free-text AI QA failure notes and Layer-1 deterministic issue codes
 * into structured failure buckets for the Admin QA Telemetry Dashboard.
 */
function classifyFailureReason(text: string): string {
  const t = text.toLowerCase();
  if (/outfit|costume|dress|suit|jacket|shirt|wearing|clothes|attire/.test(t)) {
    return 'Outfit / Costume Mismatch';
  }
  if (/beard|glasses|hair|stubble|moustache|mustache|blonde|brunette|bald|trait/.test(t)) {
    return 'Hair / Beard / Glasses Drift';
  }
  if (/face|identity|lookalike|person|character|cast|wrong guest|wrong suspect/.test(t)) {
    return 'Cast / Face Identity Match';
  }
  if (/accent|voice|audio|mp3|pronounc|elevenlabs|speaker|whisper|garbled|duplicate_audio/.test(t)) {
    return 'Audio Voice / Accent / Gender';
  }
  if (/pronoun|gender|he\/she|his\/her|brother|sister|husband|wife/.test(t)) {
    return 'Pronouns & Gender-Flex';
  }
  if (/token|ghost_suspect|uncast|\{\{/.test(t)) {
    return 'Raw Token / Ghost Cast Leak';
  }
  if (/victim|time of death|post_mortem|timeline|chronolog|spoiler|host_spoiler/.test(t)) {
    return 'Timeline / Victim ToD / Spoiler';
  }
  if (/missing_media|broken|too small|http 404|http 500|bytes|asset_integrity/.test(t)) {
    return 'Broken / Missing Media Asset';
  }
  return 'Scene Logic & General Polish';
}

/**
 * Estimates verification & retry USD cost from a persisted pack QA record
 * (Gemini 2.5 Flash vision/audio ~$0.002/call, Gemini image retry ~$0.04, ElevenLabs retry ~$0.05).
 */
export function estimatePackQaCostUsd(record: PersistedPackQaRecord): number {
  if (typeof record.estimatedQaCostUsd === 'number' && record.estimatedQaCostUsd > 0) {
    return Number(record.estimatedQaCostUsd.toFixed(4));
  }
  const qa = record.qaReport || {};
  const portraitsAudited = Number(qa.portraitsAudited || qa.portraitScores?.length || 0);
  const portraitsHealed = Number(qa.portraitsRegenerated || 0);
  const visualAudited = Number(qa.visualCluesAudited || qa.clueScores?.length || 0);
  const visualHealed = Number(qa.visualCluesRegenerated || 0);
  const audioAudited = Number(qa.audioCluesAudited || qa.audioScores?.length || 0);
  const audioHealed = Number(qa.audioCluesRegenerated || 0);

  const criticCallsCost = (portraitsAudited + visualAudited + audioAudited + 1) * 0.0025;
  const imageRetryCost = (portraitsHealed + visualHealed) * 0.04;
  const audioRetryCost = audioHealed * 0.05;
  return Number((criticCallsCost + imageRetryCost + audioRetryCost).toFixed(4));
}

/**
 * Aggregates all persisted QA audit records into the Admin QA Quality Telemetry Dashboard metrics.
 */
export function computeQaTelemetrySummary(
  records: PersistedPackQaRecord[],
  mysteryTitleMap?: Map<string, string>
): QaTelemetrySummary {
  const reasonCounts = new Map<string, number>();
  const bumpReason = (rawText: string) => {
    const cat = classifyFailureReason(rawText);
    reasonCounts.set(cat, (reasonCounts.get(cat) || 0) + 1);
  };

  let packsPassing = 0;
  let packsNeedingReview = 0;
  let scoreSum = 0;
  let totalQaCostUsd = 0;

  const gateStats = {
    portraits: { audited: 0, firstPass: 0, healed: 0, finalPassed: 0 },
    visualClues: { audited: 0, firstPass: 0, healed: 0, finalPassed: 0 },
    audioClues: { audited: 0, firstPass: 0, healed: 0, finalPassed: 0 },
    layer1: { checkedPacks: 0, cleanPacks: 0, totalCriticalIssues: 0 },
  };

  const flaggedPacks: QaTelemetrySummary['flaggedPacks'] = [];
  const recentAudits: QaTelemetrySummary['recentAudits'] = [];

  for (const rec of records) {
    if (rec.passed && !rec.needsAdminReview) packsPassing++;
    if (rec.needsAdminReview) packsNeedingReview++;
    scoreSum += Number(rec.overallScore || 0);

    const estCost = estimatePackQaCostUsd(rec);
    totalQaCostUsd += estCost;

    const qa = rec.qaReport || {};
    const portraitScores: any[] = Array.isArray(qa.portraitScores) ? qa.portraitScores : [];
    const clueScores: any[] = Array.isArray(qa.clueScores) ? qa.clueScores : [];
    const audioScores: any[] = Array.isArray(qa.audioScores) ? qa.audioScores : [];

    for (const p of portraitScores) {
      gateStats.portraits.audited++;
      const passedFirst = !p.regenerated && (p.initialScore ?? p.finalScore ?? 0) >= 82;
      if (passedFirst) gateStats.portraits.firstPass++;
      if (p.regenerated) {
        gateStats.portraits.healed++;
        bumpReason(p.note || 'portrait outfit or identity drift');
      } else if (!passedFirst) {
        bumpReason(p.note || 'portrait failed QA');
      }
      if ((p.finalScore ?? 0) >= 82 || p.passed) gateStats.portraits.finalPassed++;
    }

    for (const c of clueScores) {
      gateStats.visualClues.audited++;
      const passedFirst = !c.regenerated && (c.initialScore ?? c.finalScore ?? 0) >= 82;
      if (passedFirst) gateStats.visualClues.firstPass++;
      if (c.regenerated) {
        gateStats.visualClues.healed++;
        bumpReason(c.note || 'clue photo outfit or cast mismatch');
      } else if (!passedFirst) {
        bumpReason(c.note || 'clue photo failed QA');
      }
      if ((c.finalScore ?? 0) >= 82 || c.passed) gateStats.visualClues.finalPassed++;
    }

    for (const a of audioScores) {
      gateStats.audioClues.audited++;
      const passedFirst = !a.regenerated && (a.initialScore ?? a.finalScore ?? 0) >= 80;
      if (passedFirst) gateStats.audioClues.firstPass++;
      if (a.regenerated) {
        gateStats.audioClues.healed++;
        bumpReason(a.note || 'audio voice accent or clarity mismatch');
      } else if (!passedFirst) {
        bumpReason(a.note || 'audio wiretap failed QA');
      }
      if ((a.finalScore ?? 0) >= 80 || a.passed) gateStats.audioClues.finalPassed++;
    }

    if (rec.deterministicAudit) {
      gateStats.layer1.checkedPacks++;
      if (rec.deterministicAudit.passed) gateStats.layer1.cleanPacks++;
      for (const issue of rec.deterministicAudit.issues || []) {
        if (issue.severity === 'critical') gateStats.layer1.totalCriticalIssues++;
        bumpReason(`${issue.code} ${issue.message}`);
      }
    }

    const title =
      rec.mysteryTitle ||
      mysteryTitleMap?.get(rec.mysteryId) ||
      `Mystery ${rec.mysteryId.slice(0, 8)}`;

    const reasons = rec.escalationReasons?.length
      ? rec.escalationReasons
      : rec.needsAdminReview
      ? [`Overall score ${rec.overallScore}/100 or unresolved flagged asset(s)`]
      : [];

    if (rec.needsAdminReview) {
      flaggedPacks.push({
        mysteryId: rec.mysteryId,
        mysteryTitle: title,
        overallScore: rec.overallScore,
        updatedAt: rec.updatedAt,
        reasons,
      });
    }

    const packAssetsAudited = portraitScores.length + clueScores.length + audioScores.length;
    const packAssetsHealed =
      portraitScores.filter((x) => x.regenerated).length +
      clueScores.filter((x) => x.regenerated).length +
      audioScores.filter((x) => x.regenerated).length +
      Number(qa.textIssuesRepaired || 0);

    recentAudits.push({
      mysteryId: rec.mysteryId,
      mysteryTitle: title,
      updatedAt: rec.updatedAt,
      overallScore: rec.overallScore,
      passed: rec.passed,
      needsAdminReview: rec.needsAdminReview,
      assetsAudited: packAssetsAudited,
      assetsHealed: packAssetsHealed,
      estimatedCostUsd: estCost,
      reasons,
    });
  }

  const totalAssetsAudited =
    gateStats.portraits.audited + gateStats.visualClues.audited + gateStats.audioClues.audited;
  const firstPassPassedAssets =
    gateStats.portraits.firstPass + gateStats.visualClues.firstPass + gateStats.audioClues.firstPass;
  const finalPassedAssets =
    gateStats.portraits.finalPassed +
    gateStats.visualClues.finalPassed +
    gateStats.audioClues.finalPassed;
  const totalAssetsHealed =
    gateStats.portraits.healed + gateStats.visualClues.healed + gateStats.audioClues.healed;

  const firstPassRatePct =
    totalAssetsAudited > 0 ? Math.round((firstPassPassedAssets / totalAssetsAudited) * 100) : 100;
  const finalPostHealRatePct =
    totalAssetsAudited > 0 ? Math.round((finalPassedAssets / totalAssetsAudited) * 100) : 100;

  const totalReasons = Array.from(reasonCounts.values()).reduce((acc, n) => acc + n, 0);
  const topFailureReasons: QaTelemetryFailureCategory[] = Array.from(reasonCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([category, count]) => ({
      category,
      count,
      pct: totalReasons > 0 ? Math.round((count / totalReasons) * 100) : 0,
    }));

  return {
    totalPacksAudited: records.length,
    packsPassing,
    packsNeedingReview,
    avgOverallScore: records.length > 0 ? Math.round(scoreSum / records.length) : 0,
    totalAssetsAudited,
    firstPassPassedAssets,
    finalPassedAssets,
    totalAssetsHealed,
    firstPassRatePct,
    finalPostHealRatePct,
    avgCostPerPackUsd:
      records.length > 0 ? Number((totalQaCostUsd / records.length).toFixed(4)) : 0,
    totalQaCostUsd: Number(totalQaCostUsd.toFixed(4)),
    gateStats,
    topFailureReasons,
    flaggedPacks,
    recentAudits: recentAudits.slice(0, 25),
  };
}

/**
 * #5 AUTOMATED RED-FLAG ESCALATION EMAIL (Pre-Party Safety Net)
 * Sends an instant admin email via Resend whenever a customer pack finishes with
 * an asset scoring < 80, critical Layer-1 leaks, or a failed auto-heal retry.
 */
export async function sendAdminQaEscalationEmail({
  mysteryId,
  mysteryTitle,
  overallScore,
  escalationReasons,
  customerName,
  customerEmail,
}: {
  mysteryId: string;
  mysteryTitle: string;
  overallScore: number;
  escalationReasons: string[];
  customerName?: string;
  customerEmail?: string | null;
}): Promise<{ sent: boolean; reason?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) {
    return { sent: false, reason: 'RESEND_API_KEY not configured' };
  }

  const adminEmail =
    process.env.ADMIN_NOTIFICATION_EMAIL ||
    process.env.SUPPORT_EMAIL ||
    'hello@backpocketmysteries.com';
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://backpocketmysteries.com').replace(
    /\/+$/,
    ''
  );
  const inspectUrl = `${siteUrl}/en/admin/transactions/${mysteryId}`;

  const reasonsHtml = escalationReasons
    .slice(0, 10)
    .map((r) => `<li style="margin-bottom:6px;color:#991b1b;">${r.replace(/</g, '&lt;')}</li>`)
    .join('');

  try {
    const resend = new Resend(resendKey);
    await resend.emails.send({
      from: 'Back Pocket Mysteries QA <noreply@backpocketmysteries.com>',
      to: [adminEmail],
      subject: `⚠️ QA Alert (${overallScore}/100): "${mysteryTitle}" Needs Admin Review`,
      html: `
        <div style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #fecaca;border-radius:16px;">
          <div style="background:#991b1b;color:#ffffff;padding:16px 20px;border-radius:12px;">
            <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;opacity:0.9;">Pre-Party QA Safety Net</div>
            <h1 style="margin:6px 0 0;font-size:20px;font-weight:900;">⚠️ Pack Flagged for Admin Review</h1>
          </div>
          <div style="padding:18px 4px;">
            <p style="font-size:14px;color:#1e293b;margin:0 0 12px;">
              <strong>${mysteryTitle.replace(/</g, '&lt;')}</strong> finished QA with score <strong>${overallScore}/100</strong> and still has unresolved item(s) after automated self-healing.
            </p>
            ${
              customerName || customerEmail
                ? `<p style="font-size:13px;color:#475569;margin:0 0 14px;"><strong>Customer:</strong> ${(customerName || 'Host').replace(/</g, '&lt;')}${customerEmail ? ` (${customerEmail.replace(/</g, '&lt;')})` : ''}</p>`
                : ''
            }
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:14px 16px;margin-bottom:18px;">
              <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#b91c1c;margin-bottom:8px;">Flagged Issues</div>
              <ul style="margin:0;padding-left:18px;font-size:13px;">${reasonsHtml}</ul>
            </div>
            <a href="${inspectUrl}" style="display:inline-block;background:#e11d48;color:#ffffff;text-decoration:none;font-weight:800;font-size:13px;padding:12px 22px;border-radius:10px;">
              Inspect &amp; Regenerate in 10 Seconds →
            </a>
          </div>
        </div>
      `,
    });
    return { sent: true };
  } catch (err: any) {
    console.warn('[pack-qa-persistence] Non-fatal QA escalation email error:', err?.message || err);
    return { sent: false, reason: err?.message || 'Resend send failed' };
  }
}

/**
 * Durably saves a Base Pack's 4-Pack Pre-Launch Stress-Test Suite to Supabase Postgres
 * so certified Mystery Base Packs keep their 7-Box certification across Vercel cold starts.
 */
export async function savePreLaunchQaSuiteToSupabase(
  mysteryId: string,
  suite: any,
  supabaseClient?: any
): Promise<boolean> {
  if (!mysteryId || !suite) return false;
  writeLocalJson(getLocalAuditPath('prelaunch_qa', mysteryId), suite);

  try {
    const supabase = supabaseClient || (await createClient());
    const { error: dedicatedErr } = await (supabase as any)
      .from('pack_qa_audits')
      .upsert(
        {
          mystery_id: mysteryId,
          audit_type: 'prelaunch_suite',
          overall_score: suite?.performanceReview?.overallScore ?? 0,
          passed: Boolean(suite?.performanceReview?.readyToPublish),
          status: suite?.status || 'completed',
          prelaunch_suite: suite,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'mystery_id' }
      );

    if (!dedicatedErr) return true;

    const { error: settingsErr } = await (supabase as any)
      .from('platform_settings')
      .upsert(
        {
          id: `prelaunch_qa:${mysteryId}`,
          config_json: suite,
          updated_at: new Date().toISOString(),
          updated_by: 'prelaunch_qa_runner',
        },
        { onConflict: 'id' }
      );
    return !settingsErr;
  } catch {
    return false;
  }
}

export async function loadPreLaunchQaSuiteFromSupabase(
  mysteryId: string,
  supabaseClient?: any
): Promise<any | null> {
  if (!mysteryId) return null;
  try {
    const supabase = supabaseClient || (await createClient());

    const { data: dedicatedRow, error: dedicatedErr } = await (supabase as any)
      .from('pack_qa_audits')
      .select('prelaunch_suite')
      .eq('mystery_id', mysteryId)
      .maybeSingle();

    if (!dedicatedErr && dedicatedRow?.prelaunch_suite) {
      return dedicatedRow.prelaunch_suite;
    }

    const { data: settingsRow, error: settingsErr } = await (supabase as any)
      .from('platform_settings')
      .select('config_json')
      .eq('id', `prelaunch_qa:${mysteryId}`)
      .maybeSingle();

    if (!settingsErr && settingsRow?.config_json) {
      return settingsRow.config_json;
    }
  } catch {
    // fallback to local
  }
  return readLocalJson(getLocalAuditPath('prelaunch_qa', mysteryId));
}
