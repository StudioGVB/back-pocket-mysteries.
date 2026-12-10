'use server';

import crypto from 'crypto';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { getStripe } from '@/lib/stripe';
import { REGIONAL_PRICES, PriceTierKey } from '@/utils/localization';
import {
  GIFT_CREDIT_PRESETS,
  GIFT_OCCASION_THEMES,
  GIFT_PACK_OPTIONS,
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
  buildScheduledSendIso,
  formatGiftValueLabel,
} from '@/lib/gift-themes';
import {
  encryptGiftSecretForSchedule,
  generateGiftBackupCode,
  generateGiftClaimToken,
  generateGiftOtp,
  hashGiftSecret,
  maskEmailForPreview,
  normalizeGiftCodeInput,
} from '@/lib/gift-crypto';
import {
  GiftVoucherRecord,
  attachStripeSessionToGiftVoucher,
  createPendingGiftVoucher,
  executeAtomicGiftClaim,
  executeAtomicGiftReclaim,
  extractScheduledSecretsFromVoucher,
  getGiftVoucherById,
  getGiftVoucherByManageHash,
  getGiftVoucherBySecretHash,
  getUserGiftWalletSummary,
  listUserGiftsAndEntitlements,
  lockGiftVoucherForSending,
  updateGiftVoucherFields,
} from '@/lib/gift-store';
import {
  getSiteBaseUrl,
  sendGifterClaimedNotificationEmail,
  sendGiftOwnershipOtpEmail,
  sendPurchaserGiftReceiptEmail,
  sendRecipientGiftEmail,
} from '@/lib/gift-email';
import { sendAdminPurchaseNotificationEmail } from '@/utils/purchase-notifications';

function isStripeLiveConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return key.startsWith('sk_') && !key.includes('dummy') && key.length > 20;
}

