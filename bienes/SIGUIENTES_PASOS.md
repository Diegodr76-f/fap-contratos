# Siguientes pasos

La plataforma de bienes ya trabaja con la base nueva (Supabase), la misma del CLM. La matriz
**sigue siendo el Excel** de la administradora de bienes: el robot la copia a la base cada
mañana. Lo que hay hoy:

- Cada AC entra con su cuenta del FIAS y ve **los bienes de sus áreas** (puede llevar varias).
- Como en el CLM, las áreas de cada AC salen de sus contratos: nadie las asigna. La Unidad
  Operativa ve todo, revisa lo registrado y, si hace falta, suma un área extra en «Accesos».
- Registrar un bien lo deja en la base y, por el Worker, el flujo de siempre lo escribe en la
  matriz y le avisa a la administradora de bienes.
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
3. **El aviso a la administradora.** En Power Automate, regenerar la dirección del flujo de
   bienes (la vieja estuvo publicada en la página) y guardarla en Cloudflare → el Worker →
   Settings → Variables and secrets como `FLUJO_BIENES`.
4. **Quién ve qué.** Nada que hacer: sale de los contratos, como en el CLM. Solo revisar en
   «Accesos» si avisa de algún área de contrato sin sigla.

Después de eso, el circuito completo funciona: la AC registra → la fila entra al Excel → a la
administradora le llega el correo → lo revisa en «Revisión» y, si falta algo, la AC lo ve en
«Lo que registré».

## Después

- Llevarla dentro del CLM, como el Calificador y La Mágica.
- Bajar el ruido de las alertas: con la matriz de diciembre de 2026, 1.932 de 1.967 bienes
  salen «con algo pendiente», casi todo por fotos y actas que no tienen enlace.
