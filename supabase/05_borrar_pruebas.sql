-- CLM FAP · borra todo lo de prueba. Se corre al terminar las pruebas con cuentas reales.
-- (Las obligaciones se borran solas con su contrato.)
delete from public.contratos where nro like 'FIAS-FAP-PRUEBA-%';
delete from public.bitacora  where contrato_nro like 'FIAS-FAP-PRUEBA-%';

-- La cuenta «administrativo FAP» es compartida: no debe quedar como persona del sistema.
delete from public.personas where email = 'administrativofap@fias.org.ec';

select (select count(*) from public.contratos where nro like 'FIAS-FAP-PRUEBA-%') as contratos_de_prueba,
       (select count(*) from public.personas where email = 'administrativofap@fias.org.ec') as cuenta_de_prueba;
