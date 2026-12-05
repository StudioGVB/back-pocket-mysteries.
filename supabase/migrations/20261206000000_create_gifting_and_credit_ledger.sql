-- Digital Gifting & Scheduled Gift Voucher Escrow System + Durable User Entitlements Ledger
-- Security Model:
--   1. Zero direct client INSERT/UPDATE/DELETE via RLS — all mutations run through verified Server Actions / Stripe Webhook / SECURITY DEFINER RPCs.
--   2. Claim tokens & backup codes are stored strictly as SHA-256 hashes (raw token encrypted with AES-256-GCM only while scheduled, wiped immediately upon send).
--   3. Row-level locking (SELECT ... FOR UPDATE) + partial UNIQUE constraints mathematically prevent double-claims or race-condition double-spends.

CREATE TABLE IF NOT EXISTS public.gift_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'scheduled', 'sending', 'sent', 'claimed', 'reclaimed', 'refunded')),
  gift_type text NOT NULL
    CHECK (gift_type IN ('pack_pass', 'store_credit')),
  pack_tier text
    CHECK (pack_tier IS NULL OR pack_tier IN ('basic', 'premium', 'grand')),
  credit_amount_gbp numeric(10, 2) NOT NULL DEFAULT 0 CHECK (credit_amount_gbp >= 0),
  purchase_amount_minor integer NOT NULL DEFAULT 0 CHECK (purchase_amount_minor >= 0),
  purchase_currency text NOT NULL DEFAULT 'GBP',
  stripe_payment_intent_id text UNIQUE,
  stripe_checkout_session_id text UNIQUE,
  order_id text,
  purchaser_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  purchaser_name text NOT NULL,
  purchaser_email text NOT NULL,
  recipient_name text NOT NULL,
  recipient_email text NOT NULL,
  occasion_theme text NOT NULL DEFAULT 'christmas'
    CHECK (occasion_theme IN ('christmas', 'birthday', 'hens', 'congrats', 'general')),
  custom_message text,
  delivery_mode text NOT NULL DEFAULT 'scheduled'
    CHECK (delivery_mode IN ('instant', 'scheduled')),
  scheduled_send_at timestamptz NOT NULL DEFAULT now(),
  recipient_timezone text NOT NULL DEFAULT 'Europe/London',
  sent_at timestamptz,
  resend_email_id text,
  claim_token_hash text UNIQUE NOT NULL,
  backup_code_hash text UNIQUE,
  claim_token_encrypted text,
  backup_code_encrypted text,
  manage_token_hash text UNIQUE,
  claim_otp_hash text,
  claim_otp_expires_at timestamptz,
  claimed_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gift_vouchers_purchaser_user ON public.gift_vouchers (purchaser_user_id);
CREATE INDEX IF NOT EXISTS idx_gift_vouchers_purchaser_email ON public.gift_vouchers (lower(purchaser_email));
CREATE INDEX IF NOT EXISTS idx_gift_vouchers_recipient_email ON public.gift_vouchers (lower(recipient_email));
CREATE INDEX IF NOT EXISTS idx_gift_vouchers_scheduled_due
  ON public.gift_vouchers (scheduled_send_at)
  WHERE status = 'scheduled';

CREATE TABLE IF NOT EXISTS public.user_gift_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type text NOT NULL
    CHECK (source_type IN ('gift_voucher_claim', 'gift_voucher_reclaim', 'credit_redemption', 'referral', 'admin_adjustment')),
  gift_voucher_id uuid REFERENCES public.gift_vouchers(id) ON DELETE SET NULL,
  entitlement_kind text NOT NULL
    CHECK (entitlement_kind IN ('pack_pass', 'credit_gbp')),
  pack_tier text
    CHECK (pack_tier IS NULL OR pack_tier IN ('basic', 'premium', 'grand')),
  credit_delta_gbp numeric(10, 2) NOT NULL DEFAULT 0,
  redeemed_mystery_id text,
  redeemed_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_gift_entitlements_user ON public.user_gift_entitlements (user_id);

-- Mathematical guarantee: one gift voucher can NEVER mint more than one claim/reclaim entitlement
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_gift_voucher_mint
  ON public.user_gift_entitlements (gift_voucher_id)
  WHERE gift_voucher_id IS NOT NULL AND source_type IN ('gift_voucher_claim', 'gift_voucher_reclaim');

ALTER TABLE public.gift_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_gift_entitlements ENABLE ROW LEVEL SECURITY;

-- Strict read-only RLS for authenticated users on their own entitlements (ZERO client write policies)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'user_gift_entitlements' AND policyname = 'Users can view own gift entitlements'
  ) THEN
    CREATE POLICY "Users can view own gift entitlements"
      ON public.user_gift_entitlements
      FOR SELECT
      TO authenticated
      USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'gift_vouchers' AND policyname = 'Users can view own sent or claimed gifts'
  ) THEN
    CREATE POLICY "Users can view own sent or claimed gifts"
      ON public.gift_vouchers
      FOR SELECT
      TO authenticated
      USING (purchaser_user_id = auth.uid() OR claimed_by_user_id = auth.uid());
  END IF;
END $$;

