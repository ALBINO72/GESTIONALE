-- Aggiunge l'orario agli appunti dell'agenda.
-- Supabase → SQL Editor → Incolla → Run.
-- Poi ricarica l'Agenda con F5.

alter table public.appunti
  add column if not exists ora time;

notify pgrst, 'reload schema';
