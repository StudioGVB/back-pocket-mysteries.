'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ClueViewProps } from './ChatClueView';
import {
  extractPrimaryClueTimestamp,
  stripCustomerFacingTitle,
  stripRedundantClueTimestamp,
} from '@/utils/clue-format';
import { parseAudioTranscript, VoiceRegion } from '@/lib/voices';
import { generateAudioClueAction } from '@/app/actions/audio-generator';
import { buildCharacterAvatarIndex } from '@/utils/clue-speaker-avatar';

const WAVEFORM_BARS = [
  24, 48, 72, 36, 60, 88, 52, 30, 68, 95, 76, 42, 58, 84, 46, 32, 64, 90, 54,
  38, 70, 50, 28, 62, 80, 44, 34, 56,
];

export function AudioClueView({
  clue,
  hydratedTitle,
  hydratedDescription,
  characters = [],
  compact = false,
  showImage = true,
}: ClueViewProps) {
  const rawTitle = hydratedTitle || clue.title || 'Intercepted Voice Note';
  const title = stripCustomerFacingTitle(rawTitle) || rawTitle;
  const rawTranscript = (hydratedDescription ?? clue.description ?? '').trim();

  // Strip internal "Context: ..." or "Recording Duration: ..." lines and clean "J [Jeremy]:" -> "Jeremy:" for customer display
  const transcript = rawTranscript
    .split('\n')
    .filter(
      (line) =>
        !/^(?:Context|Recording Duration|Duration|Header):\s*/i.test(line.trim())
    )
    .map((line) =>
      line.replace(/^[A-Za-z0-9]{1,3}\s*\[([^\]]+)\]\s*:/, '$1:')
    )
    .join('\n')
    .trim();

  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(
    clue.audio_url || null
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const pendingAutoPlayRef = useRef(false);

  useEffect(() => {
    setLocalAudioUrl(clue.audio_url || null);
  }, [clue.audio_url]);

  const hasAudio = Boolean(localAudioUrl);

  // Detect named characters/guests speaking in the transcript (never expose internal ElevenLabs voice actor names)
  const parsedSpeakers = useMemo(() => {
    const region: VoiceRegion = (clue.voice_region as VoiceRegion) || 'en-AU';
    const lines = parseAudioTranscript(rawTranscript, {
      voiceRegion: region,
      title: rawTitle,
      internalNotes: clue.internal_notes,
      characters,
    });
    const unique = new Map<string, { speaker: string }>();
    for (const line of lines) {
      const speakerLabel = (
        line.displaySpeaker ||
        line.speaker ||
        line.rawSpeaker ||
        ''
      ).trim();
      const key = speakerLabel.toLowerCase();
      // Only show real character/guest names on customer-facing UI (skip generic Speaker 1/2/3 or Narrator)
      const isGenericPlaceholder =
        !speakerLabel ||
        /^speaker\s*\d*$/i.test(speakerLabel) ||
        /^narrator$/i.test(speakerLabel) ||
        /^unknown/i.test(speakerLabel) ||
        /^voice\s*\d*$/i.test(speakerLabel);

      if (!isGenericPlaceholder && !unique.has(key)) {
        unique.set(key, { speaker: speakerLabel });
      }
    }
    return Array.from(unique.values());
  }, [rawTranscript, rawTitle, clue.voice_region, clue.internal_notes, characters]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const instanceIdRef = useRef<string>(
    `audio-${clue.id || 'clue'}-${Math.random().toString(36).slice(2, 8)}`
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [eqTick, setEqTick] = useState(0);

  // Keep transcript drawer open by default when not in compact mode or when no audio is cached yet
  const [showTranscript, setShowTranscript] = useState<boolean>(
    !hasAudio || !compact
  );

  // Pause this audio player whenever another voice note starts or user navigates clues/tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOtherPlay = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string }>).detail;
      if (detail?.id && detail.id === instanceIdRef.current) return;
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    const handlePauseAll = () => {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener('bpm-audio-play', handleOtherPlay);
    window.addEventListener('bpm-audio-pause-all', handlePauseAll);
    return () => {
      window.removeEventListener('bpm-audio-play', handleOtherPlay);
      window.removeEventListener('bpm-audio-pause-all', handlePauseAll);
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, localAudioUrl]);

  const durationMatch =
    rawTranscript.match(/Recording Duration:\s*(\d+(?:\.\d+)?)\s*s/i) ||
    rawTranscript.match(/Duration:\s*(\d+(?:\.\d+)?)\s*s/i);
  const fallbackSeconds = durationMatch
    ? Math.max(1, Math.round(parseFloat(durationMatch[1])))
    : 32;

  const totalSeconds =
    audioDuration && Number.isFinite(audioDuration) && audioDuration > 0
      ? Math.max(1, Math.round(audioDuration))
      : fallbackSeconds;

  // Reset playback state when localAudioUrl changes, or auto-play if newly generated from Play click
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setAudioDuration(0);

    if (localAudioUrl && pendingAutoPlayRef.current) {
      pendingAutoPlayRef.current = false;
      const timer = setTimeout(() => {
        const el = audioRef.current;
        if (el) {
          el.playbackRate = playbackRate;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('bpm-audio-play', {
                detail: { id: instanceIdRef.current },
              })
            );
          }
          el.play()
            .then(() => setIsPlaying(true))
            .catch((err) => {
              console.error('Auto-play after generation failed:', err);
              setIsPlaying(false);
            });
        }
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [localAudioUrl, playbackRate]);

  // Animate CSS waveform equalizer bars while playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setEqTick((prev) => (prev + 1) % 100);
    }, 180);
    return () => clearInterval(interval);
  }, [isPlaying]);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setGenError(null);

    if (isGenerating) return;

    // If audio is already available, play or pause immediately
    if (localAudioUrl && audioRef.current) {
      const el = audioRef.current;
      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
        return;
      } else {
        try {
          el.playbackRate = playbackRate;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('bpm-audio-play', {
                detail: { id: instanceIdRef.current },
              })
            );
          }
          await el.play();
          setIsPlaying(true);
          return;
        } catch (err) {
          console.warn('Cached audio playback failed, regenerating audio...', err);
          setIsPlaying(false);
          // Fall through to regenerate audio on the fly if the existing URL failed to load
        }
      }
    }

    // If no audio_url has been generated yet (or cached URL failed), synthesize it on the fly and play immediately!
    if (!clue.id || !clue.mystery_id || !rawTranscript) {
      setGenError('No transcript available to synthesize.');
      return;
    }

    setIsGenerating(true);
    try {
      const res = await generateAudioClueAction({
        clueId: clue.id,
        mysteryId: clue.mystery_id,
        transcript: rawTranscript,
        voiceRegion: (clue.voice_region as VoiceRegion) || undefined,
        title: rawTitle,
      });

      if (res.success && res.audioUrl) {
        pendingAutoPlayRef.current = true;
        setLocalAudioUrl(res.audioUrl);
      } else {
        setGenError(res.error || 'Could not generate audio.');
      }
    } catch (err: any) {
      setGenError(err?.message || 'Error synthesizing audio.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRewind5s = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !hasAudio) return;
    const nextTime = Math.max(0, el.currentTime - 5);
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleCycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPlaybackRate((prev) => (prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1));
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !hasAudio) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickRatio = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / rect.width)
    );
    const targetDuration =
      el.duration && Number.isFinite(el.duration) ? el.duration : totalSeconds;
    const newTime = clickRatio * targetDuration;
    el.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleSeekBarIndex = (barIndex: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el || !hasAudio) {
      void togglePlay(e);
      return;
    }
    const ratio = Math.max(
      0,
      Math.min(1, barIndex / Math.max(1, WAVEFORM_BARS.length - 1))
    );
    const targetDuration =
      el.duration && Number.isFinite(el.duration) ? el.duration : totalSeconds;
    const newTime = ratio * targetDuration;
    el.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const effectiveDuration =
    audioDuration && Number.isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : totalSeconds;
  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, (currentTime / effectiveDuration) * 100)
      : 0;

  const formatTime = (secs: number) => {
    const safeSecs = Math.max(0, Math.floor(secs));
    const mins = Math.floor(safeSecs / 60);
    const rem = safeSecs % 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const detectedTimestamp = useMemo(
    () => extractPrimaryClueTimestamp(rawTitle, rawTranscript, clue.internal_notes),
    [rawTitle, rawTranscript, clue.internal_notes]
  );
  const displayTitle = useMemo(
    () => stripRedundantClueTimestamp(title, detectedTimestamp) || title,
    [title, detectedTimestamp]
  );

  const structuredDialogueLines = useMemo(() => {
    const toneStyleMap: Record<string, { label: string; badgeClass: string }> = {
      whispers: {
        label: '🤫 WHISPERS',
        badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
      },
      whispering: {
        label: '🤫 WHISPERS',
        badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
      },
      angry: {
        label: '😡 ANGRY',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
      },
      furious: {
        label: '😡 FURIOUS',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
      },
      shouting: {
        label: '📢 SHOUTING',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
      },
      laughs: {
        label: '😂 LAUGHS',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      },
      laughing: {
        label: '😂 LAUGHS',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      },
      sarcastic: {
        label: '😒 SARCASTIC',
        badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-400/30',
      },
      annoyed: {
        label: '😤 ANNOYED',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      },
      panicked: {
        label: '😰 PANICKED',
        badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/30',
      },
      nervous: {
        label: '😰 NERVOUS',
        badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/30',
      },
      crying: {
        label: '😢 CRYING',
        badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
      },
    };

    const rawLines = (transcript || rawTranscript || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    return rawLines.map((line) => {
      // Stage direction line like "[Heavy metallic thud on timber deck]"
      if (/^\[[^\]]+\]$/.test(line)) {
        return {
          type: 'stage' as const,
          text: line.replace(/^\[|\]$/g, '').trim(),
        };
      }

      const speakerMatch = line.match(/^([^:]{2,42}):\s*(.+)$/);
      if (!speakerMatch) {
        return {
          type: 'plain' as const,
          text: line,
        };
      }

      const speaker = speakerMatch[1].trim();
      let content = speakerMatch[2].trim().replace(/^["“]|["”]$/g, '').trim();

      let toneBadge: { label: string; badgeClass: string } | null = null;
      const toneMatch = content.match(/^\[([a-zA-Z\s_-]{2,20})\]\s*(.*)$/);
      if (toneMatch) {
        const rawTone = toneMatch[1].trim().toLowerCase();
        content = toneMatch[2].trim();
        toneBadge = toneStyleMap[rawTone] || {
          label: `🎭 ${rawTone.toUpperCase()}`,
          badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
        };
      }

      return {
        type: 'dialogue' as const,
        speaker,
        toneBadge,
        text: content,
      };
    });
  }, [transcript, rawTranscript]);

  const lookupSpeakerAvatar = useMemo(
    () => buildCharacterAvatarIndex(characters),
    [characters]
  );

  const speakerOrderMap = useMemo(() => {
    const order = new Map<string, number>();
    for (const row of structuredDialogueLines) {
      if (row.type === 'dialogue') {
        const key = row.speaker.trim().toLowerCase();
        if (key && !order.has(key)) {
          order.set(key, order.size);
        }
      }
    }
    return order;
  }, [structuredDialogueLines]);

  const speakerAccents = [
    {
      ring: 'border-blue-400/60',
      fallbackBg: 'bg-blue-600/30 text-blue-200',
      nameText: 'text-blue-300',
      bubble: 'bg-slate-900/95 border-slate-700/80',
    },
    {
      ring: 'border-pink-400/60',
      fallbackBg: 'bg-pink-600/30 text-pink-200',
      nameText: 'text-pink-300',
      bubble: 'bg-indigo-950/70 border-indigo-500/35',
    },
    {
      ring: 'border-emerald-400/60',
      fallbackBg: 'bg-emerald-600/30 text-emerald-200',
      nameText: 'text-emerald-300',
      bubble: 'bg-emerald-950/40 border-emerald-500/30',
    },
    {
      ring: 'border-amber-400/60',
      fallbackBg: 'bg-amber-600/30 text-amber-200',
      nameText: 'text-amber-300',
      bubble: 'bg-amber-950/40 border-amber-500/30',
    },
  ];

  return (
    <div className="w-full rounded-2xl overflow-hidden bg-[#0c1220] border border-slate-800 shadow-xl text-slate-100 font-sans">
      {localAudioUrl && (
        <audio
          ref={audioRef}
          src={localAudioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (dur && Number.isFinite(dur)) {
              setAudioDuration(dur);
            }
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Voice Memo Player & Transcript Card */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-widest text-blue-400 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPlaying
                    ? 'bg-emerald-400 animate-ping'
                    : isGenerating
                    ? 'bg-amber-400 animate-ping'
                    : hasAudio
                    ? 'bg-emerald-400'
                    : 'bg-blue-400'
                }`}
              />
              <span>
                {isGenerating
                  ? 'LOADING AUDIO RECORDING...'
                  : isPlaying
                  ? 'AUDIO EXHIBIT • PLAYING...'
                  : hasAudio
                  ? 'AUDIO EXHIBIT • READY TO PLAY'
                  : 'AUDIO EXHIBIT • TAP PLAY'}
              </span>
            </div>
            <div className="text-[13px] font-black text-white leading-snug line-clamp-2 mt-0.5">
              {displayTitle}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {detectedTimestamp && (
              <span className="px-2 py-1 rounded-lg bg-amber-400/15 border border-amber-400/35 text-[10px] font-mono font-black text-amber-300 uppercase tracking-wider">
                🕒 {detectedTimestamp}
              </span>
            )}
            <span className="text-[11px] font-mono font-bold text-slate-300 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
              {formatTime(currentTime)} / {formatTime(totalSeconds)}
            </span>
          </div>
        </div>

        {/* Character / Guest Names Only (never show internal voice model names) */}
        {parsedSpeakers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 mr-0.5">
              {parsedSpeakers.length > 1 ? 'Speakers:' : 'Speaker:'}
            </span>
            {parsedSpeakers.map((sp, idx) => {
              const av = lookupSpeakerAvatar(sp.speaker);
              return (
                <span
                  key={`${sp.speaker}-${idx}`}
                  className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-800 text-[10px] font-bold text-slate-200"
                >
                  {av.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={av.photoUrl}
                      alt={sp.speaker}
                      className="w-4 h-4 rounded-full object-cover object-top border border-slate-700 shrink-0"
                    />
                  ) : (
                    <span className="text-blue-400 pl-1">🎙️</span>
                  )}
                  <span>{sp.speaker}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Sleek HTML5 Audio Player Widget - Always visible so user can always click Play */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={isGenerating}
              aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
              className="w-10 h-10 rounded-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-blue-600/30 transition-all shrink-0 cursor-pointer"
            >
              {isGenerating ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : isPlaying ? (
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4 fill-current ml-0.5"
                  viewBox="0 0 24 24"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            {/* Animated CSS Waveform Equalizer + Per-Bar Click-to-Scrub */}
            <div
              onClick={hasAudio ? handleSeek : togglePlay}
              className="flex-grow flex items-center gap-1 h-9 cursor-pointer select-none"
              title={
                hasAudio
                  ? 'Tap any bar on the waveform to scrub/rewind audio'
                  : 'Click to play audio'
              }
            >
              {WAVEFORM_BARS.map((height, i) => {
                const barPct = (i / WAVEFORM_BARS.length) * 100;
                const isPlayed = barPct <= progressPct;
                const activeHeight = isPlaying
                  ? Math.max(
                      18,
                      ((height + i * 19 + eqTick * 29) % 85) + 15
                    )
                  : height;

                return (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => handleSeekBarIndex(i, e)}
                    aria-label={`Seek to ${Math.round(barPct)}%`}
                    className="flex-grow h-full flex items-center group cursor-pointer focus:outline-none"
                  >
                    <span
                      className="w-full rounded-full transition-all duration-150 group-hover:scale-y-110 group-hover:bg-cyan-400"
                      style={{
                        height: `${activeHeight}%`,
                        backgroundColor: isPlayed
                          ? '#3b82f6'
                          : isPlaying
                          ? 'rgba(96, 165, 250, 0.45)'
                          : 'rgba(148, 163, 184, 0.28)',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Linear Progress Scrubber Bar */}
          <div
            onClick={hasAudio ? handleSeek : togglePlay}
            className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden cursor-pointer relative"
          >
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Quick Rewind & Playback Speed Controls */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleRewind5s}
              disabled={!hasAudio || currentTime <= 0}
              aria-label="Rewind 5 seconds"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700/80 text-[10px] font-mono font-bold text-slate-200 transition-colors cursor-pointer"
            >
              <span>↺</span>
              <span>5s</span>
            </button>

            <button
              type="button"
              onClick={handleCycleSpeed}
              aria-label={`Playback speed ${playbackRate}x`}
              title="Tap to change playback speed (1× / 1.25× / 1.5×)"
              className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-black transition-colors cursor-pointer ${
                playbackRate !== 1
                  ? 'bg-blue-500/20 border-blue-400/50 text-blue-300'
                  : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700/80 text-slate-300'
              }`}
            >
              {playbackRate}×
            </button>
          </div>

          {genError && (
            <div className="text-[11px] font-semibold text-rose-400 pt-1">
              ⚠️ {genError}
            </div>
          )}
        </div>

        {/* Collapsible "Read Transcript" Drawer styled as a Message Thread with Character Photos */}
        <div className="border-t border-slate-800/80 pt-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowTranscript((prev) => !prev);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 text-[11px] font-black uppercase tracking-widest text-slate-300 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span>📝</span>
              <span>Read Transcript</span>
            </span>
            <span className="text-blue-400 text-[10px]">
              {showTranscript ? '▲ Hide' : '▼ Expand'}
            </span>
          </button>

          {showTranscript && (
            <div className="mt-2.5 p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 space-y-3 animate-in fade-in duration-200">
              {structuredDialogueLines.length === 0 ? (
                <div className="text-xs text-slate-400 italic">
                  No audio transcript available.
                </div>
              ) : (
                structuredDialogueLines.map((row, idx) => {
                  if (row.type === 'stage') {
                    return (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] font-mono font-bold text-amber-300 flex items-center justify-center gap-1.5 text-center"
                      >
                        <span>🔊</span>
                        <span>{row.text}</span>
                      </div>
                    );
                  }
                  if (row.type === 'plain') {
                    return (
                      <p
                        key={idx}
                        className="text-xs font-medium text-slate-200 leading-relaxed"
                      >
                        {row.text}
                      </p>
                    );
                  }

                  const speakerKey = row.speaker.trim().toLowerCase();
                  const speakerIdx = speakerOrderMap.get(speakerKey) ?? 0;
                  const isMultiSpeaker = speakerOrderMap.size >= 2;
                  const isRightSide = isMultiSpeaker && speakerIdx % 2 === 1;
                  const accent = speakerAccents[speakerIdx % speakerAccents.length];
                  const avatarInfo = lookupSpeakerAvatar(row.speaker);

                  return (
                    <div
                      key={idx}
                      className={`flex items-end gap-2.5 ${
                        isRightSide ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      {/* Character Portrait Avatar */}
                      <div
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 ${accent.ring} bg-slate-900 shrink-0 shadow-md flex items-center justify-center`}
                        title={row.speaker}
                      >
                        {avatarInfo.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={avatarInfo.photoUrl}
                            alt={row.speaker}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span
                            className={`w-full h-full flex items-center justify-center text-[11px] font-black tracking-tight ${accent.fallbackBg}`}
                          >
                            {avatarInfo.initials}
                          </span>
                        )}
                      </div>

                      {/* Message Bubble */}
                      <div
                        className={`flex flex-col max-w-[85%] min-w-0 ${
                          isRightSide ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`flex flex-wrap items-center gap-1.5 mb-1 px-1 ${
                            isRightSide ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <span
                            className={`text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${accent.nameText}`}
                          >
                            <span>🎙️</span>
                            <span>{row.speaker}</span>
                          </span>
                          {row.toneBadge && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${row.toneBadge.badgeClass}`}
                            >
                              {row.toneBadge.label}
                            </span>
                          )}
                        </div>
                        <div
                          className={`rounded-2xl border px-3.5 py-2.5 shadow-sm ${
                            isRightSide ? 'rounded-br-sm' : 'rounded-bl-sm'
                          } ${accent.bubble}`}
                        >
                          <p className="text-[13px] font-medium text-slate-100 leading-relaxed">
                            &ldquo;{row.text}&rdquo;
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
