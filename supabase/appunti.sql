-- Agenda di Albino: appunti del giorno, privati o condivisi.
-- Eseguilo UNA volta in Supabase: SQL Editor > New query > Incolla > Run.
-- Poi chiudi e riapri l'app.

-- Elenco delle persone che usano il programma.
-- Serve per scegliere "Persone scelte" quando condividi un appunto.
-- Si riempie da sola al login. Qui copiamo anche chi esiste già.
create table if not exists profili (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  nome text not null default '',
  aggiornato_il timestamptz not null default now()
);

insert into public.profili (id, email, nome)
select
  id,
  coalesce(email, ''),
  coalesce(
    nullif(raw_user_meta_data->>'nome', ''),
    split_part(coalesce(email, 'utente'), '@', 1)
  )
from auth.users
on conflict (id) do update
set email = excluded.email,
    nome = excluded.nome,
    aggiornato_il = now();

-- L'appunto vero e proprio.
create table if not exists appunti (
  id uuid primary key default gen_random_uuid(),
  utente_id uuid not null references auth.users (id) on delete cascade,
  data date not null,
  ora time,
  testo text not null default '',
  fatto boolean not null default false,
  ripeti boolean not null default false,
  evidenzia boolean not null default false,
  ordine integer not null default 0,
  visibilita text not null default 'privato'
    check (visibilita in ('privato', 'selezionati', 'tutti')),
  autore text not null default '',
  google_event_id text,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

create index if not exists appunti_utente_data_idx on appunti (utente_id, data);
create index if not exists appunti_data_vis_idx on appunti (data, visibilita);

-- Chi può vedere un appunto con visibilita = selezionati.
create table if not exists appunti_destinatari (
  id uuid primary key default gen_random_uuid(),
  appunto_id uuid not null references appunti (id) on delete cascade,
  utente_id uuid not null references auth.users (id) on delete cascade,
  creato_il timestamptz not null default now(),
  unique (appunto_id, utente_id)
);

create index if not exists appunti_destinatari_utente_idx on appunti_destinatari (utente_id);

-- Risposte sotto un appunto condiviso.
create table if not exists appunti_risposte (
  id uuid primary key default gen_random_uuid(),
  appunto_id uuid not null references appunti (id) on delete cascade,
  utente_id uuid not null references auth.users (id) on delete cascade,
  autore text not null default '',
  testo text not null default '',
  creato_il timestamptz not null default now()
);

create index if not exists appunti_risposte_appunto_idx on appunti_risposte (appunto_id, creato_il);

-- ---------------------------------------------------------------------------
-- Sicurezza: un appunto privato lo vede solo chi lo ha scritto.
-- "Tutti" lo vedono tutti gli utenti del programma.
-- "Selezionati" lo vedono solo le persone scelte.
--
-- Queste due funzioni leggono le tabelle senza riapplicare le regole.
-- Serve a evitare l'errore "infinite recursion" fra appunti e destinatari.
-- ---------------------------------------------------------------------------

create or replace function public.appunto_visibile(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from appunti a
    where a.id = p_id
      and (
        a.utente_id = auth.uid()
        or a.visibilita = 'tutti'
        or exists (
          select 1 from appunti_destinatari d
          where d.appunto_id = a.id
            and d.utente_id = auth.uid()
        )
      )
  );
$$;

create or replace function public.appunto_mio(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from appunti a
    where a.id = p_id
      and a.utente_id = auth.uid()
  );
$$;

create or replace function public.appunto_condiviso(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from appunti a
    where a.id = p_id
      and a.visibilita in ('selezionati', 'tutti')
      and (
        a.utente_id = auth.uid()
        or a.visibilita = 'tutti'
        or exists (
          select 1 from appunti_destinatari d
          where d.appunto_id = a.id
            and d.utente_id = auth.uid()
        )
      )
  );
$$;

revoke all on function public.appunto_visibile(uuid) from public, anon;
revoke all on function public.appunto_mio(uuid) from public, anon;
revoke all on function public.appunto_condiviso(uuid) from public, anon;
grant execute on function public.appunto_visibile(uuid) to authenticated;
grant execute on function public.appunto_mio(uuid) to authenticated;
grant execute on function public.appunto_condiviso(uuid) to authenticated;

alter table profili enable row level security;
revoke all on table profili from public, anon, authenticated;
grant select, insert, update on table profili to authenticated;

drop policy if exists profili_lettura on profili;
create policy profili_lettura on profili
  for select to authenticated using (true);

drop policy if exists profili_inserimento on profili;
create policy profili_inserimento on profili
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists profili_aggiornamento on profili;
create policy profili_aggiornamento on profili
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

alter table appunti enable row level security;
revoke all on table appunti from public, anon, authenticated;
grant select, insert, update, delete on table appunti to authenticated;

-- All'inserimento il proprietario è sempre chi è entrato nell'app.
create or replace function public.appunti_imposta_proprietario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.utente_id := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists appunti_imposta_proprietario on appunti;
create trigger appunti_imposta_proprietario
  before insert on appunti
  for each row execute function public.appunti_imposta_proprietario();

drop policy if exists appunti_lettura on appunti;
create policy appunti_lettura on appunti
  for select to authenticated
  using (
    utente_id = auth.uid()
    or visibilita = 'tutti'
    or public.appunto_visibile(id)
  );

drop policy if exists appunti_inserimento on appunti;
create policy appunti_inserimento on appunti
  for insert to authenticated
  with check (utente_id = auth.uid());

-- Un appunto nato da una scadenza di pagamento lo possono aggiornare tutti.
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

alter table appunti_destinatari enable row level security;
revoke all on table appunti_destinatari from public, anon, authenticated;
grant select, insert, delete on table appunti_destinatari to authenticated;

drop policy if exists destinatari_lettura on appunti_destinatari;
create policy destinatari_lettura on appunti_destinatari
  for select to authenticated
  using (auth.uid() = utente_id or public.appunto_mio(appunto_id));

drop policy if exists destinatari_inserimento on appunti_destinatari;
create policy destinatari_inserimento on appunti_destinatari
  for insert to authenticated
  with check (public.appunto_mio(appunto_id));

drop policy if exists destinatari_cancellazione on appunti_destinatari;
create policy destinatari_cancellazione on appunti_destinatari
  for delete to authenticated
  using (public.appunto_mio(appunto_id));

alter table appunti_risposte enable row level security;
revoke all on table appunti_risposte from public, anon, authenticated;
grant select, insert, delete on table appunti_risposte to authenticated;

drop policy if exists risposte_lettura on appunti_risposte;
create policy risposte_lettura on appunti_risposte
  for select to authenticated
  using (public.appunto_visibile(appunto_id));

drop policy if exists risposte_inserimento on appunti_risposte;
create policy risposte_inserimento on appunti_risposte
  for insert to authenticated
  with check (auth.uid() = utente_id and public.appunto_condiviso(appunto_id));

drop policy if exists risposte_cancellazione on appunti_risposte;
create policy risposte_cancellazione on appunti_risposte
  for delete to authenticated
  using (auth.uid() = utente_id or public.appunto_mio(appunto_id));

notify pgrst, 'reload schema';
