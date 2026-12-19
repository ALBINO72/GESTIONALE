-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge le scadenze di pagamento degli acquisti
-- e permette a tutti di aggiornare l'avviso collegato in agenda.
-- Non rieseguire schema.sql.

begin;

create table if not exists scadenze (
  id uuid primary key default gen_random_uuid(),
  movimento_id uuid not null references movimenti_magazzino (id) on delete cascade,
  numero integer not null check (numero > 0),
  importo numeric(12, 2) not null check (importo >= 0),
  data_scadenza date not null,
  avviso_giorni integer not null default 10 check (avviso_giorni >= 0 and avviso_giorni <= 365),
  pagata boolean not null default false,
  appunto_id uuid,
  creato_il timestamptz not null default now()
);

do $fk$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'scadenze_appunto_id_fkey'
  ) then
    alter table scadenze
      add constraint scadenze_appunto_id_fkey
      foreign key (appunto_id) references appunti (id) on delete set null;
  end if;
end
$fk$;

create index if not exists scadenze_data_idx on scadenze (data_scadenza);
create index if not exists scadenze_movimento_idx on scadenze (movimento_id);

-- Se cancelli l'acquisto, sparisce anche l'avviso in agenda.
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

drop trigger if exists scadenze_pulisci_appunto on scadenze;
create trigger scadenze_pulisci_appunto
after delete on scadenze
for each row execute function public.scadenza_dopo_cancellazione();

alter table scadenze enable row level security;
revoke all on table scadenze from public, anon, authenticated;
grant select, insert, update, delete on table scadenze to authenticated;

drop policy if exists accesso_autenticati on scadenze;
create policy accesso_autenticati on scadenze
  for all to authenticated
  using (true)
  with check (true);

-- L'avviso nasce da una scadenza: chiunque in ditta può segnarlo fatto
-- o cancellarlo, non solo chi ha registrato l'acquisto.
create or replace function public.appunto_di_scadenza(p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if to_regclass('public.scadenze') is null then
    return false;
  end if;
  return exists (select 1 from scadenze where appunto_id = p_id);
end;
$$;

revoke all on function public.appunto_di_scadenza(uuid) from public, anon;
grant execute on function public.appunto_di_scadenza(uuid) to authenticated;

drop policy if exists appunti_aggiornamento on appunti;
create policy appunti_aggiornamento on appunti
  for update to authenticated
  using (utente_id = auth.uid() or public.appunto_di_scadenza(id))
  with check (utente_id = auth.uid() or public.appunto_di_scadenza(id));

drop policy if exists appunti_cancellazione on appunti;
create policy appunti_cancellazione on appunti
  for delete to authenticated
  using (utente_id = auth.uid() or public.appunto_di_scadenza(id));

commit;

notify pgrst, 'reload schema';
