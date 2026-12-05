'use server';

import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { Database } from '@/types/database';
import { createClient } from '@/utils/supabase/server';
import { generateGuestAvatarAction } from '@/app/actions/ai-guests';
import {
  extractAccentFromAvatarUrl,
  extractAgeFromAvatarUrl,
  computeAvatarPhysicalSignature,
  stripAiPhotoFromAvatarUrl,
} from '@/utils/avatar';
import { getAllCachedMysteries, updateCachedMysteryCharacters } from '@/lib/live-session-store';
import { splitGuestNameParts } from '@/utils/hydration';
import { getGuestMysteryUsageMapForUser } from '@/lib/guest-usage';
import { getArchivedGuestIdSet, type GuestMysteryUsage } from '@/utils/guest-archive';

export async function saveGuestAction(guestData: {
  name: string;
  email?: string;
  gender?: string;
  eye_color?: string;
  eyeColor?: string;
  height?: string;
  ethnicity?: string;
  avatar_url?: string;
  avatarUrl?: string;
  traits?: string[];
  bio?: string;
  [key: string]: any;
}) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    const incomingAvatarUrl = guestData.avatar_url ?? guestData.avatarUrl;
    const hasPreGeneratedAiPhoto =
      Boolean(guestData.preserveAiPhoto) &&
      typeof incomingAvatarUrl === 'string' &&
      (incomingAvatarUrl.includes('aiPhotoUrl=') ||
        incomingAvatarUrl.includes('/storage/v1/object/public/') ||
        incomingAvatarUrl.startsWith('/generated-avatars/'));

    if (guestData.preserveAiPhoto && guestData.name) {
      const { data: existingMatch } = await supabase
        .from('guests')
        .select('*')
        .eq('user_id', user.id)
        .ilike('name', guestData.name.trim())
        .maybeSingle();
      if (existingMatch) {
        return { guest: existingMatch };
      }
    }

    const rawAvatarUrl = hasPreGeneratedAiPhoto
      ? incomingAvatarUrl
      : stripAiPhotoFromAvatarUrl(incomingAvatarUrl);

    const insertPayload = {
      user_id: user.id,
      name: guestData.name,
      email: guestData.email,
      gender: guestData.gender,
      eye_color: guestData.eye_color ?? guestData.eyeColor,
      height: guestData.height,
      ethnicity: guestData.ethnicity,
      avatar_url: rawAvatarUrl,
      traits: guestData.traits ? guestData.traits.slice(0, 3) : undefined,
      bio: guestData.bio,
    };

    const { data, error } = await supabase
      .from('guests')
      .insert(insertPayload)
      .select()
      .single();

    if (error) {
      console.error('Error saving guest:', error);
      return { error: error.message };
    }

    // Generate AI standard profile photo when a character/guest is created (unless already pre-generated on landing page)
    let finalGuest = data;
    if (data && !hasPreGeneratedAiPhoto) {
      try {
        const aiRes = await generateGuestAvatarAction(data.id, data, {
          forceRegenerate: true,
        });
        if (aiRes?.publicUrl) {
          finalGuest = { ...data, avatar_url: aiRes.publicUrl };
        }
      } catch (aiErr) {
        console.error('Auto AI avatar generation on saveGuestAction failed:', aiErr);
      }
    }

    return { guest: finalGuest };
  } catch (error: any) {
    console.error('Unexpected error saving guest:', error);
    return { error: error.message || 'Unknown error' };
  }
}

