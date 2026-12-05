export interface GuestMysteryUsage {
  id: string;
  title: string;
}

/**
 * Extracts the set of archived guest IDs stored across auth user_metadata and profiles.avatar_config.
 * Works seamlessly both before and after the optional `guests.archived_at` column migration.
 */
export function getArchivedGuestIdSet(user?: any, profile?: any): Set<string> {
  const result = new Set<string>();
  const fromMeta = user?.user_metadata?.archived_guest_ids;
  if (Array.isArray(fromMeta)) {
    for (const val of fromMeta) {
      const clean = String(val || '').trim();
      if (clean) result.add(clean);
    }
  }
  const fromProfile = profile?.avatar_config?.archived_guest_ids;
  if (Array.isArray(fromProfile)) {
    for (const val of fromProfile) {
      const clean = String(val || '').trim();
      if (clean) result.add(clean);
    }
  }
  return result;
}

/**
 * Determines whether a manual or linked guest is currently archived.
 */
export function isGuestArchived(
  guest: {
    id?: string | null;
    connectionId?: string | null;
    guestUserId?: string | null;
    archived_at?: string | null;
  },
  archivedIds: Set<string>
): boolean {
  if (!guest) return false;
  if (guest.archived_at) return true;
  if (guest.id && archivedIds.has(String(guest.id))) return true;
  if (guest.connectionId && archivedIds.has(String(guest.connectionId))) return true;
  if (guest.guestUserId && archivedIds.has(String(guest.guestUserId))) return true;
  return false;
}
