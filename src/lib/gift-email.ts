import { Resend } from 'resend';
import {
  GIFT_OCCASION_THEMES,
  GiftOccasionTheme,
  GiftPackTier,
  GiftType,
  formatGiftValueLabel,
} from '@/lib/gift-themes';

const PRIMARY_FROM = 'Back Pocket Mysteries <hello@backpocketgames.com>';
const FALLBACK_FROM = 'Back Pocket Mysteries <support@lancii.com>';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || key.length < 10) return null;
  return new Resend(key);
}

export function getSiteBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    'https://backpocketmysteries.com';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw.replace(/\/+$/, '');
  }
  return `https://${raw.replace(/\/+$/, '')}`;
}

async function sendResendWithFallback(params: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ sent: boolean; emailId?: string; error?: string }> {
  const resend = getResendClient();
  if (!resend) {
    console.warn('[GIFT EMAIL] Missing RESEND_API_KEY; skipping live email send for', params.to);
    return { sent: false, error: 'RESEND_API_KEY not configured' };
  }

  for (const from of [PRIMARY_FROM, FALLBACK_FROM]) {
    try {
      const { data, error } = await resend.emails.send({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        replyTo: params.replyTo || 'hello@backpocketgames.com',
      });
      if (!error && data?.id) {
        return { sent: true, emailId: data.id };
      }
      console.warn(`[GIFT EMAIL] Failed via ${from}:`, error?.message);
    } catch (err: any) {
      console.warn(`[GIFT EMAIL] Exception via ${from}:`, err?.message);
    }
  }
  return { sent: false, error: 'Failed to dispatch email via Resend.' };
}

/**
 * 1. Sends the themed Gift Unwrapping Email to the Recipient.
 */
export async function sendRecipientGiftEmail(params: {
  recipientName: string;
  recipientEmail: string;
  purchaserName: string;
  occasionTheme: GiftOccasionTheme;
  customMessage?: string | null;
  giftType: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp: number;
  purchaseCurrency: string;
  purchaseAmountMinor: number;
  claimUrl: string;
  backupCode?: string | null;
}): Promise<{ sent: boolean; emailId?: string; error?: string }> {
  const theme = GIFT_OCCASION_THEMES[params.occasionTheme] || GIFT_OCCASION_THEMES.general;
  const giftLabel = formatGiftValueLabel({
    giftType: params.giftType,
    packTier: params.packTier,
    creditAmountGbp: params.creditAmountGbp,
    purchaseCurrency: params.purchaseCurrency,
    purchaseAmountMinor: params.purchaseAmountMinor,
  });

  const safeRecipient = escapeHtml(params.recipientName || 'Friend');
  const safeSender = escapeHtml(params.purchaserName || 'Someone Special');
  const safeMessage = escapeHtml(params.customMessage || theme.defaultMessage).replace(/\n/g, '<br/>');
  const safeGiftLabel = escapeHtml(giftLabel);
  const safeClaimUrl = escapeHtml(params.claimUrl);
  const safeBackupCode = params.backupCode ? escapeHtml(params.backupCode) : '';

  const subject = `${theme.emailSubjectPrefix} ${params.purchaserName} gifted you a Custom Murder Mystery!`;

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f0f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f0f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 16px 40px rgba(18,9,20,0.12);border:1px solid #e9e2ee;">
          <!-- Occasion Banner -->
          <tr>
            <td style="background-color:${theme.emailHeaderBg};padding:36px 32px;text-align:center;">
              <div style="display:inline-block;padding:6px 16px;border-radius:999px;background-color:${theme.emailBadgeBg};color:${theme.emailBadgeText};font-size:11px;font-weight:900;letter-spacing:0.15em;text-transform:uppercase;margin-bottom:16px;">
                ${theme.emoji} ${escapeHtml(theme.badge)}
              </div>
              <h1 style="margin:0;color:#ffffff;font-size:28px;line-height:1.15;font-weight:900;letter-spacing:-0.02em;text-transform:uppercase;">
                ${escapeHtml(theme.headline)}
              </h1>
              <p style="margin:12px 0 0;color:rgba(255,255,255,0.82);font-size:15px;line-height:1.5;">
                Hi ${safeRecipient} — <strong style="color:#ffffff;">${safeSender}</strong> sent you a Back Pocket Mystery gift!
              </p>
            </td>
          </tr>

          <!-- Gift Value Card -->
          <tr>
            <td style="padding:32px 32px 16px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#120914;border-radius:18px;border:2px solid #fe04c6;">
                <tr>
                  <td style="padding:24px;text-align:center;">
                    <p style="margin:0 0 6px;color:#fe04c6;font-size:11px;font-weight:900;letter-spacing:0.18em;text-transform:uppercase;">
                      YOU&apos;VE BEEN GIFTED
                    </p>
                    <p style="margin:0;color:#ffffff;font-size:21px;font-weight:900;line-height:1.25;">
                      ${safeGiftLabel}
                    </p>
                    <p style="margin:8px 0 0;color:rgba(255,255,255,0.72);font-size:13px;">
                      Pick any theme · Add your real friends&apos; names, AI portraits, voice clues &amp; inside jokes · Never expires
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Personal Message -->
          <tr>
            <td style="padding:8px 32px 24px;">
              <div style="background-color:#faf7fc;border-left:4px solid #fe04c6;border-radius:12px;padding:18px 20px;">
                <p style="margin:0 0 6px;color:#8c7a94;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">
                  Personal Note from ${safeSender}:
                </p>
                <p style="margin:0;color:#120914;font-size:15px;line-height:1.6;font-style:italic;">
                  &ldquo;${safeMessage}&rdquo;
                </p>
              </div>
            </td>
          </tr>

          <!-- Primary Unwrap CTA -->
          <tr>
            <td style="padding:0 32px 28px;text-align:center;">
              <a href="${safeClaimUrl}" style="display:inline-block;padding:16px 36px;background-color:#fe04c6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:900;letter-spacing:0.12em;text-transform:uppercase;border-radius:999px;box-shadow:0 10px 24px rgba(254,4,198,0.3);">
                🎁 Unwrap &amp; Claim My Gift →
              </a>
              ${
                safeBackupCode
                  ? `<p style="margin:18px 0 0;color:#64748b;font-size:12px;">Backup Gift Code: <strong style="color:#120914;font-family:monospace;letter-spacing:0.08em;">${safeBackupCode}</strong></p>`
                  : ''
              }
              <p style="margin:12px 0 0;color:#94a3b8;font-size:11px;line-height:1.5;">
                This gift is reserved securely for <strong>${escapeHtml(params.recipientEmail)}</strong>.<br/>
                Click the button above to add it straight to your free Back Pocket Mysteries host account.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#120914;padding:20px 32px;text-align:center;">
              <p style="margin:0;color:rgba(255,255,255,0.6);font-size:11px;">
                Back Pocket Mysteries · Custom Murder Mystery Party Games Built Around Your Real Friends
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendResendWithFallback({
    to: params.recipientEmail,
    subject,
    html,
  });
}

