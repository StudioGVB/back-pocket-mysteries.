'use client';

import React from 'react';
import {
  extractPrimaryClueTimestamp,
  parseCallSheetClue,
  stripCustomerFacingTitle,
  stripRedundantClueTimestamp,
} from '@/utils/clue-format';
import { ClueViewProps } from './ChatClueView';

function inferClipboardThemeHeader(title: string, rawText: string): {
  kicker: string;
  badge: string;
} {
  const combined = `${title} ${rawText}`.toLowerCase();
  if (
    combined.includes('cheer') ||
    combined.includes('varsity') ||
    combined.includes('flyer') ||
    combined.includes('nationals') ||
    combined.includes('stunt') ||
    combined.includes('routine')
  ) {
    return {
      kicker: 'VARSITY SQUAD LINEUP & DIRECTIVE',
      badge: 'SQUAD ONLY',
    };
  }
  if (
    combined.includes('circus') ||
    combined.includes('ringmaster') ||
    combined.includes('trapeze') ||
    combined.includes('backstage') ||
    combined.includes('stagehand') ||
    combined.includes('rigging')
  ) {
    return {
      kicker: 'PRODUCTION CREW DIRECTIVE',
      badge: 'CREW ONLY',
    };
  }
  if (
    combined.includes('cabin') ||
    combined.includes('lodge') ||
    combined.includes('hotel') ||
    combined.includes('resort') ||
    combined.includes('villa') ||
    combined.includes('guest')
  ) {
    return {
      kicker: 'VENUE & STAFF CLIPBOARD LOG',
      badge: 'STAFF ONLY',
    };
  }
  return {
    kicker: 'OFFICIAL SCHEDULE & CLIPBOARD',
    badge: 'CONFIDENTIAL',
  };
}

export function CallSheetClueView({
  clue,
  hydratedTitle,
  hydratedDescription,
}: ClueViewProps) {
  const rawTitle = hydratedTitle || clue.title || 'Official Schedule & Clipboard';
  const title = stripCustomerFacingTitle(rawTitle) || 'Official Schedule & Clipboard';
  const rawText = hydratedDescription ?? clue.description ?? '';
  const parsed = parseCallSheetClue(title, rawText);
  const { kicker, badge } = inferClipboardThemeHeader(title, rawText);
  const detectedTimestamp = extractPrimaryClueTimestamp(
    title,
    rawText,
    clue.internal_notes
  );
  const displayHeaderTitle =
    stripRedundantClueTimestamp(parsed.headerTitle, detectedTimestamp) ||
    parsed.headerTitle;

  return (
    <div className="w-full space-y-3">
      {/* Wooden/Metal Clipboard Container */}
      <div className="w-full rounded-2xl bg-[#3d2b1f] p-2.5 border border-amber-900/50 shadow-2xl">
        {/* Metallic Clipboard Clip at Top */}
        <div className="mx-auto w-24 h-3.5 -mt-1 mb-2 rounded-t-md bg-gradient-to-b from-stone-300 to-stone-500 border border-stone-600 shadow-md flex items-center justify-center">
          <div className="w-10 h-1 rounded-full bg-stone-700/60" />
        </div>

        {/* Call Sheet Paper */}
        <div className="rounded-lg bg-[#faf7f0] text-stone-900 p-4 font-mono space-y-3 shadow-inner">
          <div className="border-b-2 border-stone-900 pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-red-700">
                {kicker}
              </div>
              <div className="text-[13px] font-black uppercase text-stone-950 mt-0.5 break-words leading-snug">
                {displayHeaderTitle}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="px-2 py-0.5 bg-red-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xs">
                {badge}
              </span>
              {detectedTimestamp && (
                <span className="px-2 py-0.5 bg-amber-200/90 border border-amber-500/60 text-stone-950 text-[10px] font-mono font-black uppercase tracking-wider rounded-xs">
                  🕒 {detectedTimestamp}
                </span>
              )}
            </div>
          </div>

          {/* Bullet Directives */}
          {parsed.directives.length > 0 && (
            <div className="space-y-1.5 text-[13px]">
              {parsed.directives.map((dir, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 py-1 border-b border-stone-200 last:border-b-0"
                >
                  <span className="font-black text-red-700 shrink-0">▪</span>
                  <span className="font-semibold text-stone-900 break-words leading-snug">
                    {dir}
                  </span>
                </div>
              ))}
            </div>
          )}

          {parsed.footerDirective && (
            <div className="text-[13px] font-black uppercase tracking-wider text-stone-800 pt-1">
              {parsed.footerDirective}
            </div>
          )}

          {/* Pinned Yellow Sticky Note at Bottom */}
          {parsed.stickyNote && (
            <div className="mt-3 -rotate-1 rounded-md bg-[#fef08a] border border-yellow-400/90 p-3.5 shadow-md text-stone-900 font-['Caveat','Bradley_Hand','Segoe_Print',cursive,serif] italic">
              <div className="text-[10px] font-mono font-black uppercase tracking-widest text-amber-900/75 not-italic mb-1">
                📌 Handwritten Sticky Note Attached:
              </div>
              <p className="text-[15px] leading-relaxed break-words">
                &ldquo;{parsed.stickyNote}&rdquo;
              </p>
              {parsed.stickyAuthor && (
                <div className="text-right text-[13px] font-bold text-stone-900 mt-1">
                  {parsed.stickyAuthor}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

