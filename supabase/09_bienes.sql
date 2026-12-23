-- Bienes FAP · activos fijos y bienes de control en la base
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01 (usa mi_correo() y es_uo()).
-- Se puede repetir.
--
-- La matriz de bienes sigue siendo el Excel de la administradora de bienes: manda él.
--   · bienes        : copia de la matriz. La escribe SOLO el robot cada mañana
--                     (scripts/copiar_bienes.py, llave secreta). Una fila por fila del Excel.
--   · ac_areas      : qué áreas lleva cada administradora. Una AC puede llevar varias.
--                     La administra la UO desde la página de bienes («Accesos»).
--   · bienes_nuevos : lo que una AC registró en el formulario. El flujo de Power Automate
--                     ya lo escribe en el Excel y avisa a la administradora de bienes; esta
--                     tabla es el rastro, y la lista que ella revisa.
--   · area_siglas   : el nombre del área como viene en los contratos → su sigla en la matriz.
-- Quién ve qué (lo mismo que en el CLM):
--   · UO (Cata, Fer, coordinación): todo.
--   · AC: los bienes de las áreas de SUS contratos (contratos.correo = su cuenta), más las que
--     la UO le sume a mano en ac_areas, y lo que ella misma registró.
--   · Cualquier otra cuenta, o sin sesión: nada.

create table if not exists public.bienes (
  clave       text primary key,          -- hoja|código|vez: la matriz trae códigos repetidos
  codigo      text not null,
  sigla       text not null,             -- el área, sacada del código (02-REEA-028-MA → REEA)
  hoja        text not null,             -- la hoja del Excel de donde vino
  datos       jsonb not null,            -- la fila, con los nombres de bienes/index.html
  corrida     text not null,             -- la mañana en que el robot la vio por última vez
  actualizado timestamptz not null default now()
);
create index if not exists bienes_sigla on public.bienes (sigla);

create table if not exists public.ac_areas (
  correo text not null check (correo = lower(correo)),
  sigla  text not null,
  primary key (correo, sigla)
);

create table if not exists public.bienes_nuevos (
  id           bigint generated always as identity primary key,
  creado       timestamptz not null default now(),
  correo       text not null default public.mi_correo(),
  sigla        text not null,
  datos        jsonb not null,
  estado       text not null default 'pendiente' check (estado in ('pendiente','revisado','corregir')),
  nota         text,                      -- lo que la administradora de bienes le dice a la AC
  revisado_por text,
  revisado_en  timestamptz
);
create index if not exists bienes_nuevos_correo on public.bienes_nuevos (correo);

