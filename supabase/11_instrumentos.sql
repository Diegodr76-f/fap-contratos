-- Generador de Instrumentos · su biblioteca y los proveedores con su RUC, en la base
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01. Se puede repetir.
--
-- Hasta ahora el Generador guardaba todo solo en el navegador (plantillas, cláusulas,
-- variables, contrapartes, historial), y los proveedores del Excel con su cédula o RUC
-- se publicaban en instrumentos/proveedores_export.json, cifrados con una frase propia,
-- en un repositorio público. Aquí van las dos cosas, con reglas que decide la base:
--
--   · acceso_instrumentos  : quién usa el Generador. Es una lista aparte de `personas` para
--                            no tocar los roles del CLM: alguien de la UO puede estar en las dos.
--   · proveedores_registro : una sola fila con la hoja «Proveedores» entera; el robot la
--                            reemplaza de una vez cada mañana. SOLO la lee quien está en
--                            acceso_instrumentos: ni las ACs ni la UO por ser UO.
--   · instrumentos         : la biblioteca, una fila por cosa guardada ('pl:<id>' por cada
--                            plantilla con su Word, 'clausulas', 'variables', 'contrapartes',
--                            'historial'…). Cada persona ve y cambia SOLO lo suyo.
--
-- Y quien usa el Generador lee todos los contratos, como cuando abría el archivo con la frase.

-- ---------------------------------------------------------------- quién usa el Generador

create table if not exists public.acceso_instrumentos (
  email  text primary key check (email = lower(email)),
  nombre text
);

alter table public.acceso_instrumentos enable row level security;
revoke all on public.acceso_instrumentos from anon, authenticated;
grant select on public.acceso_instrumentos to authenticated;

drop policy if exists acceso_instrumentos_ver on public.acceso_instrumentos;
create policy acceso_instrumentos_ver on public.acceso_instrumentos for select to authenticated
  using (email = public.mi_correo());      -- cada una sabe si tiene acceso; nadie ve la lista
-- (nadie se añade desde el Generador: se administra aquí, en Supabase)

create or replace function public.usa_instrumentos() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.acceso_instrumentos a where a.email = public.mi_correo())
$$;

-- Las cuentas que usan el Generador. Cambia el correo por el de tu cuenta del FIAS.
insert into public.acceso_instrumentos (email, nombre) values
  ('cambiar.tu.correo@fias.org.ec', 'Unidad Legal')
on conflict (email) do update set nombre = excluded.nombre;
delete from public.acceso_instrumentos where email like 'cambiar.%';   -- el ejemplo, si no se cambió

-- ---------------------------------------------------------------- los contratos

drop policy if exists contratos_ver_instrumentos on public.contratos;
create policy contratos_ver_instrumentos on public.contratos for select to authenticated
  using (public.usa_instrumentos());

-- ---------------------------------------------------------------- proveedores con RUC

create table if not exists public.proveedores_registro (
  id       int primary key default 1 check (id = 1),
  generado timestamptz,
  filas    jsonb not null default '[]'::jsonb
);

alter table public.proveedores_registro enable row level security;
revoke all on public.proveedores_registro from anon, authenticated;
grant select on public.proveedores_registro to authenticated;
-- El robot (llave secreta) la reemplaza cada mañana.
grant select, insert, update on public.proveedores_registro to service_role;

drop policy if exists proveedores_ver on public.proveedores_registro;
create policy proveedores_ver on public.proveedores_registro for select to authenticated
  using (public.usa_instrumentos());

-- ---------------------------------------------------------------- la biblioteca

create table if not exists public.instrumentos (
  dueno       text not null check (dueno = lower(dueno)),
  clave       text not null,
  datos       jsonb not null default '{}'::jsonb,
  huella      text,          -- la calcula el Generador: al abrir baja solo las filas que cambiaron
  actualizado timestamptz not null default now(),
  primary key (dueno, clave)
);

alter table public.instrumentos enable row level security;
revoke all on public.instrumentos from anon, authenticated;
grant select, insert, update, delete on public.instrumentos to authenticated;

drop policy if exists instrumentos_ver on public.instrumentos;
create policy instrumentos_ver on public.instrumentos for select to authenticated
  using (dueno = public.mi_correo());

drop policy if exists instrumentos_escribe on public.instrumentos;
create policy instrumentos_escribe on public.instrumentos for insert to authenticated
  with check (dueno = public.mi_correo());

drop policy if exists instrumentos_cambia on public.instrumentos;
create policy instrumentos_cambia on public.instrumentos for update to authenticated
  using (dueno = public.mi_correo())
  with check (dueno = public.mi_correo());

drop policy if exists instrumentos_borra on public.instrumentos;
create policy instrumentos_borra on public.instrumentos for delete to authenticated
  using (dueno = public.mi_correo());
