'use client';

import React, { useMemo } from 'react';
import {
  extractPrimaryClueTimestamp,
  parseSocialClue,
  stripCustomerFacingTitle,
  stripRedundantClueTimestamp,
} from '@/utils/clue-format';
import { buildCharacterAvatarIndex } from '@/utils/clue-speaker-avatar';
import { ClueViewProps } from './ChatClueView';

export function SocialClueView({
  clue,
  hydratedTitle,
  hydratedDescription,
  characters = [],
}: ClueViewProps) {
  const rawTitle = hydratedTitle || clue.title || 'Social Media Post';
  const title = stripCustomerFacingTitle(rawTitle) || 'Social Media Post';
  const rawText = hydratedDescription ?? clue.description ?? '';
  const parsed = parseSocialClue(title, rawText);
  const detectedTimestamp =
    extractPrimaryClueTimestamp(title, rawText, clue.internal_notes) ||
    parsed.draftTime;
  const displayTitle =
    stripRedundantClueTimestamp(title, detectedTimestamp) || title;
  const displayDraftTime = parsed.draftTime
    ? stripRedundantClueTimestamp(parsed.draftTime, detectedTimestamp)
    : '';

  const lookupAvatar = useMemo(
    () => buildCharacterAvatarIndex(characters),
    [characters]
  );

  // Only match a character portrait when the clue explicitly names a cast member (never spoil anonymous accounts)
  const matchedAvatar = useMemo(() => {
    const cleanHandle = parsed.handle.replace(/^@/, '').trim();
    const isAnonymous =
      !cleanHandle || /anonymous|unknown|secret|burner|fanpage/i.test(cleanHandle);

    if (!isAnonymous) {
      const direct = lookupAvatar(cleanHandle.replace(/[._-]+/g, ' '));
      if (direct.photoUrl) return direct;
      const firstChunk = cleanHandle.split(/[._-]+/)[0];
      if (firstChunk && firstChunk.length >= 3) {
        const chunkMatch = lookupAvatar(firstChunk);
        if (chunkMatch.photoUrl) return chunkMatch;
      }
    }

    // Also check if the title explicitly starts with "<Name>'s ..." (e.g. "Chloe's Instagram Draft")
    const possessiveMatch = displayTitle.match(/^([A-Za-z][A-Za-z\s'-]{1,24}?)(?:'s|’s)\b/);
    if (possessiveMatch && !/anonymous|unknown|secret|burner/i.test(possessiveMatch[1])) {
      const ownerMatch = lookupAvatar(possessiveMatch[1].trim());
      if (ownerMatch.photoUrl) return ownerMatch;
    }

    return null;
  }, [parsed.handle, displayTitle, lookupAvatar]);

  const isFanpage = /fanpage|fan\s+page|stan\s+account/i.test(`${title} ${rawText}`);

  return (
    <div className="w-full space-y-3">
      {/* Instagram / TikTok Dark-Mode App Container */}
      <div className="w-full rounded-2xl overflow-hidden bg-[#0b0d14] border border-slate-800/90 shadow-2xl font-sans text-slate-100">
        {/* Top App Bar */}
        <div className="bg-gradient-to-r from-slate-900 via-[#131124] to-slate-900 border-b border-slate-800/80 px-4 py-3 flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 shrink-0">
              <div className="w-full h-full rounded-full bg-slate-950 overflow-hidden flex items-center justify-center text-[11px] font-black text-white">
                {matchedAvatar?.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={matchedAvatar.photoUrl}
                    alt={parsed.isDraft ? displayTitle : parsed.handle}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  parsed.handle.replace(/^@/, '').slice(0, 2).toUpperCase() || 'IG'
                )}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-black text-white leading-snug line-clamp-2">
                {parsed.isDraft ? displayTitle : parsed.handle}
              </div>
              <div className="text-[11px] font-medium text-pink-400 truncate mt-0.5">
                {parsed.isDraft
                  ? `Saved Draft${displayDraftTime ? ` • ${displayDraftTime}` : ''}`
                  : isFanpage
                  ? 'Fanpage Account'
                  : 'Social Profile'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            {detectedTimestamp && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] font-mono font-black uppercase tracking-wider text-amber-300">
                🕒 {detectedTimestamp}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                parsed.isDraft
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'bg-pink-500/15 text-pink-300 border border-pink-500/30'
              }`}
            >
              {parsed.isDraft ? 'DRAFT' : 'POST'}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Profile Stats Bar (Posts / Followers / Following) */}
          {parsed.stats && parsed.stats.length > 0 && (
            <div className="grid grid-cols-3 gap-2 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
              {parsed.stats.map((st, idx) => {
                const parts = st.split(/\s+/);
                const num = parts[0] || '';
                const label = parts.slice(1).join(' ') || '';
                return (
                  <div key={idx} className="flex flex-col">
                    <span className="text-[13px] font-black text-white">{num}</span>
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Profile Bio */}
          {parsed.bio && (
            <div className="px-3 py-2 rounded-xl bg-slate-900/50 border border-slate-800/70 text-[13px] text-slate-200 leading-relaxed break-words">
              {parsed.bio}
            </div>
          )}

          {/* Main Draft Caption */}
          {parsed.mainCaption && (
            <div className="p-3.5 rounded-xl bg-gradient-to-br from-slate-900 to-[#131626] border border-slate-800 text-[13px] font-medium text-white leading-relaxed whitespace-pre-line break-words shadow-inner">
              {parsed.mainCaption}
            </div>
          )}

          {/* Hashtag Pills */}
          {parsed.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {parsed.tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-pink-500/10 border border-pink-500/25 text-[11px] font-bold text-pink-300"
                >
                  {tag.startsWith('#') ? tag : `#${tag}`}
                </span>
              ))}
            </div>
          )}

          {/* Location & Audio Metadata Pills */}
          {(parsed.location || parsed.audioSelected) && (
            <div className="space-y-1.5 pt-1 border-t border-slate-800/80 text-xs">
              {parsed.location && (
                <div className="flex items-center gap-2 text-slate-300">
                  <span className="text-rose-400 shrink-0">📍</span>
                  <span className="break-words">{parsed.location}</span>
                </div>
              )}
              {parsed.audioSelected && (
                <div className="flex items-center gap-2 text-cyan-300 font-medium">
                  <span className="shrink-0">🎵</span>
                  <span className="break-words">Audio: {parsed.audioSelected}</span>
                </div>
              )}
            </div>
          )}

          {/* Post Grid Captions (2-column feed cards) */}
          {parsed.captions.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Recent Post Captions
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {parsed.captions.map((cap, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-200 leading-relaxed break-words"
                  >
                    {cap}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
