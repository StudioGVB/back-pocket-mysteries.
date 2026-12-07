'use client';

import React, { useState } from 'react';
import {
  CluePromptSpec,
  hydrateCluePromptSpec,
  resolveCluePromptSpec,
} from '@/utils/clue-prompt-spec';
import { HighlightedMysteryText } from '@/components/builder/HighlightedMysteryText';

interface CluePromptBriefPopoverProps {
  clue: {
    id?: string;
    title?: string | null;
    description?: string | null;
    format?: string | null;
    generation_prompt?: string | null;
    internal_notes?: string | null;
  };
  /** Pass characters to highlight {{Role}} pills (blueprint mode) or hydrate real friend names (hydrated mode) */
  characters?: any[];
  /** 'blueprint' keeps {{Role}} pills color-coded for Base Pack authoring; 'hydrated' shows cast friends' real names */
  mode?: 'blueprint' | 'hydrated';
  theme?: 'light' | 'dark';
  /** Optional explicit spec override (e.g. live editing inside ClueEditor) */
  specOverride?: CluePromptSpec | null;
  /** Optional callback to re-compile/upgrade this clue's prompt via Gemini */
  onRecompile?: () => void;
  isRecompiling?: boolean;
}

/**
 * ADMIN-ONLY Component:
 * Shows the clean, legible Short Prompt (Human Scene Brief) at a glance,
 * with a little `?` icon button that reveals the Full Compiled AI Prompt + structured checklist.
 * Never rendered on customer-facing `/play` or `/gift` views.
 */
