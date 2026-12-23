# FAP Contratos — FIAS

Herramientas internas del Fondo de Áreas Protegidas (FAP / FIAS) para la gestión del ciclo de vida de contratos.

## Calificador de Ofertas — evaluación de procesos de selección

**`/calificacion/index.html`** es la herramienta para calcular y ordenar las ofertas de los
**procesos de selección por convocatoria** (los que generan las *bases de concurso*). Nace para
resolver el problema de que la calificación es difícil de aplicar a mano. Es una página HTML
autónoma (sin backend ni librerías externas) y cubre los **dos esquemas** que usa el FAP:

| Esquema | Para qué procesos | Cómo califica |
|---------|-------------------|---------------|
| **Por puntos** | Consultorías y servicios | Criterios técnicos ponderados (p. ej. Perfil 35 + Oferta técnica 45) **+** oferta económica **inverso-proporcional** (20). Solo pasan a la económica quienes superan el **umbral técnico**. Gana el mayor puntaje total (sobre 100). |
| **Cumple / No cumple** | Bienes y servicios con postcalificación | Requisitos legales y técnicos **habilitantes** (todos deben cumplir). Entre quienes cumplen, se adjudica al **menor precio**. |

**Qué hace:**

- Matriz de evaluación **editable** (criterios, puntos, requisitos y umbral) — sirve para *distintos*
  procesos de adquisiciones y consultorías, no solo para un caso.
- Ingreso de varios oferentes con su precio y el puntaje consolidado de la Comisión por criterio.
- Cálculo automático: puntaje técnico, aplicación del umbral, puntaje económico inverso-proporcional,
  total, **orden de prelación** y **oferta recomendada** para adjudicación.
- **Acta de adjudicación** con el formato oficial de la Comisión (Acta N.º, Datos del proceso,
  quórum, orden del día, PRIMERO–QUINTO, cierre y firmas por rol). Se puede **imprimir/guardar en PDF**
  (la vista se adapta al esquema: puntajes o Cumple/No cumple, con desglose de IVA) o **descargar en Word**
  (botón *Acta Word*), que rellena la plantilla correcta con el mismo motor docxtemplater que usa La Mágica.
  Según el esquema, el botón elige automáticamente la plantilla:
  `plantillas/Acta_de_adjudicacion.docx` (Cumple/No cumple · comparación de precios, la plantilla oficial
  del equipo) o `plantillas/Acta_de_adjudicacion_puntos.docx` (consultorías por puntos, con tablas de
  puntaje técnico y económico). Las dos plantillas usan bucles: el quórum se adapta a los miembros
  agregados en la herramienta (`{#items}{miembros}`) y las tablas técnica y económica generan una fila
  o bloque por oferente (Word no permite columnas dinámicas). Presupuesto y monto adjudicado se expresan
  también en letras. La lista completa de tags para editar las plantillas está en
  `calificacion/plantillas/TAGS.md`.
- Exportación **CSV** de resultados, guardar/abrir el proceso en **JSON**, y persistencia local.
- **Sección de calificación para las bases**: genera el texto normalizado (idéntico a la matriz)
  para pegarlo en la sección de criterios de calificación de las bases — así las *bases* y la
  *herramienta* siempre dicen lo mismo.

Trae dos ejemplos precargados con casos reales: **Consultoría de Delitos Ambientales** (por puntos,
35/45/20, umbral 75) y **Adquisición de motor fuera de borda PN Machalilla** (Cumple/No cumple, menor
precio). Está integrada dentro del CLM (menú *Herramientas integradas → Calificador de ofertas*).

## Plantillas de bases de concurso

**`/bases/`** contiene dos **plantillas estándar de bases** en Word, actualizadas y con la sección de
calificación redactada de forma clara y sin ambigüedad (coincide exactamente con el Calificador):

- `Plantilla_Bases_Consultoria_por_puntos_FAP-FIAS.docx` — consultorías (calificación por puntos).
- `Plantilla_Bases_Bienes_Servicios_CumpleNoCumple_FAP-FIAS.docx` — bienes/servicios (Cumple/No cumple + menor precio).

Se reutilizan reemplazando los campos entre `[CORCHETES]`. La sección de criterios de calificación de
cada plantilla puede regenerarse desde el Calificador de Ofertas para mantener la coherencia.

## CLM — Contract Lifecycle Management (aplicación unificada)

**`/clm/index.html`** es la plataforma única y funcional que reúne todo el ciclo de vida
del contrato en una sola aplicación, siguiendo el modelo estándar de un CLM
(intake → elaboración → firma → ejecución → obligaciones → renovación → analítica).
Lee la misma base viva del CRM (`crm/contratos_export.json`) y usa las mismas
plantillas Word reales (`crm/plantillas/`).

**Módulos:**

| Módulo | Qué hace |
|--------|----------|
| **Panel** | KPIs en vivo, estado del portafolio, vencimientos a 12 meses, valor por categoría, alertas urgentes y actividad reciente |
| **Etapas** | Kanban del ciclo completo: Solicitud → En ejecución → Por vencer → Vencido → Terminado (antes se llamaba *Pipeline*) |
| **Contratos** | Repositorio central con búsqueda global (también por n.º de carpeta y código del proceso), filtros por estado/categoría, listado y tarjetas; detalle con stepper de 5 fases, bloque **Expediente** y línea de tiempo |
| **Proveedores** | El pool de proveedores: cada uno con sus contratos (activos y cerrados), monto contratado, áreas, categorías, AC, última calificación con semáforo y lo que falta calificar. Filtros (con contratos activos, por calificar, observados, no elegibles), búsqueda, CSV y una ficha por proveedor con el promedio por indicador y la historia de calificaciones |
| **Solicitudes** | Intake precontractual: la regla oficial (garantías o plazo > 30 días → contrato) decide la vía y enruta a La Mágica o a la Unidad Operativa. «Iniciar en La Mágica» abre el expediente con lo ya capturado |
| **Alertas** | Motor de reglas: vencidos, ventana de renovación (≤90 d), envíos pendientes a la UO, proveedores sin calificar (solo lo terminado o cerrado desde 2026), contratos sin carpeta de elaboración |
| **Reportes** | Analítica por categoría/área/AC + exportación CSV del portafolio |
| **Mapa de áreas** | Mapa del Ecuador con las áreas protegidas que tienen contratos: cada círculo es un área, su tamaño el monto (o el n.º de contratos) y su color el estado más urgente; al tocar una se listan sus contratos y montos, con salida a CSV |
| **Bitácora** | Registro de auditoría de cada acción (autor, fecha, contrato) |
| **La Mágica / CRM clásico** | Las herramientas originales embebidas, completas y funcionales |

**Acciones del ciclo de vida** (desde el detalle del contrato, con las plantillas
oficiales): modificación con reglas 25 % (adenda) / 50 % (bloqueo) e informe
FAP-2026-11; terminación con causal y acta FAP-2026-12; calificación de proveedor
FO-AD-ABC-017 (13 criterios, 40/30/5/25) con CSV para el banco de calificaciones
(ver *El pool de proveedores*, más abajo);
y envío a la Unidad Operativa por el mismo flujo de Power Automate
(`FLOW_DOCS_URL`) que usan La Mágica y el CRM.