function sanitizeCurrency(raw?: string): string {
  const up = String(raw || 'GBP').toUpperCase();
  return ['USD', 'GBP', 'AUD', 'EUR', 'CAD', 'NZD'].includes(up) ? up : 'GBP';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

// Lightweight in-memory per-IP rate limiter for public preview/claim endpoints
const rateLimitBucket = new Map<string, { count: number; resetAt: number }>();
async function checkPublicRateLimit(scope: string, maxPerMinute = 20): Promise<boolean> {
  try {
    const hdrs = await headers();
    const ip =
      hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      hdrs.get('x-real-ip') ||
      'unknown';
    const key = `${scope}:${ip}`;
    const now = Date.now();
    const entry = rateLimitBucket.get(key);
    if (!entry || entry.resetAt < now) {
      rateLimitBucket.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= maxPerMinute) return false;
    entry.count += 1;
    return true;
  } catch {
    return true;
  }
}

export interface CreateGiftCheckoutInput {
  locale?: string;
  giftType: GiftType;
  packTier?: GiftPackTier;
  creditPresetId?: string;
  currency?: string;
  occasionTheme: GiftOccasionTheme;
  purchaserName: string;
  purchaserEmail: string;
  recipientName: string;
  recipientEmail: string;
  customMessage?: string;
  deliveryMode: 'instant' | 'scheduled';
  scheduledDate?: string; // YYYY-MM-DD
  recipientTimezone?: string;
}

/**
 * 1. Creates a pending_payment escrowed gift voucher and launches Stripe Checkout.
 * Prices are ALWAYS computed server-side from authoritative tables (zero client trust).
 */
export async function createGiftCheckoutAction(input: CreateGiftCheckoutInput): Promise<{
  success: boolean;
  checkoutUrl?: string;
  voucherId?: string;
  manageToken?: string;
  error?: string;
}> {
  try {
    const locale = input.locale || 'en';
    const currency = sanitizeCurrency(input.currency);
    const occasionTheme: GiftOccasionTheme =
      GIFT_OCCASION_THEMES[input.occasionTheme] ? input.occasionTheme : 'christmas';

    if (!input.purchaserName?.trim()) {
      return { success: false, error: 'Please enter your name so your loved one knows who the gift is from.' };
    }
    if (!isValidEmail(input.purchaserEmail)) {
      return { success: false, error: 'Please enter a valid email address for your receipt and gift management link.' };
    }
    if (!input.recipientName?.trim()) {
      return { success: false, error: 'Please enter your recipient’s name.' };
    }
    if (!isValidEmail(input.recipientEmail)) {
      return { success: false, error: 'Please enter a valid recipient email address.' };
    }

    // Authoritative server-side price & credit valuation
    let packTier: GiftPackTier | null = null;
    let chargeAmountMajor = 0;
    let creditAmountGbp = 0;
    let productTitle = '';
    let productDescription = '';

    if (input.giftType === 'pack_pass') {
      const { getLivePricingServer } = await import('@/lib/live-pricing');
      const livePricing = await getLivePricingServer();
      const tier: GiftPackTier =
        input.packTier && ['basic', 'premium', 'grand'].includes(input.packTier)
          ? input.packTier
          : 'premium';
      packTier = tier;
      const packMeta = GIFT_PACK_OPTIONS.find((p) => p.tier === tier)!;
      chargeAmountMajor =
        livePricing.regional[currency]?.[tier as PriceTierKey] ??
        livePricing.gbp[tier] ??
        REGIONAL_PRICES.GBP[tier];
      creditAmountGbp = livePricing.gbp[tier] ?? packMeta.gbpBaseValue;
      productTitle = `Gift Pass: ${packMeta.name} (${packMeta.players})`;
      productDescription = `Redeemable by ${input.recipientName.trim()} for ANY mystery theme · Never expires`;
    } else {
      const preset =
        GIFT_CREDIT_PRESETS.find((c) => c.id === input.creditPresetId) ||
        GIFT_CREDIT_PRESETS[1];
      chargeAmountMajor = preset.regionalPrices[currency] ?? preset.gbpAmount;
      creditAmountGbp = preset.gbpAmount;
      productTitle = `Back Pocket Mysteries Gift Credit (${currency} ${chargeAmountMajor})`;
      productDescription = `Flexible store credit for ${input.recipientName.trim()} · Works on any mystery pack · Never expires`;
    }

    const purchaseAmountMinor = Math.round(chargeAmountMajor * 100);
    const deliveryMode = input.deliveryMode === 'instant' ? 'instant' : 'scheduled';
    const recipientTimezone = input.recipientTimezone || 'Europe/London';
    const scheduledSendAt =
      deliveryMode === 'instant'
        ? new Date().toISOString()
        : buildScheduledSendIso(
            input.scheduledDate || `${new Date().getFullYear()}-12-25`,
            recipientTimezone
          );

    // Attach purchaser_user_id if signed in (supports guest checkout seamlessly if not)
    let purchaserUserId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id) purchaserUserId = user.id;
    } catch {
      // Guest checkout allowed
    }

    const { voucher, rawManageToken } = await createPendingGiftVoucher({
      gift_type: input.giftType,
      pack_tier: packTier,
      credit_amount_gbp: creditAmountGbp,
      purchase_amount_minor: purchaseAmountMinor,
      purchase_currency: currency,
      purchaser_user_id: purchaserUserId,
      purchaser_name: input.purchaserName.trim(),
      purchaser_email: input.purchaserEmail.trim().toLowerCase(),
      recipient_name: input.recipientName.trim(),
      recipient_email: input.recipientEmail.trim().toLowerCase(),
      occasion_theme: occasionTheme,
      custom_message: input.customMessage || '',
      delivery_mode: deliveryMode,
      scheduled_send_at: scheduledSendAt,
      recipient_timezone: recipientTimezone,
    });

    const hdrs = await headers();
    const host = hdrs.get('host');
    const proto = hdrs.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
    const origin = host ? `${proto}://${host}` : getSiteBaseUrl();

    const successUrl = `${origin}/${locale}/gift/success?voucher=${encodeURIComponent(
      voucher.id
    )}&manage=${encodeURIComponent(rawManageToken)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${origin}/${locale}/gift?canceled=1`;

    // Live Stripe Checkout Session
    if (isStripeLiveConfigured()) {
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: input.purchaserEmail.trim().toLowerCase(),
        line_items: [
          {
            price_data: {
              currency: currency.toLowerCase(),
              unit_amount: purchaseAmountMinor,
              product_data: {
                name: productTitle,
                description: productDescription,
              },
            },
            quantity: 1,
          },
        ],
        metadata: {
          purchaseKind: 'gift_voucher',
          giftVoucherId: voucher.id,
          giftType: input.giftType,
          packTier: packTier || '',
          userId: purchaserUserId || 'guest',
          rawManageToken,
          locale,
        },
        payment_intent_data: {
          metadata: {
            purchaseKind: 'gift_voucher',
            giftVoucherId: voucher.id,
            userId: purchaserUserId || 'guest',
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });

      await attachStripeSessionToGiftVoucher(voucher.id, {
        stripe_checkout_session_id: session.id,
      });

      if (session.url) {
        return {
          success: true,
          checkoutUrl: session.url,
          voucherId: voucher.id,
          manageToken: rawManageToken,
        };
      }
    }

    // Strict development-only fallback when Stripe secret key is not configured locally
    if (process.env.NODE_ENV === 'development') {
      await fulfillPaidGiftVoucherFromStripe({
        voucherId: voucher.id,
        stripePaymentIntentId: `dev_pi_${crypto.randomBytes(8).toString('hex')}`,
        rawManageToken,
        locale,
        originOverride: origin,
      });
      return {
        success: true,
        checkoutUrl: `${origin}/${locale}/gift/success?voucher=${encodeURIComponent(
          voucher.id
        )}&manage=${encodeURIComponent(rawManageToken)}&dev_paid=1`,
        voucherId: voucher.id,
        manageToken: rawManageToken,
      };
    }

    return {
      success: false,
      error: 'Payment gateway is temporarily unavailable. Please try again in a moment.',
    };
  } catch (err: any) {
    console.error('[createGiftCheckoutAction] Error:', err);
    return {
      success: false,
      error: err?.message || 'Could not start gift checkout. Please try again.',
    };
  }
}

