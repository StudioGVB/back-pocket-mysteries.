'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { GuestModal } from '@/components/account/GuestModal';
import { sendGuestInvitation, createShareableInviteLink, cancelInvitation, removeGuestConnection } from '@/app/actions/guest-invitations';
import { saveGuestAction, updateGuestAction, removeGuestAction, archiveGuestAction, unarchiveGuestAction, checkGuestUsageAction } from '@/app/actions/guests';
import { buildAvatarUrl, extractAccentFromAvatarUrl, resolveDisplayAvatarUrl } from '@/utils/avatar';
import { isGuestArchived, type GuestMysteryUsage } from '@/utils/guest-archive';

interface ManualGuest {
  id: string;
  name: string;
  gender?: string | null;
  accent?: string | null;
  avatar_url?: string | null;
  ethnicity?: string | null;
  traits?: string[] | null;
  bio?: string | null;
  archived_at?: string | null;
}

interface LinkedGuest {
  id: string;
  connectionId: string;
  guestUserId: string;
  name: string;
  isLinked: true;
  profile?: {
    bio?: string | null;
    location?: string | null;
    pronouns?: string | null;
    avatar_config?: any;
    dietary_needs?: string[] | null;
    character_preferences?: string[] | null;
  } | null;
}

interface PendingInvite {
  id: string;
  invite_email: string;
  invite_token?: string | null;
  personal_note?: string | null;
  created_at: string;
  expires_at: string;
  manual_guest_id?: string | null;
}

interface GuestsClientProps {
  initialGuests: ManualGuest[];
  linkedGuests: LinkedGuest[];
  pendingInvites: PendingInvite[];
  initialArchivedGuestIds?: string[];
  initialGuestUsageMap?: Record<string, GuestMysteryUsage[]>;
  locale: string;
}

function Countdown({ expiresAt }: { expiresAt: string }) {
  const [timeLeft, setTimeLeft] = useState(() => Math.max(0, new Date(expiresAt).getTime() - Date.now()));
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    }, 60000);
    return () => clearInterval(interval);
  }, [expiresAt]);
  
  const d = Math.floor(timeLeft / (1000 * 60 * 60 * 24));
  const h = Math.floor((timeLeft / (1000 * 60 * 60)) % 24);
  const m = Math.floor((timeLeft / 1000 / 60) % 60);
  return <span className="font-mono">{d}d {h}h {m}m</span>;
}

const HAIR_HEX_LABEL_MAP: Record<string, string> = {
  '282828': 'Black',
  '4a3123': 'Dark Brown',
  'a0785a': 'Light Brown',
  'a55728': 'Auburn',
  'c2a67e': 'Ash Blonde',
  'e8b07d': 'Strawberry Blonde',
  'd6b370': 'Golden Blonde',
  'f4f0e6': 'White Blonde',
  'd95319': 'Orange Red',
  'ca4444': 'Cherry Red',
  'e8e1e1': 'Silver / White',
  'f59797': 'Pastel Pink',
  'e84393': 'Hot Pink',
  '4b0082': 'Indigo',
  '00a8ff': 'Bright Blue',
  '00b894': 'Mint Green',
};

