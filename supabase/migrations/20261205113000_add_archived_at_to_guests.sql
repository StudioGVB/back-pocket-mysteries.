-- Add optional archived_at column to guests so guests cast in existing mysteries can be archived instead of permanently deleted
ALTER TABLE public.guests
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_guests_user_archived
  ON public.guests (user_id, archived_at);