El **Mapa de áreas** es autónomo como el resto del CLM: la silueta del país es un
trazado SVG incrustado (Natural Earth, dominio público) y las coordenadas de las
45 áreas protegidas viven en una tabla fija dentro del propio archivo, así que no
llama a ningún servicio de mapas —funciona igual en redes que bloquean CDNs y sin
internet—. La procedencia de cada coordenada, las variantes de nombre que el CLM
unifica y cómo agregar un área están en **[`clm/MAPA_AREAS.md`](clm/MAPA_AREAS.md)**.

**Roles de ingreso:** Administradora (AC), Área protegida o Unidad Operativa
(portafolio completo). El estado propio del CLM (solicitudes, terminaciones,
calificaciones, bitácora) se guarda en el navegador (`localStorage`).

### Pensado para la AC en territorio

Quien usa el CLM son veinte administradoras contadoras, muchas en el área protegida, con señal
floja, a veces desde el celular, y sin tiempo para aprender una herramienta. La regla de diseño es
**rápido, fácil e intuitivo**, y en concreto:

- **Carga aunque la señal sea mala.** La fuente y las librerías de Word no frenan la primera
  pantalla; mientras baja la base se ve «Cargando los contratos…» en vez de una página en blanco; y
  si la descarga no termina en 20 s se entra con la copia embebida, diciéndolo.
- **La base dice de cuándo es.** El robot anota la hora en que corrió (`generado`, fuera del
  cifrado) y la píldora de arriba dice «actualizada hoy 06:31». Si tiene dos días o más, se pone en
  ámbar y dice «Base sin actualizar»: vencimientos calculados con una base vieja no se presentan
  como vivos.
- **Funciona en el celular.** El menú es una sola fila que se desliza, el buscador va a lo ancho, el
  repositorio arranca en tarjetas y los formularios pasan a una columna.
- **Se busca como se habla.** Sin tildes y con varias palabras en cualquier orden: «condor limpieza»
  encuentra la limpieza de El Cóndor. Enter abre el primer resultado. El mismo criterio en el
  buscador de arriba y en el del repositorio.
- **Entrar es un clic.** El CLM recuerda quién entró la última vez en ese navegador.
- **Lo urgente primero.** En el panel, «Requiere atención» va antes que los gráficos.
- **Nada se pierde ni se manda dos veces.** Un clic fuera del formulario (o Escape) pregunta antes
  de botar lo escrito; los botones que generan un Word o suben archivos se apagan mientras trabajan;
  si el navegador no deja guardar, se avisa en pantalla.
- **Los errores tienen vuelta atrás.** Una terminación hecha por error se puede reabrir (mientras
  no se haya calificado al proveedor).
- **Los enlaces no mienten.** El enlace de un contrato lleva su número (`#/detalle/FIAS-FAP-2026-089`),
  no su posición en la lista, que cambia cada mañana: un enlace enviado por correo abre siempre ese
  contrato, también después de entrar.

### El pool de proveedores

El menú **Proveedores** reúne lo que antes había que buscar contrato por contrato: con quién se
trabaja, por cuánto, en qué áreas y con qué resultado. Cada proveedor tiene su **ficha**, con su
propio enlace (`#/proveedor/servitec`), y el buscador de arriba también encuentra proveedores.

- **Se agrupa por el nombre del Excel, con cuidado.** La base no trae RUC, así que el proveedor es
  su nombre. Las mayúsculas, las tildes, los puntos y la forma societaria al final («S.A.», «Cía.
  Ltda.», «S.A.S.») no separan a un proveedor; dos nombres distintos sí, aunque se parezcan: unir
  por parecido sería adivinar, y pegarle a uno la calificación de otro es peor que tenerlos
  separados. La ficha muestra las otras formas en que está escrito en el Excel.
- **La alerta de calificar pide solo lo que toca.** Solo los contratos terminados o cerrados **desde
  el 1 de enero de 2026**; lo anterior aparece en el pool como «sin calificar», pero no alerta. La
  AC recibe una alerta por cada contrato suyo, y la Unidad Operativa, que ve el portafolio entero,
  **una sola** que abre el pool filtrado en «Por calificar».
- **El historial pesa en la siguiente decisión.** Si la última calificación del proveedor es menor a
  70 (no elegible), el detalle de sus contratos vivos lo dice en rojo y «Renovar en La Mágica» pide
  confirmación antes de abrir la renovación; entre 70 y 79,99 («Aceptable – Observado») el aviso es
  ámbar. No se bloquea: la decisión es de la AC, pero no pasa sin que la vea.
- **Califica la AC del contrato, confirma, y la calificación llega sola al Excel.** Solo la AC
  del contrato, desde su entrada, ve «Calificar»; la Unidad Operativa y las áreas ven la
  calificación pero no la ponen. La AC revisa el resumen y pulsa **«Confirmar calificación»**: desde
  ahí no se cambia en el CLM (si hubo un error, la Unidad la corrige en el Excel). Al confirmar, un
  flujo de Power Automate agrega la fila a la tabla **«Registro de Calificaciones»** del Excel
  maestro, le manda un correo de confirmación a la AC y, si el proveedor no es elegible, avisa a la
  Unidad. El robot la publica cada mañana, cifrada y aparte (`crm/calificaciones_export.json`), con
  solo el número de contrato, la fecha, los puntajes y la observación, y desde entonces la alerta
  de ese contrato se apaga en todas las computadoras. Cómo se configura la tabla y el flujo, paso
  a paso: **[`plan/FLUJO_CALIFICACIONES.md`](plan/FLUJO_CALIFICACIONES.md)**.
  - Si hay que repetir una calificación (un error, o una prueba), la Unidad **borra su fila** en la
    tabla del Excel; cuando el robot publica, el contrato vuelve a quedar por calificar y la AC
    puede calificarlo de nuevo.
  - Sin señal no se pierde: queda «pendiente de envío» en ese navegador, la AC ve una alerta con
    «Reintentar» y el CLM la reintenta solo cada vez que se abre.
  - Si la hoja no existe, todo funciona como antes. Si el Registro no se pudo leer (sin señal),
    las alertas de calificar se pausan en vez de pedir lo que quizá ya se hizo, y el pool lo dice.
  - La hoja «Proveedores» del Excel no llega al CLM: lleva el RUC, que es información privada.
    Solo la lee el Generador de Instrumentos, y solo si existe su propia frase (abajo, en
    «Seguridad de los datos»).

### Del CLM a La Mágica sin volver a teclear

Lo que el CLM ya sabe no se escribe dos veces. Hay dos puertas:

- **«Iniciar en La Mágica»**, en una solicitud: La Mágica abre un expediente con el objeto, el área,
  bien o servicio, el presupuesto y el plazo que se capturaron en el CLM. La vía (comparación,
  selección directa o compra directa) la elige la AC. Si la solicitud pedía garantías, se le avisa
  que marque cuál: el CLM pregunta «¿garantías?» con un sí o un no, y La Mágica distingue anticipo y
  fiel cumplimiento — marcar una sería adivinar.
- **«Renovar en La Mágica»**, en el detalle de un contrato en ejecución: abre la renovación con el
  número, la fecha de suscripción, el vencimiento, el monto vigente (con adendas), el objeto y el
  proveedor ya puestos. Sube al primer lugar de las acciones cuando el contrato está por vencer, pero
  se ofrece siempre: la campaña 2027 prepara en septiembre los contratos que vencen el 31 de diciembre.
  Solo para servicios recurrentes firmados como «Nuevo». Recurrente es lo que deciden las fechas:
  dura más de 30 días y termina en diciembre o enero, o dura un año entero. Una consultoría o una
  adquisición nunca lo es, y el hospedaje de un taller de tres días tampoco.
