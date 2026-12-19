-- Esegui UNA volta nel SQL Editor di Supabase.
-- Annullare l'ultima fattura dell'anno la cancella e libera il numero.
-- Annullare una fattura più vecchia tiene il numero occupato.
-- Non rieseguire schema.sql.

begin;

create or replace function public.proteggi_righe_fattura()
returns trigger
language plpgsql
set search_path = public
as $funzione$
declare
  v_stato text;
begin
  if tg_op = 'DELETE' and current_setting('albino.elimina_fattura', true) = '1' then
    return old;
  end if;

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

-- Quando cancelliamo l'ultima fattura, le righe spariscono insieme a lei.
-- Il controllo dello stato non deve più cercarla: è già stata tolta.
create or replace function public.dopo_movimento_fattura()
returns trigger
language plpgsql
security definer
set search_path = public
as $funzione$
begin
  if current_setting('albino.elimina_fattura', true) = '1' then
    return null;
  end if;
  perform public.aggiorna_stato_fattura(coalesce(new.fattura_id, old.fattura_id));
  return null;
end;
$funzione$;

create or replace function public.dopo_pagamento()
returns trigger
language plpgsql
security definer
set search_path = public
as $funzione$
begin
  if current_setting('albino.elimina_fattura', true) = '1' then
    return null;
  end if;
  perform public.aggiorna_stato_fattura(coalesce(new.fattura_id, old.fattura_id));
  return null;
end;
$funzione$;

drop function if exists public.annulla_fattura(uuid);

create function public.annulla_fattura(p_fattura uuid)
returns text
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_stato text;
  v_lavoro uuid;
  v_offerta uuid;
  v_numero integer;
  v_anno integer;
  v_revisione integer;
  v_ultima boolean;
  v_esito text;
  v_ha_storno boolean;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;

  select stato, lavoro_id, offerta_id, numero, anno
    into v_stato, v_lavoro, v_offerta, v_numero, v_anno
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
  if to_regclass('public.storni') is not null then
    execute 'select exists (select 1 from storni where fattura_id = $1)'
      into v_ha_storno
      using p_fattura;
    if v_ha_storno then
      raise exception 'Questa fattura ha uno storno. Togli lo storno prima di annullarla.';
    end if;
  end if;

  perform 1
  from contatori
  where chiave = 'fattura-' || v_anno
  for update;

  v_ultima := not exists (
    select 1
    from fatture
    where anno = v_anno
      and numero > v_numero
  );

  if v_ultima then
    perform set_config('albino.elimina_fattura', '1', true);
    delete from fatture where id = p_fattura;
    insert into contatori as c (chiave, ultimo)
    values ('fattura-' || v_anno, greatest(v_numero - 1, 0))
    on conflict (chiave) do update
    set ultimo = greatest(v_numero - 1, 0);
    v_esito := 'riusata';
  else
    update fatture set stato = 'annullata' where id = p_fattura;
    v_esito := 'tenuta';
  end if;

  select revisione into v_revisione from offerte where id = v_offerta;
  update offerte
    set stato = case when coalesce(v_revisione, 0) > 0 then 'accettata_revisione' else 'accettata' end
  where id = v_offerta
    and stato = 'fatturato';

  return v_esito;
end;
$funzione$;

revoke all on function public.annulla_fattura(uuid) from public, anon;
grant execute on function public.annulla_fattura(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
