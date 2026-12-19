-- Esegui UNA volta nel SQL Editor di Supabase.
-- Aggiunge PEC e IBAN ai fornitori.
-- Non rieseguire schema.sql.

begin;

alter table fornitori add column if not exists pec text;
alter table fornitori add column if not exists iban text;

commit;

notify pgrst, 'reload schema';
