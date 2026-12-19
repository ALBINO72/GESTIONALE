-- Esegui UNA volta nel SQL Editor di Supabase.
-- I lavori extra si scrivono sul preventivo accettato, prima di emettere la fattura.
-- Quando premi Emetti fattura, queste righe entrano in fattura.
-- Non rieseguire schema.sql.

begin;

create table if not exists offerta_extra (
  id uuid primary key default gen_random_uuid(),
  offerta_id uuid not null references offerte (id) on delete cascade,
  prodotto_id uuid references prodotti (id) on delete set null,
  descrizione text not null check (length(trim(descrizione)) > 0),
  quantita numeric(12, 3),
  quantita_testo text,
  prezzo_unitario numeric(12, 2) not null check (prezzo_unitario >= 0),
  unita_misura text not null default 'pz',
  ordine integer not null default 0,
  creato_il timestamptz not null default now(),
  check (
    (
      quantita is not null
      and quantita > 0
      and quantita_testo is null
    )
    or (
      quantita is null
      and (quantita_testo is null or length(trim(quantita_testo)) > 0)
    )
  )
);

create index if not exists offerta_extra_offerta_idx on offerta_extra (offerta_id, ordine);

alter table offerta_extra enable row level security;
revoke all on table offerta_extra from public, anon, authenticated;
grant select, insert, update, delete on table offerta_extra to authenticated;

drop policy if exists accesso_autenticati on offerta_extra;
create policy accesso_autenticati on offerta_extra
  for all to authenticated
  using (true)
  with check (true);

create or replace function public.emetti_fattura(p_offerta uuid, p_data date default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_computazione uuid;
  v_lavoro uuid;
  v_iva numeric;
  v_data date;
  v_anno integer;
  v_numero integer;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.computazione_id, o.iva_percentuale, c.lavoro_id
    into v_stato, v_computazione, v_iva, v_lavoro
  from offerte o
  join computazioni c on c.id = o.computazione_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato not in ('accettata', 'accettata_revisione') then
    raise exception 'Si fattura solo un''offerta accettata';
  end if;
  if exists (
    select 1 from fatture
    where (offerta_id = p_offerta or lavoro_id = v_lavoro)
      and stato <> 'annullata'
  ) then
    raise exception 'Esiste già una fattura attiva per questo lavoro';
  end if;

  v_data := coalesce(p_data, current_date);
  v_anno := extract(year from v_data)::integer;

  insert into contatori as c (chiave, ultimo)
  values ('fattura-' || v_anno, 1)
  on conflict (chiave) do update set ultimo = c.ultimo + 1
  returning ultimo into v_numero;

  insert into fatture (offerta_id, lavoro_id, numero, anno, data, iva_percentuale)
  values (p_offerta, v_lavoro, v_numero, v_anno, v_data, v_iva)
  returning id into v_id;

  insert into fattura_righe (
    fattura_id, prodotto_id, descrizione, quantita, prezzo_unitario, unita_misura, extra, ordine
  )
  select v_id, prodotto_id, descrizione, quantita, prezzo_unitario, unita_misura, false, ordine
  from computazione_righe
  where computazione_id = v_computazione
  order by ordine;

  insert into fattura_righe (
    fattura_id, prodotto_id, descrizione, quantita, quantita_testo, prezzo_unitario, unita_misura, extra, ordine
  )
  select v_id, prodotto_id, descrizione, quantita, quantita_testo, prezzo_unitario, unita_misura, true, 1000 + ordine
  from offerta_extra
  where offerta_id = p_offerta
  order by ordine;

  update offerte set stato = 'fatturato' where id = p_offerta;

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
end;
$funzione$;

commit;

notify pgrst, 'reload schema';
