'use server'

import { getStripe } from '@/lib/stripe';
import {
  getRegionalPrice,
  getTierForPlayerCount,
  PriceTierKey,
  REGIONAL_PRICES,
  DEFAULT_CURRENCY,
  STRIPE_PRODUCT_IDS,
  STRIPE_PRICE_IDS,
  convertGbpCreditToCurrency,
  convertCurrencyCreditToGbp,
} from '@/utils/localization';
import { Locale } from '@/lib/i18n-config';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@/utils/supabase/server';
import { cookies, headers } from 'next/headers';
import { Database } from '@/types/database';
import { revalidatePath } from 'next/cache';
import {
  markMysteryPaidInStore,
  deriveUserMysteryInstanceId,
} from '@/lib/live-session-store';
import { getActiveDiscountsAction, validatePromoCodeAction } from '@/app/actions/discounts';
import {
  findBestAutoDiscountForTarget,
  calculateDiscountedPrice,
} from '@/utils/discounts';
import { getMysteryById, getPublishedMysteryByIdOrSlug } from '@/services/mysteries';
import { sendAdminPurchaseNotificationEmail } from '@/utils/purchase-notifications';
import { triggerDetachedMysteryGeneration } from '@/lib/background-mystery-generator';
import {
  getSystemCustomerCreditInfo,
  applySystemCustomerCreditDeltaGbp,
} from '@/app/actions/admin-users';
import {
  getUserGiftWalletSummary,
  consumeUserPackPassEntitlement,
  deductUserGiftCreditGbp,
} from '@/lib/gift-store';
import { getLivePricingServer } from '@/lib/live-pricing';

function isStripeLiveConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return (
    (key.startsWith('sk_test_') ||
      key.startsWith('sk_live_') ||
      key.startsWith('rk_test_') ||
      key.startsWith('rk_live_')) &&
    !key.includes('dummy') &&
    !key.includes('YOUR_') &&
    key.length > 20
  );
}

function sanitizeCurrency(currency?: string): string {
  const upper = (currency || DEFAULT_CURRENCY).toUpperCase().trim();
  return REGIONAL_PRICES[upper] ? upper : DEFAULT_CURRENCY;
}

/**
 * Resolves the authoritative pricing tier strictly from the mystery's upper player limit (`max_players`):
 * - Basic Mystery (max_players <= 6): 'basic' ($19 USD / $29 AUD)
 * - Premium Mystery (max_players <= 10): 'premium' ($25 USD / $39 AUD)
 * - Grand Mystery (max_players > 10): 'grand' ($33 USD / $49 AUD)
 * - Unlimited Monthly Pass: 'subscribe' ($39/mo USD / $59/mo AUD + 1 Free Monthly Gift Pass)
 */
async function resolveAuthoritativeTier(
  requestedTier: PriceTierKey,
  mysteryId?: string,
  slug?: string
): Promise<PriceTierKey> {
  if (requestedTier === 'subscribe') {
    return 'subscribe';
  }
  try {
    const lookupKey = mysteryId || slug;
    if (lookupKey) {
      const mystery =
        (await getPublishedMysteryByIdOrSlug(lookupKey)) ||
        (await getMysteryById(lookupKey));
      if (mystery) {
        const rawChars = Array.isArray((mystery as any).characters)
          ? (mystery as any).characters
          : [];
        const activeChars = rawChars.filter(
          (c: any) => (c.profile_data as any)?.is_active_in_session !== false
        );
        const activeCount =
          activeChars.length > 0
            ? activeChars.length
            : (mystery as any).max_players || rawChars.length;
        if (typeof activeCount === 'number' && activeCount > 0) {
          return getTierForPlayerCount(activeCount);
        }
      }
    }
  } catch {
    // Fallback to requestedTier if lookup fails
  }
  return requestedTier;
}

