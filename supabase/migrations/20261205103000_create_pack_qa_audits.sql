-- Durable Supabase persistence for Mystery Base Pre-Launch QA Suites & Customer Pack QA Reports
CREATE TABLE IF NOT EXISTS public.pack_qa_audits (
  mystery_id UUID PRIMARY KEY REFERENCES public.mysteries(id) ON DELETE CASCADE,
  audit_type TEXT NOT NULL DEFAULT 'customer_pack',
  overall_score INTEGER NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'unverified',
  needs_admin_review BOOLEAN NOT NULL DEFAULT false,
  qa_report JSONB,
  prelaunch_suite JSONB,
  deterministic_report JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pack_qa_audits_needs_review
  ON public.pack_qa_audits (needs_admin_review, updated_at DESC);

ALTER TABLE public.pack_qa_audits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access to pack_qa_audits" ON public.pack_qa_audits;
CREATE POLICY "Admins full access to pack_qa_audits"
  ON public.pack_qa_audits
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Owners can read and upsert own pack_qa_audits" ON public.pack_qa_audits;
CREATE POLICY "Owners can read and upsert own pack_qa_audits"
  ON public.pack_qa_audits
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mysteries m
      WHERE m.id = pack_qa_audits.mystery_id
        AND m.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mysteries m
      WHERE m.id = pack_qa_audits.mystery_id
        AND m.created_by = auth.uid()
    )
  );
