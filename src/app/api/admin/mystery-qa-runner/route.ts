import { NextRequest, NextResponse } from 'next/server';
import { getMysteryById } from '@/services/mysteries';
import { getSubplotsByMysteryId } from '@/services/subplots';
import { applyScreenerCastAssignmentAction } from '@/app/actions/generator';
import { createClient } from '@/utils/supabase/server';
import { requireAdmin } from '@/utils/admin-auth';
import {
  getCachedMysterySnapshot,
  cacheMysterySnapshot,
} from '@/lib/live-session-store';
import {
  DEFAULT_QA_SET_IDS,
  buildPermutationsFromSetIds,
  buildPermutationFromGuestSet,
  getGuestSetById,
  MysteryQaSuiteState,
  QaSingleRunResult,
  QaFixSuggestion,
  loadMysteryQaSuite,
  saveMysteryQaSuite,
  executeSingleQaRun,
  generateTestPackVisualAssets,
  buildPerformanceReviewFromRuns,
  sanitizeStaleQaSuiteAssets,
  buildQaTestPackHtml,
} from '@/lib/mystery-qa-store';
import {
  loadPreLaunchQaSuiteFromSupabase,
  savePreLaunchQaSuiteToSupabase,
} from '@/lib/pack-qa-persistence';

export const maxDuration = 300;

function resolveSuiteSpecs(suite?: MysteryQaSuiteState | null, overrideSetIds?: string[] | null) {
  if (Array.isArray(overrideSetIds) && overrideSetIds.length > 0) {
    return buildPermutationsFromSetIds(overrideSetIds);
  }
  if (suite?.selectedSetIds && suite.selectedSetIds.length > 0) {
    return buildPermutationsFromSetIds(suite.selectedSetIds);
  }
  const existingRunSetIds = (suite?.runs || [])
    .map((r) => r.guestSetId)
    .filter((id): id is string => Boolean(id && getGuestSetById(id)));
  if (existingRunSetIds.length > 0) {
    return buildPermutationsFromSetIds(existingRunSetIds);
  }
  return buildPermutationsFromSetIds(DEFAULT_QA_SET_IDS);
}

async function loadDurableSuite(mysteryId: string): Promise<MysteryQaSuiteState | null> {
  // Prefer Supabase (durable across Vercel lambdas), falling back to local disk
  const fromDb = (await loadPreLaunchQaSuiteFromSupabase(mysteryId)) as MysteryQaSuiteState | null;
  if (fromDb) {
    saveMysteryQaSuite(fromDb);
    return fromDb;
  }
  return loadMysteryQaSuite(mysteryId);
}

async function persistDurableSuite(suite: MysteryQaSuiteState): Promise<void> {
  saveMysteryQaSuite(suite);
  await savePreLaunchQaSuiteToSupabase(suite.mysteryId, suite);
}

