'use client';

import React from 'react';
import Link from 'next/link';
import type { QaTelemetrySummary } from '@/lib/pack-qa-persistence';

interface QaTelemetryDashboardPanelProps {
  locale: string;
  telemetry: QaTelemetrySummary;
  compact?: boolean;
}

export function QaTelemetryDashboardPanel({
  locale,
  telemetry,
  compact = false,
}: QaTelemetryDashboardPanelProps) {
  const pct = (num: number, denom: number) =>
    denom > 0 ? Math.round((num / denom) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white rounded-[32px] p-6 sm:p-8 shadow-lg border border-white/10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              🛡️ AI Prompt &amp; Pack Quality Telemetry
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5">
              QA Health &amp; First-Pass Reliability
            </h2>
            <p className="text-xs text-slate-400 font-medium mt-1 max-w-2xl">
              Tracks whether prompt updates improve First-Pass accuracy, measures automatic self-healing lift, breaks down top failure reasons, and calculates average verification &amp; retry cost per pack.
            </p>
          </div>
          {compact && (
            <Link
              href={`/${locale}/admin/analytics/qa`}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-widest transition-all shrink-0"
            >
              Open Full QA Telemetry →
            </Link>
          )}
        </div>

        {/* 4 Core Telemetry KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-sky-300">
              First-Pass Pass Rate
            </span>
            <p className="text-3xl font-black text-white">
              {telemetry.totalAssetsAudited > 0 ? `${telemetry.firstPassRatePct}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              {telemetry.firstPassPassedAssets}/{telemetry.totalAssetsAudited} assets passed on Attempt #1
            </p>
          </div>

          <div className="rounded-2xl bg-white/5 border border-emerald-400/25 p-5 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
              Final Post-Heal Pass Rate
            </span>
            <p className="text-3xl font-black text-emerald-400">
              {telemetry.totalAssetsAudited > 0 ? `${telemetry.finalPostHealRatePct}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              ⚡ {telemetry.totalAssetsHealed} asset{telemetry.totalAssetsHealed === 1 ? '' : 's'} auto-healed (+
              {Math.max(0, telemetry.finalPostHealRatePct - telemetry.firstPassRatePct)}% lift)
            </p>
          </div>

          <div
            className={`rounded-2xl border p-5 space-y-1 ${
              telemetry.packsNeedingReview > 0
                ? 'bg-rose-500/15 border-rose-400/40'
                : 'bg-white/5 border-white/10'
            }`}
          >
            <span
              className={`text-[10px] font-black uppercase tracking-widest ${
                telemetry.packsNeedingReview > 0 ? 'text-rose-300' : 'text-slate-300'
              }`}
            >
              Packs Needing Review
            </span>
            <p
              className={`text-3xl font-black ${
                telemetry.packsNeedingReview > 0 ? 'text-rose-300' : 'text-white'
              }`}
            >
              {telemetry.packsNeedingReview}
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              Out of {telemetry.totalPacksAudited} audited pack{telemetry.totalPacksAudited === 1 ? '' : 's'} (Avg {telemetry.avgOverallScore}/100)
            </p>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-5 space-y-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
              Avg QA &amp; Retry Cost / Pack
            </span>
            <p className="text-3xl font-black text-white">
              ${telemetry.avgCostPerPackUsd.toFixed(3)}
            </p>
            <p className="text-[11px] text-slate-400 font-medium">
              Total audited QA spend: ${telemetry.totalQaCostUsd.toFixed(3)} USD
            </p>
          </div>
        </div>
      </div>

      {/* Flagged Packs Safety Net Alert */}
      {telemetry.flaggedPacks.length > 0 && (
        <div className="rounded-[28px] bg-rose-50 border-2 border-rose-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest">
                ⚠️ Active Red-Flag Escalations ({telemetry.flaggedPacks.length})
              </span>
              <h3 className="text-lg font-black text-rose-950 mt-2">
                Packs Waiting on 1-Click Admin Fix
              </h3>
            </div>
            <Link
              href={`/${locale}/admin/transactions`}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black uppercase tracking-wider transition-all"
            >
              Open Transactions →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {telemetry.flaggedPacks.map((fp) => (
              <Link
                key={fp.mysteryId}
                href={`/${locale}/admin/transactions/${fp.mysteryId}`}
                className="p-4 rounded-2xl bg-white border border-rose-200 hover:border-rose-400 transition-all flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-slate-900 truncate">
                    {fp.mysteryTitle}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black shrink-0">
                    Score {fp.overallScore}/100
                  </span>
                </div>
                <p className="text-[11px] font-medium text-rose-700 line-clamp-2">
                  {fp.reasons.join(' • ')}
                </p>
                <span className="text-[10px] font-black uppercase tracking-widest text-brand-pink">
                  Inspect &amp; Regenerate Flagged Asset →
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!compact && (
        <>
          {/* Middle Grid: Top Failure Reasons + Per-Gate Health */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Failure Reasons Breakdown */}
            <div className="bg-white rounded-[32px] border border-gray-100 p-6 sm:p-8 shadow-sm space-y-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-brand-pink">
                  Failure Pattern Taxonomy
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">
                  Top QA Failure &amp; Auto-Heal Reasons
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Aggregated across every flagged or retried portrait, clue photo, audio wiretap, and Layer-1 check.
                </p>
              </div>

              {telemetry.topFailureReasons.length === 0 ? (
                <div className="p-8 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
                  <p className="text-sm font-black text-emerald-900">
                    🎉 Zero Failure Patterns Logged Yet
                  </p>
                  <p className="text-xs text-emerald-700">
                    Run a 4-Gate QA audit on any pack in Screen Test or Transactions to start collecting telemetry.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {telemetry.topFailureReasons.map((item) => (
                    <div key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-800">{item.category}</span>
                        <span className="text-slate-500">
                          <strong className="text-slate-900">{item.pct}%</strong> ({item.count} hit
                          {item.count === 1 ? '' : 's'})
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand-pink to-amber-500"
                          style={{ width: `${Math.max(4, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Per-Gate First-Pass vs Final Health */}
            <div className="bg-white rounded-[32px] border border-gray-100 p-6 sm:p-8 shadow-sm space-y-5">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                  Gate-by-Gate Reliability
                </span>
                <h3 className="text-xl font-black text-slate-900 mt-0.5">
                  4-Gate &amp; Layer-1 Breakdown
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Compare raw first-pass accuracy against post-heal pass rate for every media pipeline.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  {
                    label: '⚙️ Layer-1 Hard Rules',
                    sub: `${telemetry.gateStats.layer1.cleanPacks}/${telemetry.gateStats.layer1.checkedPacks} packs clean`,
                    stat: `${pct(telemetry.gateStats.layer1.cleanPacks, telemetry.gateStats.layer1.checkedPacks)}%`,
                    detail: `${telemetry.gateStats.layer1.totalCriticalIssues} critical leaks caught at $0`,
                  },
                  {
                    label: '🎭 Gate 2 • Portraits',
                    sub: `${telemetry.gateStats.portraits.audited} audited • ${telemetry.gateStats.portraits.healed} healed`,
                    stat: `${pct(telemetry.gateStats.portraits.firstPass, telemetry.gateStats.portraits.audited)}% → ${pct(telemetry.gateStats.portraits.finalPassed, telemetry.gateStats.portraits.audited)}%`,
                    detail: 'First-pass → Post-heal pass rate',
                  },
                  {
                    label: '📸 Gate 3 • Clue Photos',
                    sub: `${telemetry.gateStats.visualClues.audited} audited • ${telemetry.gateStats.visualClues.healed} healed`,
                    stat: `${pct(telemetry.gateStats.visualClues.firstPass, telemetry.gateStats.visualClues.audited)}% → ${pct(telemetry.gateStats.visualClues.finalPassed, telemetry.gateStats.visualClues.audited)}%`,
                    detail: 'Side-by-side profile + outfit lock',
                  },
                  {
                    label: '🎙️ Gate 4 • Audio MP3s',
                    sub: `${telemetry.gateStats.audioClues.audited} audited • ${telemetry.gateStats.audioClues.healed} healed`,
                    stat: `${pct(telemetry.gateStats.audioClues.firstPass, telemetry.gateStats.audioClues.audited)}% → ${pct(telemetry.gateStats.audioClues.finalPassed, telemetry.gateStats.audioClues.audited)}%`,
                    detail: 'Distinct voice, gender & accent lock',
                  },
                ].map((g) => (
                  <div
                    key={g.label}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1"
                  >
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      {g.label}
                    </div>
                    <div className="text-lg font-black text-slate-900">{g.stat}</div>
                    <div className="text-[11px] font-bold text-slate-700">{g.sub}</div>
                    <div className="text-[10px] font-medium text-slate-500">{g.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Audited Packs Table */}
          <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Durable Supabase Audit History
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">
                  Recent Audited Mystery Packs ({telemetry.recentAudits.length})
                </h3>
              </div>
            </div>

            {telemetry.recentAudits.length === 0 ? (
              <div className="p-10 text-center text-xs font-bold text-slate-400">
                No persisted pack QA audits yet. Run 4-Gate QA in Screen Test or any Customer Order Inspector to populate telemetry.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-gray-100">
                    <tr>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400">
                        Mystery Pack
                      </th>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400">
                        QA Verdict
                      </th>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400">
                        Assets &amp; Self-Heal
                      </th>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400">
                        Est. QA Cost
                      </th>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400">
                        Audited At
                      </th>
                      <th className="px-6 py-3.5 text-[10px] font-black uppercase tracking-widest text-gray-400 text-right">
                        Inspector
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {telemetry.recentAudits.map((row) => (
                      <tr key={row.mysteryId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-4">
                          <div className="text-sm font-black text-slate-900">{row.mysteryTitle}</div>
                          <div className="text-[10px] font-mono text-slate-400">{row.mysteryId}</div>
                        </td>
                        <td className="px-6 py-4">
                          {row.needsAdminReview ? (
                            <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest">
                              ⚠️ Needs Review ({row.overallScore}/100)
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-widest">
                              ✓ Passed ({row.overallScore}/100)
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs font-bold text-slate-700">
                          {row.assetsAudited} audited
                          {row.assetsHealed > 0 && (
                            <span className="ml-2 text-amber-600">
                              ⚡ {row.assetsHealed} healed
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-xs font-mono font-bold text-slate-700">
                          ${row.estimatedCostUsd.toFixed(4)}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-500 font-medium">
                          {row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '—'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/${locale}/admin/transactions/${row.mysteryId}`}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-brand-pink text-white text-[10px] font-black uppercase tracking-widest transition-all"
                          >
                            Inspect Pack →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
