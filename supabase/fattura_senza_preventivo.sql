-- Esegui UNA volta nel SQL Editor di Supabase.
-- Permette una fattura attiva senza preventivo.
-- Non rieseguire schema.sql.

begin;

alter table fatture alter column offerta_id drop not null;

create or replace function public.emetti_fattura_libera(
  p_lavoro uuid,
  p_data date,
  p_iva numeric,
  p_righe jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $funzione$
declare
  v_data date;
  v_anno integer;
  v_numero integer;
  v_id uuid;
  v_ordine integer := 0;
  v_elemento record;
  v_riga jsonb;
  v_descrizione text;
  v_quantita numeric;
  v_prezzo numeric;
  v_unita text;
  v_prodotto uuid;
begin
  if auth.uid() is null then
    raise exception 'Devi accedere';
  end if;
  if p_lavoro is null or not exists (select 1 from lavori where id = p_lavoro) then
    raise exception 'Scegli il lavoro';
  end if;
  if p_iva is null or p_iva < 0 or p_iva > 100 then
    raise exception 'L''IVA deve essere tra 0 e 100';
  end if;
  if jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) < 1 then
    raise exception 'Aggiungi almeno un prodotto';
  end if;
  if exists (
    select 1 from fatture
    where lavoro_id = p_lavoro and stato <> 'annullata'
  ) then
    raise exception 'Questo lavoro ha già una fattura. Scegline un altro oppure annulla quella esistente.';
  end if;

  v_data := coalesce(p_data, current_date);
  v_anno := extract(year from v_data)::integer;

  insert into contatori as c (chiave, ultimo)
  values ('fattura-' || v_anno, 1)
  on conflict (chiave) do update set ultimo = c.ultimo + 1
  returning ultimo into v_numero;

  insert into fatture (offerta_id, lavoro_id, numero, anno, data, iva_percentuale)
  values (null, p_lavoro, v_numero, v_anno, v_data, p_iva)
  returning id into v_id;

  for v_elemento in select value from jsonb_array_elements(p_righe)
  loop
    v_ordine := v_ordine + 1;
    v_riga := v_elemento.value;
    v_descrizione := btrim(v_riga->>'descrizione');
    v_quantita := nullif(v_riga->>'quantita', '')::numeric;
    v_prezzo := nullif(v_riga->>'prezzo_unitario', '')::numeric;
    v_unita := coalesce(nullif(btrim(v_riga->>'unita_misura'), ''), 'pz');
    v_prodotto := nullif(v_riga->>'prodotto_id', '')::uuid;
    if v_descrizione is null or length(v_descrizione) = 0 then
      raise exception 'Ogni riga ha una descrizione';
    end if;
    if v_quantita is null or v_quantita <= 0 then
      raise exception 'Ogni riga ha una quantità maggiore di zero';
    end if;
    if v_prezzo is null or v_prezzo < 0 then
      raise exception 'Ogni riga ha un prezzo zero o maggiore';
    end if;
    insert into fattura_righe (
      fattura_id, prodotto_id, descrizione, quantita, prezzo_unitario, unita_misura, extra, ordine
    ) values (
      v_id, v_prodotto, v_descrizione, v_quantita, v_prezzo, v_unita, false, v_ordine
    );
  end loop;

  return v_id;
exception
  when unique_violation then
    raise exception 'Numero fattura già usato. Riprova.';
  when invalid_text_representation then
    raise exception 'Controlla prodotti, quantità e prezzi';
end;
$funzione$;

revoke all on function public.emetti_fattura_libera(uuid, date, numeric, jsonb) from public, anon;
grant execute on function public.emetti_fattura_libera(uuid, date, numeric, jsonb) to authenticated;

commit;
