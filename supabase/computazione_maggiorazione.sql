-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Salva sulla riga di computazione il prezzo di acquisto e la maggiorazione usati.
-- Non rieseguire schema.sql.

begin;

alter table computazione_righe
  add column if not exists prezzo_acquisto numeric(12, 2);

alter table computazione_righe
  add column if not exists maggiorazione numeric(8, 2);

alter table computazione_righe drop constraint if exists computazione_righe_prezzo_acquisto_check;
alter table computazione_righe add constraint computazione_righe_prezzo_acquisto_check
  check (prezzo_acquisto is null or prezzo_acquisto >= 0);

alter table computazione_righe drop constraint if exists computazione_righe_maggiorazione_check;
alter table computazione_righe add constraint computazione_righe_maggiorazione_check
  check (maggiorazione is null or maggiorazione >= 0);

create or replace function public.nuova_revisione(p_offerta uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_computazione uuid;
  v_lavoro uuid;
  v_revisione integer;
  v_revisione_offerta integer;
  v_iva numeric;
  v_nuova uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.revisione, c.id, c.lavoro_id, c.revisione, c.iva_percentuale
    into v_stato, v_revisione_offerta, v_computazione, v_lavoro, v_revisione, v_iva
  from offerte o
  join computazioni c on c.id = o.computazione_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato <> 'emessa' then
    raise exception 'Puoi chiedere una revisione solo di un''offerta ancora aperta';
  end if;
  if exists (
    select 1 from computazioni
    where lavoro_id = v_lavoro and stato = 'bozza'
  ) then
    raise exception 'C''è già una bozza aperta per questo lavoro';
  end if;

  update offerte set stato = 'revisionata' where id = p_offerta;
  update computazioni set stato = 'superata' where id = v_computazione;

  insert into computazioni (lavoro_id, revisione, titolo, stato, iva_percentuale)
  values (v_lavoro, v_revisione + 1, 'Revisione ' || (v_revisione_offerta + 1), 'bozza', v_iva)
  returning id into v_nuova;

  insert into computazione_righe (
    computazione_id, prodotto_id, descrizione, quantita, prezzo_unitario,
    prezzo_acquisto, maggiorazione, unita_misura, ordine
  )
  select v_nuova, prodotto_id, descrizione, quantita, prezzo_unitario,
    prezzo_acquisto, maggiorazione, unita_misura, ordine
  from computazione_righe
  where computazione_id = v_computazione;

  return v_nuova;
end;
$funzione$;

commit;
