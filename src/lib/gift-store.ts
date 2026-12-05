import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient as createSupabaseJsClient } from '@supabase/supabase-js';
import {
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
} from '@/lib/gift-themes';
import {
  generateGiftBackupCode,
  generateGiftClaimToken,
  hashGiftSecret,
  encryptGiftSecretForSchedule,
  decryptGiftSecretFromSchedule,
} from '@/lib/gift-crypto';

export type GiftVoucherStatus =
  | 'pending_payment'
  | 'scheduled'
  | 'sending'
  | 'sent'
  | 'claimed'
  | 'reclaimed'
  | 'refunded';

export interface GiftVoucherRecord {
  id: string;
  status: GiftVoucherStatus;
  gift_type: GiftType;
  pack_tier: GiftPackTier | null;
  credit_amount_gbp: number;
  purchase_amount_minor: number;
  purchase_currency: string;
  stripe_payment_intent_id?: string | null;
  stripe_checkout_session_id?: string | null;
  order_id?: string | null;
  purchaser_user_id?: string | null;
  purchaser_name: string;
  purchaser_email: string;
  recipient_name: string;
  recipient_email: string;
  occasion_theme: GiftOccasionTheme;
  custom_message?: string | null;
  delivery_mode: 'instant' | 'scheduled';
  scheduled_send_at: string;
  recipient_timezone: string;
  sent_at?: string | null;
  resend_email_id?: string | null;
  claim_token_hash: string;
  backup_code_hash?: string | null;
  claim_token_encrypted?: string | null;
  backup_code_encrypted?: string | null;
  manage_token_hash?: string | null;
  claim_otp_hash?: string | null;
  claim_otp_expires_at?: string | null;
  claimed_by_user_id?: string | null;
  claimed_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserGiftEntitlementRecord {
  id: string;
  user_id: string;
  source_type:
    | 'gift_voucher_claim'
    | 'gift_voucher_reclaim'
    | 'credit_redemption'
    | 'referral'
    | 'admin_adjustment';
  gift_voucher_id?: string | null;
  entitlement_kind: 'pack_pass' | 'credit_gbp';
  pack_tier?: GiftPackTier | null;
  credit_delta_gbp: number;
  redeemed_mystery_id?: string | null;
  redeemed_at?: string | null;
  note?: string | null;
  created_at: string;
}

interface DevGiftFallbackData {
  vouchers: GiftVoucherRecord[];
  entitlements: UserGiftEntitlementRecord[];
}

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseJsClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function isMissingTableError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function getDevFallbackPath(): string {
  const cwdPath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', '.gift-vouchers-dev.json');
  try {
    const dir = path.dirname(cwdPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return cwdPath;
  } catch {
    return path.join('/tmp', '.gift-vouchers-dev.json');
  }
}

function readDevStore(): DevGiftFallbackData {
  try {
    const p = getDevFallbackPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return {
        vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : [],
        entitlements: Array.isArray(parsed.entitlements) ? parsed.entitlements : [],
      };
    }
  } catch {
    // ignore
  }
  return { vouchers: [], entitlements: [] };
}

function writeDevStore(data: DevGiftFallbackData): void {
  try {
    fs.writeFileSync(getDevFallbackPath(), JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

export async function createPendingGiftVoucher(input: {
  gift_type: GiftType;
  pack_tier: GiftPackTier | null;
  credit_amount_gbp: number;
  purchase_amount_minor: number;
  purchase_currency: string;
  purchaser_user_id?: string | null;
  purchaser_name: string;
  purchaser_email: string;
  recipient_name: string;
  recipient_email: string;
  occasion_theme: GiftOccasionTheme;
  custom_message?: string | null;
  delivery_mode: 'instant' | 'scheduled';
  scheduled_send_at: string;
  recipient_timezone: string;
}): Promise<{
  voucher: GiftVoucherRecord;
  rawClaimToken: string;
  rawBackupCode: string;
  rawManageToken: string;
}> {
  const rawClaimToken = generateGiftClaimToken();
  const rawBackupCode = generateGiftBackupCode();
  const rawManageToken = generateGiftClaimToken();
  const now = new Date().toISOString();

  const row: Omit<GiftVoucherRecord, 'id'> = {
    status: 'pending_payment',
    gift_type: input.gift_type,
    pack_tier: input.pack_tier,
    credit_amount_gbp: Number(input.credit_amount_gbp || 0),
    purchase_amount_minor: Math.max(0, Math.round(input.purchase_amount_minor)),
    purchase_currency: input.purchase_currency.toUpperCase(),
    stripe_payment_intent_id: null,
    stripe_checkout_session_id: null,
    order_id: null,
    purchaser_user_id: input.purchaser_user_id || null,
    purchaser_name: input.purchaser_name.trim(),
    purchaser_email: input.purchaser_email.trim().toLowerCase(),
    recipient_name: input.recipient_name.trim(),
    recipient_email: input.recipient_email.trim().toLowerCase(),
    occasion_theme: input.occasion_theme,
    custom_message: (input.custom_message || '').trim().slice(0, 600) || null,
    delivery_mode: input.delivery_mode,
    scheduled_send_at: input.scheduled_send_at,
    recipient_timezone: input.recipient_timezone || 'Europe/London',
    sent_at: null,
    resend_email_id: null,
    claim_token_hash: hashGiftSecret(rawClaimToken),
    backup_code_hash: hashGiftSecret(rawBackupCode),
    claim_token_encrypted: encryptGiftSecretForSchedule(rawClaimToken),
    backup_code_encrypted: encryptGiftSecretForSchedule(rawBackupCode),
    manage_token_hash: hashGiftSecret(rawManageToken),
    claim_otp_hash: null,
    claim_otp_expires_at: null,
    claimed_by_user_id: null,
    claimed_at: null,
    expires_at: null,
    created_at: now,
    updated_at: now,
  };

  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .insert(row as any)
      .select('*')
      .single();

    if (!error && data) {
      return {
        voucher: data as GiftVoucherRecord,
        rawClaimToken,
        rawBackupCode,
        rawManageToken,
      };
    }
    if (error && !isMissingTableError(error)) {
      throw new Error(`Could not create gift voucher: ${error.message}`);
    }
  }

  // Dev-only fallback if local Supabase doesn't have migration yet
  const store = readDevStore();
  const devRow: GiftVoucherRecord = { id: crypto.randomUUID(), ...row };
  store.vouchers.unshift(devRow);
  writeDevStore(store);
  return { voucher: devRow, rawClaimToken, rawBackupCode, rawManageToken };
}

export async function attachStripeSessionToGiftVoucher(
  voucherId: string,
  stripeData: {
    stripe_checkout_session_id?: string | null;
    stripe_payment_intent_id?: string | null;
    order_id?: string | null;
  }
): Promise<void> {
  const patch = {
    ...stripeData,
    updated_at: new Date().toISOString(),
  };
  const supabase = getServiceSupabase();
  if (supabase) {
    const { error } = await supabase
      .from('gift_vouchers')
      .update(patch as any)
      .eq('id', voucherId);
    if (!error || !isMissingTableError(error)) return;
  }

  const store = readDevStore();
  store.vouchers = store.vouchers.map((v) =>
    v.id === voucherId ? { ...v, ...patch } : v
  );
  writeDevStore(store);
}

export async function getGiftVoucherById(id: string): Promise<GiftVoucherRecord | null> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!error) return (data as GiftVoucherRecord) || null;
    if (!isMissingTableError(error)) return null;
  }
  const store = readDevStore();
  return store.vouchers.find((v) => v.id === id) || null;
}