/**
 * 2. Sends the Escrow Confirmation & Management Receipt Email to the Gifter.
 */
export async function sendPurchaserGiftReceiptEmail(params: {
  purchaserName: string;
  purchaserEmail: string;
  recipientName: string;
  recipientEmail: string;
  occasionTheme: GiftOccasionTheme;
  giftType: GiftType;
  packTier?: GiftPackTier | null;
  creditAmountGbp: number;
  purchaseCurrency: string;
  purchaseAmountMinor: number;
  deliveryMode: 'instant' | 'scheduled';
  scheduledSendAt: string;
  recipientTimezone: string;
  manageUrl: string;
  printableCardUrl: string;
}): Promise<{ sent: boolean; emailId?: string; error?: string }> {
  const theme = GIFT_OCCASION_THEMES[params.occasionTheme] || GIFT_OCCASION_THEMES.general;
  const giftLabel = formatGiftValueLabel({
    giftType: params.giftType,
    packTier: params.packTier,
    creditAmountGbp: params.creditAmountGbp,
    purchaseCurrency: params.purchaseCurrency,
    purchaseAmountMinor: params.purchaseAmountMinor,
  });

  const formattedDate = new Date(params.scheduledSendAt).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const statusLine =
    params.deliveryMode === 'instant'
      ? `Delivered immediately to <strong>${escapeHtml(params.recipientEmail)}</strong>.`
      : `Scheduled for delivery on <strong>${escapeHtml(formattedDate)}</strong> (${escapeHtml(params.recipientTimezone)}).`;

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#f4f0f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e9e2ee;">
          <tr>
            <td style="background-color:#120914;padding:28px 32px;text-align:center;">
              <p style="margin:0 0 8px;color:#fe04c6;font-size:11px;font-weight:900;letter-spacing:0.16em;text-transform:uppercase;">
                🎁 Gift Order Confirmed &amp; Held Safely in Escrow
              </p>
              <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:900;">
                Your ${theme.emoji} ${escapeHtml(theme.label)} Gift Is Ready!
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 16px;color:#1e293b;font-size:15px;line-height:1.6;">
                Hi ${escapeHtml(params.purchaserName)}, thanks for gifting a Back Pocket Mystery to <strong>${escapeHtml(params.recipientName)}</strong>!
              </p>
              <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:18px;margin-bottom:20px;">
                <p style="margin:0 0 6px;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;">Gift Summary</p>
                <p style="margin:0 0 8px;color:#0f172a;font-size:16px;font-weight:900;">${escapeHtml(giftLabel)}</p>
                <p style="margin:0;color:#334155;font-size:13px;line-height:1.5;">
                  <strong>Status:</strong> ${statusLine}<br/>
                  <strong>Escrow Protection:</strong> Until ${escapeHtml(params.recipientName)} claims this gift, it stays tracked under your account — you can fix email typos, change the delivery date, print a physical gift card, or reclaim it anytime before it&apos;s claimed.
                </p>
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom:12px;">
                    <a href="${escapeHtml(params.manageUrl)}" style="display:inline-block;padding:14px 28px;background-color:#fe04c6;color:#ffffff;text-decoration:none;font-size:13px;font-weight:900;letter-spacing:0.1em;text-transform:uppercase;border-radius:999px;">
                      Manage Gift / Edit Date or Email →
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(params.printableCardUrl)}" style="display:inline-block;padding:12px 24px;background-color:#120914;color:#ffffff;text-decoration:none;font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;border-radius:999px;">
                      🖨️ Open Printable Keepsake Gift Card
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendResendWithFallback({
    to: params.purchaserEmail,
    subject: `🎁 Gift Confirmed for ${params.recipientName} — Back Pocket Mysteries`,
    html,
  });
}

