-- CLM FAP · el Registro de Calificaciones, en la base
--
-- Se pega en Supabase → SQL Editor → Run, DESPUÉS de 01 y 07. Se puede repetir.
--
-- Hasta ahora el robot lo publicaba en crm/calificaciones_export.json, cifrado con la
-- frase que tienen las 20 ACs: para cerrar ese archivo, el CLM tiene que leerlo de aquí.
--
-- Una sola fila con la foto entera de la hoja «Registro de Calificaciones» y la hora a la
-- que el robot leyó el Excel (`generado`), igual que el archivo: el robot la reemplaza de
-- una vez, así que el CLM nunca ve el registro a medio escribir. Con eso decide qué
-- calificación enviada ya no está (la Unidad borró la fila) y se puede repetir.
--
-- Nadie lee la tabla directo. Se lee con registro_calificaciones_mio(), que devuelve solo
-- las filas de los contratos de quien pregunta (la UO, todas): una AC ya no ve las
-- calificaciones de los contratos de otra, como sí pasaba con el archivo.

create table if not exists public.registro_calificaciones (
  id       int primary key default 1 check (id = 1),
  generado timestamptz,
  filas    jsonb not null default '[]'::jsonb
);

alter table public.registro_calificaciones enable row level security;
revoke all on public.registro_calificaciones from anon, authenticated;
-- El robot (llave secreta) la reemplaza cada mañana.
grant select, insert, update on public.registro_calificaciones to service_role;

create or replace function public.registro_calificaciones_mio() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'generado', r.generado,
    'filas', coalesce((
      select json_agg(f)
      from jsonb_array_elements(r.filas) f
      where public.es_uo()
         or exists (select 1 from public.contratos c
                    where c.nro = f->>'nro' and c.correo = public.mi_correo())
    ), '[]'::json))
  from public.registro_calificaciones r
  where r.id = 1
$$;

revoke all on function public.registro_calificaciones_mio() from public, anon;
grant execute on function public.registro_calificaciones_mio() to authenticated;