export async function getGiftVoucherBySecretHash(
  secretHash: string
): Promise<GiftVoucherRecord | null> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .select('*')
      .or(`claim_token_hash.eq.${secretHash},backup_code_hash.eq.${secretHash}`)
      .maybeSingle();
    if (!error) return (data as GiftVoucherRecord) || null;
    if (!isMissingTableError(error)) return null;
  }
  const store = readDevStore();
  return (
    store.vouchers.find(
      (v) => v.claim_token_hash === secretHash || v.backup_code_hash === secretHash
    ) || null
  );
}

export async function getGiftVoucherByManageHash(
  manageHash: string
): Promise<GiftVoucherRecord | null> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .select('*')
      .eq('manage_token_hash', manageHash)
      .maybeSingle();
    if (!error) return (data as GiftVoucherRecord) || null;
    if (!isMissingTableError(error)) return null;
  }
  const store = readDevStore();
  return store.vouchers.find((v) => v.manage_token_hash === manageHash) || null;
}

export async function updateGiftVoucherFields(
  voucherId: string,
  patch: Partial<GiftVoucherRecord>
): Promise<GiftVoucherRecord | null> {
  const payload = { ...patch, updated_at: new Date().toISOString() };
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .update(payload as any)
      .eq('id', voucherId)
      .select('*')
      .maybeSingle();
    if (!error) return (data as GiftVoucherRecord) || null;
    if (!isMissingTableError(error)) return null;
  }
  const store = readDevStore();
  let updated: GiftVoucherRecord | null = null;
  store.vouchers = store.vouchers.map((v) => {
    if (v.id === voucherId) {
      updated = { ...v, ...payload };
      return updated;
    }
    return v;
  });
  writeDevStore(store);
  return updated;
}