-- Atomic Claim RPC: prevents double-redemption via row-level FOR UPDATE lock
CREATE OR REPLACE FUNCTION public.claim_gift_voucher(
  p_token_hash text,
  p_user_id uuid,
  p_verified_email text,
  p_email_override_verified boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift public.gift_vouchers%ROWTYPE;
  v_entitlement_id uuid;
BEGIN
  SELECT *
  INTO v_gift
  FROM public.gift_vouchers
  WHERE claim_token_hash = p_token_hash OR backup_code_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Gift link or code is invalid.');
  END IF;

  IF v_gift.status = 'claimed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This gift has already been claimed.');
  END IF;

  IF v_gift.status NOT IN ('scheduled', 'sent') THEN
    RETURN jsonb_build_object('success', false, 'error', 'This gift is not available to claim.');
  END IF;

  IF v_gift.expires_at IS NOT NULL AND v_gift.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'This gift has expired.');
  END IF;

  IF lower(trim(v_gift.recipient_email)) <> lower(trim(coalesce(p_verified_email, '')))
     AND NOT p_email_override_verified THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'EMAIL_MISMATCH_OTP_REQUIRED',
      'error', 'This gift was addressed to a different email. Verify ownership with a 6-digit code sent to the recipient email.'
    );
  END IF;

  UPDATE public.gift_vouchers
  SET
    status = 'claimed',
    claimed_by_user_id = p_user_id,
    claimed_at = now(),
    claim_token_encrypted = NULL,
    backup_code_encrypted = NULL,
    claim_otp_hash = NULL,
    claim_otp_expires_at = NULL,
    updated_at = now()
  WHERE id = v_gift.id;

  INSERT INTO public.user_gift_entitlements (
    user_id,
    source_type,
    gift_voucher_id,
    entitlement_kind,
    pack_tier,
    credit_delta_gbp,
    note
  )
  VALUES (
    p_user_id,
    'gift_voucher_claim',
    v_gift.id,
    v_gift.gift_type,
    v_gift.pack_tier,
    CASE WHEN v_gift.gift_type = 'store_credit' THEN v_gift.credit_amount_gbp ELSE 0 END,
    'Gift from ' || v_gift.purchaser_name || ' (' || v_gift.occasion_theme || ')'
  )
  RETURNING id INTO v_entitlement_id;

  RETURN jsonb_build_object(
    'success', true,
    'voucherId', v_gift.id,
    'entitlementId', v_entitlement_id,
    'giftType', v_gift.gift_type,
    'packTier', v_gift.pack_tier,
    'creditAmountGbp', v_gift.credit_amount_gbp,
    'purchaserName', v_gift.purchaser_name,
    'purchaserEmail', v_gift.purchaser_email,
    'recipientName', v_gift.recipient_name,
    'occasionTheme', v_gift.occasion_theme
  );
END;
$$;

-- Atomic Reclaim RPC: allows purchaser to reclaim an UNCLAIMED gift to their own account & permanently kill the recipient's link
CREATE OR REPLACE FUNCTION public.reclaim_gift_voucher_to_purchaser(
  p_voucher_id uuid,
  p_purchaser_user_id uuid,
  p_purchaser_email text,
  p_revoked_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift public.gift_vouchers%ROWTYPE;
  v_entitlement_id uuid;
BEGIN
  SELECT *
  INTO v_gift
  FROM public.gift_vouchers
  WHERE id = p_voucher_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Gift voucher not found.');
  END IF;

  IF (v_gift.purchaser_user_id IS NULL OR v_gift.purchaser_user_id <> p_purchaser_user_id)
     AND lower(trim(v_gift.purchaser_email)) <> lower(trim(coalesce(p_purchaser_email, ''))) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Forbidden: you do not own this gift voucher.');
  END IF;

  IF v_gift.status NOT IN ('scheduled', 'sent') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only unclaimed gifts can be reclaimed.');
  END IF;

  UPDATE public.gift_vouchers
  SET
    status = 'reclaimed',
    purchaser_user_id = p_purchaser_user_id,
    claim_token_hash = p_revoked_hash,
    backup_code_hash = NULL,
    claim_token_encrypted = NULL,
    backup_code_encrypted = NULL,
    claim_otp_hash = NULL,
    updated_at = now()
  WHERE id = v_gift.id;

  INSERT INTO public.user_gift_entitlements (
    user_id,
    source_type,
    gift_voucher_id,
    entitlement_kind,
    pack_tier,
    credit_delta_gbp,
    note
  )
  VALUES (
    p_purchaser_user_id,
    'gift_voucher_reclaim',
    v_gift.id,
    v_gift.gift_type,
    v_gift.pack_tier,
    CASE WHEN v_gift.gift_type = 'store_credit' THEN v_gift.credit_amount_gbp ELSE 0 END,
    'Reclaimed unclaimed gift originally addressed to ' || v_gift.recipient_email
  )
  RETURNING id INTO v_entitlement_id;

  RETURN jsonb_build_object(
    'success', true,
    'entitlementId', v_entitlement_id,
    'giftType', v_gift.gift_type,
    'packTier', v_gift.pack_tier,
    'creditAmountGbp', v_gift.credit_amount_gbp
  );
END;
$$;

-- Atomic Pack Pass Consumption RPC: guarantees a Pack Pass can only unlock 1 mystery
CREATE OR REPLACE FUNCTION public.consume_user_pack_pass(
  p_entitlement_id uuid,
  p_user_id uuid,
  p_mystery_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ent public.user_gift_entitlements%ROWTYPE;
BEGIN
  SELECT *
  INTO v_ent
  FROM public.user_gift_entitlements
  WHERE id = p_entitlement_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pack pass not found.');
  END IF;

  IF v_ent.entitlement_kind <> 'pack_pass' OR v_ent.redeemed_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'This Pack Pass has already been redeemed.');
  END IF;

  UPDATE public.user_gift_entitlements
  SET
    redeemed_mystery_id = p_mystery_id,
    redeemed_at = now()
  WHERE id = v_ent.id;

  RETURN jsonb_build_object(
    'success', true,
    'packTier', v_ent.pack_tier,
    'entitlementId', v_ent.id
  );
END;
$$;
