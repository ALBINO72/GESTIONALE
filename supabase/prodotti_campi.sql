-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge maggiorazione (%) e giacenza minima ai prodotti.
-- Non rieseguire schema.sql.

begin;

alter table prodotti
  add column if not exists maggiorazione numeric(8, 2);

alter table prodotti
  add column if not exists giacenza_minima numeric(12, 3);

update prodotti
set maggiorazione = 0
where maggiorazione is null;

update prodotti
set giacenza_minima = 5
where giacenza_minima is null;

alter table prodotti
  alter column maggiorazione set default 0,
  alter column maggiorazione set not null;

alter table prodotti
  alter column giacenza_minima set default 5,
  alter column giacenza_minima set not null;

alter table prodotti drop constraint if exists prodotti_maggiorazione_check;
alter table prodotti add constraint prodotti_maggiorazione_check check (maggiorazione >= 0);

alter table prodotti drop constraint if exists prodotti_giacenza_minima_check;
alter table prodotti add constraint prodotti_giacenza_minima_check check (giacenza_minima >= 0);

commit;
