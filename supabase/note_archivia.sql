-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge il campo Archivia alle note.
-- Le note archiviate restano salvate, ma di solito non si vedono in elenco.
-- Non rieseguire schema.sql.

alter table public.note
  add column if not exists archivia boolean not null default false;

notify pgrst, 'reload schema';