/**
 * 3. Notifies the Gifter when their loved one successfully unwraps & claims the gift!
 */
export async function sendGifterClaimedNotificationEmail(params: {
  purchaserName: string;
  purchaserEmail: string;
  recipientName: string;
  occasionTheme: GiftOccasionTheme;
}): Promise<{ sent: boolean }> {
  const theme = GIFT_OCCASION_THEMES[params.occasionTheme] || GIFT_OCCASION_THEMES.general;
  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#f4f0f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e9e2ee;">
    <tr>
      <td style="background:#120914;padding:26px 28px;text-align:center;">
        <p style="margin:0 0 6px;color:#34d399;font-size:11px;font-weight:900;letter-spacing:0.15em;text-transform:uppercase;">🎉 Gift Unwrapped!</p>
        <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:900;">${escapeHtml(params.recipientName)} Just Claimed Your ${theme.emoji} Gift!</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;color:#334155;font-size:14px;line-height:1.6;">
        Hi ${escapeHtml(params.purchaserName)},<br/><br/>
        Great news — <strong>${escapeHtml(params.recipientName)}</strong> just unwrapped your Back Pocket Mysteries gift and added it to their host account. Get your costume ready!
      </td>
    </tr>
  </table>
</body>
</html>`;

  const res = await sendResendWithFallback({
    to: params.purchaserEmail,
    subject: `🎉 ${params.recipientName} just unwrapped your Back Pocket Mystery gift!`,
    html,
  });
  return { sent: res.sent };
}

/**
 * 4. Sends a 6-digit security verification OTP to recipient_email if they claim under a different account email.
 */
export async function sendGiftOwnershipOtpEmail(params: {
  recipientEmail: string;
  recipientName: string;
  otpCode: string;
  claimingEmail: string;
}): Promise<{ sent: boolean; error?: string }> {
  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#f4f0f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:18px;padding:28px;border:1px solid #e2e8f0;">
    <tr>
      <td>
        <p style="margin:0 0 8px;color:#fe04c6;font-size:11px;font-weight:900;letter-spacing:0.15em;text-transform:uppercase;">🔒 Gift Security Verification</p>
        <h2 style="margin:0 0 12px;color:#120914;font-size:20px;font-weight:900;">Confirm Your Gift Claim</h2>
        <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.5;">
          Hi ${escapeHtml(params.recipientName)}, someone signed in as <strong>${escapeHtml(params.claimingEmail)}</strong> is claiming the Back Pocket Mystery gift sent to this email. Enter this 6-digit code within 15 minutes to approve the claim:
        </p>
        <div style="background:#120914;color:#ffffff;font-size:28px;font-weight:900;letter-spacing:0.25em;text-align:center;padding:16px;border-radius:12px;font-family:monospace;">
          ${escapeHtml(params.otpCode)}
        </div>
        <p style="margin:14px 0 0;color:#94a3b8;font-size:12px;">
          If you didn&apos;t request this, you can safely ignore this email — your gift remains locked and safe.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendResendWithFallback({
    to: params.recipientEmail,
    subject: `🔒 Your 6-digit gift verification code: ${params.otpCode}`,
    html,
  });
}
