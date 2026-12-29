-- Versiones anteriores · lo que se pisa o se borra en la nube se puede recuperar
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 08 y 11. Se puede repetir.
--
-- En diciembre de 2026 un navegador nuevo subió la biblioteca de fábrica de Instrumentos encima de
-- la buena, y no había de dónde volver atrás. Las páginas ya no hacen eso, pero esto no depende de
-- ellas: cada vez que una fila de `magica` o de `instrumentos` cambia o se borra, la base guarda
-- cómo estaba antes. Una versión por fila y por hora —se guarda sola a cada rato mientras se
-- escribe—, durante 60 días.
--
-- Cada persona puede leer solo las suyas y nadie las puede cambiar. Para ver qué hay:
--   select clave, guardada, borrada from public.versiones where dueno = 'correo@…' order by guardada desc;
-- y para devolver una (el cambio de ahora también queda guardado, así que se puede deshacer):
--   select public.recuperar_version(<id>);

create table if not exists public.versiones (
  id       bigint generated always as identity primary key,
  tabla    text not null,
  dueno    text not null,
  clave    text not null,
  datos    jsonb not null,
  huella   text,
  borrada  boolean not null default false,   -- true: la fila se borró; false: se cambió por otra
  guardada timestamptz not null default now()
);
create index if not exists versiones_de on public.versiones (tabla, dueno, clave, guardada desc);
create index if not exists versiones_viejas on public.versiones (guardada);

alter table public.versiones enable row level security;
revoke all on public.versiones from anon, authenticated;
grant select on public.versiones to authenticated;
drop policy if exists versiones_ver on public.versiones;
create policy versiones_ver on public.versiones for select to authenticated
  using (dueno = public.mi_correo());

create or replace function public.guardar_version() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.datos is not distinct from old.datos then return null; end if;
  -- Un borrado se guarda siempre; un cambio, uno por hora: el estado de ANTES de ponerse a trabajar.
  if tg_op = 'DELETE' or not exists (
       select 1 from versiones v where v.tabla = tg_table_name and v.dueno = old.dueno and v.clave = old.clave
          and v.guardada > now() - interval '1 hour' and not v.borrada) then
    insert into versiones (tabla, dueno, clave, datos, huella, borrada)
    values (tg_table_name, old.dueno, old.clave, old.datos, to_jsonb(old)->>'huella', tg_op = 'DELETE');
    delete from versiones where guardada < now() - interval '60 days';
  end if;
  return null;
end $$;
revoke all on function public.guardar_version() from public, anon, authenticated;

drop trigger if exists magica_versiones on public.magica;
create trigger magica_versiones after update or delete on public.magica
  for each row execute function public.guardar_version();
drop trigger if exists instrumentos_versiones on public.instrumentos;
create trigger instrumentos_versiones after update or delete on public.instrumentos
  for each row execute function public.guardar_version();

-- Devuelve una versión a su tabla. Solo desde el SQL Editor: no la llama ninguna página.
create or replace function public.recuperar_version(cual bigint) returns text
language plpgsql set search_path = public as $$
declare v public.versiones;
begin
  select * into strict v from versiones where id = cual;
  if v.tabla = 'magica' then
    insert into magica (dueno, clave, datos) values (v.dueno, v.clave, v.datos)
    on conflict (dueno, clave) do update set datos = excluded.datos, actualizado = now();
  else
    insert into instrumentos (dueno, clave, datos, huella) values (v.dueno, v.clave, v.datos, v.huella)
    on conflict (dueno, clave) do update set datos = excluded.datos, huella = excluded.huella, actualizado = now();
  end if;
  return v.tabla || ' · ' || v.clave || ' · como estaba el ' || v.guardada;
end $$;
revoke all on function public.recuperar_version(bigint) from public, anon, authenticated;