async function resolveDiscountForCheckout({
  subtotal,
  tier,
  mysteryId,
  mysterySlug,
  mysteryTitle,
  promoCode,
}: {
  subtotal: number;
  tier: PriceTierKey;
  mysteryId?: string;
  mysterySlug?: string;
  mysteryTitle?: string;
  promoCode?: string;
}): Promise<{
  discountAmount: number;
  discountLabel: string | null;
  discountCode: string | null;
  promoError?: string;
}> {
  if (promoCode && promoCode.trim()) {
    const validation = await validatePromoCodeAction({
      code: promoCode,
      tier,
      mysteryId,
      mysterySlug,
      mysteryTitle,
    });

    if (validation.valid && validation.discount) {
      const calc = calculateDiscountedPrice(subtotal, validation.discount);
      return {
        discountAmount: calc.discountAmount,
        discountLabel: `Promo Code (${validation.discount.code})`,
        discountCode: validation.discount.code,
      };
    }

    const activeDiscounts = await getActiveDiscountsAction();
    const autoMatch = findBestAutoDiscountForTarget(activeDiscounts, subtotal, {
      tier,
      mysteryId,
      mysterySlug,
      mysteryTitle,
    });
    return {
      discountAmount: autoMatch.discountAmount,
      discountLabel: autoMatch.discount ? autoMatch.discount.name : null,
      discountCode: autoMatch.discount?.code || null,
      promoError: validation.error || 'Invalid promo code.',
    };
  }

  const activeDiscounts = await getActiveDiscountsAction();
  const autoMatch = findBestAutoDiscountForTarget(activeDiscounts, subtotal, {
    tier,
    mysteryId,
    mysterySlug,
    mysteryTitle,
  });

  return {
    discountAmount: autoMatch.discountAmount,
    discountLabel: autoMatch.discount ? autoMatch.discount.name : null,
    discountCode: autoMatch.discount?.code || null,
  };
}

export async function createCheckoutSessionAction({
  tier: requestedTier,
  locale,
  currency: rawCurrency,
  mysteryId,
  slug,
  mysterySlug,
  mysteryTitle,
  guests,
  promoCode,
}: {
  tier: PriceTierKey;
  locale: Locale;
  currency: string;
  mysteryId?: string;
  slug?: string;
  mysterySlug?: string;
  mysteryTitle?: string;
  guests: number;
  promoCode?: string;
}) {
  try {
    const targetSlug = slug || mysterySlug || mysteryId || '';
    const currency = sanitizeCurrency(rawCurrency);
    const [tier, livePricing] = await Promise.all([
      resolveAuthoritativeTier(requestedTier, mysteryId, targetSlug),
      getLivePricingServer(),
    ]);
    const basePrice = getRegionalPrice(tier, currency, livePricing.regional);
    const subtotal = basePrice;
    const discountInfo = await resolveDiscountForCheckout({
      subtotal,
      tier,
      mysteryId,
      mysterySlug: targetSlug,
      mysteryTitle,
      promoCode,
    });

    const totalCost = Math.max(0, subtotal - discountInfo.discountAmount);
    const amountInCents = Math.round(totalCost * 100);

    const headersList = await headers();
    const origin =
      headersList.get('origin') ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://backpocketmysteries.com';

    const cookieStore = await cookies();
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              );
            } catch {
              // Ignored in Server Components
            }
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    let orderId: string | undefined;
    if (user && mysteryId) {
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          user_id: user.id,
          mystery_id: mysteryId,
          amount: totalCost,
          status: 'pending',
        } as any)
        .select()
        .single();

      if (!orderError && orderData) {
        orderId = orderData.id;
      }
    }

    const successUrl = targetSlug
      ? `${origin}/${locale}/account/orders?checkout=success&mysteryId=${encodeURIComponent(mysteryId || targetSlug)}&slug=${encodeURIComponent(targetSlug)}&session_id={CHECKOUT_SESSION_ID}&orderId=${orderId || ''}`
      : `${origin}/${locale}/account/orders?checkout=success&session_id={CHECKOUT_SESSION_ID}`;

    const cancelUrl = targetSlug
      ? `${origin}/${locale}/checkout/${mysteryId || targetSlug}?slug=${targetSlug}&guests=${guests}`
      : `${origin}/${locale}/pricing?checkout=cancelled`;

    // If a 100%-Off VIP / Gift Pass promo code brings totalCost to $0, or Stripe isn't configured,
    // confirm the order immediately without requiring a credit card!
    if (totalCost <= 0 || !isStripeLiveConfigured()) {
      const targetMysteryOrSlug = mysteryId || targetSlug;
      if (targetMysteryOrSlug) {
        await confirmMysteryOrderAction({
          mysteryId: targetMysteryOrSlug,
          slug: targetSlug,
          orderId,
          promoCode: discountInfo.discountCode || promoCode,
          tier,
          amount: totalCost,
          currency,
        });
      }
      const zeroCostSuccessUrl = `${origin}/${locale}/account/orders?checkout=success`;
      return { url: zeroCostSuccessUrl };
    }

    const isSubscription = tier === 'subscribe';
    const stripe = getStripe();
    const syncedPriceId = STRIPE_PRICE_IDS[tier]?.[currency];
    const syncedProductId = STRIPE_PRODUCT_IDS[tier];
    const matchesStaticStripePrice =
      Boolean(syncedPriceId) && basePrice === REGIONAL_PRICES[currency]?.[tier];

    const lineItem =
      discountInfo.discountAmount === 0 && matchesStaticStripePrice
        ? {
            price: syncedPriceId,
            quantity: 1,
          }
        : {
            price_data: {
              currency: currency.toLowerCase(),
              ...(syncedProductId
                ? { product: syncedProductId }
                : {
                    product_data: {
                      name: isSubscription
                        ? 'Back Pocket Mysteries - Unlimited Monthly Pass (+ 1 Free Monthly Gift Pass)'
                        : `Murder Mystery Package (${tier.toUpperCase()})`,
                      description: isSubscription
                        ? 'Unlimited access to all murder mysteries (up to 16 players per event) + 1 Free Monthly Gift Pass every month.'
                        : `Flat package price, includes all ${guests} players, Kahoot live lobby & host controls${
                            discountInfo.discountLabel ? ` (${discountInfo.discountLabel} applied)` : ''
                          }.`,
                    },
                  }),
              unit_amount: amountInCents,
              ...(isSubscription ? { recurring: { interval: 'month' as const } } : {}),
            },
            quantity: 1,
          };

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [lineItem],
      mode: isSubscription ? 'subscription' : 'payment',
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: user?.email,
      metadata: {
        mysteryId: mysteryId || 'new',
        slug: targetSlug,
        userId: user?.id || 'anonymous',
        orderId: orderId || '',
        tier,
        guests: guests.toString(),
        stripeProductId: syncedProductId || '',
        stripePriceId: syncedPriceId || '',
        discountCode: discountInfo.discountCode || '',
        discountAmount: discountInfo.discountAmount.toString(),
      },
    });

    return { url: session.url };
  } catch (err: unknown) {
    console.error('Error creating checkout session:', err);
    return { error: err instanceof Error ? err.message : 'Unknown error' };
  }
}

