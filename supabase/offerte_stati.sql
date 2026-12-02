-- Esegui UNA volta nel SQL Editor di Supabase.
-- Non rieseguire schema.sql.
-- Stati: Emessa, Accettata, Revisionata, Rifiutata, Accettata revisione.
-- La revisione tiene il numero dell'offerta: OFF-0002/Rev 1, OFF-0002/Rev 2.

begin;

alter table offerte add column if not exists revisione integer not null default 0 check (revisione >= 0);

alter table offerte drop constraint if exists offerte_numero_key;
alter table offerte drop constraint if exists offerte_numero_revisione_key;
alter table offerte drop constraint if exists offerte_stato_check;

alter table offerte add constraint offerte_stato_check
  check (stato in ('emessa', 'accettata', 'revisionata', 'rifiutata', 'accettata_revisione', 'da_revisionare'));

update offerte set stato = 'revisionata' where stato = 'da_revisionare';

with recursive ordinata as (
  select
    o.id,
    o.numero as numero_vecchio,
    o.stato,
    c.lavoro_id,
    row_number() over (partition by c.lavoro_id order by c.revisione, o.creato_il) as pos
  from offerte o
  join computazioni c on c.id = o.computazione_id
),
catena as (
  select id, lavoro_id, pos, stato, numero_vecchio as numero, 0 as revisione
  from ordinata
  where pos = 1
  union all
  select
    o.id,
    o.lavoro_id,
    o.pos,
    o.stato,
    case when c.stato = 'revisionata' then c.numero else o.numero_vecchio end,
    case when c.stato = 'revisionata' then c.revisione + 1 else 0 end
  from ordinata o
  join catena c on c.lavoro_id = o.lavoro_id and o.pos = c.pos + 1
)
update offerte o
set
  numero = catena.numero,
  revisione = catena.revisione,
  stato = case
    when o.stato = 'accettata' and catena.revisione > 0 then 'accettata_revisione'
    else o.stato
  end
from catena
where o.id = catena.id;

alter table offerte drop constraint if exists offerte_stato_check;
alter table offerte add constraint offerte_stato_check
  check (stato in ('emessa', 'accettata', 'revisionata', 'rifiutata', 'accettata_revisione'));

alter table offerte add constraint offerte_numero_revisione_key unique (numero, revisione);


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
  v_righe integer;
  v_rev_computazione integer;
  v_numero_padre integer;
  v_revisione_padre integer;
  v_stato_padre text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select lavoro_id, stato, iva_percentuale, revisione
    into v_lavoro, v_stato, v_iva, v_rev_computazione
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

  insert into offerte (computazione_id, numero, revisione, note, iva_percentuale)
  values (
    p_computazione,
    v_numero,
    v_revisione,
    nullif(trim(coalesce(p_note, '')), ''),
    v_iva
  )
  returning id into v_id;

  update computazioni set stato = 'offerta' where id = p_computazione;
  update lavori
    set stato = 'in_offerta'
  where id = v_lavoro
    and stato in ('richiesto', 'rifiutato');

  return v_id;
exception
  when unique_violation then
    raise exception 'Non sono riuscito a assegnare un numero univoco. Riprova.';
end;
$funzione$;

