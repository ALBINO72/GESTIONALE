-- Esegui UNA volta nel SQL Editor di Supabase.
-- Lo storno toglie una parte o tutta la fattura, senza cancellarla.
-- Il numero della fattura resta. I pagamenti già registrati restano.
-- Non rieseguire schema.sql.

begin;

do $blocco$
declare
  v_nome text;
begin
  for v_nome in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'fatture'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%annullata%'
  loop
    execute format('alter table fatture drop constraint %I', v_nome);
  end loop;
end;
$blocco$;

alter table fatture add constraint fatture_stato_check
  check (stato in ('emessa', 'parziale', 'pagata', 'annullata', 'stornata'));

create table if not exists storni (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references fatture (id) on delete cascade,
  data date not null default current_date,
  motivo text not null check (length(trim(motivo)) > 0),
  creato_il timestamptz not null default now()
);

create table if not exists storno_righe (
  id uuid primary key default gen_random_uuid(),
  storno_id uuid not null references storni (id) on delete cascade,
  fattura_riga_id uuid references fattura_righe (id) on delete restrict,
  descrizione text not null check (length(trim(descrizione)) > 0),
  quantita numeric(12, 3),
  prezzo_unitario numeric(12, 2) not null check (prezzo_unitario >= 0),
  importo numeric(12, 2) not null check (importo > 0),
  unita_misura text not null default ''
);

create index if not exists storni_fattura_idx on storni (fattura_id, data);
create index if not exists storno_righe_storno_idx on storno_righe (storno_id);
create index if not exists storno_righe_riga_idx on storno_righe (fattura_riga_id);

alter table storni enable row level security;
revoke all on table storni from public, anon, authenticated;
grant select on table storni to authenticated;
drop policy if exists lettura_storni on storni;
create policy lettura_storni on storni
  for select to authenticated
  using (true);

alter table storno_righe enable row level security;
revoke all on table storno_righe from public, anon, authenticated;
grant select on table storno_righe to authenticated;
drop policy if exists lettura_storno_righe on storno_righe;
create policy lettura_storno_righe on storno_righe
  for select to authenticated
  using (true);

create or replace function public.aggiorna_stato_fattura(p_fattura uuid)
returns text
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_iva numeric;
  v_imponibile numeric;
  v_stornato numeric;
  v_netto numeric;
  v_totale numeric;
  v_pagato numeric;
  v_nuovo text;
begin
  select stato, iva_percentuale into v_stato, v_iva
  from fatture
  where id = p_fattura
  for update;

  if v_stato is null then
    raise exception 'Fattura non trovata';
  end if;
  if v_stato = 'annullata' then
    return 'annullata';
  end if;

  select coalesce(sum(
    round(
      case
        when quantita is null then prezzo_unitario
        else quantita * prezzo_unitario
      end
    , 2)
  ), 0)
    into v_imponibile
  from fattura_righe
  where fattura_id = p_fattura;

  select coalesce(sum(sr.importo), 0)
    into v_stornato
  from storno_righe sr
  join storni s on s.id = sr.storno_id
  where s.fattura_id = p_fattura;

  v_netto := round(v_imponibile - v_stornato, 2);
  if v_netto < 0 then
    v_netto := 0;
  end if;
  v_totale := round(v_netto * (1 + v_iva / 100), 2);

  select coalesce(sum(importo), 0) into v_pagato
  from pagamenti
  where fattura_id = p_fattura;

  if v_stornato > 0 and v_netto <= 0.009 then
    v_nuovo := 'stornata';
  elsif v_pagato <= 0 then
    v_nuovo := 'emessa';
  elsif v_pagato + 0.009 < v_totale then
    v_nuovo := 'parziale';
  else
    v_nuovo := 'pagata';
  end if;

  update fatture set stato = v_nuovo where id = p_fattura;
  return v_nuovo;
end;
$funzione$;

