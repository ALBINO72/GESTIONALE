-- Sistema la scrittura degli appunti.
-- Supabase → SQL Editor → Incolla → Run.
-- Poi nell'Agenda premi F5 e riprova Salva.

grant select, insert, update, delete on table public.appunti to authenticated;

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

drop trigger if exists appunti_imposta_proprietario on public.appunti;
create trigger appunti_imposta_proprietario
  before insert on public.appunti
  for each row execute function public.appunti_imposta_proprietario();

drop policy if exists appunti_lettura on public.appunti;
create policy appunti_lettura on public.appunti
  for select to authenticated
  using (
    utente_id = auth.uid()
    or visibilita = 'tutti'
    or public.appunto_visibile(id)
  );

drop policy if exists appunti_inserimento on public.appunti;
create policy appunti_inserimento on public.appunti
  for insert to authenticated
  with check (utente_id = auth.uid());

drop policy if exists appunti_aggiornamento on public.appunti;
create policy appunti_aggiornamento on public.appunti
  for update to authenticated
  using (utente_id = auth.uid())
  with check (utente_id = auth.uid());

drop policy if exists appunti_cancellazione on public.appunti;
create policy appunti_cancellazione on public.appunti
  for delete to authenticated
  using (utente_id = auth.uid());

notify pgrst, 'reload schema';
