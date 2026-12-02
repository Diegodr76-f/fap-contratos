# Plan CLM 2027: registrar subiendo el PDF, y una base de datos de verdad

Escrito el 2 de diciembre de 2026. Es el plan para que en 2027:

1. **Tú registres cada contrato subiendo el PDF firmado** (y sus anexos), en vez de tipearlo en el
   Excel mirando el PDF en pantalla compartida. La página lee el documento, llena los datos, tú los
   corroboras y guardas. Es la página que se ve en el video del prototipo.
2. **Las administradoras entren con su cuenta Microsoft del FIAS**, elijan el año (2027 o 2026) y vean
   sus contratos: qué tipo de contrato es, cómo se paga y qué obligaciones tienen, con su fecha.
3. **Los datos dejen de vivir en el Excel y en el navegador** y pasen a una base de datos.

Costo: **USD 0**. Nada de esto necesita a TICS ni un servidor del FIAS.

---

## Las cinco piezas, en palabras simples

| Pieza | Qué es | Quién la usa | ¿Existe? |
|---|---|---|---|
| **Página de registro** | Una página dentro de claude.ai, como «Resumen Proceso a Firmar». Lee el PDF con tu propia cuenta de Claude (por eso no cuesta) y te muestra los datos para que los corrobores. | Solo tú | No: es el paso 4 |
| **Base de datos** (Supabase, plan gratis) | Un «Excel en internet» con reglas: quién puede leer qué, quién puede escribir, y registro de quién cambió qué. | El CLM y la página de registro | No: es el paso 6 |
| **CLM** | La misma herramienta de hoy, en GitHub. Cambia de dónde lee: de la base en vez del Excel. | Las administradoras, la UO y tú | Sí |
| **Robot** | El proceso automático que hoy corre cada mañana y publica el Excel. Seguirá corriendo: copia, respaldo y mantenimiento. | Nadie: corre solo | Sí |
| **Inicio de sesión Microsoft** (tu app «CLM FAP» en Entra) | Lo que hace que cada persona entre con su cuenta del FIAS. Como tú creaste la app, tú mismo la configuras. | Todos | Sí: ya funciona en Bienes |

---

## Cómo está ordenado el plan

Tres fases. Cada una deja algo que **funciona solo**, aunque las siguientes se atrasen. Y la herramienta
de hoy **no se apaga** hasta que la nueva esté probada.

| Fase | Cuándo | Qué cambia para ti | Qué cambia para las ACs |
|---|---|---|---|
| **1. Dejar de tipear** | Diciembre | Registras subiendo el PDF; la página te da la fila lista para pegar en la hoja 2027 | Ven 2027 y 2026 por separado en el CLM de siempre |
| **2. La base de datos** | Enero y febrero | Nada todavía: sigues pegando en el Excel | 2 o 3 ACs prueban el CLM nuevo con su cuenta Microsoft |
| **3. El cambio** | Marzo | Guardas directo en la base; el Excel pasa a ser una descarga | Todas entran con Microsoft y ven sus obligaciones |

---

## Fase 1 · Diciembre: dejar de tipear

En esta fase no cambia la base de datos: el Excel sigue siendo la fuente. Lo que cambia es que ya no tipeas.

### Paso 1 · Crear la hoja «2027» en el Excel maestro

- **Qué haces tú** (10 min):
  1. Duplicas la hoja «2026».
  2. Le pones de nombre exactamente `2027`.
  3. Borras todas las filas de contratos y dejas solo las filas de encabezado (1 y 2).
  4. No cambias el nombre de ninguna columna.
- **Por qué:** el robot encuentra cada columna por su nombre. Si «Monto (incluido IVA)» se llama igual en las
  dos hojas, el robot lee las dos sin que nadie le explique nada.
- **Cómo sabemos que quedó bien:** al día siguiente, el CLM sigue mostrando los contratos de 2026 como siempre.

### Paso 2 · Que el robot lea las dos hojas

- **Qué hago yo:** hoy el robot tiene dos cosas que impedirían ver 2027:
  - Lee **solo** la hoja que se llama «2026».
  - **Se detiene si lee menos de 10 contratos.** Lo hace para no publicar una base dañada, pero una hoja 2027 recién
    nacida tiene 0, 1, 2 contratos…

  Lo cambio para que lea toda hoja cuyo nombre sea un año, marque cada contrato con su año, y aplique el
  freno de 10 al total y no a cada hoja.
- **Qué haces tú:** nada; revisas que el CLM siga igual.
- **Cómo sabemos que quedó bien:** una prueba automática comprueba que, con solo la hoja 2026, el robot publica
  exactamente lo mismo que antes. Con una fila de prueba en la hoja 2027, aparece en el CLM al día siguiente.

### Paso 3 · Las pestañas «2027 | 2026» en el CLM de siempre

- **Qué hago yo:** arriba en el CLM, dos pestañas, como las hojas del Excel:
  - **2027** se abre por defecto desde el 1 de enero.
  - **2026** muestra un contador «9 por cerrar», para que las terminaciones y calificaciones pendientes no se pierdan.