create or replace function public.proteggi_pagamento()
returns trigger
language plpgsql
set search_path = public
as $funzione$
declare
  v_stato text;
begin
  select stato into v_stato
  from fatture
  where id = coalesce(new.fattura_id, old.fattura_id);

  if v_stato = 'annullata' then
    raise exception 'La fattura è annullata';
  end if;
  if v_stato = 'stornata' and tg_op = 'INSERT' then
    raise exception 'La fattura è stornata per intero: non si aggiungono pagamenti';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$funzione$;

create or replace function public.blocca_annulla_se_storno()
returns trigger
language plpgsql
set search_path = public
as $funzione$
begin
  if new.stato = 'annullata'
    and old.stato is distinct from 'annullata'
    and exists (select 1 from storni where fattura_id = new.id)
  then
    raise exception 'Questa fattura ha uno storno. Togli lo storno prima di annullarla.';
  end if;
  return new;
end;
$funzione$;

drop trigger if exists fatture_blocca_annulla_se_storno on fatture;
create trigger fatture_blocca_annulla_se_storno
before update on fatture
for each row execute function public.blocca_annulla_se_storno();

create or replace function public.storna_fattura(
  p_fattura uuid,
  p_data date,
  p_motivo text,
  p_righe jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_motivo text;
  v_tutto boolean;
  v_id uuid;
  v_conteggio integer := 0;
  v_riga record;
  v_elemento jsonb;
  v_riga_id uuid;
  v_importo_riga numeric;
  v_gia_importo numeric;
  v_gia_qty numeric;
  v_resta_importo numeric;
  v_resta_qty numeric;
  v_chiesta numeric;
  v_importo numeric;
  v_qty numeric;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  v_motivo := btrim(coalesce(p_motivo, ''));
  if length(v_motivo) = 0 then
    raise exception 'Scrivi perché storni la fattura';
  end if;
  if p_data is null then
    raise exception 'Manca la data dello storno';
  end if;
  if p_righe is not null and jsonb_typeof(p_righe) <> 'array' then
    raise exception 'Lo storno non è leggibile';
  end if;

  select stato into v_stato
  from fatture
  where id = p_fattura
  for update;

  if v_stato is null then
    raise exception 'Fattura non trovata';
  end if;
  if v_stato = 'annullata' then
    raise exception 'La fattura è annullata';
  end if;
  if v_stato = 'stornata' then
    raise exception 'La fattura è già stornata per intero';
  end if;

  v_tutto := p_righe is null;

  insert into storni (fattura_id, data, motivo)
  values (p_fattura, p_data, v_motivo)
  returning id into v_id;

  if v_tutto then
    for v_riga in
      select *
      from fattura_righe
      where fattura_id = p_fattura
      order by ordine
    loop
      v_importo_riga := round(
        case
          when v_riga.quantita is null then v_riga.prezzo_unitario
          else v_riga.quantita * v_riga.prezzo_unitario
        end
      , 2);
      select coalesce(sum(importo), 0), coalesce(sum(quantita), 0)
        into v_gia_importo, v_gia_qty
      from storno_righe
      where fattura_riga_id = v_riga.id;
      v_resta_importo := round(v_importo_riga - v_gia_importo, 2);
      if v_resta_importo > 0.009 then
        v_qty := case
          when v_riga.quantita is null then null
          else v_riga.quantita - v_gia_qty
        end;
        insert into storno_righe (
          storno_id, fattura_riga_id, descrizione, quantita, prezzo_unitario, importo, unita_misura
        ) values (
          v_id, v_riga.id, v_riga.descrizione, v_qty, v_riga.prezzo_unitario, v_resta_importo, coalesce(v_riga.unita_misura, '')
        );
        v_conteggio := v_conteggio + 1;
      end if;
    end loop;
  else
    for v_elemento in select value from jsonb_array_elements(p_righe)
    loop
      v_riga_id := nullif(v_elemento->>'id', '')::uuid;
      select * into v_riga
      from fattura_righe
      where id = v_riga_id and fattura_id = p_fattura;
      if v_riga.id is null then
        raise exception 'Una riga non appartiene a questa fattura';
      end if;

      v_importo_riga := round(
        case
          when v_riga.quantita is null then v_riga.prezzo_unitario
          else v_riga.quantita * v_riga.prezzo_unitario
        end
      , 2);
      select coalesce(sum(importo), 0), coalesce(sum(quantita), 0)
        into v_gia_importo, v_gia_qty
      from storno_righe
      where fattura_riga_id = v_riga.id;
      v_resta_importo := round(v_importo_riga - v_gia_importo, 2);
      if v_resta_importo <= 0.009 then
        raise exception 'La riga "%" è già stornata', v_riga.descrizione;
      end if;

      if v_riga.quantita is null then
        v_chiesta := nullif(v_elemento->>'importo', '')::numeric;
        if v_chiesta is null or v_chiesta <= 0 then
          raise exception 'Scrivi l''importo da stornare per "%"', v_riga.descrizione;
        end if;
        if v_chiesta > v_resta_importo + 0.009 then
          raise exception 'Per "%" puoi stornare al massimo %s €', v_riga.descrizione, v_resta_importo;
        end if;
        v_importo := round(v_chiesta, 2);
        v_qty := null;
      else
        v_chiesta := nullif(v_elemento->>'quantita', '')::numeric;
        v_resta_qty := v_riga.quantita - v_gia_qty;
        if v_chiesta is null or v_chiesta <= 0 then
          raise exception 'Scrivi la quantità da stornare per "%"', v_riga.descrizione;
        end if;
        if v_chiesta > v_resta_qty + 0.0001 then
          raise exception 'Per "%" puoi stornare al massimo %s', v_riga.descrizione, v_resta_qty;
        end if;
        if abs(v_chiesta - v_resta_qty) <= 0.0001 then
          v_importo := v_resta_importo;
          v_qty := v_resta_qty;
        else
          v_importo := round(v_chiesta * v_riga.prezzo_unitario, 2);
          if v_importo > v_resta_importo then
            v_importo := v_resta_importo;
          end if;
          v_qty := v_chiesta;
        end if;
      end if;

      if v_importo is null or v_importo <= 0 then
        raise exception 'L''importo dello storno deve essere maggiore di zero';
      end if;

      insert into storno_righe (
        storno_id, fattura_riga_id, descrizione, quantita, prezzo_unitario, importo, unita_misura
      ) values (
        v_id, v_riga.id, v_riga.descrizione, v_qty, v_riga.prezzo_unitario, v_importo, coalesce(v_riga.unita_misura, '')
      );
      v_conteggio := v_conteggio + 1;
    end loop;
  end if;

  if v_conteggio = 0 then
    raise exception 'Non c''è più niente da stornare';
  end if;

  perform public.aggiorna_stato_fattura(p_fattura);
  return v_id;
exception
  when invalid_text_representation then
    raise exception 'Controlla le righe dello storno';
end;
$funzione$;

create or replace function public.togli_storno(p_storno uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_fattura uuid;
  v_stato text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select fattura_id into v_fattura
  from storni
  where id = p_storno
  for update;

  if v_fattura is null then
    raise exception 'Storno non trovato';
  end if;

  select stato into v_stato
  from fatture
  where id = v_fattura
  for update;

  if v_stato = 'annullata' then
    raise exception 'La fattura è annullata';
  end if;

  delete from storni where id = p_storno;
  perform public.aggiorna_stato_fattura(v_fattura);
end;
$funzione$;

revoke all on function public.storna_fattura(uuid, date, text, jsonb) from public, anon;
revoke all on function public.togli_storno(uuid) from public, anon;
grant execute on function public.storna_fattura(uuid, date, text, jsonb) to authenticated;
grant execute on function public.togli_storno(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