export async function listDueScheduledGiftVouchers(): Promise<GiftVoucherRecord[]> {
  const nowIso = new Date().toISOString();
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .select('*')
      .eq('status', 'scheduled')
      .lte('scheduled_send_at', nowIso)
      .order('scheduled_send_at', { ascending: true })
      .limit(50);
    if (!error && Array.isArray(data)) {
      return data as GiftVoucherRecord[];
    }
    if (error && !isMissingTableError(error)) return [];
  }

  const store = readDevStore();
  const nowMs = Date.now();
  return store.vouchers.filter(
    (v) => v.status === 'scheduled' && new Date(v.scheduled_send_at).getTime() <= nowMs
  );
}

/**
 * Atomically transitions a voucher from 'scheduled' -> 'sending' to prevent duplicate cron emails.
 */
export async function lockGiftVoucherForSending(voucherId: string): Promise<boolean> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('gift_vouchers')
      .update({ status: 'sending', updated_at: new Date().toISOString() } as any)
      .eq('id', voucherId)
      .eq('status', 'scheduled')
      .select('id')
      .maybeSingle();
    if (!error) return Boolean(data?.id);
    if (!isMissingTableError(error)) return false;
  }

  const store = readDevStore();
  const found = store.vouchers.find((v) => v.id === voucherId && v.status === 'scheduled');
  if (!found) return false;
  found.status = 'sending';
  found.updated_at = new Date().toISOString();
  writeDevStore(store);
  return true;
}

/**
 * Lists all gifts sent by a user (matching purchaser_user_id OR purchaser_email so guest purchases auto-link!)
 * and all gifts claimed by the user.
 */
