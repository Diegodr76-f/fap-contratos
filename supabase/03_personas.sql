-- CLM FAP · quién es quién
--
-- Se pega en Supabase → SQL Editor, DESPUÉS de cambiar los correos de abajo por los
-- reales (los de su cuenta Microsoft del FIAS, escritos igual que cuando entran).
-- Se puede correr de nuevo cuando cambie alguien: agrega o corrige, no duplica.
--
-- Solo la unidad operativa (tres personas). Las administradoras se agregan después,
-- con la lista de las 20, cuando las reglas ya estén probadas.

insert into public.personas (email, rol, nombre) values
  ('CAMBIAR-correo-de-coordinacion@fias.org.ec', 'uo', 'Coordinación FAP'),
  ('CAMBIAR-correo-de-cata@fias.org.ec',          'uo', 'Cata'),
  ('CAMBIAR-correo-de-fer@fias.org.ec',           'uo', 'Fer')
on conflict (email) do update set rol = excluded.rol, nombre = excluded.nombre;

-- Para sacar a alguien: delete from public.personas where email = 'correo@fias.org.ec';
