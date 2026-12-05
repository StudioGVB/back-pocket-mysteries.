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
<body style="margin:0;padding:0;background-color:#f6f3f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f6f3f8;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e7e0ec;">
          <!-- Noir Stationery Pass Top -->
          <tr>
            <td style="background-color:#120914;padding:36px 34px 32px;text-align:center;">
              <p style="margin:0 0 18px;color:rgba(255,255,255,0.45);font-size:10px;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;">
                Back Pocket Mysteries &middot; Digital Pass
              </p>
              <p style="margin:0 0 8px;color:#fe04c6;font-size:11px;font-weight:800;letter-spacing:0.2em;text-transform:uppercase;">
                ${escapeHtml(theme.badge)}
              </p>
              <h1 style="margin:0;color:#ffffff;font-size:28px;line-height:1.15;font-weight:900;letter-spacing:-0.02em;">
                ${escapeHtml(theme.headline)}
              </h1>
              <p style="margin:10px 0 0;color:rgba(255,255,255,0.68);font-size:14px;line-height:1.5;">
                Prepared for <strong style="color:#ffffff;">${safeRecipient}</strong>
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:26px;border-top:1px solid rgba(255,255,255,0.12);">
                <tr>
                  <td style="padding-top:20px;text-align:center;">
                    <p style="margin:0 0 6px;color:rgba(255,255,255,0.45);font-size:10px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;">
                      Included With This Gift
                    </p>
                    <p style="margin:0;color:#ffffff;font-size:20px;font-weight:800;line-height:1.3;">
                      ${safeGiftLabel}
                    </p>
                    <p style="margin:6px 0 0;color:rgba(255,255,255,0.52);font-size:12px;">
                      Any mystery theme &middot; AI portraits &amp; voice clues of your real friends &middot; Never expires
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Crisp White Stationery Note Bottom -->
          <tr>
            <td style="background-color:#ffffff;padding:34px 36px 28px;text-align:center;">
              <p style="margin:0 0 18px;color:#120914;font-size:16px;line-height:1.65;font-style:italic;">
                &ldquo;${safeMessage}&rdquo;
              </p>
              <p style="margin:0 0 28px;color:#786a80;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">
                &mdash; ${safeSender}
              </p>

              <a href="${safeClaimUrl}" style="display:inline-block;padding:15px 36px;background-color:#120914;color:#ffffff;text-decoration:none;font-size:13px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;border-radius:10px;">
                Open &amp; Claim Gift &rarr;
              </a>

              ${
                safeBackupCode
                  ? `<p style="margin:20px 0 0;color:#64748b;font-size:12px;">Backup Code: <strong style="color:#120914;font-family:monospace;letter-spacing:0.1em;">${safeBackupCode}</strong></p>`
                  : ''
              }
              <p style="margin:14px 0 0;color:#94a3b8;font-size:11px;line-height:1.5;">
                Reserved exclusively for <strong>${escapeHtml(params.recipientEmail)}</strong>.<br/>
                Sign in or create a free account to add this gift directly to your Host Portal.
              </p>
            </td>
          </tr>

          <!-- Minimal Footer -->
          <tr>
            <td style="background-color:#faf8fb;border-top:1px solid #efe9f2;padding:18px 32px;text-align:center;">
              <p style="margin:0;color:#94889c;font-size:11px;letter-spacing:0.04em;">
                Back Pocket Mysteries &middot; Custom Murder Mystery Games Built Around Your Friends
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
<body style="margin:0;padding:0;background-color:#f6f3f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e7e0ec;">
          <tr>
            <td style="background-color:#120914;padding:30px 32px;text-align:center;">
              <p style="margin:0 0 8px;color:#fe04c6;font-size:10px;font-weight:800;letter-spacing:0.2em;text-transform:uppercase;">
                Gift Order Confirmed &middot; Held In Escrow
              </p>
              <h1 style="margin:0;color:#ffffff;font-size:23px;font-weight:900;letter-spacing:-0.01em;">
                Your ${escapeHtml(theme.label)} Gift Is Ready
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              <p style="margin:0 0 18px;color:#1e293b;font-size:15px;line-height:1.6;">
                Hi ${escapeHtml(params.purchaserName)}, your Back Pocket Mystery gift for <strong>${escapeHtml(params.recipientName)}</strong> is confirmed.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #efe9f2;border-bottom:1px solid #efe9f2;margin-bottom:24px;">
                <tr>
                  <td style="padding:18px 0;">
                    <p style="margin:0 0 4px;color:#8c7a94;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.16em;">Gift Pass</p>
                    <p style="margin:0 0 10px;color:#120914;font-size:16px;font-weight:800;">${escapeHtml(giftLabel)}</p>
                    <p style="margin:0;color:#475569;font-size:13px;line-height:1.6;">
                      <strong>Delivery:</strong> ${statusLine}<br/>
                      <strong>Escrow Protection:</strong> Until ${escapeHtml(params.recipientName)} claims this gift, it stays linked to your account. You can fix email typos, change the send date, print a physical gift card, or reclaim it anytime before it&apos;s claimed.
                    </p>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom:10px;">
                    <a href="${escapeHtml(params.manageUrl)}" style="display:inline-block;padding:13px 28px;background-color:#120914;color:#ffffff;text-decoration:none;font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;border-radius:10px;">
                      Manage Gift / Edit Details &rarr;
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(params.printableCardUrl)}" style="display:inline-block;padding:11px 24px;background-color:#ffffff;color:#120914;border:1px solid #d9d1e0;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;border-radius:10px;">
                      Open Printable Keepsake Card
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
    subject: `Gift Confirmed for ${params.recipientName} — Back Pocket Mysteries`,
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
<body style="margin:0;padding:24px;background-color:#f6f3f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e7e0ec;">
    <tr>
      <td style="background:#120914;padding:28px 30px;text-align:center;">
        <p style="margin:0 0 8px;color:#fe04c6;font-size:10px;font-weight:800;letter-spacing:0.2em;text-transform:uppercase;">Gift Claimed</p>
        <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:900;">${escapeHtml(params.recipientName)} unwrapped your ${escapeHtml(theme.label)} gift</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 30px;color:#334155;font-size:14px;line-height:1.65;">
        Hi ${escapeHtml(params.purchaserName)},<br/><br/>
        <strong>${escapeHtml(params.recipientName)}</strong> just opened your Back Pocket Mysteries gift and added it to their host account. Get your costume ready.
      </td>
    </tr>
  </table>
</body>
</html>`;

  const res = await sendResendWithFallback({
    to: params.purchaserEmail,
    subject: `${params.recipientName} just claimed your Back Pocket Mystery gift`,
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
<body style="margin:0;padding:24px;background-color:#f6f3f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:18px;padding:30px;border:1px solid #e7e0ec;">
    <tr>
      <td>
        <p style="margin:0 0 8px;color:#fe04c6;font-size:10px;font-weight:800;letter-spacing:0.2em;text-transform:uppercase;">Gift Security Verification</p>
        <h2 style="margin:0 0 12px;color:#120914;font-size:20px;font-weight:900;">Confirm Your Gift Claim</h2>
        <p style="margin:0 0 18px;color:#475569;font-size:14px;line-height:1.55;">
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
    subject: `Your 6-digit gift verification code: ${params.otpCode}`,
    html,
  });
}
