-- Salva l'email Google Calendar di ogni persona che usa Albino.
-- Supabase → SQL Editor → Incolla → Run. Poi F5 sull'app.

alter table public.profili
  add column if not exists google_email text;

notify pgrst, 'reload schema';