export async function updateGuestAction(
  id: string,
  guestData: {
    name?: string;
    email?: string;
    gender?: string;
    eye_color?: string;
    eyeColor?: string;
    height?: string;
    ethnicity?: string;
    avatar_url?: string;
    avatarUrl?: string;
    traits?: string[];
    bio?: string;
    forceRegeneratePhoto?: boolean;
    [key: string]: any;
  }
) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Fetch existing guest row to compare physical appearance before vs after
    const { data: existingGuest } = await supabase
      .from('guests')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    const incomingEyeColor = guestData.eye_color ?? guestData.eyeColor;
    const incomingRawUrl = guestData.avatar_url ?? guestData.avatarUrl ?? existingGuest?.avatar_url ?? '';

    const prevSig = existingGuest
      ? computeAvatarPhysicalSignature(existingGuest.avatar_url, {
          gender: existingGuest.gender,
          eyeColor: existingGuest.eye_color,
          height: existingGuest.height,
          ethnicity: existingGuest.ethnicity,
        })
      : '';

    const nextSig = computeAvatarPhysicalSignature(incomingRawUrl, {
      gender: guestData.gender ?? existingGuest?.gender,
      eyeColor: incomingEyeColor ?? existingGuest?.eye_color,
      height: guestData.height ?? existingGuest?.height,
      ethnicity: guestData.ethnicity ?? existingGuest?.ethnicity,
    });

    const physicalChanged = prevSig !== nextSig;
    const missingAiPhoto = !String(incomingRawUrl).includes('aiPhotoUrl=');
    const shouldRegeneratePhoto =
      Boolean(guestData.forceRegeneratePhoto) || physicalChanged || missingAiPhoto;

    const cleanUrlForUpdate = shouldRegeneratePhoto
      ? stripAiPhotoFromAvatarUrl(incomingRawUrl)
      : incomingRawUrl;

    const updatePayload = {
      name: guestData.name,
      email: guestData.email,
      gender: guestData.gender,
      eye_color: incomingEyeColor,
      height: guestData.height,
      ethnicity: guestData.ethnicity,
      avatar_url: cleanUrlForUpdate,
      traits: guestData.traits ? guestData.traits.slice(0, 3) : undefined,
      bio: guestData.bio,
    };

    const { data, error } = await supabase
      .from('guests')
      .update(updatePayload)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      console.error('Error updating guest:', error);
      return { error: error.message };
    }

    // Automatically regenerate AI character photo whenever physical changes are saved or photo is missing
    let finalGuest = data;
    if (data && shouldRegeneratePhoto) {
      try {
        const aiRes = await generateGuestAvatarAction(data.id, data, {
          forceRegenerate: physicalChanged || Boolean(guestData.forceRegeneratePhoto),
        });
        if (aiRes?.publicUrl) {
          finalGuest = { ...data, avatar_url: aiRes.publicUrl };
        }
      } catch (aiErr) {
        console.error('Auto AI avatar generation on updateGuestAction failed:', aiErr);
      }
    }

    // Always propagate the updated guest's accent, age, gender, name, and avatar_url to assigned characters
    try {
      const updatedUrl = finalGuest?.avatar_url || updatePayload.avatar_url || '';
      const resolvedAccent =
        guestData.accent || extractAccentFromAvatarUrl(updatedUrl) || undefined;
      const resolvedAge =
        guestData.age || extractAgeFromAvatarUrl(updatedUrl) || undefined;

      const { data: userMysteries } = await supabase
        .from('mysteries')
        .select('id')
        .eq('created_by', user.id);

      const mysteryIds = (userMysteries || []).map((m: any) => m.id);
      if (mysteryIds.length > 0) {
        const { data: allChars } = await supabase
          .from('characters')
          .select('id, mystery_id, profile_data')
          .in('mystery_id', mysteryIds);

        for (const ch of allChars || []) {
          const pd = (ch.profile_data as any) || {};
          if (
            pd.guest_id === id ||
            (finalGuest?.name &&
              pd.guest_name &&
              String(pd.guest_name).toLowerCase() === String(finalGuest.name).toLowerCase())
          ) {
            const parsedUpdatedName = splitGuestNameParts(finalGuest?.name || pd.guest_name);
            const nextPd: Record<string, any> = {
              ...pd,
              guest_id: id,
              guest_name: parsedUpdatedName.fullName || finalGuest?.name || pd.guest_name,
              name: parsedUpdatedName.fullName || finalGuest?.name || pd.name,
              first_name: parsedUpdatedName.firstName,
              last_name: parsedUpdatedName.lastName,
              avatar_url: updatedUrl || pd.avatar_url,
              ...(resolvedAccent ? { accent: resolvedAccent } : {}),
              ...(resolvedAge ? { age: resolvedAge } : {}),
              ...(finalGuest?.gender ? { gender: finalGuest.gender } : {}),
            };
            if (shouldRegeneratePhoto) {
              delete nextPd.standard_character_photo_url;
              delete nextPd.standard_character_photo_hash;
              delete nextPd.outfit_image_url;
            }
            await supabase
              .from('characters')
              .update({ profile_data: nextPd })
              .eq('id', ch.id);
          }
        }
      }

      const allCached = getAllCachedMysteries();
      for (const cachedMystery of allCached || []) {
        const mId = cachedMystery?.id;
        if (!mId) continue;
        if (cachedMystery?.created_by && cachedMystery.created_by !== user.id) {
          continue;
        }
        const chars = cachedMystery?.characters || [];
        let changed = false;
        const nextChars = chars.map((c: any) => {
          const pd = c.profile_data || {};
          if (
            pd.guest_id === id ||
            (finalGuest?.name &&
              pd.guest_name &&
              String(pd.guest_name).toLowerCase() === String(finalGuest.name).toLowerCase())
          ) {
            changed = true;
            const parsedUpdatedName = splitGuestNameParts(finalGuest?.name || pd.guest_name);
            const nextPd: Record<string, any> = {
              ...pd,
              guest_id: id,
              guest_name: parsedUpdatedName.fullName || finalGuest?.name || pd.guest_name,
              name: parsedUpdatedName.fullName || finalGuest?.name || pd.name,
              first_name: parsedUpdatedName.firstName,
              last_name: parsedUpdatedName.lastName,
              avatar_url: updatedUrl || pd.avatar_url,
              ...(resolvedAccent ? { accent: resolvedAccent } : {}),
              ...(resolvedAge ? { age: resolvedAge } : {}),
              ...(finalGuest?.gender ? { gender: finalGuest.gender } : {}),
            };
            if (shouldRegeneratePhoto) {
              delete nextPd.standard_character_photo_url;
              delete nextPd.standard_character_photo_hash;
              delete nextPd.outfit_image_url;
            }
            return {
              ...c,
              profile_data: nextPd,
            };
          }
          return c;
        });
        if (changed) {
          updateCachedMysteryCharacters(mId, nextChars);
        }
      }
    } catch (propErr) {
      console.error('Error propagating guest update to characters:', propErr);
    }

    return { guest: finalGuest };
  } catch (error: any) {
    console.error('Unexpected error updating guest:', error);
    return { error: error.message || 'Unknown error' };
  }
}