export function CluePromptBriefPopover({
  clue,
  characters = [],
  mode = 'blueprint',
  theme = 'light',
  specOverride,
  onRecompile,
  isRecompiling = false,
}: CluePromptBriefPopoverProps) {
  const [showFullPrompt, setShowFullPrompt] = useState(false);
  const [copied, setCopied] = useState(false);

  const rawSpec = specOverride || resolveCluePromptSpec(clue);
  const displaySpec =
    mode === 'hydrated' && characters.length > 0
      ? hydrateCluePromptSpec(rawSpec, characters)
      : rawSpec;

  const isDark = theme === 'dark';
  const isPhoto = displaySpec.modality === 'photo';
  const isAudio = displaySpec.modality === 'audio';
  const isLegacyDerived = Boolean((rawSpec as any).isLegacyDerived && !specOverride);

  const label = isPhoto
    ? '📸 Scene Prompt'
    : isAudio
    ? '🎙️ Audio Direction'
    : '📄 Clue Brief';

  const handleCopyFullPrompt = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(displaySpec.fullAiPrompt || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`rounded-2xl border transition-all ${
        isDark
          ? 'bg-slate-950/75 border-indigo-500/25 text-slate-200'
          : 'bg-indigo-50/45 border-indigo-200/80 text-slate-800'
      }`}
    >
      {/* Top Row: Short Legible Prompt + `?` Full AI Prompt Toggle */}
      <div className="p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[9px] font-black uppercase tracking-widest ${
                isDark ? 'text-indigo-300' : 'text-indigo-600'
              }`}
            >
              {label}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                isDark
                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                  : 'bg-white text-slate-500 border border-slate-200'
              }`}
            >
              Admin Only
            </span>
            {isLegacyDerived && (
              <span
                className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                  isDark
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                Auto-Derived
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRecompile && (
              <button
                type="button"
                disabled={isRecompiling}
                onClick={(e) => {
                  e.stopPropagation();
                  onRecompile();
                }}
                title="Compile clean 2-layer Short + Full AI Prompt with Gemini"
                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-400/30'
                    : 'bg-white hover:bg-indigo-600 text-indigo-600 hover:text-white border border-indigo-200'
                }`}
              >
                {isRecompiling ? '⏳...' : '✨ Sync AI'}
              </button>
            )}

            {/* Little `?` Icon Button to inspect the Full Compiled AI Prompt */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowFullPrompt((prev) => !prev);
              }}
              aria-expanded={showFullPrompt}
              aria-label="Show full compiled AI prompt"
              title={
                showFullPrompt
                  ? 'Hide full AI prompt'
                  : 'Click to inspect the exact Full AI Prompt sent to the generator & verifier'
              }
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black border transition-all cursor-pointer ${
                showFullPrompt
                  ? isDark
                    ? 'bg-indigo-500 text-white border-indigo-400 shadow-sm'
                    : 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                  : isDark
                  ? 'bg-slate-800 hover:bg-indigo-500/40 text-indigo-200 border-indigo-400/40'
                  : 'bg-white hover:bg-indigo-100 text-indigo-600 border-indigo-300'
              }`}
            >
              ?
            </button>
          </div>
        </div>

        {/* Layer 1: Short, Plain-English Prompt */}
        <div
          className={`text-xs font-semibold leading-relaxed ${
            isDark ? 'text-slate-100' : 'text-slate-800'
          }`}
        >
          {mode === 'blueprint' && characters.length > 0 ? (
            <HighlightedMysteryText
              text={displaySpec.shortPrompt}
              characters={characters}
            />
          ) : (
            displaySpec.shortPrompt
          )}
        </div>

        {/* Compact At-a-Glance Chips (Props / Key Facts / Tone / Spice) */}
        {(displaySpec.mustHaveProps?.length ||
          displaySpec.keyFactsToInclude?.length ||
          displaySpec.overallTone ||
          displaySpec.voiceTone ||
          displaySpec.spiceCeiling) && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {displaySpec.mustHaveProps?.slice(0, 4).map((prop, i) => (
              <span
                key={`prop-${i}`}
                className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-white border-indigo-100 text-slate-600'
                }`}
              >
                🎯 {prop}
              </span>
            ))}
            {displaySpec.keyFactsToInclude?.slice(0, 4).map((fact, i) => (
              <span
                key={`fact-${i}`}
                className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                  isDark
                    ? 'bg-amber-950/50 border-amber-500/30 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                📌 {fact}
              </span>
            ))}
            {(displaySpec.overallTone || displaySpec.voiceTone) && (
              <span
                className={`px-2 py-0.5 rounded-md text-[9px] font-bold border ${
                  isDark
                    ? 'bg-purple-950/60 border-purple-500/30 text-purple-200'
                    : 'bg-purple-50 border-purple-200 text-purple-700'
                }`}
              >
                🎭 {displaySpec.overallTone || displaySpec.voiceTone}
              </span>
            )}
            {displaySpec.spiceCeiling && (
              <span
                className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                🌶️ {displaySpec.spiceCeiling}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Expandable `?` Drawer: Layer 2 Full Compiled AI Prompt + Verification Checklist */}
      {showFullPrompt && (
        <div
          className={`border-t px-3 py-3 space-y-2.5 rounded-b-2xl ${
            isDark
              ? 'border-indigo-500/25 bg-slate-900/95'
              : 'border-indigo-200/80 bg-white/95'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[9px] font-black uppercase tracking-widest ${
                isDark ? 'text-emerald-300' : 'text-indigo-700'
              }`}
            >
              🤖 Full Compiled AI Prompt ({mode === 'hydrated' ? 'Hydrated for Cast' : 'Base Pack Blueprint'})
            </span>
            <button
              type="button"
              onClick={handleCopyFullPrompt}
              className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>

          {/* Structured Checklist Grid */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px] p-2 rounded-xl border ${
              isDark
                ? 'bg-slate-950/80 border-slate-800 text-slate-300'
                : 'bg-slate-50 border-slate-200/80 text-slate-700'
            }`}
          >
            <div>
              <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                {isAudio ? 'Speakers Locked' : 'Cast Locked'}
              </span>
              <span className="font-bold">
                {displaySpec.castRoles.length > 0
                  ? displaySpec.castRoles.join(', ')
                  : isPhoto
                  ? 'No People — Prop / Environment Only'
                  : 'Inferred from script'}
              </span>
            </div>

            {isPhoto && displaySpec.setting && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Setting
                </span>
                <span className="font-bold">{displaySpec.setting}</span>
              </div>
            )}

            {isPhoto && displaySpec.actionEmotion && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Action & Emotion
                </span>
                <span className="font-bold">{displaySpec.actionEmotion}</span>
              </div>
            )}

            {isPhoto && displaySpec.cameraStyle && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Camera Style
                </span>
                <span className="font-bold">{displaySpec.cameraStyle}</span>
              </div>
            )}

            {isAudio && displaySpec.recordingType && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Recording Format
                </span>
                <span className="font-bold">{displaySpec.recordingType}</span>
              </div>
            )}

            {isAudio && displaySpec.overallTone && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Tone & Pacing
                </span>
                <span className="font-bold">{displaySpec.overallTone}</span>
              </div>
            )}

            {!isPhoto && !isAudio && displaySpec.textFormat && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  UI Renderer Format
                </span>
                <span className="font-bold uppercase">{displaySpec.textFormat.replace(/_/g, ' ')}</span>
              </div>
            )}

            {!isPhoto && !isAudio && displaySpec.voiceTone && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  In-World Voice & Tone
                </span>
                <span className="font-bold">{displaySpec.voiceTone}</span>
              </div>
            )}

            {!isPhoto && !isAudio && displaySpec.spiceCeiling && (
              <div>
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Spice Ceiling
                </span>
                <span className="font-bold uppercase">{displaySpec.spiceCeiling}</span>
              </div>
            )}

            {!isPhoto && !isAudio && displaySpec.mustAvoidSpoilers && displaySpec.mustAvoidSpoilers.length > 0 && (
              <div className="sm:col-span-2">
                <span className="font-black uppercase tracking-wider text-[8px] opacity-60 block">
                  Spoiler & Timeline Guardrails
                </span>
                <span className="font-bold">{displaySpec.mustAvoidSpoilers.join(' • ')}</span>
              </div>
            )}
          </div>

          {/* Line-by-Line Audio Acting Directions */}
          {isAudio && displaySpec.lineDirections && displaySpec.lineDirections.length > 0 && (
            <div className="space-y-1">
              <div className="text-[8px] font-black uppercase tracking-widest opacity-60">
                Line-by-Line Vocal Acting Map
              </div>
              <div className="space-y-1">
                {displaySpec.lineDirections.map((ld, i) => (
                  <div
                    key={i}
                    className={`flex flex-wrap items-center gap-1.5 text-[10px] px-2 py-1 rounded-lg border ${
                      isDark
                        ? 'bg-slate-950/70 border-slate-800 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="font-black text-indigo-400">#{i + 1}</span>
                    <span className="font-bold">{ld.speaker}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                        isDark
                          ? 'bg-purple-500/20 text-purple-200'
                          : 'bg-purple-100 text-purple-700'
                      }`}
                    >
                      {ld.emotion}
                    </span>
                    {ld.pauseAfterMs && (
                      <span className="text-[9px] opacity-60 ml-auto">
                        pause {ld.pauseAfterMs}ms
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Raw Exact Machine Prompt Text */}
          <pre
            className={`text-[10px] leading-relaxed font-mono whitespace-pre-wrap break-words p-2.5 rounded-xl border max-h-64 overflow-y-auto ${
              isDark
                ? 'bg-black/60 border-slate-800 text-slate-300'
                : 'bg-slate-900 border-slate-800 text-slate-100'
            }`}
          >
            {displaySpec.fullAiPrompt}
          </pre>
        </div>
      )}
    </div>
  );
}
