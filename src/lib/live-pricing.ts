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

function readLocalSettings(): Partial<PlatformSettings> | null {
  try {
    const filePath = path.join(/*turbopackIgnore: true*/ process.cwd(), '.local-data', 'platform-settings.json');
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
 * Cookie-free server loader for authoritative Admin Settings pack prices.
 * Safe to call inside Server Components, Server Actions, and API routes without
 * triggering dynamic cookie usage.
 */
export async function getLivePricingServer(): Promise<LivePricingPayload> {
  let basic = DEFAULT_PLATFORM_SETTINGS.basicTierPriceGbp;
  let premium = DEFAULT_PLATFORM_SETTINGS.premiumTierPriceGbp;
  let grand = DEFAULT_PLATFORM_SETTINGS.grandTierPriceGbp;
  let subscribe = DEFAULT_PLATFORM_SETTINGS.unlimitedPassPriceGbp;
  let updatedAt = DEFAULT_PLATFORM_SETTINGS.updatedAt;

  const localData = readLocalSettings();
  if (localData) {
    if (Number(localData.basicTierPriceGbp) > 0) basic = Number(localData.basicTierPriceGbp);
    if (Number(localData.premiumTierPriceGbp) > 0) premium = Number(localData.premiumTierPriceGbp);
    if (Number(localData.grandTierPriceGbp) > 0) grand = Number(localData.grandTierPriceGbp);
    if (Number(localData.unlimitedPassPriceGbp) > 0) subscribe = Number(localData.unlimitedPassPriceGbp);
    if (localData.updatedAt) updatedAt = localData.updatedAt;
  }

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (url && key && !url.includes('YOUR_')) {
      const supabase = createSupabaseClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabase
        .from('platform_settings')
        .select('config_json, updated_at')
        .eq('id', 'global')
        .maybeSingle();

      if (!error && data?.config_json && typeof data.config_json === 'object') {
        const cfg = data.config_json as Partial<PlatformSettings>;
        const dbUpdated = data.updated_at || '';
        if (!localData || dbUpdated >= updatedAt) {
          if (Number(cfg.basicTierPriceGbp) > 0) basic = Number(cfg.basicTierPriceGbp);
          if (Number(cfg.premiumTierPriceGbp) > 0) premium = Number(cfg.premiumTierPriceGbp);
          if (Number(cfg.grandTierPriceGbp) > 0) grand = Number(cfg.grandTierPriceGbp);
          if (Number(cfg.unlimitedPassPriceGbp) > 0) subscribe = Number(cfg.unlimitedPassPriceGbp);
          if (dbUpdated) updatedAt = dbUpdated;
        }
      }
    }
  } catch {
    // Non-fatal fallback to local store / defaults
  }

  const gbp: TierPricesGbp = { basic, premium, grand, subscribe };
  const regional = buildRegionalPricesFromGbp(gbp);

  return { gbp, regional, updatedAt };
}
