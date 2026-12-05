import { NextRequest, NextResponse } from 'next/server';
import {
  listActiveDurableGenerationJobs,
  updateDurableGenerationJob,
} from '@/lib/generation-job-queue';
import { advanceMysteryGenerationOneStep } from '@/lib/background-mystery-generator';
import {
  listAllPackQaAuditsFromSupabase,
  savePackQaAuditToSupabase,
} from '@/lib/pack-qa-persistence';
import { auditAndHealCustomerPackAction } from '@/app/actions/generator';

export const maxDuration = 300;

function isAuthorizedCronRequest(req: NextRequest): boolean {
  if (process.env.NODE_ENV === 'development') return true;
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization') || '';
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true;
  if (req.headers.get('x-vercel-cron') === '1') return true;
  return false;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startedMs = Date.now();
  const MAX_TICK_MS = 48_000;
  const requestedMysteryId = req.nextUrl.searchParams.get('mysteryId') || null;

  const jobResults: Array<{
    mysteryId: string;
    stepsRun: number;
    status: string;
    progress: number;
  }> = [];
  const autoHealResults: Array<{
    mysteryId: string;
    previousScore: number;
    newScore: number;
    cleared: boolean;
  }> = [];

  try {
    // =========================================================================
    // PART A: ADVANCE ALL ACTIVE PAID GENERATION JOBS HANDS-FREE
    // =========================================================================
    const activeJobs = await listActiveDurableGenerationJobs();
    const targetJobs = requestedMysteryId
      ? activeJobs.filter((j) => j.mysteryId === requestedMysteryId)
      : activeJobs;

    for (const job of targetJobs) {
      if (Date.now() - startedMs > MAX_TICK_MS) break;

      let stepsRun = 0;
      let latestStatus: string = job.status;
      let latestProgress = job.progress || 15;

      // Advance up to 5 checkpoints per cron tick per pack so packs complete in ~3-6 minutes
      for (let i = 0; i < 5; i++) {
        if (Date.now() - startedMs > MAX_TICK_MS) break;
        const stepRes = await advanceMysteryGenerationOneStep({
          mysteryId: job.mysteryId,
          slug: job.slug,
          mysteryTitle: job.mysteryTitle,
          customerEmail: job.customerEmail,
          customerName: job.customerName,
          pin: job.pin,
          locale: job.locale || 'en',
        });
        latestStatus = stepRes.status;
        latestProgress = stepRes.progress;
        if (stepRes.didWork) stepsRun++;
        if (stepRes.status === 'ready' || stepRes.status === 'idle' || !stepRes.didWork) {
          break;
        }
      }

      if (latestStatus === 'generating') {
        await updateDurableGenerationJob(job.mysteryId, {
          progress: latestProgress,
        }).catch(() => {});
      }

      jobResults.push({
        mysteryId: job.mysteryId,
        stepsRun,
        status: latestStatus,
        progress: latestProgress,
      });
    }

    // =========================================================================
    // PART B: SILENT POST-DELIVERY QA AUTO-HEAL SWEEPER
    // Quietly repairs any flagged pack (up to 2 background sweeps) while founder is offline
    // =========================================================================
    if (!requestedMysteryId && Date.now() - startedMs < MAX_TICK_MS - 15_000) {
      const allAudits = await listAllPackQaAuditsFromSupabase().catch(() => []);
      const activeMysteryIds = new Set(activeJobs.map((j) => j.mysteryId));

      const candidate = allAudits.find((rec) => {
        if (!rec.needsAdminReview) return false;
        if (activeMysteryIds.has(rec.mysteryId)) return false;
        const cronTries = Number((rec.qaReport as any)?.cronAutoHealAttempts || 0);
        if (cronTries >= 2) return false;
        // Wait at least 3 minutes after last audit so transient API rate limits clear
        const ageMs = Date.now() - (Date.parse(rec.updatedAt || '') || 0);
        return ageMs >= 3 * 60 * 1000 && ageMs <= 7 * 24 * 60 * 60 * 1000;
      });

      if (candidate) {
        const prevAttempts = Number((candidate.qaReport as any)?.cronAutoHealAttempts || 0);
        // Mark attempt count first so even if this run times out it won't loop forever
        await savePackQaAuditToSupabase({
          ...candidate,
          qaReport: {
            ...(candidate.qaReport || {}),
            cronAutoHealAttempts: prevAttempts + 1,
          },
          updatedAt: new Date().toISOString(),
        }).catch(() => {});

        const healedReport = await auditAndHealCustomerPackAction(candidate.mysteryId);
        // Preserve the incremented attempt counter on the freshly saved audit
        const updatedPassed = Boolean(healedReport.passed && healedReport.overallScore >= 82);
        await savePackQaAuditToSupabase({
          ...candidate,
          overallScore: healedReport.overallScore,
          passed: updatedPassed,
          needsAdminReview: !updatedPassed,
          qaReport: {
            ...healedReport,
            cronAutoHealAttempts: prevAttempts + 1,
          },
          deterministicAudit: healedReport.deterministicAudit || candidate.deterministicAudit,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});

        autoHealResults.push({
          mysteryId: candidate.mysteryId,
          previousScore: candidate.overallScore,
          newScore: healedReport.overallScore,
          cleared: updatedPassed,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      elapsedMs: Date.now() - startedMs,
      activeJobsFound: targetJobs.length,
      jobResults,
      autoHealResults,
    });
  } catch (err: any) {
    console.error('[cron/process-generation-jobs] Error:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'Cron worker failed' },
      { status: 500 }
    );
  }
}
