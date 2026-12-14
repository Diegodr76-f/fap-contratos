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

## Bienes: `09_bienes.sql`

Las tablas de la plataforma de bienes (`bienes/`): la copia de la matriz, qué áreas lleva cada
administradora (`ac_areas`; puede llevar varias) y lo que se registra en el formulario
(`bienes_nuevos`). Se corre **después de 01**, y antes de volver a correr `02`, que ya prueba
también estas reglas. La copia de la matriz la escribe el robot cada mañana
(`scripts/copiar_bienes.py`) si existe el secreto `BIENES_URL`: el Excel sigue mandando.
