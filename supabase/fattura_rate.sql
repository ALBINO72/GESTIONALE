-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Aggiunge le rate delle fatture attive (quelle che emetti tu).
-- Ogni rata ha una scadenza. L'agenda può avvisare qualche giorno prima.
-- Non rieseguire schema.sql.

create table if not exists public.fattura_rate (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references public.fatture (id) on delete cascade,
  numero integer not null check (numero > 0),
  importo numeric(12, 2) not null check (importo > 0),
  data_scadenza date not null,
  avviso_giorni integer not null default 10 check (avviso_giorni >= 0 and avviso_giorni <= 365),
  pagata boolean not null default false,
  data_pagamento date,
  pagamento_id uuid references public.pagamenti (id) on delete set null,
  appunto_id uuid,
  creato_il timestamptz not null default now(),
  unique (fattura_id, numero)
);

create index if not exists fattura_rate_fattura_id_idx
  on public.fattura_rate (fattura_id);

alter table public.pagamenti
  add column if not exists rata_id uuid references public.fattura_rate (id) on delete set null;

create index if not exists pagamenti_rata_id_idx
  on public.pagamenti (rata_id);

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

drop trigger if exists fattura_rate_pulisci_appunto on public.fattura_rate;
create trigger fattura_rate_pulisci_appunto
after delete on public.fattura_rate
for each row execute function public.fattura_rate_dopo_cancellazione();

alter table public.fattura_rate enable row level security;
revoke all on table public.fattura_rate from public, anon, authenticated;
grant select, insert, update, delete on table public.fattura_rate to authenticated;
drop policy if exists accesso_autenticati on public.fattura_rate;
create policy accesso_autenticati on public.fattura_rate
  for all to authenticated using (true) with check (true);

notify pgrst, 'reload schema';
