import fs from 'fs';
import path from 'path';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_PLATFORM_SETTINGS, PlatformSettings } from '@/utils/platform-settings';
import {
  buildRegionalPricesFromGbp,
  RegionalPriceMatrix,
  TierPricesGbp,
} from '@/utils/localization';

export interface LivePricingPayload {
  gbp: TierPricesGbp;
  regional: RegionalPriceMatrix;
  updatedAt: string;
}

export const PLATFORM_SETTINGS_STORAGE_BUCKET = 'character-images';
export const PLATFORM_SETTINGS_STORAGE_PATH = 'system/platform-settings.json';
export const PLATFORM_SETTINGS_VERSIONED_DIR = 'system/platform-settings-v';

const SERVER_CACHE_TTL_MS = 5_000;

const globalForLivePricing = globalThis as unknown as {
  __bpmLivePricingCache?: { payload: LivePricingPayload; fetchedAt: number };
};

export function invalidateLivePricingServerCache(): void {
  delete globalForLivePricing.__bpmLivePricingCache;
}

function readLocalSettings(): Partial<PlatformSettings> | null {
  try {
    const filePath = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      '.local-data',
      'platform-settings.json'
    );
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Read-only or missing local store is fine
  }
  return null;
}

/**
 * Cookie-free reader for cloud-mirrored Platform Settings in Supabase Storage.
 * Works in Vercel production even before optional SQL migrations are applied,
 * and uses versioned timestamped paths so Cloudflare CDN never serves stale pricing.
 */
export async function readCloudStoragePlatformSettings(): Promise<Partial<PlatformSettings> | null> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !key || url.includes('YOUR_')) return null;

    const supabase = createSupabaseClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let targetPath = PLATFORM_SETTINGS_STORAGE_PATH;
    try {
      const { data: vFiles } = await supabase.storage
        .from(PLATFORM_SETTINGS_STORAGE_BUCKET)
        .list(PLATFORM_SETTINGS_VERSIONED_DIR, {
          limit: 5,
          sortBy: { column: 'name', order: 'desc' },
        });
      const latestVersioned = (vFiles || []).find(
        (f: any) => f?.name && f.name.startsWith('settings-') && f.name.endsWith('.json')
      );
      if (latestVersioned?.name) {
        targetPath = `${PLATFORM_SETTINGS_VERSIONED_DIR}/${latestVersioned.name}`;
      }
    } catch {
      // Fall back to canonical path
    }

    const { data: blob, error } = await supabase.storage
      .from(PLATFORM_SETTINGS_STORAGE_BUCKET)
      .download(targetPath);

    if (error || !blob) return null;
    const parsed = JSON.parse(await blob.text());
    if (parsed && typeof parsed === 'object') {
      return parsed as Partial<PlatformSettings>;
    }
  } catch {
    // Non-fatal fallback
  }
  return null;
}

/**
 * Cookie-free server loader for authoritative Admin Settings pack prices.
 * Safe to call inside Server Components, Server Actions, and API routes without
 * triggering dynamic cookie usage.
 *
 * Resolution order (newest `updatedAt` wins):
 * 1. Factory defaults (`DEFAULT_PLATFORM_SETTINGS`)
 * 2. Local JSON store (`.local-data/platform-settings.json`, dev)
 * 3. Supabase Storage (`character-images/system/platform-settings-v/...`)
 * 4. Supabase `platform_settings` table (`id = 'global'`, if migrated)
 */
export async function getLivePricingServer(opts?: { bypassCache?: boolean }): Promise<LivePricingPayload> {
  const cached = globalForLivePricing.__bpmLivePricingCache;
  if (!opts?.bypassCache && cached && Date.now() - cached.fetchedAt < SERVER_CACHE_TTL_MS) {
    return cached.payload;
  }

  let basic = DEFAULT_PLATFORM_SETTINGS.basicTierPriceGbp;
  let premium = DEFAULT_PLATFORM_SETTINGS.premiumTierPriceGbp;
  let grand = DEFAULT_PLATFORM_SETTINGS.grandTierPriceGbp;
  let subscribe = DEFAULT_PLATFORM_SETTINGS.unlimitedPassPriceGbp;
  let updatedAt = '';

  const applyCandidate = (cfg: Partial<PlatformSettings> | null | undefined, candidateUpdatedAt?: string) => {
    if (!cfg || typeof cfg !== 'object') return;
    const ts = candidateUpdatedAt || cfg.updatedAt || '';
    if (updatedAt && ts && ts < updatedAt) return;
    if (Number(cfg.basicTierPriceGbp) > 0) basic = Number(cfg.basicTierPriceGbp);
    if (Number(cfg.premiumTierPriceGbp) > 0) premium = Number(cfg.premiumTierPriceGbp);
    if (Number(cfg.grandTierPriceGbp) > 0) grand = Number(cfg.grandTierPriceGbp);
    if (Number(cfg.unlimitedPassPriceGbp) > 0) subscribe = Number(cfg.unlimitedPassPriceGbp);
    if (ts) updatedAt = ts;
  };

  applyCandidate(readLocalSettings());

  // Query Supabase table & Storage mirror in parallel so we always get the newest saved price
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (url && key && !url.includes('YOUR_')) {
    const supabase = createSupabaseClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [tableResult, storageCfg] = await Promise.all([
      (async () => {
        try {
          const { data, error } = await supabase
            .from('platform_settings')
            .select('config_json, updated_at')
            .eq('id', 'global')
            .maybeSingle();
          if (!error && data?.config_json && typeof data.config_json === 'object') {
            return {
              cfg: data.config_json as Partial<PlatformSettings>,
              updatedAt: data.updated_at || '',
            };
          }
        } catch {
          // Table may not exist yet; storage mirror handles persistence
        }
        return null;
      })(),
      readCloudStoragePlatformSettings(),
    ]);

    if (storageCfg) applyCandidate(storageCfg);
    if (tableResult) applyCandidate(tableResult.cfg, tableResult.updatedAt);
  }

  const gbp: TierPricesGbp = { basic, premium, grand, subscribe };
  const regional = buildRegionalPricesFromGbp(gbp);
  const payload: LivePricingPayload = {
    gbp,
    regional,
    updatedAt: updatedAt || DEFAULT_PLATFORM_SETTINGS.updatedAt,
  };

  globalForLivePricing.__bpmLivePricingCache = {
    payload,
    fetchedAt: Date.now(),
  };

  return payload;
}