- **Qué haces tú:** mirarlo y decir si se entiende.
- **Cómo sabemos que quedó bien:** cada contrato aparece en la pestaña de su hoja, y la cifra «por cerrar» coincide
  con las alertas de 2026.

### Paso 4 · La página de registro

Es la pieza del video.

- **Cómo funciona:**
  1. Arrastras el contrato firmado y sus anexos desde tu carpeta de OneDrive.
  2. Claude los lee y llena número, objeto, proveedor, RUC, área, monto, fechas, administradora, tipo de contrato y
     forma de pago. También saca las obligaciones del contrato y de los anexos, con su plazo.
  3. Al tocar un dato, el PDF se va a la frase exacta de donde salió. Así corroboras sin buscar.
  4. Lo que no consta o no cuadra queda en ámbar y lo escribes tú. Por ejemplo, una fecha de inicio que depende
     del acta de inicio. La página nunca adivina.
  5. Al final, dos botones:
     - **«Copiar fila para la hoja 2027»:** pegas en el Excel y queda la fila completa, en el orden de las columnas.
     - **«Descargar ficha»:** un archivo pequeño con todo lo leído, incluidas las obligaciones. Lo guardas en la
       misma carpeta del contrato en OneDrive. En la fase 2 se importa a la base, para no leer dos veces.
- **Qué hago yo:** la página, usando los nombres del catálogo de variables. Los datos nuevos (tipo de instrumento,
  forma de pago, obligaciones) se agregan antes a `generador/variables_fap.json`, como manda la regla del repositorio.
- **Qué haces tú:** probarla con **3 contratos de 2026 que conozcas bien** y comparar con lo que ya está en el Excel.
  No es validar todo para siempre: es ver con tus propios ojos cuánto acierta antes de confiar en ella.
- **Cómo sabemos que quedó bien:** en los 3 contratos, todo dato marcado en verde coincide con el Excel.

### Paso 5 · Una prueba técnica corta: ¿la página puede guardar directo en la base?

- **Qué hago yo:** las páginas de claude.ai tienen límites sobre a qué sitios pueden conectarse. Antes de diseñar
  la fase 2 pruebo con una página mínima si puede escribir en Supabase.
  - **Si puede:** en la fase 3, «Guardar» escribe directo en la base.
  - **Si no puede:** «Guardar» abre el CLM con los datos ya puestos y tú confirmas ahí con un clic. Funciona
    igual; es un paso más.
- **Qué haces tú:** nada.

**Al terminar la fase 1:** desde el primer contrato de enero lo registras subiendo el PDF, y las ACs ven 2027
en el CLM al día siguiente. Si todo lo demás se atrasa, esto ya queda funcionando.

---

## Fase 2 · Enero y febrero: la base de datos, en paralelo

Se construye mientras todo lo de la fase 1 sigue funcionando. Tú sigues pegando en el Excel; nadie depende
todavía de la base.

### Paso 6 · Crear la base (Supabase, plan gratis)

- **Qué haces tú** (15 min, con una guía paso a paso que escribo):
  1. Creas la cuenta en supabase.com **con tu correo del FIAS**, no con uno personal. Si mañana otra persona
     tiene que hacerse cargo, la cuenta es de la institución.
  2. Creas un proyecto en la región **São Paulo**, la más cercana.
- **Lo que hay que saber del plan gratis:**
  - Se pausa si nadie entra en 7 días: el robot entra cada mañana y lo mantiene despierto.
  - No guarda respaldos solo: el robot guarda una copia cifrada cada noche, como hoy hace con los contratos.
  - Tiene 500 MB, que alcanza para muchos años: los PDF **no** van a la base, se quedan en tu OneDrive y la base
    solo guarda el enlace.

### Paso 7 · Conectar el inicio de sesión Microsoft

- **Qué haces tú** (15 min, con guía):
  1. En Entra, en tu app «CLM FAP», agregas la dirección de retorno que te da Supabase.
  2. Creas un «secreto»: una clave que Supabase usa para hablar con Microsoft.
  3. En Supabase activas «Microsoft», **limitado a cuentas del FIAS**: nadie de afuera puede entrar.
- **Ojo con una fecha:** ese secreto vence, como máximo, a los 24 meses. El día que lo creas, anotamos el
  vencimiento y dejo un aviso. Si vence sin renovarse, nadie puede entrar.
- **Cómo sabemos que quedó bien:** entras tú, entra una AC de prueba, y una cuenta que no es del FIAS es rechazada.

### Paso 8 · Las tablas y sus reglas

- **Qué hago yo:** las tablas, que son como hojas del Excel pero cada una con una sola cosa:

| Tabla | Una fila es… |
|---|---|
| `contratos` | un contrato, con su año (2026 o 2027) |
| `documentos` | el contrato o un anexo, con su enlace de OneDrive |
| `obligaciones` | una obligación, con su cláusula, el texto exacto, su plazo y si ya se cumplió |
| `personas` | un correo del FIAS y su papel: coordinación, administradora o unidad operativa |
| `bitacora` | quién cambió qué y cuándo |

  Las reglas viven en la base, no en la página: solo coordinación registra contratos, y cada AC marca solo
  sus obligaciones. Una prueba automática intenta romperlas en cada cambio (entrar sin sesión, entrar como otra
  AC) y avisa si lo logra.
