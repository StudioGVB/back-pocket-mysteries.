'use client';

import React from 'react';
import {
  ClueVerificationStamp,
  resolveStampStatus,
  VerificationStatus,
} from '@/utils/clue-verification';
import { resolveDisplayAvatarUrl } from '@/utils/avatar';

interface ClueVerificationProofCardProps {
  stamp: ClueVerificationStamp | null;
  clueFormat?: string;
  theme?: 'light' | 'dark';
  compact?: boolean;
  onReVerify?: () => void;
  isVerifying?: boolean;
}

function getStatusStyles(status: VerificationStatus, isDark: boolean) {
  switch (status) {
    case 'passed':
      return {
        wrapper: isDark
          ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-100'
          : 'bg-emerald-50/80 border-emerald-200 text-emerald-950',
        badge: isDark
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          : 'bg-emerald-600 text-white border-emerald-700',
        label: '✓ Verified Clean',
      };
    case 'healed':
      return {
        wrapper: isDark
          ? 'bg-teal-950/40 border-amber-400/40 text-emerald-100'
          : 'bg-emerald-50/70 border-amber-300 text-slate-900',
        badge: isDark
          ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
          : 'bg-amber-500 text-slate-950 border-amber-600',
        label: '⚡ Auto-Healed & Verified',
      };
    case 'unverified':
      return {
        wrapper: isDark
          ? 'bg-amber-950/35 border-amber-500/35 text-amber-100'
          : 'bg-amber-50/80 border-amber-200 text-amber-950',
        badge: isDark
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
          : 'bg-amber-100 text-amber-900 border-amber-300',
        label: '⚠️ Unverified',
      };
    case 'needs_review':
    case 'failed':
    default:
      return {
        wrapper: isDark
          ? 'bg-rose-950/40 border-rose-500/40 text-rose-100'
          : 'bg-rose-50/90 border-rose-200 text-rose-950',
        badge: isDark
          ? 'bg-rose-500/25 text-rose-200 border-rose-500/50'
          : 'bg-rose-600 text-white border-rose-700',
        label: '❌ Needs Review',
      };
  }
}

