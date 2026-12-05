import { NextResponse } from 'next/server';
import { requireAdmin } from '@/utils/admin-auth';
import { listDueScheduledGiftVouchers } from '@/lib/gift-store';
import { dispatchScheduledGiftVoucher } from '@/app/actions/gifts';

/**
 * Hourly Cron endpoint (/api/cron/send-scheduled-gifts) that finds all paid gift_vouchers
 * with status === 'scheduled' and scheduled_send_at <= now(), locks each row atomically,
 * dispatches the themed recipient email via Resend, and wipes encrypted tokens afterward.
 */
export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const isValidCronSecret = Boolean(
      process.env.CRON_SECRET && authHeader === process.env.CRON_SECRET
    );

    if (!isValidCronSecret) {
      await requireAdmin();
    }

    const dueVouchers = await listDueScheduledGiftVouchers();
    const results = [];

    for (const v of dueVouchers) {
      try {
        const res = await dispatchScheduledGiftVoucher(v.id);
        results.push({
          id: v.id,
          occasion: v.occasion_theme,
          sent: res.sent,
          emailId: res.emailId || null,
          error: res.error || null,
        });
      } catch (err: any) {
        results.push({
          id: v.id,
          sent: false,
          error: err?.message || 'Dispatch failed',
        });
      }
    }

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      dueCount: dueVouchers.length,
      results,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Scheduled gift cron failed' },
      { status: 500 }
    );
  }
}