function extractGuestAppearanceSummary(avatarUrl?: string | null, eyeColorFallback?: string | null): string | null {
  if (!avatarUrl || avatarUrl.startsWith('data:')) return null;
  try {
    const parsed = new URL(avatarUrl);
    const p = parsed.searchParams;
    const hairHex = (p.get('hairColor') || '').replace('#', '').toLowerCase();
    const hairColorLabel = HAIR_HEX_LABEL_MAP[hairHex] || '';
    const hairLength = p.get('hairLength') || '';
    const hairTexture = p.get('hairTexture') || '';
    const eyeColor = p.get('eyeColor') || eyeColorFallback || '';

    const parts: string[] = [];
    if (hairLength === 'Bald') {
      parts.push('Bald');
    } else if (hairColorLabel) {
      const texPart =
        hairTexture && hairTexture !== 'Straight' ? ` ${hairTexture}` : '';
      parts.push(`${hairColorLabel}${texPart} Hair`);
    }
    if (eyeColor) {
      parts.push(`${eyeColor} Eyes`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  } catch {
    return null;
  }
}

function GuestCard({ guest, locale, onRemove, onEdit, onShare, onRegenerateAvatar, pendingInvite, onCancelInvite, isGenerating }: { guest: ManualGuest; locale: string; onRemove?: () => void; onEdit?: () => void; onShare?: () => void; onRegenerateAvatar?: () => void; pendingInvite?: PendingInvite; onCancelInvite?: () => void; isGenerating?: boolean }) {
  const [copiedBanner, setCopiedBanner] = useState(false);
  const initials = guest.name.charAt(0).toUpperCase();
  const defaultAvatar = buildAvatarUrl({
    seed: guest.name,
    top: guest.gender === 'Masculine' ? 'shortFlat' : 'straight01',
    hairColor: '282828',
    skinColor: 'ffe0bd',
    accessories: 'none'
  }, guest.name);
  
  const isDataUri = guest.avatar_url?.startsWith('data:image/');
  const rawDisplayAvatar = isDataUri ? defaultAvatar : (guest.avatar_url || defaultAvatar);
  const displayAvatar = resolveDisplayAvatarUrl(rawDisplayAvatar) || rawDisplayAvatar || '';
  const isAiPhoto = Boolean(displayAvatar) && !displayAvatar.includes('api.dicebear.com');
  const accent = guest.accent || extractAccentFromAvatarUrl(guest.avatar_url);
  const appearanceSummary = extractGuestAppearanceSummary(guest.avatar_url, (guest as any).eye_color);

  const handleCopyPendingLink = async () => {
    if (!pendingInvite?.invite_token) {
      onShare?.();
      return;
    }
    const url = `${window.location.origin}/${locale}/invite/${pendingInvite.invite_token}`;
    await navigator.clipboard.writeText(url);
    setCopiedBanner(true);
    setTimeout(() => setCopiedBanner(false), 2500);
  };

  return (
    <div className="bg-white border border-slate-100 p-4 sm:p-5 rounded-[1.75rem] flex flex-col group hover:shadow-xl hover:shadow-slate-200/60 hover:border-slate-200/80 transition-all duration-300 relative overflow-hidden">
      {pendingInvite && (
        <div className=" -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 mb-4 bg-amber-400 text-amber-950 text-[10px] font-black uppercase tracking-widest px-4 py-2 flex flex-wrap justify-between items-center gap-2 z-10">
          <span>Invite Pending</span>
          <div className="flex gap-2 items-center">
            <button
              onClick={handleCopyPendingLink}
              className="px-2 py-0.5 rounded-md bg-amber-950/10 hover:bg-amber-950/20 text-amber-950 font-black transition-colors flex items-center gap-1 cursor-pointer"
              title="Copy invite link"
            >
              {copiedBanner ? '✓ Copied' : '🔗 Copy Link'}
            </button>
            <Countdown expiresAt={pendingInvite.expires_at} />
            {onCancelInvite && (
              <button onClick={onCancelInvite} className="hover:text-white transition-colors cursor-pointer" title="Cancel Invite">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Profile Header: Large Glanceable Portrait + Uncramped Right Column */}
      <div className="flex items-start gap-3.5 sm:gap-4 mb-4">
        {/* Glanceable 80px-96px Portrait Container */}
        <button
          type="button"
          onClick={onEdit}
          title={`Edit ${guest.name}'s profile & portrait`}
          className="relative shrink-0 group/avatar cursor-pointer focus:outline-none"
        >
          {displayAvatar ? (
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-slate-100 rounded-2xl flex items-center justify-center overflow-hidden border-2 border-white ring-1 ring-slate-200/70 shadow-md group-hover/avatar:ring-brand-pink/50 transition-all">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={displayAvatar}
                alt={guest.name}
                className={
                  isAiPhoto
                    ? 'w-full h-full object-cover object-top group-hover/avatar:scale-105 transition-transform duration-300'
                    : 'w-[120%] h-[120%] object-cover mt-2'
                }
              />
            </div>
          ) : (
            <div
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center text-2xl font-black text-white border-2 border-white shadow-md"
              style={{ background: '#fe04c6' }}
            >
              {initials}
            </div>
          )}

          {/* Subtle hover edit pill on portrait */}
          {!isGenerating && (
            <span className="absolute bottom-1 right-1 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[9px] font-black uppercase tracking-wider opacity-0 group-hover/avatar:opacity-100 transition-opacity backdrop-blur-xs">
              Edit
            </span>
          )}

          {/* Loading Overlay */}
          {isGenerating && (
            <div className="absolute inset-0 bg-slate-900/65 rounded-2xl flex flex-col items-center justify-center border-2 border-white backdrop-blur-sm z-10 shadow-lg">
              <svg className="animate-spin h-5 w-5 text-brand-pink mb-1" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span className="text-[9px] font-black uppercase tracking-widest text-white">AI Photo</span>
            </div>
          )}
        </button>

        {/* Right Info Column: Dedicated Top Utility Row (Gender + Action Icons) -> Full-Width Name -> Appearance */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Row 1: Gender Pill on Left + Always-Visible Action Buttons on Right (never collides with long names) */}
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 shrink-0">
              {guest.gender || 'Unspecified'}
            </span>

            <div className="flex items-center gap-0.5 shrink-0">
              {onRegenerateAvatar && (
                <button
                  onClick={onRegenerateAvatar}
                  disabled={isGenerating}
                  className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-brand-pink hover:bg-pink-50 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                  title={`Regenerate ${guest.name}'s AI studio headshot`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className={isGenerating ? 'animate-spin' : ''}>
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                </button>
              )}
              {onShare && (
                <button
                  onClick={onShare}
                  className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                  title="Invite guest via link or email"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                </button>
              )}
              {onEdit && (
                <button
                  onClick={onEdit}
                  className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-brand-pink hover:bg-pink-50 rounded-lg transition-colors cursor-pointer"
                  title="Edit profile & avatar"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
              )}
              {onRemove && (
                <button
                  onClick={onRemove}
                  className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  title="Delete guest"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1.1-.9 2-2 2H7c-1.1 0-2-.9-2-2V6"/><path d="M8 6V4c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Full-Width Guest Name (100% of column width so it never pushes icons off) */}
          <h3
            onClick={onEdit}
            className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug break-words cursor-pointer hover:text-brand-pink transition-colors"
          >
            {guest.name}
          </h3>

          {/* Row 3: Optional Voice Accent Badge */}
          {accent && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                <span>🎙️</span>
                <span>{accent}</span>
              </span>
            </div>
          )}

          {/* Row 4: Full Appearance Summary (wraps cleanly, never truncated) */}
          {appearanceSummary && (
            <p className="text-[11px] font-semibold text-slate-400 leading-snug mt-1.5 break-words">
              {appearanceSummary}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Traits & Quirks Section */}
      <div className="mt-auto pt-3 border-t border-slate-100/80 flex flex-wrap items-center gap-1.5">
        {guest.traits && guest.traits.length > 0 ? (
          guest.traits.map((trait, idx) => (
            <span
              key={idx}
              className="px-2.5 py-1 bg-slate-50 text-slate-600 rounded-lg text-[10px] font-black uppercase tracking-wider border border-slate-200/70"
            >
              {trait}
            </span>
          ))
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="text-xs font-semibold text-slate-400 hover:text-brand-pink transition-colors italic cursor-pointer"
          >
            + Add personality quirks or traits
          </button>
        )}
      </div>
    </div>
  );
}

function LinkedGuestCard({ guest, onUnlink }: { guest: LinkedGuest; onUnlink?: () => void }) {
  const rawAvatar = guest.profile?.avatar_config ? buildAvatarUrl(guest.profile.avatar_config, guest.name) : undefined;
  const avatar = resolveDisplayAvatarUrl(rawAvatar) || rawAvatar;
  const initials = guest.name.charAt(0).toUpperCase();
  return (
    <div className="relative group rounded-[1.75rem] p-[3px] flex flex-col">
      {/* Animated rainbow background */}
      <div className="absolute inset-0 rounded-[1.75rem] bg-gradient-to-r from-pink-500 via-purple-500 to-amber-500 animate-pulse opacity-70 group-hover:opacity-100 transition-opacity" />
      {/* Inner card */}
      <div className="relative bg-white p-4 sm:p-5 rounded-[calc(1.75rem-3px)] h-full flex flex-col hover:shadow-xl transition-all duration-300 overflow-hidden">
        <div className="flex items-start gap-3.5 sm:gap-4 mb-4">
          {avatar ? (
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-white ring-1 ring-slate-200/70 shadow-md flex-shrink-0" style={{ background: 'linear-gradient(135deg, #1e191c, #2d1f2b)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={avatar} alt={guest.name} className="w-full h-full object-cover object-top" />
            </div>
          ) : (
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center text-2xl font-black text-white border-2 border-white shadow-md flex-shrink-0" style={{ background: '#fe04c6' }}>
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full shrink-0" style={{ background: 'rgba(254,4,198,0.08)' }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fe04c6" strokeWidth="2.5"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                <span className="text-[10px] font-black" style={{ color: '#fe04c6' }}>Linked</span>
              </div>
              {onUnlink && (
                <button
                  onClick={onUnlink}
                  className="text-[10px] font-bold text-slate-300 hover:text-red-500 transition-colors cursor-pointer shrink-0"
                  title="Unlink guest"
                >
                  Unlink
                </button>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-snug break-words">{guest.name}</h3>
            {guest.profile?.pronouns && <p className="text-xs font-bold text-slate-400 mt-1">{guest.profile.pronouns}</p>}
            {guest.profile?.location && <p className="text-xs text-slate-400 mt-0.5 break-words">{guest.profile.location}</p>}
          </div>
        </div>

        {guest.profile?.character_preferences && guest.profile.character_preferences.length > 0 && (
          <div className="mt-auto pt-3 border-t border-slate-100/80 flex flex-wrap gap-1.5">
            {guest.profile.character_preferences.slice(0, 3).map((p, idx) => (
              <span key={idx} className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border border-slate-100" style={{ background: 'rgba(254,4,198,0.05)', color: '#fe04c6' }}>
                {p}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PendingCard({ invite, locale, onCancel }: { invite: PendingInvite; locale: string; onCancel: () => void }) {
  const [copied, setCopied] = useState(false);
  const daysLeft = Math.max(0, Math.ceil((new Date(invite.expires_at).getTime() - Date.now()) / 86400000));
  const isShareLink = invite.invite_email?.startsWith('link:');
  const displayTarget = isShareLink
    ? `Shareable Link (${invite.invite_email.replace(/^link:/, '') || 'Friend'})`
    : invite.invite_email;

  const handleCopy = async () => {
    if (!invite.invite_token) return;
    const url = `${window.location.origin}/${locale}/invite/${invite.invite_token}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bg-white border-2 border-dashed border-amber-200 p-6 rounded-[2rem] flex flex-col" style={{ background: 'rgba(251,191,36,0.03)' }}>
      <div className="flex items-start justify-between mb-4">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(251,191,36,0.1)' }}>
          {isShareLink ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          )}
        </div>
        <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full" style={{ background: 'rgba(251,191,36,0.1)', color: '#d97706' }}>
          Pending · {daysLeft}d left
        </span>
      </div>
      <p className="font-black text-slate-900 text-sm truncate mb-1">{displayTarget}</p>
      <p className="text-xs text-slate-400 font-medium mb-4">
        {isShareLink ? 'Link ready, waiting for your friend to claim.' : 'Invite sent, waiting for them to join.'}
      </p>
      <div className="flex items-center justify-between mt-auto pt-2">
        {invite.invite_token ? (
          <button
            onClick={handleCopy}
            className="text-xs font-black px-3 py-1.5 rounded-lg transition-all"
            style={{ background: copied ? '#ecfdf5' : 'rgba(254,4,198,0.08)', color: copied ? '#059669' : '#fe04c6' }}
          >
            {copied ? '✓ Link Copied!' : '🔗 Copy Invite Link'}
          </button>
        ) : <span />}
        <button onClick={onCancel} className="text-xs font-bold text-slate-300 hover:text-red-400 transition-colors">
          Cancel invite
        </button>
      </div>
    </div>
  );
}

// --- Invite Modal ---
function InviteModal({
  isOpen,
  onClose,
  onSent,
  sharingGuest,
  existingInvite,
  locale,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSent: (invite: PendingInvite) => void;
  sharingGuest: ManualGuest | null;
  existingInvite?: PendingInvite;
  locale: string;
}) {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingLink, setLoadingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      setCopiedLink(false);
      setNote(existingInvite?.personal_note || '');
      if (existingInvite?.invite_token && typeof window !== 'undefined') {
        setShareUrl(`${window.location.origin}/${locale}/invite/${existingInvite.invite_token}`);
      } else {
        setShareUrl(null);
      }
    }
  }, [isOpen, existingInvite, locale]);

  if (!isOpen) return null;

  const ensureInviteLink = async (): Promise<string | null> => {
    if (shareUrl && (!note.trim() || note.trim() === (existingInvite?.personal_note || ''))) {
      return shareUrl;
    }
    setLoadingLink(true);
    setError('');
    const result = await createShareableInviteLink({
      manualGuestId: sharingGuest?.id,
      guestName: sharingGuest?.name,
      note: note.trim() || undefined,
    });
    setLoadingLink(false);

    if (result.error || !result.inviteToken) {
      setError(result.error || 'Could not create invite link.');
      return null;
    }

    const url = `${window.location.origin}/${locale}/invite/${result.inviteToken}`;
    setShareUrl(url);
    onSent({
      id: result.inviteId!,
      invite_email: result.inviteEmail || (sharingGuest?.name ? `link:${sharingGuest.name}` : 'link:Friend'),
      invite_token: result.inviteToken,
      personal_note: note.trim() || null,
      created_at: new Date().toISOString(),
      expires_at: result.expiresAt || new Date(Date.now() + 7 * 86400000).toISOString(),
      manual_guest_id: sharingGuest?.id,
    });
    return url;
  };

  const handleCopyLink = async () => {
    const url = await ensureInviteLink();
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3500);
  };

  const handleNativeShare = async () => {
    const url = await ensureInviteLink();
    if (!url) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Join my Mystery Night Roster!',
          text: sharingGuest
            ? `Hey ${sharingGuest.name}! Claim your character profile on my Back Pocket Mysteries roster:`
            : 'Claim your character profile on my Back Pocket Mysteries roster:',
          url,
        });
      } catch {
        // User cancelled share sheet; still copy to clipboard as fallback
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
      }
    } else {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
    }
  };

  const handleSendEmail = async () => {
    if (!email.trim()) {
      setError('Please enter an email address, or use Copy Invite Link above.');
      return;
    }
    setLoadingEmail(true);
    setError('');

    const result = await sendGuestInvitation(email.trim(), note.trim() || undefined, sharingGuest?.id);
    setLoadingEmail(false);
    if (result.error) {
      setError(result.error);
    } else {
      const expiresAt = result.expiresAt || new Date(Date.now() + 7 * 86400000).toISOString();
      onSent({
        id: result.inviteId!,
        invite_email: email.trim(),
        invite_token: result.inviteToken || null,
        personal_note: note.trim() || null,
        created_at: new Date().toISOString(),
        expires_at: expiresAt,
        manual_guest_id: sharingGuest?.id,
      });
      setEmail('');
      setNote('');
      onClose();
    }
  };

  const inputClass = "w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 outline-none transition-all";
  const targetName = sharingGuest?.name || ' your friend';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-[2rem] sm:rounded-[2rem] p-5 sm:p-8 w-full max-w-md shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between mb-4 sm:mb-5">
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1">
              {sharingGuest ? `Invite ${sharingGuest.name}` : 'Invite a Friend'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              {sharingGuest
                ? `Copy a personal invite link to text ${sharingGuest.name}, or send an email so they can claim their profile and customize their avatar!`
                : 'Copy a link to text your friend directly, or send them an email invite.'}
            </p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-50 transition-all flex-shrink-0">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Optional Personal Note (applies to both Link & Email) */}
        <div className="mb-4 sm:mb-5">
          <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2">
            Personal Note <span className="font-medium normal-case tracking-normal text-slate-300">(optional - shown on their invite card)</span>
          </label>
          <textarea
            className={`${inputClass} resize-none`}
            rows={2}
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Join my mystery nights! I promise you'll love it..."
          />
        </div>

        {/* Primary Option: Copy Shareable Link to Text */}
        <div className="p-4 rounded-2xl border-2 mb-5 sm:mb-6" style={{ borderColor: copiedLink ? '#10b981' : 'rgba(254,4,198,0.22)', background: copiedLink ? 'rgba(16,185,129,0.05)' : 'rgba(254,4,198,0.03)' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase tracking-widest" style={{ color: copiedLink ? '#059669' : '#fe04c6' }}>
              Fastest · Text or DM Link
            </span>
            <span className="text-[11px] font-bold text-slate-400">No email needed</span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              disabled={loadingLink}
              className="flex-1 py-3.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-black text-white flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-50"
              style={{ background: copiedLink ? '#10b981' : '#fe04c6' }}
            >
              {loadingLink ? (
                'Creating Link...'
              ) : copiedLink ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  Link Copied! Ready to Text
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                  <span className="truncate">{sharingGuest ? `Copy Invite Link for ${sharingGuest.name}` : 'Copy Invite Link'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={loadingLink}
              className="px-3.5 py-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-sm transition-all flex items-center justify-center shrink-0"
              title="Share via Messages / WhatsApp"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
            </button>
          </div>

          {shareUrl && (
            <div className="mt-3 flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onClick={e => (e.target as HTMLInputElement).select()}
                className="w-full text-xs font-mono text-slate-600 bg-transparent outline-none truncate"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="text-[11px] font-black px-2.5 py-1 rounded-lg flex-shrink-0 transition-colors"
                style={{ background: 'rgba(254,4,198,0.1)', color: '#fe04c6' }}
              >
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}

          <p className="text-[11px] text-slate-500 font-medium mt-2.5 leading-relaxed">
            Paste this link in iMessage, WhatsApp, or SMS. When {targetName} opens it, they can create their login and customize their avatar in one step.
          </p>
        </div>

        {/* Divider */}
        <div className="relative flex items-center justify-center my-4 sm:my-5">
          <div className="border-t border-slate-100 w-full" />
          <span className="bg-white px-3 text-[10px] font-black uppercase tracking-widest text-slate-300 flex-shrink-0">
            Or send by email
          </span>
          <div className="border-t border-slate-100 w-full" />
        </div>

        {/* Secondary Option: Email Invite */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2">Friend&apos;s Email</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                className={inputClass}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="friend@email.com"
                onKeyDown={e => e.key === 'Enter' && handleSendEmail()}
              />
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={loadingEmail}
                className="w-full sm:w-auto px-5 py-3 rounded-xl text-sm font-black text-white bg-slate-900 hover:bg-slate-800 transition-all disabled:opacity-50 flex-shrink-0"
              >
                {loadingEmail ? 'Sending...' : 'Send Email'}
              </button>
            </div>
          </div>

          {error && <p className="text-red-500 text-xs font-bold">{error}</p>}
        </div>
      </div>
    </div>
  );
}

interface PendingRemovalTarget {
  type: 'manual' | 'linked';
  id: string;
  name: string;
  connectionId?: string;
  guestUserId?: string;
  usedInMysteries: GuestMysteryUsage[];
  checkingUsage: boolean;
}

function ConfirmGuestRemovalModal({
  target,
  isSubmitting,
  actionError,
  onClose,
  onConfirmDelete,
  onConfirmArchive,
}: {
  target: PendingRemovalTarget | null;
  isSubmitting: boolean;
  actionError: string | null;
  onClose: () => void;
  onConfirmDelete: () => void;
  onConfirmArchive: () => void;
}) {
  if (!target) return null;

  const isUsedInMystery = target.usedInMysteries.length > 0;
  const mysteryTitleList = target.usedInMysteries.map((m) => m.title);
  const formattedMysteryNames =
    mysteryTitleList.length === 1
      ? `"${mysteryTitleList[0]}"`
      : mysteryTitleList.length === 2
      ? `"${mysteryTitleList[0]}" and "${mysteryTitleList[1]}"`
      : `"${mysteryTitleList.slice(0, -1).join('", "')}", and "${mysteryTitleList[mysteryTitleList.length - 1]}"`;

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm"
        onClick={() => !isSubmitting && onClose()}
      />
      <div className="relative bg-white rounded-t-[2rem] sm:rounded-[2rem] p-6 sm:p-8 w-full max-w-md shadow-2xl border border-slate-100">
        {target.checkingUsage ? (
          <div className="py-8 flex flex-col items-center justify-center text-center gap-3">
            <svg
              className="animate-spin h-7 w-7 text-brand-pink"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm font-bold text-slate-700">
              Checking if {target.name} is cast in any mysteries...
            </p>
          </div>
        ) : isUsedInMystery ? (
          <>
            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="5" x="2" y="3" rx="1" />
                  <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
                  <path d="M10 12h4" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-black text-slate-900 leading-snug">
                  Archive {target.name} instead?
                </h3>
                <p className="text-sm font-semibold text-amber-800 mt-1 leading-relaxed">
                  They are used in {formattedMysteryNames} — archive them instead so your existing {mysteryTitleList.length === 1 ? 'mystery stays' : 'mysteries stay'} intact.
                </p>
              </div>
            </div>

            {/* Mystery badges */}
            <div className="mb-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Currently Cast In ({target.usedInMysteries.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {target.usedInMysteries.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800 shadow-2xs"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-pink shrink-0" />
                    <span className="truncate max-w-[240px]">{m.title}</span>
                  </span>
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed mb-5">
              Archiving hides <strong>{target.name}</strong> from your active guest list and future casting menus, while preserving all portraits, character dossiers, and clues inside your existing {mysteryTitleList.length === 1 ? 'mystery' : 'mysteries'}. You can restore them anytime from <strong>Archived Guests</strong>.
            </p>

            {actionError && (
              <p className="text-xs font-bold text-red-600 mb-4">{actionError}</p>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onConfirmArchive}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="20" height="5" x="2" y="3" rx="1" />
                  <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
                  <path d="M10 12h4" />
                </svg>
                <span>{isSubmitting ? 'Archiving...' : `Archive ${target.name}`}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-200/80 text-red-600 flex items-center justify-center shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" />
                  <path d="M19 6v14c0 1.1-.9 2-2 2H7c-1.1 0-2-.9-2-2V6" />
                  <path d="M8 6V4c0-1.1.9-2 2-2h4c1.1 0 2 .9 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-black text-slate-900 leading-snug">
                  {target.type === 'linked'
                    ? `Unlink ${target.name}?`
                    : `Delete ${target.name}?`}
                </h3>
                <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                  {target.type === 'linked' ? (
                    <>
                      Are you sure you want to unlink <strong>{target.name}</strong> from your guest roster? You can always invite them again later.
                    </>
                  ) : (
                    <>
                      Are you sure you want to permanently delete <strong>{target.name}</strong> from your guest roster? This cannot be undone.
                    </>
                  )}
                </p>
              </div>
            </div>

            {actionError && (
              <p className="text-xs font-bold text-red-600 mb-4">{actionError}</p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onConfirmDelete}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting
                  ? target.type === 'linked'
                    ? 'Unlinking...'
                    : 'Deleting...'
                  : target.type === 'linked'
                  ? 'Yes, Unlink Guest'
                  : 'Yes, Delete Guest'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// --- Main Component ---
export default function GuestsClient({
  initialGuests,
  linkedGuests: initialLinked,
  pendingInvites: initialPending,
  initialArchivedGuestIds = [],
  initialGuestUsageMap = {},
  locale,
}: GuestsClientProps) {
  const [guests, setGuests] = useState<ManualGuest[]>(initialGuests);
  const [linkedGuests, setLinkedGuests] = useState<LinkedGuest[]>(initialLinked);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>(initialPending);
  const [archivedGuestIds, setArchivedGuestIds] = useState<Set<string>>(
    () => new Set(initialArchivedGuestIds)
  );
  const [guestUsageMap, setGuestUsageMap] = useState<Record<string, GuestMysteryUsage[]>>(
    initialGuestUsageMap
  );
  const [showArchivedSection, setShowArchivedSection] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemovalTarget | null>(null);
  const [isRemovingOrArchiving, setIsRemovingOrArchiving] = useState(false);
  const [removalModalError, setRemovalModalError] = useState<string | null>(null);
  const [restoringGuestId, setRestoringGuestId] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<ManualGuest | null>(null);
  const [sharingGuest, setSharingGuest] = useState<ManualGuest | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [generatingAvatars, setGeneratingAvatars] = useState<Set<string>>(new Set());
  const [importedLandingGuestName, setImportedLandingGuestName] = useState<string | null>(null);

  // Auto-import any guest created in the Landing Page Demo Studio when the user signs up / logs in
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawPending = window.localStorage.getItem('bpm_pending_landing_guest_v1');
    if (!rawPending) return;

    try {
      const pending = JSON.parse(rawPending);
      window.localStorage.removeItem('bpm_pending_landing_guest_v1');
      if (!pending || !pending.name) return;

      saveGuestAction({
        name: pending.name,
        gender: pending.gender,
        accent: pending.accent,
        age: pending.age,
        eye_color: pending.eye_color,
        height: pending.height,
        ethnicity: pending.ethnicity,
        avatar_url: pending.avatar_url,
        traits: pending.traits,
        bio: pending.bio,
        preserveAiPhoto: true,
      })
        .then((res) => {
          if (res?.guest) {
            const saved = res.guest as ManualGuest;
            setGuests((prev) =>
              prev.some((g) => g.id === saved.id) ? prev : [saved, ...prev]
            );
            setImportedLandingGuestName(saved.name);
          }
        })
        .catch((err) => {
          console.error('Failed to auto-import pending landing guest:', err);
        });
    } catch {
      // ignore invalid JSON
    }
  }, []);

  // Auto-generate AI standard profile pic for any active existing guest missing aiPhotoUrl
  useEffect(() => {
    const initialArchivedSet = new Set(initialArchivedGuestIds);
    const missing = initialGuests.filter(
      (g) =>
        g.id &&
        !isGuestArchived(g, initialArchivedSet) &&
        !(g.avatar_url || '').includes('aiPhotoUrl=')
    );
    if (missing.length === 0) return;

    import('@/app/actions/ai-guests').then(({ generateGuestAvatarAction }) => {
      missing.forEach(guest => {
        setGeneratingAvatars(prev => new Set(prev).add(guest.id));
        generateGuestAvatarAction(guest.id, guest)
          .then(res => {
            if (res?.publicUrl) {
              setGuests(prev =>
                prev.map(g => (g.id === guest.id ? { ...g, avatar_url: res.publicUrl } : g))
              );
            }
          })
          .catch(err => console.error('Auto-backfill guest avatar failed:', err))
          .finally(() => {
            setGeneratingAvatars(prev => {
              const next = new Set(prev);
              next.delete(guest.id);
              return next;
            });
          });
      });
    });
  }, [initialGuests, initialArchivedGuestIds]);

  const handleSaveGuest = async (newGuest: any) => {
    setError(null);
    const guestPayload = {
      name: newGuest.name,
      email: newGuest.email,
      gender: newGuest.gender,
      accent: newGuest.accent,
      age: newGuest.age,
      eye_color: newGuest.eyeColor,
      height: newGuest.height,
      ethnicity: newGuest.ethnicity,
      avatar_url: newGuest.avatarUrl,
      forceRegeneratePhoto: Boolean(newGuest.forceRegeneratePhoto),
      traits: newGuest.traits,
      bio: newGuest.bio,
    };

    let result;
    if (editingGuest) {
      result = await updateGuestAction(editingGuest.id, guestPayload);
    } else {
      result = await saveGuestAction(guestPayload);
    }

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.guest) {
      const savedGuest = result.guest as ManualGuest;
      if (editingGuest) {
        setGuests(prev => prev.map(g => g.id === editingGuest.id ? savedGuest : g));
      } else {
        setGuests(prev => [savedGuest, ...prev]);
      }

      // Only trigger client-side fallback if server action didn't already attach aiPhotoUrl
      if (!(savedGuest.avatar_url || '').includes('aiPhotoUrl=')) {
        setGeneratingAvatars(prev => new Set(prev).add(savedGuest.id));
        import('@/app/actions/ai-guests').then(({ generateGuestAvatarAction }) => {
          generateGuestAvatarAction(savedGuest.id, guestPayload)
            .then((res) => {
              setGuests(prev => prev.map(g => g.id === savedGuest.id ? { ...g, avatar_url: res.publicUrl } : g));
            })
            .catch(err => console.error('Failed to generate guest avatar:', err))
            .finally(() => {
              setGeneratingAvatars(prev => {
                const newSet = new Set(prev);
                newSet.delete(savedGuest.id);
                return newSet;
              });
            });
        });
      }
    }
  };
  const handleInviteSent = (invite: PendingInvite) => {
    setPendingInvites(prev => {
      const filtered = prev.filter(i => i.id !== invite.id && (!invite.manual_guest_id || i.manual_guest_id !== invite.manual_guest_id));
      return [invite, ...filtered];
    });
  };

  const handleCancelInvite = async (id: string) => {
    await cancelInvitation(id);
    setPendingInvites(pendingInvites.filter(i => i.id !== id));
  };

  const openRemovalConfirmation = async (params: {
    type: 'manual' | 'linked';
    id: string;
    name: string;
    connectionId?: string;
    guestUserId?: string;
  }) => {
    setRemovalModalError(null);
    const hasPreloadedUsage = Object.prototype.hasOwnProperty.call(guestUsageMap, params.id);
    const preloadedUsage = guestUsageMap[params.id] || [];

    setPendingRemoval({
      ...params,
      usedInMysteries: preloadedUsage,
      checkingUsage: !hasPreloadedUsage,
    });

    if (!hasPreloadedUsage) {
      const res = await checkGuestUsageAction({
        id: params.id,
        name: params.name,
        connectionId: params.connectionId,
        guestUserId: params.guestUserId,
      });
      const found = res.usedInMysteries || [];
      setGuestUsageMap((prev) => ({ ...prev, [params.id]: found }));
      setPendingRemoval((prev) =>
        prev && prev.id === params.id
          ? { ...prev, usedInMysteries: found, checkingUsage: false }
          : prev
      );
    }
  };

  const handleConfirmDeleteTarget = async () => {
    if (!pendingRemoval) return;
    setIsRemovingOrArchiving(true);
    setRemovalModalError(null);

    if (pendingRemoval.type === 'linked') {
      await removeGuestConnection(pendingRemoval.connectionId || pendingRemoval.id);
      setLinkedGuests((prev) =>
        prev.filter((g) => g.connectionId !== (pendingRemoval.connectionId || pendingRemoval.id))
      );
      setIsRemovingOrArchiving(false);
      setPendingRemoval(null);
      return;
    }

    const result: any = await removeGuestAction(pendingRemoval.id);
    setIsRemovingOrArchiving(false);

    if (result?.code === 'USED_IN_MYSTERY' && Array.isArray(result.usedInMysteries)) {
      // Server detected mystery usage — immediately switch modal into Archive mode
      setGuestUsageMap((prev) => ({
        ...prev,
        [pendingRemoval.id]: result.usedInMysteries,
      }));
      setPendingRemoval((prev) =>
        prev ? { ...prev, usedInMysteries: result.usedInMysteries, checkingUsage: false } : null
      );
      return;
    }

    if (result?.error) {
      setRemovalModalError(result.error);
      return;
    }

    setGuests((prev) => prev.filter((g) => g.id !== pendingRemoval.id));
    setArchivedGuestIds((prev) => {
      const next = new Set(prev);
      next.delete(pendingRemoval.id);
      return next;
    });
    setPendingRemoval(null);
  };

  const handleConfirmArchiveTarget = async () => {
    if (!pendingRemoval) return;
    setIsRemovingOrArchiving(true);
    setRemovalModalError(null);

    const idsToArchive = [
      pendingRemoval.id,
      pendingRemoval.connectionId,
      pendingRemoval.guestUserId,
    ].filter(Boolean) as string[];

    const result = await archiveGuestAction(idsToArchive);
    setIsRemovingOrArchiving(false);

    if (result?.error) {
      setRemovalModalError(result.error);
      return;
    }

    setArchivedGuestIds((prev) => {
      const next = new Set(prev);
      idsToArchive.forEach((id) => next.add(id));
      return next;
    });
    setPendingRemoval(null);
  };

  const handleRestoreArchivedGuest = async (ids: string[]) => {
    const cleanIds = ids.filter(Boolean);
    if (cleanIds.length === 0) return;
    setRestoringGuestId(cleanIds[0]);
    const result = await unarchiveGuestAction(cleanIds);
    setRestoringGuestId(null);

    if (result?.error) {
      setError(result.error);
      return;
    }

    setArchivedGuestIds((prev) => {
      const next = new Set(prev);
      cleanIds.forEach((id) => next.delete(id));
      return next;
    });
    setGuests((prev) =>
      prev.map((g) => (cleanIds.includes(g.id) ? { ...g, archived_at: null } : g))
    );
  };

  const [isBatchRegenerating, setIsBatchRegenerating] = useState(false);

  const activeGuests = guests.filter((g) => !isGuestArchived(g, archivedGuestIds));
  const archivedManualGuests = guests.filter((g) => isGuestArchived(g, archivedGuestIds));
  const activeLinkedGuests = linkedGuests.filter((g) => !isGuestArchived(g, archivedGuestIds));
  const archivedLinkedGuests = linkedGuests.filter((g) => isGuestArchived(g, archivedGuestIds));
  const archivedTotalCount = archivedManualGuests.length + archivedLinkedGuests.length;

  const handleRegenerateSingleGuestAvatar = async (guest: ManualGuest) => {
    if (!guest.id || generatingAvatars.has(guest.id)) return;
    setGeneratingAvatars(prev => new Set(prev).add(guest.id));
    try {
      const { generateGuestAvatarAction } = await import('@/app/actions/ai-guests');
      const res = await generateGuestAvatarAction(guest.id, guest, { forceRegenerate: true });
      if (res?.publicUrl) {
        setGuests(prev =>
          prev.map(g => (g.id === guest.id ? { ...g, avatar_url: res.publicUrl } : g))
        );
      }
    } catch (err) {
      console.error(`Failed to regenerate AI photo for ${guest.name}:`, err);
    } finally {
      setGeneratingAvatars(prev => {
        const next = new Set(prev);
        next.delete(guest.id);
        return next;
      });
    }
  };

  const handleRegenerateAllGuestAvatars = async () => {
    if (isBatchRegenerating || activeGuests.length === 0) return;
    setIsBatchRegenerating(true);
    try {
      const { generateGuestAvatarAction } = await import('@/app/actions/ai-guests');
      const batchSize = 3;
      for (let i = 0; i < activeGuests.length; i += batchSize) {
        const slice = activeGuests.slice(i, i + batchSize);
        setGeneratingAvatars(prev => {
          const next = new Set(prev);
          slice.forEach(g => next.add(g.id));
          return next;
        });
        await Promise.all(
          slice.map(async guest => {
            try {
              const res = await generateGuestAvatarAction(guest.id, guest, { forceRegenerate: true });
              if (res?.publicUrl) {
                setGuests(prev =>
                  prev.map(g => (g.id === guest.id ? { ...g, avatar_url: res.publicUrl } : g))
                );
              }
            } catch (err) {
              console.error(`Batch regenerate failed for ${guest.name}:`, err);
            } finally {
              setGeneratingAvatars(prev => {
                const next = new Set(prev);
                next.delete(guest.id);
                return next;
              });
            }
          })
        );
      }
    } finally {
      setIsBatchRegenerating(false);
    }
  };

  const activeTotalCount = activeGuests.length + activeLinkedGuests.length + pendingInvites.length;
  const isEmpty = activeTotalCount === 0 && archivedTotalCount === 0;

  return (
    <div className="w-full">
      {importedLandingGuestName && (
        <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-brand-pink/15 via-fuchsia-500/10 to-emerald-500/10 border-2 border-brand-pink/40 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-brand-pink text-white flex items-center justify-center text-base font-black shrink-0">
              ✓
            </span>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900">
                🎉 Saved to Your Roster: {importedLandingGuestName}
              </p>
              <p className="text-xs text-slate-600 font-medium">
                We automatically imported <strong>{importedLandingGuestName}</strong> and their AI suspect portrait from the landing page into your My Guests list!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setImportedLandingGuestName(null)}
            className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-bold text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-bold text-red-400 hover:text-red-700 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-12">
        <div>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 mb-1.5 sm:mb-2">My Guests</h1>
          <p className="text-slate-500 font-medium text-sm sm:text-lg">
            Save your crew for quick casting, or invite them to create their own profile.
          </p>
          <div className="mt-2.5 sm:mt-3">
            <Link href={`/${locale}/account/profile`} className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold transition-colors hover:opacity-80" style={{ color: '#fe04c6' }}>
              Create your own profile/character <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
          <button
            onClick={() => setIsInviteModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-3 rounded-xl text-xs sm:text-sm font-bold border-2 transition-all cursor-pointer"
            style={{ borderColor: '#fe04c6', color: '#fe04c6' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            Invite Guest
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 sm:px-5 py-3 bg-slate-900 text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-slate-700 transition-all cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add Guest
          </button>
        </div>
      </div>

      {isEmpty ? (
        /* Empty state */
        <div className="bg-white border-2 border-dashed border-slate-100 rounded-3xl sm:rounded-[3rem] p-8 sm:p-16 md:p-24 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl flex items-center justify-center mb-6 sm:mb-8 text-slate-300" style={{ background: '#f9f9f9' }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-slate-900 mb-2 sm:mb-3">No guests yet</h3>
          <p className="text-sm sm:text-base text-slate-500 font-medium max-w-sm mb-8 sm:mb-10">
            Add guests manually or invite friends to create their own profile, their details will automatically appear here.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="w-full sm:w-auto px-8 py-4 rounded-full font-black text-sm border-2 transition-all cursor-pointer"
              style={{ borderColor: '#fe04c6', color: '#fe04c6' }}
            >
              Invite a Friend
            </button>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="w-full sm:w-auto px-8 py-4 rounded-full font-black text-sm text-white transition-all cursor-pointer"
              style={{ background: '#fe04c6' }}
            >
              Add Guest Manually
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Linked guests */}
          {activeLinkedGuests.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-5">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Linked Accounts</h2>
                <span className="text-xs font-black px-2 py-0.5 rounded-full" style={{ background: 'rgba(254,4,198,0.1)', color: '#fe04c6' }}>{activeLinkedGuests.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4 sm:gap-5">
                {activeLinkedGuests.map(g => (
                  <LinkedGuestCard
                    key={g.id}
                    guest={g}
                    onUnlink={() =>
                      openRemovalConfirmation({
                        type: 'linked',
                        id: g.id,
                        name: g.name,
                        connectionId: g.connectionId,
                        guestUserId: g.guestUserId,
                      })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {/* Pending standalone invites (not attached to a manual guest) */}
          {pendingInvites.filter(i => !i.manual_guest_id).length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-5">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Standalone Invites</h2>
                <span className="text-xs font-black px-2 py-0.5 rounded-full" style={{ background: 'rgba(251,191,36,0.15)', color: '#d97706' }}>{pendingInvites.filter(i => !i.manual_guest_id).length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4 sm:gap-5">
                {pendingInvites.filter(i => !i.manual_guest_id).map(invite => (
                  <PendingCard key={invite.id} invite={invite} locale={locale} onCancel={() => handleCancelInvite(invite.id)} />
                ))}
              </div>
            </section>
          )}

          {/* Manual guests */}
          {activeGuests.length > 0 && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Saved Guests</h2>
                  <span className="text-xs font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">{activeGuests.length}</span>
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateAllGuestAvatars}
                  disabled={isBatchRegenerating || generatingAvatars.size > 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black border border-slate-200 bg-white text-slate-700 hover:border-brand-pink hover:text-brand-pink shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  title="Regenerate all saved guests' AI headshots to the uniform front-on studio standard"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={isBatchRegenerating || generatingAvatars.size > 0 ? 'animate-spin text-brand-pink' : ''}
                  >
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                  {isBatchRegenerating || generatingAvatars.size > 0
                    ? `Regenerating AI Photos (${generatingAvatars.size} active)...`
                    : '✨ Regenerate All AI Photos'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4 sm:gap-5">
                {activeGuests.map(g => {
                  const pendingInvite = pendingInvites.find(inv => inv.manual_guest_id === g.id);
                  return (
                    <GuestCard 
                      key={g.id} 
                      guest={g} 
                      locale={locale}
                      pendingInvite={pendingInvite}
                      onCancelInvite={pendingInvite ? () => handleCancelInvite(pendingInvite.id) : undefined}
                      onRemove={() =>
                        openRemovalConfirmation({
                          type: 'manual',
                          id: g.id,
                          name: g.name,
                        })
                      }
                      onEdit={() => setEditingGuest(g)}
                      onRegenerateAvatar={() => handleRegenerateSingleGuestAvatar(g)}
                      onShare={() => {
                        setSharingGuest(g);
                        setIsInviteModalOpen(true);
                      }}
                      isGenerating={generatingAvatars.has(g.id)}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Empty active roster notice when all guests are archived */}
          {activeTotalCount === 0 && archivedTotalCount > 0 && (
            <div className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 text-center">
              <p className="text-base font-black text-slate-800 mb-1">All guests are currently archived</p>
              <p className="text-xs sm:text-sm text-slate-500">
                Add a new guest above or restore someone from your archived list below.
              </p>
            </div>
          )}

          {/* Collapsible Archived Guests Section */}
          {archivedTotalCount > 0 && (
            <section className="pt-4 border-t border-slate-200/70">
              <button
                type="button"
                onClick={() => setShowArchivedSection((prev) => !prev)}
                className="flex items-center justify-between w-full px-4 py-3 rounded-2xl bg-white/80 hover:bg-white border border-slate-200/80 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400">
                    <rect width="20" height="5" x="2" y="3" rx="1" />
                    <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
                    <path d="M10 12h4" />
                  </svg>
                  <span className="text-xs font-black uppercase tracking-widest text-slate-500">
                    Archived Guests
                  </span>
                  <span className="text-xs font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                    {archivedTotalCount}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  {showArchivedSection ? 'Hide' : 'Show'}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    className={`transition-transform ${showArchivedSection ? 'rotate-180' : ''}`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </button>

              {showArchivedSection && (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
                  {archivedManualGuests.map((g) => {
                    const usage = guestUsageMap[g.id] || [];
                    const rawDisplay = g.avatar_url && !g.avatar_url.startsWith('data:image/')
                      ? resolveDisplayAvatarUrl(g.avatar_url) || g.avatar_url
                      : '';
                    const isAi = Boolean(rawDisplay) && !rawDisplay.includes('api.dicebear.com');

                    return (
                      <div
                        key={g.id}
                        className="bg-white/75 border border-slate-200/80 p-4 rounded-2xl flex items-center justify-between gap-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {rawDisplay ? (
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 grayscale opacity-80">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={rawDisplay}
                                alt={g.name}
                                className={isAi ? 'w-full h-full object-cover object-top' : 'w-full h-full object-cover'}
                              />
                            </div>
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-slate-200 text-slate-500 font-black flex items-center justify-center shrink-0">
                              {g.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-700 truncate">{g.name}</p>
                            {usage.length > 0 ? (
                              <p className="text-[11px] font-semibold text-amber-700 truncate">
                                Used in {usage.map((u) => u.title).join(', ')}
                              </p>
                            ) : (
                              <p className="text-[11px] font-medium text-slate-400">Archived</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={restoringGuestId === g.id}
                          onClick={() => handleRestoreArchivedGuest([g.id])}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {restoringGuestId === g.id ? 'Restoring...' : 'Restore'}
                        </button>
                      </div>
                    );
                  })}

                  {archivedLinkedGuests.map((g) => {
                    const usage = guestUsageMap[g.id] || [];
                    return (
                      <div
                        key={g.id}
                        className="bg-white/75 border border-slate-200/80 p-4 rounded-2xl flex items-center justify-between gap-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-slate-200 text-slate-500 font-black flex items-center justify-center shrink-0">
                            {g.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-700 truncate">{g.name}</p>
                            {usage.length > 0 ? (
                              <p className="text-[11px] font-semibold text-amber-700 truncate">
                                Used in {usage.map((u) => u.title).join(', ')}
                              </p>
                            ) : (
                              <p className="text-[11px] font-medium text-slate-400">Archived Linked Account</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={restoringGuestId === g.id}
                          onClick={() =>
                            handleRestoreArchivedGuest([g.id, g.connectionId, g.guestUserId])
                          }
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {restoringGuestId === g.id ? 'Restoring...' : 'Restore'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Subtle Grey AI Portrait & Biometric Privacy Compliance Notice */}
      <div className="mt-10 pt-6 border-t border-slate-200/60 text-center max-w-3xl mx-auto px-4">
        <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
          <strong className="font-semibold text-slate-500">Privacy note:</strong>{' '}
          To protect your friends&apos; privacy, we never store or use real photos of your guests in the game. If you use the optional photo trait helper, your photo is only used for a split second to pick general traits (like hair colour or glasses) and is deleted immediately—every character portrait is an original illustration created for your private game.
        </p>
      </div>

      <GuestModal 
        isOpen={isAddModalOpen || editingGuest !== null} 
        onClose={() => { setIsAddModalOpen(false); setEditingGuest(null); }} 
        onSave={handleSaveGuest}
        onDelete={(id) => {
          const targetGuest = guests.find((g) => g.id === id) || editingGuest;
          setIsAddModalOpen(false);
          setEditingGuest(null);
          if (targetGuest) {
            openRemovalConfirmation({
              type: 'manual',
              id: targetGuest.id,
              name: targetGuest.name,
            });
          }
        }}
        initialData={editingGuest}
      />
      <InviteModal 
        isOpen={isInviteModalOpen} 
        onClose={() => { setIsInviteModalOpen(false); setSharingGuest(null); }} 
        onSent={handleInviteSent} 
        sharingGuest={sharingGuest}
        existingInvite={sharingGuest ? pendingInvites.find(inv => inv.manual_guest_id === sharingGuest.id) : undefined}
        locale={locale}
      />
      <ConfirmGuestRemovalModal
        target={pendingRemoval}
        isSubmitting={isRemovingOrArchiving}
        actionError={removalModalError}
        onClose={() => {
          setPendingRemoval(null);
          setRemovalModalError(null);
        }}
        onConfirmDelete={handleConfirmDeleteTarget}
        onConfirmArchive={handleConfirmArchiveTarget}
      />
    </div>
  );
}
