-- CLM FAP · prueba de las reglas de acceso, con personas INVENTADAS
--
-- Se pega entero en Supabase → SQL Editor → Run, después de 01, 06, 07, 08, 09, 11, 12 y 13.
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

insert into public.magica (dueno, clave, datos) values
  ('ana.prueba@ejemplo.invalid',  'exp:e1', '{"de":"Ana"}'),
  ('rosa.prueba@ejemplo.invalid', 'exp:e1', '{"de":"Rosa"}');

-- Bienes: Ana lleva dos áreas (AAA y BBB), Rosa una (CCC).
insert into public.ac_areas (correo, sigla) values
  ('ana.prueba@ejemplo.invalid', 'AAA'), ('ana.prueba@ejemplo.invalid', 'BBB'), ('rosa.prueba@ejemplo.invalid', 'CCC');
insert into public.bienes (clave, codigo, sigla, hoja, datos, corrida) values
  ('A|02-AAA-001-EC|1', '02-AAA-001-EC', 'AAA', 'Activos', '{}', 'r'),
  ('A|02-BBB-001-EC|1', '02-BBB-001-EC', 'BBB', 'Activos', '{}', 'r'),
  ('A|02-CCC-001-EC|1', '02-CCC-001-EC', 'CCC', 'Activos', '{}', 'r'),
  ('A|02-DDD-001-EC|1', '02-DDD-001-EC', 'DDD', 'Activos', '{}', 'r');
-- DDD es el área del contrato de Rosa: la ve por su contrato, como en el CLM, sin ac_areas.
insert into public.area_siglas (nombre, sigla) values ('Área B', 'DDD');
insert into public.bienes_nuevos (correo, sigla, datos) values ('rosa.prueba@ejemplo.invalid', 'CCC', '{"de":"Rosa"}');

-- Generador de Instrumentos: Lidia lo usa (no es de la UO ni AC); nadie más.
insert into public.acceso_instrumentos (email, nombre) values ('lidia.prueba@ejemplo.invalid', 'Lidia de prueba');
insert into public.proveedores_registro (id, generado, filas) values (1, now(), '[{"nombre":"Proveedor 1","identificacion":"1790000000001"}]')
  on conflict (id) do update set filas = excluded.filas;
insert into public.instrumentos (dueno, clave, datos) values
  ('lidia.prueba@ejemplo.invalid', 'pl:p1', '{"de":"Lidia"}'),
  ('ana.prueba@ejemplo.invalid',   'pl:p1', '{"de":"Ana"}');

