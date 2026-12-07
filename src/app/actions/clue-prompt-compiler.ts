'use server';

import { GoogleGenerativeAI } from '@google/generative-ai';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { requireAdmin } from '@/utils/admin-auth';
import { inferClueFormat } from '@/utils/clue-format';
import { getCharacterRoleTitle } from '@/utils/hydration';
import {
  AudioLineDirection,
  CluePromptSpec,
  compileCluePromptSpecDeterministically,
  embedCluePromptSpec,
  inferClueModality,
} from '@/utils/clue-prompt-spec';

export interface CompileCluePromptInput {
  mysteryId: string;
  clueId?: string;
  clueTitle: string;
  clueFormat?: string | null;
  clueDescription?: string | null;
  shortPrompt?: string | null;
  existingGenerationPrompt?: string | null;
  /** Optional explicit overrides from admin form */
  setting?: string;
  actionEmotion?: string;
  mustHaveProps?: string[];
  cameraStyle?: string;
  recordingType?: string;
  overallTone?: string;
  persistToDb?: boolean;
}

export async function compileCluePromptWithAiAction(
  input: CompileCluePromptInput
): Promise<{
  success: boolean;
  spec?: CluePromptSpec;
  usedAi?: boolean;
  error?: string;
}> {
  try {
    await requireAdmin();
    const supabase = await createClient();

    const [{ data: mystery }, { data: charsData }, { data: clueRow }] = await Promise.all([
      supabase
        .from('mysteries')
        .select('id, title, theme, description, spice_level')
        .eq('id', input.mysteryId)
        .maybeSingle(),
      supabase
        .from('characters')
        .select('id, name, gender, plot_role, is_victim, profile_data')
        .eq('mystery_id', input.mysteryId),
      input.clueId
        ? supabase
            .from('clues')
            .select('id, title, description, format, round_number, generation_prompt, internal_notes')
            .eq('id', input.clueId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const characters = charsData || [];
    const roleTokens = characters
      .map((c: any) => {
        const r = getCharacterRoleTitle(c);
        return r ? `{{${r}}}` : null;
      })
      .filter(Boolean) as string[];

    const resolvedFormat =
      input.clueFormat || clueRow?.format || inferClueFormat({
        title: input.clueTitle || clueRow?.title || '',
        description: input.clueDescription || clueRow?.description || '',
        internal_notes: clueRow?.internal_notes || '',
      });
    const modality = inferClueModality(resolvedFormat, clueRow);
    const sourceShort = (input.shortPrompt || '').trim();
    const sourceLegacy = (input.existingGenerationPrompt || clueRow?.generation_prompt || '').trim();
    const sourceDesc = (input.clueDescription || clueRow?.description || '').trim();
    const spiceCeiling = (mystery?.spice_level || 'mild') as 'clean' | 'mild' | 'spicy' | 'filthy';
    const roundNumber = clueRow?.round_number ?? null;

    let compiledSpec: CluePromptSpec;
    let usedAi = false;

    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (apiKey) {
      try {
        const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
          model: 'gemini-2.5-flash',
        });

        const castRosterSummary = characters
          .map((c: any) => {
            const role = getCharacterRoleTitle(c);
            const pd = (c.profile_data || {}) as Record<string, any>;
            return `- {{${role}}} (Default Gender: ${c.gender || 'adaptable'}, Plot Role: ${c.plot_role || 'suspect'}, Outfit: ${pd.outfit || pd.costume || 'theme attire'})`;
          })
          .join('\n');

        const compilerPrompt = `You are a Senior Murder Mystery Clue Prompt Architect for Back Pocket Mysteries.
Your job is to produce a CRYSTAL-CLEAR Two-Layer Clue Prompt Specification for an admin-only Base Pack blueprint.

MYSTERY: "${mystery?.title || 'Murder Mystery'}"
THEME / SETTING: "${mystery?.theme || 'Upscale party venue'}"
SPICE CEILING: "${spiceCeiling}"
CLUE ROUND: ${roundNumber ? `Round ${roundNumber}` : 'General'}
OFFICIAL CAST ROLE TOKENS (USE ONLY THESE EXACT TOKENS — NEVER INVENT NAMES OR GENERIC DESCRIPTIONS LIKE "a man in a suit" OR "a dark-haired woman"):
${castRosterSummary || '(No characters defined yet)'}

CLUE TITLE: "${input.clueTitle || clueRow?.title || ''}"
CLUE FORMAT: "${resolvedFormat}" (Modality: ${modality})
CLUE DESCRIPTION / SCRIPT:
"""
${sourceDesc || '(Empty)'}
"""
HUMAN SHORT BRIEF (if provided): "${sourceShort || '(None — derive a clear 1-sentence brief from the clue)'}"
EXISTING LEGACY PROMPT (if provided): "${sourceLegacy || '(None)'}"
${input.setting ? `ADMIN SETTING HINT: "${input.setting}"` : ''}
${input.actionEmotion ? `ADMIN ACTION/EMOTION HINT: "${input.actionEmotion}"` : ''}
${input.mustHaveProps?.length ? `ADMIN MUST-HAVE PROPS: ${JSON.stringify(input.mustHaveProps)}` : ''}
${input.cameraStyle ? `ADMIN CAMERA STYLE: "${input.cameraStyle}"` : ''}
${input.recordingType ? `ADMIN RECORDING TYPE: "${input.recordingType}"` : ''}
${input.overallTone ? `ADMIN OVERALL TONE: "${input.overallTone}"` : ''}

STRICT RULES:
1. "shortPrompt" MUST be 1 crisp, plain-English sentence (max 28 words) that a human admin can read in 3 seconds to see EXACTLY what the photo/audio/text clue shows or proves (using exact {{Role}} tokens like "{{The Wife}} and {{The Best Friend}} arguing in the kitchen with a bottle of red wine on the table." or "Late-night SMS thread between {{The Husband}} and {{The Mistress}} proving they planned to meet at 10:15 PM."). ZERO AI jargon in shortPrompt!
2. "castRoles" MUST list ONLY the exact {{Role}} tokens from the Official Cast list who physically appear in frame (photo), speak (audio), or are explicitly referenced/involved (text). Use [] if prop/environment only.
3. NEVER hardcode hair color, skin tone, ethnicity, gender nouns ("man"/"woman"), or specific clothing! Reference {{Role}} tokens so the mystery adapts seamlessly to any friend group.
4. For PHOTO modality: populate "setting", "actionEmotion", "mustHaveProps" (array of every required visible object/clue detail), and "cameraStyle".
5. For AUDIO modality: populate "recordingType", "overallTone", and "lineDirections" ({ "speaker": "{{Role}}", "emotion": "<emotion>", "deliveryNote": "<cue>", "pauseAfterMs": <150-650> }).
6. For TEXT modality (chat, receipt, document, search_log, social_post, handwritten_note, medical_rx, call_sheet): populate:
   - "keyFactsToInclude": array of every concrete fact, clock timestamp (e.g. "10:15 PM"), dollar amount, room, or evidence detail that MUST appear in the clue text.
   - "voiceTone": concise in-world voice/tone (e.g. "Panicked late-night texts", "Cold toxicology slip", "Petty reality-TV draft").
   - "mustAvoidSpoilers": array of guardrails (e.g. "Do not reveal the killer in Round 1/2", "Victim cannot send texts after Time of Death").

Respond with VALID JSON ONLY:
{
  "shortPrompt": "<1 crisp human-readable sentence using {{Role}} tokens>",
  "castRoles": ["{{Role}}"],
  "setting": "<concise physical location for photo, or null>",
  "actionEmotion": "<what characters are doing & feeling, or null>",
  "mustHaveProps": ["<every required visible object/detail>"],
  "cameraStyle": "<camera angle/lighting style for photo, or null>",
  "recordingType": "<audio recording format, or null>",
  "overallTone": "<overall audio emotional vibe & pacing, or null>",
  "lineDirections": [
    { "speaker": "{{Role}}", "emotion": "<emotion>", "deliveryNote": "<cue>", "pauseAfterMs": 260 }
  ],
  "keyFactsToInclude": ["<concrete timestamp, amount, room, or fact that MUST appear in text clue>"],
  "voiceTone": "<in-world writing tone for text clue, or null>",
  "mustAvoidSpoilers": ["<spoiler or timeline guardrail>"]
}`;

        const res = await model.generateContent({
          contents: [{ role: 'user', parts: [{ text: compilerPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 1200,
          },
        });

        const parsed = JSON.parse(
          res.response
            .text()
            .trim()
            .replace(/^```json\s*/i, '')
            .replace(/\s*```$/i, '')
        );

        const validRolesSet = new Set(roleTokens.map((r) => r.toLowerCase()));
        const cleanCastRoles: string[] = Array.isArray(parsed.castRoles)
          ? parsed.castRoles
              .map((r: any) => String(r || '').trim())
              .map((r: string) => (r.startsWith('{{') ? r : `{{${r}}}`))
              .filter((r: string) => validRolesSet.size === 0 || validRolesSet.has(r.toLowerCase()))
          : [];

        const cleanLineDirections: AudioLineDirection[] | undefined =
          modality === 'audio' && Array.isArray(parsed.lineDirections)
            ? parsed.lineDirections
                .filter((ld: any) => ld && ld.speaker)
                .map((ld: any) => ({
                  speaker: String(ld.speaker).trim(),
                  emotion: String(ld.emotion || 'natural dramatic delivery').trim(),
                  deliveryNote: ld.deliveryNote ? String(ld.deliveryNote).trim() : undefined,
                  pauseAfterMs:
                    typeof ld.pauseAfterMs === 'number' && ld.pauseAfterMs >= 100 && ld.pauseAfterMs <= 1200
                      ? Math.round(ld.pauseAfterMs)
                      : 280,
                }))
            : undefined;

        compiledSpec = compileCluePromptSpecDeterministically({
          modality,
          clueFormat: resolvedFormat,
          clueTitle: input.clueTitle || clueRow?.title || '',
          clueDescription: sourceDesc,
          shortPrompt: String(parsed.shortPrompt || sourceShort || sourceLegacy || input.clueTitle).trim(),
          castRoles: cleanCastRoles,
          setting: parsed.setting || input.setting || undefined,
          actionEmotion: parsed.actionEmotion || input.actionEmotion || undefined,
          mustHaveProps: Array.isArray(parsed.mustHaveProps)
            ? parsed.mustHaveProps.map((p: any) => String(p).trim()).filter(Boolean)
            : input.mustHaveProps,
          cameraStyle: parsed.cameraStyle || input.cameraStyle || undefined,
          recordingType: parsed.recordingType || input.recordingType || undefined,
          overallTone: parsed.overallTone || input.overallTone || undefined,
          lineDirections: cleanLineDirections,
          keyFactsToInclude: Array.isArray(parsed.keyFactsToInclude)
            ? parsed.keyFactsToInclude.map((f: any) => String(f).trim()).filter(Boolean)
            : undefined,
          voiceTone: parsed.voiceTone ? String(parsed.voiceTone).trim() : undefined,
          mustAvoidSpoilers: Array.isArray(parsed.mustAvoidSpoilers)
            ? parsed.mustAvoidSpoilers.map((s: any) => String(s).trim()).filter(Boolean)
            : undefined,
          spiceCeiling,
          roundNumber,
          mysterySetting: mystery?.theme || undefined,
        });
        usedAi = true;
      } catch (aiErr) {
        console.warn('[clue-prompt-compiler] AI compile fallback to deterministic:', aiErr);
        compiledSpec = compileCluePromptSpecDeterministically({
          modality,
          clueFormat: resolvedFormat,
          clueTitle: input.clueTitle || clueRow?.title || '',
          clueDescription: sourceDesc,
          shortPrompt: sourceShort || sourceLegacy || input.clueTitle || 'Evidence clue',
          setting: input.setting,
          actionEmotion: input.actionEmotion,
          mustHaveProps: input.mustHaveProps,
          cameraStyle: input.cameraStyle,
          recordingType: input.recordingType,
          overallTone: input.overallTone,
          spiceCeiling,
          roundNumber,
          mysterySetting: mystery?.theme || undefined,
        });
      }
    } else {
      compiledSpec = compileCluePromptSpecDeterministically({
        modality,
        clueFormat: resolvedFormat,
        clueTitle: input.clueTitle || clueRow?.title || '',
        clueDescription: sourceDesc,
        shortPrompt: sourceShort || sourceLegacy || input.clueTitle || 'Evidence clue',
        setting: input.setting,
        actionEmotion: input.actionEmotion,
        mustHaveProps: input.mustHaveProps,
        cameraStyle: input.cameraStyle,
        recordingType: input.recordingType,
        overallTone: input.overallTone,
        spiceCeiling,
        roundNumber,
        mysterySetting: mystery?.theme || undefined,
      });
    }

    if (input.persistToDb && input.clueId && clueRow) {
      const updatedNotes = embedCluePromptSpec(clueRow.internal_notes, compiledSpec);
      const { error: updErr } = await supabase
        .from('clues')
        .update({
          generation_prompt: compiledSpec.fullAiPrompt,
          internal_notes: updatedNotes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.clueId);
      if (updErr) {
        throw new Error(updErr.message);
      }
      try {
        revalidatePath(`/builder/mysteries/${input.mysteryId}/clues`);
        revalidatePath(`/builder/mysteries/${input.mysteryId}/screen`);
      } catch {
        // safe in detached contexts
      }
    }

    return {
      success: true,
      spec: compiledSpec,
      usedAi,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to compile clue prompt spec.',
    };
  }
}

export async function saveCluePromptSpecAction(
  clueId: string,
  mysteryId: string,
  spec: CluePromptSpec
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
    const supabase = await createClient();
    const { data: clueRow, error: fetchErr } = await supabase
      .from('clues')
      .select('id, internal_notes')
      .eq('id', clueId)
      .single();

    if (fetchErr || !clueRow) {
      return { success: false, error: fetchErr?.message || 'Clue not found' };
    }

    const updatedNotes = embedCluePromptSpec(clueRow.internal_notes, {
      ...spec,
      version: 1,
      syncedAt: new Date().toISOString(),
    });

    const { error: updErr } = await supabase
      .from('clues')
      .update({
        generation_prompt: spec.fullAiPrompt,
        internal_notes: updatedNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', clueId);

    if (updErr) {
      return { success: false, error: updErr.message };
    }

    try {
      revalidatePath(`/builder/mysteries/${mysteryId}/clues`);
      revalidatePath(`/builder/mysteries/${mysteryId}/screen`);
    } catch {
      // ignore
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save clue prompt spec.' };
  }
}

export async function upgradeMysteryCluePromptsAction(
  mysteryId: string
): Promise<{
  success: boolean;
  upgradedCount: number;
  totalClues: number;
  error?: string;
}> {
  try {
    await requireAdmin();
    const supabase = await createClient();
    const { data: clues, error } = await supabase
      .from('clues')
      .select('id, title, description, format, generation_prompt, internal_notes')
      .eq('mystery_id', mysteryId)
      .order('round_number', { ascending: true });

    if (error || !clues) {
      return { success: false, upgradedCount: 0, totalClues: 0, error: error?.message || 'No clues found' };
    }

    let upgradedCount = 0;
    for (const clue of clues) {
      const res = await compileCluePromptWithAiAction({
        mysteryId,
        clueId: clue.id,
        clueTitle: clue.title || 'Clue',
        clueFormat: clue.format,
        clueDescription: clue.description,
        existingGenerationPrompt: clue.generation_prompt,
        persistToDb: true,
      });
      if (res.success) {
        upgradedCount++;
      }
    }

    try {
      revalidatePath(`/builder/mysteries/${mysteryId}/clues`);
      revalidatePath(`/builder/mysteries/${mysteryId}/screen`);
    } catch {
      // ignore
    }

    return {
      success: true,
      upgradedCount,
      totalClues: clues.length,
    };
  } catch (err: any) {
    return {
      success: false,
      upgradedCount: 0,
      totalClues: 0,
      error: err?.message || 'Failed to upgrade mystery clue prompts.',
    };
  }
}