async function persistArchivedGuestIds(
  supabase: any,
  user: any,
  nextArchivedIds: string[]
) {
  const uniqueIds = Array.from(new Set(nextArchivedIds.filter(Boolean)));

  // 1. Persist in profiles.avatar_config (read fresh from DB on every render, zero JWT cache delay)
  try {
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('avatar_config')
      .eq('id', user.id)
      .maybeSingle();

    const prevConfig =
      existingProfile?.avatar_config && typeof existingProfile.avatar_config === 'object'
        ? existingProfile.avatar_config
        : {};

    await supabase
      .from('profiles')
      .update({
        avatar_config: {
          ...prevConfig,
          archived_guest_ids: uniqueIds,
        },
      })
      .eq('id', user.id);
  } catch (profileErr) {
    console.error('Non-fatal error persisting archived_guest_ids to profiles:', profileErr);
  }

  // 2. Also persist in Supabase auth user_metadata for instant access anywhere auth.getUser() is called
  try {
    await supabase.auth.updateUser({
      data: {
        archived_guest_ids: uniqueIds,
      },
    });
    const g = globalThis as unknown as {
      __bpmVerifiedUserCache?: Map<string, { user: any; expiresAt: number }>;
    };
    g.__bpmVerifiedUserCache?.clear();
  } catch (metaErr) {
    console.error('Non-fatal error persisting archived_guest_ids to user_metadata:', metaErr);
  }

  return uniqueIds;
}

export async function checkGuestUsageAction(params: {
  id: string;
  name?: string | null;
  connectionId?: string | null;
  guestUserId?: string | null;
}): Promise<{ usedInMysteries: GuestMysteryUsage[]; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { usedInMysteries: [], error: 'Not authenticated' };
    }

    const usageMap = await getGuestMysteryUsageMapForUser(supabase, user, [
      {
        id: params.id,
        name: params.name,
        connectionId: params.connectionId,
        guestUserId: params.guestUserId,
      },
    ]);

    return { usedInMysteries: usageMap[String(params.id)] || [] };
  } catch (error: any) {
    console.error('Error checking guest usage:', error);
    return { usedInMysteries: [], error: error.message || 'Unknown error' };
  }
}

