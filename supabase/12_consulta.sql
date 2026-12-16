-- CLM FAP · perfil de solo consulta (auditoría, revisores externos)
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01. Se puede repetir.
--
-- Quien está en acceso_consulta entra al CLM con su cuenta Microsoft y ve el Panel, los
-- Contratos (con su detalle), las Alertas, los Reportes y el Mapa. NADA MÁS:
--   · lee todos los contratos, y solo eso: ni seguimiento, ni solicitudes, ni bitácora,
--     ni obligaciones, ni el Registro de Calificaciones, ni bienes, ni La Mágica;
--   · no escribe en ninguna tabla: ninguna regla se lo permite, y la bitácora, donde
--     cualquier cuenta deja líneas con su correo, se le cierra abajo;
--   · no puede disparar los flujos de Power Automate: el Worker exige estar en `personas`,
--     y esta lista es otra a propósito.
-- Quitarle el acceso es borrar su fila: la próxima vez que abra el CLM ya no ve nada.

create table if not exists public.acceso_consulta (
  email  text primary key check (email = lower(email)),
  nombre text
);

alter table public.acceso_consulta enable row level security;
revoke all on public.acceso_consulta from anon, authenticated;
grant select on public.acceso_consulta to authenticated;

drop policy if exists acceso_consulta_ver on public.acceso_consulta;
create policy acceso_consulta_ver on public.acceso_consulta for select to authenticated
  using (email = public.mi_correo());      -- cada una sabe si tiene acceso; nadie ve la lista
-- (nadie se añade desde el CLM: se administra aquí, en Supabase)

create or replace function public.es_consulta() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.acceso_consulta a where a.email = public.mi_correo())
$$;

drop policy if exists contratos_ver_consulta on public.contratos;
create policy contratos_ver_consulta on public.contratos for select to authenticated
  using (public.es_consulta());

-- La bitácora deja escribir a toda cuenta con sesión; a esta, no. Restrictiva: se suma a la de 01.
drop policy if exists bitacora_no_consulta on public.bitacora;
create policy bitacora_no_consulta on public.bitacora as restrictive for insert to authenticated
  with check (not public.es_consulta());

-- Las cuentas de consulta. Cambia el correo por el de la persona.
insert into public.acceso_consulta (email, nombre) values
  ('cambiar.su.correo@fias.org.ec', 'Auditoría interna')
on conflict (email) do update set nombre = excluded.nombre;
delete from public.acceso_consulta where email like 'cambiar.%';   -- el ejemplo, si no se cambió
