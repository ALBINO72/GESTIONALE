-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge marca e tre sconti in percentuale ai prodotti.
-- Non rieseguire schema.sql.

begin;

alter table prodotti
  add column if not exists marca text;

alter table prodotti
  add column if not exists sconto numeric(8, 2);

alter table prodotti
  add column if not exists sconto_1 numeric(8, 2);

alter table prodotti
  add column if not exists sconto_2 numeric(8, 2);

update prodotti
set sconto = 0
where sconto is null;

update prodotti
set sconto_1 = 0
where sconto_1 is null;

update prodotti
set sconto_2 = 0
where sconto_2 is null;

alter table prodotti
  alter column sconto set default 0,
  alter column sconto set not null;

alter table prodotti
  alter column sconto_1 set default 0,
  alter column sconto_1 set not null;

alter table prodotti
  alter column sconto_2 set default 0,
  alter column sconto_2 set not null;

alter table prodotti drop constraint if exists prodotti_sconto_check;
alter table prodotti add constraint prodotti_sconto_check
  check (sconto >= 0 and sconto <= 100);

alter table prodotti drop constraint if exists prodotti_sconto_1_check;
alter table prodotti add constraint prodotti_sconto_1_check
  check (sconto_1 >= 0 and sconto_1 <= 100);

alter table prodotti drop constraint if exists prodotti_sconto_2_check;
alter table prodotti add constraint prodotti_sconto_2_check
  check (sconto_2 >= 0 and sconto_2 <= 100);

commit;
