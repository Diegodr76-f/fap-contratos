-- CLM FAP · prueba de las reglas de acceso, con personas INVENTADAS
--
-- Se pega entero en Supabase → SQL Editor → Run, después de 01_tablas_y_reglas.sql.
-- Crea dos administradoras y una de la unidad operativa de mentira, intenta lo que no
-- deben poder hacer, y al final lo DESHACE TODO (rollback): no deja ni una fila.
-- Si una regla falla, se detiene con un error que dice cuál. Si llega al final, muestra
-- «TODAS LAS REGLAS FUNCIONAN».
--
-- No usa cuentas reales ni toca tus datos: es la prueba que conviene volver a correr
-- cada vez que se cambien las reglas.

begin;

insert into public.personas (email, rol, nombre) values
  ('uo.prueba@ejemplo.invalid',   'uo', 'UO de prueba'),
  ('ana.prueba@ejemplo.invalid',  'ac', 'Ana de prueba'),
  ('rosa.prueba@ejemplo.invalid', 'ac', 'Rosa de prueba');

insert into public.contratos (nro, detalle, area, monto, proveedor, ac, correo) values
  ('FIAS-FAP-2027-901', 'Contrato de Ana',  'Área A', 1000, 'Proveedor 1', 'Ana',  'ana.prueba@ejemplo.invalid'),
  ('FIAS-FAP-2027-902', 'Contrato de Rosa', 'Área B', 2000, 'Proveedor 2', 'Rosa', 'rosa.prueba@ejemplo.invalid');
insert into public.obligaciones (contrato_nro, grupo, descripcion) values
  ('FIAS-FAP-2027-901', 'proveedor', 'Informe mensual de Ana'),
  ('FIAS-FAP-2027-902', 'proveedor', 'Informe mensual de Rosa');

create or replace function pg_temp.como(correo text, rol text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when correo is null then '' else json_build_object('email', correo)::text end, true);
  execute format('set local role %I', rol);
end $$;

create or replace function pg_temp.esperar(titulo text, bien boolean) returns void language plpgsql as $$
begin
  if not bien then raise exception 'FALLÓ: %', titulo; end if;
  raise notice 'ok: %', titulo;
end $$;

