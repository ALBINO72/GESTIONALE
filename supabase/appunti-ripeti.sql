-- Eseguilo una volta nell'editor SQL di Supabase.
-- Gli avvisi delle scadenze ricompaiono in agenda ogni giorno,
-- finché non li segni come eseguiti.
-- Se l'hai già eseguito, eseguilo di nuovo: aggiunge solo ciò che manca.
-- Non rieseguire schema.sql né appunti.sql.

begin;

alter table appunti
  add column if not exists ripeti boolean not null default false;

update appunti
set ripeti = true
where id in (
  select appunto_id from scadenze
  where appunto_id is not null
);

commit;

notify pgrst, 'reload schema';
