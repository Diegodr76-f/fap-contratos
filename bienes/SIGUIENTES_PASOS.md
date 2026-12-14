# Siguientes pasos

La plataforma de bienes ya trabaja con la base nueva (Supabase), la misma del CLM. La matriz
**sigue siendo el Excel** de la administradora de bienes: el robot la copia a la base cada
mañana. Lo que hay hoy:

- Cada AC entra con su cuenta del FIAS y ve **los bienes de sus áreas** (puede llevar varias).
- Como en el CLM, las áreas de cada AC salen de sus contratos: nadie las asigna. La Unidad
  Operativa ve todo, revisa lo registrado y, si hace falta, suma un área extra en «Accesos».
- Registrar un bien lo deja en la base y le avisa por correo a la administradora de bienes. La fila
  entra a la matriz cuando ella lo da por revisado en «Revisión».
- En La Mágica, el acta de entrega de un bien trae el botón **«Registrar en Bienes»**: el
  formulario llega lleno con lo comprado, una unidad por registro.

Ya no hace falta el permiso de IT (`PARA_IT.md`) ni la lista «Accesos» de SharePoint: la sesión
es la de Supabase y las áreas salen de los contratos (`area_siglas`).

## Para encenderla (una vez)

1. **Base.** Supabase → SQL Editor: pegar y correr `supabase/09_bienes.sql`, y después
   `supabase/02_prueba_de_reglas.sql`, que tiene que terminar en «TODAS LAS REGLAS FUNCIONAN».
2. **La copia diaria de la matriz.** En OneDrive o SharePoint, «Compartir» la matriz con un
   enlace de solo lectura, y guardarlo en GitHub → Settings → Secrets and variables → Actions
   como `BIENES_URL`. El robot de cada mañana la copia sola desde ese día (para no esperar:
   Actions → «Actualizar datos del CRM» → Run workflow).
3. **Los dos flujos de Power Automate** (los dos con disparador «Cuando se recibe una solicitud HTTP»;
   cada dirección es un secreto del Worker en Cloudflare → Settings → Variables and secrets, y la
   vieja, que estuvo publicada en la página, queda descartada):
   - **Aviso** (`FLUJO_BIENES`): llega cuando la AC registra. Solo manda el correo a la administradora
     de bienes (ctapia@fias.org.ec) con `codigo`, `descripcion`, `valor`, `_usuario` y `_area`. No toca el Excel.
   - **A la matriz** (`FLUJO_BIENES_MATRIZ`): llega cuando ella da el bien por **revisado**. Agrega la fila
     a la hoja que dice `_hoja` (columnas como en `CONECTAR.md`, parte 2). Antes de agregar, que busque el
     `CODIGO` en esa hoja: si ya está, que no repita la fila (Cata puede apretar dos veces si el flujo tardó).
     Si falla, la página no marca el bien como revisado y se puede reintentar.
     **Que caiga en su área.** «Agregar una fila» solo sabe ponerla al final. Después de la Condición, una
     acción **Excel Online (Business) → Ejecutar script** sobre el mismo archivo, con el script
     `bienes/acomodar_en_su_area.ts` (en Excel para la web: Automatizar → Nuevo script, pegarlo y guardarlo
     como «Acomodar bien en su área»). Parámetros: `hoja` ← `_hoja`, `codigo` ← `codigo`, `sigla` ← `_sigla`,
     `area` ← `_area`. Lleva la fila debajo del último bien de su área, pone el número (A) y el nombre del
     área (B) y corre en uno los números de abajo; si el área no tiene bienes en esa hoja, la deja al final.
     En la Respuesta 200, «Configurar ejecución posterior»: después del script, **Es correcto** y **Ha
     fallado** — si no se pudo acomodar, la fila ya está en el Excel (al final) y la aprobación vale.
     **Aviso a la AC.** Después del script, «Office 365 Outlook → Enviar un correo electrónico (V2)» a
     `_registradoPor` (el correo de quien lo registró): «Tu bien `codigo` — `descripcion` ya está en la matriz».
4. **Quién ve qué.** Nada que hacer: sale de los contratos, como en el CLM. Solo revisar en
   «Accesos» si avisa de algún área de contrato sin sigla.
   - **Corrección** (`FLUJO_BIENES_CORRECCION`, un tercer flujo, solo correo): llega cuando ella pide que
     la AC corrija algo. Manda un correo a `_registradoPor` con `codigo`, `descripcion` y `nota` («Cata te pidió
     corregir…»). Si falla, la corrección igual queda en «Lo que registré».

Después de eso, el circuito completo funciona: la AC registra → a la administradora le llega
el correo → lo revisa en «Revisión»: si está bien, la fila entra al Excel; si falta algo, la AC lo ve
en «Lo que registré».

## Después

- Llevarla dentro del CLM, como el Calificador y La Mágica.
- Bajar el ruido de las alertas: con la matriz de diciembre de 2026, 1.932 de 1.967 bienes
  salen «con algo pendiente», casi todo por fotos y actas que no tienen enlace.
