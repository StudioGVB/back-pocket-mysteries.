import fs from 'fs';
import path from 'path';
import { QA_GUEST_SETS, SyntheticTestGuest } from '../src/lib/qa-synthetic-guests';

// Load GEMINI_API_KEY from .env.local if not already in process.env
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
if (!API_KEY) {
  console.error('❌ Missing GEMINI_API_KEY in .env.local or environment.');
  process.exit(1);
}

const FORCE = process.argv.includes('--force');
const CONCURRENCY = 4;

async function generateOneHeadshot(guest: SyntheticTestGuest, index: number, total: number) {
  const relPath = guest.avatar_url.replace(/^\/+/, '');
  const outPath = path.join(process.cwd(), 'public', relPath);
  const outDir = path.dirname(outPath);
  fs.mkdirSync(outDir, { recursive: true });

  if (!FORCE && fs.existsSync(outPath) && fs.statSync(outPath).size > 12000) {
    console.log(`[${index + 1}/${total}] ⏭️  Exists: ${relPath}`);
    return { ok: true, skipped: true };
  }

  const prompt = `${guest.headshotPrompt}
STRICT PHOTOGRAPHY REQUIREMENTS:
- Clear, unobstructed front-facing head-and-shoulders casual photo of ONE single real person looking toward the camera.
- Authentic natural skin texture, realistic smartphone camera lighting, wearing ordinary everyday casual clothing (NO costumes, NO vintage outfits, NO party props).
- Square 1:1 composition centered on face and shoulders.
- ABSOLUTELY NO text, NO borders, NO watermarks, NO split frames, NO cartoon/illustrated style — 100% candid photorealistic photograph.`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseModalities: ['IMAGE'] },
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn(
          `[${index + 1}/${total}] ⚠️  Attempt ${attempt} HTTP ${res.status} for ${guest.name}: ${errText.slice(0, 140)}`
        );
        await new Promise((r) => setTimeout(r, attempt * 1500));
        continue;
      }

      const json = await res.json();
      const b64 = json?.candidates?.[0]?.content?.parts?.find(
        (p: any) => p.inlineData?.data
      )?.inlineData?.data;

      if (!b64) {
        console.warn(
          `[${index + 1}/${total}] ⚠️  Attempt ${attempt} returned no image bytes for ${guest.name}`
        );
        await new Promise((r) => setTimeout(r, attempt * 1200));
        continue;
      }

      const buf = Buffer.from(b64, 'base64');
      if (buf.byteLength < 10000) {
        console.warn(
          `[${index + 1}/${total}] ⚠️  Attempt ${attempt} image too small (${buf.byteLength}B) for ${guest.name}`
        );
        continue;
      }

      fs.writeFileSync(outPath, buf);
      console.log(
        `[${index + 1}/${total}] ✅ Saved ${relPath} (${Math.round(buf.byteLength / 1024)} KB) — ${guest.name} (${guest.gender}, ${guest.ageRange})`
      );
      return { ok: true, skipped: false };
    } catch (err: any) {
      console.warn(
        `[${index + 1}/${total}] ⚠️  Attempt ${attempt} error for ${guest.name}:`,
        err?.message || err
      );
      await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }

  console.error(`[${index + 1}/${total}] ❌ FAILED after 3 attempts: ${guest.name}`);
  return { ok: false, skipped: false };
}

async function main() {
  const allGuests = QA_GUEST_SETS.flatMap((s) => s.guests);
  console.log(
    `🚀 Generating ${allGuests.length} photorealistic synthetic QA guest headshots across ${QA_GUEST_SETS.length} sets (concurrency=${CONCURRENCY})...`
  );

  let cursor = 0;
  let generated = 0;
  let skipped = 0;
  let failed = 0;

  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (cursor < allGuests.length) {
      const idx = cursor++;
      const res = await generateOneHeadshot(allGuests[idx], idx, allGuests.length);
      if (!res.ok) failed++;
      else if (res.skipped) skipped++;
      else generated++;
    }
  });

  await Promise.all(workers);

  console.log(
    `\n✨ Done! Generated: ${generated} • Skipped: ${skipped} • Failed: ${failed} • Total: ${allGuests.length}`
  );
  if (failed > 0) process.exit(1);
}

main();