/**
 * 2. Server-only fulfillment called strictly by Stripe Webhook (or local dev mock) after payment succeeds.
 * Idempotent: will never double-send or double-mint if Stripe retries the webhook.
 */
export async function fulfillPaidGiftVoucherFromStripe(params: {
  voucherId: string;
  stripePaymentIntentId?: string | null;
  stripeCheckoutSessionId?: string | null;
  rawManageToken?: string | null;
  locale?: string;
  originOverride?: string;
}): Promise<{ success: boolean; status?: string; error?: string }> {
  const voucher = await getGiftVoucherById(params.voucherId);
  if (!voucher) {
    return { success: false, error: 'Gift voucher not found.' };
  }

  // Idempotency guard: already activated!
  if (voucher.status !== 'pending_payment') {
    return { success: true, status: voucher.status };
  }

  const locale = params.locale || 'en';
  const baseUrl = params.originOverride || getSiteBaseUrl();
  const isDueImmediately =
    voucher.delivery_mode === 'instant' ||
    new Date(voucher.scheduled_send_at).getTime() <= Date.now() + 60_000;

  await updateGiftVoucherFields(voucher.id, {
    status: 'scheduled',
    stripe_payment_intent_id: params.stripePaymentIntentId || voucher.stripe_payment_intent_id,
    stripe_checkout_session_id: params.stripeCheckoutSessionId || voucher.stripe_checkout_session_id,
  });

  // Dispatch immediately if Send Now was selected
  let finalStatus: string = 'scheduled';
  if (isDueImmediately) {
    const sendRes = await dispatchScheduledGiftVoucher(voucher.id, {
      locale,
      originOverride: baseUrl,
    });
    if (sendRes.sent) finalStatus = 'sent';
  }

  // Send Purchaser Escrow Confirmation & Management Receipt Email
  const manageUrl = params.rawManageToken
    ? `${baseUrl}/${locale}/gift/success?voucher=${encodeURIComponent(
        voucher.id
      )}&manage=${encodeURIComponent(params.rawManageToken)}`
    : `${baseUrl}/${locale}/account/gifts`;
  const printableCardUrl = `${manageUrl}&print=1`;

  await sendPurchaserGiftReceiptEmail({
    purchaserName: voucher.purchaser_name,
    purchaserEmail: voucher.purchaser_email,
    recipientName: voucher.recipient_name,
    recipientEmail: voucher.recipient_email,
    occasionTheme: voucher.occasion_theme,
    giftType: voucher.gift_type,
    packTier: voucher.pack_tier,
    creditAmountGbp: voucher.credit_amount_gbp,
    purchaseCurrency: voucher.purchase_currency,
    purchaseAmountMinor: voucher.purchase_amount_minor,
    deliveryMode: isDueImmediately ? 'instant' : 'scheduled',
    scheduledSendAt: voucher.scheduled_send_at,
    recipientTimezone: voucher.recipient_timezone,
    manageUrl,
    printableCardUrl,
  });

  // Notify admin of the new gift sale
  try {
    await sendAdminPurchaseNotificationEmail({
      dedupeKey: `gift_${voucher.id}`,
      eventType: 'mystery_purchase',
      customerName: voucher.purchaser_name,
      customerEmail: voucher.purchaser_email,
      userId: voucher.purchaser_user_id || null,
      mysteryId: null,
      mysteryTitle: `🎁 GIFT (${voucher.occasion_theme}): ${formatGiftValueLabel({
        giftType: voucher.gift_type,
        packTier: voucher.pack_tier,
        creditAmountGbp: voucher.credit_amount_gbp,
        purchaseCurrency: voucher.purchase_currency,
        purchaseAmountMinor: voucher.purchase_amount_minor,
      })} → ${voucher.recipient_name}`,
      tier: voucher.pack_tier || 'gift_credit',
      amount: voucher.purchase_amount_minor / 100,
      currency: voucher.purchase_currency,
      orderId: voucher.id,
    });
  } catch {
    // Non-fatal
  }

  return { success: true, status: finalStatus };
}

