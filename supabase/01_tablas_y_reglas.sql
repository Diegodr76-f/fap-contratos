-- CLM FAP · tablas y reglas de acceso (Supabase)
--
-- Se pega ENTERO en Supabase → SQL Editor → Run. Se puede correr más de una vez:
-- no borra datos ni duplica nada.
--
-- Quién ve qué (plan/PLAN_CLM_2027.md):
--   · Unidad operativa (rol 'uo': Cata, Fer y la coordinación): ve y cambia todo.
--   · Administradora (rol 'ac'): ve SOLO los contratos cuyo correo es el suyo, y de
--     sus obligaciones solo puede marcar si están cumplidas. No cambia los datos del
--     contrato firmado.
--   · Cualquier otra cuenta del FIAS: entra y no ve nada.
--   · Sin sesión (anon): nada.
-- Las reglas viven aquí, en la base. Aunque alguien copie el CLM y le quite los
-- filtros, la base no le entrega lo que no es suyo.

-- ---------------------------------------------------------------- tablas

create table if not exists public.personas (
  email  text primary key check (email = lower(email)),
  rol    text not null check (rol in ('uo','ac')),
  nombre text
);

create table if not exists public.contratos (
  nro       text primary key,                         -- FIAS-FAP-2027-001
  anio      int  generated always as (nullif(substring(nro from '(\d{4})\D+\d+\s*$'), '')::int) stored,
  detalle   text not null,
  area      text not null,
  cat       text,
  monto     numeric(14,2) not null check (monto >= 0),
  inicio    date,
  firma     date,
  fin       date,
  tipo      text check (tipo in ('Nuevo','Renovación')),
  proveedor text not null,
  ac        text,
  correo    text not null check (correo = lower(correo)),   -- el correo con el que entra la administradora
  carpeta   text,
  estado    text not null default 'Activo' check (estado in ('Activo','Cerrado')),
  link      text,                                      -- el contrato firmado en OneDrive
  forma_pago text,                                     -- «pagos mensuales contra informe aprobado»
  forma_pago_cita text,
  creado    timestamptz not null default now()
);
create index if not exists contratos_correo on public.contratos (correo);
create index if not exists contratos_anio   on public.contratos (anio);

create table if not exists public.obligaciones (
  id          bigint generated always as identity primary key,
  contrato_nro text not null references public.contratos(nro) on delete cascade,
  grupo       text not null check (grupo in ('proveedor','ac')),   -- de quién es
  descripcion text not null,
  clausula    text,                                    -- «7.1», «Anexo 1, num. 5.3»
  cita        text,                                    -- la frase exacta del documento
  periodo     text,                                    -- «cada mes, hasta el día 5»
  cumplida    boolean not null default false,
  cumplida_en timestamptz,
  cumplida_por text
);
create index if not exists obligaciones_contrato on public.obligaciones (contrato_nro);

create table if not exists public.bitacora (
  id      bigint generated always as identity primary key,
  cuando  timestamptz not null default now(),
  quien   text not null,
  accion  text not null,
  contrato_nro text,
  detalle text
);

-- ---------------------------------------------------------------- quién es quién

-- El correo de la sesión, en minúsculas. En Supabase viene en el token.
create or replace function public.mi_correo() returns text
language sql stable as $$ select lower(coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'email', '')) $$;

create or replace function public.es_uo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.personas p where p.email = public.mi_correo() and p.rol = 'uo')
$$;

-- ---------------------------------------------------------------- permisos de base

alter table public.personas     enable row level security;
alter table public.contratos    enable row level security;
alter table public.obligaciones enable row level security;
alter table public.bitacora     enable row level security;

revoke all on public.personas, public.contratos, public.obligaciones, public.bitacora from anon, authenticated;
grant select on public.personas to authenticated;
grant select, insert, update, delete on public.contratos to authenticated;
grant select, insert, update, delete on public.obligaciones to authenticated;
grant select, insert on public.bitacora to authenticated;
grant usage on all sequences in schema public to authenticated;

-- El robot de GitHub (llave secreta, rol service_role) copia los contratos del Excel cada mañana:
-- salta las reglas, pero la tabla igual le tiene que dar permiso. Solo esa tabla, y sin borrar.
grant select, insert, update on public.contratos to service_role;

-- ---------------------------------------------------------------- reglas

drop policy if exists personas_ver on public.personas;
create policy personas_ver on public.personas for select to authenticated
  using (email = public.mi_correo() or public.es_uo());      -- cada una ve la suya; la UO ve todas
-- (nadie escribe en personas desde el CLM: se administra aquí, en Supabase)

drop policy if exists contratos_ver on public.contratos;
create policy contratos_ver on public.contratos for select to authenticated
  using (public.es_uo() or correo = public.mi_correo());

drop policy if exists contratos_uo_escribe on public.contratos;
create policy contratos_uo_escribe on public.contratos for all to authenticated
  using (public.es_uo()) with check (public.es_uo());

drop policy if exists obligaciones_ver on public.obligaciones;
create policy obligaciones_ver on public.obligaciones for select to authenticated
  using (public.es_uo() or exists (select 1 from public.contratos c where c.nro = contrato_nro and c.correo = public.mi_correo()));

drop policy if exists obligaciones_uo_escribe on public.obligaciones;
create policy obligaciones_uo_escribe on public.obligaciones for all to authenticated
  using (public.es_uo()) with check (public.es_uo());

-- La administradora solo marca «cumplida» en las obligaciones de SUS contratos.
drop policy if exists obligaciones_ac_marca on public.obligaciones;
create policy obligaciones_ac_marca on public.obligaciones for update to authenticated
  using (exists (select 1 from public.contratos c where c.nro = contrato_nro and c.correo = public.mi_correo()))
  with check (exists (select 1 from public.contratos c where c.nro = contrato_nro and c.correo = public.mi_correo()));

-- Y solo esos tres campos: una política no distingue columnas, un disparador sí.
create or replace function public.solo_marcar_cumplida() returns trigger
language plpgsql as $$
begin
  if not public.es_uo() then
    if (new.contrato_nro, new.grupo, new.descripcion, new.clausula, new.cita, new.periodo)
       is distinct from (old.contrato_nro, old.grupo, old.descripcion, old.clausula, old.cita, old.periodo) then
      raise exception 'Solo la unidad operativa cambia el texto de una obligación';
    end if;
    new.cumplida_por := public.mi_correo();
    new.cumplida_en  := case when new.cumplida then coalesce(new.cumplida_en, now()) else null end;
  end if;
  return new;
end $$;
drop trigger if exists obligaciones_solo_marcar on public.obligaciones;
create trigger obligaciones_solo_marcar before update on public.obligaciones
  for each row execute function public.solo_marcar_cumplida();

-- La bitácora: cada quien escribe lo suyo, con su propio correo; nadie la edita ni la borra.
-- Ve la UO todo y cada persona lo suyo.
drop policy if exists bitacora_escribe on public.bitacora;
create policy bitacora_escribe on public.bitacora for insert to authenticated
  with check (quien = public.mi_correo());
drop policy if exists bitacora_ver on public.bitacora;
create policy bitacora_ver on public.bitacora for select to authenticated
  using (public.es_uo() or quien = public.mi_correo());   -- la UO ve toda; cada persona, lo suyo
