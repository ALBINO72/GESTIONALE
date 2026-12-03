-- Aggiunge la spunta Evidenzia agli appunti già creati.
-- Supabase: SQL Editor > New query > Incolla > Run.

alter table appunti add column if not exists evidenzia boolean not null default false;
