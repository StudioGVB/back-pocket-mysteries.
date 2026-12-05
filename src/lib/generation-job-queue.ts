import fs from 'fs';
import path from 'path';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/server';

export type DurableJobStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface DurableGenerationJob {
  mysteryId: string;
  slug?: string;
  mysteryTitle: string;
  customerEmail?: string | null;
  customerName?: string | null;
  pin?: string;
  locale?: string;
  status: DurableJobStatus;
  progress: number;
  stepLabel: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  readyAt?: string | null;
  lockedUntil?: string | null;
  lastError?: string | null;
}

function getJobSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createAdminClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return null;
}

async function resolveSupabase(supabaseClient?: any) {
  if (supabaseClient) return supabaseClient;
  const admin = getJobSupabaseClient();
  if (admin) return admin;
  return await createClient();
}

function getLocalJobDir(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), '.local-data', 'gen-jobs');
}

function getLocalJobPath(mysteryId: string): string {
  const dir = getLocalJobDir();
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Vercel read-only fs
  }
  const safe = mysteryId.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(dir, `gen_job-${safe}.json`);
}

function writeLocalJob(job: DurableGenerationJob): void {
  try {
    fs.writeFileSync(getLocalJobPath(job.mysteryId), JSON.stringify(job, null, 2), 'utf-8');
  } catch {
    // Non-fatal on serverless
  }
}

