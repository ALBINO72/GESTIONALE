-- Esegui nel SQL Editor di Supabase.
-- Crea o aggiorna la tabella con i dati della ditta.
-- L'app li legge da qui: preventivi e stampe.
-- Non rieseguire schema.sql.

begin;

create table if not exists dati_azienda (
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

alter table dati_azienda add column if not exists civico text;
alter table dati_azienda add column if not exists comune text;
alter table dati_azienda add column if not exists provincia text;
alter table dati_azienda add column if not exists cap text;
alter table dati_azienda add column if not exists iban text;
alter table dati_azienda drop column if exists iva;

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
)
on conflict (id) do nothing;

alter table dati_azienda enable row level security;
revoke all on table dati_azienda from public, anon, authenticated;
grant select, insert, update on table dati_azienda to authenticated;

drop policy if exists accesso_autenticati on dati_azienda;
create policy accesso_autenticati on dati_azienda
  for all to authenticated
  using (true)
  with check (true);

commit;

notify pgrst, 'reload schema';
