-- CLM FAP · lo que el CLM de hoy usa y la tabla `contratos` todavía no tenía
--
-- Modificaciones (adendas), monto total, liquidación del cierre, plazo y código del
-- proceso. Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01. Se puede repetir.
-- No cambia las reglas de acceso: las columnas nuevas quedan bajo las mismas.

alter table public.contratos
  add column if not exists plazo           text,
  add column if not exists monto_total     numeric(14,2),
  add column if not exists adenda          text,
  add column if not exists tipo_adenda     text,
  add column if not exists modificacion    text,
  add column if not exists firma_adenda    date,
  add column if not exists fcierre         date,
  add column if not exists liquidado       numeric(14,2),
  add column if not exists saldo           numeric(14,2),
  add column if not exists codigo_proceso  text;
