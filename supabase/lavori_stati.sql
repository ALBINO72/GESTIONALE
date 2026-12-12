-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge agli stati del lavoro: annullato, sospeso, rifiutato.
-- Non rieseguire schema.sql.

begin;

alter table lavori drop constraint if exists lavori_stato_check;
alter table lavori add constraint lavori_stato_check
  check (stato in (
    'possibile', 'da_fare', 'in_corso', 'ultimato',
    'annullato', 'sospeso', 'rifiutato'
  ));

commit;
