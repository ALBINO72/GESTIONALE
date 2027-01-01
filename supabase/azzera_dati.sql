-- Svuota i dati di lavoro e fa ripartire i numeri da 1.
-- Profili e gli appunti scritti a mano restano.
-- Si tolgono anche:
--   le scadenze di pagamento e i loro avvisi in agenda
--   le offerte dei prodotti da acquistare
-- Le tabelle, le colonne e il login restano.
-- Eseguilo una sola volta nell'editor SQL di Supabase.
-- Non si può annullare.
-- Se una tabella nuova non c'è ancora, viene saltata.

begin;

do $pulizia$
declare
  nomi text[] := array[
    'scadenze',
    'fatture_passive',
    'offerte_prodotto',
    'fattura_rate',
    'pagamenti',
    'fattura_righe',
    'fatture',
    'offerte',
    'computazione_righe',
    'computazioni',
    'movimenti_magazzino',
    'prodotti',
    'referenti',
    'fornitori',
    'lavori',
    'unita',
    'cantieri',
    'clienti',
    'contatori'
  ];
  presenti text[] := '{}';
  nome text;
  elenco text;
begin
  -- Gli avvisi di pagamento in agenda sono legati alle scadenze e alle rate: si tolgono solo quelli.
  if to_regclass('public.scadenze') is not null then
    delete from appunti
    where id in (
      select appunto_id from scadenze where appunto_id is not null
    );
  end if;
  if to_regclass('public.fattura_rate') is not null then
    delete from appunti
    where id in (
      select appunto_id from fattura_rate where appunto_id is not null
    );
  end if;

  foreach nome in array nomi
  loop
    if to_regclass('public.' || nome) is not null then
      presenti := presenti || nome;
    end if;
  end loop;

  select string_agg(format('%I', voce), ', ')
  into elenco
  from unnest(presenti) as voce;

  if elenco is not null then
    execute 'truncate table ' || elenco || ' restart identity cascade';
  end if;
end
$pulizia$;

commit;
