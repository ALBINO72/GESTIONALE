-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Salva l'offerta del grossista per un prodotto.
-- Lo stato «da acquistare» compare nell'elenco Scadenze.
-- Non rieseguire schema.sql.

begin;

create table if not exists offerte_prodotto (
  id uuid primary key default gen_random_uuid(),
  prodotto_id uuid not null references prodotti (id) on delete cascade,
  fornitore_id uuid references fornitori (id) on delete set null,
  data_offerta date not null default current_date,
  prezzo numeric(12, 2) not null default 0 check (prezzo >= 0),
  sconto numeric(8, 2) not null default 0 check (sconto >= 0 and sconto <= 100),
  sconto_1 numeric(8, 2) not null default 0 check (sconto_1 >= 0 and sconto_1 <= 100),
  sconto_2 numeric(8, 2) not null default 0 check (sconto_2 >= 0 and sconto_2 <= 100),
  stato text not null default 'da_acquistare' check (stato in ('da_acquistare', 'acquistata')),
  creato_il timestamptz not null default now()
);

create index if not exists offerte_prodotto_prodotto_idx
  on offerte_prodotto (prodotto_id, data_offerta desc);

alter table offerte_prodotto enable row level security;
revoke all on table offerte_prodotto from public, anon, authenticated;
grant select, insert, update, delete on table offerte_prodotto to authenticated;

drop policy if exists accesso_autenticati on offerte_prodotto;
create policy accesso_autenticati on offerte_prodotto
  for all to authenticated
  using (true)
  with check (true);

commit;

notify pgrst, 'reload schema';