function CheckPill({
  passed,
  label,
  isDark,
  warn,
}: {
  passed?: boolean;
  label: string;
  isDark: boolean;
  warn?: boolean;
}) {
  const style = warn
    ? isDark
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
      : 'bg-amber-50 text-amber-800 border-amber-200'
    : passed
    ? isDark
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : 'bg-white text-emerald-800 border-emerald-200'
    : isDark
    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
    : 'bg-rose-100 text-rose-800 border-rose-300';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wider ${style}`}
    >
      <span>{warn ? '⚠' : passed ? '✓' : '✕'}</span>
      <span>{label}</span>
    </span>
  );
}

export function ClueVerificationProofCard({
  stamp,
  clueFormat,
  theme = 'light',
  compact = false,
  onReVerify,
  isVerifying = false,
}: ClueVerificationProofCardProps) {
  const isDark = theme === 'dark';

  if (!stamp) {
    return (
      <div
        className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
          isDark
            ? 'bg-slate-950/70 border-slate-800 text-slate-400'
            : 'bg-slate-50 border-dashed border-slate-200 text-slate-500'
        }`}
      >
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <span>🛡️</span>
          <span>Not yet verified by Per-Clue Proof Gate</span>
        </div>
        {onReVerify && (
          <button
            type="button"
            disabled={isVerifying}
            onClick={onReVerify}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {isVerifying ? '⏳ Verifying...' : '🛡️ Verify Clue'}
          </button>
        )}
      </div>
    );
  }

  const status = resolveStampStatus(stamp);
  const styles = getStatusStyles(status, isDark);
  const det = stamp.deterministicCheck;
  const photo = stamp.photoCheck;
  const audio = stamp.audioCheck;
  const text = stamp.textCheck;
  const auditTrail = stamp.auditTrail || [];

  const subCardBg = isDark
    ? 'bg-slate-950/70 border-slate-800/90'
    : 'bg-white/85 border-slate-200/80';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const bodyText = isDark ? 'text-slate-200' : 'text-slate-700';

  return (
    <div className={`rounded-2xl border p-3.5 space-y-3 ${styles.wrapper}`}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-widest ${styles.badge}`}
          >
            🛡️ {styles.label}
          </span>
          {clueFormat && (
            <span
              className={`text-[9px] font-black uppercase tracking-widest ${mutedText}`}
            >
              {clueFormat}
            </span>
          )}
          {stamp.verifiedAt && (
            <span className={`text-[9px] font-bold ${mutedText}`}>
              • {new Date(stamp.verifiedAt).toLocaleString()}
            </span>
          )}
        </div>

        {onReVerify && (
          <button
            type="button"
            disabled={isVerifying}
            onClick={onReVerify}
            className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white border border-slate-700'
                : 'bg-white hover:bg-slate-900 text-slate-700 hover:text-white border border-slate-200'
            }`}
          >
            {isVerifying ? '⏳ Auditing...' : '🛡️ Re-Verify'}
          </button>
        )}
      </div>

      {/* Layer-1 Deterministic Hard Checks */}
      {det && (
        <div className={`rounded-xl border p-2.5 space-y-1.5 ${subCardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className={`text-[9px] font-black uppercase tracking-widest ${mutedText}`}>
              ⚙️ Layer-1 Hard Checks ($0 Deterministic)
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <CheckPill passed={det.zeroTokenLeaks} label="0 Tokens" isDark={isDark} />
              <CheckPill passed={det.zeroGhostSuspects} label="0 Ghost Cast" isDark={isDark} />
              <CheckPill passed={det.victimTimelineValid} label="Victim Lifespan" isDark={isDark} />
              <CheckPill passed={det.mediaPresent} label="Media Ready" isDark={isDark} />
              {audio && (
                <CheckPill passed={det.audioVoicesDistinct} label="Distinct Voices" isDark={isDark} />
              )}
            </div>
          </div>
          {det.issues && det.issues.length > 0 && (
            <ul className="space-y-0.5 text-[10px] font-bold text-rose-500 list-disc pl-4">
              {det.issues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Side-by-Side Photo Proof Strip */}
      {photo && (
        <div className={`rounded-xl border p-2.5 space-y-2 ${subCardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className={`text-[9px] font-black uppercase tracking-widest ${mutedText}`}>
              📸 Side-by-Side Profile vs. Clue Photo Audit
              {photo.retriedCount > 0 ? ` • ⚡ Auto-Retried ${photo.retriedCount}x` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <CheckPill passed={photo.castMatch} warn={photo.unverified} label="Cast Match" isDark={isDark} />
              <CheckPill passed={photo.outfitMatch} warn={photo.unverified} label="Profile Outfit" isDark={isDark} />
              <CheckPill passed={photo.physicalMatch} warn={photo.unverified} label="Face/Hair/Traits" isDark={isDark} />
              <CheckPill
                passed={photo.settingAndActionMatch ?? photo.sceneSense}
                warn={photo.unverified}
                label="Setting & Action"
                isDark={isDark}
              />
              <CheckPill
                passed={photo.propsMatch ?? photo.sceneSense}
                warn={photo.unverified}
                label="Prompt Props"
                isDark={isDark}
              />
              <CheckPill
                passed={photo.normalcyMatch ?? photo.sceneSense}
                warn={photo.unverified}
                label="Normal Photo"
                isDark={isDark}
              />
            </div>
          </div>
          {photo.missingPromptElements && photo.missingPromptElements.length > 0 && (
            <p className="text-[10px] font-bold text-rose-500">
              Missing from prompt: {photo.missingPromptElements.join(', ')}
            </p>
          )}

          {/* Reference Profile Thumbnails */}
          {photo.referenceProfiles && photo.referenceProfiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {photo.referenceProfiles.map((ref) => {
                const resolvedPortrait = ref.portraitUrl
                  ? resolveDisplayAvatarUrl(ref.portraitUrl)
                  : null;
                return (
                  <div
                    key={ref.characterId}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border max-w-full ${
                      isDark
                        ? 'bg-slate-900 border-slate-700/80'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    {resolvedPortrait ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolvedPortrait}
                        alt={ref.guestName}
                        className="w-9 h-9 rounded-md object-cover object-top border border-white/20 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-md bg-slate-800 text-white flex items-center justify-center text-xs shrink-0">
                        🕵️
                      </div>
                    )}
                    <div className="min-w-0 leading-tight">
                      <div
                        className={`text-[10px] font-black truncate ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {ref.guestName}{' '}
                        <span className={`font-semibold ${mutedText}`}>({ref.roleTitle})</span>
                      </div>
                      {!compact && ref.outfit && (
                        <div className={`text-[9px] truncate max-w-[200px] ${mutedText}`} title={ref.outfit}>
                          👔 {ref.outfit}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {photo.summary && (
            <p className={`text-[11px] font-medium leading-snug ${bodyText}`}>
              {photo.summary}
            </p>
          )}
        </div>
      )}

      {/* Audio 8-Point Listen Audit Proof Strip */}
      {audio && (
        <div className={`rounded-xl border p-2.5 space-y-2 ${subCardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className={`text-[9px] font-black uppercase tracking-widest ${mutedText}`}>
              🎙️ 8-Point Audio Script, Voice &amp; Tone Listen Audit
              {(audio.retriedCount || 0) > 0 ? ` • ⚡ Re-Synthesized ${audio.retriedCount}x` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <CheckPill
                passed={audio.scriptFidelityMatch ?? audio.speakerIdentityMatch}
                warn={audio.unverified}
                label="Exact Script"
                isDark={isDark}
              />
              <CheckPill
                passed={audio.noStageDirectionsSpoken ?? audio.speakerIdentityMatch}
                warn={audio.unverified}
                label="0 Stage Dir"
                isDark={isDark}
              />
              <CheckPill passed={audio.genderMatch} warn={audio.unverified} label="Gender" isDark={isDark} />
              <CheckPill passed={audio.ageMatch ?? true} warn={audio.unverified} label="Age" isDark={isDark} />
              <CheckPill passed={audio.accentMatch} warn={audio.unverified} label="Accent" isDark={isDark} />
              <CheckPill
                passed={audio.toneAndEmotionMatch ?? true}
                warn={audio.unverified}
                label="Tone/Emotion"
                isDark={isDark}
              />
              <CheckPill
                passed={audio.pronunciationMatch ?? true}
                warn={audio.unverified}
                label="Pronunciation"
                isDark={isDark}
              />
              <CheckPill passed={audio.voicesDistinct !== false} warn={audio.unverified} label="Distinct Voices" isDark={isDark} />
              <CheckPill passed={audio.audioClear} warn={audio.unverified} label="MP3 Clarity" isDark={isDark} />
            </div>
          </div>

          {audio.mispronouncedWords && audio.mispronouncedWords.length > 0 && (
            <p className="text-[10px] font-bold text-rose-500">
              Mispronounced words: {audio.mispronouncedWords.join(', ')}
            </p>
          )}

          {audio.failingIssues && audio.failingIssues.length > 0 && !audio.passed && (
            <ul className="space-y-0.5 text-[10px] font-bold text-rose-500 list-disc pl-4">
              {audio.failingIssues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
          )}

          {audio.speakersVerified && audio.speakersVerified.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {audio.speakersVerified.map((sp, i) => {
                const resolvedPortrait = sp.portraitUrl
                  ? resolveDisplayAvatarUrl(sp.portraitUrl)
                  : null;
                return (
                  <div
                    key={`${sp.speaker}-${i}`}
                    className={`flex items-center gap-2 px-2 py-1 rounded-lg border ${
                      isDark
                        ? 'bg-slate-900 border-slate-700/80'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    {resolvedPortrait ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolvedPortrait}
                        alt={sp.speaker}
                        className="w-7 h-7 rounded-full object-cover object-top shrink-0"
                      />
                    ) : (
                      <span className="text-xs">🗣️</span>
                    )}
                    <div className="leading-tight">
                      <div
                        className={`text-[10px] font-black ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {sp.speaker}
                      </div>
                      <div className={`text-[9px] font-bold ${mutedText}`}>
                        {sp.gender}{sp.age ? ` • ${sp.age}` : ''} • {sp.accent} • {sp.voiceName}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {audio.summary && (
            <p className={`text-[11px] font-medium leading-snug ${bodyText}`}>
              {audio.summary}
            </p>
          )}
        </div>
      )}

      {/* Text & Plot Fact-Check Strip */}
      {text && (
        <div className={`rounded-xl border p-2.5 space-y-1.5 ${subCardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className={`text-[9px] font-black uppercase tracking-widest ${mutedText}`}>
              📝 Text Continuity, UI Format &amp; Fact-Check
              {text.healed ? ` • ⚡ Auto-Healed${text.retriedCount ? ` (${text.retriedCount}x)` : ''}` : ''}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <CheckPill passed={text.namesValid} warn={text.unverified} label="Names" isDark={isDark} />
              <CheckPill passed={text.pronounsValid} warn={text.unverified} label="Pronouns" isDark={isDark} />
              <CheckPill passed={text.physicalTraitsValid !== false} warn={text.unverified} label="Traits" isDark={isDark} />
              <CheckPill passed={text.plotAligned} warn={text.unverified} label="Timeline" isDark={isDark} />
              <CheckPill passed={text.formatStructureValid !== false} warn={text.unverified} label="UI Format" isDark={isDark} />
              <CheckPill passed={text.keyFactsCovered !== false} warn={text.unverified} label="Key Facts" isDark={isDark} />
              <CheckPill passed={text.spiceLevelValid !== false} warn={text.unverified} label="Spice Lock" isDark={isDark} />
              <CheckPill passed={text.noPrematureSpoilers !== false} warn={text.unverified} label="0 Spoilers" isDark={isDark} />
            </div>
          </div>

          {text.missingKeyFacts && text.missingKeyFacts.length > 0 && (
            <p className="text-[10px] font-bold text-rose-500">
              Missing required facts: {text.missingKeyFacts.join(', ')}
            </p>
          )}

          {text.textIssues && text.textIssues.length > 0 && !text.passed && (
            <ul className="space-y-0.5 text-[10px] font-bold text-rose-500 list-disc pl-4">
              {text.textIssues.map((iss, idx) => (
                <li key={idx}>{iss}</li>
              ))}
            </ul>
          )}

          {text.involvedCharacters && text.involvedCharacters.length > 0 && !compact && (
            <div className="flex flex-wrap items-center gap-1.5">
              {text.involvedCharacters.map((ic) => {
                const resolved = ic.portraitUrl ? resolveDisplayAvatarUrl(ic.portraitUrl) : null;
                return (
                  <span
                    key={ic.id}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                      isDark
                        ? 'bg-slate-900 text-slate-200 border-slate-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {resolved && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolved}
                        alt={ic.guestName}
                        className="w-4 h-4 rounded-full object-cover object-top"
                      />
                    )}
                    <span>{ic.guestName}</span>
                    <span className={mutedText}>({ic.roleTitle})</span>
                  </span>
                );
              })}
            </div>
          )}

          {text.summary && (
            <p className={`text-[11px] font-medium leading-snug ${bodyText}`}>
              {text.summary}
            </p>
          )}
        </div>
      )}

      {/* Expandable Before / After Audit Trail */}
      {auditTrail.length > 0 && (
        <details className="group">
          <summary
            className={`text-[10px] font-black uppercase tracking-widest cursor-pointer select-none flex items-center gap-1.5 ${mutedText} hover:opacity-80`}
          >
            <span>📜 View Before / After Audit Trail ({auditTrail.length} step{auditTrail.length === 1 ? '' : 's'})</span>
          </summary>
          <div className="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-300/40">
            {auditTrail.map((entry, idx) => (
              <div
                key={idx}
                className={`text-[10px] px-2.5 py-1.5 rounded-lg border flex flex-wrap items-start justify-between gap-2 ${subCardBg}`}
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-black uppercase tracking-wider">
                    <span
                      className={
                        entry.passed
                          ? entry.healed
                            ? 'text-amber-500'
                            : 'text-emerald-500'
                          : 'text-rose-500'
                      }
                    >
                      {entry.passed ? (entry.healed ? '⚡ Healed' : '✓ Passed') : '✕ Failed'}
                    </span>
                    <span className={mutedText}>
                      Attempt #{entry.attempt} • {entry.stage}
                    </span>
                  </div>
                  <p className={`font-medium leading-snug ${bodyText}`}>{entry.note}</p>
                </div>
                {entry.timestamp && (
                  <span className={`text-[9px] shrink-0 ${mutedText}`}>
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
