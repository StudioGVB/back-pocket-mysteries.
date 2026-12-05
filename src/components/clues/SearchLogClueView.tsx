'use client';

import React from 'react';
import {
  extractPrimaryClueTimestamp,
  parseSearchLogClue,
  stripCustomerFacingTitle,
  stripRedundantClueTimestamp,
} from '@/utils/clue-format';
import { ClueViewProps } from './ChatClueView';

export function SearchLogClueView({
  clue,
  hydratedTitle,
  hydratedDescription,
}: ClueViewProps) {
  const rawTitle = hydratedTitle || clue.title || 'Digital Intercept Log';
  const title = stripCustomerFacingTitle(rawTitle) || 'Digital Intercept Log';
  const rawText = hydratedDescription ?? clue.description ?? '';
  const parsed = parseSearchLogClue(title, rawText);
  const detectedTimestamp = extractPrimaryClueTimestamp(
    title,
    rawText,
    clue.internal_notes
  );
  const displaySystemName =
    stripRedundantClueTimestamp(parsed.systemName, detectedTimestamp) ||
    parsed.systemName;
  const displayTitle =
    stripRedundantClueTimestamp(title, detectedTimestamp) || title;
  const displayMetaRows = parsed.metaRows
    .map((row) => {
      const isTimeOrLoc = /^(TIME|TIMESTAMP|LOCATION|ZONE|STATUS)$/i.test(
        row.label
      );
      return {
        ...row,
        value: isTimeOrLoc
          ? stripRedundantClueTimestamp(row.value, detectedTimestamp)
          : row.value,
      };
    })
    .filter((row) => Boolean(row.value));

  return (
    <div className="w-full space-y-3">
      {/* Dark Browser / Cyber Terminal Container */}
      <div className="w-full rounded-xl overflow-hidden bg-[#070b14] border border-cyan-500/25 shadow-2xl font-mono text-slate-100">
        {/* Browser Chrome Header with Traffic Light Dots & URL Bar */}
        <div className="bg-[#0d1424] border-b border-slate-800 px-3.5 py-2.5 flex items-center gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
          </div>
          <div className="flex-grow min-w-0 bg-[#060911] border border-slate-800/90 rounded-md px-2.5 py-1 flex items-center gap-2 text-[10px] text-cyan-300/90 truncate">
            <span className="text-emerald-400 shrink-0">🔒</span>
            <span className="truncate">{parsed.deviceOrUrl}</span>
          </div>
          {detectedTimestamp && (
            <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-[10px] font-mono font-black uppercase tracking-wider text-amber-300 shrink-0">
              🕒 {detectedTimestamp}
            </span>
          )}
        </div>

        <div className="p-4 space-y-3">
          {/* System Title Banner */}
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-2">
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-400">
                {displaySystemName}
              </div>
              <div className="text-[13px] font-bold text-white mt-0.5 break-words leading-snug">
                {displayTitle}
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-black uppercase tracking-widest text-cyan-300 shrink-0">
              {parsed.mode === 'audit' ? 'SYS LOG' : 'LIVE DUMP'}
            </span>
          </div>

          {/* Red Alert Banner for Server Errors (e.g. ERROR: FILE UNFOUND) */}
          {parsed.errorBanner && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/50 border border-rose-500/40 flex items-center gap-2 text-xs font-black text-rose-300 tracking-wider uppercase">
              <span>⛔</span>
              <span>ERROR: {parsed.errorBanner}</span>
            </div>
          )}

          {/* Key-Value Metadata Grid */}
          {displayMetaRows.length > 0 && (
            <div className="bg-[#0c1322] border border-slate-800/90 rounded-lg p-2.5 space-y-1.5 text-xs">
              {displayMetaRows.map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-baseline justify-between gap-3 border-b border-slate-800/60 last:border-b-0 pb-1 last:pb-0"
                >
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">
                    {row.label}:
                  </span>
                  <span className="text-right font-semibold text-cyan-100 break-words">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Search Queries / System Events List */}
          {parsed.queries.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center justify-between">
                <span>
                  {parsed.mode === 'audit' ? 'Recorded System Events' : 'Recent Tabs / Search History'}
                </span>
                <span>{parsed.queries.length} Entries</span>
              </div>
              <div className="space-y-1.5">
                {parsed.queries.map((q, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[13px] transition-colors ${
                      q.isFlagged
                        ? 'bg-rose-950/30 border-rose-500/40 text-rose-100'
                        : 'bg-[#0d1526] border-slate-800/90 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs shrink-0 opacity-80">
                        {q.isFlagged ? '⚠️' : '🔍'}
                      </span>
                      <span className="break-words leading-snug">{q.text}</span>
                    </div>
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0">
                      ↗
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Operator / Audit Note */}
          {parsed.note && (
            <div className="p-3 rounded-lg bg-slate-900/90 border-l-2 border-cyan-400 text-[13px] text-slate-200 leading-relaxed whitespace-pre-line break-words">
              <span className="block text-[10px] font-black uppercase tracking-widest text-cyan-400 mb-1">
                Log Annotation:
              </span>
              {parsed.note}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
