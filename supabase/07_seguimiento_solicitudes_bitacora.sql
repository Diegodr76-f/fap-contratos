-- CLM FAP · lo que el CLM guardaba en el navegador, ahora en la base
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01 y 06. Se puede repetir.
--   · seguimiento : lo que cada AC hace en un contrato (terminación, calificación, envíos…).
--                   Una fila por contrato; la ve y la cambia la AC de ese contrato y la UO.
--   · solicitudes : las solicitudes precontractuales. Cada quien las suyas; la UO todas.
--   · bitacora    : ya existía; ahora cada persona ve también lo suyo (antes solo la UO).

create table if not exists public.seguimiento (
  contrato_nro text primary key references public.contratos(nro) on delete cascade,
  datos        jsonb not null default '{}'::jsonb,
  actualizado  timestamptz not null default now(),
  actualizado_por text
);

create table if not exists public.solicitudes (
  id          text primary key,
  dueno       text not null check (dueno = lower(dueno)),     -- correo de quien la abrió
  datos       jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);
create index if not exists solicitudes_dueno on public.solicitudes (dueno);

alter table public.bitacora
  add column if not exists usuario text,      -- el nombre con que se ve en el CLM
  add column if not exists icono   text;

alter table public.seguimiento enable row level security;
alter table public.solicitudes enable row level security;
revoke all on public.seguimiento, public.solicitudes from anon, authenticated;
grant select, insert, update, delete on public.seguimiento, public.solicitudes to authenticated;

-- «de mi contrato»: el correo del contrato es el de la sesión
create or replace function public.es_mi_contrato(p_nro text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contratos c where c.nro = p_nro and c.correo = public.mi_correo())
$$;

drop policy if exists seguimiento_ver on public.seguimiento;
create policy seguimiento_ver on public.seguimiento for select to authenticated
  using (public.es_uo() or public.es_mi_contrato(contrato_nro));
drop policy if exists seguimiento_escribe on public.seguimiento;
create policy seguimiento_escribe on public.seguimiento for insert to authenticated
  with check (public.es_uo() or public.es_mi_contrato(contrato_nro));
drop policy if exists seguimiento_cambia on public.seguimiento;
create policy seguimiento_cambia on public.seguimiento for update to authenticated
  using (public.es_uo() or public.es_mi_contrato(contrato_nro))
  with check (public.es_uo() or public.es_mi_contrato(contrato_nro));
drop policy if exists seguimiento_borra on public.seguimiento;
create policy seguimiento_borra on public.seguimiento for delete to authenticated
  using (public.es_uo());

drop policy if exists solicitudes_todas on public.solicitudes;
create policy solicitudes_todas on public.solicitudes for all to authenticated
  using (public.es_uo() or dueno = public.mi_correo())
  with check (public.es_uo() or dueno = public.mi_correo());

-- (la regla de lectura de la bitácora —la UO ve todo, cada quien lo suyo— está en 01.)