export async function listUserGiftsAndEntitlements(
  userId: string,
  userEmail: string
): Promise<{
  sentGifts: GiftVoucherRecord[];
  claimedGifts: GiftVoucherRecord[];
  entitlements: UserGiftEntitlementRecord[];
}> {
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  const supabase = getServiceSupabase();
  if (supabase) {
    const [{ data: sentByUser, error: e1 }, { data: claimed, error: e2 }, { data: ents, error: e3 }] =
      await Promise.all([
        supabase
          .from('gift_vouchers')
          .select('*')
          .or(
            cleanEmail
              ? `purchaser_user_id.eq.${userId},purchaser_email.ilike.${cleanEmail}`
              : `purchaser_user_id.eq.${userId}`
          )
          .neq('status', 'pending_payment')
          .order('created_at', { ascending: false }),
        supabase
          .from('gift_vouchers')
          .select('*')
          .eq('claimed_by_user_id', userId)
          .order('claimed_at', { ascending: false }),
        supabase
          .from('user_gift_entitlements')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
      ]);

    if (!e1 && !e2 && !e3) {
      // Auto-bind any guest-purchased gifts matching purchaser_email to purchaser_user_id
      const unboundIds = (sentByUser || [])
        .filter((g: any) => !g.purchaser_user_id && cleanEmail && g.purchaser_email?.toLowerCase() === cleanEmail)
        .map((g: any) => g.id);
      if (unboundIds.length > 0) {
        await supabase
          .from('gift_vouchers')
          .update({ purchaser_user_id: userId } as any)
          .in('id', unboundIds);
      }

      return {
        sentGifts: (sentByUser || []) as GiftVoucherRecord[],
        claimedGifts: (claimed || []) as GiftVoucherRecord[],
        entitlements: (ents || []) as UserGiftEntitlementRecord[],
      };
    }

    if (e1 && !isMissingTableError(e1)) {
      return { sentGifts: [], claimedGifts: [], entitlements: [] };
    }
  }

  const store = readDevStore();
  const sentGifts = store.vouchers.filter(
    (v) =>
      v.status !== 'pending_payment' &&
      (v.purchaser_user_id === userId ||
        (cleanEmail && v.purchaser_email.toLowerCase() === cleanEmail))
  );
  const claimedGifts = store.vouchers.filter((v) => v.claimed_by_user_id === userId);
  const entitlements = store.entitlements.filter((e) => e.user_id === userId);
  return { sentGifts, claimedGifts, entitlements };
}

/**
 * Atomic Claim via Postgres RPC `claim_gift_voucher` (with dev fallback).
 */
export async function executeAtomicGiftClaim(params: {
  tokenHash: string;
  userId: string;
  verifiedEmail: string;
  emailOverrideVerified: boolean;
}): Promise<{
  success: boolean;
  code?: string;
  error?: string;
  voucherId?: string;
  entitlementId?: string;
  giftType?: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp?: number;
  purchaserName?: string;
  purchaserEmail?: string;
  recipientName?: string;
  occasionTheme?: GiftOccasionTheme;
}> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase.rpc('claim_gift_voucher', {
      p_token_hash: params.tokenHash,
      p_user_id: params.userId,
      p_verified_email: params.verifiedEmail,
      p_email_override_verified: params.emailOverrideVerified,
    });
    if (!error && data) {
      return data as any;
    }
    if (error && !isMissingTableError(error)) {
      return { success: false, error: error.message };
    }
  }

  // Dev fallback with strict equivalence to RPC checks
  const store = readDevStore();
  const gift = store.vouchers.find(
    (v) => v.claim_token_hash === params.tokenHash || v.backup_code_hash === params.tokenHash
  );
  if (!gift) return { success: false, error: 'Gift link or code is invalid.' };
  if (gift.status === 'claimed') return { success: false, error: 'This gift has already been claimed.' };
  if (gift.status !== 'scheduled' && gift.status !== 'sent') {
    return { success: false, error: 'This gift is not available to claim.' };
  }
  if (
    gift.recipient_email.trim().toLowerCase() !== params.verifiedEmail.trim().toLowerCase() &&
    !params.emailOverrideVerified
  ) {
    return {
      success: false,
      code: 'EMAIL_MISMATCH_OTP_REQUIRED',
      error:
        'This gift was addressed to a different email. Verify ownership with a 6-digit code sent to the recipient email.',
    };
  }

  const now = new Date().toISOString();
  gift.status = 'claimed';
  gift.claimed_by_user_id = params.userId;
  gift.claimed_at = now;
  gift.claim_token_encrypted = null;
  gift.backup_code_encrypted = null;
  gift.claim_otp_hash = null;
  gift.claim_otp_expires_at = null;
  gift.updated_at = now;

  const ent: UserGiftEntitlementRecord = {
    id: crypto.randomUUID(),
    user_id: params.userId,
    source_type: 'gift_voucher_claim',
    gift_voucher_id: gift.id,
    entitlement_kind: gift.gift_type === 'store_credit' ? 'credit_gbp' : 'pack_pass',
    pack_tier: gift.pack_tier,
    credit_delta_gbp: gift.gift_type === 'store_credit' ? Number(gift.credit_amount_gbp || 0) : 0,
    redeemed_mystery_id: null,
    redeemed_at: null,
    note: `Gift from ${gift.purchaser_name} (${gift.occasion_theme})`,
    created_at: now,
  };
  store.entitlements.unshift(ent);
  writeDevStore(store);

  return {
    success: true,
    voucherId: gift.id,
    entitlementId: ent.id,
    giftType: gift.gift_type,
    packTier: gift.pack_tier,
    creditAmountGbp: gift.credit_amount_gbp,
    purchaserName: gift.purchaser_name,
    purchaserEmail: gift.purchaser_email,
    recipientName: gift.recipient_name,
    occasionTheme: gift.occasion_theme,
  };
}

