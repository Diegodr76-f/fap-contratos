-- La Mágica FAP · lo que La Mágica guardaba en el navegador, ahora en la base
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01, 06 y 07. Se puede repetir.
--   · magica : una fila por cosa guardada. `clave` dice qué es:
--                'cfg'      → la Hoja de Datos de la AC (nombre, área, jefe…) y el expediente abierto
--                'exp:<id>' → un expediente (un proceso de compra o contratación)
--              Un expediente por fila: dos dispositivos de la misma AC no se pisan entre sí
--              salvo que abran el mismo proceso, y cada fila pesa lo que pesa un expediente.
--   Cada AC ve y cambia SOLO lo suyo (`dueno` = el correo de su cuenta). La UO puede LEER todo
--   para ayudar a quien se atasque, y el Generador de Instrumentos toma de ahí los datos de los
--   procesos enviados (enviadoUO.datos), pero no escribe en los expedientes de otra persona.

create table if not exists public.magica (
  dueno       text not null check (dueno = lower(dueno)),
  clave       text not null,
  datos       jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now(),
  primary key (dueno, clave)
);

alter table public.magica enable row level security;
revoke all on public.magica from anon, authenticated;
grant select, insert, update, delete on public.magica to authenticated;

drop policy if exists magica_ver on public.magica;
create policy magica_ver on public.magica for select to authenticated
  using (public.es_uo() or dueno = public.mi_correo());

drop policy if exists magica_escribe on public.magica;
create policy magica_escribe on public.magica for insert to authenticated
  with check (dueno = public.mi_correo());

drop policy if exists magica_cambia on public.magica;
create policy magica_cambia on public.magica for update to authenticated
  using (dueno = public.mi_correo())
  with check (dueno = public.mi_correo());

drop policy if exists magica_borra on public.magica;
create policy magica_borra on public.magica for delete to authenticated
  using (dueno = public.mi_correo());