create or replace function public.accetta_offerta(p_offerta uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_lavoro uuid;
  v_computazione uuid;
  v_stato text;
  v_revisione integer;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.computazione_id, o.revisione, c.lavoro_id
    into v_stato, v_computazione, v_revisione, v_lavoro
  from offerte o
  join computazioni c on c.id = o.computazione_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato <> 'emessa' then
    raise exception 'Si può accettare solo un''offerta ancora aperta';
  end if;

  update offerte
    set stato = case when v_revisione > 0 then 'accettata_revisione' else 'accettata' end,
        data_accettazione = current_date
  where id = p_offerta;

  update computazioni set stato = 'accettata' where id = v_computazione;
  update lavori
    set stato = 'accettato'
  where id = v_lavoro
    and stato in ('richiesto', 'in_offerta', 'rifiutato', 'accettato');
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

create or replace function public.nuova_computazione(p_lavoro uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_bozza uuid;
  v_revisione integer;
  v_nuova uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select stato into v_stato from lavori where id = p_lavoro for update;
  if v_stato is null then
    raise exception 'Lavoro non trovato';
  end if;

  select id into v_bozza
  from computazioni
  where lavoro_id = p_lavoro and stato = 'bozza'
  limit 1;

  if v_bozza is not null then
    return v_bozza;
  end if;

  if exists (
    select 1
    from offerte o
    join computazioni c on c.id = o.computazione_id
    where c.lavoro_id = p_lavoro and o.stato = 'emessa'
  ) then
    raise exception 'C''è già un''offerta aperta. Aprila: puoi accettarla, rifiutarla o chiedere una revisione.';
  end if;

  if exists (
    select 1
    from offerte o
    join computazioni c on c.id = o.computazione_id
    where c.lavoro_id = p_lavoro and o.stato in ('accettata', 'accettata_revisione')
  ) then
    raise exception 'Questo lavoro ha già un''offerta accettata';
  end if;

  select coalesce(max(revisione), -1) + 1 into v_revisione
  from computazioni
  where lavoro_id = p_lavoro;

  insert into computazioni (lavoro_id, revisione, titolo, stato)
  values (
    p_lavoro,
    v_revisione,
    case when v_revisione = 0 then 'Computazione iniziale' else 'Computazione ' || v_revisione end,
    'bozza'
  )
  returning id into v_nuova;

  if v_stato = 'rifiutato' then
    update lavori set stato = 'richiesto' where id = p_lavoro;
  end if;

  return v_nuova;
end;
$funzione$;

create or replace function public.elimina_bozza(p_computazione uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_lavoro uuid;
  v_revisione integer;
  v_stato text;
  v_precedente uuid;
  v_stato_offerta text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select lavoro_id, revisione, stato
    into v_lavoro, v_revisione, v_stato
  from computazioni
  where id = p_computazione
  for update;

  if v_lavoro is null then
    raise exception 'Computazione non trovata';
  end if;
  if v_stato <> 'bozza' then
    raise exception 'Si può annullare solo una bozza';
  end if;

  delete from computazioni where id = p_computazione;

  if v_revisione = 0 then
    return v_lavoro;
  end if;

  select c.id, o.stato
    into v_precedente, v_stato_offerta
  from computazioni c
  left join offerte o on o.computazione_id = c.id
  where c.lavoro_id = v_lavoro
    and c.revisione = v_revisione - 1;

  if v_stato_offerta = 'revisionata' then
    update computazioni set stato = 'offerta' where id = v_precedente;
    update offerte set stato = 'emessa'
    where computazione_id = v_precedente and stato = 'revisionata';
  elsif v_stato_offerta = 'rifiutata' then
    update lavori set stato = 'rifiutato'
    where id = v_lavoro and stato = 'richiesto';
  end if;

  return v_lavoro;
end;
$funzione$;

create or replace function public.annulla_accettazione(p_offerta uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_computazione uuid;
  v_lavoro uuid;
  v_stato_lavoro text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, c.id, c.lavoro_id, l.stato
    into v_stato, v_computazione, v_lavoro, v_stato_lavoro
  from offerte o
  join computazioni c on c.id = o.computazione_id
  join lavori l on l.id = c.lavoro_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato not in ('accettata', 'accettata_revisione') then
    raise exception 'Questa offerta non è accettata';
  end if;
  if exists (
    select 1 from fatture
    where offerta_id = p_offerta and stato <> 'annullata'
  ) then
    raise exception 'C''è già una fattura: non posso riaprire l''offerta';
  end if;
  if v_stato_lavoro <> 'accettato' then
    raise exception 'Il lavoro è già iniziato. Non annullo l''accettazione.';
  end if;

  update offerte
    set stato = 'emessa', data_accettazione = null
  where id = p_offerta;
  update computazioni set stato = 'offerta' where id = v_computazione;
  update lavori set stato = 'in_offerta' where id = v_lavoro;
end;
$funzione$;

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

  update lavori
    set stato = 'fatturato'
  where id = v_lavoro
    and stato in ('accettato', 'in_corso', 'completato', 'fatturato');

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
end;
$funzione$;

commit;
