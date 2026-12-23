-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge lo sconto anche sulla computazione in bozza.
-- Lo sconto passa poi al preventivo quando emetti.
-- Prima deve essere gia stato eseguito offerta_sconto.sql.
-- Non rieseguire schema.sql.

begin;

alter table public.computazioni
  add column if not exists sconto_testo text;

create or replace function public.emetti_offerta(p_computazione uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_id uuid;
  v_numero integer;
  v_revisione integer := 0;
  v_lavoro uuid;
  v_stato text;
  v_iva numeric;
  v_sconto text;
  v_righe integer;
  v_rev_computazione integer;
  v_numero_padre integer;
  v_revisione_padre integer;
  v_stato_padre text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select lavoro_id, stato, iva_percentuale, revisione, sconto_testo
    into v_lavoro, v_stato, v_iva, v_rev_computazione, v_sconto
  from computazioni
  where id = p_computazione
  for update;

  if v_lavoro is null then
    raise exception 'Computazione non trovata';
  end if;
  if v_stato <> 'bozza' then
    raise exception 'Questa computazione non è più una bozza';
  end if;

  select count(*) into v_righe
  from computazione_righe
  where computazione_id = p_computazione;

  if v_righe = 0 then
    raise exception 'Aggiungi almeno un prodotto prima di emettere l''offerta';
  end if;

  select o.numero, o.revisione, o.stato
    into v_numero_padre, v_revisione_padre, v_stato_padre
  from computazioni c
  join offerte o on o.computazione_id = c.id
  where c.lavoro_id = v_lavoro
    and c.revisione = v_rev_computazione - 1;

  if v_stato_padre = 'revisionata' then
    v_numero := v_numero_padre;
    v_revisione := v_revisione_padre + 1;
  else
    insert into contatori as c (chiave, ultimo)
    values ('offerta', 1)
    on conflict (chiave) do update set ultimo = c.ultimo + 1
    returning ultimo into v_numero;
    v_revisione := 0;
  end if;

  insert into offerte (computazione_id, numero, revisione, note, iva_percentuale, sconto_testo)
  values (
    p_computazione,
    v_numero,
    v_revisione,
    nullif(trim(coalesce(p_note, '')), ''),
    v_iva,
    nullif(trim(coalesce(v_sconto, '')), '')
  )
  returning id into v_id;

  update computazioni set stato = 'offerta' where id = p_computazione;

  return v_id;
exception
  when unique_violation then
    raise exception 'Non sono riuscito a assegnare un numero univoco. Riprova.';
end;
$funzione$;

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
  v_sconto text;
  v_nuova uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.revisione, o.sconto_testo, c.id, c.lavoro_id, c.revisione, c.iva_percentuale
    into v_stato, v_revisione_offerta, v_sconto, v_computazione, v_lavoro, v_revisione, v_iva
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

  insert into computazioni (lavoro_id, revisione, titolo, stato, iva_percentuale, sconto_testo)
  values (
    v_lavoro,
    v_revisione + 1,
    'Revisione ' || (v_revisione_offerta + 1),
    'bozza',
    v_iva,
    nullif(trim(coalesce(v_sconto, '')), '')
  )
  returning id into v_nuova;

  insert into computazione_righe (
    computazione_id, prodotto_id, descrizione, quantita, prezzo_unitario,
    prezzo_acquisto, maggiorazione, unita_misura, ordine, capitolo
  )
  select v_nuova, prodotto_id, descrizione, quantita, prezzo_unitario,
    prezzo_acquisto, maggiorazione, unita_misura, ordine, capitolo
  from computazione_righe
  where computazione_id = v_computazione;

  return v_nuova;
end;
$funzione$;

create or replace function public.annulla_emissione(p_offerta uuid)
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
  v_sconto text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.sconto_testo, c.id, c.lavoro_id, c.revisione
    into v_stato, v_sconto, v_computazione, v_lavoro, v_revisione
  from offerte o
  join computazioni c on c.id = o.computazione_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato <> 'emessa' then
    raise exception 'Si può ritirare solo un''offerta ancora aperta';
  end if;
  if exists (
    select 1 from computazioni
    where lavoro_id = v_lavoro and revisione > v_revisione
  ) then
    raise exception 'Esiste già una revisione successiva';
  end if;
  if exists (
    select 1 from fatture
    where offerta_id = p_offerta and stato <> 'annullata'
  ) then
    raise exception 'C''è già una fattura collegata';
  end if;

  update computazioni
    set stato = 'bozza',
        sconto_testo = nullif(trim(coalesce(v_sconto, '')), '')
    where id = v_computazione;
  delete from offerte where id = p_offerta;

  return v_computazione;
end;
$funzione$;

commit;

notify pgrst, 'reload schema';
