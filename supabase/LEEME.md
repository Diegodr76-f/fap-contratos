# Supabase del CLM FAP

Tres archivos, en este orden, pegados uno por uno en **Supabase → SQL Editor → Run**:

1. `01_tablas_y_reglas.sql` — las tablas y quién ve qué. Se puede repetir sin riesgo.
2. `02_prueba_de_reglas.sql` — prueba las reglas con personas inventadas y lo deshace todo.
   Tiene que terminar en **«TODAS LAS REGLAS FUNCIONAN»**. Se vuelve a correr cada vez
   que se cambie `01`.
3. `03_personas.sql` — la unidad operativa, con los correos reales.

Quién ve qué está en `plan/PLAN_CLM_2027.md`. Las reglas viven en la base, no en la
página: aunque alguien copie el CLM, la base no le da lo que no es suyo.

Los archivos 01 y 02 se probaron contra un Postgres 16 real con los roles `anon` y
`authenticated` creados como en Supabase (30 comprobaciones). Lo que no se probó es el
inicio de sesión con Microsoft: ahí el correo llega dentro del token, y las reglas
dependen de que ese correo sea el mismo que está en `contratos.correo`.

## El Registro de Calificaciones: `10_registro_calificaciones.sql`

Se corre **después de 01 y 07**. El robot copia ahí cada mañana la hoja «Registro de Calificaciones»
(antes solo iba al archivo cifrado con la frase compartida), y el CLM la lee con
`registro_calificaciones_mio()`: cada AC recibe solo las calificaciones de sus contratos; la UO, todas.
Nadie lee la tabla directo.

## Generador de Instrumentos: `11_instrumentos.sql`

Se corre **después de 01**, y antes de volver a correr `02`, que ya prueba también estas reglas.
**Antes de correrlo, cambia `cambiar.tu.correo@fias.org.ec` por el correo de la cuenta del FIAS
de quien usa el Generador** (si no se cambia, no queda nadie con acceso). Crea tres cosas:

- `acceso_instrumentos`: quién usa el Generador. Es aparte de `personas` para no tocar los roles
  del CLM. Para dar o quitar el acceso, se añade o se borra aquí la fila con su correo.
- `proveedores_registro`: los proveedores del Excel con su cédula o RUC. Los copia el robot cada
  mañana; los lee **solo** quien está en `acceso_instrumentos`. Ni las ACs ni la UO.
- `instrumentos`: la biblioteca del Generador (plantillas con su Word, cláusulas, variables,
  contrapartes, historial). Cada persona ve y cambia solo lo suyo.

Y quien está en `acceso_instrumentos` lee todos los contratos, como cuando abría el archivo con la
frase. Con esto el secreto `PROVEEDORES_KEY` ya no se usa: se puede borrar de GitHub.

## Solo consulta (auditoría): `12_consulta.sql`

Se corre **después de 01**, y antes de volver a correr `02`, que también lo prueba. **Antes de
correrlo, cambia `cambiar.su.correo@fias.org.ec` por el correo de la persona.** Crea
`acceso_consulta`: quien está ahí entra al CLM con Microsoft y ve **Panel, Contratos (con su
detalle), Alertas, Reportes y Mapa**, y nada más. Lee todos los contratos y ninguna otra tabla; no
escribe en ninguna, ni en la bitácora. Es aparte de `personas` a propósito: el Worker solo abre los
flujos a quien está en `personas`. Para quitar el acceso se borra su fila.

## Versiones anteriores: `13_versiones.sql`

Se corre **después de 08 y 11**, y antes de volver a correr `02`, que ya lo prueba. Cada vez que algo de
La Mágica o de Instrumentos se cambia o se borra en la nube, la base guarda cómo estaba antes: una versión
por hora, durante 60 días. Es la red para que un error de una página no se lleve el trabajo de nadie. Para
ver qué hay y devolver una versión, en el SQL Editor:

```sql
select id, clave, guardada, borrada from public.versiones where dueno = 'correo@fias.org.ec' order by guardada desc;
select public.recuperar_version(123);  -- el id de la que se quiere
```

La persona tiene que tener la herramienta cerrada mientras tanto, y abrirla después.

## Bienes: `09_bienes.sql`

Las tablas de la plataforma de bienes (`bienes/`): la copia de la matriz, qué áreas lleva cada
administradora (`ac_areas`; puede llevar varias) y lo que se registra en el formulario
(`bienes_nuevos`). Se corre **después de 01**, y antes de volver a correr `02`, que ya prueba
también estas reglas. La copia de la matriz la escribe el robot cada mañana
(`scripts/copiar_bienes.py`) si existe el secreto `BIENES_URL`: el Excel sigue mandando.
