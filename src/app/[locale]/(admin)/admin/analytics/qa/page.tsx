import React from 'react';
import { requireAdmin } from '@/utils/admin-auth';
import { AnalyticsNav } from '@/components/admin/AnalyticsNav';
import { QaTelemetryDashboardPanel } from '@/components/admin/QaTelemetryDashboardPanel';
import {
  listAllPackQaAuditsFromSupabase,
  computeQaTelemetrySummary,
} from '@/lib/pack-qa-persistence';

export const unstable_instant = false;

export default async function AdminAnalyticsQaPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { supabase } = await requireAdmin();

  const records = await listAllPackQaAuditsFromSupabase(supabase);
  const mysteryIds = Array.from(new Set(records.map((r) => r.mysteryId).filter(Boolean)));
  const titleMap = new Map<string, string>();
  if (mysteryIds.length > 0) {
    const { data: mRows } = await supabase
      .from('mysteries')
      .select('id, title')
      .in('id', mysteryIds);
    for (const m of mRows || []) {
      if (m?.id && m?.title) titleMap.set(m.id, m.title);
    }
  }

  const telemetry = computeQaTelemetrySummary(records, titleMap);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-brand-pink mb-1">
          Platform Intelligence • AI Quality Telemetry
        </p>
        <h1 className="text-3xl font-black text-brand-dark uppercase tracking-tight">
          QA Health &amp; Prompt Reliability
        </h1>
        <p className="text-xs font-semibold text-gray-400 mt-1">
          First-pass vs. post-heal pass rates, top failure categories, active customer pack red-flag alerts, and average QA cost per pack
        </p>
      </div>

      <AnalyticsNav locale={locale} />

      <QaTelemetryDashboardPanel locale={locale} telemetry={telemetry} />
    </div>
  );
}