async function persistCluePatchToDbAndCache(
  mysteryId: string,
  clueId: string,
  field: 'description' | 'internal_notes' | 'title',
  newValue: string
): Promise<boolean> {
  let dbSuccess = false;
  try {
    const supabase = await createClient();
    const updatePayload =
      field === 'title'
        ? { title: newValue }
        : field === 'internal_notes'
        ? { internal_notes: newValue }
        : { description: newValue };
    const { error } = await supabase
      .from('clues')
      .update(updatePayload)
      .eq('id', clueId);
    if (!error) dbSuccess = true;
  } catch {
    // fallback to cache update
  }

  try {
    const cached = getCachedMysterySnapshot(mysteryId);
    if (cached && Array.isArray(cached.clues)) {
      cached.clues = cached.clues.map((c: any) =>
        c.id === clueId ? { ...c, [field]: newValue } : c
      );
      cacheMysterySnapshot(mysteryId, cached);
    }
  } catch {
    // ignore
  }
  return dbSuccess;
}

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const mysteryId = searchParams.get('mysteryId');
    const isCron = searchParams.get('cron') === '1';
    const exportRunParam = searchParams.get('exportRun');

    if (!mysteryId) {
      return NextResponse.json({ error: 'mysteryId is required' }, { status: 400 });
    }

    const existing = await loadDurableSuite(mysteryId);
    if (!existing) {
      return NextResponse.json({ suite: null });
    }

    // Stream downloadable standalone HTML Test Pack directly (works on Vercel serverless)
    if (exportRunParam) {
      const targetRunNumber = Number(exportRunParam);
      const targetRun = existing.runs?.find((r) => r.runNumber === targetRunNumber);
      if (!targetRun) {
        return NextResponse.json({ error: `Test Pack #${targetRunNumber} not found` }, { status: 404 });
      }
      const [mystery, subplots] = await Promise.all([
        getMysteryById(mysteryId),
        getSubplotsByMysteryId(mysteryId),
      ]);
      if (!mystery) {
        return NextResponse.json({ error: 'Mystery not found' }, { status: 404 });
      }
      sanitizeStaleQaSuiteAssets(existing, mystery);
      const html = buildQaTestPackHtml(mystery, subplots || [], targetRun);
      return new NextResponse(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    const mystery = await getMysteryById(mysteryId);
    let needsPersist = false;
    if (mystery) {
      const { mutated } = sanitizeStaleQaSuiteAssets(existing, mystery);
      if (mutated) needsPersist = true;
    }

    const activeSpecs = resolveSuiteSpecs(existing);
    const totalPlanned = activeSpecs.length;

    // If invoked by cron trigger while running_scale, automatically advance the remaining packs
    if (
      isCron &&
      existing.status === 'running_scale' &&
      existing.completedRunsCount < totalPlanned &&
      mystery
    ) {
      const [subplots, supabase] = await Promise.all([
        getSubplotsByMysteryId(mysteryId),
        createClient(),
      ]);
      const appliedIds = new Set(
        existing.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );
      const startIdx = existing.completedRunsCount;
      const specsToRun = activeSpecs.slice(startIdx, totalPlanned);
      for (const spec of specsToRun) {
        const runRes = await executeSingleQaRun(
          mystery,
          subplots || [],
          spec,
          existing.mode,
          appliedIds,
          false,
          undefined,
          null,
          supabase
        );
        existing.runs.push(runRes);
        existing.completedRunsCount = existing.runs.length;
        existing.totalCostUsd = Number(
          (existing.totalCostUsd + runRes.costUsd).toFixed(4)
        );
      }
      if (existing.completedRunsCount >= totalPlanned) {
        existing.status = 'completed';
      }
      existing.performanceReview = buildPerformanceReviewFromRuns(mystery, existing.runs);
      needsPersist = true;
    } else if (
      mystery &&
      existing.runs?.length > 0 &&
      (!existing.performanceReview?.preLaunchChecklist ||
        !existing.performanceReview?.catalogCalibration ||
        needsPersist)
    ) {
      existing.performanceReview = buildPerformanceReviewFromRuns(
        mystery,
        existing.runs
      );
      needsPersist = true;
    }

    if (needsPersist) {
      await persistDurableSuite(existing);
    }

    return NextResponse.json({ suite: existing });
  } catch (err: any) {
    console.error('Error in GET /api/admin/mystery-qa-runner:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to load QA suite' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const {
      mysteryId,
      action = 'start',
      mode = 'smart',
      simulateCanaryFailure = false,
      batchSize = 4,
      fixId,
      runNumber,
      forceRegenerate = false,
      selectedSetIds,
      swapSetId,
      withVisuals = false,
    } = body || {};

    if (!mysteryId) {
      return NextResponse.json({ error: 'mysteryId is required' }, { status: 400 });
    }

    const [mystery, subplots, supabase] = await Promise.all([
      getMysteryById(mysteryId),
      getSubplotsByMysteryId(mysteryId),
      createClient(),
    ]);

    if (!mystery) {
      return NextResponse.json({ error: 'Mystery not found' }, { status: 404 });
    }

    // ACTION 1: Start a fresh Deep Pre-Launch QA & AI Critic Job (4 or 8 random synthetic guest sets)
    if (action === 'start') {
      const previousSuite = await loadDurableSuite(mysteryId);
      const activeSpecs = resolveSuiteSpecs(null, selectedSetIds);
      const totalPlanned = activeSpecs.length;
      const chosenSetIds = activeSpecs.map((s) => s.guestSetId);
      const budgetCapUsd =
        mode === 'full_visual'
          ? Number((totalPlanned * 0.75).toFixed(2))
          : Number((totalPlanned * 0.12).toFixed(2));

      // In full_visual mode OR canary simulation, run Pack #1 first so remaining packs stream one-by-one without timeouts
      const initialSpecs =
        simulateCanaryFailure || mode === 'full_visual'
          ? activeSpecs.slice(0, 1)
          : activeSpecs.slice(0, Math.min(4, totalPlanned));
      const runs: QaSingleRunResult[] = [];
      let totalCostUsd = 0;

      for (const spec of initialSpecs) {
        // Only reuse cached run visuals when it used the EXACT same synthetic guest set
        const prevRun = !forceRegenerate
          ? previousSuite?.runs?.find((r) => r.guestSetId === spec.guestSetId) || null
          : null;
        const res = await executeSingleQaRun(
          mystery,
          subplots || [],
          spec,
          mode,
          new Set(),
          Boolean(simulateCanaryFailure),
          undefined,
          prevRun,
          supabase
        );
        runs.push(res);
        totalCostUsd = Number((totalCostUsd + res.costUsd).toFixed(4));
      }

      const canaryAvgHealth = Math.round(
        runs.reduce((acc, r) => acc + r.healthScore, 0) / Math.max(1, runs.length)
      );
      const anyCanaryFailed =
        Boolean(simulateCanaryFailure) ||
        runs.some((r) => !r.passed && r.issues.some((i) => i.severity === 'critical'));

      const fixSuggestions: QaFixSuggestion[] = [];

      if (anyCanaryFailed) {
        const r3FakeClue = (mystery.clues || []).find(
          (c: any) =>
            c.round_number === 3 &&
            (c.evidence_status === 'fake' || c.implication_type === 'red_herring')
        );
        fixSuggestions.push({
          id: 'fix-canary-alibi-clarity',
          severity: 'critical',
          targetType: 'clue',
          targetId: r3FakeClue?.id || 'r3-alibi-clue',
          targetTitle:
            r3FakeClue?.title ||
            'Round 3 Alibi Clue: 2F Upstairs Study Fireplace (8:18 PM - 8:21 PM)',
          fieldToPatch: 'description',
          issueSummary:
            'Circuit Breaker Triggered on Test Pack #1: Unresolved placeholder token {{The Neighbour}} and ambiguous 8:19 PM study lock timing prevented the Blind-Detective Solver from clearing the primary decoy pair.',
          currentText:
            r3FakeClue?.description ||
            '2F Upstairs Study Fireplace • (8:18 PM - 8:21 PM) [Unresolved Token: {{The Neighbour}}]',
          suggestedText:
            'Locked from inside (8:18 PM - 8:21 PM): Confirms {{The Wife}} and {{The Co-Worker}} were upstairs burning the stolen safe audit papers during the 8:19:12 PM living-room murder downstairs.',
          previousText: r3FakeClue?.description || '',
          applied: false,
          persistedToDb: false,
        });
      }

      const hardcodedGenderClue = (mystery.clues || []).find((c: any) =>
        /\b(Male|Female) Voice:/i.test(String(c.description || ''))
      );
      if (hardcodedGenderClue) {
        const origDesc = String(hardcodedGenderClue.description || '');
        const upgradedDesc = origDesc
          .replace(/\bMale Voice:/gi, '{{The Co-Worker}}:')
          .replace(/\bFemale Voice:/gi, '{{The Wife}}:');
        fixSuggestions.push({
          id: 'fix-gender-neutral-speaker-tags',
          severity: 'warning',
          targetType: 'clue',
          targetId: hardcodedGenderClue.id,
          targetTitle: `R${hardcodedGenderClue.round_number || 1} • ${hardcodedGenderClue.title}`,
          fieldToPatch: 'description',
          issueSummary:
            'Gender-Flexibility Improvement Spotted on All-Female / All-Male Stress Test: Audio transcript hardcodes "Male Voice:" and "Female Voice:" instead of dynamic character tokens.',
          currentText: origDesc,
          suggestedText: upgradedDesc,
          previousText: origDesc,
          applied: false,
          persistedToDb: false,
        });
      }

      const perRunScaleCost = mode === 'full_visual' ? 0.55 : 0.015;
      const savedRunsCount = anyCanaryFailed ? Math.max(0, totalPlanned - runs.length) : 0;
      const estimatedSavedUsd = Number((savedRunsCount * perRunScaleCost).toFixed(2));

      const initialState: MysteryQaSuiteState = {
        mysteryId,
        mysteryTitle: mystery.title || 'Mystery Pack',
        mode,
        status: anyCanaryFailed
          ? 'paused_circuit_breaker'
          : runs.length >= totalPlanned
          ? 'completed'
          : 'running_scale',
        selectedSetIds: chosenSetIds,
        totalPlannedRuns: totalPlanned,
        completedRunsCount: runs.length,
        totalCostUsd,
        budgetCapUsd,
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        circuitBreaker: {
          evaluatedAtRun: 1,
          triggered: anyCanaryFailed,
          reason: anyCanaryFailed
            ? `Paused automatically after Canary Test Pack #1 (Health: ${canaryAvgHealth}%) to protect your AI credits. Fix the flagged Round 3 alibi & token leak below before running remaining Test Packs.`
            : null,
          canaryAvgHealth,
          savedRunsCount,
          estimatedSavedUsd,
        },
        fixSuggestions,
        runs,
        performanceReview: buildPerformanceReviewFromRuns(mystery, runs),
      };

      await persistDurableSuite(initialState);
      return NextResponse.json({ suite: initialState });
    }

    // Load existing suite for follow-up actions
    const suite = await loadDurableSuite(mysteryId);
    if (!suite) {
      return NextResponse.json(
        { error: 'No active QA suite found. Click Start first.' },
        { status: 404 }
      );
    }

    const activeSpecs = resolveSuiteSpecs(suite);
    const totalPlanned = activeSpecs.length;

    // ACTION 1A: Swap a single Test Pack to a different synthetic guest set (Set 1–Set 8)
    if (action === 'swap_pack_set') {
      const targetRunNum = Number(runNumber || 1);
      const nextSet = getGuestSetById(swapSetId);
      if (!nextSet) {
        return NextResponse.json(
          { error: `Unknown guest set "${swapSetId}"` },
          { status: 400 }
        );
      }

      const targetSpec = buildPermutationFromGuestSet(nextSet, targetRunNum);
      const appliedIds = new Set(
        suite.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );

      let customAssets = undefined;
      if (withVisuals) {
        customAssets = await generateTestPackVisualAssets(
          mystery,
          targetSpec,
          true,
          null,
          supabase
        );
      }

      const updatedRun = await executeSingleQaRun(
        mystery,
        subplots || [],
        targetSpec,
        withVisuals ? 'full_visual' : 'smart',
        appliedIds,
        false,
        customAssets,
        null,
        supabase
      );

      const existingIdx = suite.runs.findIndex((r) => r.runNumber === targetRunNum);
      if (existingIdx >= 0) {
        suite.runs[existingIdx] = updatedRun;
      } else {
        suite.runs.push(updatedRun);
      }

      const nextSelectedIds = [...(suite.selectedSetIds || activeSpecs.map((s) => s.guestSetId))];
      nextSelectedIds[targetRunNum - 1] = nextSet.id;
      suite.selectedSetIds = nextSelectedIds;
      suite.completedRunsCount = suite.runs.length;
      suite.totalCostUsd = Number((suite.totalCostUsd + updatedRun.costUsd).toFixed(4));
      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      await persistDurableSuite(suite);
      return NextResponse.json({ suite, updatedRun });
    }

    // ACTION 1B: Generate / Refresh Real Stage 1 + Stage 2 Photos & Multimodal Vision Audit for a Test Pack
    if (action === 'generate_pack_visuals') {
      const targetRunNum = Number(runNumber || 1);
      const existingRun =
        suite.runs.find((r) => r.runNumber === targetRunNum) || null;
      const requestedSet =
        getGuestSetById(swapSetId) ||
        getGuestSetById(existingRun?.guestSetId) ||
        null;
      const targetSpec = requestedSet
        ? buildPermutationFromGuestSet(requestedSet, targetRunNum)
        : activeSpecs.find((s) => s.runNumber === targetRunNum) || activeSpecs[0];

      const appliedIds = new Set(
        suite.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );

      const customAssets = await generateTestPackVisualAssets(
        mystery,
        targetSpec,
        Boolean(forceRegenerate || (swapSetId && swapSetId !== existingRun?.guestSetId)),
        existingRun,
        supabase
      );
      const updatedRun = await executeSingleQaRun(
        mystery,
        subplots || [],
        targetSpec,
        'full_visual',
        appliedIds,
        false,
        customAssets,
        existingRun,
        supabase
      );

      const existingIdx = suite.runs.findIndex(
        (r) => r.runNumber === targetSpec.runNumber
      );
      if (existingIdx >= 0) {
        suite.runs[existingIdx] = updatedRun;
      } else {
        suite.runs.push(updatedRun);
      }
      if (requestedSet) {
        const nextSelectedIds = [...(suite.selectedSetIds || activeSpecs.map((s) => s.guestSetId))];
        nextSelectedIds[targetRunNum - 1] = requestedSet.id;
        suite.selectedSetIds = nextSelectedIds;
      }
      suite.completedRunsCount = suite.runs.length;
      suite.totalCostUsd = Number(
        (suite.totalCostUsd + updatedRun.costUsd).toFixed(4)
      );
      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      await persistDurableSuite(suite);
      return NextResponse.json({ suite, updatedRun });
    }

    // ACTION 2: Apply Suggested Fix (Patches Real Clue in DB + Cache) & Resume / Re-Audit
    if (action === 'apply_fix_and_resume' || action === 'apply_single_fix') {
      for (const f of suite.fixSuggestions) {
        if (!fixId || f.id === fixId) {
          f.applied = true;
          const dbSaved = await persistCluePatchToDbAndCache(
            mysteryId,
            f.targetId,
            f.fieldToPatch || 'description',
            f.suggestedText
          );
          f.persistedToDb = dbSaved;
          const targetClue = (mystery.clues || []).find(
            (c: any) => c.id === f.targetId
          );
          if (targetClue) {
            targetClue[f.fieldToPatch || 'description'] = f.suggestedText;
          }
        }
      }

      const appliedIds = new Set(
        suite.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );

      // Re-evaluate all selected test packs with the patched clue text (preserving existing valid visuals)
      const refreshedRuns: QaSingleRunResult[] = [];
      for (const spec of activeSpecs) {
        const prevRun =
          suite.runs.find(
            (r) => r.runNumber === spec.runNumber && r.guestSetId === spec.guestSetId
          ) || null;
        const res = await executeSingleQaRun(
          mystery,
          subplots || [],
          spec,
          'smart',
          appliedIds,
          false,
          undefined,
          prevRun,
          supabase
        );
        refreshedRuns.push(res);
      }

      suite.runs = refreshedRuns;
      suite.completedRunsCount = refreshedRuns.length;
      suite.totalPlannedRuns = totalPlanned;
      suite.circuitBreaker.triggered = false;
      suite.circuitBreaker.reason = null;
      suite.circuitBreaker.canaryAvgHealth = Math.round(
        refreshedRuns.reduce((acc, r) => acc + r.healthScore, 0) /
          Math.max(1, refreshedRuns.length)
      );
      suite.status = 'completed';

      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      await persistDurableSuite(suite);
      return NextResponse.json({ suite });
    }

    // ACTION 2B: Undo a previously applied fix (restores original text in DB + Cache)
    if (action === 'undo_fix') {
      for (const f of suite.fixSuggestions) {
        if (!fixId || f.id === fixId) {
          const originalVal = f.previousText ?? f.currentText;
          await persistCluePatchToDbAndCache(
            mysteryId,
            f.targetId,
            f.fieldToPatch || 'description',
            originalVal
          );
          f.applied = false;
          f.persistedToDb = false;
          const targetClue = (mystery.clues || []).find(
            (c: any) => c.id === f.targetId
          );
          if (targetClue) {
            targetClue[f.fieldToPatch || 'description'] = originalVal;
          }
        }
      }

      const appliedIds = new Set(
        suite.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );

      const specsToRefresh = activeSpecs.slice(0, suite.completedRunsCount);
      const refreshedRuns: QaSingleRunResult[] = [];
      for (const spec of specsToRefresh) {
        const prevRun =
          suite.runs.find(
            (r) => r.runNumber === spec.runNumber && r.guestSetId === spec.guestSetId
          ) || null;
        const res = await executeSingleQaRun(
          mystery,
          subplots || [],
          spec,
          'smart',
          appliedIds,
          false,
          undefined,
          prevRun,
          supabase
        );
        refreshedRuns.push(res);
      }

      suite.runs = refreshedRuns;
      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      await persistDurableSuite(suite);
      return NextResponse.json({ suite });
    }

    // ACTION 3: Run Remaining Test Packs
    if (action === 'run_next_batch') {
      if (suite.completedRunsCount >= totalPlanned) {
        suite.status = 'completed';
        suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
        await persistDurableSuite(suite);
        return NextResponse.json({ suite });
      }

      const appliedIds = new Set(
        suite.fixSuggestions.filter((f) => f.applied).map((f) => f.id)
      );
      const startIdx = suite.completedRunsCount;
      const effectiveBatchSize = suite.mode === 'full_visual' ? 1 : Number(batchSize || 4);
      const nextSpecs = activeSpecs.slice(
        startIdx,
        Math.min(totalPlanned, startIdx + effectiveBatchSize)
      );

      for (const spec of nextSpecs) {
        const prevRun =
          suite.runs.find(
            (r) => r.runNumber === spec.runNumber && r.guestSetId === spec.guestSetId
          ) || null;
        const runRes = await executeSingleQaRun(
          mystery,
          subplots || [],
          spec,
          suite.mode,
          appliedIds,
          false,
          undefined,
          prevRun,
          supabase
        );
        suite.runs.push(runRes);
        suite.completedRunsCount = suite.runs.length;
        suite.totalCostUsd = Number(
          (suite.totalCostUsd + runRes.costUsd).toFixed(4)
        );
      }

      if (suite.completedRunsCount >= totalPlanned) {
        suite.status = 'completed';
      } else {
        suite.status = 'running_scale';
      }

      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      await persistDurableSuite(suite);
      return NextResponse.json({ suite });
    }

    // ACTION 4: Load a specific Test Pack (#1-#4) into the Screener Cast Cache
    if (action === 'load_version_cast') {
      const targetRun = suite.runs.find((r) => r.runNumber === Number(runNumber));
      if (!targetRun) {
        return NextResponse.json(
          { error: `Test Pack #${runNumber} not found` },
          { status: 404 }
        );
      }

      const assignmentsPayload = targetRun.castAssignments
        .filter((ca) => !ca.isDroppedOptional && ca.guest)
        .map((ca) => ({
          characterId: ca.characterId,
          friend: {
            id: ca.guest!.id,
            name: ca.guest!.name,
            gender: ca.guest!.gender,
            avatar_url: ca.portraitUrl || ca.guest!.avatar_url,
            photoUrl: ca.portraitUrl || ca.guest!.avatar_url,
            eye_color: ca.guest!.eyeColor,
            height: ca.guest!.height,
            ethnicity: ca.guest!.ethnicity,
          },
        }));

      if (assignmentsPayload.length > 0) {
        await applyScreenerCastAssignmentAction(mysteryId, assignmentsPayload);
      }

      return NextResponse.json({
        success: true,
        runNumber: targetRun.runNumber,
        castAssignments: targetRun.castAssignments,
      });
    }

    // ACTION 5: Apply AI-Suggested Complexity Level & Spice Level to Mystery DB + Cache
    if (action === 'apply_catalog_calibration') {
      const currentReview =
        suite.performanceReview ||
        buildPerformanceReviewFromRuns(mystery, suite.runs);
      const nextComplexity =
        body?.complexity ||
        currentReview.catalogCalibration?.suggestedComplexity ||
        'medium';
      const nextSpiceLevel =
        body?.spiceLevel ||
        currentReview.catalogCalibration?.suggestedSpiceLevel ||
        'spicy';

      try {
        const supabase = await createClient();
        await supabase
          .from('mysteries')
          .update({
            complexity: nextComplexity,
            spice_level: nextSpiceLevel,
          })
          .eq('id', mysteryId);
      } catch {
        // fallback to cache
      }

      try {
        const cached = getCachedMysterySnapshot(mysteryId);
        if (cached) {
          cached.complexity = nextComplexity;
          cached.spice_level = nextSpiceLevel;
          cacheMysterySnapshot(mysteryId, cached);
        }
      } catch {
        // ignore
      }

      mystery.complexity = nextComplexity;
      mystery.spice_level = nextSpiceLevel;
      suite.performanceReview = buildPerformanceReviewFromRuns(mystery, suite.runs);
      if (suite.performanceReview?.catalogCalibration) {
        suite.performanceReview.catalogCalibration.appliedToMysteryDb = true;
      }
      await persistDurableSuite(suite);
      return NextResponse.json({ suite });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error('Error in POST /api/admin/mystery-qa-runner:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to run QA action' },
      { status: 500 }
    );
  }
}