/**
 * 3. Dispatches a due scheduled gift email atomically and wipes encrypted secrets afterward.
 */
export async function dispatchScheduledGiftVoucher(
  voucherId: string,
  options?: { locale?: string; originOverride?: string; skipLock?: boolean }
): Promise<{ sent: boolean; emailId?: string; error?: string }> {
  if (!options?.skipLock) {
    const locked = await lockGiftVoucherForSending(voucherId);
    if (!locked) {
      return { sent: false, error: 'Voucher is not in scheduled state or already being sent.' };
    }
  }

  const voucher = await getGiftVoucherById(voucherId);
  if (!voucher) return { sent: false, error: 'Voucher not found.' };

  let { rawClaimToken, rawBackupCode } = extractScheduledSecretsFromVoucher(voucher);
  // If encrypted secret was already wiped (e.g., on manual resend), rotate to a fresh secure pair!
  if (!rawClaimToken) {
    rawClaimToken = generateGiftClaimToken();
    rawBackupCode = generateGiftBackupCode();
    await updateGiftVoucherFields(voucher.id, {
      claim_token_hash: hashGiftSecret(rawClaimToken),
      backup_code_hash: hashGiftSecret(rawBackupCode),
    });
  }

  const locale = options?.locale || 'en';
  const baseUrl = options?.originOverride || getSiteBaseUrl();
  const claimUrl = `${baseUrl}/${locale}/gift/claim/${encodeURIComponent(rawClaimToken)}`;

  const emailRes = await sendRecipientGiftEmail({
    recipientName: voucher.recipient_name,
    recipientEmail: voucher.recipient_email,
    purchaserName: voucher.purchaser_name,
    occasionTheme: voucher.occasion_theme,
    customMessage: voucher.custom_message,
    giftType: voucher.gift_type,
    packTier: voucher.pack_tier,
    creditAmountGbp: voucher.credit_amount_gbp,
    purchaseCurrency: voucher.purchase_currency,
    purchaseAmountMinor: voucher.purchase_amount_minor,
    claimUrl,
    backupCode: rawBackupCode,
  });

  if (emailRes.sent) {
    // Mark sent and wipe encrypted plaintext secrets from DB for maximum security!
    await updateGiftVoucherFields(voucher.id, {
      status: 'sent',
      sent_at: new Date().toISOString(),
      resend_email_id: emailRes.emailId || null,
      claim_token_encrypted: null,
      backup_code_encrypted: null,
    });
    return { sent: true, emailId: emailRes.emailId };
  }

  // If Resend is not configured in local dev, mark sent in dev so the full flow can still be verified
  if (process.env.NODE_ENV === 'development' && !process.env.RESEND_API_KEY) {
    await updateGiftVoucherFields(voucher.id, {
      status: 'sent',
      sent_at: new Date().toISOString(),
    });
    return { sent: true };
  }

  // Revert back to scheduled so next hourly cron retries cleanly
  await updateGiftVoucherFields(voucher.id, { status: 'scheduled' });
  return { sent: false, error: emailRes.error || 'Email delivery failed.' };
}

/**
 * 4. Public safe preview for the Unwrap screen (/en/gift/claim/[token]).
 * Rate-limited and never leaks raw recipient email or secrets.
 */