/**
 * Atomic Reclaim via Postgres RPC `reclaim_gift_voucher_to_purchaser`.
 */
export async function executeAtomicGiftReclaim(params: {
  voucherId: string;
  purchaserUserId: string;
  purchaserEmail: string;
}): Promise<{
  success: boolean;
  error?: string;
  entitlementId?: string;
  giftType?: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp?: number;
}> {
  const revokedHash = hashGiftSecret(`REVOKED_${crypto.randomBytes(24).toString('hex')}`);
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase.rpc('reclaim_gift_voucher_to_purchaser', {
      p_voucher_id: params.voucherId,
      p_purchaser_user_id: params.purchaserUserId,
      p_purchaser_email: params.purchaserEmail,
      p_revoked_hash: revokedHash,
    });
    if (!error && data) return data as any;
    if (error && !isMissingTableError(error)) {
      return { success: false, error: error.message };
    }
  }

  const store = readDevStore();
  const gift = store.vouchers.find((v) => v.id === params.voucherId);
  if (!gift) return { success: false, error: 'Gift voucher not found.' };
  const isOwner =
    gift.purchaser_user_id === params.purchaserUserId ||
    gift.purchaser_email.toLowerCase() === params.purchaserEmail.toLowerCase();
  if (!isOwner) return { success: false, error: 'Forbidden: you do not own this gift voucher.' };
  if (gift.status !== 'scheduled' && gift.status !== 'sent') {
    return { success: false, error: 'Only unclaimed gifts can be reclaimed.' };
  }

  const now = new Date().toISOString();
  gift.status = 'reclaimed';
  gift.purchaser_user_id = params.purchaserUserId;
  gift.claim_token_hash = revokedHash;
  gift.backup_code_hash = null;
  gift.claim_token_encrypted = null;
  gift.backup_code_encrypted = null;
  gift.claim_otp_hash = null;
  gift.updated_at = now;

  const ent: UserGiftEntitlementRecord = {
    id: crypto.randomUUID(),
    user_id: params.purchaserUserId,
    source_type: 'gift_voucher_reclaim',
    gift_voucher_id: gift.id,
    entitlement_kind: gift.gift_type === 'store_credit' ? 'credit_gbp' : 'pack_pass',
    pack_tier: gift.pack_tier,
    credit_delta_gbp: gift.gift_type === 'store_credit' ? Number(gift.credit_amount_gbp || 0) : 0,
    redeemed_mystery_id: null,
    redeemed_at: null,
    note: `Reclaimed unclaimed gift originally addressed to ${gift.recipient_email}`,
    created_at: now,
  };
  store.entitlements.unshift(ent);
  writeDevStore(store);

  return {
    success: true,
    entitlementId: ent.id,
    giftType: gift.gift_type,
    packTier: gift.pack_tier,
    creditAmountGbp: gift.credit_amount_gbp,
  };
}

/**
 * Returns a user's active unredeemed Pack Passes AND durable Postgres gift store credit balance (GBP).
 */
