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
3. **El único flujo de Power Automate** (`FLUJO_BIENES_MATRIZ`): escribe en el Excel el bien que la
   administradora da por **revisado**. Tres pasos, y ninguno depende de las tablas del Excel:
   1. **Cuando se recibe una solicitud HTTP** (el que ya existe: su dirección es el secreto del Worker).
   2. **Excel Online (Business) → Ejecutar script**: el archivo de la matriz y el script «Agregar bien»
      (`bienes/agregar_bien.ts`; en Excel para la web: Automatizar → Nuevo script, pegarlo y guardarlo, con
      la misma cuenta del flujo). En `bien` va, como **expresión**: `string(triggerBody())`.
   3. **Respuesta**, código 200. Sin tocar «Configurar ejecución posterior»: si el script falla no debe
      contestar 200, y así la página no marca el bien como revisado y se puede reintentar.

   El script busca las columnas por su título, pone la fila debajo del último bien de su área con su número y
   su nombre, escribe las fórmulas de depreciación y corre los números de abajo. Si el código ya está, no lo
   repite. Deja en blanco el código QR y los cortes de diciembre. **Mover o añadir una columna no rompe nada**;
   cambiarle el título a una, sí: hay que corregir `COLUMNAS` en el script.
4. **Los correos** los manda el Worker (`/api/correo/bien` en `worker.js`), sin flujo: bien nuevo o corregido →
   la administradora; corrección pedida o bien aprobado → la AC que lo registró. Una vez, en Cloudflare:
   - **Compute → Email Service → Email Sending → Onboard Domain** → `fapcontratos.org` → Done.
   - **Compute → Email Service → Email Routing → Destination Addresses**: escribir ctapia@fias.org.ec; a ella le
     llega un correo y aprieta «Verify email address». Gratis solo se les puede escribir a direcciones
     verificadas así (hasta 200): lo mismo con cada AC que deba recibirlos, o el plan de pago. Sin eso no pasa
     nada: la AC lo ve en «Lo que registré».
5. **Quién ve qué.** Nada que hacer: sale de los contratos, como en el CLM. Solo revisar en
   «Accesos» si avisa de algún área de contrato sin sigla.

Después de eso, el circuito completo funciona: la AC registra → a la administradora le llega
el correo → lo revisa en «Revisión»: si está bien, la fila entra al Excel; si falta algo, la AC lo ve
en «Lo que registré».

## Después

- Llevarla dentro del CLM, como el Calificador y La Mágica.
- Bajar el ruido de las alertas: con la matriz de diciembre de 2026, 1.932 de 1.967 bienes
  salen «con algo pendiente», casi todo por fotos y actas que no tienen enlace.
