import fs from 'fs';
import path from 'path';
import { createClient } from '@/utils/supabase/server';
import type { DeterministicPackAudit } from '@/utils/clue-verification';

export interface PersistedPackQaRecord {
  mysteryId: string;
  updatedAt: string;
  overallScore: number;
  passed: boolean;
  needsAdminReview: boolean;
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

function getLocalAuditPath(prefix: string, mysteryId: string): string {
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), '.local-data', 'pack-qa-audits');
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
          qa_report: record.qaReport,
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
        updatedAt: dedicatedRow.updated_at || new Date().toISOString(),
        overallScore: dedicatedRow.overall_score ?? dedicatedRow.qa_report?.overallScore ?? 0,
        passed: Boolean(dedicatedRow.passed),
        needsAdminReview: Boolean(dedicatedRow.needs_admin_review),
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
