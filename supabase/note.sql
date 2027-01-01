-- Eseguilo UNA volta in Supabase: SQL Editor > New query > Incolla > Run.
-- Poi chiudi e riapri l'app.
-- Crea la tabella note, usata dalla videata nascosta.
-- Non rieseguire schema.sql.

begin;

create table if not exists note (
  id uuid primary key default gen_random_uuid(),
  id_committente text,
  committente text not null check (length(trim(committente)) > 0),
  data date not null,
  lavoro text,
  somma numeric(12, 2) not null default 0 check (somma >= 0),
  note_extra text,
  archivia boolean not null default false,
  creato_il timestamptz not null default now()
);

create index if not exists note_data_idx on note (data desc);

alter table note enable row level security;
revoke all on table note from public, anon, authenticated;
grant select, insert, update, delete on table note to authenticated;
drop policy if exists accesso_autenticati on note;
create policy accesso_autenticati on note
  for all to authenticated
  using (true)
  with check (true);

commit;

notify pgrst, 'reload schema';
