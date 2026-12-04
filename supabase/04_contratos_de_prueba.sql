-- CLM FAP · tres contratos INVENTADOS para probar quién ve qué con cuentas reales
--
-- Se pega en Supabase → SQL Editor → Run. Los dos primeros quedan a nombre de la cuenta
-- «administrativo FAP» (administradora de prueba); el tercero, a nombre de un correo que no
-- existe. La cuenta de prueba tiene que ver el 001 y el 002, y NINGÚN otro.
-- Al terminar las pruebas se corre 05_borrar_pruebas.sql.

insert into public.contratos (nro, detalle, area, cat, monto, inicio, firma, fin, tipo, proveedor, ac, correo) values
  ('FIAS-FAP-PRUEBA-001', 'Contrato de prueba 1 (de administrativo FAP)', 'Área de prueba', 'Mantenimiento', 100, '2027-02-01', '2027-01-20', '2027-12-31', 'Nuevo', 'Proveedor de prueba', 'Administrativo', 'administrativofap@fias.org.ec'),
  ('FIAS-FAP-PRUEBA-002', 'Contrato de prueba 2 (de administrativo FAP)', 'Área de prueba', 'Combustible',    200, '2027-02-01', '2027-01-20', '2027-12-31', 'Nuevo', 'Proveedor de prueba', 'Administrativo', 'administrativofap@fias.org.ec'),
  ('FIAS-FAP-PRUEBA-003', 'Contrato de prueba 3 (de OTRA persona)',      'Área de prueba', 'Mantenimiento', 300, '2027-02-01', '2027-01-20', '2027-12-31', 'Nuevo', 'Proveedor de prueba', 'Nadie',          'nadie.prueba@ejemplo.invalid')
on conflict (nro) do nothing;

insert into public.obligaciones (contrato_nro, grupo, descripcion, clausula, periodo)
select v.nro, v.grupo, v.descripcion, v.clausula, v.periodo from (values
  ('FIAS-FAP-PRUEBA-001', 'proveedor', 'Presentar el informe mensual', '7.1', 'cada mes, hasta el día 5'),
  ('FIAS-FAP-PRUEBA-001', 'ac',        'Aprobar o devolver el informe', '9',  '5 días hábiles'),
  ('FIAS-FAP-PRUEBA-003', 'proveedor', 'Obligación de otra persona',   '7.1', 'cada mes')
) as v(nro, grupo, descripcion, clausula, periodo)
where not exists (select 1 from public.obligaciones o where o.contrato_nro = v.nro and o.descripcion = v.descripcion);