export async function getPublicGiftPreviewAction(rawTokenOrCode: string): Promise<{
  found: boolean;
  error?: string;
  preview?: {
    voucherId: string;
    status: string;
    occasionTheme: GiftOccasionTheme;
    purchaserName: string;
    recipientName: string;
    maskedRecipientEmail: string;
    customMessage: string | null;
    giftType: GiftType;
    packTier: GiftPackTier | null;
    giftLabel: string;
    scheduledSendAt: string;
    claimedAt: string | null;
    isClaimable: boolean;
    signedInUserEmail: string | null;
    emailMatchesSignedInUser: boolean;
  };
}> {
  const allowed = await checkPublicRateLimit('gift_preview', 25);
  if (!allowed) {
    return { found: false, error: 'Too many requests. Please wait a moment and try again.' };
  }

  const normalized = normalizeGiftCodeInput(rawTokenOrCode);
  if (!normalized || normalized.length < 10) {
    return { found: false, error: 'This gift link or code is invalid.' };
  }

  const secretHash = hashGiftSecret(normalized);
  const voucher = await getGiftVoucherBySecretHash(secretHash);
  if (!voucher || voucher.status === 'pending_payment') {
    return { found: false, error: 'This gift link or code is invalid or no longer active.' };
  }

  let signedInUserEmail: string | null = null;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.email) signedInUserEmail = user.email;
  } catch {
    // Not logged in
  }

  const emailMatches =
    Boolean(signedInUserEmail) &&
    signedInUserEmail!.trim().toLowerCase() === voucher.recipient_email.trim().toLowerCase();

  return {
    found: true,
    preview: {
      voucherId: voucher.id,
      status: voucher.status,
      occasionTheme: voucher.occasion_theme,
      purchaserName: voucher.purchaser_name,
      recipientName: voucher.recipient_name,
      maskedRecipientEmail: maskEmailForPreview(voucher.recipient_email),
      customMessage: voucher.custom_message || null,
      giftType: voucher.gift_type,
      packTier: voucher.pack_tier,
      giftLabel: formatGiftValueLabel({
        giftType: voucher.gift_type,
        packTier: voucher.pack_tier,
        creditAmountGbp: voucher.credit_amount_gbp,
        purchaseCurrency: voucher.purchase_currency,
        purchaseAmountMinor: voucher.purchase_amount_minor,
      }),
      scheduledSendAt: voucher.scheduled_send_at,
      claimedAt: voucher.claimed_at || null,
      isClaimable: voucher.status === 'scheduled' || voucher.status === 'sent',
      signedInUserEmail,
      emailMatchesSignedInUser: emailMatches,
    },
  };
}

/**
 * 5. Sends a 6-digit security verification OTP to `recipient_email` when a recipient
 * wants to claim their gift using a different account email (e.g. personal vs work email).
 */