export async function getUserGiftWalletSummary(userId: string): Promise<{
  activePackPasses: UserGiftEntitlementRecord[];
  giftCreditBalanceGbp: number;
}> {
  const supabase = getServiceSupabase();
  let rows: UserGiftEntitlementRecord[] = [];
  if (supabase) {
    const { data, error } = await supabase
      .from('user_gift_entitlements')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    if (!error && Array.isArray(data)) {
      rows = data as UserGiftEntitlementRecord[];
    } else if (!error || !isMissingTableError(error)) {
      return { activePackPasses: [], giftCreditBalanceGbp: 0 };
    } else {
      rows = readDevStore().entitlements.filter((e) => e.user_id === userId);
    }
  } else {
    rows = readDevStore().entitlements.filter((e) => e.user_id === userId);
  }

  const activePackPasses = rows.filter(
    (r) => r.entitlement_kind === 'pack_pass' && !r.redeemed_at
  );
  const creditSum = rows
    .filter((r) => r.entitlement_kind === 'credit_gbp')
    .reduce((acc, r) => acc + Number(r.credit_delta_gbp || 0), 0);

  return {
    activePackPasses,
    giftCreditBalanceGbp: Math.max(0, Number(creditSum.toFixed(2))),
  };
}

/**
 * Consumes an active Pack Pass for a specific mystery via atomic RPC.
 */
export async function consumeUserPackPassEntitlement(params: {
  entitlementId: string;
  userId: string;
  mysteryId: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = getServiceSupabase();
  if (supabase) {
    const { data, error } = await supabase.rpc('consume_user_pack_pass', {
      p_entitlement_id: params.entitlementId,
      p_user_id: params.userId,
      p_mystery_id: params.mysteryId,
    });
    if (!error && data) return data as any;
    if (error && !isMissingTableError(error)) {
      return { success: false, error: error.message };
    }
  }

  const store = readDevStore();
  const ent = store.entitlements.find(
    (e) => e.id === params.entitlementId && e.user_id === params.userId
  );
  if (!ent || ent.entitlement_kind !== 'pack_pass' || ent.redeemed_at) {
    return { success: false, error: 'This Pack Pass has already been redeemed.' };
  }
  ent.redeemed_mystery_id = params.mysteryId;
  ent.redeemed_at = new Date().toISOString();
  writeDevStore(store);
  return { success: true };
}

/**
 * Records a negative GBP ledger entry when gift store credit is spent at checkout.
 */
export async function deductUserGiftCreditGbp(params: {
  userId: string;
  amountGbp: number;
  mysteryId: string;
}): Promise<boolean> {
  if (params.amountGbp <= 0) return true;
  const now = new Date().toISOString();
  const row: Omit<UserGiftEntitlementRecord, 'id'> = {
    user_id: params.userId,
    source_type: 'credit_redemption',
    gift_voucher_id: null,
    entitlement_kind: 'credit_gbp',
    pack_tier: null,
    credit_delta_gbp: -Math.abs(Number(params.amountGbp.toFixed(2))),
    redeemed_mystery_id: params.mysteryId,
    redeemed_at: now,
    note: `Redeemed gift credit on mystery ${params.mysteryId}`,
    created_at: now,
  };

  const supabase = getServiceSupabase();
  if (supabase) {
    const { error } = await supabase.from('user_gift_entitlements').insert(row as any);
    if (!error) return true;
    if (!isMissingTableError(error)) return false;
  }

  const store = readDevStore();
  store.entitlements.unshift({ id: crypto.randomUUID(), ...row });
  writeDevStore(store);
  return true;
}

export function extractScheduledSecretsFromVoucher(voucher: GiftVoucherRecord): {
  rawClaimToken: string | null;
  rawBackupCode: string | null;
} {
  return {
    rawClaimToken: decryptGiftSecretFromSchedule(voucher.claim_token_encrypted),
    rawBackupCode: decryptGiftSecretFromSchedule(voucher.backup_code_encrypted),
  };
}
