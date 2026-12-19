-- Esegui UNA volta nel SQL Editor di Supabase.
-- Ogni fornitore può avere più referenti.
-- Se avevi già creato la tabella collegata ai clienti, questo script la sistema.
-- Non rieseguire schema.sql.

begin;

-- Se la tabella era collegata ai clienti, la tolgo e la ricreo per i fornitori.
do $sistema$
begin
  if to_regclass('public.referenti') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'referenti'
         and column_name = 'cliente_id'
     ) then
    drop table referenti;
  end if;
end
$sistema$;

create table if not exists referenti (
  id uuid primary key default gen_random_uuid(),
  fornitore_id uuid not null references fornitori (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  telefono text,
  email text,
  note text,
  creato_il timestamptz not null default now()
);

create index if not exists referenti_fornitore_idx on referenti (fornitore_id);

alter table referenti enable row level security;
revoke all on table referenti from public, anon, authenticated;
grant select, insert, update, delete on table referenti to authenticated;

drop policy if exists accesso_autenticati on referenti;
create policy accesso_autenticati on referenti
  for all to authenticated
  using (true)
  with check (true);

commit;

notify pgrst, 'reload schema';