-- Los contratos dicen el área con su nombre; la matriz, con su sigla. La equivalencia es por
-- igualdad de nombre (nada por parecido: un área equivocada le muestra los bienes a otra AC).
-- shortcut: un nombre de área nuevo en los contratos no da acceso hasta que se añade aquí;
-- mientras, la UO puede sumarle el área a esa AC a mano en «Accesos».
create table if not exists public.area_siglas (
  nombre text primary key,
  sigla  text not null
);
insert into public.area_siglas (nombre, sigla) values
  ('Área Nacional de Recreación El Boliche', 'ANRB'),
  ('Área Nacional de Recreación Isla Santay', 'ANRIS'),
  ('Área Nacional de Recreación Playas de Villamil', 'ANRPL'),
  ('Dirección de Áreas Protegidas y Otras Formas de Conservación', 'DAPOFC'),
  ('Parque Nacional  Sumaco Napo Galeras', 'PNSNG'),
  ('Parque Nacional Antisana', 'PNA'),
  ('Parque Nacional Cayambe Coca', 'PNCC'),
  ('Parque Nacional Cotacachi Cayapas', 'PNCCa'),
  ('Parque Nacional Cotopaxi', 'PNC'),
  ('Parque Nacional Llanganates', 'PNLL'),
  ('Parque Nacional Machalilla', 'PNM'),
  ('Parque Nacional Podocarpus', 'PNP'),
  ('Parque Nacional Podocarpus-sector Bombuscaro', 'PNP'),
  ('Parque Nacional Río Negro Sopladora Tinajillas Río Gualaceño', 'PNRNS'),
  ('Parque Nacional Sangay', 'PNS'),
  ('Parque Nacional Sumaco Napo Galeras', 'PNSNG'),
  ('Parque Nacional Yacuri', 'PNYCI'),
  ('Parque Nacional Yasuní', 'PNY'),
  ('Refugio de Vida Silvestre El Pambilar', 'RVSEP'),
  ('Refugio de Vida Silvestre El Zarza', 'RVSEZ'),
  ('Refugio de Vida Silvestre Estuario Río Esmeraldas', 'RVSMERE'),
  ('Refugio de Vida Silvestre Isla Corazón y Fragatas', 'REVISICOF'),
  ('Refugio de Vida Silvestre La Chiquita', 'RVSCH'),
  ('Refugio de Vida Silvestre Machángara Tomebamba', 'RVSMT'),
  ('Refugio de Vida Silvestre Manglares El Morro', 'REVISMEM'),
  ('Refugio de Vida Silvestre Manglares Estuario Río Muisne', 'RVSMERM'),
  ('Refugio de Vida Silvestre Pasochoa', 'RVSP'),
  ('Refugio de Vida Silvestre y Marino Costera Pacoche', 'RVSMCP'),
  ('Reserva Biológica Cerro Plateado', 'RBCP'),
  ('Reserva Biológica Colonso Chalupas', 'RBCC'),
  ('Reserva Biológica El Condor', 'RBEC'),
  ('Reserva Biológica El Cóndor', 'RBEC'),
  ('Reserva Biológica El Quimi', 'RBEQ'),
  ('Reserva Biológica Limoncocha', 'RBL'),
  ('Reserva de Producción de Fauna Chimborazo', 'RPFCH'),
  ('Reserva de Producción de Fauna Cuyabeno', 'RPFC'),
  ('Reserva de Producción de Fauna Marina Costera Puntilla Santa Elena', 'RMPSE'),
  ('Reserva de Producción de Fauna Marino Costera Puntilla Santa Elena', 'RMPSE'),
  ('Reserva Ecológica Arenillas', 'REAR'),
  ('Reserva Ecológica Cofán Bermejo', 'RECB'),
  ('Reserva Ecológica El Ángel', 'REEA'),
  ('Reserva Ecológica Los Ilinizas', 'REI'),
  ('Reserva Ecológica Mache Chindul', 'REMACH'),
  ('Reserva Ecológica Manglares Cayapas Mataje', 'RCM'),
  ('Reserva Ecológica Manglares Churute', 'REMCH'),
  ('Reserva Geobotánica Pululahua', 'RGP'),
  ('Reserva Marina El Pelado', 'RMEP'),
  ('Reserva Marina Galera San Francisco', 'RMGSF'),
  ('Reserva Marina Isla Santa Clara', 'RMISC')

on conflict (nombre) do nothing;

-- Las áreas de la persona de la sesión: las de sus contratos y las que la UO le sumó.
create or replace function public.mis_siglas() returns setof text
language sql stable security definer set search_path = public as $$
  select a.sigla from public.ac_areas a where a.correo = public.mi_correo()
  union
  select s.sigla from public.contratos c join public.area_siglas s on s.nombre = c.area
   where c.correo = public.mi_correo()
$$;

