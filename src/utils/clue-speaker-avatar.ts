import { getCleanCharacterPresentation } from '@/utils/character-display';
import { resolveDisplayAvatarUrl } from '@/utils/avatar';

export interface ResolvedSpeakerAvatar {
  photoUrl: string | null;
  roleTitle: string | null;
  initials: string;
}

function getInitials(label: string): string {
  const cleaned = (label || '')
    .replace(/\{\{|\}\}/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim();
  if (!cleaned) return '?';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
}

function normalizeKey(str: string): string {
  return (str || '')
    .replace(/\{\{|\}\}/g, '')
    .trim()
    .toLowerCase();
}

export function buildCharacterAvatarIndex(characters: any[] = []) {
  const entries: Array<{
    keys: string[];
    photoUrl: string | null;
    roleTitle: string | null;
  }> = [];

  for (const ch of characters || []) {
    if (!ch || typeof ch !== 'object') continue;
    const profile = (ch.profile_data || {}) as Record<string, any>;

    let pres: ReturnType<typeof getCleanCharacterPresentation> | null = null;
    try {
      pres = getCleanCharacterPresentation(ch, characters, { mode: 'print' });
    } catch {
      pres = null;
    }

    const rawFallbackAvatar =
      profile.standard_character_photo_url ||
      profile.avatar_url ||
      ch.avatar_url ||
      ch.photoUrl ||
      profile.outfit_image_url ||
      ch.image_url ||
      '';

    const resolvedFallback = rawFallbackAvatar
      ? resolveDisplayAvatarUrl(String(rawFallbackAvatar))
      : '';

    const photoUrl = pres?.characterPhotoUrl || resolvedFallback || null;
    const roleTitle =
      pres?.roleTitle ||
      ch.roleTitle ||
      profile.role_title ||
      ch.archetype ||
      null;

    const rawCandidates = [
      pres?.guestName,
      pres?.displayName,
      pres?.roleTitle,
      profile.guest_name,
      profile.name,
      profile.role_title,
      ch.guestName,
      ch.roleTitle,
      ch.name,
      ch.archetype,
    ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

    const keySet = new Set<string>();
    for (const raw of rawCandidates) {
      const norm = normalizeKey(raw);
      if (!norm) continue;
      keySet.add(norm);

      const withoutParens = norm.replace(/\([^)]*\)/g, '').trim();
      if (withoutParens) {
        keySet.add(withoutParens);
        const firstWord = withoutParens.split(/\s+/)[0];
        if (firstWord && firstWord.length >= 2 && firstWord !== 'the') {
          keySet.add(firstWord);
        }
      }

      const withoutThe = withoutParens.replace(/^the\s+/i, '').trim();
      if (withoutThe && withoutThe.length >= 2) {
        keySet.add(withoutThe);
      }
    }

    entries.push({
      keys: Array.from(keySet),
      photoUrl,
      roleTitle: roleTitle ? String(roleTitle).trim() : null,
    });
  }

  return function lookupSpeakerAvatar(speakerLabel: string): ResolvedSpeakerAvatar {
    const initials = getInitials(speakerLabel);
    const norm = normalizeKey(speakerLabel);
    if (!norm || entries.length === 0) {
      return { photoUrl: null, roleTitle: null, initials };
    }

    const withoutParens = norm.replace(/\([^)]*\)/g, '').trim();
    const withoutThe = withoutParens.replace(/^the\s+/i, '').trim();
    const firstWord = withoutParens.split(/\s+/)[0] || '';

    // 1. Exact match
    for (const entry of entries) {
      if (
        entry.keys.includes(norm) ||
        (withoutParens && entry.keys.includes(withoutParens)) ||
        (withoutThe && entry.keys.includes(withoutThe))
      ) {
        return { photoUrl: entry.photoUrl, roleTitle: entry.roleTitle, initials };
      }
    }

    // 2. First-word match (e.g., "Darren" matching "Darren Smith")
    if (firstWord.length >= 2 && firstWord !== 'the') {
      for (const entry of entries) {
        if (entry.keys.includes(firstWord)) {
          return { photoUrl: entry.photoUrl, roleTitle: entry.roleTitle, initials };
        }
      }
    }

    // 3. Substring match (e.g., "Darren (The Host)" or "Sister-in-Law")
    if (withoutThe.length >= 3) {
      for (const entry of entries) {
        if (
          entry.keys.some(
            (k) => k.length >= 3 && (k.includes(withoutThe) || withoutThe.includes(k))
          )
        ) {
          return { photoUrl: entry.photoUrl, roleTitle: entry.roleTitle, initials };
        }
      }
    }

    return { photoUrl: null, roleTitle: null, initials };
  };
}

export interface MentionedClueCharacter {
  id: string;
  displayName: string;
  roleTitle: string | null;
  photoUrl: string | null;
  initials: string;
  isVictim: boolean;
}

