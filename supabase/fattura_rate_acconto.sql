-- Esegui QUESTO FILE una sola volta, nell'editor SQL di Supabase.
-- Serve per registrare un acconto su una rata della fattura.
-- Prima, se non l'hai già fatto, esegui fattura_rate.sql.
-- Non rieseguire schema.sql.

alter table public.pagamenti
  add column if not exists rata_id uuid references public.fattura_rate (id) on delete set null;

create index if not exists pagamenti_rata_id_idx
  on public.pagamenti (rata_id);

-- Le rate già segnate pagate restano collegate al loro pagamento.
update public.pagamenti p
set rata_id = r.id
from public.fattura_rate r
where r.pagamento_id = p.id
  and p.rata_id is null;

notify pgrst, 'reload schema';