-- Perfil de solo consulta (12_consulta.sql): Olga audita; no es UO ni AC.
insert into public.acceso_consulta (email, nombre) values ('olga.prueba@ejemplo.invalid', 'Olga de prueba');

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
  begin perform count(*) from public.seguimiento; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no lee el seguimiento', falla);
  begin perform count(*) from public.solicitudes; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni las solicitudes', falla);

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
  perform pg_temp.esperar('Ana ve en la bitácora solo lo suyo', n = 1);

  -- seguimiento: lo que la AC hace en un contrato
  insert into public.seguimiento (contrato_nro, datos) values ('FIAS-FAP-2027-901', '{"terminado":true}');
  perform pg_temp.esperar('Ana SÍ guarda el seguimiento de su contrato', true);
  begin insert into public.seguimiento (contrato_nro, datos) values ('FIAS-FAP-2027-902', '{"terminado":true}'); falla := false;
  exception when others then falla := true; end;
  perform pg_temp.esperar('Ana NO guarda seguimiento en el contrato de Rosa', falla);
  update public.seguimiento set datos = '{"terminado":false}' where contrato_nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana SÍ actualiza el seguimiento de su contrato', n = 1);
  delete from public.seguimiento where contrato_nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana NO borra el seguimiento', n = 0);
  select count(*) into n from public.seguimiento;
  perform pg_temp.esperar('Ana ve solo el seguimiento de lo suyo', n = 1);

  -- solicitudes: cada quien las suyas
  insert into public.solicitudes (id, dueno, datos) values ('s-ana', 'ana.prueba@ejemplo.invalid', '{"objeto":"x"}');
  begin insert into public.solicitudes (id, dueno, datos) values ('s-falsa', 'rosa.prueba@ejemplo.invalid', '{}'); falla := false;
  exception when others then falla := true; end;
  perform pg_temp.esperar('Ana NO abre una solicitud a nombre de Rosa', falla);
  select count(*) into n from public.personas;
  perform pg_temp.esperar('Ana ve solo su propia fila de personas', n = 1);

  -- ---- una cuenta del FIAS que no es administradora de nada
  perform pg_temp.como('cualquiera@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('otra cuenta del FIAS entra y no ve ningún contrato', n = 0);
  select count(*) into n from public.obligaciones;
  perform pg_temp.esperar('ni ninguna obligación', n = 0);
  select count(*) into n from public.seguimiento;
  perform pg_temp.esperar('ni ningún seguimiento', n = 0);
  select count(*) into n from public.solicitudes;
  perform pg_temp.esperar('ni ninguna solicitud', n = 0);

  -- ---- unidad operativa
  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  -- Se cuentan solo las filas de esta prueba: en la base real hay contratos de verdad.
  select count(*) into n from public.contratos where nro in ('FIAS-FAP-2027-901','FIAS-FAP-2027-902');
  perform pg_temp.esperar('la UO ve los 2 contratos de la prueba', n = 2);
  select count(*) into n from public.contratos;
  perform pg_temp.esperar('y además los demás: la UO ve más que solo los de la prueba o, si la base está vacía, exactamente 2', n >= 2);
  update public.contratos set monto = 1500 where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('la UO SÍ puede corregir los datos de un contrato', n = 1);
  insert into public.contratos (nro, detalle, area, monto, proveedor, correo) values ('FIAS-FAP-2027-903','nuevo','x',1,'x','ana.prueba@ejemplo.invalid');
  perform pg_temp.esperar('la UO SÍ puede registrar un contrato', true);
  insert into public.obligaciones (contrato_nro, grupo, descripcion) values ('FIAS-FAP-2027-903','ac','Aprobar el informe');
  update public.obligaciones set descripcion = 'Aprobar o devolver el informe' where contrato_nro = 'FIAS-FAP-2027-903';
  get diagnostics n = row_count;
  perform pg_temp.esperar('la UO SÍ puede escribir y corregir obligaciones', n = 1);
  select count(*) into n from public.bitacora where quien like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('la UO SÍ lee la bitácora', n = 1);
  select count(*) into n from public.seguimiento where contrato_nro like 'FIAS-FAP-2027-90_';
  perform pg_temp.esperar('la UO ve el seguimiento de todos', n = 1);
  select count(*) into n from public.solicitudes where dueno like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('la UO ve las solicitudes de todos', n = 1);
  update public.seguimiento set datos = '{"corregido":true}' where contrato_nro = 'FIAS-FAP-2027-902';
  insert into public.seguimiento (contrato_nro, datos) values ('FIAS-FAP-2027-902', '{"corregido":true}') on conflict (contrato_nro) do update set datos = excluded.datos;
  perform pg_temp.esperar('la UO SÍ puede escribir seguimiento en cualquier contrato', true);
  begin update public.bitacora set accion = 'borrada'; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni la UO puede editar la bitácora', falla);
  begin delete from public.bitacora; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni borrarla', falla);
  begin insert into public.personas (email, rol) values ('intrusa@x', 'uo'); falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('nadie se da a sí misma el rol desde el CLM (ni la UO)', falla);

  -- ---- La Mágica: cada AC lo suyo, la UO lee pero no escribe en lo ajeno
  perform pg_temp.como(null, 'anon');
  begin perform count(*) from public.magica; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no lee La Mágica', falla);
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.magica where dueno like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('Ana ve solo su expediente de La Mágica', n = 1);
  insert into public.magica (dueno, clave, datos) values ('ana.prueba@ejemplo.invalid', 'cfg', '{}'::jsonb);
  update public.magica set datos = '{"de":"Ana","editado":true}' where dueno = 'ana.prueba@ejemplo.invalid' and clave = 'exp:e1';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana guarda y cambia lo suyo', n = 1);
  begin insert into public.magica (dueno, clave, datos) values ('rosa.prueba@ejemplo.invalid', 'exp:e2', '{}'::jsonb); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('Ana no escribe en La Mágica de Rosa', falla);
  update public.magica set datos = '{"pisada":true}' where dueno = 'rosa.prueba@ejemplo.invalid';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana no puede cambiar lo de Rosa (no lo ve)', n = 0);
  delete from public.magica where dueno = 'rosa.prueba@ejemplo.invalid';
  get diagnostics n = row_count;
  perform pg_temp.esperar('ni borrarlo', n = 0);
  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.magica where dueno like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('la UO lee La Mágica de todas', n = 3);
  update public.magica set datos = '{"pisada":true}' where dueno = 'rosa.prueba@ejemplo.invalid';
  get diagnostics n = row_count;
  perform pg_temp.esperar('pero la UO no cambia los expedientes de otra persona', n = 0);
  begin insert into public.magica (dueno, clave, datos) values ('rosa.prueba@ejemplo.invalid', 'exp:e3', '{}'::jsonb); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni crearlos a nombre de otra', falla);

  -- ---- bienes (09_bienes.sql)
  perform pg_temp.como(null, 'anon');
  begin perform count(*) from public.bienes; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no lee los bienes', falla);
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.bienes where corrida = 'r';
  perform pg_temp.esperar('Ana ve los bienes de sus DOS áreas', n = 2);
  select count(*) into n from public.bienes where corrida = 'r' and sigla = 'CCC';
  perform pg_temp.esperar('Ana NO ve los bienes del área de Rosa', n = 0);
  begin update public.bienes set hoja = 'x' where sigla = 'AAA'; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('Ana no cambia la copia de la matriz', falla);
  begin insert into public.ac_areas (correo, sigla) values ('ana.prueba@ejemplo.invalid', 'CCC'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('Ana no se da a sí misma otra área', falla);
  insert into public.bienes_nuevos (correo, sigla, datos) values ('ana.prueba@ejemplo.invalid', 'BBB', '{"de":"Ana"}');
  perform pg_temp.esperar('Ana registra un bien en un área suya', true);
  begin insert into public.bienes_nuevos (correo, sigla, datos) values ('ana.prueba@ejemplo.invalid', 'CCC', '{}'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('pero no en el área de Rosa', falla);
  begin insert into public.bienes_nuevos (correo, sigla, datos) values ('rosa.prueba@ejemplo.invalid', 'BBB', '{}'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni a nombre de otra', falla);
  begin insert into public.bienes_nuevos (correo, sigla, datos, estado) values ('ana.prueba@ejemplo.invalid', 'BBB', '{}', 'revisado'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni lo registra ya revisado', falla);
  select count(*) into n from public.bienes_nuevos;
  perform pg_temp.esperar('Ana ve solo lo que ella registró', n = 1);
  update public.bienes_nuevos set estado = 'revisado';
  get diagnostics n = row_count;
  perform pg_temp.esperar('Ana no se revisa a sí misma', n = 0);
  select count(*) into n from public.bienes where corrida = 'r' and sigla = 'DDD';
  perform pg_temp.esperar('Ana no ve el área del contrato de Rosa', n = 0);

  perform pg_temp.como('rosa.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.bienes where corrida = 'r' and sigla = 'DDD';
  perform pg_temp.esperar('Rosa ve los bienes del área de su contrato, sin asignársela', n = 1);
  insert into public.bienes_nuevos (correo, sigla, datos) values ('rosa.prueba@ejemplo.invalid', 'DDD', '{"de":"Rosa"}');
  perform pg_temp.esperar('y registra en ella', true);
  select count(*) into n from public.mis_siglas();
  perform pg_temp.esperar('sus áreas son la asignada y la de su contrato', n = 2);

  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.bienes where corrida = 'r';
  perform pg_temp.esperar('la UO ve los bienes de todas las áreas', n = 4);
  update public.bienes_nuevos set estado = 'corregir', nota = 'Falta la serie' where correo = 'ana.prueba@ejemplo.invalid';
  select count(*) into n from public.bienes_nuevos where revisado_por = 'uo.prueba@ejemplo.invalid' and revisado_en is not null;
  perform pg_temp.esperar('la UO revisa, y la base firma quién y cuándo', n = 1);
  begin update public.bienes_nuevos set datos = '{"cambiado":true}' where correo = 'ana.prueba@ejemplo.invalid'; falla := false;
  exception when raise_exception then falla := true; end;
  perform pg_temp.esperar('ni la UO cambia lo que la AC registró', falla);

  -- La AC corrige lo devuelto, y un código no se repite.
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  begin update public.bienes_nuevos set estado = 'revisado' where estado = 'corregir'; falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('lo devuelto, Ana no lo da por revisado', falla);
  begin update public.bienes_nuevos set estado = 'pendiente', sigla = 'CCC' where estado = 'corregir'; falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni lo pasa al área de Rosa', falla);
  update public.bienes_nuevos set estado = 'pendiente', nota = 'otra', datos = '{"codigo":"02-BBB-002-EC"}' where estado = 'corregir';
  select count(*) into n from public.bienes_nuevos where estado = 'pendiente' and nota = 'Falta la serie' and revisado_por is null and datos->>'codigo' = '02-BBB-002-EC';
  perform pg_temp.esperar('Ana corrige lo devuelto: vuelve a pendiente y conserva la nota', n = 1);
  update public.bienes_nuevos set datos = '{}' where estado = 'pendiente';
  get diagnostics n = row_count;
  perform pg_temp.esperar('y ya enviado no lo cambia más', n = 0);
  begin insert into public.bienes_nuevos (correo, sigla, datos) values ('ana.prueba@ejemplo.invalid', 'BBB', '{"codigo":"02 bbb-001-EC"}'); falla := false;
  exception when unique_violation then falla := true; end;
  perform pg_temp.esperar('no se registra un código que ya está en la matriz', falla);
  begin insert into public.bienes_nuevos (correo, sigla, datos) values ('ana.prueba@ejemplo.invalid', 'BBB', '{"codigo":"02-BBB-002-EC"}'); falla := false;
  exception when unique_violation then falla := true; end;
  perform pg_temp.esperar('ni uno que ya registró alguien', falla);
  select count(*) into n from public.codigos_ocupados('BBB');
  perform pg_temp.esperar('Ana ve los códigos usados de su área', n = 2);
  select count(*) into n from public.codigos_ocupados('CCC');
  perform pg_temp.esperar('y no los del área de Rosa', n = 0);
  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  insert into public.ac_areas (correo, sigla) values ('rosa.prueba@ejemplo.invalid', 'AAA');
  perform pg_temp.esperar('la UO asigna áreas', true);

  -- ---- Generador de Instrumentos (11_instrumentos.sql): los proveedores con su RUC, solo quien lo usa
  perform pg_temp.como(null, 'anon');
  begin perform count(*) from public.proveedores_registro; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('sin sesión no lee los proveedores', falla);
  begin perform count(*) from public.instrumentos; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni la biblioteca del Generador', falla);
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.proveedores_registro;
  perform pg_temp.esperar('una AC no lee los proveedores con su RUC', n = 0);
  perform pg_temp.como('uo.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.proveedores_registro;
  perform pg_temp.esperar('la UO tampoco, por ser UO', n = 0);
  select count(*) into n from public.acceso_instrumentos;
  perform pg_temp.esperar('ni ve quién usa el Generador', n = 0);
  select count(*) into n from public.instrumentos where dueno like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('ni lee la biblioteca de otra persona', n = 0);
  perform pg_temp.como('lidia.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.proveedores_registro;
  perform pg_temp.esperar('quien usa el Generador lee los proveedores', n = 1);
  begin update public.proveedores_registro set filas = '[]'; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('pero no los cambia: los escribe el robot', falla);
  select count(*) into n from public.contratos where nro in ('FIAS-FAP-2027-901','FIAS-FAP-2027-902');
  perform pg_temp.esperar('y lee todos los contratos (el de Ana y el de Rosa), como con el archivo y la frase', n = 2);
  begin insert into public.acceso_instrumentos (email) values ('intrusa@x'); falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('nadie se da acceso a sí misma desde el Generador', falla);
  select count(*) into n from public.instrumentos where dueno like '%.prueba@ejemplo.invalid';
  perform pg_temp.esperar('cada una ve solo su biblioteca', n = 1);
  insert into public.instrumentos (dueno, clave, datos) values ('lidia.prueba@ejemplo.invalid', 'clausulas', '[]'::jsonb);
  update public.instrumentos set datos = '{"de":"Lidia","editado":true}' where clave = 'pl:p1';
  get diagnostics n = row_count;
  perform pg_temp.esperar('guarda y cambia lo suyo, y solo lo suyo', n = 1);
  begin insert into public.instrumentos (dueno, clave, datos) values ('ana.prueba@ejemplo.invalid', 'pl:p2', '{}'::jsonb); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('no escribe en la biblioteca de otra', falla);
  delete from public.instrumentos where dueno = 'ana.prueba@ejemplo.invalid';
  get diagnostics n = row_count;
  perform pg_temp.esperar('ni la borra', n = 0);

  -- ---- solo consulta (12_consulta.sql): lee los contratos, nada más, y no cambia nada
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.acceso_consulta;
  perform pg_temp.esperar('una AC no ve quién tiene perfil de consulta', n = 0);
  perform pg_temp.como('olga.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.contratos where nro in ('FIAS-FAP-2027-901','FIAS-FAP-2027-902');
  perform pg_temp.esperar('consulta lee todos los contratos', n = 2);
  update public.contratos set monto = 1 where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('pero no cambia ninguno', n = 0);
  delete from public.contratos where nro = 'FIAS-FAP-2027-901';
  get diagnostics n = row_count;
  perform pg_temp.esperar('ni lo borra', n = 0);
  select count(*) into n from public.seguimiento;
  perform pg_temp.esperar('no lee el seguimiento', n = 0);
  select count(*) into n from public.obligaciones;
  perform pg_temp.esperar('ni las obligaciones', n = 0);
  select count(*) into n from public.solicitudes;
  perform pg_temp.esperar('ni las solicitudes', n = 0);
  select count(*) into n from public.bitacora;
  perform pg_temp.esperar('ni la bitácora', n = 0);
  select count(*) into n from public.bienes;
  perform pg_temp.esperar('ni los bienes', n = 0);
  select count(*) into n from public.magica;
  perform pg_temp.esperar('ni La Mágica', n = 0);
  select count(*) into n from public.proveedores_registro;
  perform pg_temp.esperar('ni los proveedores con su RUC', n = 0);
  select count(*) into n from public.personas;
  perform pg_temp.esperar('ni la lista de personas (por eso el Worker no le abre los flujos)', n = 0);
  begin insert into public.seguimiento (contrato_nro, datos) values ('FIAS-FAP-2027-901', '{}'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('no escribe seguimiento', falla);
  begin insert into public.bitacora (quien, accion) values ('olga.prueba@ejemplo.invalid', 'x'); falla := false;
  exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni en la bitácora', falla);
  begin insert into public.acceso_consulta (email) values ('otra@x'); falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni se da acceso a otra persona', falla);

  -- ---- versiones anteriores (13_versiones.sql): lo que se pisa o se borra queda guardado
  perform pg_temp.como('ana.prueba@ejemplo.invalid', 'authenticated');
  insert into public.magica (dueno, clave, datos) values ('ana.prueba@ejemplo.invalid', 'exp:v1', '{"v":"buena"}')
    on conflict (dueno, clave) do update set datos = excluded.datos;
  insert into public.magica (dueno, clave, datos) values ('ana.prueba@ejemplo.invalid', 'exp:v1', '{"v":"pisada"}')
    on conflict (dueno, clave) do update set datos = excluded.datos;
  update public.magica set datos = '{"v":"otra vez"}' where clave = 'exp:v1';
  select count(*) into n from public.versiones where clave = 'exp:v1' and datos->>'v' = 'buena';
  perform pg_temp.esperar('lo que se pisa queda guardado como estaba, una vez por hora', n = 1);
  delete from public.magica where clave = 'exp:v1';
  select count(*) into n from public.versiones where clave = 'exp:v1' and borrada and datos->>'v' = 'otra vez';
  perform pg_temp.esperar('lo que se borra, también', n = 1);
  begin delete from public.versiones; falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('nadie borra las versiones desde una página', falla);
  begin perform public.recuperar_version(1); falla := false; exception when insufficient_privilege then falla := true; end;
  perform pg_temp.esperar('ni las recupera: eso es del SQL Editor', falla);
  perform pg_temp.como('rosa.prueba@ejemplo.invalid', 'authenticated');
  select count(*) into n from public.versiones where dueno <> 'rosa.prueba@ejemplo.invalid';
  perform pg_temp.esperar('Rosa no ve las versiones de Ana', n = 0);
  reset role;
  select max(id) into n from public.versiones where clave = 'exp:v1' and not borrada;
  perform public.recuperar_version(n);
  select count(*) into n from public.magica where dueno = 'ana.prueba@ejemplo.invalid' and clave = 'exp:v1' and datos->>'v' = 'buena';
  perform pg_temp.esperar('y una versión vuelve a su sitio', n = 1);

  raise notice '=========== TODAS LAS REGLAS FUNCIONAN ===========';
end
$prueba$;

rollback;   -- no queda nada de esta prueba

-- Si llegó hasta aquí es que ninguna regla falló. Si falló alguna, arriba sale un error en rojo
-- que dice cuál y esto no se ejecuta.
select 'TODAS LAS REGLAS FUNCIONAN' as resultado;
