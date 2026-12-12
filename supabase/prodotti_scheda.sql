-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge categoria, serie e anno ai prodotti.
-- Non rieseguire schema.sql.

begin;

alter table prodotti
  add column if not exists categoria text;

alter table prodotti
  add column if not exists serie text;

alter table prodotti
  add column if not exists anno smallint;

alter table prodotti drop constraint if exists prodotti_anno_check;
alter table prodotti add constraint prodotti_anno_check
  check (anno is null or (anno >= 1900 and anno <= 2100));

commit;
