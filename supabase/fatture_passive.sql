-- Eseguilo una volta nell'editor SQL di Supabase.
-- Salva le fatture dei fornitori quando in Scadenze segni un prodotto come acquistato.
-- Permette anche una bolletta o un'altra spesa inserita da Fatture passive.
-- Se l'hai già eseguito, eseguilo di nuovo: aggiunge solo ciò che manca.
-- Non rieseguire schema.sql.

begin;

create table if not exists fatture_passive (
  id uuid primary key default gen_random_uuid(),
  numero text not null check (length(trim(numero)) > 0),
  data_fattura date not null,
  emettitore text not null check (length(trim(emettitore)) > 0),
  metodo text not null check (metodo in ('CONTANTE', 'RIBA', 'BONIFICO')),
  importo numeric(12, 2) not null check (importo >= 0),
  creato_il timestamptz not null default now()
);

create index if not exists fatture_passive_data_idx on fatture_passive (data_fattura desc);

alter table fatture_passive enable row level security;
revoke all on table fatture_passive from public, anon, authenticated;
grant select, insert, update, delete on table fatture_passive to authenticated;
drop policy if exists accesso_autenticati on fatture_passive;
create policy accesso_autenticati on fatture_passive
  for all to authenticated
  using (true)
  with check (true);

alter table scadenze
  add column if not exists fattura_passiva_id uuid references fatture_passive (id) on delete cascade;

alter table offerte_prodotto
  add column if not exists fattura_passiva_id uuid references fatture_passive (id) on delete set null;

alter table fatture_passive
  add column if not exists descrizione text;

alter table scadenze
  alter column movimento_id drop not null;

alter table scadenze
  add column if not exists data_pagamento date;

create index if not exists scadenze_fattura_passiva_idx on scadenze (fattura_passiva_id);
create index if not exists offerte_prodotto_fattura_passiva_idx on offerte_prodotto (fattura_passiva_id);

-- Le fatture già scritte negli avvisi di agenda non erano in questa tabella.
-- Le ricopia una volta, senza duplicare quelle già salvate.
do $recupero$
declare
  r record;
  v_id uuid;
  v_parti text[];
  v_importo numeric;
  v_nota text;
begin
  for r in
    select distinct on (s.movimento_id)
      s.movimento_id,
      a.testo
    from scadenze s
    join appunti a on a.id = s.appunto_id
    where s.fattura_passiva_id is null
      and a.testo like '%Fattura n.%'
    order by s.movimento_id, s.numero
  loop
    v_parti := regexp_match(
      r.testo,
      'Fattura n\. (.*) del ([0-9]{2}/[0-9]{2}/[0-9]{4}), emessa da (.*)\. Modalità: (CONTANTE|RIBA|BONIFICO)\.'
    );
    if v_parti is null or btrim(v_parti[1]) = '' or btrim(v_parti[3]) = '' then
      continue;
    end if;

    select coalesce(sum(importo), 0) into v_importo
    from scadenze
    where movimento_id = r.movimento_id;

    insert into fatture_passive (numero, data_fattura, emettitore, metodo, importo)
    values (
      btrim(v_parti[1]),
      to_date(v_parti[2], 'DD/MM/YYYY'),
      btrim(v_parti[3]),
      v_parti[4],
      v_importo
    )
    returning id into v_id;

    update scadenze
    set fattura_passiva_id = v_id
    where movimento_id = r.movimento_id
      and fattura_passiva_id is null;

    select note into v_nota from movimenti_magazzino where id = r.movimento_id;
    if v_nota like 'gruppo:%' then
      update offerte_prodotto
      set fattura_passiva_id = v_id
      where movimento_id in (
        select id from movimenti_magazzino where note = v_nota
      );
    else
      update offerte_prodotto
      set fattura_passiva_id = v_id
      where movimento_id = r.movimento_id;
    end if;
  end loop;
end;
$recupero$;

commit;

notify pgrst, 'reload schema';