do $prueba$
declare n int; falla boolean;
begin
  -- ---- sin sesión
  perform pg_temp.como(null, 'anon');
  begin perform count(*) from public.contratos; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no puede leer los contratos', falla);
  begin insert into public.contratos (nro, detalle, area, monto, proveedor, correo) values ('X','x','x',1,'x','x@x'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no puede escribir', falla);

  -- ---- Ana (administradora)
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('Ana ve exactamente 1 contrato (el suyo)', n = 1);
  select count(*) into n from public.contratos where nro = 'FIAS-FAP-2027-902';
  perform pg_temp.esperar('Ana NO ve el contrato de Rosa', n = 0);
  select count(*) into n from public.obligaciones;
  perform pg_temp.esperar('Ana ve solo las obligaciones de su contrato', n = 1);
  perform pg_temp.como('ANA.Prueba@Ejemplo.Invalid', 'authenticated');
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('el correo con otras mayúsculas igual la reconoce', n = 1);
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');

  update public.contratos set monto = 1 where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana NO puede cambiar el monto de su contrato', n = 0);
  update public.contratos set monto = 1 where nro = 'FIAS-FAP-2027-902';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana NO puede cambiar el contrato de Rosa', n = 0);
  delete from public.contratos where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana NO puede borrar su contrato', n = 0);
  begin insert into public.contratos (nro, detalle, area, monto, proveedor, correo) values ('FIAS-FAP-2027-903','x','x',1,'x','ana.prueba@ejemplo.invalid'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('Ana NO puede registrar contratos', falla);

  update public.obligaciones set cumplida = true where contrato_nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana SÍ puede marcar cumplida una obligación suya', n = 1);
  select count(*) into n from public.obligaciones where cumplida and cumplida_por = 'ana.prueba@ejemplo.invalid' and cumplida_en is not null;
  perform pg_temp.esperar('queda registrado quién y cuándo la marcó', n = 1);
  update public.obligaciones set cumplida = true where contrato_nro = 'FIAS-FAP-2027-902';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana NO puede marcar la obligación de Rosa', n = 0);
  begin update public.obligaciones set descripcion = 'cambiada' where contrato_nro = 'FIAS-FAP-2027-901'; falla := false;
  exception when others then falla := true; end;
  perform pg_temp.esperar('Ana NO puede reescribir el texto de una obligación', falla);
  begin update public.obligaciones set cumplida = false, cumplida_por = 'otra@x' where contrato_nro = 'FIAS-FAP-2027-901'; falla := false; exception when others then falla := true; end;
  select count(*) into n from public.obligaciones where cumplida_por is distinct from 'ana.prueba@ejemplo.invalid' and contrato_nro = 'FIAS-FAP-2027-901';
  perform pg_temp.esperar('Ana NO puede poner el nombre de otra persona como quien cumplió', n = 0);

  insert into public.bitacora (quien, accion, contrato_nro) values ('ana.prueba@ejemplo.invalid', 'prueba', 'FIAS-FAP-2027-901');
  begin insert into public.bitacora (quien, accion) values ('rosa.prueba@ejemplo.invalid', 'suplantación'); falla := false;
  exception when others then falla := true; end;
  perform pg_temp.esperar('Ana NO puede escribir en la bitácora a nombre de Rosa', falla);
  select count(*) into n from public.bitacora;
  perform pg_temp.esperar('Ana NO puede leer la bitácora', n = 0);
  select count(*) into n from public.personas;
  perform pg_temp.esperar('Ana ve solo su propia fila de personas', n = 1);

  -- ---- una cuenta del FIAS que no es administradora de nada
  perform pg_temp.como('cualquiera@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('otra cuenta del FIAS entra y no ve ningún contrato', n = 0);
  select count(*) into n from public.obligaciones;
  perform pg_temp.esperar('ni ninguna obligación', n = 0);

  -- ---- unidad operativa
  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('la UO ve los 2 contratos', n = 2);
  update public.contratos set monto = 1500 where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('la UO SÍ puede corregir los datos de un contrato', n = 1);
  insert into public.contratos (nro, detalle, area, monto, proveedor, correo) values ('FIAS-FAP-2027-903','nuevo','x',1,'x','ana.prueba@ejemplo.invalid');
  perform pg_temp.esperar('la UO SÍ puede registrar un contrato', true);
  insert into public.obligaciones (contrato_nro, grupo, descripcion) values ('FIAS-FAP-2027-903','ac','Aprobar el informe');
  update public.obligaciones set descripcion = 'Aprobar o devolver el informe' where contrato_nro = 'FIAS-FAP-2027-903';
  get diagnostics n = row_count;
  perform pg_temp.esperar('la UO SÍ puede escribir y corregir obligaciones', n = 1);
  select count(*) into n from public.bitacora;
  perform pg_temp.esperar('la UO SÍ lee la bitácora', n = 1);
  begin update public.bitacora set accion = 'borrada'; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni la UO puede editar la bitácora', falla);
  begin delete from public.bitacora; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni borrarla', falla);
  begin insert into public.personas (email, rol) values ('intrusa@x', 'uo'); falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('nadie se da a sí misma el rol desde el CLM (ni la UO)', falla);

  raise notice '=========== TODAS LAS REGLAS FUNCIONAN ===========';
end
$prueba$;

rollback;   -- no queda nada de esta prueba

-- Si llegó hasta aquí es que ninguna regla falló. Si falló alguna, arriba sale un error en rojo
-- que dice cuál y esto no se ejecuta.
select 'TODAS LAS REGLAS FUNCIONAN' as resultado;