export async function requestGiftClaimOtpAction(rawTokenOrCode: string): Promise<{
  success: boolean;
  maskedEmail?: string;
  error?: string;
}> {
  const allowed = await checkPublicRateLimit('gift_otp', 6);
  if (!allowed) {
    return { success: false, error: 'Too many code requests. Please wait a minute.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id || !user.email) {
    return { success: false, error: 'Please sign in first before verifying your gift.' };
  }

  const normalized = normalizeGiftCodeInput(rawTokenOrCode);
  const secretHash = hashGiftSecret(normalized);
  const voucher = await getGiftVoucherBySecretHash(secretHash);
  if (!voucher || (voucher.status !== 'scheduled' && voucher.status !== 'sent')) {
    return { success: false, error: 'This gift is not available to claim.' };
  }

  const otp = generateGiftOtp();
  const otpHash = hashGiftSecret(`${voucher.id}:${otp}`);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await updateGiftVoucherFields(voucher.id, {
    claim_otp_hash: otpHash,
    claim_otp_expires_at: expiresAt,
  });

  await sendGiftOwnershipOtpEmail({
    recipientEmail: voucher.recipient_email,
    recipientName: voucher.recipient_name,
    otpCode: otp,
    claimingEmail: user.email,
  });

  return {
    success: true,
    maskedEmail: maskEmailForPreview(voucher.recipient_email),
  };
}

/**
 * 6. Atomically claims a gift into the signed-in user's durable Postgres entitlement wallet.
 */
export async function claimGiftVoucherAction(input: {
  rawTokenOrCode: string;
  otpCode?: string;
}): Promise<{
  success: boolean;
  code?: string;
  error?: string;
  giftLabel?: string;
  giftType?: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp?: number;
}> {
  const allowed = await checkPublicRateLimit('gift_claim', 15);
  if (!allowed) {
    return { success: false, error: 'Too many attempts. Please wait a minute and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id || !user.email) {
    return {
      success: false,
      code: 'AUTH_REQUIRED',
      error: 'Please sign in or create a free account to claim your gift.',
    };
  }

  const normalized = normalizeGiftCodeInput(input.rawTokenOrCode);
  const secretHash = hashGiftSecret(normalized);
  const voucher = await getGiftVoucherBySecretHash(secretHash);
  if (!voucher) {
    return { success: false, error: 'This gift link or code is invalid.' };
  }

  // Check if OTP override was supplied & valid
  let emailOverrideVerified = false;
  if (input.otpCode && input.otpCode.trim().length === 6) {
    const expectedHash = hashGiftSecret(`${voucher.id}:${input.otpCode.trim()}`);
    const notExpired =
      Boolean(voucher.claim_otp_expires_at) &&
      new Date(voucher.claim_otp_expires_at!).getTime() > Date.now();
    if (voucher.claim_otp_hash && voucher.claim_otp_hash === expectedHash && notExpired) {
      emailOverrideVerified = true;
    } else {
      return { success: false, error: 'Invalid or expired 6-digit verification code.' };
    }
  }

  const claimRes = await executeAtomicGiftClaim({
    tokenHash: secretHash,
    userId: user.id,
    verifiedEmail: user.email,
    emailOverrideVerified,
  });

  if (!claimRes.success) {
    return {
      success: false,
      code: claimRes.code,
      error: claimRes.error || 'Could not claim this gift.',
    };
  }

  // Notify gifter that their loved one unwrapped the gift!
  if (claimRes.purchaserEmail) {
    try {
      await sendGifterClaimedNotificationEmail({
        purchaserName: claimRes.purchaserName || voucher.purchaser_name,
        purchaserEmail: claimRes.purchaserEmail,
        recipientName: claimRes.recipientName || voucher.recipient_name,
        occasionTheme: claimRes.occasionTheme || voucher.occasion_theme,
      });
    } catch {
      // Non-fatal
    }
  }

  try {
    revalidatePath('/en/account/gifts');
    revalidatePath('/en/account');
  } catch {
    // ignore
  }

  return {
    success: true,
    giftType: claimRes.giftType,
    packTier: claimRes.packTier,
    creditAmountGbp: claimRes.creditAmountGbp,
    giftLabel: formatGiftValueLabel({
      giftType: claimRes.giftType || voucher.gift_type,
      packTier: claimRes.packTier ?? voucher.pack_tier,
      creditAmountGbp: claimRes.creditAmountGbp ?? voucher.credit_amount_gbp,
      purchaseCurrency: voucher.purchase_currency,
      purchaseAmountMinor: voucher.purchase_amount_minor,
    }),
  };
}

/**
 * 7. Loads the signed-in user's Escrowed Sent Gifts + Claimed Gifts + Active Pack Passes & Gift Credit.
 */
export async function getMyAccountGiftsAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    return {
      authenticated: false,
      sentGifts: [],
      claimedGifts: [],
      activePackPasses: [],
      giftCreditBalanceGbp: 0,
    };
  }

  const [{ sentGifts, claimedGifts }, wallet] = await Promise.all([
    listUserGiftsAndEntitlements(user.id, user.email || ''),
    getUserGiftWalletSummary(user.id),
  ]);

  // Strip sensitive cryptographic columns before returning to Client Components
  const sanitize = (g: GiftVoucherRecord) => ({
    id: g.id,
    status: g.status,
    gift_type: g.gift_type,
    pack_tier: g.pack_tier,
    credit_amount_gbp: g.credit_amount_gbp,
    purchase_amount_minor: g.purchase_amount_minor,
    purchase_currency: g.purchase_currency,
    purchaser_name: g.purchaser_name,
    purchaser_email: g.purchaser_email,
    recipient_name: g.recipient_name,
    recipient_email: g.recipient_email,
    occasion_theme: g.occasion_theme,
    custom_message: g.custom_message,
    delivery_mode: g.delivery_mode,
    scheduled_send_at: g.scheduled_send_at,
    recipient_timezone: g.recipient_timezone,
    sent_at: g.sent_at,
    claimed_at: g.claimed_at,
    created_at: g.created_at,
    giftLabel: formatGiftValueLabel({
      giftType: g.gift_type,
      packTier: g.pack_tier,
      creditAmountGbp: g.credit_amount_gbp,
      purchaseCurrency: g.purchase_currency,
      purchaseAmountMinor: g.purchase_amount_minor,
    }),
  });

  return {
    authenticated: true,
    userEmail: user.email || '',
    sentGifts: sentGifts.map(sanitize),
    claimedGifts: claimedGifts.map(sanitize),
    activePackPasses: wallet.activePackPasses,
    giftCreditBalanceGbp: wallet.giftCreditBalanceGbp,
  };
}

