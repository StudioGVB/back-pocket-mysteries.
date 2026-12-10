'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ClueRenderer } from '@/components/clues/ClueRenderer';
import { stripAllInternalMetadataTags, type ClueFormat } from '@/utils/clue-format';
import type {
  MysteryQaSuiteState,
  QaSingleRunResult,
} from '@/lib/mystery-qa-store';
import {
  QA_GUEST_SETS,
  DEFAULT_QA_SET_IDS,
  pickRandomGuestSetIds,
} from '@/lib/qa-synthetic-guests';

interface MysteryPreLaunchQaPanelProps {
  mysteryId: string;
  mysteryTitle: string;
  locale?: string;
  onCertificationChange?: (isCertified: boolean, score: number) => void;
}

export function MysteryPreLaunchQaPanel({
  mysteryId,
  mysteryTitle,
  locale = 'en',
  onCertificationChange,
}: MysteryPreLaunchQaPanelProps) {
  const router = useRouter();
  const [suite, setSuite] = useState<MysteryQaSuiteState | null>(null);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
  const [isRunningBatch, setIsRunningBatch] = useState<boolean>(false);
  const [generatingVisualsForPack, setGeneratingVisualsForPack] = useState<number | null>(
    null
  );
  const [swappingPackNumber, setSwappingPackNumber] = useState<number | null>(null);
  const [selectedSetIds, setSelectedSetIds] = useState<string[]>(DEFAULT_QA_SET_IDS);
  const [patchingFixId, setPatchingFixId] = useState<string | null>(null);
  const [applyingCalibration, setApplyingCalibration] = useState<boolean>(false);
  const [mode, setMode] = useState<'smart' | 'full_visual'>('full_visual');

  // Top-level Insights Tab ('checklist' | 'pacing' | 'screentime' | 'timeline' | 'clues')
  const [activeInsightTab, setActiveInsightTab] = useState<
    'checklist' | 'pacing' | 'screentime' | 'timeline' | 'clues'
  >('checklist');

  // Pack Filter & Selected Pack Inspector
  const [versionFilter, setVersionFilter] = useState<'all' | 'flagged' | 'canary'>('all');
  const [selectedRunNumber, setSelectedRunNumber] = useState<number | null>(1);
  const [inspectorRoundFilter, setInspectorRoundFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [inspectorViewMode, setInspectorViewMode] = useState<'visual_cards' | 'compact_audit'>(
    'visual_cards'
  );
  const [openingInScreener, setOpeningInScreener] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notifyCertification = useCallback(
    (nextSuite: MysteryQaSuiteState | null) => {
      if (!onCertificationChange) return;
      const score = nextSuite?.performanceReview?.overallReadinessScore || 0;
      const isCert =
        nextSuite?.status === 'completed' &&
        nextSuite?.performanceReview?.certificationStatus === 'certified';
      onCertificationChange(Boolean(isCert), score);
    },
    [onCertificationChange]
  );

  useEffect(() => {
    let active = true;
    async function fetchExisting() {
      try {
        const res = await fetch(
          `/api/admin/mystery-qa-runner?mysteryId=${encodeURIComponent(mysteryId)}`
        );
        const json = await res.json();
        if (active && json?.suite) {
          setSuite(json.suite);
          if (Array.isArray(json.suite.selectedSetIds) && json.suite.selectedSetIds.length > 0) {
            setSelectedSetIds(json.suite.selectedSetIds);
          }
          notifyCertification(json.suite);
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    fetchExisting();
    return () => {
      active = false;
    };
  }, [mysteryId, notifyCertification]);

  const pumpRemainingScaleBatches = useCallback(
    async (currentSuite: MysteryQaSuiteState) => {
      let latest = currentSuite;
      while (
        latest &&
        latest.status === 'running_scale' &&
        latest.completedRunsCount < (latest.totalPlannedRuns || 4)
      ) {
        const res = await fetch('/api/admin/mystery-qa-runner', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mysteryId,
            action: 'run_next_batch',
            batchSize: latest.mode === 'full_visual' ? 1 : 4,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.suite) {
          throw new Error(json?.error || 'Failed while running remaining test packs');
        }
        latest = json.suite;
        setSuite(latest);
        notifyCertification(latest);
      }
    },
    [mysteryId, notifyCertification]
  );

  const handleStartStressTest = async (
    simulateCanaryFailure = false,
    overrideSetIds?: string[]
  ) => {
    if (isRunningBatch) return;
    setIsRunningBatch(true);
    setErrorMsg(null);
    const setsToRun =
      overrideSetIds && overrideSetIds.length > 0 ? overrideSetIds : selectedSetIds;

    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'start',
          mode,
          simulateCanaryFailure,
          selectedSetIds: setsToRun,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || 'Failed to start Deep QA Critic suite');
      }

      const afterCanary: MysteryQaSuiteState = json.suite;
      setSuite(afterCanary);
      setSelectedRunNumber(1);
      notifyCertification(afterCanary);

      if (afterCanary.status === 'running_scale') {
        await pumpRemainingScaleBatches(afterCanary);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error running pre-launch QA suite');
    } finally {
      setIsRunningBatch(false);
    }
  };

  const handleSwapPackGuestSet = async (runNumber: number, swapSetId: string) => {
    if (isRunningBatch || generatingVisualsForPack !== null || swappingPackNumber !== null) {
      return;
    }
    setSwappingPackNumber(runNumber);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'swap_pack_set',
          runNumber,
          swapSetId,
          withVisuals: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || `Failed to swap guest set for Pack #${runNumber}`);
      }
      setSuite(json.suite);
      if (Array.isArray(json.suite.selectedSetIds) && json.suite.selectedSetIds.length > 0) {
        setSelectedSetIds(json.suite.selectedSetIds);
      }
      setSelectedRunNumber(runNumber);
      notifyCertification(json.suite);
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to swap guest set for Pack #${runNumber}`);
    } finally {
      setSwappingPackNumber(null);
    }
  };

  const handleGeneratePackVisuals = async (
    runNumber: number,
    forceRegenerate = false
  ) => {
    if (isRunningBatch || generatingVisualsForPack !== null) return;
    setGeneratingVisualsForPack(runNumber);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'generate_pack_visuals',
          runNumber,
          forceRegenerate,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || `Failed to generate visuals for Pack #${runNumber}`);
      }
      setSuite(json.suite);
      setSelectedRunNumber(runNumber);
      notifyCertification(json.suite);
    } catch (err: any) {
      setErrorMsg(err?.message || `Failed to generate visuals for Pack #${runNumber}`);
    } finally {
      setGeneratingVisualsForPack(null);
    }
  };

  const handleApplyFix = async (fixId?: string, shouldResumeIfPaused = true) => {
    if (isRunningBatch || patchingFixId) return;
    setPatchingFixId(fixId || 'all');
    if (shouldResumeIfPaused) setIsRunningBatch(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: shouldResumeIfPaused ? 'apply_fix_and_resume' : 'apply_single_fix',
          fixId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || 'Failed to apply fix');
      }

      const nextSuite: MysteryQaSuiteState = json.suite;
      setSuite(nextSuite);
      notifyCertification(nextSuite);

      if (nextSuite.status === 'running_scale') {
        await pumpRemainingScaleBatches(nextSuite);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply fix');
    } finally {
      setPatchingFixId(null);
      setIsRunningBatch(false);
    }
  };

  const handleUndoFix = async (fixId: string) => {
    if (isRunningBatch || patchingFixId) return;
    setPatchingFixId(fixId);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'undo_fix',
          fixId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || 'Failed to undo fix');
      }
      setSuite(json.suite);
      notifyCertification(json.suite);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to undo fix');
    } finally {
      setPatchingFixId(null);
    }
  };

  const handleApplyCatalogCalibration = async () => {
    if (applyingCalibration || isRunningBatch) return;
    setApplyingCalibration(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'apply_catalog_calibration',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.suite) {
        throw new Error(json?.error || 'Failed to apply store calibration');
      }
      setSuite(json.suite);
      notifyCertification(json.suite);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply store calibration');
    } finally {
      setApplyingCalibration(false);
    }
  };

  const handleOpenVersionInScreener = async (run: QaSingleRunResult) => {
    if (openingInScreener) return;
    setOpeningInScreener(true);
    try {
      await fetch('/api/admin/mystery-qa-runner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mysteryId,
          action: 'load_version_cast',
          runNumber: run.runNumber,
        }),
      });

      if (typeof window !== 'undefined') {
        const assignmentMap: Record<string, string> = {};
        for (const ca of run.castAssignments) {
          if (!ca.isDroppedOptional && ca.guest) {
            assignmentMap[ca.characterId] = ca.guest.id;
          }
        }
        window.localStorage.setItem(
          `bpm_friend_assignments_${mysteryId}`,
          JSON.stringify(assignmentMap)
        );
      }

      router.push(
        `/${locale}/builder/mysteries/${mysteryId}/screen?qaVersion=${run.runNumber}`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load test pack in Screener');
    } finally {
      setOpeningInScreener(false);
    }
  };

  const selectedRun: QaSingleRunResult | null =
    suite?.runs.find((r) => r.runNumber === selectedRunNumber) ||
    suite?.runs[0] ||
    null;
  const review = suite?.performanceReview || null;

  const filteredRuns = (suite?.runs || []).filter((r) => {
    if (versionFilter === 'canary') return r.runNumber === 1;
    if (versionFilter === 'flagged') {
      return !r.passed || !r.blindDetective.r3Correct || r.issues.length > 0;
    }
    return true;
  });

  const flaggedRunsCount = (suite?.runs || []).filter(
    (r) => !r.passed || !r.blindDetective.r3Correct || r.issues.length > 0
  ).length;

  // Build ClueRenderer-compatible characters array for the currently selected Test Pack
  const selectedVersionCharacters = React.useMemo(() => {
    if (!selectedRun) return [];
    return selectedRun.castAssignments
      .filter((ca) => !ca.isDroppedOptional && ca.guest)
      .map((ca) => ({
        id: ca.characterId,
        name: `${ca.guest!.name} | ${ca.roleTitle}`,
        displayRoleTitle: ca.roleTitle,
        displayName: `${ca.guest!.name} (${ca.roleTitle})`,
        gender: ca.guest!.gender,
        is_victim: ca.isVictim,
        plot_role: ca.plotRole,
        profile_data: {
          guest_id: ca.guest!.id,
          guest_name: ca.guest!.name,
          avatar_url: ca.portraitUrl || ca.guest!.avatar_url,
          friend_photo_url: ca.portraitUrl || ca.guest!.avatar_url,
          standard_character_photo_url: ca.portraitUrl || ca.guest!.avatar_url,
          eye_color: ca.guest!.eyeColor,
          height: ca.guest!.height,
          ethnicity: ca.guest!.ethnicity,
          bio: ca.hydratedBio,
        },
      }));
  }, [selectedRun]);

  return (
    <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm overflow-hidden min-w-0 w-full">
      {/* HEADER & ACTION BAR (2 clean stacked bands so title is never squished and buttons never clip) */}
      <div className="bg-slate-950 text-white border-b border-slate-800">
        {/* Band 1: Title, Status Badges & Description */}
        <div className="px-6 pt-6 pb-5 sm:px-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                <span>🧪</span> Pre-Launch 4-Pack AI QA
              </span>
              {suite?.status === 'completed' &&
                review?.certificationStatus === 'certified' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-widest shadow-sm">
                    ✅ Certified Ready for Live ({review.overallReadinessScore}%)
                  </span>
                )}
              {suite?.status === 'completed' &&
                review?.certificationStatus === 'needs_tuning' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest">
                    ⚠️ Playable — Minor Tuning ({review.overallReadinessScore}%)
                  </span>
                )}
              {suite?.status === 'paused_circuit_breaker' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest animate-pulse">
                  ⏸️ Paused at Pack #1 (Circuit Breaker Protected Credits)
                </span>
              )}
            </div>

            {suite?.completedRunsCount ? (
              <span className="text-[11px] font-bold text-slate-400">
                {suite.completedRunsCount}/{suite.totalPlannedRuns} Test Packs • $
                {suite.totalCostUsd.toFixed(2)} spend
              </span>
            ) : null}
          </div>

          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white leading-tight">
              Pre-Launch Deep AI Critic &amp; Random Guest Stress-Test{' '}
              <span className="text-brand-pink">· {mysteryTitle}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-4xl">
              Tests your mystery against <strong className="text-white">8 completely random synthetic guest sets (48 real photorealistic headshots — zero personal friend photos)</strong> covering mixed dinner parties, glasses &amp; beards, lookalike suspects, all-female 6F, all-male 6M, uneven 4F/2M, multi-generational ages 24–64, and bold casual selfies.
            </p>
          </div>
        </div>

        {/* Band 2: Clean Dedicated Control Toolbar */}
        <div className="bg-slate-900/75 px-6 py-3.5 sm:px-7 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          {/* Mode Switcher */}
          <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-950 p-1 border border-slate-800 gap-1">
            <button
              type="button"
              disabled={isRunningBatch}
              onClick={() => setMode('full_visual')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                mode === 'full_visual'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🎨 Full Visual (Portraits + Clue Photos)
            </button>
            <button
              type="button"
              disabled={isRunningBatch}
              onClick={() => setMode('smart')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                mode === 'smart'
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ⚡ Quick Text Only (No Photos)
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isRunningBatch}
              onClick={() => handleStartStressTest(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/30 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              🛑 Test Canary Pause
            </button>

            <button
              type="button"
              disabled={isRunningBatch}
              onClick={() => handleStartStressTest(false)}
              className="px-5 py-2 rounded-xl bg-brand-pink hover:bg-pink-500 text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-brand-pink/20 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isRunningBatch
                ? mode === 'full_visual'
                  ? `🎨 Generating Pack ${(suite?.completedRunsCount || 0) + 1}/${suite?.totalPlannedRuns || selectedSetIds.length} (Portraits + Clues)…`
                  : `Running AI Critic (${suite?.completedRunsCount || 0}/${suite?.totalPlannedRuns || selectedSetIds.length})…`
                : mode === 'full_visual'
                ? suite?.status === 'completed'
                  ? `🎨 Re-Run ${selectedSetIds.length}-Pack Full Visual`
                  : `🎨 Run ${selectedSetIds.length}-Pack Full Visual`
                : suite?.status === 'completed'
                ? `⚡ Re-Run ${selectedSetIds.length}-Pack Text Check`
                : `⚡ Run ${selectedSetIds.length}-Pack Text Check`}
            </button>
          </div>
        </div>

        {/* Band 3: 8-Set Photorealistic Random Guest Library Picker & Shuffle Bar */}
        <div className="bg-slate-950/90 px-6 py-3 sm:px-7 border-t border-slate-800/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                👥 Random Guest Sets ({selectedSetIds.length} of {QA_GUEST_SETS.length} Selected)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[9px] font-black uppercase tracking-wider">
                ✓ 48 Synthetic Photorealistic Headshots
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isRunningBatch}
                onClick={() => setSelectedSetIds(pickRandomGuestSetIds(4, selectedSetIds))}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
              >
                🎲 Shuffle 4 Random Sets
              </button>
              <button
                type="button"
                disabled={isRunningBatch}
                onClick={() => setSelectedSetIds(DEFAULT_QA_SET_IDS)}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                  selectedSetIds.length === 4 &&
                  DEFAULT_QA_SET_IDS.every((id) => selectedSetIds.includes(id))
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Default 4
              </button>
              <button
                type="button"
                disabled={isRunningBatch}
                onClick={() => setSelectedSetIds(QA_GUEST_SETS.map((s) => s.id))}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                  selectedSetIds.length === QA_GUEST_SETS.length
                    ? 'bg-brand-pink border-brand-pink text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                All 8 Sets (48 Guests)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QA_GUEST_SETS.map((guestSet) => {
              const isActive = selectedSetIds.includes(guestSet.id);
              return (
                <button
                  key={guestSet.id}
                  type="button"
                  disabled={isRunningBatch}
                  onClick={() => {
                    setSelectedSetIds((prev) => {
                      if (prev.includes(guestSet.id)) {
                        return prev.length > 1
                          ? prev.filter((id) => id !== guestSet.id)
                          : prev;
                      }
                      return [...prev, guestSet.id];
                    });
                  }}
                  title={guestSet.description}
                  className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl border text-[10px] font-bold transition-all cursor-pointer disabled:opacity-50 ${
                    isActive
                      ? 'bg-slate-800 border-brand-pink/80 text-white shadow-xs'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <div className="flex -space-x-1.5 shrink-0">
                    {guestSet.guests.slice(0, 3).map((g) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={g.id}
                        src={g.avatar_url}
                        alt={g.name}
                        className="w-4 h-4 rounded-full object-cover object-top border border-slate-950"
                      />
                    ))}
                  </div>
                  <span>{guestSet.shortLabel}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${
                      isActive
                        ? 'bg-brand-pink/25 text-pink-200'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {guestSet.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {loadingInitial ? (
          <div className="py-12 text-center text-xs font-bold text-slate-400 animate-pulse">
            Loading Pre-Launch 4-Pack AI Critic telemetry…
          </div>
        ) : !suite ? (
          <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-10 text-center space-y-3">
            <div className="text-3xl">🧪</div>
            <h3 className="text-base font-black uppercase text-slate-900">
              No 4-Pack Deep AI Critic Run Yet
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
              Click <strong>🚀 Run 4-Pack AI Critic</strong> above to generate 4 distinct test packs with different casts, run the Gemini Blind-Detective &amp; Multimodal Vision Critic, and download full HTML packs for each cast.
            </p>
          </div>
        ) : (
          <>
            {/* =====================================================================
                1. TOP KPI STRIP (4 uniform cards)
            ====================================================================== */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-4 flex flex-col justify-between gap-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Test Packs Generated
                </div>
                <div className="text-2xl font-black text-slate-900 leading-none">
                  {suite.completedRunsCount}{' '}
                  <span className="text-base font-bold text-slate-400">
                    / {suite.totalPlannedRuns}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden mt-1">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      suite.status === 'paused_circuit_breaker'
                        ? 'bg-rose-500'
                        : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.round(
                        (suite.completedRunsCount / Math.max(1, suite.totalPlannedRuns)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-4 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Canary Circuit Breaker
                </div>
                <div
                  className={`text-base font-black leading-snug ${
                    suite.circuitBreaker.triggered
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {suite.circuitBreaker.triggered
                    ? '⏸️ Paused at Pack #1'
                    : `✅ Passed (${suite.circuitBreaker.canaryAvgHealth}%)`}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  {suite.circuitBreaker.triggered
                    ? `Protected remaining packs (~$${suite.circuitBreaker.estimatedSavedUsd.toFixed(2)} saved)`
                    : 'Pack #1 passed ≥ 85% health gate'}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-4 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Total Test Spend
                </div>
                <div className="text-2xl font-black text-slate-900 leading-none">
                  ${suite.totalCostUsd.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  Cap: ${suite.budgetCapUsd.toFixed(2)} ·{' '}
                  {suite.mode === 'smart' ? 'Smart QA' : 'Full Visual'}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-4 flex flex-col justify-between gap-1.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Readiness Score
                </div>
                <div
                  className={`text-2xl font-black leading-none ${
                    (review?.overallReadinessScore || 0) >= 90
                      ? 'text-emerald-700'
                      : (review?.overallReadinessScore || 0) >= 75
                      ? 'text-amber-600'
                      : 'text-rose-600'
                  }`}
                >
                  {review?.overallReadinessScore || 0}%
                </div>
                <div className="text-[11px] font-bold text-slate-600">
                  {review?.certificationStatus === 'certified'
                    ? '✅ Certified Ready to Publish'
                    : review?.certificationStatus === 'needs_tuning'
                    ? '⚠️ Playable — Minor Tuning'
                    : '🛑 Action Required Before Live'}
                </div>
              </div>
            </div>

            {/* =====================================================================
                2. ACTIONABLE FIXES & REAL DB PATCH CARDS (WITH 1-CLICK APPLY & UNDO)
            ====================================================================== */}
            {suite.fixSuggestions && suite.fixSuggestions.length > 0 && (
              <div
                className={`rounded-2xl p-5 border-2 space-y-4 ${
                  suite.status === 'paused_circuit_breaker'
                    ? 'bg-rose-950 text-white border-rose-500 shadow-lg'
                    : 'bg-slate-900 text-white border-amber-400/40 shadow-sm'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                        suite.status === 'paused_circuit_breaker'
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      {suite.status === 'paused_circuit_breaker'
                        ? `🛑 Circuit Breaker Paused • $${suite.circuitBreaker.estimatedSavedUsd.toFixed(2)} Saved`
                        : '💡 Automated Story & Gender-Flexibility Improvements'}
                    </span>
                    <h3 className="text-base font-black uppercase">
                      {suite.status === 'paused_circuit_breaker'
                        ? 'Paused After Pack #1 — Review & Apply Suggested Fixes'
                        : '1-Click Clue Improvements Found Across Test Packs'}
                    </h3>
                  </div>

                  {suite.status === 'paused_circuit_breaker' && (
                    <button
                      type="button"
                      disabled={isRunningBatch}
                      onClick={() => handleApplyFix(undefined, true)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isRunningBatch
                        ? 'Patching DB & Resuming Packs…'
                        : '✨ Apply All Fixes & Resume'}
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {suite.fixSuggestions.map((fix) => (
                    <div
                      key={fix.id}
                      className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              fix.severity === 'critical'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            }`}
                          >
                            {fix.severity === 'critical'
                              ? '🛑 Critical Defect'
                              : '🚻 Gender-Flexibility Upgrade'}
                          </span>
                          <span className="text-xs font-black text-white">
                            {fix.targetTitle}
                          </span>
                          {fix.applied && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase">
                              ✓ Patched in DB
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!fix.applied ? (
                            <button
                              type="button"
                              disabled={Boolean(patchingFixId) || isRunningBatch}
                              onClick={() =>
                                handleApplyFix(
                                  fix.id,
                                  suite.status === 'paused_circuit_breaker'
                                )
                              }
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                              {patchingFixId === fix.id
                                ? 'Patching…'
                                : '✨ Apply Fix'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(patchingFixId) || isRunningBatch}
                              onClick={() => handleUndoFix(fix.id)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                              {patchingFixId === fix.id
                                ? 'Restoring…'
                                : '↩️ Undo Fix'}
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        {fix.issueSummary}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-rose-950/35 border border-rose-500/30 p-3 space-y-1 min-w-0">
                          <div className="text-[10px] font-black uppercase text-rose-400">
                            ❌ Before (Original Text)
                          </div>
                          <p className="text-rose-100 font-mono text-[11px] whitespace-pre-wrap break-words">
                            {fix.currentText}
                          </p>
                        </div>
                        <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/40 p-3 space-y-1 min-w-0">
                          <div className="text-[10px] font-black uppercase text-emerald-400">
                            ✅ After (Dynamic Character Tokens)
                          </div>
                          <p className="text-emerald-100 font-mono text-[11px] whitespace-pre-wrap break-words">
                            {fix.suggestedText}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* =====================================================================
                2B. AI STORE CALIBRATION: SUGGESTED COMPLEXITY LEVEL & SPICE LEVEL
            ====================================================================== */}
            {review?.catalogCalibration && (
              <div className="rounded-2xl bg-slate-900 text-white border border-indigo-500/30 p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[10px] font-black uppercase tracking-widest">
                        🎯 AI Store Catalog Calibrator
                      </span>
                      {review.catalogCalibration.appliedToMysteryDb && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                          ✓ Synced with Mystery DB
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-black uppercase text-white">
                      Recommended Complexity &amp; Spice Rating
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={applyingCalibration || isRunningBatch}
                    onClick={handleApplyCatalogCalibration}
                    className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap ${
                      review.catalogCalibration.appliedToMysteryDb
                        ? 'bg-slate-800 text-emerald-300 border border-emerald-500/40 hover:bg-slate-700'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                    }`}
                  >
                    {applyingCalibration
                      ? 'Saving…'
                      : review.catalogCalibration.appliedToMysteryDb
                      ? `✓ Synced: ${review.catalogCalibration.suggestedComplexity.toUpperCase()} • ${review.catalogCalibration.suggestedSpiceLevel.toUpperCase()}`
                      : `✨ Apply Tags (${review.catalogCalibration.suggestedComplexity.toUpperCase()} • ${review.catalogCalibration.suggestedSpiceLevel.toUpperCase()})`}
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Complexity Level Card */}
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
                        🧩 Complexity Level
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-black uppercase">
                        {review.catalogCalibration.suggestedComplexity.toUpperCase()} ({review.catalogCalibration.complexityScoreOutOf10} / 10)
                      </span>
                    </div>

                    <div className="text-sm font-black text-white">
                      {review.catalogCalibration.complexityLabel}
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{
                          width: `${Math.round(
                            review.catalogCalibration.complexityScoreOutOf10 * 10
                          )}%`,
                        }}
                      />
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {review.catalogCalibration.complexityRationale}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center text-[11px]">
                      <div className="rounded-lg bg-slate-900 border border-slate-800 py-2 px-2">
                        <span className="text-[9px] text-slate-400 block uppercase">
                          Accomplices
                        </span>
                        <strong className="text-indigo-300">
                          {review.catalogCalibration.complexityMetrics.assistantCount ?? 0}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-slate-900 border border-slate-800 py-2 px-2">
                        <span className="text-[9px] text-slate-400 block uppercase">
                          Decoy Arcs
                        </span>
                        <strong className="text-white">
                          {review.catalogCalibration.complexityMetrics.redHerringSubplotsCount}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-slate-900 border border-slate-800 py-2 px-2">
                        <span className="text-[9px] text-slate-400 block uppercase">
                          Timestamps
                        </span>
                        <strong className="text-white">
                          {review.catalogCalibration.complexityMetrics.distinctTimestampsCount ?? 0}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-slate-900 border border-slate-800 py-2 px-2">
                        <span className="text-[9px] text-slate-400 block uppercase">
                          Total Clues
                        </span>
                        <strong className="text-emerald-300">
                          {review.catalogCalibration.complexityMetrics.totalClues}
                        </strong>
                      </div>
                    </div>

                    {Array.isArray(review.catalogCalibration.complexityTriggersDetected) &&
                      review.catalogCalibration.complexityTriggersDetected.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {review.catalogCalibration.complexityTriggersDetected.map(
                            (trig, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-300"
                              >
                                • {trig}
                              </span>
                            )
                          )}
                        </div>
                      )}
                  </div>

                  {/* Spice Level Card */}
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-rose-300">
                        🌶️ Spice Level
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-200 text-xs font-black uppercase">
                        {review.catalogCalibration.suggestedSpiceLevel.toUpperCase()} ({review.catalogCalibration.spiceScoreOutOf10} / 10)
                      </span>
                    </div>

                    <div className="text-sm font-black text-white">
                      {review.catalogCalibration.spiceLabel}
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{
                          width: `${Math.round(
                            review.catalogCalibration.spiceScoreOutOf10 * 10
                          )}%`,
                        }}
                      />
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {review.catalogCalibration.spiceRationale}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {review.catalogCalibration.spiceTriggersDetected.map(
                        (trig, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-300"
                          >
                            • {trig}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Ideal Group Fit Strip */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    👥 Verified Group Fit:
                  </span>
                  {review.catalogCalibration.idealGroupBadges.map((badge, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase"
                    >
                      ✓ {badge}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* =====================================================================
                3. EXECUTIVE STABILITY REVIEW & DEEP STORY AUDITS
            ====================================================================== */}
            {review && (
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/90 p-5 space-y-5">
                <div className="space-y-3 border-b border-slate-200 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                        📊 Deep Story &amp; Stability Diagnostics
                      </span>
                      <h3 className="text-base font-black uppercase text-slate-900">
                        Performance Review Across {suite.completedRunsCount} Test Packs
                      </h3>
                    </div>
                  </div>

                  {/* Clean 5-Tab Pill Bar */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      {
                        id: 'checklist' as const,
                        label: `✅ 7-Box Checklist`,
                      },
                      {
                        id: 'pacing' as const,
                        label: '📈 Pacing & Solve Curve',
                      },
                      {
                        id: 'screentime' as const,
                        label: `⚖️ Screen-Time (${review.characterExposure.length})`,
                      },
                      {
                        id: 'timeline' as const,
                        label: `🕰️ Timeline (${review.timelineAudit.contradictionsCount} Conflicts)`,
                      },
                      {
                        id: 'clues' as const,
                        label: `🔎 Clue Signals (${review.clueDiagnostics.length})`,
                      },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveInsightTab(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer border ${
                          activeInsightTab === tab.id
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* TAB 0: 7-BOX PRE-LAUNCH CERTIFICATION CHECKLIST & WHAT WE SHOULD CHANGE */}
                {activeInsightTab === 'checklist' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-2.5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        ☑️ 7-Point Pre-Launch Quality Gate (Every Box Must Pass Before Live)
                      </div>
                      {(review.preLaunchChecklist || []).map((box) => (
                        <div
                          key={box.id}
                          className={`rounded-xl p-3.5 border text-xs space-y-1 ${
                            box.passed
                              ? 'bg-white border-emerald-200'
                              : 'bg-amber-50 border-amber-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded font-black text-[10px] uppercase ${
                                  box.passed
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-500 text-slate-950'
                                }`}
                              >
                                {box.passed ? `✓ Box #${box.boxNumber}` : `⚠️ Box #${box.boxNumber}`}
                              </span>
                              <span className="font-black text-slate-900">
                                {box.title}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-bold text-[10px]">
                              {box.metricBadge} ({box.scorePct}%)
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {box.summary}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="lg:col-span-5 space-y-2.5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        🛠️ What You Should Change / Actionable Recommendations
                      </div>
                      {(review.actionableRecommendations || []).map((rec) => (
                        <div
                          key={rec.id}
                          className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
                            rec.priority === 'must_fix'
                              ? 'bg-rose-50 border-rose-300'
                              : rec.priority === 'recommended'
                              ? 'bg-amber-50/70 border-amber-300'
                              : 'bg-emerald-50/60 border-emerald-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                rec.priority === 'must_fix'
                                  ? 'bg-rose-600 text-white'
                                  : rec.priority === 'recommended'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-emerald-600 text-white'
                              }`}
                            >
                              {rec.priority === 'must_fix'
                                ? '🛑 Must Fix'
                                : rec.priority === 'recommended'
                                ? '💡 Recommended'
                                : '✓ Verified Ready'}
                            </span>
                            <span className="text-[9px] font-bold uppercase text-slate-400">
                              {rec.category.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="font-black text-slate-900">
                            {rec.title}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {rec.detail}
                          </p>
                          <div className="text-[11px] font-bold text-indigo-800 pt-0.5">
                            👉 Action: {rec.suggestedAction}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 1: PACING, SOLVE CURVE & 4 PILLARS */}
                {activeInsightTab === 'pacing' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 space-y-3">
                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            1. Hydration &amp; Tokens
                          </div>
                          <div className="text-xl font-black text-slate-900 mt-0.5">
                            {review.pillarScores.technicalHydration}%
                          </div>
                        </div>
                        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            2. Visual &amp; Prompts
                          </div>
                          <div className="text-xl font-black text-slate-900 mt-0.5">
                            {review.pillarScores.visualAssetStability}%
                          </div>
                        </div>
                        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            3. Pacing &amp; Solvability
                          </div>
                          <div className="text-xl font-black text-slate-900 mt-0.5">
                            {review.pillarScores.pacingAndSolvability}%
                          </div>
                        </div>
                        <div className="rounded-xl bg-white border border-slate-200 p-3.5">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            4. Cast Flexibility
                          </div>
                          <div className="text-xl font-black text-slate-900 mt-0.5">
                            {review.pillarScores.castFlexibility}%
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                            True Killer Detection Curve ({suite.completedRunsCount} Runs)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                            {review.deductionCurve.pacingVerdict === 'balanced'
                              ? '✅ Ideal Pacing'
                              : '⚠️ Needs Tuning'}
                          </span>
                        </div>

                        {[
                          {
                            label: 'Round 1 (Opening)',
                            actual: review.deductionCurve.r1KillerSolveRatePct,
                            target: review.deductionCurve.r1TargetRange,
                          },
                          {
                            label: 'Round 2 (Escalation)',
                            actual: review.deductionCurve.r2KillerSolveRatePct,
                            target: review.deductionCurve.r2TargetRange,
                          },
                          {
                            label: 'Round 3 (Final Solve)',
                            actual: review.deductionCurve.r3KillerSolveRatePct,
                            target: review.deductionCurve.r3TargetRange,
                          },
                        ].map((row) => (
                          <div key={row.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-slate-800">{row.label}</span>
                              <span className="text-slate-600">
                                <strong className="text-slate-900">{row.actual}%</strong>{' '}
                                <span className="text-[10px] text-slate-400">
                                  (Target: {row.target})
                                </span>
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{ width: `${Math.max(4, row.actual)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          Executive Readiness Summary
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed font-medium">
                          {review.deductionCurve.pacingExplanation}
                        </p>
                        <div className="space-y-2 pt-1">
                          {review.executiveInsights.map((ins, i) => (
                            <div
                              key={i}
                              className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 leading-snug"
                            >
                              <strong className="text-slate-900">Insight #{i + 1}:</strong>{' '}
                              {ins}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: GUEST SCREEN-TIME & FAIRNESS MATRIX */}
                {activeInsightTab === 'screentime' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600">
                        Ensures every paying guest at the dinner table appears regularly in clues across Rounds 1, 2, and 3 so no character feels forgotten.
                      </p>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                        ✓ Zero Left-Out Guests
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {review.characterExposure.map((ce) => (
                        <div
                          key={ce.characterId}
                          className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-black text-slate-900">
                                {ce.roleTitle}
                              </span>
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-black uppercase">
                                {ce.plotRole === 'killer'
                                  ? '🔪 Killer'
                                  : ce.isVictim
                                  ? '💀 Victim'
                                  : 'Suspect'}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                ce.status === 'under_exposed'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {ce.totalMentions} Clues ({ce.spotlightSharePct}%)
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                            <div className="rounded-lg bg-slate-50 border border-slate-200 py-1">
                              <span className="text-[9px] font-bold text-slate-400 block uppercase">
                                Round 1
                              </span>
                              <strong className="text-slate-900">{ce.r1Mentions}</strong>
                            </div>
                            <div className="rounded-lg bg-slate-50 border border-slate-200 py-1">
                              <span className="text-[9px] font-bold text-slate-400 block uppercase">
                                Round 2
                              </span>
                              <strong className="text-slate-900">{ce.r2Mentions}</strong>
                            </div>
                            <div className="rounded-lg bg-slate-50 border border-slate-200 py-1">
                              <span className="text-[9px] font-bold text-slate-400 block uppercase">
                                Round 3
                              </span>
                              <strong className="text-slate-900">{ce.r3Mentions}</strong>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-500 leading-snug">
                            {ce.statusNote}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 3: CHRONOLOGICAL TIMELINE & ROOM CONTRADICTION AUDIT */}
                {activeInsightTab === 'timeline' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-600">
                        Automatically extracted {review.timelineAudit.totalTimestampedEvents} timestamps across Rounds 1–3 and verified that no character is placed in two different locations at the same time.
                      </p>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                          review.timelineAudit.contradictionsCount === 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {review.timelineAudit.contradictionsCount === 0
                          ? '✓ 0 Timeline Contradictions'
                          : `⚠️ ${review.timelineAudit.contradictionsCount} Timeline Conflict(s)`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
                      {review.timelineAudit.events.map((ev, idx) => (
                        <div
                          key={`${ev.clueId}-${idx}`}
                          className={`rounded-xl p-3 border text-xs flex items-start justify-between gap-3 ${
                            ev.hasConflict
                              ? 'bg-rose-50 border-rose-300'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-black">
                                🕒 {ev.timeLabel}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-black uppercase">
                                R{ev.round}
                              </span>
                              <span className="font-black text-slate-900 truncate">
                                {ev.clueTitle}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-snug">
                              {ev.summary}
                            </p>
                            {ev.involvedRoles.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {ev.involvedRoles.map((role) => (
                                  <span
                                    key={role}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold"
                                  >
                                    {role}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                              ev.isFake
                                ? ev.round === 3
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {ev.isFake
                              ? ev.round === 3
                                ? '🛡️ Alibi'
                                : '🎭 Subplot'
                              : '✓ Canon'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 4: CLUE-BY-CLUE SIGNAL VS NOISE DIAGNOSTICS */}
                {activeInsightTab === 'clues' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
                    {review.clueDiagnostics.map((cd) => (
                      <div
                        key={cd.clueId}
                        className="rounded-xl bg-white border border-slate-200 p-3 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-black uppercase shrink-0">
                              R{cd.round}
                            </span>
                            <span className="font-black text-slate-900 truncate">
                              {cd.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug">
                            {cd.insightText}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase whitespace-nowrap shrink-0 ${
                            cd.diagnosticBadge === 'token_or_format_bug'
                              ? 'bg-rose-100 text-rose-800 border border-rose-300'
                              : cd.diagnosticBadge === 'gender_script_warning'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : cd.diagnosticBadge === 'clear_r3_alibi'
                              ? 'bg-sky-100 text-sky-800'
                              : cd.diagnosticBadge === 'effective_decoy'
                              ? 'bg-rose-50 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {cd.diagnosticBadge === 'token_or_format_bug'
                            ? '🛑 Token Bug'
                            : cd.diagnosticBadge === 'gender_script_warning'
                            ? '🚻 Gender Tag'
                            : cd.diagnosticBadge === 'clear_r3_alibi'
                            ? `🛡️ Alibi (${cd.correctClassificationRatePct}%)`
                            : cd.diagnosticBadge === 'effective_decoy'
                            ? `🎭 Decoy (${cd.correctClassificationRatePct}%)`
                            : `✓ Beat ${cd.beatNumber || '?'} (${cd.correctClassificationRatePct}%)`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* =====================================================================
                4. 4-PACK DEEP TEST CARDS (WITH DOWNLOAD FULL PACK .HTML & VISION CRITIC)
            ====================================================================== */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-700">
                    🔍 4 Deep Pre-Launch Test Packs
                  </span>
                  <h3 className="text-base font-black uppercase text-slate-900">
                    Inspect Test Packs (#1–#{suite.completedRunsCount})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select any pack to inspect hydrated clues, AI Critic notes, generated photos, and downloadable HTML.
                  </p>
                </div>

                <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200 gap-1 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setVersionFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase cursor-pointer whitespace-nowrap transition-all ${
                      versionFilter === 'all'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({suite.runs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersionFilter('flagged')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase cursor-pointer whitespace-nowrap transition-all ${
                      versionFilter === 'flagged'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ⚠️ Flagged ({flaggedRunsCount})
                  </button>
                </div>
              </div>

              {/* 4-Pack Detailed Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredRuns.map((run) => {
                  const isSelected = selectedRun?.runNumber === run.runNumber;
                  const hasWarning =
                    run.issues.length > 0 || !run.blindDetective.r3Correct;
                  const isGeneratingThisPack =
                    generatingVisualsForPack === run.runNumber;

                  return (
                    <div
                      key={run.id}
                      onClick={() => setSelectedRunNumber(run.runNumber)}
                      className={`rounded-2xl p-4 sm:p-5 border-2 transition-all cursor-pointer flex flex-col justify-between gap-3.5 min-w-0 ${
                        isSelected
                          ? 'bg-slate-900 text-white border-brand-pink ring-2 ring-brand-pink/25 shadow-lg'
                          : !run.passed
                          ? 'bg-rose-50/80 border-rose-300 hover:border-rose-400'
                          : hasWarning
                          ? 'bg-amber-50/60 border-amber-300 hover:border-amber-400'
                          : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                      }`}
                    >
                      <div className="space-y-3 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                  isSelected
                                    ? 'bg-brand-pink text-white'
                                    : 'bg-slate-900 text-white'
                                }`}
                              >
                                Pack #{run.runNumber}
                              </span>
                              {run.visualsGenerated && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                    isSelected
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  🎨 Photos &amp; Vision Audited
                                </span>
                              )}
                            </div>
                            <h4
                              className={`text-sm font-black uppercase leading-snug break-words ${
                                isSelected ? 'text-white' : 'text-slate-900'
                              }`}
                            >
                              {run.scenarioName.replace(/^Test Pack #\d+\s*•\s*/i, '')}
                            </h4>
                          </div>

                          <div className="text-right shrink-0">
                            <div
                              className={`text-lg font-black leading-none ${
                                isSelected
                                  ? 'text-emerald-300'
                                  : !run.passed
                                  ? 'text-rose-700'
                                  : hasWarning
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {run.healthScore}%{' '}
                              {!run.passed ? '🛑' : hasWarning ? '⚠️' : '✅'}
                            </div>
                            <div
                              className={`text-[10px] font-bold uppercase mt-1 ${
                                isSelected ? 'text-slate-400' : 'text-slate-500'
                              }`}
                            >
                              R3 Solve: {run.blindDetective.r3ConfidencePct}%
                            </div>
                          </div>
                        </div>

                        {/* Cast Portrait Strip */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {run.castAssignments
                            .filter((ca) => !ca.isDroppedOptional && ca.guest)
                            .map((ca) => (
                              <div
                                key={ca.characterId}
                                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] max-w-full ${
                                  isSelected
                                    ? 'bg-slate-950 border-slate-800 text-slate-200'
                                    : 'bg-slate-50 border-slate-200 text-slate-700'
                                }`}
                              >
                                {(ca.portraitUrl || ca.guest?.avatar_url) && (
                                  <img
                                    src={ca.portraitUrl || ca.guest?.avatar_url}
                                    alt={ca.guest?.name || ca.roleTitle}
                                    onError={(e) => {
                                      const target = e.currentTarget;
                                      const fallback = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                        ca.guest?.name || ca.roleTitle
                                      )}`;
                                      if (target.src !== fallback) target.src = fallback;
                                    }}
                                    className="w-5 h-5 rounded-full object-cover object-top border border-white/20 shrink-0 bg-slate-800"
                                  />
                                )}
                                <span className="font-black truncate">{ca.guest?.name}</span>
                                <span className="text-slate-400 truncate">
                                  ({ca.roleTitle.replace(/^The\s+/i, '')})
                                </span>
                              </div>
                            ))}
                        </div>

                        {/* AI Critic Verdict */}
                        {run.aiCriticSummary && (
                          <p
                            className={`text-xs leading-relaxed line-clamp-2 ${
                              isSelected ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            <strong
                              className={
                                isSelected ? 'text-amber-300' : 'text-slate-900'
                              }
                            >
                              🤖 AI Critic:
                            </strong>{' '}
                            {run.aiCriticSummary}
                          </p>
                        )}
                      </div>

                      {/* Action Footer per Pack */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t ${
                          isSelected ? 'border-slate-800' : 'border-slate-200/80'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          {run.exportHtmlUrl && (
                            <a
                              href={run.exportHtmlUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                                isSelected
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              📥 Pack #{run.runNumber} (.HTML) ↗
                            </a>
                          )}

                          <button
                            type="button"
                            disabled={
                              isRunningBatch || generatingVisualsForPack !== null
                            }
                            onClick={() =>
                              handleGeneratePackVisuals(
                                run.runNumber,
                                Boolean(run.visualsGenerated)
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50 whitespace-nowrap transition-all ${
                              isSelected
                                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40 hover:bg-amber-400/30'
                                : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            {isGeneratingThisPack
                              ? `🎨 Generating Photos & Vision Audit…`
                              : run.visualsGenerated
                              ? '🔄 Regenerate Photos & Vision Audit'
                              : '🎨 Generate Photos & Vision Audit'}
                          </button>
                        </div>

                        <span
                          className={`text-[10px] font-black uppercase whitespace-nowrap ${
                            run.issues.length > 0
                              ? isSelected
                                ? 'text-amber-300'
                                : 'text-amber-700'
                              : isSelected
                              ? 'text-emerald-300'
                              : 'text-emerald-700'
                          }`}
                        >
                          {run.issues.length > 0
                            ? `⚠️ ${run.issues.length} Flagged`
                            : '✓ 0 Critical Issues'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* =====================================================================
                5. LIVE VISUAL TEST PACK INSPECTOR (RENDERS ACTUAL CLUERENDERER CARDS!)
            ====================================================================== */}
            {selectedRun && (
              <div className="rounded-3xl bg-slate-900 text-white border-2 border-brand-pink overflow-hidden shadow-xl min-w-0 animate-in fade-in duration-200">
                {/* Band 1: Pack Identity, Stats & Prev/Next Switcher */}
                <div className="px-5 pt-5 pb-4 sm:px-6 space-y-2.5 bg-slate-950">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-brand-pink text-white text-[10px] font-black uppercase tracking-widest">
                        Test Pack #{selectedRun.runNumber} of {suite.completedRunsCount}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-300 text-[10px] font-bold">
                        {selectedRun.activePlayerCount} Active Players · Health {selectedRun.healthScore}% · Visual {selectedRun.visualPromptScore}%
                      </span>
                    </div>

                    {/* Prev / Next Pack Quick Switcher */}
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedRunNumber(
                            selectedRun.runNumber > 1
                              ? selectedRun.runNumber - 1
                              : suite.completedRunsCount
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-black uppercase cursor-pointer whitespace-nowrap transition-all"
                      >
                        ◀ Prev
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedRunNumber(
                            selectedRun.runNumber < suite.completedRunsCount
                              ? selectedRun.runNumber + 1
                              : 1
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-black uppercase cursor-pointer whitespace-nowrap transition-all"
                      >
                        Next ▶
                      </button>
                    </div>
                  </div>

                  <h3 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white break-words">
                    {selectedRun.scenarioName}
                  </h3>
                </div>

                {/* Band 2: Clean Dedicated Inspector Toolbar */}
                <div className="bg-slate-900/90 border-y border-slate-800 px-5 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                  {/* Toggle Visual Cards vs Compact Audit + Per-Pack Guest Set Swapper */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-950 p-1 border border-slate-800 gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectorViewMode('visual_cards')}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase cursor-pointer whitespace-nowrap transition-all ${
                          inspectorViewMode === 'visual_cards'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        🎨 Live Visual Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectorViewMode('compact_audit')}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase cursor-pointer whitespace-nowrap transition-all ${
                          inspectorViewMode === 'compact_audit'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        📋 Compact Text Audit
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-[10px] font-bold text-slate-300">
                      <span className="text-slate-400 uppercase font-black tracking-wider">
                        👥 Guest Set:
                      </span>
                      <select
                        value={selectedRun.guestSetId || ''}
                        disabled={
                          isRunningBatch ||
                          generatingVisualsForPack !== null ||
                          swappingPackNumber !== null
                        }
                        onChange={(e) => {
                          if (e.target.value) {
                            void handleSwapPackGuestSet(selectedRun.runNumber, e.target.value);
                          }
                        }}
                        className="bg-transparent text-white font-black text-[10px] outline-none cursor-pointer disabled:opacity-50"
                      >
                        {!selectedRun.guestSetId && (
                          <option value="" className="bg-slate-900 text-slate-300">
                            Legacy Cast (Swap to Random Set)
                          </option>
                        )}
                        {QA_GUEST_SETS.map((s) => (
                          <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                            {s.shortLabel} ({s.badge})
                          </option>
                        ))}
                      </select>
                      {swappingPackNumber === selectedRun.runNumber && (
                        <span className="text-amber-300 animate-pulse font-black">Swapping…</span>
                      )}
                    </label>
                  </div>

                  {/* Export & Screen Pack Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        isRunningBatch ||
                        generatingVisualsForPack !== null ||
                        swappingPackNumber !== null
                      }
                      onClick={() =>
                        handleGeneratePackVisuals(
                          selectedRun.runNumber,
                          Boolean(selectedRun.visualsGenerated)
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-brand-pink hover:bg-pink-500 text-white text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm whitespace-nowrap disabled:opacity-50"
                    >
                      {generatingVisualsForPack === selectedRun.runNumber
                        ? '🎨 Generating Portraits & Clue Photos…'
                        : selectedRun.visualsGenerated
                        ? '🔄 Regenerate Fresh Photos & Audit'
                        : '🎨 Generate Real Photos & Vision Audit'}
                    </button>

                    {selectedRun.exportHtmlUrl && (
                      <a
                        href={selectedRun.exportHtmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-wider transition-all shadow-sm whitespace-nowrap"
                      >
                        📥 Full Pack #{selectedRun.runNumber} (.HTML) ↗
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={openingInScreener}
                      onClick={() => handleOpenVersionInScreener(selectedRun)}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-sm whitespace-nowrap disabled:opacity-50"
                    >
                      {openingInScreener
                        ? 'Loading…'
                        : `🕵️ Open Pack #${selectedRun.runNumber} in Screen Pack ↗`}
                    </button>
                  </div>
                </div>

                {/* Inspector Body */}
                <div className="p-5 sm:p-6 space-y-5 min-w-0">
                  {/* AI Critic Summary & Flagged Warnings on This Specific Pack */}
                  {selectedRun.aiCriticSummary && (
                    <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-1.5 min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                        🤖 Gemini AI Critic Evaluation — Pack #{selectedRun.runNumber}
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed break-words">
                        {selectedRun.aiCriticSummary}
                      </p>
                    </div>
                  )}

                  {selectedRun.issues.length > 0 && (
                    <div className="rounded-2xl bg-amber-950/50 border border-amber-400/40 p-4 space-y-2 min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                        ⚠️ Issues &amp; Recommendations Flagged on Test Pack #{selectedRun.runNumber} ({selectedRun.issues.length})
                      </div>
                      {selectedRun.issues.map((iss, idx) => (
                        <div key={idx} className="text-xs text-amber-100 space-y-0.5 break-words">
                          <div>
                            • <strong>[{iss.code}] {iss.targetTitle}:</strong> {iss.message}
                          </div>
                          {iss.suggestedFix && (
                            <div className="text-[11px] text-emerald-300 pl-3">
                              💡 Suggested Fix: {iss.suggestedFix}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Visual Generation Callout when viewing Base Selfies only */}
                  {!selectedRun.visualsGenerated && (
                    <div className="rounded-2xl bg-amber-500/10 border border-amber-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-amber-100 space-y-0.5 min-w-0">
                        <div className="font-black uppercase tracking-wider text-amber-300 text-[10px]">
                          📷 Showing Base Selfies Only — Stage 1 Costume Portraits &amp; Stage 2 Clue Photos Not Generated Yet
                        </div>
                        <p className="text-[11px] text-amber-100/90">
                          Click the button to generate all 6 in-costume character portraits + cast-depicting CCTV/prop clue photos for Test Pack #{selectedRun.runNumber} (~45s).
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRunningBatch || generatingVisualsForPack !== null}
                        onClick={() => handleGeneratePackVisuals(selectedRun.runNumber, true)}
                        className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-sm"
                      >
                        {generatingVisualsForPack === selectedRun.runNumber
                          ? '🎨 Generating Portraits & Clue Photos…'
                          : `🎨 Generate Photos for Pack #${selectedRun.runNumber}`}
                      </button>
                    </div>
                  )}

                  {/* 1. Assigned Cast Strip (Input Base Selfie + Generated In-Costume Portrait) + AI Blind-Detective Verdict */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                    <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 min-w-0">
                      {selectedRun.castAssignments.map((ca) => {
                        const hasGeneratedCostume = Boolean(
                          ca.portraitUrl &&
                            (ca.portraitUrl.includes('/qa-packs/') ||
                              ca.portraitUrl.startsWith('data:image/'))
                        );
                        const primaryPhoto = ca.portraitUrl || ca.guest?.avatar_url;
                        const baseSelfie = ca.guest?.avatar_url;
                        return (
                          <div
                            key={ca.characterId}
                            className={`rounded-xl p-2.5 border text-xs flex items-center gap-2.5 min-w-0 ${
                              ca.isDroppedOptional
                                ? 'bg-slate-950/40 border-slate-800 text-slate-500'
                                : ca.plotRole === 'killer'
                                ? 'bg-rose-950/40 border-rose-500/40'
                                : 'bg-slate-950/90 border-slate-800'
                            }`}
                          >
                            {!ca.isDroppedOptional && primaryPhoto && (
                              <div className="relative shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={primaryPhoto}
                                  alt={ca.guest?.name || ca.roleTitle}
                                  title={
                                    hasGeneratedCostume
                                      ? `Generated In-Costume Portrait for ${ca.guest?.name}`
                                      : `Uploaded Base Selfie for ${ca.guest?.name}`
                                  }
                                  className="w-12 h-12 rounded-xl object-cover object-top border border-white/20 bg-slate-800"
                                />
                                {hasGeneratedCostume &&
                                  baseSelfie &&
                                  baseSelfie !== primaryPhoto && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={baseSelfie}
                                      alt={`${ca.guest?.name} base selfie`}
                                      title={`Input Guest Selfie: ${ca.guest?.name}`}
                                      className="w-5 h-5 rounded-full object-cover object-top border-2 border-slate-950 ring-1 ring-emerald-400 absolute -bottom-1 -right-1 shadow-md"
                                    />
                                  )}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-black text-white truncate">
                                  {ca.isDroppedOptional
                                    ? `${ca.roleTitle} (Dropped)`
                                    : `${ca.guest?.name}`}
                                </span>
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
                                  {ca.plotRole === 'killer'
                                    ? '🔪 Killer'
                                    : ca.isVictim
                                    ? '💀 Victim'
                                    : ca.guest?.gender}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                {ca.roleTitle} • {ca.guest?.hairColor} hair
                              </div>
                              {!ca.isDroppedOptional && (
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span
                                    className={`text-[8px] font-black uppercase px-1.5 py-0.2 rounded ${
                                      hasGeneratedCostume
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                        : 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
                                    }`}
                                  >
                                    {hasGeneratedCostume ? '🎨 Costume Portrait' : '📷 Base Selfie'}
                                  </span>
                                  {ca.guest?.facialFeature && (
                                    <span className="text-[9px] text-slate-500 truncate">
                                      {ca.guest.facialFeature}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="xl:col-span-5 rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-black uppercase text-amber-400">
                        <span>
                          AI Blind-Detective ({selectedRun.blindDetective.persona})
                          {selectedRun.blindDetective.sequentialPlaytest ? ' · 3-Turn Blind' : ''}
                        </span>
                        <span
                          className={
                            selectedRun.blindDetective.aiVerified === false
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                          }
                        >
                          {selectedRun.blindDetective.aiVerified === false
                            ? 'UNVERIFIED'
                            : `Confidence: ${selectedRun.blindDetective.r3ConfidencePct}%`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800 min-w-0">
                          <span className="text-[9px] text-slate-400 block uppercase">R1 Pick</span>
                          <strong className="text-white truncate block mt-0.5">
                            {selectedRun.blindDetective.r1GuessName.split(' (')[0]}{' '}
                            {selectedRun.blindDetective.aiVerified === false
                              ? '⚠️'
                              : selectedRun.blindDetective.r1Correct
                              ? '⚠️'
                              : '🎭'}
                          </strong>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800 min-w-0">
                          <span className="text-[9px] text-slate-400 block uppercase">R2 Pick</span>
                          <strong className="text-white truncate block mt-0.5">
                            {selectedRun.blindDetective.r2GuessName.split(' (')[0]}{' '}
                            {selectedRun.blindDetective.aiVerified === false
                              ? '⚠️'
                              : selectedRun.blindDetective.r2Correct
                              ? '🔎'
                              : '🎭'}
                          </strong>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800 min-w-0">
                          <span className="text-[9px] text-slate-400 block uppercase">R3 Final</span>
                          <strong
                            className={`truncate block mt-0.5 ${
                              selectedRun.blindDetective.r3Correct
                                ? 'text-emerald-300'
                                : 'text-rose-400'
                            }`}
                          >
                            {selectedRun.blindDetective.r3GuessName.split(' (')[0]}{' '}
                            {selectedRun.blindDetective.r3Correct ? '🔪✅' : '❌'}
                          </strong>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed break-words">
                        <strong
                          className={
                            selectedRun.blindDetective.r3Correct
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          R3 Deduction:
                        </strong>{' '}
                        {selectedRun.blindDetective.r3Reasoning}
                      </p>
                      {selectedRun.storyFunCritique && (
                        <p className="text-xs text-slate-300 leading-relaxed break-words pt-2 border-t border-slate-800">
                          <strong className="text-brand-pink">Story &amp; Fun Critique:</strong>{' '}
                          {selectedRun.storyFunCritique}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 2. Live Visual Clue Cards or Compact Audit Grid */}
                  <div className="space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {inspectorViewMode === 'visual_cards'
                          ? `🎨 Live Rendered Clue Cards for Test Pack #${selectedRun.runNumber}`
                          : `📋 Hydrated Clue Text Audit for Test Pack #${selectedRun.runNumber}`}
                      </span>
                      <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-950 p-1 border border-slate-800 gap-1">
                        {(['all', 1, 2, 3] as const).map((rf) => (
                          <button
                            key={String(rf)}
                            type="button"
                            onClick={() => setInspectorRoundFilter(rf)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer whitespace-nowrap transition-all ${
                              inspectorRoundFilter === rf
                                ? 'bg-brand-pink text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {rf === 'all' ? 'All Rounds' : `Round ${rf}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {inspectorViewMode === 'visual_cards' ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-4 max-h-[680px] overflow-y-auto pr-1">
                        {selectedRun.evaluatedClues
                          .filter(
                            (ec) =>
                              inspectorRoundFilter === 'all' ||
                              ec.round === inspectorRoundFilter
                          )
                          .map((ec) => {
                            const cleanedLogicNote = stripAllInternalMetadataTags(
                              ec.blindDetectiveNote || ''
                            );
                            const isPhotoFormat =
                              ec.format === 'physical_prop' || ec.format === 'cctv';
                            return (
                            <div
                              key={ec.clueId}
                              className="rounded-2xl bg-white text-slate-900 border border-slate-200 p-4 space-y-3 shadow-md min-w-0 overflow-hidden"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[9px] font-black uppercase">
                                    Round {ec.round} • #{ec.indexInRound}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-black uppercase">
                                    {ec.format.replace(/_/g, ' ')}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                    ec.isFake
                                      ? ec.round === 3
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-rose-100 text-rose-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {ec.isFake
                                    ? ec.round === 3
                                      ? '🛡️ R3 Alibi'
                                      : '🎭 Decoy'
                                    : `✓ Real (Beat ${ec.beatNumber || '?'})`}
                                </span>
                              </div>

                              {isPhotoFormat && !ec.staticImageUrl && (
                                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
                                  <span className="font-bold">
                                    📷 Cast-specific clue photo not generated yet for this synthetic set.
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isRunningBatch || generatingVisualsForPack !== null}
                                    onClick={() =>
                                      handleGeneratePackVisuals(selectedRun.runNumber, true)
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black uppercase cursor-pointer disabled:opacity-50"
                                  >
                                    {generatingVisualsForPack === selectedRun.runNumber
                                      ? 'Generating…'
                                      : '🎨 Generate Photos'}
                                  </button>
                                </div>
                              )}

                              <ClueRenderer
                                clue={{
                                  id: ec.clueId,
                                  title: ec.title,
                                  description: ec.hydratedDescription,
                                  format: ec.format,
                                  round_number: ec.round,
                                  static_image_url: ec.staticImageUrl,
                                  audio_url: ec.audioUrl,
                                  voice_region: ec.voiceRegion,
                                  internal_notes: ec.internalNotes,
                                }}
                                formatOverride={ec.format as ClueFormat}
                                hydratedTitle={ec.hydratedTitle}
                                hydratedDescription={ec.hydratedDescription}
                                characters={selectedVersionCharacters}
                                showImage={true}
                              />

                              {isPhotoFormat && ec.visualCriticNote ? (
                                <div
                                  className={`rounded-xl px-3 py-2 text-[11px] border break-words ${
                                    ec.visualCriticPassed === false
                                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                  }`}
                                >
                                  <strong>
                                    👁️ AI Vision Critic ({ec.visualCriticScore ?? 92}%):
                                  </strong>{' '}
                                  {ec.visualCriticNote}
                                </div>
                              ) : cleanedLogicNote ? (
                                <div className="rounded-xl px-3 py-2 text-[11px] border bg-indigo-50/70 border-indigo-200 text-indigo-950 break-words">
                                  <strong>🧠 AI Forensic Logic Critic:</strong>{' '}
                                  {cleanedLogicNote}
                                </div>
                              ) : null}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                                <span className="text-slate-600">
                                  <strong>AI Blind-Solver Tag:</strong>{' '}
                                  {ec.blindDetectiveTag === 'unverified'
                                    ? '⚠️ Unverified'
                                    : ec.blindDetectiveTag === 'key'
                                    ? '🔑 Key Evidence'
                                    : ec.blindDetectiveTag === 'alibi'
                                    ? '🛡️ Alibi'
                                    : '🐟 Decoy'}{' '}
                                  {ec.blindDetectiveTag === 'unverified'
                                    ? ''
                                    : ec.blindDetectiveTagCorrect
                                    ? '✅'
                                    : '❌'}
                                </span>
                                {ec.pronounIssues.length > 0 ? (
                                  <span className="text-amber-700 font-bold">
                                    ⚠️ {ec.pronounIssues[0]}
                                  </span>
                                ) : ec.tokenLeaks.length > 0 ? (
                                  <span className="text-rose-600 font-bold">
                                    ❌ Leak: {ec.tokenLeaks.join(', ')}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-bold">
                                    ✓ UI &amp; Tokens Clean
                                  </span>
                                )}
                              </div>
                            </div>
                            );
                          })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-1">
                        {selectedRun.evaluatedClues
                          .filter(
                            (ec) =>
                              inspectorRoundFilter === 'all' ||
                              ec.round === inspectorRoundFilter
                          )
                          .map((ec) => (
                            <div
                              key={ec.clueId}
                              className={`rounded-xl p-3.5 border text-xs space-y-2 min-w-0 ${
                                ec.tokenLeaks.length > 0
                                  ? 'bg-rose-950/60 border-rose-500'
                                  : ec.pronounIssues.length > 0
                                  ? 'bg-amber-950/40 border-amber-500/50'
                                  : 'bg-slate-950/90 border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <span className="font-black text-white truncate">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px] font-black uppercase mr-1.5">
                                    R{ec.round}#{ec.indexInRound}
                                  </span>
                                  {ec.hydratedTitle}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                                    ec.isFake
                                      ? ec.round === 3
                                        ? 'bg-sky-500/20 text-sky-300'
                                        : 'bg-rose-500/20 text-rose-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                  }`}
                                >
                                  {ec.isFake
                                    ? ec.round === 3
                                      ? '🛡️ R3 Alibi'
                                      : '🎭 Decoy'
                                    : `✓ Beat ${ec.beatNumber || '?'}`}
                                </span>
                              </div>

                              {ec.hydratedDescription && (
                                <p className="text-[11px] text-slate-300 line-clamp-2 break-words">
                                  {ec.hydratedDescription}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 pt-1.5 border-t border-slate-800/80">
                                <span>Format: {ec.format.toUpperCase()}</span>
                                <span>
                                  {ec.tokenLeaks.length > 0 ? (
                                    <strong className="text-rose-400">
                                      ❌ Leak: {ec.tokenLeaks.join(', ')}
                                    </strong>
                                  ) : ec.pronounIssues.length > 0 ? (
                                    <strong className="text-amber-300">
                                      ⚠️ Gendered Script Tag
                                    </strong>
                                  ) : (
                                    <strong className="text-emerald-400">
                                      ✓ Hydrated Cleanly
                                    </strong>
                                  )}
                                </span>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