function readLocalJob(mysteryId: string): DurableGenerationJob | null {
  try {
    const p = getLocalJobPath(mysteryId);
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8')) as DurableGenerationJob;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Persists a customer pack generation job durably into Supabase Postgres
 * (`platform_settings` keyed by `gen_job:{mysteryId}`) so Vercel serverless
 * container recycles NEVER drop a customer's paid generation job.
 */
export async function enqueueDurableGenerationJob(
  params: {
    mysteryId: string;
    slug?: string;
    mysteryTitle: string;
    customerEmail?: string | null;
    customerName?: string | null;
    pin?: string;
    locale?: string;
  },
  supabaseClient?: any
): Promise<DurableGenerationJob> {
  const now = new Date().toISOString();
  const existing = await loadDurableGenerationJob(params.mysteryId, supabaseClient);

  const job: DurableGenerationJob = {
    mysteryId: params.mysteryId,
    slug: params.slug || existing?.slug || params.mysteryId,
    mysteryTitle: params.mysteryTitle || existing?.mysteryTitle || 'Custom Mystery Pack',
    customerEmail: params.customerEmail ?? existing?.customerEmail ?? null,
    customerName: params.customerName ?? existing?.customerName ?? null,
    pin: params.pin || existing?.pin,
    locale: params.locale || existing?.locale || 'en',
    status: existing?.status === 'ready' ? 'ready' : 'queued',
    progress: existing?.progress ?? 15,
    stepLabel:
      existing?.stepLabel ||
      'Queued on dedicated server worker — generating portraits, clues & voice wiretaps...',
    attempts: existing?.attempts ?? 0,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    readyAt: existing?.readyAt || null,
    lockedUntil: existing?.lockedUntil || null,
    lastError: null,
  };

  writeLocalJob(job);

  try {
    const supabase = await resolveSupabase(supabaseClient);
    await (supabase as any).from('platform_settings').upsert(
      {
        id: `gen_job:${job.mysteryId}`,
        config_json: job,
        updated_at: now,
        updated_by: 'generation_queue',
      },
      { onConflict: 'id' }
    );
  } catch (err) {
    console.warn('[generation-job-queue] Non-fatal enqueue warning:', err);
  }

  return job;
}

export async function loadDurableGenerationJob(
  mysteryId: string,
  supabaseClient?: any
): Promise<DurableGenerationJob | null> {
  if (!mysteryId) return null;
  try {
    const supabase = await resolveSupabase(supabaseClient);
    const { data, error } = await (supabase as any)
      .from('platform_settings')
      .select('config_json')
      .eq('id', `gen_job:${mysteryId}`)
      .maybeSingle();

    if (!error && data?.config_json?.mysteryId) {
      return data.config_json as DurableGenerationJob;
    }
  } catch {
    // fallback to local
  }
  return readLocalJob(mysteryId);
}

export async function updateDurableGenerationJob(
  mysteryId: string,
  patch: Partial<DurableGenerationJob>,
  supabaseClient?: any
): Promise<DurableGenerationJob | null> {
  const existing = await loadDurableGenerationJob(mysteryId, supabaseClient);
  if (!existing) return null;

  const updated: DurableGenerationJob = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  writeLocalJob(updated);

  try {
    const supabase = await resolveSupabase(supabaseClient);
    await (supabase as any).from('platform_settings').upsert(
      {
        id: `gen_job:${mysteryId}`,
        config_json: updated,
        updated_at: updated.updatedAt,
        updated_by: 'generation_queue',
      },
      { onConflict: 'id' }
    );
  } catch (err) {
    console.warn('[generation-job-queue] Non-fatal update warning:', err);
  }

  return updated;
}

/**
 * Distributed lease lock: prevents two concurrent cron runs or browser polls from
 * generating the exact same portrait/clue twice at the same millisecond.
 */
export async function acquireGenerationJobLease(
  mysteryId: string,
  leaseSeconds = 75,
  supabaseClient?: any
): Promise<{ acquired: boolean; job: DurableGenerationJob | null }> {
  const existing = await loadDurableGenerationJob(mysteryId, supabaseClient);
  if (!existing) return { acquired: true, job: null };
  if (existing.status === 'ready') return { acquired: false, job: existing };

  const nowMs = Date.now();
  const lockedMs = existing.lockedUntil ? Date.parse(existing.lockedUntil) : 0;
  if (lockedMs > nowMs) {
    return { acquired: false, job: existing };
  }

  const nextLease = new Date(nowMs + leaseSeconds * 1000).toISOString();
  const updated = await updateDurableGenerationJob(
    mysteryId,
    {
      status: 'processing',
      lockedUntil: nextLease,
      attempts: (existing.attempts || 0) + 1,
    },
    supabaseClient
  );
  return { acquired: true, job: updated };
}

export async function releaseGenerationJobLease(
  mysteryId: string,
  patch?: Partial<DurableGenerationJob>,
  supabaseClient?: any
): Promise<void> {
  await updateDurableGenerationJob(
    mysteryId,
    {
      ...(patch || {}),
      lockedUntil: null,
    },
    supabaseClient
  );
}

export async function completeDurableGenerationJob(
  mysteryId: string,
  supabaseClient?: any
): Promise<void> {
  const now = new Date().toISOString();
  await updateDurableGenerationJob(
    mysteryId,
    {
      status: 'ready',
      progress: 100,
      stepLabel: 'Package complete & ready in My Mysteries (Stories)!',
      readyAt: now,
      lockedUntil: null,
      lastError: null,
    },
    supabaseClient
  );
}

/**
 * Lists all active (queued or processing) generation jobs from Supabase + local cache
 * for the 1-minute Vercel Cron worker to advance hands-free.
 */
export async function listActiveDurableGenerationJobs(
  supabaseClient?: any
): Promise<DurableGenerationJob[]> {
  const byId = new Map<string, DurableGenerationJob>();

  const consider = (job: DurableGenerationJob | null) => {
    if (!job?.mysteryId) return;
    if (job.status !== 'queued' && job.status !== 'processing') return;
    // Ignore stale abandoned jobs older than 6 hours so cron stays fast
    const ageMs = Date.now() - (Date.parse(job.createdAt || '') || Date.now());
    if (ageMs > 6 * 60 * 60 * 1000) return;

    const prev = byId.get(job.mysteryId);
    if (!prev || Date.parse(job.updatedAt || '') >= Date.parse(prev.updatedAt || '')) {
      byId.set(job.mysteryId, job);
    }
  };

  try {
    const supabase = await resolveSupabase(supabaseClient);
    const { data, error } = await (supabase as any)
      .from('platform_settings')
      .select('config_json')
      .like('id', 'gen_job:%')
      .order('updated_at', { ascending: false })
      .limit(50);

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        consider(row?.config_json as DurableGenerationJob);
      }
    }
  } catch (err) {
    console.warn('[generation-job-queue] Non-fatal list warning:', err);
  }

  try {
    const dir = getLocalJobDir();
    if (fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir)) {
        if (!f.startsWith('gen_job-') || !f.endsWith('.json')) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8'));
          consider(parsed);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // serverless
  }

  return Array.from(byId.values()).sort(
    (a, b) => (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0)
  );
}