export async function createPaymentIntentAction({
  tier: requestedTier,
  locale: _locale,
  currency: rawCurrency,
  mysteryId,
  slug,
  mysterySlug,
  mysteryTitle,
  guests,
  promoCode,
  useAccountCredits = false,
  skipTierLookup = false,
}: {
  tier: PriceTierKey;
  locale: Locale;
  currency: string;
  mysteryId: string;
  slug?: string;
  mysterySlug?: string;
  mysteryTitle?: string;
  guests: number;
  promoCode?: string;
  useAccountCredits?: boolean;
  skipTierLookup?: boolean;
}) {
  try {
    const targetSlug = slug || mysterySlug || mysteryId;
    const currency = sanitizeCurrency(rawCurrency);
    const [tier, livePricing] = await Promise.all([
      skipTierLookup
        ? Promise.resolve(requestedTier)
        : resolveAuthoritativeTier(requestedTier, mysteryId, targetSlug),
      getLivePricingServer(),
    ]);
    const basePrice = getRegionalPrice(tier, currency, livePricing.regional);
    const subtotal = basePrice;

    const supabase = await createClient();

    const [discountInfo, authResult] = await Promise.all([
      resolveDiscountForCheckout({
        subtotal,
        tier,
        mysteryId,
        mysterySlug: targetSlug,
        mysteryTitle,
        promoCode,
      }),
      supabase.auth.getUser(),
    ]);

    const user = authResult.data?.user;
    let availableCreditGbp = 0;
    let packPassCreditInCurrency = 0;
    if (user?.id) {
      const [creditInfo, giftWallet] = await Promise.all([
        getSystemCustomerCreditInfo(user.id),
        getUserGiftWalletSummary(user.id),
      ]);
      availableCreditGbp = Number(
        (creditInfo.creditBalanceGbp + giftWallet.giftCreditBalanceGbp).toFixed(2)
      );
      if (giftWallet.activePackPasses.length > 0 && tier !== 'subscribe') {
        // Pick the highest-value Pack Pass available (covers 100% of matching/lower tier in ANY currency!)
        const rank: Record<string, number> = { basic: 1, premium: 2, grand: 3 };
        const sortedPasses = [...giftWallet.activePackPasses].sort(
          (a, b) => (rank[b.pack_tier || 'basic'] || 1) - (rank[a.pack_tier || 'basic'] || 1)
        );
        const bestPassTier = (sortedPasses[0].pack_tier || 'basic') as PriceTierKey;
        const passCoveragePrice =
          (rank[bestPassTier] || 1) >= (rank[tier] || 1)
            ? subtotal
            : getRegionalPrice(bestPassTier, currency, livePricing.regional);
        packPassCreditInCurrency = Math.min(subtotal, passCoveragePrice);
      }
    }
    const availableCreditInCurrency = Number(
      (
        convertGbpCreditToCurrency(availableCreditGbp, currency, livePricing.regional) +
        packPassCreditInCurrency
      ).toFixed(2)
    );

    // If the promo code itself is a friend referral code that hasn't been claimed into credits yet,
    // convert its £5 GBP fixed value into the active checkout currency
    let effectivePromoDiscountAmount = discountInfo.discountAmount;
    if (
      discountInfo.discountCode &&
      /^([A-Z0-9]+?)(?:5|20)-([A-F0-9]{4})$/.test(discountInfo.discountCode) &&
      discountInfo.discountAmount === 5 &&
      currency !== 'GBP'
    ) {
      effectivePromoDiscountAmount = Math.min(
        subtotal,
        convertGbpCreditToCurrency(5, currency, livePricing.regional)
      );
    }

    const afterPromoCost = Math.max(0, Number((subtotal - effectivePromoDiscountAmount).toFixed(2)));
    const creditAppliedAmount =
      useAccountCredits && availableCreditInCurrency > 0
        ? Math.min(afterPromoCost, availableCreditInCurrency)
        : 0;
    const creditAppliedGbp =
      creditAppliedAmount > 0
        ? Math.min(
            availableCreditGbp,
            convertCurrencyCreditToGbp(creditAppliedAmount, currency, livePricing.regional)
          )
        : 0;

    const totalCost = Math.max(0, Number((afterPromoCost - creditAppliedAmount).toFixed(2)));
    const amountInCents = Math.max(50, Math.round(totalCost * 100));

    const upsertOrderPromise = (async (): Promise<string | undefined> => {
      if (!user) return undefined;
      try {
        const { data: existingOrder } = await supabase
          .from('orders')
          .select('id')
          .eq('mystery_id', mysteryId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (existingOrder) {
          const { error: orderError } = await supabase
            .from('orders')
            .update({ amount: totalCost, status: 'pending' } as any)
            .eq('id', existingOrder.id);
          if (!orderError) return existingOrder.id;
        } else {
          const { data: orderData, error: orderError } = await supabase
            .from('orders')
            .insert({
              user_id: user.id,
              mystery_id: mysteryId,
              amount: totalCost,
              status: 'pending',
            } as any)
            .select()
            .single();
          if (!orderError && orderData) return orderData.id;
        }
      } catch {
        // non-fatal
      }
      return undefined;
    })();

    const createStripePiPromise = (async (): Promise<{
      clientSecret: string | null;
      isMockGateway: boolean;
    }> => {
      if (!isStripeLiveConfigured() || totalCost <= 0) {
        return { clientSecret: null, isMockGateway: true };
      }
      try {
        const stripe = getStripe();
        const paymentIntent = await stripe.paymentIntents.create({
          amount: amountInCents,
          currency: currency.toLowerCase(),
          description:
            tier === 'subscribe'
              ? 'Back Pocket Mysteries - Unlimited Monthly Pass (+ 1 Free Monthly Gift Pass)'
              : `Back Pocket Mysteries - ${tier.toUpperCase()} Package (${guests} Players)`,
          // Strictly use 'card' (which natively enables Credit/Debit Cards, Apple Pay, and Google Pay
          // without loading slow bank redirect modules like "Pay By Bank App").
          payment_method_types: ['card'],
          metadata: {
            mysteryId,
            slug: targetSlug,
            userId: user?.id || 'guest',
            tier,
            guests: guests.toString(),
            stripeProductId: STRIPE_PRODUCT_IDS[tier] || '',
            stripePriceId: STRIPE_PRICE_IDS[tier]?.[currency] || '',
            discountCode: discountInfo.discountCode || '',
            discountAmount: effectivePromoDiscountAmount.toString(),
            useAccountCredits: useAccountCredits ? 'true' : 'false',
            creditAppliedAmount: creditAppliedAmount.toString(),
            creditAppliedGbp: creditAppliedGbp.toString(),
          },
          receipt_email: user?.email,
        });
        if (paymentIntent.client_secret) {
          return { clientSecret: paymentIntent.client_secret, isMockGateway: false };
        }
      } catch (stripeErr) {
        console.error('Stripe PaymentIntent error:', stripeErr);
      }
      return { clientSecret: null, isMockGateway: true };
    })();

    const [orderId, { clientSecret, isMockGateway }] = await Promise.all([
      upsertOrderPromise,
      createStripePiPromise,
    ]);

    return {
      mode: isMockGateway ? ('test_simulation' as const) : ('stripe' as const),
      clientSecret,
      isMockGateway,
      orderId,
      subtotal,
      totalCost,
      basePrice,
      discountAmount: effectivePromoDiscountAmount,
      discountLabel: discountInfo.discountLabel,
      discountCode: discountInfo.discountCode,
      promoError: discountInfo.promoError,
      availableCreditGbp,
      availableCreditInCurrency,
      creditAppliedAmount,
      creditAppliedGbp,
    };
  } catch (err: unknown) {
    console.error('Error creating payment intent:', err);
    return {
      mode: 'test_simulation' as const,
      clientSecret: null,
      isMockGateway: true,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

export async function confirmMysteryOrderAction({
  mysteryId,
  slug,
  orderId,
  paymentIntentId,
  sessionId,
  promoCode,
  tier,
  amount,
  currency = 'USD',
  useAccountCredits = false,
  creditAppliedGbp = 0,
}: {
  mysteryId: string;
  slug?: string;
  orderId?: string;
  paymentIntentId?: string;
  sessionId?: string;
  promoCode?: string;
  tier?: PriceTierKey;
  amount?: number;
  currency?: string;
  useAccountCredits?: boolean;
  creditAppliedGbp?: number;
}): Promise<{ success: boolean; verified: boolean; error?: string }> {
  try {
    const cleanCurrency = sanitizeCurrency(currency);
    const authoritativeTier = await resolveAuthoritativeTier(tier || 'basic', mysteryId, slug);

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    let resolvedCreditAppliedGbp = Number(creditAppliedGbp) || 0;

    // When live Stripe keys are configured, strictly verify payment on the server
    // before unlocking the mystery (prevents URL spoofing via ?checkout=success).
    if (isStripeLiveConfigured()) {
      let verifiedWithStripe = false;
      const stripe = getStripe();

      if (paymentIntentId && paymentIntentId.startsWith('pi_')) {
        try {
          const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
          const metaMysteryId = pi.metadata?.mysteryId;
          const metaSlug = pi.metadata?.slug;
          const metaUserId = pi.metadata?.userId;
          if (pi.metadata?.creditAppliedGbp) {
            resolvedCreditAppliedGbp = Number(pi.metadata.creditAppliedGbp) || resolvedCreditAppliedGbp;
          }
          const matchesMystery =
            !metaMysteryId ||
            metaMysteryId === mysteryId ||
            metaMysteryId === slug ||
            (Boolean(slug) && metaSlug === slug) ||
            (Boolean(user?.id && metaMysteryId) &&
              (deriveUserMysteryInstanceId(metaMysteryId, user!.id) === mysteryId ||
                deriveUserMysteryInstanceId(mysteryId, user!.id) === metaMysteryId));
          const matchesUser =
            !metaUserId ||
            metaUserId === 'guest' ||
            metaUserId === 'anonymous' ||
            !user?.id ||
            metaUserId === user.id;

          if (pi.status === 'succeeded' && matchesMystery && matchesUser) {
            verifiedWithStripe = true;
          }
        } catch (err) {
          console.error('Failed to verify PaymentIntent with Stripe:', err);
        }
      }

      if (!verifiedWithStripe && sessionId && sessionId.startsWith('cs_')) {
        try {
          const session = await stripe.checkout.sessions.retrieve(sessionId);
          const metaMysteryId = session.metadata?.mysteryId;
          const metaSlug = session.metadata?.slug;
          const metaUserId = session.metadata?.userId;
          const matchesMystery =
            !metaMysteryId ||
            metaMysteryId === mysteryId ||
            metaMysteryId === slug ||
            (Boolean(slug) && metaSlug === slug) ||
            (Boolean(user?.id && metaMysteryId) &&
              (deriveUserMysteryInstanceId(metaMysteryId, user!.id) === mysteryId ||
                deriveUserMysteryInstanceId(mysteryId, user!.id) === metaMysteryId));
          const matchesUser =
            !metaUserId ||
            metaUserId === 'guest' ||
            metaUserId === 'anonymous' ||
            !user?.id ||
            metaUserId === user.id;

          if (session.payment_status === 'paid' && matchesMystery && matchesUser) {
            verifiedWithStripe = true;
          }
        } catch (err) {
          console.error('Failed to verify Checkout Session with Stripe:', err);
        }
      }

      const livePricing = await getLivePricingServer();

      // Also allow 100%-off discount / promo codes or full account credit coverage verified server-side
      if (!verifiedWithStripe) {
        const basePrice = getRegionalPrice(authoritativeTier, cleanCurrency, livePricing.regional);
        const discountInfo = await resolveDiscountForCheckout({
          subtotal: basePrice,
          tier: authoritativeTier,
          mysteryId,
          mysterySlug: slug || mysteryId,
          promoCode,
        });
        let creditInCurrency = 0;
        if (useAccountCredits && user?.id) {
          const [creditInfo, giftWallet] = await Promise.all([
            getSystemCustomerCreditInfo(user.id),
            getUserGiftWalletSummary(user.id),
          ]);
          const combinedGbp = creditInfo.creditBalanceGbp + giftWallet.giftCreditBalanceGbp;
          let passCoverage = 0;
          if (giftWallet.activePackPasses.length > 0 && authoritativeTier !== 'subscribe') {
            const rank: Record<string, number> = { basic: 1, premium: 2, grand: 3 };
            const sortedPasses = [...giftWallet.activePackPasses].sort(
              (a, b) => (rank[b.pack_tier || 'basic'] || 1) - (rank[a.pack_tier || 'basic'] || 1)
            );
            const bestPassTier = (sortedPasses[0].pack_tier || 'basic') as PriceTierKey;
            passCoverage =
              (rank[bestPassTier] || 1) >= (rank[authoritativeTier] || 1)
                ? basePrice
                : getRegionalPrice(bestPassTier, cleanCurrency, livePricing.regional);
          }
          creditInCurrency =
            convertGbpCreditToCurrency(combinedGbp, cleanCurrency, livePricing.regional) + passCoverage;
          const remainingAfterPromo = Math.max(0, basePrice - discountInfo.discountAmount);
          const usedInCurrency = Math.min(remainingAfterPromo, creditInCurrency);
          resolvedCreditAppliedGbp = Math.min(
            combinedGbp + convertCurrencyCreditToGbp(passCoverage, cleanCurrency, livePricing.regional),
            convertCurrencyCreditToGbp(usedInCurrency, cleanCurrency, livePricing.regional)
          );
        }
        if (basePrice - discountInfo.discountAmount - creditInCurrency <= 0) {
          verifiedWithStripe = true;
        }
      }

      if (!verifiedWithStripe) {
        return {
          success: false,
          verified: false,
          error: 'Payment has not been completed or verified with Stripe.',
        };
      }
    }

    const orderLivePricing = await getLivePricingServer();
    const finalAmount =
      amount ?? getRegionalPrice(authoritativeTier, cleanCurrency, orderLivePricing.regional);

    // Resolve mystery title & customer name
    let resolvedMysteryTitle = slug || mysteryId;
    try {
      const mysteryObj =
        (await getPublishedMysteryByIdOrSlug(mysteryId || slug || '')) ||
        (await getMysteryById(mysteryId));
      if (mysteryObj?.title) {
        resolvedMysteryTitle = mysteryObj.title;
      }
    } catch {
      // ignore
    }

    let customerName: string | null =
      (user?.user_metadata?.full_name as string) || null;
    if (user?.id && !customerName) {
      try {
        const { data: prof } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle();
        if (prof?.full_name) customerName = prof.full_name;
      } catch {
        // ignore
      }
    }

    const isolatedInstanceId = user?.id
      ? deriveUserMysteryInstanceId(mysteryId, user.id)
      : mysteryId;

    const storedSession = markMysteryPaidInStore(
      isolatedInstanceId,
      orderId || paymentIntentId || sessionId,
      {
        paidByUserId: user?.id || null,
        customerEmail: user?.email || null,
        customerName,
        durationMinutes: 20,
      }
    );
    if (isolatedInstanceId !== mysteryId) {
      markMysteryPaidInStore(
        mysteryId,
        orderId || paymentIntentId || sessionId,
        {
          paidByUserId: user?.id || null,
          customerEmail: user?.email || null,
          customerName,
          durationMinutes: 20,
        }
      );
    }
    if (slug && slug !== mysteryId && slug !== isolatedInstanceId) {
      markMysteryPaidInStore(slug, orderId || paymentIntentId || sessionId, {
        paidByUserId: user?.id || null,
        customerEmail: user?.email || null,
        customerName,
        durationMinutes: 20,
      });
    }

    let resolvedOrderId = orderId;
    if (orderId && user) {
      await supabase
        .from('orders')
        .update({ status: 'succeeded' })
        .eq('id', orderId)
        .eq('user_id', user.id);
    } else if (user) {
      const { data: existing } = await supabase
        .from('orders')
        .select('id')
        .eq('user_id', user.id)
        .eq('mystery_id', mysteryId)
        .maybeSingle();

      if (existing) {
        resolvedOrderId = existing.id;
        await supabase
          .from('orders')
          .update({ status: 'succeeded' })
          .eq('id', existing.id)
          .eq('user_id', user.id);
      } else {
        const { data: insertedOrder } = await supabase
          .from('orders')
          .insert({
            user_id: user.id,
            mystery_id: mysteryId,
            amount: finalAmount,
            status: 'succeeded',
          } as any)
          .select('id')
          .single();
        if (insertedOrder) {
          resolvedOrderId = insertedOrder.id;
        }
      }
    }

    // Only write __game_session onto the Supabase carrier character if this mystery row
    // in Supabase is actually owned by the current customer (never overwrite a shared published template mystery!)
    if (user?.id) {
      const { data: ownedMysteryRow } = await supabase
        .from('mysteries')
        .select('id, created_by')
        .eq('id', mysteryId)
        .eq('created_by', user.id)
        .maybeSingle();

      if (ownedMysteryRow) {
        const { data: chars } = await supabase
          .from('characters')
          .select('id, profile_data')
          .eq('mystery_id', mysteryId)
          .order('order_index', { ascending: true })
          .limit(1);

        if (chars && chars.length > 0) {
          const carrier = chars[0];
          const existingProfile = (carrier.profile_data as Record<string, any>) || {};
          const existingSession = existingProfile.__game_session || {};
          await supabase
            .from('characters')
            .update({
              profile_data: {
                ...existingProfile,
                __game_session: {
                  ...existingSession,
                  isPaid: true,
                  paidAt: storedSession.paidAt,
                  paidByUserId: user.id,
                  orderId: resolvedOrderId || paymentIntentId || sessionId || existingSession.orderId,
                  generationStatus: storedSession.generationStatus || 'generating',
                  generationStartedAt: storedSession.generationStartedAt,
                  generationReadyAt: storedSession.generationReadyAt,
                  generationStep: storedSession.generationStep,
                  generationProgress: storedSession.generationProgress,
                  customerEmail: user.email || existingSession.customerEmail || null,
                  customerName: customerName || existingSession.customerName || null,
                },
              },
            })
            .eq('id', carrier.id);
        }
      }
    }

    // Launch detached server-side 20-minute generation & email notification job
    // using the customer's isolated mystery instance ID & unique PIN
    triggerDetachedMysteryGeneration({
      mysteryId: isolatedInstanceId,
      slug: isolatedInstanceId,
      mysteryTitle: resolvedMysteryTitle,
      customerEmail: user?.email || null,
      customerName,
      pin: storedSession.pin,
      locale: 'en',
    });

    // If customer started a monthly subscription, mark their Monthly Membership as IN in CRM
    if (authoritativeTier === 'subscribe' && user?.id) {
      try {
        const fs = await import('fs');
        const path = await import('path');
        const crmPath = path.join(process.cwd(), 'data', 'customer-crm.json');
        const store = fs.existsSync(crmPath)
          ? JSON.parse(fs.readFileSync(crmPath, 'utf8'))
          : {};
        const now = new Date();
        const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const existingRec = store[user.id] || { userId: user.id };
        store[user.id] = {
          ...existingRec,
          membership: {
            ...(existingRec.membership || {}),
            isActive: true,
            monthlyRateUsd: finalAmount || 39,
            startedAt: existingRec.membership?.startedAt || now.toISOString(),
            renewsAt: nextMonth.toISOString(),
            updatedAt: now.toISOString(),
          },
        };
        if (!fs.existsSync(path.dirname(crmPath))) {
          fs.mkdirSync(path.dirname(crmPath), { recursive: true });
        }
        fs.writeFileSync(crmPath, JSON.stringify(store, null, 2), 'utf8');
      } catch {
        // non-fatal
      }
    }

    // Consume Gift Pack Pass and/or deduct applied account credits (£) on this order
    if (user?.id && (useAccountCredits || resolvedCreditAppliedGbp > 0)) {
      try {
        const giftWallet = await getUserGiftWalletSummary(user.id);
        let remainingToDeductGbp = resolvedCreditAppliedGbp;

        // 1. Consume an active Pack Pass atomically first if present
        if (giftWallet.activePackPasses.length > 0 && authoritativeTier !== 'subscribe') {
          const rank: Record<string, number> = { basic: 1, premium: 2, grand: 3 };
          const sortedPasses = [...giftWallet.activePackPasses].sort(
            (a, b) => (rank[b.pack_tier || 'basic'] || 1) - (rank[a.pack_tier || 'basic'] || 1)
          );
          const chosenPass = sortedPasses[0];
          const consumed = await consumeUserPackPassEntitlement({
            entitlementId: chosenPass.id,
            userId: user.id,
            mysteryId,
          });
          if (consumed.success) {
            const passTier = (chosenPass.pack_tier || 'basic') as PriceTierKey;
            const passCoveredInCurrency =
              (rank[passTier] || 1) >= (rank[authoritativeTier] || 1)
                ? getRegionalPrice(authoritativeTier, cleanCurrency, orderLivePricing.regional)
                : getRegionalPrice(passTier, cleanCurrency, orderLivePricing.regional);
            const passCoveredGbp = convertCurrencyCreditToGbp(
              passCoveredInCurrency,
              cleanCurrency,
              orderLivePricing.regional
            );
            remainingToDeductGbp = Math.max(0, Number((remainingToDeductGbp - passCoveredGbp).toFixed(2)));
          }
        }

        // 2. Deduct from durable Postgres Gift Store Credit next
        if (remainingToDeductGbp > 0 && giftWallet.giftCreditBalanceGbp > 0) {
          const giftCreditSpend = Math.min(remainingToDeductGbp, giftWallet.giftCreditBalanceGbp);
          if (giftCreditSpend > 0) {
            await deductUserGiftCreditGbp({
              userId: user.id,
              amountGbp: giftCreditSpend,
              mysteryId,
            });
            remainingToDeductGbp = Math.max(0, Number((remainingToDeductGbp - giftCreditSpend).toFixed(2)));
          }
        }

        // 3. Deduct any remaining credit from legacy referral/account credit balance
        if (remainingToDeductGbp <= 0 && useAccountCredits && giftWallet.activePackPasses.length === 0 && giftWallet.giftCreditBalanceGbp === 0) {
          const creditInfo = await getSystemCustomerCreditInfo(user.id);
          const basePrice = getRegionalPrice(authoritativeTier, cleanCurrency, orderLivePricing.regional);
          const maxGbpForOrder = convertCurrencyCreditToGbp(basePrice, cleanCurrency, orderLivePricing.regional);
          remainingToDeductGbp = Math.min(creditInfo.creditBalanceGbp, maxGbpForOrder);
        }
        if (remainingToDeductGbp > 0) {
          await applySystemCustomerCreditDeltaGbp({
            targetUserId: user.id,
            deltaGbp: -remainingToDeductGbp,
            type: 'checkout_redemption',
            description: `Applied £${remainingToDeductGbp.toFixed(2)} in account credits at checkout for "${resolvedMysteryTitle}"`,
            orderId:
              resolvedOrderId ||
              paymentIntentId ||
              sessionId ||
              `${user.id}:${mysteryId}`,
          });
        }
      } catch (creditErr) {
        console.error('Error deducting account credits / gift passes on order confirmation:', creditErr);
      }
    }

    // Record promo/referral code redemption & unlock "Give £5, Get £5" referrer credit if applicable
    if (promoCode) {
      try {
        const { recordPromoOrReferralRedemptionOnPaidOrder } = await import(
          '@/app/actions/referrals'
        );
        await recordPromoOrReferralRedemptionOnPaidOrder({
          code: promoCode,
          buyerUserId: user?.id || null,
          buyerEmail: user?.email || null,
          orderId: resolvedOrderId || paymentIntentId || sessionId || null,
          mysteryId,
        });
        cookieStore.delete('BPM_PROMO_CODE');
      } catch (err) {
        console.error('Error recording promo/referral redemption:', err);
      }
    }

    // Send email notification to hello@backpocketgames.com
    await sendAdminPurchaseNotificationEmail({
      dedupeKey:
        resolvedOrderId ||
        paymentIntentId ||
        sessionId ||
        `${user?.id || 'guest'}:${mysteryId}:${authoritativeTier}`,
      eventType:
        authoritativeTier === 'subscribe'
          ? 'subscription_started'
          : 'mystery_purchase',
      customerName,
      customerEmail: user?.email || null,
      userId: user?.id || null,
      mysteryId,
      mysteryTitle: resolvedMysteryTitle,
      tier: authoritativeTier,
      amount: finalAmount,
      currency: cleanCurrency,
      promoCode: promoCode || null,
      orderId: resolvedOrderId || paymentIntentId || sessionId || null,
    });

    revalidatePath(`/[locale]/mysteries`, 'layout');
    revalidatePath(`/[locale]/account/orders`, 'page');
    return { success: true, verified: true };
  } catch (err: unknown) {
    console.error('Error confirming mystery order:', err);
    return { success: false, verified: false, error: 'Failed to confirm order.' };
  }
}