export async function archiveGuestAction(guestIdOrIds: string | string[]) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    const idsToArchive = (Array.isArray(guestIdOrIds) ? guestIdOrIds : [guestIdOrIds])
      .map((id) => String(id || '').trim())
      .filter(Boolean);

    if (idsToArchive.length === 0) {
      return { error: 'Missing guest ID' };
    }

    const { data: profile } = await (supabase as any)
      .from('profiles')
      .select('avatar_config')
      .eq('id', user.id)
      .maybeSingle();

    const currentArchived = getArchivedGuestIdSet(user, profile);
    idsToArchive.forEach((id) => currentArchived.add(id));

    const nextIds = await persistArchivedGuestIds(
      supabase,
      user,
      Array.from(currentArchived)
    );

    // Best-effort sync to optional `guests.archived_at` column if migrated
    try {
      await (supabase as any)
        .from('guests')
        .update({ archived_at: new Date().toISOString() })
        .in('id', idsToArchive)
        .eq('user_id', user.id);
    } catch {
      // Column may not exist yet in DB; profiles.avatar_config & user_metadata hold the archive state
    }

    revalidatePath('/[locale]/account/profile', 'page');
    revalidatePath('/[locale]/account', 'page');

    return { success: true, archivedGuestIds: nextIds };
  } catch (error: any) {
    console.error('Unexpected error archiving guest:', error);
    return { error: error.message || 'Unknown error' };
  }
}

export async function unarchiveGuestAction(guestIdOrIds: string | string[]) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    const idsToRestore = new Set(
      (Array.isArray(guestIdOrIds) ? guestIdOrIds : [guestIdOrIds])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    );

    const { data: profile } = await (supabase as any)
      .from('profiles')
      .select('avatar_config')
      .eq('id', user.id)
      .maybeSingle();

    const currentArchived = getArchivedGuestIdSet(user, profile);
    idsToRestore.forEach((id) => currentArchived.delete(id));

    const nextIds = await persistArchivedGuestIds(
      supabase,
      user,
      Array.from(currentArchived)
    );

    // Best-effort sync to optional `guests.archived_at` column if migrated
    try {
      await (supabase as any)
        .from('guests')
        .update({ archived_at: null })
        .in('id', Array.from(idsToRestore))
        .eq('user_id', user.id);
    } catch {
      // Ignore if column not migrated yet
    }

    revalidatePath('/[locale]/account/profile', 'page');
    revalidatePath('/[locale]/account', 'page');

    return { success: true, archivedGuestIds: nextIds };
  } catch (error: any) {
    console.error('Unexpected error restoring guest:', error);
    return { error: error.message || 'Unknown error' };
  }
}

export async function removeGuestAction(id: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: 'Not authenticated' };
    }

    // Check if this guest is cast in any mystery created/purchased by the host
    const { data: guestRow } = await supabase
      .from('guests')
      .select('id, name')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    const usageMap = await getGuestMysteryUsageMapForUser(supabase, user, [
      { id, name: guestRow?.name || null },
    ]);
    const usedInMysteries = usageMap[String(id)] || [];

    if (usedInMysteries.length > 0) {
      const mysteryNames = usedInMysteries.map((m) => m.title).join(', ');
      return {
        error: `This guest is used in ${mysteryNames}. Archive them instead so your existing mystery stays intact.`,
        code: 'USED_IN_MYSTERY' as const,
        usedInMysteries,
      };
    }

    const { error } = await supabase
      .from('guests')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      console.error('Error removing guest:', error);
      return { error: error.message };
    }

    // Clean up archived_guest_ids if this ID was previously archived
    try {
      const { data: profile } = await (supabase as any)
        .from('profiles')
        .select('avatar_config')
        .eq('id', user.id)
        .maybeSingle();
      const currentArchived = getArchivedGuestIdSet(user, profile);
      if (currentArchived.has(String(id))) {
        currentArchived.delete(String(id));
        await persistArchivedGuestIds(supabase, user, Array.from(currentArchived));
      }
    } catch {
      // non-fatal
    }

    revalidatePath('/[locale]/account/profile', 'page');
    revalidatePath('/[locale]/account', 'page');

    return { success: true };
  } catch (error: any) {
    console.error('Unexpected error removing guest:', error);
    return { error: error.message || 'Unknown error' };
  }
}
