-- Esegui UNA volta nel SQL Editor di Supabase.
-- Aggiunge lo stato Fatturato ai preventivi che hanno già una fattura.
-- Non rieseguire schema.sql.

begin;

alter table offerte drop constraint if exists offerte_stato_check;

alter table offerte add constraint offerte_stato_check
  check (stato in ('emessa', 'accettata', 'revisionata', 'rifiutata', 'accettata_revisione', 'fatturato'));

update offerte o
set stato = 'fatturato'
where exists (
  select 1 from fatture f
  where f.offerta_id = o.id
    and f.stato <> 'annullata'
);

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

  update offerte set stato = 'fatturato' where id = p_offerta;

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
end;
$funzione$;

create or replace function public.annulla_fattura(p_fattura uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_lavoro uuid;
  v_offerta uuid;
  v_revisione integer;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select stato, lavoro_id, offerta_id into v_stato, v_lavoro, v_offerta
  from fatture
  where id = p_fattura
  for update;

  if v_lavoro is null then
    raise exception 'Fattura non trovata';
  end if;
  if v_stato = 'annullata' then
    raise exception 'La fattura è già annullata';
  end if;
  if exists (select 1 from pagamenti where fattura_id = p_fattura) then
    raise exception 'Togli prima i pagamenti, poi annulla la fattura';
  end if;

  update fatture set stato = 'annullata' where id = p_fattura;

  select revisione into v_revisione from offerte where id = v_offerta;
  update offerte
    set stato = case when coalesce(v_revisione, 0) > 0 then 'accettata_revisione' else 'accettata' end
  where id = v_offerta
    and stato = 'fatturato';
end;
$funzione$;

commit;
