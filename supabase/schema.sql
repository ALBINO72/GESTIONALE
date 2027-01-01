-- Albino — tabelle del gestionale termoidraulica
-- Eseguilo UNA volta in Supabase: SQL Editor > New query > Incolla > Run.
--
-- Cliente
--   └── Cantiere
--         └── Unità
--               └── Lavoro
--                     └── Computazione (iniziale, poi revisioni)
--                           └── Righe copiate dal catalogo prodotti
--                                 └── Offerta  OFF-0001, OFF-0002, ...
--                                       └── Fattura  1/2026, 2/2026, ...
--                                             └── Pagamenti
-- Fornitore
--   ├── Referenti
--   └── Prodotti di listino
-- Dati azienda: una sola riga, usata da preventivi, stampe e IVA.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Anagrafiche
-- ---------------------------------------------------------------------------

create table clienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  tipo text not null default 'privato' check (tipo in ('privato', 'azienda')),
  codice_fiscale text,
  partita_iva text,
  nato_a text,
  nato_il date,
  telefono text,
  email text,
  indirizzo text,
  citta text,
  cap text,
  note text,
  creato_il timestamptz not null default now()
);

create table cantieri (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clienti (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  indirizzo text,
  citta text,
  cap text,
  stato text not null default 'da_fare'
    check (stato in ('da_fare', 'in_corso', 'chiuso')),
  note text,
  creato_il timestamptz not null default now()
);

create table unita (
  id uuid primary key default gen_random_uuid(),
  cantiere_id uuid not null references cantieri (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  piano text,
  tipologia text not null default 'appartamento'
    check (tipologia in ('appartamento', 'villa', 'negozio', 'ufficio', 'centrale termica', 'altro')),
  note text,
  creato_il timestamptz not null default now()
);

create table lavori (
  id uuid primary key default gen_random_uuid(),
  unita_id uuid not null references unita (id) on delete cascade,
  titolo text not null check (length(trim(titolo)) > 0),
  descrizione text,
  stato text not null default 'possibile'
    check (stato in ('possibile', 'da_fare', 'in_corso', 'ultimato', 'annullato', 'sospeso', 'rifiutato')),
  data_richiesta date not null default current_date,
  creato_il timestamptz not null default now()
);

create table fornitori (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  partita_iva text,
  telefono text,
  email text,
  pec text,
  iban text,
  indirizzo text,
  citta text,
  note text,
  creato_il timestamptz not null default now()
);

create table referenti (
  id uuid primary key default gen_random_uuid(),
  fornitore_id uuid not null references fornitori (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  telefono text,
  email text,
  note text,
  creato_il timestamptz not null default now()
);

-- Una sola riga: i dati della ditta si cambiano da Impostazioni.
create table dati_azienda (
  id smallint primary key default 1 check (id = 1),
  nome text not null check (length(trim(nome)) > 0),
  attivita text,
  indirizzo text,
  civico text,
  comune text,
  provincia text,
  cap text,
  partita_iva text,
  codice_fiscale text,
  telefono text,
  email text,
  pec text,
  iban text,
  aggiornato_il timestamptz not null default now()
);

insert into dati_azienda (
  id, nome, attivita, indirizzo, civico, comune, provincia, cap,
  partita_iva, codice_fiscale, telefono, email, pec, iban
) values (
  1,
  'POZZOLI ALBINO',
  'Riscaldamento - Idraulica - Condizionamento',
  'Via Esempio',
  '1',
  'Città',
  null,
  null,
  null,
  null,
  null,
  null,
  null,
  null
);

-- Listino: il prezzo può cambiare nel tempo.
create table prodotti (
  id uuid primary key default gen_random_uuid(),
  fornitore_id uuid not null references fornitori (id) on delete restrict,
  codice text,
  marca text,
  categoria text,
  serie text,
  anno smallint check (anno is null or (anno >= 1900 and anno <= 2100)),
  descrizione text not null check (length(trim(descrizione)) > 0),
  unita_misura text not null default 'pz',
  prezzo numeric(12, 2) not null default 0 check (prezzo >= 0),
  maggiorazione numeric(8, 2) not null default 0 check (maggiorazione >= 0),
  sconto numeric(8, 2) not null default 0 check (sconto >= 0 and sconto <= 100),
  sconto_1 numeric(8, 2) not null default 0 check (sconto_1 >= 0 and sconto_1 <= 100),
  sconto_2 numeric(8, 2) not null default 0 check (sconto_2 >= 0 and sconto_2 <= 100),
  giacenza_minima numeric(12, 3) not null default 5 check (giacenza_minima >= 0),
  note text,
  attivo boolean not null default true,
  creato_il timestamptz not null default now()
);

-- Magazzino: non si salva la giacenza. Si salva ogni carico e ogni scarico.
-- Giacenza = somma carichi − somma scarichi. Il prezzo è quello pagato al carico.
create table movimenti_magazzino (
  id uuid primary key default gen_random_uuid(),
  prodotto_id uuid not null references prodotti (id) on delete restrict,
  data date not null default current_date,
  tipo text not null check (tipo in ('carico', 'scarico')),
  quantita numeric(12, 3) not null check (quantita > 0),
  prezzo_acquisto numeric(12, 2),
  cantiere_id uuid references cantieri (id) on delete restrict,
  lavoro_id uuid references lavori (id) on delete restrict,
  note text,
  creato_il timestamptz not null default now(),
  check (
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
  )
);

create index on movimenti_magazzino (prodotto_id, data);
create index on movimenti_magazzino (lavoro_id);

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

-- ---------------------------------------------------------------------------
-- Computazione, offerta, fattura
-- Il prezzo in riga è una copia: se il listino cambia, l'offerta vecchia resta.
-- ---------------------------------------------------------------------------

create table computazioni (
  id uuid primary key default gen_random_uuid(),
  lavoro_id uuid not null references lavori (id) on delete cascade,
  revisione integer not null default 0 check (revisione >= 0),
  titolo text not null default 'Computazione iniziale',
  note text,
  stato text not null default 'bozza'
    check (stato in ('bozza', 'offerta', 'accettata', 'superata')),
  iva_percentuale numeric(5, 2) not null default 22 check (iva_percentuale >= 0 and iva_percentuale <= 100),
  creato_il timestamptz not null default now(),
  unique (lavoro_id, revisione)
);

create unique index una_bozza_per_lavoro
  on computazioni (lavoro_id)
  where stato = 'bozza';

create table computazione_righe (
  id uuid primary key default gen_random_uuid(),
  computazione_id uuid not null references computazioni (id) on delete cascade,
  prodotto_id uuid references prodotti (id) on delete set null,
  descrizione text not null check (length(trim(descrizione)) > 0),
  quantita numeric(12, 3) not null check (quantita > 0),
  prezzo_unitario numeric(12, 2) not null check (prezzo_unitario >= 0),
  prezzo_acquisto numeric(12, 2) check (prezzo_acquisto is null or prezzo_acquisto >= 0),
  maggiorazione numeric(8, 2) check (maggiorazione is null or maggiorazione >= 0),
  unita_misura text not null default 'pz',
  ordine integer not null default 0,
  capitolo text
);

-- Contatore nascosto: le pagine non lo leggono, lo usano solo le funzioni sotto.
create table contatori (
  chiave text primary key,
  ultimo integer not null default 0 check (ultimo >= 0)
);

create table offerte (
  id uuid primary key default gen_random_uuid(),
  computazione_id uuid not null unique references computazioni (id) on delete cascade,
  numero integer not null check (numero > 0),
  revisione integer not null default 0 check (revisione >= 0),
  data date not null default current_date,
  data_accettazione date,
  stato text not null default 'emessa'
    check (stato in ('emessa', 'accettata', 'revisionata', 'rifiutata', 'accettata_revisione', 'fatturato')),
  unique (numero, revisione),
  iva_percentuale numeric(5, 2) not null default 22 check (iva_percentuale >= 0 and iva_percentuale <= 100),
  note text,
  creato_il timestamptz not null default now()
);

create table fatture (
  id uuid primary key default gen_random_uuid(),
  offerta_id uuid references offerte (id) on delete restrict,
  lavoro_id uuid not null references lavori (id) on delete restrict,
  numero integer not null check (numero > 0),
  anno integer not null check (anno >= 2000),
  data date not null default current_date,
  stato text not null default 'emessa'
    check (stato in ('emessa', 'parziale', 'pagata', 'annullata')),
  iva_percentuale numeric(5, 2) not null default 22 check (iva_percentuale >= 0 and iva_percentuale <= 100),
  note text,
  creato_il timestamptz not null default now(),
  unique (anno, numero)
);

-- Una sola fattura valida per offerta e per lavoro. Quelle annullate restano in archivio.
create unique index fatture_una_attiva_per_offerta
  on fatture (offerta_id)
  where stato <> 'annullata';

create unique index fatture_una_attiva_per_lavoro
  on fatture (lavoro_id)
  where stato <> 'annullata';

create table fattura_righe (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references fatture (id) on delete cascade,
  prodotto_id uuid references prodotti (id) on delete set null,
  descrizione text not null check (length(trim(descrizione)) > 0),
  quantita numeric(12, 3),
  quantita_testo text,
  prezzo_unitario numeric(12, 2) not null check (prezzo_unitario >= 0),
  unita_misura text not null default 'pz',
  extra boolean not null default false,
  check (
    (
      extra = false
      and quantita is not null
      and quantita > 0
      and quantita_testo is null
    )
    or (
      extra = true
      and quantita is not null
      and quantita > 0
      and quantita_testo is null
    )
    or (
      extra = true
      and quantita is null
      and (quantita_testo is null or length(trim(quantita_testo)) > 0)
    )
  ),
  ordine integer not null default 0
);

create table pagamenti (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references fatture (id) on delete cascade,
  data date not null default current_date,
  importo numeric(12, 2) not null check (importo > 0),
  metodo text not null default 'bonifico'
    check (metodo in ('bonifico', 'contanti', 'assegno', 'carta', 'altro')),
  note text,
  creato_il timestamptz not null default now()
);

create index on cantieri (cliente_id);
create index on referenti (fornitore_id);
create index on unita (cantiere_id);
create index on lavori (unita_id);
create index on computazioni (lavoro_id);
create index on computazione_righe (computazione_id);
create index on prodotti (fornitore_id);
create index on fatture (lavoro_id);
create index on fattura_righe (fattura_id);
create index on pagamenti (fattura_id);

-- Rate di una fattura attiva: quanto il cliente deve pagare e quando.
create table fattura_rate (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references fatture (id) on delete cascade,
  numero integer not null check (numero > 0),
  importo numeric(12, 2) not null check (importo > 0),
  data_scadenza date not null,
  avviso_giorni integer not null default 10 check (avviso_giorni >= 0 and avviso_giorni <= 365),
  pagata boolean not null default false,
  data_pagamento date,
  pagamento_id uuid references pagamenti (id) on delete set null,
  appunto_id uuid,
  creato_il timestamptz not null default now(),
  unique (fattura_id, numero)
);

create index on fattura_rate (fattura_id);

alter table pagamenti
  add column rata_id uuid references fattura_rate (id) on delete set null;

create index on pagamenti (rata_id);

create or replace function public.fattura_rate_dopo_cancellazione()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.appunto_id is not null then
    delete from appunti where id = old.appunto_id;
  end if;
  return null;
end;
$$;

create trigger fattura_rate_pulisci_appunto
after delete on fattura_rate
for each row execute function public.fattura_rate_dopo_cancellazione();

-- ---------------------------------------------------------------------------
-- Funzioni: il numero viene assegnato qui, così due persone non prendono
-- lo stesso numero anche se premono il pulsante nello stesso momento.
-- ---------------------------------------------------------------------------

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
end;
$funzione$;

create or replace function public.rifiuta_offerta(p_offerta uuid)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_lavoro uuid;
  v_computazione uuid;
  v_stato text;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, o.computazione_id, c.lavoro_id
    into v_stato, v_computazione, v_lavoro
  from offerte o
  join computazioni c on c.id = o.computazione_id
  where o.id = p_offerta
  for update of o;

  if v_computazione is null then
    raise exception 'Offerta non trovata';
  end if;
  if v_stato <> 'emessa' then
    raise exception 'Si può rifiutare solo un''offerta ancora aperta';
  end if;

  update offerte set stato = 'rifiutata' where id = p_offerta;
  update computazioni set stato = 'superata' where id = v_computazione;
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
    prezzo_acquisto, maggiorazione, unita_misura, ordine, capitolo
  )
  select v_nuova, prodotto_id, descrizione, quantita, prezzo_unitario,
    prezzo_acquisto, maggiorazione, unita_misura, ordine, capitolo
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
  end if;

  return v_lavoro;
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
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, c.id, c.lavoro_id, c.revisione
    into v_stato, v_computazione, v_lavoro, v_revisione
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

  delete from offerte where id = p_offerta;
  update computazioni set stato = 'bozza' where id = v_computazione;

  return v_computazione;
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
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select o.stato, c.id
    into v_stato, v_computazione
  from offerte o
  join computazioni c on c.id = o.computazione_id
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

  update offerte
    set stato = 'emessa', data_accettazione = null
  where id = p_offerta;
  update computazioni set stato = 'offerta' where id = v_computazione;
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

  update offerte set stato = 'fatturato' where id = p_offerta;

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
end;
$funzione$;

create or replace function public.emetti_fattura_libera(
  p_lavoro uuid,
  p_data date,
  p_iva numeric,
  p_righe jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_data date;
  v_anno integer;
  v_numero integer;
  v_id uuid;
  v_ordine integer := 0;
  v_elemento record;
  v_riga jsonb;
  v_descrizione text;
  v_quantita numeric;
  v_prezzo numeric;
  v_unita text;
  v_prodotto uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;
  if p_lavoro is null or not exists (select 1 from lavori where id = p_lavoro) then
    raise exception 'Scegli il lavoro';
  end if;
  if p_iva is null or p_iva < 0 or p_iva > 100 then
    raise exception 'L''IVA deve essere tra 0 e 100';
  end if;
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) < 1 then
    raise exception 'Aggiungi almeno un prodotto';
  end if;
  if exists (
    select 1 from fatture
    where lavoro_id = p_lavoro and stato <> 'annullata'
  ) then
    raise exception 'Questo lavoro ha già una fattura. Scegline un altro oppure annulla quella esistente.';
  end if;

  v_data := coalesce(p_data, current_date);
  v_anno := extract(year from v_data)::integer;

  insert into contatori as c (chiave, ultimo)
  values ('fattura-' || v_anno, 1)
  on conflict (chiave) do update set ultimo = c.ultimo + 1
  returning ultimo into v_numero;

  insert into fatture (offerta_id, lavoro_id, numero, anno, data, iva_percentuale)
  values (null, p_lavoro, v_numero, v_anno, v_data, p_iva)
  returning id into v_id;

  for v_elemento in select value from jsonb_array_elements(p_righe)
  loop
    v_ordine := v_ordine + 1;
    v_riga := v_elemento.value;
    v_descrizione := btrim(v_riga->>'descrizione');
    v_quantita := nullif(v_riga->>'quantita', '')::numeric;
    v_prezzo := nullif(v_riga->>'prezzo_unitario', '')::numeric;
    v_unita := coalesce(nullif(btrim(v_riga->>'unita_misura'), ''), 'pz');
    v_prodotto := nullif(v_riga->>'prodotto_id', '')::uuid;
    if v_descrizione is null or length(v_descrizione) = 0 then
      raise exception 'Ogni riga ha una descrizione';
    end if;
    if v_quantita is null or v_quantita <= 0 then
      raise exception 'Ogni riga ha una quantità maggiore di zero';
    end if;
    if v_prezzo is null or v_prezzo < 0 then
      raise exception 'Ogni riga ha un prezzo zero o maggiore';
    end if;
    insert into fattura_righe (
      fattura_id, prodotto_id, descrizione, quantita, prezzo_unitario, unita_misura, extra, ordine
    ) values (
      v_id, v_prodotto, v_descrizione, v_quantita, v_prezzo, v_unita, false, v_ordine
    );
  end loop;

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
  when invalid_text_representation then
    raise exception 'Controlla prodotti, quantità e prezzi';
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

  select coalesce(sum(round(quantita * prezzo_unitario, 2)), 0)
    into v_imponibile
  from fattura_righe
  where fattura_id = p_fattura;

  v_totale := round(v_imponibile * (1 + v_iva / 100), 2);

  select coalesce(sum(importo), 0) into v_pagato
  from pagamenti
  where fattura_id = p_fattura;

  if v_pagato <= 0 then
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

-- Le righe della computazione si cambiano solo mentre è una bozza.
-- Se stai eliminando il lavoro intero, il trigger qui sopra alza una bandierina
-- e le righe possono essere cancellate insieme alla computazione.
create or replace function public.segna_elimina_computazione()
returns trigger
language plpgsql
set search_path = public
as $funzione$
begin
  perform set_config('albino.elimina_computazione', '1', true);
  return old;
end;
$funzione$;

create trigger computazioni_prima_elimina
before delete on computazioni
for each row execute function public.segna_elimina_computazione();

create or replace function public.solo_bozza_righe()
returns trigger
language plpgsql
set search_path = public
as $funzione$
declare
  v_stato text;
begin
  if tg_op = 'DELETE' and current_setting('albino.elimina_computazione', true) = '1' then
    return old;
  end if;

  select stato into v_stato
  from computazioni
  where id = coalesce(new.computazione_id, old.computazione_id);

  if v_stato is distinct from 'bozza' then
    raise exception 'La computazione non è più modificabile. Serve una revisione.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$funzione$;

create trigger computazione_righe_solo_bozza
before insert or update or delete on computazione_righe
for each row execute function public.solo_bozza_righe();

-- Dall'offerta accettata le righe restano. Si possono aggiungere o togliere solo gli extra.
create or replace function public.proteggi_righe_fattura()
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

  if tg_op = 'DELETE' and old.extra = false then
    raise exception 'Le righe che arrivano dall''offerta non si possono togliere';
  end if;

  if tg_op = 'UPDATE' and old.extra = false then
    raise exception 'Le righe dell''offerta non si modificano';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$funzione$;

create trigger fattura_righe_protette
before insert or update or delete on fattura_righe
for each row execute function public.proteggi_righe_fattura();

create or replace function public.dopo_movimento_fattura()
returns trigger
language plpgsql
security definer
set search_path = public
as $funzione$
begin
  perform public.aggiorna_stato_fattura(coalesce(new.fattura_id, old.fattura_id));
  return null;
end;
$funzione$;

create trigger fattura_righe_aggiorna_stato
after insert or update or delete on fattura_righe
for each row execute function public.dopo_movimento_fattura();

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

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$funzione$;

create trigger pagamenti_protetti
before insert or update or delete on pagamenti
for each row execute function public.proteggi_pagamento();

create or replace function public.dopo_pagamento()
returns trigger
language plpgsql
security definer
set search_path = public
as $funzione$
begin
  perform public.aggiorna_stato_fattura(coalesce(new.fattura_id, old.fattura_id));
  return null;
end;
$funzione$;

create trigger pagamenti_aggiorna_stato
after insert or update or delete on pagamenti
for each row execute function public.dopo_pagamento();

-- Scadenze di pagamento di un acquisto: rata unica o più rate.
-- L'avviso in agenda è un appunto collegato (tabella appunti).
create table fatture_passive (
  id uuid primary key default gen_random_uuid(),
  numero text not null check (length(trim(numero)) > 0),
  data_fattura date not null,
  emettitore text not null check (length(trim(emettitore)) > 0),
  metodo text not null check (metodo in ('CONTANTE', 'RIBA', 'BONIFICO')),
  importo numeric(12, 2) not null check (importo >= 0),
  descrizione text,
  creato_il timestamptz not null default now()
);

create index on fatture_passive (data_fattura desc);

create table scadenze (
  id uuid primary key default gen_random_uuid(),
  movimento_id uuid references movimenti_magazzino (id) on delete cascade,
  fattura_passiva_id uuid references fatture_passive (id) on delete cascade,
  numero integer not null check (numero > 0),
  importo numeric(12, 2) not null check (importo >= 0),
  data_scadenza date not null,
  avviso_giorni integer not null default 10 check (avviso_giorni >= 0 and avviso_giorni <= 365),
  pagata boolean not null default false,
  data_pagamento date,
  appunto_id uuid,
  creato_il timestamptz not null default now()
);

create index on scadenze (data_scadenza);
create index on scadenze (movimento_id);

create or replace function public.scadenza_dopo_cancellazione()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.appunto_id is not null then
    delete from appunti where id = old.appunto_id;
  end if;
  return null;
end;
$$;

create trigger scadenze_pulisci_appunto
after delete on scadenze
for each row execute function public.scadenza_dopo_cancellazione();

-- Offerta del grossista per un prodotto, legata alla computazione che la chiede.
-- «da_acquistare» compare in Scadenze e in Acquisti, diviso per computazione.
create table offerte_prodotto (
  id uuid primary key default gen_random_uuid(),
  prodotto_id uuid not null references prodotti (id) on delete cascade,
  fornitore_id uuid references fornitori (id) on delete set null,
  computazione_id uuid references computazioni (id) on delete cascade,
  computazione_riga_id uuid references computazione_righe (id) on delete cascade,
  movimento_id uuid references movimenti_magazzino (id) on delete set null,
  fattura_passiva_id uuid references fatture_passive (id) on delete set null,
  quantita numeric(12, 3) not null default 1 check (quantita > 0),
  data_offerta date not null default current_date,
  prezzo numeric(12, 2) not null default 0 check (prezzo >= 0),
  sconto numeric(8, 2) not null default 0 check (sconto >= 0 and sconto <= 100),
  sconto_1 numeric(8, 2) not null default 0 check (sconto_1 >= 0 and sconto_1 <= 100),
  sconto_2 numeric(8, 2) not null default 0 check (sconto_2 >= 0 and sconto_2 <= 100),
  stato text not null default 'da_acquistare' check (stato in ('da_acquistare', 'acquistata')),
  creato_il timestamptz not null default now()
);

create index on offerte_prodotto (prodotto_id, data_offerta desc);
create index on offerte_prodotto (computazione_id);

-- ---------------------------------------------------------------------------
-- Chi non ha fatto il login non legge e non scrive nulla.
-- Chi ha un utente vede i dati della ditta. Non creare utenti per i clienti.
-- ---------------------------------------------------------------------------

do $blocco$
declare
  tabella text;
begin
  foreach tabella in array array[
    'clienti', 'cantieri', 'unita', 'lavori', 'fornitori', 'referenti', 'dati_azienda', 'prodotti', 'movimenti_magazzino',
    'computazioni', 'computazione_righe', 'fattura_righe', 'pagamenti', 'fattura_rate', 'fatture_passive', 'scadenze', 'offerte_prodotto'
  ]
  loop
    execute format('alter table %I enable row level security', tabella);
    execute format('revoke all on table %I from public, anon, authenticated', tabella);
    execute format('grant select, insert, update, delete on table %I to authenticated', tabella);
    execute format('drop policy if exists accesso_autenticati on %I', tabella);
    execute format(
      'create policy accesso_autenticati on %I for all to authenticated using (true) with check (true)',
      tabella
    );
  end loop;
end;
$blocco$;

alter table offerte enable row level security;
revoke all on table offerte from public, anon, authenticated;
grant select on table offerte to authenticated;
create policy lettura_offerte on offerte for select to authenticated using (true);

alter table fatture enable row level security;
revoke all on table fatture from public, anon, authenticated;
grant select on table fatture to authenticated;
create policy lettura_fatture on fatture for select to authenticated using (true);

alter table contatori enable row level security;
revoke all on table contatori from public, anon, authenticated;

revoke all on function public.emetti_offerta(uuid, text) from public, anon;
revoke all on function public.accetta_offerta(uuid) from public, anon;
revoke all on function public.rifiuta_offerta(uuid) from public, anon;
revoke all on function public.nuova_revisione(uuid) from public, anon;
revoke all on function public.nuova_computazione(uuid) from public, anon;
revoke all on function public.elimina_bozza(uuid) from public, anon;
revoke all on function public.annulla_emissione(uuid) from public, anon;
revoke all on function public.annulla_accettazione(uuid) from public, anon;
revoke all on function public.emetti_fattura(uuid, date) from public, anon;
revoke all on function public.emetti_fattura_libera(uuid, date, numeric, jsonb) from public, anon;
revoke all on function public.annulla_fattura(uuid) from public, anon;
revoke all on function public.aggiorna_stato_fattura(uuid) from public, anon;

grant execute on function public.emetti_offerta(uuid, text) to authenticated;
grant execute on function public.accetta_offerta(uuid) to authenticated;
grant execute on function public.rifiuta_offerta(uuid) to authenticated;
grant execute on function public.nuova_revisione(uuid) to authenticated;
grant execute on function public.nuova_computazione(uuid) to authenticated;
grant execute on function public.elimina_bozza(uuid) to authenticated;
grant execute on function public.annulla_emissione(uuid) to authenticated;
grant execute on function public.annulla_accettazione(uuid) to authenticated;
grant execute on function public.emetti_fattura(uuid, date) to authenticated;
grant execute on function public.emetti_fattura_libera(uuid, date, numeric, jsonb) to authenticated;
grant execute on function public.annulla_fattura(uuid) to authenticated;
grant execute on function public.aggiorna_stato_fattura(uuid) to authenticated;
