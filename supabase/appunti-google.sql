-- Collega un appunto all'evento creato su Google Calendar.
-- Supabase → SQL Editor → Incolla → Run. Poi F5 sull'Agenda.

alter table public.appunti
  add column if not exists google_event_id text;

notify pgrst, 'reload schema';
