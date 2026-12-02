-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge il lavoro allo scarico di magazzino.
-- Non rieseguire schema.sql.

begin;

alter table movimenti_magazzino
  add column if not exists lavoro_id uuid references lavori (id) on delete restrict;

alter table movimenti_magazzino drop constraint if exists movimenti_magazzino_check;

alter table movimenti_magazzino add constraint movimenti_magazzino_check check (
  (
    tipo = 'carico'
    and cantiere_id is null
    and lavoro_id is null
    and prezzo_acquisto is not null
    and prezzo_acquisto >= 0
  )
  or
  (
    tipo = 'scarico'
    and cantiere_id is not null
    and prezzo_acquisto is null
  )
);

create index if not exists movimenti_magazzino_lavoro_id_idx
  on movimenti_magazzino (lavoro_id);

commit;
