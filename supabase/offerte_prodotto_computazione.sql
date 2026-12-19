-- Eseguilo nell'editor SQL di Supabase.
-- Se l'hai già eseguito, eseguilo di nuovo: aggiunge solo ciò che manca.
-- Ogni prodotto da acquistare resta legato alla sua computazione, con la quantità.
-- La stessa caldaia può servire 1 pezzo su un preventivo e 5 su un altro.
-- Se togli la riga dalla computazione, sparisce anche dai da acquistare.
-- Non rieseguire schema.sql.

begin;

alter table offerte_prodotto
  add column if not exists computazione_id uuid references computazioni (id) on delete cascade;

alter table offerte_prodotto
  add column if not exists computazione_riga_id uuid references computazione_righe (id) on delete cascade;

alter table offerte_prodotto
  add column if not exists quantita numeric(12, 3) not null default 1;

do $vincolo$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'offerte_prodotto_quantita_check'
  ) then
    alter table offerte_prodotto
      add constraint offerte_prodotto_quantita_check check (quantita > 0);
  end if;
end
$vincolo$;

create index if not exists offerte_prodotto_computazione_idx
  on offerte_prodotto (computazione_id);

alter table offerte_prodotto
  add column if not exists movimento_id uuid references movimenti_magazzino (id) on delete set null;

commit;

notify pgrst, 'reload schema';
