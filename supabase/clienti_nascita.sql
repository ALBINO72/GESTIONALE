-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge luogo e data di nascita ai clienti.
-- Servono per la dichiarazione IVA 10%.
-- Non rieseguire schema.sql.

alter table public.clienti
  add column if not exists nato_a text;

alter table public.clienti
  add column if not exists nato_il date;

notify pgrst, 'reload schema';