- **«Proceso nuevo en La Mágica»**, en un contrato que ya es una renovación (el FIAS renueva una
  sola vez): el servicio continúa por un proceso administrativo nuevo. La AC elige en un cuadro si
  sigue **con el mismo proveedor** (selección directa por excepción) o va por **comparación de
  precios**, y La Mágica abre el expediente con el tipo de proceso, el objeto, el área, el nombre
  del proveedor y el día en que arranca el servicio. El presupuesto no viaja —el del año siguiente
  lo fija el PAG—: el monto vigente queda a la vista, de referencia.

**Cómo viajan los datos.** El CLM y La Mágica son del mismo sitio y comparten el almacenamiento del
navegador. El CLM deja los datos en un buzón (`fap_precarga`) con los nombres del catálogo
(`contratoNro`, `fechaContrato`, `fechaFin`, `montoTotal`, `objeto`, `proveedor`, `area`…) y abre La
Mágica con `#precarga=ren:FIAS-FAP-2026-089`, `#precarga=nue:FIAS-FAP-2026-007` o `#precarga=sol:<id>`. **La URL lleva solo el
identificador**, nunca los datos: una URL queda en el historial. La Mágica los pasa a sus campos,
vacía el buzón y limpia el enlace, así que recargar no vuelve a precargar.

**Pulsar dos veces no duplica.** Si ese expediente ya existe —o si la AC ya había empezado a mano
la renovación de ese mismo contrato—, La Mágica lo abre en vez de crear otro.

**El área se empareja con cuidado.** El nombre del CLM se compara con las áreas de la Hoja de Datos
de la AC: igual, después por su nombre propio («RPF Chimborazo» es «Reserva de Producción de Fauna
Chimborazo»), al final uno dentro del otro. Si salen dos candidatas no se elige: se le pide a la AC.
Un área equivocada pone siglas, firmantes y lugar equivocados en todos los documentos.

Nada de esto afloja la regla de siempre: lo que no se trajo se sigue exigiendo para cerrar el
momento. La AC ve arriba de la captura qué se trajo, con el mismo rótulo que el campo en pantalla.

### El expediente: del contrato a su carpeta

El número de contrato (`FIAS-FAP-2026-089`) se asigna **al final**, cuando la Unidad Operativa
ya elaboró el documento. La carpeta donde se elaboró está numerada por **orden de llegada** —la
1 es la primera que se elaboró—, así que su número no dice nada del contrato, ni del área, ni
del proveedor: solo dice *cuándo tocó*. Nada ata una cosa con la otra, y por eso revisar «el
mantenimiento de Chimborazo» era buscar el contrato en el CLM y después la carpeta a ojo, entre
las que se parecieran.

Esa correspondencia no se puede deducir: solo la sabe quien elaboró los contratos. Así que se
escribe en **columnas de la hoja `2026` del Excel maestro**:

| Columna | Qué lleva |
|---|---|
| `Numero de carpeta interna` | El número de la carpeta del expediente (`47`) |
| `CodigoProceso` | El código del expediente de la AC que arma La Mágica (`RPFCH-2026-007`) — opcional, todavía no existe |

Las dos son opcionales y el robot no se rompe si no están (lee con el mismo `col()`/`val()`
tolerante que usa para la liquidación). Tampoco hay que llenarlas de una sentada: cada vez que se
busca una carpeta se escribe su número en esa fila, y esa búsqueda no se repite nunca más.

**Los 138 contratos de 2026 ya la tienen llena**, del 1 al 141 y sin repetidos, así que el
histórico entero quedó conectado de entrada.

Con eso, el CLM deja de ser un callejón sin salida:

- **Bloque «Expediente»** en el detalle del contrato, con los tres números que hasta ahora vivían
  en sistemas distintos —contrato, código del proceso y n.º de carpeta interna— en una sola fila.
  Los que faltan dicen *sin registrar*; no se esconden.
- **Búsqueda en las dos direcciones**: escribir `47` encuentra el contrato de esa carpeta, y
  escribir `Chimborazo` muestra su n.º de carpeta sin abrir el detalle. Ese es el camino que
  antes se hacía a ojo.
- **El número en el listado y en las tarjetas**, bajo el número de contrato.
- **Filtro «Sin carpeta» y una alerta agregada** —una sola, no una por contrato— para ir bajando
  lo que falta. Las dos son de la Unidad Operativa, que es quien tiene las carpetas, y solo
  aparecen cuando ya hay alguna carpeta registrada: antes de empezar serían un cartel permanente
  que no dice nada.

Cuando se toque esta parte del CLM:

```bash
npm install jsdom
node scripts/probar_clm.js
```