-- ¿Puede la persona de la sesión ver esta área?
create or replace function public.ve_area(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.es_uo() or s in (select public.mis_siglas())
$$;

alter table public.bienes        enable row level security;
alter table public.ac_areas      enable row level security;
alter table public.bienes_nuevos enable row level security;
alter table public.area_siglas   enable row level security;

revoke all on public.bienes, public.ac_areas, public.bienes_nuevos, public.area_siglas from anon, authenticated;
grant select on public.area_siglas to authenticated;
revoke all on function public.mis_siglas() from anon;
grant execute on function public.mis_siglas() to authenticated;
grant select on public.bienes to authenticated;
grant select, insert, delete on public.ac_areas to authenticated;
grant select, insert, update on public.bienes_nuevos to authenticated;
grant usage on all sequences in schema public to authenticated;
-- El robot: copia la matriz y borra lo que ya no está en ella (solo en esta tabla).
grant select, insert, update, delete on public.bienes to service_role;

drop policy if exists bienes_ver on public.bienes;
create policy bienes_ver on public.bienes for select to authenticated
  using (public.ve_area(sigla));

drop policy if exists area_siglas_ver on public.area_siglas;
create policy area_siglas_ver on public.area_siglas for select to authenticated using (true);

drop policy if exists ac_areas_ver on public.ac_areas;
create policy ac_areas_ver on public.ac_areas for select to authenticated
  using (public.es_uo() or correo = public.mi_correo());
drop policy if exists ac_areas_uo on public.ac_areas;
create policy ac_areas_uo on public.ac_areas for all to authenticated
  using (public.es_uo()) with check (public.es_uo());

drop policy if exists bienes_nuevos_ver on public.bienes_nuevos;
create policy bienes_nuevos_ver on public.bienes_nuevos for select to authenticated
  using (public.es_uo() or correo = public.mi_correo());
-- La AC registra a su nombre y solo en un área suya; nace pendiente.
drop policy if exists bienes_nuevos_registra on public.bienes_nuevos;
create policy bienes_nuevos_registra on public.bienes_nuevos for insert to authenticated
  with check (correo = public.mi_correo() and public.ve_area(sigla) and estado = 'pendiente');
-- Revisar es de la UO.
drop policy if exists bienes_nuevos_revisa on public.bienes_nuevos;
create policy bienes_nuevos_revisa on public.bienes_nuevos for update to authenticated
  using (public.es_uo()) with check (public.es_uo());

-- Corregir lo que la UO devolvió: quien lo registró, solo mientras esté por corregir, y vuelve
-- a quedar pendiente (no puede darlo por revisado).
drop policy if exists bienes_nuevos_corrige on public.bienes_nuevos;
create policy bienes_nuevos_corrige on public.bienes_nuevos for update to authenticated
  using (correo = public.mi_correo() and estado = 'corregir')
  with check (correo = public.mi_correo() and estado = 'pendiente' and public.ve_area(sigla));

-- Un código, un bien. Se compara sin contar mayúsculas ni si va con espacio o guion, porque la
-- matriz lo escribe de varias formas.
create or replace function public.clave_codigo(c text) returns text
language sql immutable set search_path = '' as $$
  select nullif(upper(regexp_replace(btrim(c), '[[:space:]-]+', '-', 'g')), '')
$$;
create unique index if not exists bienes_nuevos_codigo on public.bienes_nuevos (public.clave_codigo(datos->>'codigo'));

-- Los códigos usados en un área: los de la matriz y los registrados por cualquiera (una AC no ve
-- los registros de otra persona). Solo para quien ve esa área.
create or replace function public.codigos_ocupados(s text) returns setof text
language sql stable security definer set search_path = public as $$
  select b.codigo from public.bienes b where b.sigla = s and public.ve_area(s)
  union
  select n.datos->>'codigo' from public.bienes_nuevos n
   where n.sigla = s and n.datos->>'codigo' is not null and public.ve_area(s)
$$;
revoke all on function public.codigos_ocupados(text) from public, anon;
grant execute on function public.codigos_ocupados(text) to authenticated;

-- Lo registrado no repite un código que ya está en la matriz (entre registros, lo cuida el índice).
create or replace function public.codigo_libre() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.bienes b where public.clave_codigo(b.codigo) = public.clave_codigo(new.datos->>'codigo')) then
    raise exception 'Ese código ya está en la matriz' using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists bienes_nuevos_codigo_libre on public.bienes_nuevos;
create trigger bienes_nuevos_codigo_libre before insert on public.bienes_nuevos
  for each row execute function public.codigo_libre();
-- Al corregir, solo si el código cambió.
drop trigger if exists bienes_nuevos_codigo_cambia on public.bienes_nuevos;
create trigger bienes_nuevos_codigo_cambia before update on public.bienes_nuevos
  for each row when (new.datos->>'codigo' is distinct from old.datos->>'codigo') execute function public.codigo_libre();

-- Quién revisó y cuándo lo pone la base, no la página.
create or replace function public.firma_revision() returns trigger
language plpgsql set search_path = public as $$
begin
  -- La corrección de quien lo registró: cambian los datos, y la nota de lo pedido se queda.
  if old.estado = 'corregir' and new.estado = 'pendiente' and old.correo = public.mi_correo()
     and (new.correo, new.creado) is not distinct from (old.correo, old.creado) then
    new.nota := old.nota; new.revisado_por := null; new.revisado_en := null;
    return new;
  end if;
  if (new.correo, new.sigla, new.datos, new.creado) is distinct from (old.correo, old.sigla, old.datos, old.creado) then
    raise exception 'Lo registrado no se cambia: se pide corregir';
  end if;
  new.revisado_por := public.mi_correo();
  new.revisado_en  := now();
  return new;
end $$;
drop trigger if exists bienes_nuevos_firma on public.bienes_nuevos;
create trigger bienes_nuevos_firma before update on public.bienes_nuevos
  for each row execute function public.firma_revision();