- **Qué decides tú:** ¿cada AC ve **todos** los contratos, como hoy, o **solo los suyos**? Las dos opciones
  cuestan lo mismo.

### Paso 9 · Pasar 2026 y 2027 a la base

- **Qué hago yo:** un script que copia una sola vez las dos hojas del Excel a la base, y otro que importa las
  fichas descargadas en el paso 4.
  - **2026 no se vuelve a leer:** esos contratos solo se cierran.
  - **2027 llega con su ficha y sus obligaciones.**
- **Qué haces tú:** arrastrar las fichas de los contratos de 2027 a una pantalla de importación, todas a la vez.
- **Cómo sabemos que quedó bien:** el número de contratos y la suma de montos por año coinciden con el Excel.

### Paso 10 · El robot copia el Excel a la base cada noche

- **Por qué:** mientras tú sigas pegando en el Excel (hasta marzo), la base tiene que enterarse sola. Así nadie
  escribe dos veces.
- **Qué hago yo:** sumar esto al robot, junto con el respaldo cifrado y la visita diaria que mantiene despierta la base.

### Paso 11 · El CLM nuevo, con 2 o 3 administradoras de prueba

- **Qué hago yo:** el CLM lee de la base en vez del Excel:
  - **Inicio:** entrar con Microsoft y elegir el año.
  - **Cada contrato:** su ficha (tipo, monto, vigencia, forma de pago) y sus obligaciones.
  - **«Este mes»:** lo que toca en todos sus contratos. Las fechas se calculan solas a partir del inicio y del
    plazo de cada obligación. Por ejemplo, «cada mes, hasta el día 5».
  - **Pagos:** aparecen solo como recordatorio de la obligación. El pago se sigue haciendo en el sistema contable;
    el CLM no lo reemplaza.
- **Qué haces tú:** elegir 2 o 3 ACs que lo prueben durante febrero. El CLM de siempre sigue funcionando al lado.
- **Cómo sabemos que quedó bien:** esas ACs encuentran sus contratos y sus obligaciones sin ayuda.

### Paso 12 · La página de registro guarda en la base

- **Qué hago yo:** el botón «Guardar», por el camino que haya salido de la prueba del paso 5.
- **Qué haces tú:** registrar los contratos de febrero por los dos caminos (Excel y base) y comparar que digan lo
  mismo.

---

## Fase 3 · Marzo: el cambio

### Paso 13 · Dejas de escribir en el Excel

- La página de registro guarda solo en la base, y el robot deja de copiar el Excel.
- El Excel no desaparece: el CLM tiene un botón **«Descargar Excel»** con todo, para quien lo necesite (informes,
  la UO).

### Paso 14 · Todas las administradoras pasan al CLM nuevo

- Lo que hoy el CLM guarda en el navegador de cada persona pasa a la base: terminaciones, notas, renovaciones
  abiertas. Desde ahí, cambiar de computadora o borrar el navegador ya no pierde nada.

### Paso 15 · Se retira el CLM viejo

- Queda un mes como respaldo, de solo lectura, y después se quita.

---

## Después (no tiene fecha todavía)

- **La Mágica:** sus expedientes en curso también viven en el navegador. Pasarlos a la base es el mismo
  trabajo, pero más grande. Va cuando el CLM esté estable.

---

## Si algo sale mal

| Si… | Entonces… |
|---|---|
| La página de registro lee mal un tipo de contrato | Ese dato queda en ámbar y lo escribes tú; no se guarda nada sin tu confirmación |
| Supabase deja de ser gratis o falla | El Excel sigue al día hasta marzo, y después el robot puede volver a publicarlo desde el respaldo de cada noche |
| Vence el secreto de Microsoft | Nadie puede entrar hasta renovarlo (5 min en Entra); por eso queda el aviso del paso 7 |
| Te vas de vacaciones y nadie entra | El robot visita la base cada mañana y no se pausa |
| Un día no estás | La cuenta de Supabase es del correo del FIAS y las guías están en este repositorio |

## Resumen de lo que haces tú

| Paso | Qué | Tiempo aproximado |
|---|---|---|
| 1 | Crear la hoja 2027 | 10 min |
| 4 | Probar la página con 3 contratos de 2026 | 30 min |
| 6 | Crear la cuenta y el proyecto de Supabase | 15 min |
| 7 | Configurar tu app «CLM FAP» en Entra | 15 min |
| 8 | Decidir si cada AC ve todo o solo lo suyo | una decisión |
| 9 | Arrastrar las fichas de 2027 | 5 min |
| 11 | Elegir 2 o 3 ACs de prueba | una decisión |
| 12 | Registrar febrero por los dos caminos | lo de siempre |

Todo lo demás (robot, pestañas, página de registro, tablas, reglas, CLM nuevo, guías) lo hago yo.