/**
 * 8. Gifter Management Action: Edit recipient email (auto-rotates claim token so old typo'd email is invalidated!),
 * update scheduled date, update message, or trigger "Send Now".
 * Authorized by signed-in purchaser OR valid `manageToken` (for guest gift buyers).
 */
export async function updateUnclaimedGiftAction(input: {
  voucherId: string;
  manageToken?: string;
  recipientName?: string;
  recipientEmail?: string;
  customMessage?: string;
  scheduledDate?: string;
  recipientTimezone?: string;
  sendNow?: boolean;
  locale?: string;
}): Promise<{ success: boolean; error?: string; status?: string }> {
  const voucher = await getGiftVoucherById(input.voucherId);
  if (!voucher) return { success: false, error: 'Gift voucher not found.' };

  if (voucher.status !== 'scheduled' && voucher.status !== 'sent') {
    return {
      success: false,
      error: 'This gift has already been claimed or reclaimed and can no longer be edited.',
    };
  }

  // Verify authorization via signed-in purchaser OR valid manageToken
  let authorized = false;
  if (input.manageToken) {
    const manageHash = hashGiftSecret(input.manageToken.trim());
    if (voucher.manage_token_hash && voucher.manage_token_hash === manageHash) {
      authorized = true;
    }
  }
  if (!authorized) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (
      user &&
      (voucher.purchaser_user_id === user.id ||
        (user.email && user.email.toLowerCase() === voucher.purchaser_email.toLowerCase()))
    ) {
      authorized = true;
    }
  }
  if (!authorized) {
    return { success: false, error: 'Forbidden: you do not have permission to edit this gift.' };
  }

  const patch: Partial<GiftVoucherRecord> = {};
  let rotatedForSecurity = false;

  if (input.recipientName?.trim()) {
    patch.recipient_name = input.recipientName.trim();
  }
  if (input.customMessage !== undefined) {
    patch.custom_message = input.customMessage.trim().slice(0, 600) || null;
  }
  if (input.recipientEmail?.trim()) {
    const newEmail = input.recipientEmail.trim().toLowerCase();
    if (!isValidEmail(newEmail)) {
      return { success: false, error: 'Please enter a valid recipient email address.' };
    }
    if (newEmail !== voucher.recipient_email.toLowerCase()) {
      // CRITICAL SECURITY: Rotate token & backup code whenever recipient email changes
      // so the previously mistyped email can NEVER claim the voucher!
      const freshToken = generateGiftClaimToken();
      const freshCode = generateGiftBackupCode();
      patch.recipient_email = newEmail;
      patch.claim_token_hash = hashGiftSecret(freshToken);
      patch.backup_code_hash = hashGiftSecret(freshCode);
      patch.claim_token_encrypted = encryptGiftSecretForSchedule(freshToken);
      patch.backup_code_encrypted = encryptGiftSecretForSchedule(freshCode);
      patch.claim_otp_hash = null;
      rotatedForSecurity = true;
    }
  }

  if (input.scheduledDate && !input.sendNow) {
    const tz = input.recipientTimezone || voucher.recipient_timezone || 'Europe/London';
    patch.recipient_timezone = tz;
    patch.scheduled_send_at = buildScheduledSendIso(input.scheduledDate, tz);
    patch.delivery_mode = 'scheduled';
  }

  await updateGiftVoucherFields(voucher.id, patch);

  // Dispatch immediately if sendNow requested OR if already sent and email was corrected
  if (input.sendNow || (voucher.status === 'sent' && rotatedForSecurity)) {
    const sendRes = await dispatchScheduledGiftVoucher(voucher.id, {
      locale: input.locale || 'en',
      skipLock: true,
    });
    if (!sendRes.sent) {
      return { success: false, error: sendRes.error || 'Saved changes, but email send failed.' };
    }
  }

  try {
    revalidatePath('/en/account/gifts');
  } catch {
    // ignore
  }

  const updated = await getGiftVoucherById(voucher.id);
  return { success: true, status: updated?.status || voucher.status };
}

/**
 * 9. Reclaims an UNCLAIMED gift voucher into the purchaser's own spendable account wallet.
 */
export async function reclaimGiftVoucherAction(voucherId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id || !user.email) {
    return { success: false, error: 'Please sign in to reclaim this gift to your account.' };
  }

  const res = await executeAtomicGiftReclaim({
    voucherId,
    purchaserUserId: user.id,
    purchaserEmail: user.email,
  });

  if (!res.success) {
    return { success: false, error: res.error || 'Could not reclaim gift.' };
  }

  try {
    revalidatePath('/en/account/gifts');
    revalidatePath('/en/account');
  } catch {
    // ignore
  }

  return { success: true };
}

