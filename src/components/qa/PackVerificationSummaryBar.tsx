'use client';

import React from 'react';
import {
  ClueVerificationStamp,
  DeterministicPackAudit,
  extractClueVerificationStamp,
  resolveStampStatus,
} from '@/utils/clue-verification';
import type { CustomerPackQaGateResult } from '@/app/actions/generator';

interface PackVerificationSummaryBarProps {
  qaReport?: CustomerPackQaGateResult | null;
  deterministicAudit?: DeterministicPackAudit | null;
  clues: Array<{
    id: string;
    format?: string | null;
    internal_notes?: string | null;
    verificationStamp?: ClueVerificationStamp | null;
    static_image_url?: string | null;
    imageUrl?: string | null;
    audio_url?: string | null;
    audioUrl?: string | null;
  }>;
  characterCount: number;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

export function PackVerificationSummaryBar({
  qaReport,
  deterministicAudit,
  clues,
  characterCount,
  theme = 'light',
  compact = false,
}: PackVerificationSummaryBarProps) {
  const isDark = theme === 'dark';
  const det = deterministicAudit || qaReport?.deterministicAudit || null;

  const stamps = clues.map(
    (c) => c.verificationStamp ?? extractClueVerificationStamp(c.internal_notes)
  );
  const verifiedCluesCount = stamps.filter((s) => {
    const st = resolveStampStatus(s);
    return st === 'passed' || st === 'healed';
  }).length;
  const healedCluesCount = stamps.filter((s) => resolveStampStatus(s) === 'healed').length;
  const flaggedCluesCount = stamps.filter((s) => {
    const st = resolveStampStatus(s);
    return st === 'needs_review' || st === 'failed';
  }).length;

  const photoClues = clues.filter(
    (c) => c.format === 'cctv' || c.format === 'physical_prop' || Boolean(c.static_image_url || c.imageUrl)
  );
  const photoVerifiedCount = photoClues.filter((c) => {
    const st = c.verificationStamp ?? extractClueVerificationStamp(c.internal_notes);
    return Boolean(st?.photoCheck?.passed);
  }).length;

  const audioClues = clues.filter(
    (c) => c.format === 'audio' || Boolean(c.audio_url || c.audioUrl)
  );
  const audioVerifiedCount = audioClues.filter((c) => {
    const st = c.verificationStamp ?? extractClueVerificationStamp(c.internal_notes);
    return Boolean(st?.audioCheck?.passed);
  }).length;

  const portraitsAudited = qaReport?.portraitsAudited ?? 0;
  const portraitsHealed = qaReport?.portraitsRegenerated ?? 0;

  const blindProof = qaReport?.blindDetectiveProof;

  const cardClass = isDark
    ? 'bg-slate-900/90 border-slate-800 text-white'
    : 'bg-white border-slate-200/90 text-slate-900';
  const mutedClass = isDark ? 'text-slate-400' : 'text-slate-500';
  const pillClass = (ok: boolean, warn?: boolean) =>
    warn
      ? isDark
        ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
        : 'bg-amber-50 border-amber-200 text-amber-900'
      : ok
      ? isDark
        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
      : isDark
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : 'bg-rose-50 border-rose-200 text-rose-900';

  const detPassed = det ? det.passed : flaggedCluesCount === 0;
  const detCriticalCount = det
    ? det.issues.filter((i) => i.severity === 'critical').length
    : 0;

  return (
    <div className={`rounded-3xl border p-4 sm:p-5 space-y-4 shadow-xs ${cardClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base">🛡️</span>
          <div>
            <h3 className="text-xs font-black uppercase tracking-widest">
              5-Pillar Pack Verification &amp; Audit Proof
            </h3>
            {!compact && (
              <p className={`text-[11px] font-medium ${mutedClass}`}>
                Durable Supabase audit record • Layer-1 deterministic rules + Multimodal AI Vision, Audio &amp; Blind Detective checks
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${pillClass(
              verifiedCluesCount === clues.length && clues.length > 0,
              verifiedCluesCount < clues.length && flaggedCluesCount === 0
            )}`}
          >
            {verifiedCluesCount}/{clues.length} Clues Verified
          </span>
          {healedCluesCount > 0 && (
            <span className="px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider bg-amber-500/15 border-amber-400/40 text-amber-600 dark:text-amber-300">
              ⚡ {healedCluesCount} Auto-Healed
            </span>
          )}
          {flaggedCluesCount > 0 && (
            <span className="px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white border-rose-700">
              ❌ {flaggedCluesCount} Needs Review
            </span>
          )}
        </div>
      </div>

      {/* 5 Pillars Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {/* Pillar 1: Layer-1 Deterministic Hard Checks */}
        <div className={`rounded-2xl border p-3 space-y-1 ${pillClass(detPassed, !det)}`}>
          <div className="text-[9px] font-black uppercase tracking-widest opacity-80">
            1. Layer-1 Hard Rules
          </div>
          <div className="text-sm font-black">
            {det
              ? det.passed
                ? `✓ ${det.cluesPassingLayer1}/${det.totalCluesChecked} Clean`
                : `✕ ${detCriticalCount} Critical`
              : 'Pending Audit'}
          </div>
          <div className="text-[10px] font-bold opacity-85 leading-snug">
            {det
              ? `${det.tokenLeakCount} tokens • ${det.ghostSuspectLeakCount} ghosts • ${det.hostSpoilerLeakCount} host leaks`
              : '0 tokens, 0 ghost cast, ToD lock'}
          </div>
        </div>

        {/* Pillar 2: Costume Portraits */}
        <div
          className={`rounded-2xl border p-3 space-y-1 ${pillClass(
            portraitsAudited > 0,
            portraitsAudited === 0
          )}`}
        >
          <div className="text-[9px] font-black uppercase tracking-widest opacity-80">
            2. Cast Portraits
          </div>
          <div className="text-sm font-black">
            {portraitsAudited > 0
              ? `✓ ${portraitsAudited}/${characterCount} Audited`
              : `${characterCount} Cast Ready`}
          </div>
          <div className="text-[10px] font-bold opacity-85 leading-snug">
            {portraitsHealed > 0
              ? `⚡ ${portraitsHealed} auto-healed to match guest`
              : portraitsAudited > 0
              ? 'All matched hair, outfit & gender'
              : 'Run 4-Gate QA to audit portraits'}
          </div>
        </div>

        {/* Pillar 3: Side-by-Side Clue Photos */}
        <div
          className={`rounded-2xl border p-3 space-y-1 ${pillClass(
            photoClues.length === 0 ||
              photoVerifiedCount === photoClues.length ||
              (qaReport?.visualCluesAudited || 0) >= photoClues.length,
            photoClues.length > 0 && photoVerifiedCount === 0 && !qaReport?.visualCluesAudited
          )}`}
        >
          <div className="text-[9px] font-black uppercase tracking-widest opacity-80">
            3. Clue Photos (Side-by-Side)
          </div>
          <div className="text-sm font-black">
            {photoClues.length === 0
              ? 'No Photo Clues'
              : `${Math.max(photoVerifiedCount, qaReport?.visualCluesAudited || 0)}/${photoClues.length} Audited`}
          </div>
          <div className="text-[10px] font-bold opacity-85 leading-snug">
            {(qaReport?.visualCluesRegenerated || 0) > 0
              ? `⚡ ${qaReport?.visualCluesRegenerated} auto-healed vs profile`
              : 'Profile face + outfit + traits lock'}
          </div>
        </div>

        {/* Pillar 4: Audio Voice Wiretaps */}
        <div
          className={`rounded-2xl border p-3 space-y-1 ${pillClass(
            audioClues.length === 0 ||
              audioVerifiedCount === audioClues.length ||
              (qaReport?.audioCluesAudited || 0) >= audioClues.length,
            audioClues.length > 0 && audioVerifiedCount === 0 && !qaReport?.audioCluesAudited
          )}`}
        >
          <div className="text-[9px] font-black uppercase tracking-widest opacity-80">
            4. Audio Accent &amp; Gender
          </div>
          <div className="text-sm font-black">
            {audioClues.length === 0
              ? 'No Audio Clues'
              : `${Math.max(audioVerifiedCount, qaReport?.audioCluesAudited || 0)}/${audioClues.length} Listened`}
          </div>
          <div className="text-[10px] font-bold opacity-85 leading-snug">
            {det && det.duplicateAudioVoiceCount > 0
              ? `⚠️ ${det.duplicateAudioVoiceCount} duplicate voice ID`
              : (qaReport?.audioCluesRegenerated || 0) > 0
              ? `⚡ ${qaReport?.audioCluesRegenerated} re-synthesized`
              : 'Distinct voices, gender & accent'}
          </div>
        </div>

        {/* Pillar 5: Blind Detective / Narrative Solvability */}
        <div
          className={`rounded-2xl border p-3 space-y-1 ${pillClass(
            Boolean(blindProof?.solved || qaReport?.passed),
            !blindProof && !qaReport
          )}`}
        >
          <div className="text-[9px] font-black uppercase tracking-widest opacity-80">
            5. Solvability Proof
          </div>
          <div className="text-sm font-black">
            {blindProof
              ? blindProof.solved
                ? '✓ R3 Killer Solved'
                : '⚠️ Needs Plot Check'
              : qaReport
              ? `🛡️ ${qaReport.overallScore}/100`
              : 'Ready to Audit'}
          </div>
          <div className="text-[10px] font-bold opacity-85 leading-snug truncate" title={blindProof?.summary || qaReport?.narrativeSanityNote}>
            {blindProof?.summary ||
              qaReport?.narrativeSanityNote ||
              'R1/R2 suspense + R3 proof lock'}
          </div>
        </div>
      </div>

      {/* Deterministic Hard-Check Alert Banner if any issues exist */}
      {det && det.issues.length > 0 && (
        <div
          className={`rounded-2xl border p-3.5 space-y-2 ${
            isDark
              ? 'bg-rose-950/40 border-rose-500/40 text-rose-100'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <div className="text-[10px] font-black uppercase tracking-widest text-rose-500">
            ⚠️ Layer-1 Deterministic Audit Flagged {det.issues.length} Issue{det.issues.length === 1 ? '' : 's'}
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
            {det.issues.map((issue, idx) => (
              <div key={idx} className="text-[11px] font-semibold flex items-start gap-2">
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                    issue.severity === 'critical'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {issue.code}
                </span>
                <span>
                  <strong>{issue.targetTitle}:</strong> {issue.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
