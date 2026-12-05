import {
  getAllCachedMysteries,
  getPaidMysteryIdsForUserInStore,
  getStoredGameSession,
  isSessionTransferredAwayFromUser,
} from '@/lib/live-session-store';
import type { GuestMysteryUsage } from '@/utils/guest-archive';

export interface UsageCheckGuestInput {
  id: string;
  name?: string | null;
  connectionId?: string | null;
  guestUserId?: string | null;
}

/**
 * Finds all mysteries created/owned/purchased by `user` that currently cast any of the given guests.
 * Checks both Supabase (`mysteries`, `orders`, `characters`) and the local/cached live mystery store.
 */
export async function getGuestMysteryUsageMapForUser(
  supabase: any,
  user: { id: string; email?: string | null },
  guests: UsageCheckGuestInput[]
): Promise<Record<string, GuestMysteryUsage[]>> {
  const usageMap: Record<string, GuestMysteryUsage[]> = {};
  if (!user?.id || guests.length === 0) return usageMap;

  const normalizedGuests = guests.map((g) => ({
    key: String(g.id),
    ids: new Set(
      [g.id, g.connectionId, g.guestUserId]
        .filter(Boolean)
        .map((val) => String(val).trim().toLowerCase())
    ),
    nameLower: String(g.name || '').trim().toLowerCase(),
  }));

  const addUsage = (guestKey: string, mysteryId: string, mysteryTitle: string) => {
    const cleanTitle = (mysteryTitle || 'Untitled Mystery').trim();
    if (!usageMap[guestKey]) usageMap[guestKey] = [];
    const titleLower = cleanTitle.toLowerCase();
    const alreadyExists = usageMap[guestKey].some(
      (item) => item.id === mysteryId || item.title.trim().toLowerCase() === titleLower
    );
    if (!alreadyExists) {
      usageMap[guestKey].push({ id: mysteryId, title: cleanTitle });
    }
  };

  const inspectCharactersForMystery = (
    mysteryId: string,
    mysteryTitle: string,
    characters: Array<{ profile_data?: any }>
  ) => {
    if (!Array.isArray(characters) || characters.length === 0) return;

    const sess = getStoredGameSession(mysteryId);
    if (isSessionTransferredAwayFromUser(sess, user.id, user.email)) {
      return;
    }

    for (const ch of characters) {
      const pd = (ch?.profile_data as Record<string, any>) || {};
      const charGuestIds = [
        pd.guest_id,
        pd.assigned_guest_id,
        pd.guest_user_id,
      ]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase());

      const charGuestNames = [
        pd.guest_name,
        pd.assigned_guest_name,
      ]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase());

      if (charGuestIds.length === 0 && charGuestNames.length === 0) continue;

      for (const ng of normalizedGuests) {
        const idMatch = charGuestIds.some((cid) => ng.ids.has(cid));
        const nameMatch =
          Boolean(ng.nameLower) &&
          charGuestNames.some((cname) => cname === ng.nameLower);

        if (idMatch || nameMatch) {
          addUsage(ng.key, mysteryId, mysteryTitle);
        }
      }
    }
  };

  // 1. Check Supabase DB mysteries owned or ordered by this user
  try {
    const [{ data: ownedMysteries }, { data: userOrders }] = await Promise.all([
      supabase
        .from('mysteries')
        .select('id, title, created_by')
        .eq('created_by', user.id),
      supabase
        .from('orders')
        .select('mystery_id')
        .eq('user_id', user.id),
    ]);

    const mysteryTitleById = new Map<string, string>();
    for (const m of ownedMysteries || []) {
      if (m?.id) {
        mysteryTitleById.set(String(m.id), m.title || 'Custom Mystery');
      }
    }

    const missingOrderedIds: string[] = [];
    for (const o of userOrders || []) {
      const mId = o?.mystery_id ? String(o.mystery_id) : '';
      if (mId && !mysteryTitleById.has(mId)) {
        missingOrderedIds.push(mId);
      }
    }

    if (missingOrderedIds.length > 0) {
      const { data: orderedMysteries } = await supabase
        .from('mysteries')
        .select('id, title')
        .in('id', missingOrderedIds);
      for (const m of orderedMysteries || []) {
        if (m?.id) {
          mysteryTitleById.set(String(m.id), m.title || 'Custom Mystery');
        }
      }
    }

    const allDbMysteryIds = Array.from(mysteryTitleById.keys());
    if (allDbMysteryIds.length > 0) {
      const { data: charRows } = await supabase
        .from('characters')
        .select('id, mystery_id, profile_data')
        .in('mystery_id', allDbMysteryIds);

      const charsByMysteryId = new Map<string, Array<{ profile_data?: any }>>();
      for (const row of charRows || []) {
        const mId = String(row.mystery_id);
        if (!charsByMysteryId.has(mId)) charsByMysteryId.set(mId, []);
        charsByMysteryId.get(mId)!.push(row);
      }

      for (const [mId, chars] of charsByMysteryId.entries()) {
        inspectCharactersForMystery(
          mId,
          mysteryTitleById.get(mId) || 'Custom Mystery',
          chars
        );
      }
    }
  } catch (err) {
    console.error('Error checking DB mystery usage for guests:', err);
  }

  // 2. Check cached / isolated customer mysteries in live-session-store
  try {
    const paidIds = new Set<string>(
      getPaidMysteryIdsForUserInStore(user.id, user.email)
    );
    const cachedMysteries = getAllCachedMysteries();
    for (const m of cachedMysteries || []) {
      if (!m?.id) continue;
      const mId = String(m.id);
      const sess = getStoredGameSession(mId);
      const belongsToUser =
        m.created_by === user.id ||
        paidIds.has(mId) ||
        sess?.hostUserId === user.id ||
        sess?.paidByUserId === user.id;
      if (!belongsToUser) continue;

      inspectCharactersForMystery(
        mId,
        m.title || 'Custom Mystery',
        Array.isArray(m.characters) ? m.characters : []
      );
    }
  } catch (err) {
    console.error('Error checking cached mystery usage for guests:', err);
  }

  return usageMap;
}
