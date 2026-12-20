-- Sconto sul totale del preventivo, usato nella stampa PDF.
-- Supabase → SQL Editor → Incolla → Run. Poi F5 sul preventivo.
-- Non rieseguire schema.sql.

alter table public.offerte
  add column if not exists sconto_testo text;

create or replace function public.salva_sconto_offerta(p_offerta uuid, p_testo text)
returns void
language plpgsql
security definer
set search_path = public
as $funzione$
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;
  if p_offerta is null then
    raise exception 'Manca il preventivo';
  end if;
  update offerte
    set sconto_testo = nullif(trim(p_testo), '')
    where id = p_offerta;
  if not found then
    raise exception 'Preventivo non trovato';
  end if;
end;
$funzione$;

revoke all on function public.salva_sconto_offerta(uuid, text) from public, anon;
grant execute on function public.salva_sconto_offerta(uuid, text) to authenticated;

notify pgrst, 'reload schema';