function escapeRegexForName(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const GENERIC_ROLE_STOPWORDS = new Set([
  'guest',
  'host',
  'friend',
  'boss',
  'victim',
  'suspect',
  'killer',
  'detective',
  'unknown',
  'anonymous',
  'sender',
  'person',
  'someone',
  'staff',
  'member',
]);

/**
 * Spoiler-safe detector that finds cast members explicitly named inside a clue's
 * customer-facing hydrated title + description so dinner-party guests can connect
 * names to faces around the table at a glance.
 * Never inspects internal_notes or hidden plot metadata.
 */
export function extractMentionedCharactersInClue(
  hydratedTitle: string,
  hydratedDescription: string,
  characters: any[] = [],
  maxChips = 6
): MentionedClueCharacter[] {
  if (!Array.isArray(characters) || characters.length === 0) return [];

  // Strip backend Context: lines (standalone or inline) so internal notes can never match
  const cleanDesc = (hydratedDescription || '')
    .split(/\r?\n/)
    .filter((line) => !/^context(?:\s*\/\s*participants)?\s*:/i.test(line.trim()))
    .map((line) => line.replace(/\bContext(?:\s*\/\s*Participants)?\s*:.*$/i, '').trim())
    .filter(Boolean)
    .join('\n');
  const searchableText = `${hydratedTitle || ''}\n${cleanDesc}`.trim();
  if (!searchableText) return [];

  const matches: Array<{ firstIndex: number; item: MentionedClueCharacter }> = [];
  const seenIds = new Set<string>();

  for (const ch of characters) {
    if (!ch || typeof ch !== 'object') continue;
    const chId = String(ch.id || ch.name || Math.random());
    if (seenIds.has(chId)) continue;

    const profile = (ch.profile_data || {}) as Record<string, any>;
    let pres: ReturnType<typeof getCleanCharacterPresentation> | null = null;
    try {
      pres = getCleanCharacterPresentation(ch, characters, { mode: 'print' });
    } catch {
      pres = null;
    }

    const guestName = String(
      pres?.guestName || profile.guest_name || ch.guestName || ''
    ).trim();
    const roleTitle = String(
      pres?.roleTitle || profile.role_title || ch.roleTitle || ch.archetype || ''
    ).trim();
    const fallbackName = String(pres?.displayName || ch.name || '').trim();
    const displayName = guestName || fallbackName || roleTitle;
    if (!displayName) continue;

    const rawFallbackAvatar =
      profile.standard_character_photo_url ||
      profile.avatar_url ||
      ch.avatar_url ||
      ch.photoUrl ||
      profile.outfit_image_url ||
      ch.image_url ||
      '';
    const resolvedFallback = rawFallbackAvatar
      ? resolveDisplayAvatarUrl(String(rawFallbackAvatar))
      : '';
    const photoUrl = pres?.characterPhotoUrl || resolvedFallback || null;

    // Build explicit search tokens (full guest name, first name >= 3 chars, and explicit role title)
    const tokenCandidates: string[] = [];
    if (guestName && guestName.length >= 3) {
      tokenCandidates.push(guestName);
      const firstWord = guestName.split(/\s+/)[0];
      if (
        firstWord &&
        firstWord.length >= 3 &&
        !GENERIC_ROLE_STOPWORDS.has(firstWord.toLowerCase())
      ) {
        tokenCandidates.push(firstWord);
      }
    }
    if (fallbackName && fallbackName.length >= 3 && fallbackName !== guestName) {
      const cleanFallback = fallbackName.replace(/\([^)]*\)/g, '').trim();
      if (cleanFallback.length >= 3 && !GENERIC_ROLE_STOPWORDS.has(cleanFallback.toLowerCase())) {
        tokenCandidates.push(cleanFallback);
      }
    }
    if (roleTitle && roleTitle.length >= 4) {
      tokenCandidates.push(roleTitle);
      const withoutThe = roleTitle.replace(/^the\s+/i, '').trim();
      if (
        withoutThe.length >= 4 &&
        !GENERIC_ROLE_STOPWORDS.has(withoutThe.toLowerCase())
      ) {
        tokenCandidates.push(withoutThe);
      }
    }

    let earliestIdx = -1;
    for (const token of tokenCandidates) {
      const rx = new RegExp(`(?<![A-Za-z0-9])${escapeRegexForName(token)}(?![A-Za-z0-9])`, 'i');
      const m = rx.exec(searchableText);
      if (m && (earliestIdx === -1 || m.index < earliestIdx)) {
        earliestIdx = m.index;
      }
    }

    if (earliestIdx !== -1) {
      seenIds.add(chId);
      const cleanRole =
        roleTitle && roleTitle.toLowerCase() !== displayName.toLowerCase()
          ? roleTitle
          : null;
      matches.push({
        firstIndex: earliestIdx,
        item: {
          id: chId,
          displayName,
          roleTitle: cleanRole,
          photoUrl,
          initials: getInitials(displayName),
          isVictim: Boolean(ch.is_victim),
        },
      });
    }
  }

  return matches
    .sort((a, b) => a.firstIndex - b.firstIndex)
    .slice(0, maxChips)
    .map((m) => m.item);
}