/**
 * 10. Fetches verified Gift Receipt / Management / Printable Keepsake Card details
 * for `/en/gift/success?voucher=...&manage=...`.
 */
export async function getGiftReceiptAndPrintableCardAction(params: {
  voucherId: string;
  manageToken?: string;
  sessionId?: string;
  locale?: string;
}): Promise<{
  authorized: boolean;
  error?: string;
  voucher?: {
    id: string;
    status: string;
    giftType: GiftType;
    packTier: GiftPackTier | null;
    giftLabel: string;
    occasionTheme: GiftOccasionTheme;
    purchaserName: string;
    purchaserEmail: string;
    recipientName: string;
    recipientEmail: string;
    customMessage: string | null;
    deliveryMode: 'instant' | 'scheduled';
    scheduledSendAt: string;
    recipientTimezone: string;
    sentAt: string | null;
    claimedAt: string | null;
    printableClaimUrl: string | null;
    printableBackupCode: string | null;
  };
}> {
  let voucher = await getGiftVoucherById(params.voucherId);
  if (!voucher) return { authorized: false, error: 'Gift order not found.' };

  let authorized = false;
  if (params.manageToken) {
    const hash = hashGiftSecret(params.manageToken.trim());
    if (voucher.manage_token_hash && voucher.manage_token_hash === hash) {
      authorized = true;
    }
  }
  if (!authorized) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (
      user &&
      (voucher.purchaser_user_id === user.id ||
        (user.email && user.email.toLowerCase() === voucher.purchaser_email.toLowerCase()))
    ) {
      authorized = true;
    }
  }
  if (!authorized) {
    return { authorized: false, error: 'Please open this page from your gift confirmation email or account dashboard.' };
  }

  // If the user landed on /gift/success right before the Stripe webhook arrived, verify directly with Stripe
  if (
    voucher.status === 'pending_payment' &&
    params.sessionId &&
    params.sessionId.startsWith('cs_') &&
    isStripeLiveConfigured()
  ) {
    try {
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.retrieve(params.sessionId);
      const matchesVoucher =
        session.metadata?.giftVoucherId === voucher.id ||
        voucher.stripe_checkout_session_id === session.id;
      if (matchesVoucher && session.payment_status === 'paid') {
        await fulfillPaidGiftVoucherFromStripe({
          voucherId: voucher.id,
          stripePaymentIntentId:
            typeof session.payment_intent === 'string' ? session.payment_intent : null,
          stripeCheckoutSessionId: session.id,
          rawManageToken: params.manageToken || session.metadata?.rawManageToken || null,
          locale: params.locale || session.metadata?.locale || 'en',
        });
        voucher = (await getGiftVoucherById(params.voucherId)) || voucher;
      }
    } catch (err) {
      console.warn('[getGiftReceiptAndPrintableCardAction] Stripe session sync check failed:', err);
    }
  }

  const locale = params.locale || 'en';
  const baseUrl = getSiteBaseUrl();
  const { rawClaimToken, rawBackupCode } = extractScheduledSecretsFromVoucher(voucher);

  return {
    authorized: true,
    voucher: {
      id: voucher.id,
      status: voucher.status,
      giftType: voucher.gift_type,
      packTier: voucher.pack_tier,
      giftLabel: formatGiftValueLabel({
        giftType: voucher.gift_type,
        packTier: voucher.pack_tier,
        creditAmountGbp: voucher.credit_amount_gbp,
        purchaseCurrency: voucher.purchase_currency,
        purchaseAmountMinor: voucher.purchase_amount_minor,
      }),
      occasionTheme: voucher.occasion_theme,
      purchaserName: voucher.purchaser_name,
      purchaserEmail: voucher.purchaser_email,
      recipientName: voucher.recipient_name,
      recipientEmail: voucher.recipient_email,
      customMessage: voucher.custom_message || null,
      deliveryMode: voucher.delivery_mode,
      scheduledSendAt: voucher.scheduled_send_at,
      recipientTimezone: voucher.recipient_timezone,
      sentAt: voucher.sent_at || null,
      claimedAt: voucher.claimed_at || null,
      printableClaimUrl: rawClaimToken
        ? `${baseUrl}/${locale}/gift/claim/${encodeURIComponent(rawClaimToken)}`
        : null,
      printableBackupCode: rawBackupCode || null,
    },
  };
}
