-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge il magazzino al database che hai già. Non rieseguire schema.sql.

create table movimenti_magazzino (
  id uuid primary key default gen_random_uuid(),
  prodotto_id uuid not null references prodotti (id) on delete restrict,
  data date not null default current_date,
  tipo text not null check (tipo in ('carico', 'scarico')),
  quantita numeric(12, 3) not null check (quantita > 0),
  prezzo_acquisto numeric(12, 2),
  cantiere_id uuid references cantieri (id) on delete restrict,
  note text,
  creato_il timestamptz not null default now(),
  check (
    (tipo = 'carico' and cantiere_id is null and prezzo_acquisto is not null and prezzo_acquisto >= 0)
    or
    (tipo = 'scarico' and cantiere_id is not null and prezzo_acquisto is null)
  )
);

create index on movimenti_magazzino (prodotto_id, data);

create or replace function public.controlla_giacenza()
returns trigger
language plpgsql
set search_path = public
as $funzione$
declare
  v_prodotto uuid;
  v_giacenza numeric;
begin
  v_prodotto := case when tg_op = 'DELETE' then old.prodotto_id else new.prodotto_id end;

  select coalesce(sum(case when tipo = 'carico' then quantita else -quantita end), 0)
  into v_giacenza
  from movimenti_magazzino
  where prodotto_id = v_prodotto
    and (tg_op = 'INSERT' or id is distinct from old.id);

  if tg_op <> 'DELETE' then
    v_giacenza := v_giacenza + case when new.tipo = 'carico' then new.quantita else -new.quantita end;
  end if;

  if v_giacenza < -0.0001 then
    raise exception 'Non hai abbastanza pezzi in magazzino';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$funzione$;

create trigger movimenti_giacenza
before insert or update or delete on movimenti_magazzino
for each row execute function public.controlla_giacenza();

alter table movimenti_magazzino enable row level security;
revoke all on table movimenti_magazzino from public, anon, authenticated;
grant select, insert, update, delete on table movimenti_magazzino to authenticated;
create policy accesso_autenticati on movimenti_magazzino
  for all to authenticated using (true) with check (true);
