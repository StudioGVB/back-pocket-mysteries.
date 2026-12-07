'use server';

import { revalidatePath } from 'next/cache';
import { getPackageInfoForMaxPlayers } from '@/utils/localization';
import { requireAdmin } from '@/utils/admin-auth';

export async function updatePublishingAction(
  mysteryId: string,
  prevState: any,
  formData: FormData
) {
  const { supabase } = await requireAdmin();

  const status = formData.get('status') as string;
  const adminOverrideQaGate = formData.get('admin_override_qa_gate') === 'true';

  if (status === 'published') {
    const [{ getCharactersByMysteryId, getMysteryById }, { loadPreLaunchQaSuiteFromSupabase }, { loadMysteryQaSuite, findUnresolvedTokensInTemplate }] =
      await Promise.all([
        import('@/services/mysteries'),
        import('@/lib/pack-qa-persistence'),
        import('@/lib/mystery-qa-store'),
      ]);

    const [{ data: mystery }, { count: charCount }, hydratedChars, hydratedMystery, dbQaSuite] =
      await Promise.all([
        supabase
          .from('mysteries')
          .select('max_players')
          .eq('id', mysteryId)
          .maybeSingle(),
        supabase
          .from('characters')
          .select('id', { count: 'exact', head: true })
          .eq('mystery_id', mysteryId),
        getCharactersByMysteryId(mysteryId),
        getMysteryById(mysteryId),
        loadPreLaunchQaSuiteFromSupabase(mysteryId).catch(() => null),
      ]);

    const pkgInfo = getPackageInfoForMaxPlayers(
      mystery?.max_players || (hydratedMystery as any)?.max_players
    );
    const actualChars = Math.max(charCount ?? 0, hydratedChars.length);

    // Gate 1: Required character count
    if (actualChars < pkgInfo.requiredCharacters) {
      return {
        error: `Cannot publish this ${pkgInfo.label} (${pkgInfo.rangeLabel}) mystery: it requires ${pkgInfo.requiredCharacters} characters, but currently has ${actualChars}. Please add ${pkgInfo.requiredCharacters - actualChars} more character(s) before publishing.`,
      };
    }

    const chars = (hydratedMystery as any)?.characters || hydratedChars || [];
    const clues = (hydratedMystery as any)?.clues || [];

    // Gate 2: Structural completeness (killer, victim, minimum clues)
    if (!chars.some((c: any) => String(c.plot_role || '').toLowerCase() === 'killer')) {
      return {
        error: 'Cannot publish: no character is assigned as the killer (plot_role = "killer").',
      };
    }
    if (!chars.some((c: any) => Boolean(c.is_victim))) {
      return {
        error: 'Cannot publish: no character is marked as the victim (is_victim = true).',
      };
    }
    if (clues.length < 6) {
      return {
        error: `Cannot publish: mystery has only ${clues.length} clue(s). At least 6 clues across Rounds 1–3 are required.`,
      };
    }

    // Gate 3: Fast deterministic unresolved token leak scan across premise, characters & clues (pre-hydration!)
    const sampleCorpus = [
      (hydratedMystery as any)?.description || '',
      ...chars.map((c: any) =>
        [c?.profile_data?.bio, ...(c?.profile_data?.act_bullets || [])].filter(Boolean).join(' ')
      ),
      ...clues.map((cl: any) => `${cl?.title || ''} ${cl?.description || ''}`),
    ].join('\n');
    const unresolvedTokens = findUnresolvedTokensInTemplate(sampleCorpus, chars);
    if (unresolvedTokens.length > 0) {
      return {
        error: `Cannot publish: found ${unresolvedTokens.length} unresolved placeholder token(s) (${unresolvedTokens.slice(0, 4).join(', ')}). Fix these before going live.`,
      };
    }

    // Gate 4: Pre-Launch QA Certification Gate (unless explicitly overridden by admin checkbox)
    if (!adminOverrideQaGate) {
      const qaSuite = (dbQaSuite || loadMysteryQaSuite(mysteryId)) as any;
      const isCertified =
        qaSuite?.status === 'completed' &&
        qaSuite?.performanceReview?.certificationStatus === 'certified' &&
        !(qaSuite?.runs || []).some((r: any) =>
          (r.issues || []).some((i: any) => i.severity === 'critical')
        );

      if (!isCertified) {
        const currentScore = qaSuite?.performanceReview?.overallReadinessScore ?? 0;
        return {
          error: `Cannot publish yet: Pre-Launch QA Certification has not passed (current score: ${currentScore}%). Run the Pre-Launch QA Stress Test above until Certified, or tick "Admin Override Gate" to publish manually.`,
        };
      }
    }
  }

  const { error } = await supabase
    .from('mysteries')
    .update({
      status: status as any,
      updated_at: new Date().toISOString(),
    })
    .eq('id', mysteryId);

  if (error) {
    return { error: error.message };
  }

  try {
    const { getCachedMysterySnapshot, cacheMysterySnapshot } = await import('@/lib/live-session-store');
    const cached = getCachedMysterySnapshot(mysteryId);
    if (cached) {
      cacheMysterySnapshot(mysteryId, {
        ...cached,
        status,
        updated_at: new Date().toISOString(),
      });
    }
    const { invalidateAdminMysteriesCache } = await import('@/services/admin');
    invalidateAdminMysteriesCache();
  } catch {
    // Non-fatal
  }

  revalidatePath(`/builder/mysteries/${mysteryId}/status`);
  revalidatePath('/', 'layout');
  return { success: true };
}

export async function updateMysteryRoundAction(
  mysteryId: string,
  round: number
) {
  const { supabase } = await requireAdmin();

  const { error } = await supabase
    .from('mysteries')
    .update({
      current_round: round,
      updated_at: new Date().toISOString(),
    } as any)
    .eq('id', mysteryId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/builder/mysteries/${mysteryId}/compile`);
  return { success: true };
}