Carga el CLM en un DOM de mentira y lo maneja desde fuera. Cubre el bloque, la búsqueda, el
listado, el filtro, la alerta y —lo que más importa— que un portafolio **sin ninguna carpeta
registrada** se siga pintando exactamente igual que antes. También todo lo de
[Pensado para la AC en territorio](#pensado-para-la-ac-en-territorio): la búsqueda sin tildes, los
enlaces por número, el ingreso recordado, los formularios que no se pierden ni se envían dos veces,
el aviso cuando no se puede guardar, la antigüedad de la base y la terminación que se puede deshacer.

## Contratos 2027 — la pantalla de las administradoras

**`/renovaciones/index.html`** es donde cada administrador/a contador/a entra, elige su nombre y ve
**sus contratos vigentes desplegados**, cada uno con su monto del año (adendas incluidas), el
proveedor y la fecha en que arrancaría el contrato de 2027. Para cada contrato responde una sola
pregunta, la que corresponde:

- **Si se puede renovar** — porque el contrato de 2026 se firmó como nuevo: *¿renuevas con el mismo
  proveedor, cambias de proveedor, o el área ya no necesita el servicio?*
- **Si necesita proceso nuevo** — porque ya renovó y el cupo está agotado: *¿contratación directa
  con el mismo proveedor, o comparación de precios?* Al elegir comparación aparece en pantalla lo
  que exige esa vía: mínimo tres invitaciones y Comisión de Calificación.

Lee la **misma base cifrada** que el CRM y el CLM (`crm/contratos_export.json`, que el robot diario
regenera), con la misma frase de acceso, así que no hay una segunda lista que mantener. Las
decisiones se guardan solas en el navegador mientras trabaja —puede cerrar y volver— y salen por
dos vías: **descargando un CSV** que responde por correo, o **enviándose a Power Automate** si se
configura `FLOW_URL` en el archivo. Sin flujo configurado la pantalla funciona igual: el CSV no
depende de nada.

### Prioridad por fecha de arranque

La pantalla ordena los contratos por **cuándo arranca el servicio de 2027**, no por tipo de proceso,
porque esa es la fecha que decide cuánta retroactividad se acumula mientras el expediente espera:

| Grupo | Contratos | Qué significa |
|---|---:|---|
| **Arranca en enero** | 77 | El servicio empieza el 1 de enero: desde ese día hay retroactividad si el contrato no está firmado. Van primero. |
| **Arranca en febrero** | 50 | Empieza el 1 de febrero. Todavía alcanza a firmarse a tiempo si el expediente está listo en diciembre. |
| **Arranca más adelante** | 3 | El contrato vigente sigue unos meses más. Cola normal. |

Cada administradora ve **cuántos de los suyos** caen en cada grupo, con un aviso arriba si tiene
contratos de enero, y puede filtrar con un clic para trabajar solo ese bloque. Cada tarjeta lleva su
etiqueta de prioridad y la fecha exacta de arranque. Con el botón *Renovación o proceso nuevo* vuelve
a la agrupación anterior si la prefiere. La prioridad y la fecha de arranque salen también en el CSV
de respuestas (`prioridad`, `grupoArranque`, `arranca2027`).

## Plan de renovaciones 2027

**[`plan/PLAN_RENOVACIONES_2027.md`](plan/PLAN_RENOVACIONES_2027.md)** responde, contrato por
contrato, la pregunta que ordena el año: **¿se puede renovar, o hay que hacer un nuevo proceso
administrativo?** El FIAS permite renovar una sola vez, así que de los 128 contratos activos de
servicios recurrentes de áreas protegidas **39 se pueden renovar y 89 no**: esos salen por
contratación directa, con el criterio de proveedor calificado y recurrencia del servicio.
Contra el Sistema de Alertas actualizado el universo vigente es de **130 contratos activos de
servicios recurrentes: 41 renovables y 89 procesos nuevos**, USD 518 809. De esos, **129 son de
áreas protegidas** (40 renovables y 89 nuevos, USD 512 359) y uno es el contrato de comunicación
de la Unidad Operativa FAP, de nivel central, que nace con posibilidad de renovación.

La meta es el expediente, no la firma. **El PAG se aprueba en promedio hasta el 15 de enero**, y
sin PAG no se puede suscribir ni pedir una cotización en firme, porque es el PAG el que fija el
presupuesto de cada área. Por eso el plan separa los documentos que no necesitan el monto (bloque
1, septiembre a diciembre) de los que sí (bloque 2), reparte los 128 expedientes en 13 semanas con
un cupo de 10 —el orden no adelanta la firma, pero define el puesto en la fila del 15 de enero en
adelante— y trae ocho medidas para bajar el tiempo de revisión.

La simulación, calibrada contra los tiempos reales de 2026, estima cuándo saldría firmado cada
contrato: con el plan y 13 firmas semanales, la última firma pasa de junio a marzo y la
retroactividad mediana de 80 a 42 días.

Las administradoras responden por **Microsoft Forms**, con un enlace por contrato que ya lleva el
número, el área y el detalle rellenados: las respuestas caen solas en un Excel y el script las
cruza con el plan, sin transcribir nada. Funciona con el Microsoft 365 básico —sin conectores
premium, sin disparador HTTP y sin permisos de IT— y el montaje está en
**[`plan/FORMULARIO_CONFIRMACION.md`](plan/FORMULARIO_CONFIRMACION.md)**.

El anexo operativo —maestro contrato por contrato, calendario, carga por administradora, la
simulación y los 20 correos de consulta ya redactados, cada uno con sus dos listas y sus botones de
confirmación— **no se versiona**: el repositorio es público y lleva datos de contratos. Se regenera cuando se necesita:

```bash
python3 scripts/plan_renovaciones.py <Sistema_Alertas_Contratos_FIAS.xlsx> <carpeta_salida>
```

## Planificador adaptativo — planificar por rutas alternas

**`/planificador/index.html`** es la herramienta general de planificación. Nace del plan de
renovaciones 2027, pero no está atada a ese caso: maneja **varios planes**, con distintos métodos,
y no depende de un Excel.

Aplica el método de **rutas adaptativas** (*Dynamic Adaptive Policy Pathways*, la formalización
del ciclo de adaptación que usa la UICN). La idea de fondo: un plan a un año no falla de golpe,
se va desviando, y para no descubrirlo tarde hay que decidir **por anticipado** qué se mide, en
qué valor se cambia de estrategia y cuánto tarda ese cambio en montarse.

| Concepto | Qué es | Ejemplo en renovaciones 2027 |
|---|---|---|
| **Señal** | Lo que se mide para saber si el plan sigue sirviendo | Cobertura de respuesta de las administradoras |
| **Disparador** | El valor en que hay que **empezar a preparar** la ruta alterna | Bajo 80 % |
| **Punto de no retorno** | El valor en que la estrategia actual ya dejó de servir | Bajo 60 % |
| **Ruta alterna** | A qué se cambia | Extender el plazo y escalar al responsable del área |
| **Tiempo de preparación** | Cuánto tarda esa ruta en estar operando | 7 días |

**Se entra por «Hoy», no por el método.** La pantalla de arranque responde una sola pregunta
—*qué pide el plan hoy*— con las decisiones ordenadas por lo que se vence primero, las mediciones
atrasadas listas para registrar en la misma línea, y el plan entero dibujado en el tiempo. Hay tres
vistas y nada más: **Hoy**, **Etapas** y **Mapa** (teclas `1`, `2`, `3`).

**El método se explica solo.** La primera visita abre una guía de cuatro pantallas con el mecanismo
dibujado —por qué un plan se desvía, qué es un disparador, por qué la fecha que manda es la de
decidir—; después queda en **? Cómo funciona** o en la tecla `?`. Y cada término del vocabulario
aparece <u>subrayado de puntos</u> allí donde se usa: al pulsarlo se explica en el sitio, con el
ejemplo del propio plan.

**Los umbrales se tocan, no se leen.** Cada señal tiene un control deslizante: al moverlo la tarjeta
dice en vivo qué ruta se armaría, con qué tiempo de preparación y en qué fecha vencería la decisión.
No guarda nada hasta pulsar *Registrar*, así que se puede explorar sin miedo. Es la vía más corta
para que el mecanismo de umbrales se entienda.

**Qué hace, que un Excel no hace:**

- **Dibuja el margen que queda.** Cada decisión lleva una barra a escala: el tramo verde es el margen
  en el que todavía se puede decidir y el tramo rayado es el tiempo de preparación, que ya no se
  puede comprimir. Cuando el rayado se come la barra entera, la ruta ya no alcanza a montarse.
- **Pone el plan en una línea de tiempo.** Rombos para las fechas de decisión, barras rayadas para
  las preparaciones, banderas para las fechas de operación y puntos para los hitos, todo contra la
  misma escala de meses y la línea de hoy.
- **Navega por etapa.** Se entra a una etapa y se ve solo lo suyo —su narrativa, sus señales, sus
  hitos, sus alertas—, no las seis a la vez. El *Mapa* da la vista completa.
- **Las rutas se arman solas.** Cada ruta queda enganchada a una señal: cuando esa señal cruza el
  disparador la ruta pasa a *armada*, y al cruzar el no retorno a *activada*. Nadie tiene que
  acordarse de revisarlas. Se pueden fijar a mano cuando hace falta.
- **Calcula la fecha límite para decidir**, que es la fecha en que la ruta debe estar operando
  menos su tiempo de preparación. Es el número que se pasa sin que nadie se dé cuenta: si una ruta
  toma 45 días en montarse y debe operar el 1 de diciembre, la decisión se toma el 17 de octubre,
  no en noviembre.
- **Avisa cuando la señal avisaría tarde.** Con el historial de mediciones proyecta cuándo se
  cruzaría el disparador; si esa fecha cae después de la fecha límite para decidir, lo dice: hay
  que medir más seguido o adelantar el disparador.
- **Reclama las mediciones vencidas.** Cada señal declara su cadencia y la herramienta marca las
  que llevan demasiado sin medirse.
- **Guarda el historial** de cada medición con su fecha, con tendencia y minigráfico.
- **Traduce cada señal a una frase.** «Hoy va en 33 %, en rumbo. Si sube a 50 % hay que empezar a
  preparar «…»; en 73 % la estrategia actual ya no sirve.» Se entiende sin haber leído el método.
- **Enlaza señal y ruta en los dos sentidos**, para no tener que recordar cuál lee a cuál.
- **Cierra etapas** dejando la entrada automática en la bitácora, y al cerrar la última reabre el
  ciclo.

**Métodos que trae:** ciclo de planificación adaptativa (6 etapas), PHVA (4), campaña
administrativa (4) y uno libre de una sola etapa. Las etapas se renombran y un plan se puede
**duplicar como plantilla** —conserva estructura, pone las mediciones en cero— para el ciclo
siguiente o para otro caso.

### Instalarlo como aplicación de Windows

El planificador es una **PWA**: Edge y Chrome en Windows lo instalan como aplicación de escritorio
—entrada en el menú Inicio, ícono propio, ventana sin barra de navegador, se puede anclar a la barra
de tareas— **sin permisos de administrador, sin instalador y sin pasar por IT**.

1. Abrir `https://diegodr76-f.github.io/fap-contratos/planificador/` en Edge.
2. Pulsar **⤓ Instalar** en la cabecera de la app, o el ícono de instalar de la barra de
   direcciones, o el menú **⋯ → Aplicaciones → Instalar este sitio como una aplicación**.

La tipografía se carga sin bloquear el pintado, así que la herramienta abre al instante aunque
Google Fonts no responda —sin internet, en territorio o bloqueado por IT—.

Una vez instalado **funciona sin internet**: un *service worker* guarda la aplicación completa y los
planes viven en el equipo, así que abre y se usa igual en territorio o con la red caída. Cuando se
publica una versión nueva, la app avisa con una cinta abajo y se actualiza al pulsar **Actualizar**;
no hay que reinstalar nada.

> No se entrega como `.exe` a propósito. Un ejecutable sin firma digital lo bloquea SmartScreen, lo
> marca el antivirus y necesita que IT lo autorice —que es justamente lo que no tenemos—. La PWA da
> lo mismo (ventana propia, menú Inicio, offline) sin ninguno de esos obstáculos, y se actualiza
> sola. Si en algún momento hace falta un instalador de verdad, el camino es empaquetar esta misma
> aplicación con Electron desde un runner `windows-latest` de GitHub Actions.

**Dónde viven los datos:** en el navegador (`localStorage`), como el resto de las herramientas.
No hay servidor. Para respaldar, compartir o abrir un plan en otra máquina se **exporta a JSON**;
también exporta **CSV** para informes e imprime a PDF. Trae precargado el plan de **Renovaciones
FAP 2027** con sus cifras agregadas; el detalle contrato por contrato no está aquí, por la misma
razón que en el resto del repositorio.

## Lo que mostró el seguimiento de hitos 2026

**`Seguimiento_hitos_contratos_FAP_2026.xlsx`** mide los 138 expedientes de 2026 etapa por etapa,
de la recepción a la firma, y **cambia el diagnóstico del plan**: el cuello de botella no es la
capacidad de firma, es la **devolución en la revisión administrativa**.

| | Mediana total | Etapa 1 (revisión administrativa) |
|---|---:|---:|
| Sin devolución (n=36) | **16 d** | 3 d |
| Una devolución (n=89) | **29 d** | 14 d |
| Dos devoluciones (n=10) | **40 d** | 28,5 d |

**El 73 % de los expedientes se devuelve al menos una vez.** Cada devolución cuesta **13 días de
mediana**; dos cuestan 24. La etapa 1 concentra el **56 %** del tiempo total, y el **69 %** del total
es atribuible a la Unidad Operativa: fuera de ella —administradora y proveedor— solo hay 4,6 días de
promedio, y la instancia de aprobación 1,5.

Y la tasa de devolución **es función de la cola**, no de la dificultad del trámite:

| Mes de recepción | Expedientes | Devueltos | Mediana |
|---|---:|---:|---:|
| Enero | 67 | 87 % | 38 d |
| Marzo | 27 | 56 % | 20 d |
| Agosto | 6 | 33 % | 9,5 d |

Con 67 expedientes encima en enero —la mitad de la campaña en un mes— se devuelve casi todo. Eso
valida el plan de repartir el ingreso desde septiembre, y le pone número: **bajar la devolución del
73 % al 30 % lleva la mediana de 27 a 18 días**, más que cualquier ganancia por capacidad de firma.

Un dato contraintuitivo: las **renovaciones tardan más** que los procesos nuevos (32,5 d contra
19 d de mediana) y se devuelven más (79 % contra 62 %), incluso controlando por devolución. Los 41
renovables de 2027 no son el grupo fácil.

El seguimiento trae además **9 inconsistencias de fechas** para corregir (hitos posteriores a la
firma, dos fechas imposibles, una firma que no calza con el registro). Están en la hoja
*Revisar ahora* y quedaron como hito en el planificador.

## La Mágica para las renovaciones

El plan de renovaciones multiplica por cinco lo que una administradora lleva en paralelo: de uno o
dos expedientes pasa a entre 1 y 13 entre septiembre y diciembre, y varios quedan abiertos meses
esperando el PAG. Eso obligó a cuatro cosas (secciones 8.1 a 8.4 del
[plan](plan/PLAN_RENOVACIONES_2027.md)).

### La vía de renovación

`Renovación` es un cuarto tipo de proceso, con su propia captura por momentos y **dos plantillas
Word** en `generador/plantillas/`:

| Momento | Documento | Bloque |
|---|---|---|
| 1 · Análisis (sin PAG) | `19_Informe_satisfaccion_renovacion.docx` — informe de satisfacción y análisis de renovación | **1** — no necesita el PAG |
| 2 · Solicitud (con PAG) | `20_Solicitud_cotizacion_renovacion.docx` — solicitud de cotización del nuevo período | 2 |
| 3 · Cotización recibida | Sin documento: se registra el monto en firme, que es el que lleva el contrato | 2 |
| 4 · Contrato | Lo elabora la **Unidad Operativa**; desde aquí solo se envía el expediente | — |

**La notificación al proveedor no es de la administradora.** La hace el Director Ejecutivo junto
con la Unidad Operativa, una vez revisado el proceso y antes del contrato; por eso la vía no la
genera ni la pide. Y como entonces ningún documento cierra el expediente, el cierre —historial,
archivo de sincronización y registro central— se registra al **enviarlo a la Unidad Operativa**,
que es donde de verdad termina la parte de la administradora.

**El corte por el PAG es el punto del diseño.** El Momento 1 se cierra entero **sin monto y sin
presupuesto**: la administradora marca *«en espera del PAG»*, el expediente queda guardado y los
documentos del bloque 2 se muestran *en espera*, no bloqueados. Cuando sale el PAG, basta registrar
su fecha en el Momento 2 y el expediente se reactiva solo.

Si la verificación legal dice que el contrato vigente **no** contempla la cláusula, la captura lo
avisa en el sitio: ese contrato pasa a proceso nuevo y cambia de semana en el calendario.

Desde el CLM, **«Renovar en La Mágica»** abre este expediente con los datos del contrato vigente ya
puestos: ver [Del CLM a La Mágica sin volver a teclear](#del-clm-a-la-mágica-sin-volver-a-teclear).

Las plantillas se mantienen **a mano, en Word**, como el resto: el formato es de quien firma los
documentos. Lo que las cuida es la verificación —esquema, concordancia, catálogo y rellenado real—
descrita más abajo.

> **Los dos flujos de Power Automate aceptan la vía nueva sin cambios.** El de envío a la Unidad
> Operativa declara `tipoProceso` como cadena libre en el esquema de su disparador HTTP, y la
> columna `tipoProceso` del Microsoft List del registro central es de texto — comprobado. Las
> renovaciones llegan con su propio nombre a los dos sitios, así que se pueden contar aparte en vez
> de quedar mezcladas con la contratación directa.

### Mis procesos

Pantalla con un renglón por expediente —nombre, área, si se renueva o es proceso nuevo, momento
alcanzado, documentos generados, si ya se envió a la Unidad Operativa, el contrato que reemplaza,
cuándo arranca su sucesor, la semana asignada y si está esperando el PAG—, **ordenada por la fecha
en que arranca el servicio**: lo que arranca el 1 de enero va primero, porque desde ese día cada
día sin contrato suscrito es retroactividad.

### La lista de verificación que bloquea el envío

Medida 3 de la sección 6 del plan: *expediente completo o no entra*. Antes de enviar a la Unidad
Operativa, La Mágica revisa el área, los datos base, la línea de gasto, el plazo, la causal, el
proveedor y su RUC, los documentos obligatorios de la vía y los **cuadres automáticos** —monto
contra el detalle de ítems, IVA, y que el monto no supere el presupuesto—. Mientras falte un punto
crítico, el botón de envío está deshabilitado y la lista dice exactamente qué falta.

### IVA por ítem

Una compra puede mezclar tarifas —arroz al 0 %, gasolina al 15 %—, así que en el Momento 2 **cada
ítem lleva su tarifa**: 15 %, 5 %, 0 % u «Otra…» para cualquier otro porcentaje, y un botón por
tarifa para ponerla a todos de una vez. El IVA se calcula como en la factura (cada línea al centavo,
agrupadas por tarifa), y el recuadro de totales dice al momento si el detalle **cuadra con el monto
ofertado**. Si no cuadra, el momento no se cierra: la orden imprime las dos cifras, el monto en
letras y el total de la tabla, y no puede salir contradiciéndose.

En las plantillas la fila de IVA es un bloque `{#ivas}…{/ivas}`, una fila por tarifa. Con una sola
tarifa el documento sale igual que siempre —«IVA (15%)»—; con varias, cada fila dice su base:
«IVA (15%) sobre USD 765,00» e «IVA (0%) sobre USD 480,00». Los expedientes anteriores heredan en
cada ítem el IVA único que tenían, así que sus totales no cambian.

### El detalle de ítems

Se llena como una hoja de cálculo: **Enter** pasa al ítem siguiente y en el último crea otro;
las flechas suben y bajan entre cantidades y precios; varias filas copiadas de Excel se pegan
**directo en una descripción** y se reparten solas. Cantidad y precio aceptan «1,5» o «1.5» y
no cambian por accidente con la rueda del ratón. ⧉ duplica un ítem (tallas, colores), y quitar
uno ofrece «Deshacer». Cada ítem necesita su cantidad y su unidad —antes bastaba con el
primero— y la celda que falta se marca. En el teléfono cada ítem es una tarjeta. Ya no está
«Número de ítems / Aplicar», que al bajar el número borraba filas sin avisar.

### Compra directa hasta USD 1.000

La compra directa llega hasta **USD 1.000, con IVA**; por encima, la vía es comparación de
precios o selección directa por excepción. El desplegable del tipo de proceso ya lo dice al
elegir, y si el presupuesto, la oferta o el detalle pasan del límite, un cartel lo explica y
ofrece **pasar a la otra vía en un clic**, conservando lo escrito. Mientras tanto el momento no
se cierra y los documentos de la compra directa no se generan.

### Fácil, rápido e intuitivo

Lo que corrigió un recorrido completo hecho como una AC nueva:

- **La Hoja de Datos empieza en blanco.** Antes una instalación nueva traía una AC, un jefe y un
  área de ejemplo que pasaban por reales y habrían salido en las firmas. Una copia exportada por
  un coordinador se pide confirmar, y el menú marca la Hoja de Datos mientras le falte algo.
- **El aviso de lo que falta se actualiza al escribir**, y el punto y el borde ámbar de cada campo
  se apagan en cuanto se llena; antes seguían ahí hasta cambiar de pantalla.
- **Un proceso nuevo no aparenta estar avanzado**: el Momento 4 salía con ✓ antes de elegir nada.
  Y en vez de una lista de doce pendientes, dice por dónde empezar.
- **«+ Nuevo proceso» no pregunta nada**: el nombre sale del objeto mientras no se cambie con
  «✎ Cambiar nombre».
- **Lo que no corresponde dice «No aplica»**, no «Bloqueado» con una lista vacía; y cada documento
  bloqueado dice qué falta, también de los momentos anteriores.
- **Valores que se proponen solos**: la unidad al escribir la descripción, «empresa» si la razón
  social lo es (S.A., Cía. Ltda., Comercial…), el género del área desde su nombre, y el último
  número usado en el área y el año.

### Almacenamiento

- **El fallo de cuota se ve.** Si el navegador se queda sin espacio, aparece una barra roja fija
  ("no se pudo guardar") con el botón de respaldo. Antes se descartaba en silencio y la AC perdía
  el expediente al cerrar la pestaña.
- **Las plantillas ya no ocupan el espacio dos veces.** El seed embebido (~2 MB) vive en el propio
  HTML y se carga en memoria; a `localStorage` solo van las plantillas que la AC subió a mano. Una
  instalación anterior se migra sola al abrir: se rescata lo propio y se borra `fap_tpls`, lo que
  devuelve unos 2 MB de una cuota de 5 MB.
- **Respaldo y restauración.** Desde *Mis procesos* se descarga un `.json` con expedientes en curso,
  historial, cola de envío y plantillas propias, y se restaura reemplazando o combinando. La
  pantalla avisa cuando el último respaldo tiene más de una semana.
- **Colas acotadas.** `fap_pendientes` se queda en 300 registros y deja constancia de lo que sale;
  `fap_historial` se recorta a 2 000, pero **descarga antes** los registros antiguos en un archivo
  aparte, así no se pierde ningún cierre.

### Probar los cambios

La herramienta es un solo HTML sin build, así que las comprobaciones cargan el archivo en un DOM de
mentira y lo manejan desde fuera:

```bash
npm install jsdom pizzip@3.2.0 docxtemplater@3.66.4
node scripts/probar_generador.js
```

Cubre la vía de renovación de punta a punta (incluida la generación real de los tres `.docx` con
docxtemplater), los arreglos de almacenamiento, la lista de verificación, *Mis procesos* y que las
tres vías de siempre sigan intactas.

### El idioma de las plantillas

`generador/variables_fap.json` es la copia en el repositorio del catálogo de variables del sistema
—202 variables en 13 grupos—, y es el vocabulario único de todos los documentos: las plantillas
Word de La Mágica, las plantillas HTML del CLM y lo que publica el CRM. Vive aquí porque es aquí
donde están las plantillas: **quien escriba una plantilla nueva usa estos nombres y no inventa
sinónimos.**

```bash
python3 scripts/variables.py                  # los 13 grupos
python3 scripts/variables.py Fechas           # un grupo, con descripción y ejemplo
python3 scripts/variables.py --buscar monto   # antes de inventar un nombre, buscar
python3 scripts/variables.py --check          # las plantillas contra el catálogo
python3 scripts/variables.py --unir <a.json>  # traer lo que se creó en el sistema
```

Que no se desincronice no depende de acordarse, sino de tres comprobaciones:
`scripts/variables.py --check` contrasta las plantillas contra el catálogo,
`scripts/probar_generador.js` contrasta las claves que La Mágica entrega a las plantillas y además
**rellena las 18 de verdad**, y `scripts/validar_docx.py` comprueba que el `.docx` abriría en Word.
Una copia en git se queda vieja sin avisar; estas avisan.

Por qué importa, con el caso que lo motivó: la vía de renovación nació usando `contratoAnterior`,
`fechaSuscripcionAnt`, `fechaFinAnterior` y `montoAnterior`, que el catálogo ya llamaba
`contratoNro`, `fechaContrato`, `fechaFin` y `montoTotal`. Los cuatro los publica el CRM, así que
el sinónimo convertía en tecleo de la administradora lo que podía ser precarga. Un quinto,
`fechaNotificacion`, se separaba de `fechanotificacion` por una mayúscula.

### Orden o contrato: lo decide el plazo, no las garantías

La regla del FAP es que **si la ejecución dura más de 30 días, el proceso va por contrato**.
La Mágica la tenía escrita, pero la decisión efectiva la tomaban tres casillas de «modalidad
de pago / garantías», y eso rompía justo el caso más común de la campaña: **un contrato de
enero a diciembre que no lleva ninguna garantía**. La administradora tenía que marcar algo
falso para poder seguir, y la tarjeta de la orden de compra se quedaba habilitada con un
simple aviso amarillo.

Ahora el plazo se captura como lo que es —**entrega puntual** en días, o **servicio continuo**
con fecha de inicio y fin— y el instrumento **se deriva y se muestra**:

| Situación | Instrumento |
|---|---|
| Ejecución de 30 días o menos, sin garantías | Orden de compra / servicio |
| Ejecución de más de 30 días | Contrato |
| Con garantía de anticipo o de fiel cumplimiento | Contrato |
| Renovación | Contrato (lo elabora la Unidad Operativa) |
| Y además, total con IVA sobre USD 8.000 | La orden la firma el Director Ejecutivo |

Las **garantías contractuales** pasan a ser opcionales: si no aplican, no se marca nada y no
bloquea nada. No se confunden con la **garantía técnica** del bien, que se registra en el
Momento 3 y no obliga a contrato — una orden de compra puede llevarla.

### Que los documentos se abran de verdad

Un `.docx` puede ser un zip con XML impecable y aun así estar roto. Al automatizar la
concordancia se sustituyeron controles de Word por variables, y en 39 casos ese control
envolvía **un párrafo entero**: al reemplazarlo por una corrida, once plantillas quedaron
con un `<w:r>` donde iba un `<w:p>`. Word las declaraba dañadas y no las abría.

Lo grave fue que no había con qué notarlo: **python-docx las abría sin protestar y
LibreOffice las convertía a PDF**. Los dos son permisivos; Word no. Ahora hay un validador
que contrasta contra el esquema oficial **ISO/IEC 29500-4:2016**, copiado en
`scripts/esquemas/`:

```bash
python3 scripts/validar_docx.py                    las 18 plantillas
python3 scripts/validar_docx.py <carpeta|archivo>  también los documentos rellenados
```

`concordancia.py --aplicar` lo usa solo: si lo que escribe no abriría en Word, restaura el
original y aborta. Y `--verificar` termina validando las 18.

**Que abra en Word no basta: también tiene que rellenarse.** Una plantilla con `{monto (` —una
llave sin cerrar— es un `.docx` impecable para Word y para el esquema, y aun así docxtemplater la
rechaza al compilarla, así que el documento no se puede generar. Por eso
`scripts/probar_generador.js` rellena las 18 plantillas con datos reales en cada corrida.

### Concordancia de género: se elige una vez, no en cada documento

Las plantillas llevaban **187 cuadros combinados de Word** —«el proveedor / la
proveedora», «Administrador / Administradora», «del / de la»— que la administradora
elegía a mano, uno por uno, en cada documento. Con 13 expedientes en paralelo son más
de mil clics por campaña, y el que se olvida no falla en silencio: imprime la barra
(«Administrador/a Contador/a», «del/a») en un papel que se firma.

**163 de esos 187 ya salen solos.** Lo que se elige, y dónde:

| Qué | Dónde se elige | Cuántas veces |
|---|---|---|
| Género de la AC | Hoja de Datos | una vez |
| Género del responsable del área | Hoja de Datos, por área | una vez por área |
| Género del proveedor (o si es empresa) | junto al proveedor | una por proveedor |
| Género del nombre del área | Hoja de Datos, **propuesto por el nombre** | se corrige si falla |
| Número (bien/bienes, día/días) y naturaleza (adquisición/contratación) | — | **se derivan** |

Los **3 controles que quedan no son concordancia y no se tocan**: «solicitud /
cotización» es qué documento se nombra, y el `el/la` delante de `{objeto}` depende de
un texto libre que escribe la AC. Eran 24: los 18 «Cumple / No cumple» y los 3
«Presencial / Virtual» del acta de adjudicación los registra hoy la Comisión en La
Mágica, y el acta sale escrita. `scripts/concordancia.py` trabaja con lista blanca
—convierte solo lo que una regla nombra— y `--verificar` comprueba que esos 3 siguen ahí.

De paso salió un defecto de las plantillas: el cuadro de «ordenador/a de gasto» ofrecía
«ordenador de gasto» cuando el texto de alrededor ya decía «de gasto», así que elegir la
opción dejaba **«en mi calidad de ordenador de gasto de gasto»** en los tres memorandos
de inicio. Ya no.

**El informe de adenda y el acta de terminación** (`crm/plantillas/`, los que rellenan
el CLM y el CRM) quedaron fuera de esa primera conversión y llegaron así a finales de
septiembre de 2026: 20 cuadros más, «y por el **Sr.** {proveedor}» escrito a mano, un
cuadro arrastrado al final de un párrafo («…del “objeto”.**el señor**»), «aprobación por
**del** administrador», y un `{dellaAP}` que ninguna de las dos herramientas entregaba —el
informe decía **«la administración undefined Reserva…»**—. Ahora el script recorre las
dos carpetas y convierte los 20, y el CLM y el CRM preguntan tres cosas al generar:

| Qué | Cuántas veces |
|---|---|
| Cómo firma la AC (Administrador/a Contador/a) | una vez por AC |
| Si el proveedor es hombre, mujer o **empresa** (propuesta cuando la razón social lleva S.A., Cía., Ltda.…) | una vez por proveedor |
| Quién administra el área por el MAE, y su género (solo el acta) | una vez por área |

Lo elegido se recuerda en el navegador y lo comparten el CLM y el CRM. El género del área
no se pregunta: sale de su nombre («la Reserva», «el Parque», «la Dirección»).

### Cambiar o añadir una plantilla

1. Deja el `.docx` en `generador/plantillas/`.
2. Si es una plantilla nueva, añádela a `TPL_SLOTS` en `generador/index.html` y a `ORDEN` en
   `scripts/embeber_plantillas.py`.
3. Corre `python3 scripts/embeber_plantillas.py` para reconstruir el seed embebido.
4. Comprueba el vocabulario con `python3 scripts/variables.py --check`.

`python3 scripts/embeber_plantillas.py --check` dice si el seed quedó desactualizado, sin escribir
nada.

## Estructura

- **`/planificador/`** — Planificador adaptativo: planes por rutas alternas, con señales,
  disparadores y tiempos de preparación. Independiente del resto; los planes se guardan en el
  navegador y se exportan a JSON.
- **`/crm/`** — ya no tiene pantalla: el CLM la sustituyó. Quedan ahí los datos que publica el robot y las plantillas Word (`crm/plantillas/`).
  Se actualiza automáticamente cada día vía Power Automate, que sobrescribe `crm/contratos_export.json`
  con los datos del Excel maestro. La app lo consulta automáticamente al abrirse.
- **`/generador/`** — La Mágica: generador de documentos precontractuales para las ACs
  (`generador/index.html`, con las plantillas Word embebidas). Cubre captura del proceso por
  momentos, generación de documentos y registro central vía Power Automate.
  Cuando un proceso **no se puede resolver con orden de compra/servicio** (va por contrato:
  garantías de anticipo/fiel cumplimiento o plazo mayor a 30 días), la vista **Documentos**
  habilita el botón **"Enviar a la Unidad Operativa"**, que abre un formulario ya prellenado
  con los datos del proceso para adjuntar los archivos y subirlos a un flujo de Power Automate
  (subida de documentos a revisión). La URL de ese flujo se configura en la constante
  `FLOW_DOCS_URL` dentro de `generador/index.html`.
  Lo que la campaña de renovaciones 2027 añadió está en
  [La Mágica para las renovaciones](#la-mágica-para-las-renovaciones).
- **`/instrumentos/`** — Generador de Instrumentos Legales para la Unidad Legal
  (`instrumentos/index.html`). Genera contratos, convenios y actas en Word. El modo principal
  son **plantillas Word reales** etiquetadas con `{tags}` —mismo motor docxtemplater que La
  Mágica—, con plantillas HTML como modo secundario para documentos rápidos. Aporta tres piezas
  que las demás herramientas no tienen: un **repositorio de cláusulas** con variantes vinculadas,
  **grupos de concordancia** como dato (una elección gobierna varias palabras a la vez) y la
  marca de **campo obligatorio**, que impide descargar un documento al que le falta un dato
  esencial. Toma los datos del registro de contratos y genera en lote. El texto de una plantilla
  Word se edita en la propia herramienta («Texto del documento»), cláusula por cláusula, y se
  guarda en el Word con su formato: solo cambia lo que se toca. Al guardar —o al subir una
  versión editada en Word, o al cambiar una cláusula del repositorio— ofrece llevar el cambio a
  las demás plantillas Word que tenían el mismo texto, cada una con su formato.

## URL pública

Cada herramienta tiene su propio enlace en GitHub Pages:

- **CLM (plataforma unificada):** https://diegodr76-f.github.io/fap-contratos/clm/
- Contratos 2027 (para las ACs): https://diegodr76-f.github.io/fap-contratos/renovaciones/
- Planificador adaptativo: https://diegodr76-f.github.io/fap-contratos/planificador/
- Calificador de Ofertas: https://diegodr76-f.github.io/fap-contratos/calificacion/
- La Mágica: https://diegodr76-f.github.io/fap-contratos/generador/

La raíz (`https://diegodr76-f.github.io/fap-contratos/`) redirige automáticamente al CLM.

## Actualización de datos

El archivo `crm/contratos_export.json` NO se edita a mano. Lo sobrescribe el robot de GitHub Actions
(`scripts/actualizar_datos.py`) todas las mañanas a partir de las hojas de año («2026», «2027»…) del Excel
maestro. El link de cada contrato va en la columna **«Link»** de su propia fila: un contrato nuevo ya no
necesita fila en la hoja «Export», que solo completa el link de los que aún no lo tienen en su hoja. Si el
flujo falla, la AC puede seguir usando el botón "Actualizar base desde Excel" dentro de la app como
respaldo manual.

Todas las columnas que el robot lee son **opcionales**: si una no está en el Excel, publica ese campo
vacío y sigue. Vale para las de liquidación (`Fecha de cierre`, `Valor liquidado`, `Saldo no ejecutado`)
y para las del expediente (`Numero de carpeta interna`, `CodigoProceso`). El robot dice en su resumen cuántos
contratos traen cada cosa, así que se ve de una si una columna se renombró o se movió.

Junto al bloque cifrado el robot escribe `generado`, la hora UTC en que corrió. No es un dato de
ningún contrato, por eso va en claro. El CLM lo muestra («actualizada hoy 06:31») y avisa en ámbar
si la base tiene dos días o más; el CRM y las demás herramientas lo ignoran.

## Seguridad de los datos (frase de acceso)

Como el sitio es estático y público, los datos NO se publican en claro: se cifran con **AES-256-GCM**
(clave derivada de una frase de acceso con PBKDF2-SHA256). Esto aplica al `contratos_export.json` diario
y a las copias embebidas (`seed-data` del CLM, `EMBEDDED` del CRM). Quien abra los archivos sin la frase
solo ve un bloque cifrado ilegible.

- **Al entrar**, el CLM/CRM piden la **frase de acceso** una sola vez; queda guardada en el navegador
  (`localStorage`) y el descifrado ocurre localmente con WebCrypto. Nada de servidores nuevos ni librerías externas.
- **El robot diario** cifra con el secreto **`DATA_KEY`** (repositorio → *Settings → Secrets and variables →
  Actions*). Debe valer **exactamente la misma frase** que usan las ACs. Sin ese secreto, el robot no publica
  (falla a propósito) para no exponer datos en claro.
- **Rotar la frase:** cambia el valor de `DATA_KEY`, vuelve a cifrar las copias embebidas y avisa la nueva
  frase al equipo.

> Alcance: la frase es compartida por el equipo (no es login por persona), así que protege contra
> quien encuentre los archivos, no contra quien tenga la frase.
>
> **Historial:** revisado el 2 de septiembre de 2026 commit por commit — ningún commit del
> repositorio contiene datos de contratos en claro, ni en `contratos_export.json` ni en las copias
> embebidas. La advertencia anterior sobre versiones en claro en el historial estaba desactualizada.
>
> **Los proveedores van solo a la base.** La cédula o el RUC, el representante, el correo y la
> dirección de cada proveedor (hoja «Proveedores» del Excel y, si la hay, la columna RUC de la hoja
> «2026») solo los usa el Generador de Instrumentos. El robot los copia a la tabla
> `proveedores_registro` de Supabase **solo si existen sus secretos**, y la base los da únicamente a
> las cuentas que estén en `acceso_instrumentos` (`supabase/11_instrumentos.sql`). Ya no se publican
> en ningún archivo. Ojo: las versiones cifradas de `instrumentos/proveedores_export.json` que se
> publicaron hasta diciembre de 2026 siguen en el historial de git; dependen de la frase
> `PROVEEDORES_KEY`, que no debe usarse para nada más.
>
> **El punto débil real** es otro: el bloque cifrado es público, así que se puede atacar por fuerza
> bruta sin conexión y sin que nadie se entere. Los 250 000 ciclos de PBKDF2 encarecen cada intento,
> pero no salvan una frase corta o predecible. La frase debe ser larga —cuatro o cinco palabras al
> azar— y conviene rotarla cuando alguien deja el equipo.
