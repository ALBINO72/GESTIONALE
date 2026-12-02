-- Esegui UNA volta nel SQL Editor di Supabase.
-- Non rieseguire schema.sql.
-- Sugli extra la quantità può essere un numero, una frase, oppure vuota.

begin;

alter table fattura_righe add column if not exists quantita_testo text;

alter table fattura_righe alter column quantita drop not null;

alter table fattura_righe drop constraint if exists fattura_righe_quantita_check;

alter table fattura_righe add constraint fattura_righe_quantita_check check (
  (
    extra = false
    and quantita is not null
    and quantita > 0
    and quantita_testo is null
  )
  or (
    extra = true
    and quantita is not null
    and quantita > 0
    and quantita_testo is null
  )
  or (
    extra = true
    and quantita is null
    and (quantita_testo is null or length(trim(quantita_testo)) > 0)
  )
);

commit;
