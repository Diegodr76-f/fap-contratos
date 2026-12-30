# FAP Contratos — notas para trabajar en este repositorio

Herramientas web estáticas para el Fondo de Áreas Protegidas (FIAS), publicadas en
GitHub Pages. No hay build, ni framework, ni dependencias instaladas: cada carpeta
es un `index.html` que se abre tal cual, también desde el disco y sin conexión.

## El idioma de las plantillas: `generador/variables_fap.json`

**Antes de escribir o modificar cualquier plantilla, consulta el catálogo.** Es la
copia en el repositorio del catálogo de variables que maneja el sistema, y es el
vocabulario único de todos los documentos: las plantillas Word de La Mágica, las
plantillas HTML del CLM y lo que el CRM publica.

```bash
python3 scripts/variables.py                  # los 13 grupos
python3 scripts/variables.py Fechas           # un grupo, con descripción y ejemplo
python3 scripts/variables.py --buscar monto   # antes de inventar un nombre, BUSCA
python3 scripts/variables.py --check          # plantillas contra catálogo
```

La regla es una sola: **no inventes sinónimos**. Si necesitas un dato, búscalo
primero; lo más probable es que ya tenga nombre. Ya pasó una vez: la vía de
renovación nació con `contratoAnterior`, `fechaSuscripcionAnt`, `fechaFinAnterior`,
`montoAnterior` y `fechaNotificacion`, que en el catálogo eran `contratoNro`,
`fechaContrato`, `fechaFin`, `montoTotal` y `fechanotificacion`. No es cosmético:
los cuatro primeros los publica el CRM, así que el sinónimo convertía en tecleo lo
que podía ser precarga, y el quinto se separaba del suyo por una mayúscula.

Si el dato de verdad es nuevo: añádelo a `generador/variables_fap.json` con su
grupo, tipo, descripción y ejemplo, y avisa de que hay que **importarlo al sistema**
(el archivo se importa tal cual). El Generador de Instrumentos ya no lo necesita: al abrir trae
`generador/variables_fap.json` (`sincronizarCatalogo()`), suma lo que falte y refresca la
descripción y el ejemplo solo de lo que vino de ahí y nadie editó (`catDesc`, `catEj`); lo
que gobierna un grupo de género no se toca. Sección 23 de `probar_instrumentos.js`. En sentido contrario, para traer al repositorio lo
que se haya creado en el sistema:

```bash
python3 scripts/variables.py --unir <export_del_sistema.json>
```

Dos comprobaciones lo sostienen, y conviene correr ambas antes de dar algo por bueno:
`scripts/variables.py --check` mira las plantillas, y `scripts/probar_generador.js`
mira lo que La Mágica les entrega —y, de paso, rellena las 18 de verdad.

`--check` recorre **todas** las carpetas con `.docx` del repositorio, descubriéndolas
en vez de listarlas, para que una herramienta nueva quede cubierta el día que nace y
no el día que alguien se acuerde. Antes miraba solo `generador/plantillas/`, y por ese
hueco el Calificador creció con 76 etiquetas propias sin que nada se quejara. Lo único
que se salta es `bases/`, y está declarado en `CARPETAS_A_MANO`: esos `.docx` se
rellenan a mano con `[CORCHETES]`, no con etiquetas de docxtemplater.

Y ya no hace falta acordarse: `.github/workflows/comprobaciones.yml` corre todo esto
en cada push y cada pull request.

**La norma viaja.** `.claude/skills/variables-fap/` es la misma regla empaquetada como
skill, con su copia del catálogo y del script, para que aplique también fuera de este
repositorio. Dentro de él manda siempre el catálogo del repositorio, nunca la copia; el
CI comprueba que las dos no se separen.

## Que los .docx se abran: `scripts/validar_docx.py`

**Un .docx puede ser un zip con XML impecable y aun así estar roto.** En
septiembre de 2026 llegaron a `main` once plantillas que Word declaraba dañadas:
al convertir los cuadros combinados en variables se sustituyó un `<w:sdt>` que
envolvía un PÁRRAFO entero por una corrida suelta, y quedó un `<w:r>` donde iba
un `<w:p>`.

Lo peor no fue el fallo sino que **nada lo detectaba**: python-docx abría las
once sin protestar y LibreOffice las convertía a PDF tan contento. Los dos son
permisivos; Word no. Por eso hay un validador que contrasta contra el esquema
oficial ISO/IEC 29500-4:2016, que está copiado en `scripts/esquemas/`.

```bash
python3 scripts/validar_docx.py                    las plantillas del repo
python3 scripts/validar_docx.py <carpeta|archivo>  lo que se le diga
```

**Y que abra no basta: tiene que rellenarse.** `{monto (` —una llave sin cerrar— da
un `.docx` que Word abre y el esquema aprueba, pero que docxtemplater rechaza al
compilarlo: el documento no se puede generar. Eso lo ve `scripts/probar_generador.js`,
que rellena las 18 plantillas con datos reales en cada corrida. Córrelo también.

**Córrelo después de tocar cualquier .docx**, y también sobre los documentos ya
rellenados, que es lo que la AC abre de verdad. `concordancia.py --aplicar` lo
usa solo: si lo que escribe no abriría en Word, restaura el original y aborta.

Dos reglas que se aprendieron ahí, por si hay que volver a manipular XML de Word:

- Un `<w:sdt>` puede envolver corridas **o un párrafo entero**. No se sustituye
  el control por algo nuevo: se desenvuelve, dejando su contenido con su
  estructura, y solo se cambia el texto de dentro.
- El orden de los hijos no es libre. En `<w:tblPr>` va tblW → tblBorders →
  tblLayout → tblCellMar → tblLook; con tblBorders detrás de tblLayout el
  documento queda inválido. Eso la comprobación de estructura no lo ve, el
  esquema sí.

## Concordancia de género: `scripts/concordancia.py`

Las plantillas llevaban **187 cuadros combinados** que la AC elegía a mano en cada
documento. El que se olvidaba no fallaba en silencio: imprimía la barra
—«Administrador/a Contador/a», «del/a»— en un papel que se firma.

Hoy **163 de esos 187 salen de variables**. Solo se elige el género de la AC y el
del responsable del área (una vez, en la Hoja de Datos) y el del proveedor (una
vez por proveedor, porque cada invitación va dirigida a uno distinto). El género
del nombre del área se propone desde el propio nombre («la Reserva», «el
Parque»), y el número —bien/bienes, día/días— y la naturaleza —adquisición/
contratación— se derivan de lo ya capturado. El motor está en `concordancias()`
dentro de `generador/index.html`.

**Los 3 controles que quedan NO se tocan, y la razón importa:** «solicitud /
cotización» es qué documento se nombra, y el `el/la` que va delante de `{objeto}`
depende del género de un texto libre que escribe la AC — elegir uno sería adivinar.
Eran 24: los otros 21 —18 «Cumple / No cumple» y 3 «Presencial / Virtual»— eran del
acta de adjudicación y ya no son controles: los registra la Comisión en La Mágica
(ver «El acta de adjudicación» más abajo). Son juicios, no concordancias; por eso no
los decide el conversor sino quien evaluó.

**Lo que la conversión no vio: el género escrito a mano.** El conversor solo mira
cuadros combinados, así que una plantilla que ya traía «Señores» o «ustedes»
escritos pasó intacta — y la solicitud de cotización le decía «Señores / José
Lecaro … mantiene con ustedes» a una persona natural. Van `{proveedorTrato}`
(Señor/Señora/Señores) y `{ustedUstedes}`, y delante de `{area}` nunca un
artículo a mano: `{dellaAP}`, `{ellaAP}` o `{allaAP}`. `probar_generador.js`
rastrea las tres trampas en las 18 plantillas.

El conversor trabaja **con lista blanca**: convierte solo lo que una regla nombra
explícitamente, y deja intacto todo lo demás. Si aparece un control sin regla,
avisa y no lo toca.

**Recorre dos carpetas: `generador/plantillas/` y `crm/plantillas/`.** La primera
conversión solo miró La Mágica, y el informe de adenda y el acta de terminación —que
rellenan el CLM y el CRM— siguieron con 20 cuadros hasta septiembre de 2026, más un
«y por el Sr. {proveedor}» escrito a mano y un `{dellaAP}` que ninguna de las dos
herramientas entregaba: el informe salía con «la administración **undefined**
Reserva…». En esas dos el proveedor ya firmó, así que es **contratista** (grupo
`generoContratista`, nombres que ya estaban en el catálogo). Las preguntas las hace
`bloqueGeneros()`, igual en `clm/index.html`, y se recuerdan en
`localStorage['fap_generos']`, que comparten las dos; `concordanciasDoc()` tiene que
dar los mismos valores que `GRUPOS`, y `probar_clm.js` (sección 20) lo comprueba
leyendo este script. Y `generarDocx()` de las dos imprime «COMPLETAR» —no
`undefined`— si una plantilla trae una etiqueta que la herramienta no entrega.

El encabezado del informe de adenda dice «Informe de `{administradordecontrato}` para
`{tipomodificacion}`», y el cuerpo, «PAG `{añopresupuesto}`». **Ninguna se pregunta**: la AC
administra el contrato (sale de «La AC firma como»), el instrumento lo decide la regla del
25 % de `modalModificar` y el año es el de la reprogramación. Las calcula `modificacionDoc()`,
igual en `clm/index.html`.

```bash
python3 scripts/concordancia.py --revisar     qué se convertiría y qué no
python3 scripts/concordancia.py --aplicar     reescribe las plantillas
python3 scripts/concordancia.py --verificar   que lo que no es concordancia sigue ahí
```

Corre `--verificar` después de cualquier cambio en las plantillas: comprueba que
los 3 controles que quedan siguen estando, uno por uno, y que no aparece ninguno nuevo.

## Dos cosas de las plantillas que no se ven leyendo el Word

**Los montos en letras son solo las palabras**, en las cuatro herramientas. La cifra la pone la
plantilla: `USD {monto} ({montoLetras})`, y «incluidos impuestos», si va, también. La función es
`letrasDolares()`, copiada letra por letra en La Mágica, el CLM, el Calificador e Instrumentos:
si la cambias, cambia las cuatro (sección 39 de `probar_generador.js`). Los formatos están en
`.claude/skills/variables-fap/references/formatos.md`.

**Las plantillas se editan en Word, a mano.** No hay script que las genere: el
formato es de quien firma los documentos. Después de tocar una, siempre:

```bash
python3 scripts/validar_docx.py        # ¿abre en Word?
node scripts/probar_generador.js       # ¿se rellena? ¿tiene dato cada etiqueta?
python3 scripts/variables.py --check   # ¿usa nombres del catálogo?
python3 scripts/concordancia.py --verificar
python3 scripts/embeber_plantillas.py  # y el seed, en el mismo commit
```

## Un documento «listo» no puede salir con un hueco

El informe de renovación imprimía «suscrito el **,** cuyo objeto es…» porque el
Momento 1 se cerraba sin la fecha de suscripción: el dato se imprime, pero nada
lo exigía. La regla, entonces: **si una plantilla imprime un dato, el momento
que lo captura no se cierra sin él** —`renM1Done()` y compañía—, y si además
condiciona el envío, va también a `checklistEnvio()`.

`probar_generador.js` lo vigila para las cuatro vías: llena solo lo que la app
exige para cerrar cada momento, y comprueba que toda etiqueta de todo documento
marcado listo tenga dato. Si añades una etiqueta a una plantilla, esa
comprobación te dirá si dejaste el hueco abierto.

## Decir QUÉ falta, no solo que falta algo

Los requisitos de cada momento son **una sola lista**, `requisitos(step)`, con el
rótulo de cada campo tal y como aparece en el formulario. De ahí salen las cinco
cosas, así que no pueden contradecirse:

- el ✓ del momento (`m1Done()`…`m4Done()` cuelgan de `pasoHecho()`),
- el aviso ámbar de arriba de la captura, con enlace que lleva el cursor al campo,
- el punto y el borde ámbar del propio campo (`marcaFalta`, `bordeFalta`),
- el «Falta por llenar: …» de cada documento bloqueado en Documentos,
- el «faltan N datos» de cada fila de Mis procesos.

Y se ve **mientras se escribe**: `marcaFalta()` y `bordeFalta()` pintan siempre su marca
(`data-dot`, `data-falta`), visible o no, y `refrescarFaltas()` —desde `recompute()`— las
apaga y rehace el aviso sin repintar la pantalla ni perder el cursor. Un campo nuevo que
use esas dos funciones queda cubierto solo.

Un documento que no corresponde a la vía —el acta del Momento 3 de un bien, que se
cierra en el 4— lleva `noAplica:true`: se muestra como «No aplica», no como
«Bloqueado», y no cuenta en el panel lateral ni en Mis procesos.

**Al añadir un requisito se añade a `requisitos()`, nunca a un `mXDone()`**, y el
rótulo tiene que ser el mismo que el del campo en pantalla: si el aviso dice
«Objeto del contrato» y el formulario dice «Objeto del proceso», la AC busca algo
que no existe. `requisitosDatos()` hace lo propio con la Hoja de Datos, que sale
impresa en todo: el nombre de la AC va en cada firma y las siglas arman el código.

## Compra directa: hasta USD 1.000, con IVA

Por encima, la vía es comparación de precios o selección directa por excepción.
`LIMITE_CD` y `cdExcede()` son la única fuente; se mide lo mayor entre el
presupuesto, la oferta y el total del detalle (`montoCD()`), con IVA como el
umbral de 8.000. Es requisito del Momento 1 (presupuesto) y del 2 (oferta),
bloquea los documentos de la vía y está en `checklistEnvio()`. El cartel
(`cartelCD()`, en contenedores `.cartel-cd` que `recompute()` refresca) ofrece
cambiar de vía en un clic con `cambiarVia()`, que conserva lo escrito.

## La renovación no lleva notificación

La notificación al proveedor la hace el **Director Ejecutivo** con la Unidad Operativa,
ya revisado el proceso y antes del contrato. La administradora arma el informe de
satisfacción (Momento 1), pide la cotización (Momento 2), registra el monto en firme
(Momento 3) y envía el expediente (Momento 4). Como así ningún documento cierra el
expediente, el cierre lo registra `marcarEnviadoUO()` al salir hacia la Unidad.

## Orden o contrato: lo decide el plazo de ejecución

**La regla es una sola: si la ejecución dura más de 30 días, va por contrato.**
Las garantías contractuales (anticipo, fiel cumplimiento) también obligan a
contrato, pero son un eje aparte y opcional — la mayoría de los procesos no
llevan ninguna.

El instrumento **no se marca: se deriva**, en `motivoContrato()`, que devuelve
por qué va por contrato (`'plazo'`, `'garantias'`, `'renovacion'`) o `''` si se
resuelve con orden. `esContrato()` y `puedeOrden()` cuelgan de ahí, y la captura
muestra el resultado en un cartel, no en una casilla.

El plazo se captura como lo que es: **entrega puntual** (días) o **servicio
continuo** (fecha de inicio y fin, y los días salen de `diasEntre()`, que cuenta
los dos extremos — del 1 de enero al 31 de diciembre son 365). En continuo, el
número calculado se guarda igualmente en `d.plazo` para que plantillas y
comprobaciones lean siempre del mismo sitio; `diasEjecucion()` es la autoridad.

**Por contrato, el proceso tiene tres momentos y el tercero es el envío.** La parte de
la AC termina al mandar el expediente a la Unidad Operativa, que elabora el contrato; la
recepción y la entrega vienen después, con el contrato firmado, y su cierre es el acta de
terminación del CLM. Antes un proceso por contrato mostraba cuatro momentos y dejaba el
informe de satisfacción o el acta de entrega como pendientes que no le tocaban a la AC.
`vaPorContratoUO()` decide (no es renovación, no es desierto, `esContrato()`) y
`nMomentos()` da 3 o 4: nada debe suponer cuatro —stepper, progreso, Documentos y Mis
procesos cuelgan de ahí—. En `documents()` se quitan recepción y entrega, la orden queda
«No aplica» y entra la tarjeta «Contrato», que lleva al envío; `requisitos(2)` pide solo
el envío, y `marcarEnviadoUO()` registra el cierre, como en la renovación. Sección 33 de
`probar_generador.js`.

No confundir con la **garantía técnica** del bien, que vive en el Momento 3
(`garantiaAplica`, `garantiaMeses`): esa no obliga a contrato, una orden de
compra puede llevarla.

Antes esto estaba al revés: tres casillas de «modalidad de pago / garantías»
decidían el instrumento, y `ordenDoc()` miraba solo las garantías, así que un
contrato de enero a diciembre **dejaba generar la orden de compra** con un aviso
amarillo. Y la lista de verificación exigía marcar una de las tres, de modo que
la AC tenía que declarar algo falso para poder enviar.

## La Mágica — `generador/index.html`

Un solo archivo de ~2,4 MB: la aplicación y, embebidas en base64, las 18 plantillas
Word. Todo es JavaScript de navegador sin módulos ni transpilación; sigue el estilo
que ya está (`var`, funciones sueltas, HTML como cadenas).

- **Las plantillas están dos veces**: los `.docx` sueltos en `generador/plantillas/`
  y el seed embebido de `index.html`. Al cambiar una, corre
  `python3 scripts/embeber_plantillas.py` para reconstruir el seed, y súbelo en el
  mismo commit. `--check` avisa si quedaron desfasados.
- **Una instalación nueva empieza en blanco.** El seed del repositorio no lleva `cfg`:
  traía una AC, un jefe y un área de ejemplo que la Hoja de Datos daba por buenos. La
  copia que exporta un coordinador (`exportBuild`) sí lleva el suyo, y se marca
  `cfg.revisar` hasta que quien la abre confirme que es la suya. «XXX» cuenta como vacío.
- **A `localStorage` solo va lo que la AC escribió**: expedientes, historial, cola
  de envío y las plantillas que subió a mano. El seed nunca se copia allí — llenaba
  2 MB de una cuota de 5.
- **Toda escritura a `localStorage` pasa por `lsSet()`**, que avisa cuando falla.
  Un `catch(e){}` mudo hace que la AC pierda el expediente sin enterarse.
- Las plantillas nuevas van a `TPL_SLOTS` (en la app) y a `ORDEN` (en
  `scripts/embeber_plantillas.py`).
- **El IVA es de cada ítem** (`it.iva`), no del expediente: una compra mezcla 15 % y 0 %.
  `d.ivaPct` ya solo es la tarifa con la que nacen los ítems nuevos. Los totales salen de
  `itemTotals()` —cada línea al centavo, agrupadas por tarifa, IVA por base— y nadie más
  multiplica por un porcentaje. En las plantillas, la fila de IVA es `{#ivas}…{/ivas}` (una por
  tarifa) con `{#ivaMixto} sobre USD {subtotal}{/ivaMixto}` dentro, para que con una sola tarifa
  el documento salga igual que antes. Una plantilla nueva con tabla de valores, igual.
- **El detalle de ítems se llena como una hoja de cálculo** (`itemRows()`, `teclaItem()`):
  Enter baja al ítem siguiente y en el último crea otro, pegar varias filas en una
  descripción las reparte (`pegarEnItem()`, que usa el mismo `leerPegado()` del panel), y
  quitar ofrece «Deshacer». Cantidad y precio son `type='text'` con `inputmode='decimal'`
  —sin flechitas que los cambian con la rueda— y pasan por `numTecleado()`: un solo
  separador es el decimal. **Cada** ítem con descripción necesita cantidad y unidad
  (`itemFalta()`, `primerItemIncompleto()`), y en el documento la cantidad sale con
  `fmtCantidad()` («1.500», «2,5»). Las columnas están en `.fila-item`, no en línea, para que
  en el teléfono la media query las vuelva tarjeta.
- **Los campos de dinero no son `type=number`**: el navegador leía «3.200» como 3,20. Van con
  `{type:'dinero'}` en `fText()`/`pf()` (en el CLM, `data-dinero` y `dinero(el)`): se leen con
  `numPegado()` —un separador seguido de tres cifras es de miles—, se guarda el número y al salir del
  campo se ve «3.200,00». La función es la misma en las dos (sección 40). El precio unitario y la
  cantidad de un ítem siguen con `numTecleado()`: ahí «2.465» es el galón de combustible.
- **Texto largo: cada línea, un párrafo** (`CAMPOS_LARGOS`, en `fillDoc()`). Solo `formaPago` y
  `condicionesEspecificas`: `fillDoc()` cambia sus saltos de línea por una marca
  (`datosConParrafos()`) y, ya rellenado el Word, `partirParrafosXml()` parte el párrafo donde cayó
  —con el formato del párrafo y, en una lista, con la sangría del texto del punto y sin repetir la
  viñeta—. No se usa el salto de línea de docxtemplater: en un párrafo justificado Word estira la
  última línea de cada tramo. **`{objeto}` no es largo a propósito**: va entre comillas dentro de una
  frase en una veintena de sitios, y partirlo cortaría la frase. `partirParrafosXml()` es la misma,
  letra por letra, que la del Generador de Instrumentos (sección 32 de `probar_generador.js`).
- **Formato en el texto largo: se guarda texto, no HTML.** La barra de esos campos (`barraFormato()`,
  `aplicarFormato()`, Ctrl+B/I/U) escribe `**negrita**`, `*cursiva*`, `__subrayado__`, «- » y «1. » al
  inicio de línea; `marcarFormato()` los pasa a marcas internas (U+E001…U+E009) y `partirParrafosXml()`
  las vuelve corridas con `<w:b/>`/`<w:i/>`/`<w:u/>` (en su sitio dentro del `<w:rPr>`) y párrafos con
  sangría francesa, «•» y tabulador. Las listas **no** son listas de Word (no tocan `numbering.xml`): una
  viñeta a mitad de párrafo («Forma de pago: - Factura») abre párrafo propio. «__________», la raya para
  firmar, no es subrayado. Así el formato viaja sin cambios por historial, lote, Excel pegado y
  «Tomar datos». Las cinco funciones son las mismas en las dos herramientas (sección 32).
- **`{condicionesEspecificas}` es la nota que salía impresa.** Las invitaciones (3 y 4) y la
  solicitud de cotización de la renovación (20) traían escrito «(Detallar información técnica,
  cronograma de actividades u otras condiciones específicas si aplica.)», y salía tal cual si la AC
  no lo cambiaba en Word. Hoy es un campo opcional junto al detalle del requerimiento, en una
  condición de tres párrafos (`{#condicionesEspecificas}` · `{condicionesEspecificas}` ·
  `{/…}`): vacío, el párrafo no sale. Los comentarios de Word que estaban en ese párrafo pasaron al
  siguiente, para que el comentario siga siendo válido cuando el párrafo desaparece.
- **El detalle tiene que cuadrar con el monto** (`cuadreMonto()`): la orden imprime el monto en
  letras y el total de la tabla, y si no cuadran el papel firmado se contradice. Por eso es un
  requisito del momento de los precios y frena los documentos que imprimen la tabla.

- **El acta de adjudicación (5) es la del Calificador, byte por byte**, y no trae nada que
  elegir en Word. La vieja traía 10 casillas ☐ marcadas «temporales» y 21 cuadros que envolvían
  un párrafo entero, y Word la abría con «contenido no legible» —y, al recuperarla, como
  «Documento1»—, aunque `validar_docx.py` la daba por buena: era la única de las 24 con eso.
  Hoy el Momento 2 de comparación de precios registra lo que el acta imprime (`requisitosActa()`):
  la sesión (convocatoria, lugar, horas, presencial/virtual, miembro técnico opcional), la hora
  de entrega y la evaluación técnica de cada oferta en un toque —Cumple / No cumple y, si no, en
  qué parámetro (`parametrosTec()`)—, la negociación y, si las hubo, las convalidaciones.
  `datosActa()` arma quórum, firmas, el bloque técnico, la tabla económica (solo las que cumplen),
  las rechazadas y las no consideradas, y adjudica o desierto. Se deduce, no se pregunta:
  «Extemporánea» (`extemporanea()`: después del día límite, o ese día después de `horaLimite`,
  que la invitación exige porque imprime «fecha y hora límite»; `{fechaLimite}` lleva las dos),
  el memorando, la razón cuando el adjudicado es la única oferta más baja que cumple
  (`razonAdjDerivada()`) y el motivo del desierto (`motivoDesiertoDerivado()`); fuera de eso, la AC
  lo escribe. **Una oferta fuera del plazo es rechazada**: sale en «Ofertas rechazadas» con su
  fecha y hora, no se evalúa (`evaluables()`) y no se le puede adjudicar; tampoco a una que no
  cumple. Las firmas solo llevan raya donde hay alguien: cada columna de la 2 a la 4 va en
  `{#v2nom}…{/v2nom}`, con un párrafo vacío al final para que la celda no quede sin párrafo. Un cambio de formato se hace en `calificacion/plantillas/Acta_de_adjudicacion.docx`
  y se copia aquí. Sección 38 de `probar_generador.js`.

- **Menos clics** (recorrido de noviembre de 2026, sección 34 de las pruebas). Lo que quedó:
  una elección entre pocas opciones va en tarjetas de un toque con su explicación a la vista
  (`fOpciones()`, que guarda por `onField()` igual que un desplegable), no en un `<select>`;
  el menú va en el orden del trabajo —Mis procesos, Captura, Documentos y, si
  `requiereUnidadOperativa()`, «Enviar a la U.O.»— y después lo que se configura una vez;
  con expedientes guardados La Mágica abre en Mis procesos, no en la Guía; lo que falta en
  un momento se lista en fila (`.faltas`), no en columna; y en el teléfono el expediente
  activo es una fila (`.expbox`) y las cifras de Mis procesos tres columnas. **Un botón con
  `all:unset` en línea le gana a la hoja de estilos**: para cambiarle el `display` en una
  media query hace falta `!important`.

### Probarla

```bash
npm install jsdom pizzip@3.2.0 docxtemplater@3.66.4
node scripts/probar_generador.js
```

Carga el HTML en un DOM de mentira y lo maneja desde fuera. Cubre las cuatro vías,
el almacenamiento, la lista de verificación y la generación real de `.docx`. Si
tocas la app, corre esto; si añades comportamiento, añade la comprobación.

## El CLM — `clm/index.html`

Lo usan ACs en territorio: señal floja, a veces celular, poca paciencia para la
tecnología. Cada cambio se mide contra **rápido, fácil e intuitivo**, y hay piezas
hechas para eso que conviene reutilizar en vez de rehacer:

- **Buscar pasa por `coincide(pajar(c), q)`**: sin tildes, cada palabra en
  cualquier parte. Si un dato nuevo tiene que poder buscarse, va a `pajar()`, y así
  lo encuentran a la vez el buscador de arriba y el del repositorio.
- **Los enlaces llevan el número del contrato**, no su índice: `hashDe()` /
  `leerHash()`. El índice cambia cada mañana con la base; un enlace por índice abre
  otro contrato sin avisar. `go('detalle', i)` sigue recibiendo el índice.
- **`saveCLM()` avisa si falla**, como `lsSet()` en La Mágica. Nada de `catch(e){}`.
- **Un botón que espera algo (Word, Power Automate) va dentro de `mientras()`**: se
  apaga, dice qué hace, y devuelve `true` al terminar bien para no reactivarse.
- **Los formularios se abren con `openModal()`**: marca `o._sucio` al escribir y
  pregunta antes de botar lo escrito. Una pantalla de «listo» pone `o._sucio=false`.
- **Estilos del celular en las media queries, no en `style=""`**: un estilo en línea
  le gana a la media query (así quedaban dos columnas de 150 px en el teléfono).
- **Que un contrato venza no lo hace renovable.** `esRenovable(c)` (junto a
  `isConsultoria`) es la única fuente: `c.tipo==="Nuevo"` y `esRecurrente(c)`
  — la misma regla de `scripts/plan_renovaciones.py` y `renovaciones/index.html`, no
  la reinventes. El FIAS renueva una sola vez: un contrato con `tipo!=="Nuevo"`
  ya gastó la suya. Cualquier botón o alerta que hable de vencimiento y renovación
  pasa por `esRenovable()`, no solo por `statusLive()`; la frase de las alertas sale
  de `queSigue()`.
- **Qué es un servicio recurrente lo dicen las fechas, no la categoría**
  (`esRecurrente()`). Recurrente es lo que corre con el ciclo del año: **termina en
  diciembre o en enero, o dura un año entero** (`DIAS_ANIO`, 360), y **dura más de
  30 días** (`DIAS_PUNTUAL`: lo que dura menos va por orden). Con listas de
  categorías se equivocó dos veces —una consultoría, y luego «Servicios
  logísticos», el hospedaje de un taller de tres días, salieron renovables— y cada
  categoría nueva del Excel había que clasificarla a mano. La naturaleza se mira en
  un solo caso: una **consultoría o una adquisición** nunca es recurrente, aunque
  termine en enero (la 165 vence el 25 de enero). Con las fechas de 2026 da el mismo
  reparto que la consulta: 44 renovables, 86 por proceso nuevo, 3 puntuales. La
  regla está en tres sitios (CLM, `renovaciones/index.html`,
  `plan_renovaciones.py`) y la sección 19 de `probar_clm.js` les pasa los mismos
  casos a las tres.

- **La tabla del listado tiene que caber, y «Abrir» no puede esconderse.** Llegó a
  nueve columnas: con las fechas y el estado sin partirse, en una pantalla de 1366 la
  columna «Contrato» quedaba fuera de vista, con la barra para desplazarse al pie de
  139 filas. Hoy son siete (la categoría va bajo el objeto, el vencimiento bajo el
  estado), «Contrato» va fija a la derecha (`.td-sig`, `position:sticky`) y en
  1280 px o menos el área baja bajo el objeto en vez de ser columna. Antes de añadir
  una columna: ¿cabe en 1280 px con la barra del navegador puesta? **Se mide en
  Chromium con las barras reales** (Playwright oculta las barras al lanzar; hay que
  pasarle `ignoreDefaultArgs:['--hide-scrollbars']`), no se calcula: jsdom no tiene
  anchos y `probar_clm.js` solo puede vigilar la estructura. Y un elemento con
  `all:unset` vuelve a `content-box`: si lleva `width:calc(100% - …)` más relleno, se
  pasa (así se cortaba la barra lateral) — ponle `box-sizing:border-box`.

- **La lista de pendientes refleja el avance.** Lo que la AC ya abrió en La Mágica desde un
  contrato —el proceso nuevo (`ov(c).sucesor`) o la renovación (`ov(c).renov`)— deja de
  pedirse: `enCurso(c)` lo pasa al final de la lista como «en curso», con «Continuar», y
  `alertasPendientes()` (la cifra del menú y del panel) no lo cuenta. Sin actividad
  registrada, «Requiere atención» ocupa todo el ancho del panel.
- **En el teléfono, primero lo que se viene a hacer.** En el detalle, las acciones van antes
  de la línea de tiempo (`.detail>div:first-child{display:contents}` y `order`); en el
  panel, lo pendiente antes de las cifras (`.panelv`), que pasan a tres columnas. Sección 28.

Lo que dejó la auditoría de diseño de noviembre de 2026 (secciones 30 y 31):

- **Un color de estado como letra usa su versión oscura** (`--green-t`, `--amber-t`,
  `--teal-t`); `--green`, `--amber`, `--teal` y `--muted2` son para rellenos, puntos y
  bordes. El ámbar como letra daba 2,9:1. La prueba recalcula el contraste de los tokens.
- **Los formularios son `<dialog>` con `showModal()`** (`openModal()`): Tab no se escapa,
  Esc y el «atrás» del celular preguntan si hay algo escrito, y el foco vuelve al botón.
  El foco entra al título, no a un campo (en el celular abriría el teclado). Se cierran
  con `closeModal()`, nunca con `.remove()` a secas, y los rótulos se unen solos a su campo.
- **Lo que se abre con un clic también se abre con el teclado**: el n.º del contrato y el
  nombre del proveedor son enlaces (`nroLink()`, `provLink()`), y la fila decide con
  `clicFila()`; las cifras del panel son `<button>`.
- **La letra es la de `instrumentos/fuentes/`**: el CLM no pide nada a Google. No muevas
  esa carpeta sin cambiar los `@font-face` del CLM.
- **En el teléfono cada fila de filtros es una sola fila que se desliza** (`.chips`): en
  doce renglones, el primer contrato quedaba fuera de la pantalla.

Todo esto lo vigila `scripts/probar_clm.js` (cómo correrlo, al final de la sección
siguiente). Si añades comportamiento al CLM, añade la comprobación.

### Contratos modificados

**No se les llama «adenda».** Un aumento de menos del 25 % del monto original se formaliza
con acta de aumento de valor, no con adenda (la regla de `modalModificar`); desde el 25 %,
con instrumento modificatorio. Por eso la marca, el filtro y el reporte dicen **modificado**.
`esModificado(c)` es la única fuente: «Tiene adenda» en «Sí» en el Excel, o un valor total
mayor que el monto original (el Excel no siempre marca lo uno aunque pase lo otro).
`claseModificacion(c)` dice cómo se formalizó —`menor`, `mayor` (`MOD_UMBRAL`, 25 % sobre el
monto ORIGINAL, el 25 % justo ya es `mayor`), `plazo`, o `revisar` cuando el Excel dice
«aumento de valor» y el valor vigente no cambió (falta actualizar «Valor o plazo total»)—.
Está en **Contratos** (chip «Modificados» con subfiltros por clase, y la marca `modChip()` en
lista y tarjetas) y en **Reportes**, al final y sin tocar lo de antes: la tabla «Contratos modificados por
categoría», solo cifras (cuántos y el monto de las modificaciones, con total; activos y
finiquitados juntos). Se probó un panel con cifras grandes y lista, arriba, y se descartó:
el reporte es para contar, el análisis se hace después. El CSV del portafolio trae las
columnas Modificado, Aumento y Cómo se formalizó. Sección 29 de `probar_clm.js`. Con los datos
de noviembre de 2026: 28 modificados (9 menos del 25 %, 16 de 25 % o más, 3 de plazo u otro).

### El pool de proveedores

La alerta «Proveedor sin calificar» pedía todo lo terminado de cualquier año, y a la
Unidad Operativa le llegaba una por contrato del portafolio entero. Tres reglas lo
sostienen hoy (sección 22 de `probar_clm.js`):

- **`calificacionDe(c)` es la única fuente de «¿está calificado?».** Stepper, detalle,
  alerta, pool, avisos y CSV pasan por ahí; nada lee `ov(c).evaluado` directo. Mira
  primero el **Registro de Calificaciones** compartido —la tabla del Excel maestro donde el
  flujo de Power Automate (`FLOW_CALIF_URL`) agrega cada calificación confirmada, y que el
  robot publica en `crm/calificaciones_export.json`, cifrado y **aparte**
  para que `contratos_export.json` no cambie— y después lo calificado en este navegador
  (`fuente:"local"`). Las columnas de esa tabla son `CSV_CALIF_ENC` y el robot las busca por
  nombre: cambiar un rótulo en un lado obliga a cambiarlo en el otro (sección 23). Los
  cortes 90/80/70/60 viven en `tierCalificacion()`, una sola tabla para el modal y el pool.
- **El registro no frena ni engaña.** Se pide en paralelo con la base y la primera
  pantalla lo espera como mucho 1,5 s (`REG.estado`: cargando/ok/sin/falla). Si no se pudo
  leer, las alertas de calificar se **pausan** (`registroListo()`): pedir otra vez lo que ya
  está en el registro es justo el ruido que se quiso quitar. Del registro se publica solo
  n.º de contrato, fecha, puntajes y observación.
- **Califica solo la AC del contrato, y confirma.** `puedeCalificar(c)` (rol AC y
  `c.ac===SES.user`) es la única fuente: el botón, la ficha, las alertas y el propio
  `modalCalificar()` pasan por ahí. El modal tiene dos pasos —«Revisar» y «Confirmar»— y
  al confirmar `enviarCalificacion()` manda la fila al flujo; si falla queda `envio.estado
  ="pendiente"`, la AC ve «Reintentar» y `reintentarEnvios()` la manda al arrancar y al volver
  la señal, siempre con el mismo `idCalificacion`. **Nada sale sin «Confirmar»**:
  `enviarCalificacion()` exige `envio` (lo fija ese paso), y lo que quedó del formulario de antes
  (`anteriorSinConfirmar()`: evaluado y sin `envio`) **no se envía solo** —se mandaba al abrir
  el CLM con el nombre de la AC del contrato, y quien lo abre no tiene por qué ser ella—: la AC
  lo revisa y lo confirma o lo descarta (`modalCalifAnterior()`, sección 26). Cada envío lleva
  `enviadoPor`, `rolEnvio` y `via`. Lo que ya está en el Registro no se
  reenvía. Una calificación **enviada** que el Registro, leído después (`REG.generado` es la hora
  a la que el robot LEYÓ el Excel, más `MARGEN_REGISTRO_MS`, 2 min), ya no trae se da por **retirada**: `liberarCalificacionesRetiradas()`
  la borra de ese navegador y la AC puede calificar de nuevo (así se repite una prueba o se
  corrige un error: la Unidad borra la fila de la tabla). Con el Registro ilegible no se toca
  nada. La entrada no tiene contraseña por persona: por eso el flujo le escribe a la AC.
  Guía de la tabla y el flujo: `plan/FLUJO_CALIFICACIONES.md` (sección 24 de las pruebas).
- **El RUC no llega al CLM.** La hoja «Proveedores» del Excel lo trae y es información
  privada (el de una persona natural es su cédula). El único que lo lee es el Generador de
  Instrumentos, desde la base y solo con una cuenta que esté en `acceso_instrumentos` (ver «Las
  contrapartes» más abajo). Nada en el CLM, La Mágica, Bienes ni las renovaciones pide
  `proveedores_registro`, y `probar_robot.py` lo vigila. Tampoco se valida ningún RUC: no
  se puede verificar desde aquí.
- **Solo se pide calificar desde `CALIFICA_DESDE` (2026-01-01)**, una fecha fija y no
  «el año en curso». `pideCalificacion()` decide; la AC recibe una alerta por contrato
  suyo y la Unidad Operativa **una agregada**, como la de carpetas.
- **`claveProv()` une solo lo que no cambia a quién se nombra** —mayúsculas, tildes,
  puntos, «S.A.», «Cía. Ltda.»— y nada por parecido: la base no trae RUC y juntar la
  calificación de uno con los contratos de otro es peor que tenerlos separados. El
  nombre que se muestra es la escritura más repetida en todo el portafolio, para que
  la lista de una AC, la de la Unidad y la ficha digan lo mismo.

La ficha del proveedor enlaza por su clave (`#/proveedor/<clave>`), igual que el
detalle por número de contrato. Su tabla de contratos tiene dos columnas a propósito:
con cinco, en la columna izquierda a 1280 px, «Calificar» quedaba fuera de vista.

### El puente CLM → La Mágica

«Iniciar en La Mágica» (solicitud) y «Renovar en La Mágica» (contrato) no pasan
datos por la URL: el CLM los deja en `localStorage['fap_precarga']` —mismo sitio,
mismo almacenamiento— y abre La Mágica con `#precarga=sol:<id>` o
`#precarga=ren:<n.º>`. Del lado de La Mágica lo recibe `aplicarPrecarga()`.

- **El buzón habla catálogo** (`contratoNro`, `fechaContrato`, `fechaFin`,
  `montoTotal`, `objeto`, `proveedor`, `area`, `presupuesto`, `plazo`). La Mágica
  lo traduce a sus campos internos (`contratoAnterior`, `fechaSuscripcionAnt`…).
  Un dato nuevo que viaje: primero búscalo en el catálogo.
- **No adivina.** Lo que el CLM no sabe con certeza no se marca: la vía de una
  solicitud, cuál garantía, un área con dos candidatas. Se avisa y lo elige la AC.
- **No duplica.** `expDePrecarga()` abre el expediente que ya existe, también una
  renovación hecha a mano del mismo contrato.
- **No afloja `requisitos()`.** Lo precargado cuenta como lleno; lo demás se sigue
  exigiendo. El aviso de lo traído usa el rótulo del campo en pantalla.

Lo prueban la sección 18 de `probar_clm.js` y la 25 de `probar_generador.js`.

### El Calificador de ofertas — `calificacion/index.html`

Lo abre el CLM en un marco. **Sus dos actas no llevan nada que elegir en Word**: sesión,
asistencia de cada miembro, Memorando/Resolución, el/la ordenador/a, a tiempo/extemporánea,
negociación y adjudica/desierto se eligen en la herramienta o salen de `compute()`
(`decisionActa()`, `asistenciaDe()`, `estadoEntrega()`), y la vista previa y el Word leen de
ahí mismo. `datosActa()` arma lo que recibe la plantilla; `faltaElegir()` frena «Acta Word»
si falta lo que no tiene respuesta por defecto. Detalle en `calificacion/plantillas/TAGS.md`;
la sección 5 de `probar_calificador.js` rellena las dos actas y busca casillas o barras.

**Firman todos, sean cuantos sean.** Word no repite columnas, y las actas tenían cuatro fijas
para las firmas y para las notas por miembro: el quinto miembro con voto no firmaba ni salía su
nota, aunque sí contaba en el promedio. Hoy la fila de firmas se repite de cuatro en cuatro
(`{#firmasVoto}`, `{#firmasSinVoto}`) y la tabla de notas también (`{#columnasMiembros}`), con
`porCuatro()`. Sección 6 de `probar_calificador.js`, con once miembros.

### El proceso nuevo de un servicio que continúa

Un contrato que ya es una renovación no se renueva otra vez, pero el servicio
sigue: de 126 contratos consultados para 2027, 84 estaban así y 74 continuaban con
el mismo proveedor. **«Proceso nuevo en La Mágica»** (`procesoNuevoEnMagica()`)
abre ese proceso con lo que el CLM tiene delante; el buzón va con
`#precarga=nue:<n.º>` y `via:"nuevo"`.

- **Cuándo se ofrece.** A todo servicio recurrente en ejecución con el tipo
  conocido. Si ya es una renovación (`vaPorProcesoNuevo()`) es SU camino y, por
  vencer, va primero; en uno renovable queda detrás de «Renovar», para quien
  cambia de proveedor. Lo puntual no lo ofrece: un taller no continúa.
- **La vía la elige la AC, en un cuadro.** «Con el mismo proveedor» (selección
  directa por excepción) o «Comparación de precios»; en un contrato renovable, la
  primera es «Con otro proveedor» — con el mismo, se renueva. Viaja como
  `tipo_proceso`, y La Mágica solo acepta esas dos (`VIAS_SUCESOR`): la compra
  directa la elige allá si el monto no pasa del límite.
- **Qué viaja y qué no.** Objeto, área, el nombre del proveedor (solo con «el
  mismo») y el vencimiento, del que La Mágica saca el inicio de un servicio
  continuo: el día siguiente. «Servicio» se marca salvo en combustible, que según
  cómo se contrate es bien o servicio (`bienServicioSeguro()`). **No viaja el
  presupuesto** —el del período nuevo lo fija el PAG y la base es el consumo, no lo
  contratado; va de referencia en una nota—, ni la causal, ni la fecha de fin, ni
  el RUC (que el CLM no tiene).
- **Las notas de lo traído son pocas.** Solo lo que se supuso (el inicio) o lo que
  la AC creería que viene y no viene (presupuesto, RUC). Lo que falta por llenar ya
  lo dice el aviso ámbar de `requisitos()`: repetirlo arriba es ruido.
- **La segunda vez no pregunta.** `ov(c).sucesor` recuerda que se abrió; el botón
  vuelve directo al expediente, que La Mágica no duplica. No se confunde con la
  renovación del mismo contrato (`ren:`), que es otro expediente.

### Las respuestas de la consulta no pasan por el robot

Lo que cada AC respondió en septiembre (`renovaciones/index.html`, el Excel
«Respuestas renovación») es una foto fija: no cambia. Lo que cambia es el Excel
maestro, y eso es lo único que lee el robot. Por eso el CLM no usa las respuestas:
qué se renueva y qué va por proceso nuevo sale de la hoja `2026` (tipo y fechas), y
el cuadro del proceso nuevo empieza en «con el mismo proveedor», que es lo que
respondieron 74 de 84. Las respuestas se cruzan con los contratos fuera del sitio,
en la hoja de seguimiento.

## El puente con la carpeta del expediente

El número de contrato se asigna al final; la carpeta donde se elaboró está numerada por orden
de llegada. Nada ata una cosa con la otra y **no se puede deducir**: solo lo sabe quien elaboró
los contratos. Por eso se escribe a mano en la hoja `2026` del Excel maestro: la columna
`Numero de carpeta interna` —que el robot publica como `carpeta`— y, opcional y todavía
inexistente, `CodigoProceso`. Los 138 contratos de 2026 ya la traen llena.

Se consideró emparejarlo solo, por fecha y por orden, y se descartó: el orden de elaboración no
sigue al de firma, así que estaría adivinando — y un emparejado equivocado es peor que el vacío,
porque da un enlace que abre con confianza la carpeta que no es.

Dos reglas que sostienen esto:

- **Toda columna que lee el robot es opcional.** `col()` devuelve `None` si no está y `val()` lo
  absorbe; el Excel es de otra persona y se reordena. Al añadir una columna, la comprobación que
  de verdad importa es que **sin ella se publique exactamente lo mismo que antes**.
- **La carpeta `47` llega de Excel como número.** Pasa por `texto()`, que la publica como `'47'`
  y no como `'47.0'` — si no, la búsqueda del CLM no la encuentra.

Se llama *carpeta interna*, que es como se llama la columna y como lo dice quien la creó. No
*expediente*: en el catálogo, `{codigo}` ya es «código del expediente» y es el de la AC. Son dos
cosas distintas del mismo caso, y el bloque **Expediente** del CLM existe para mostrarlas juntas.

```bash
npm install jsdom
node scripts/probar_clm.js    # después de tocar el CLM
```

## El Generador de Instrumentos — `instrumentos/index.html`

**El Word manda.** Lo que la Unidad Legal genera es su plantilla Word, con su formato. La
composición indexada —las cláusulas pasadas a HTML— se genera con un formato genérico
(Titillium 10 pt para todo), así que editar ahí daba un documento peor, y mejorar en Word la
dejaba atrás: había que mejorar dos veces. Por eso ahora todo cambio de texto termina **en el
Word**, venga de donde venga:

- **«Texto del documento»** (pestaña Editar de una plantilla Word): el Word por secciones
  —lo de antes de la primera cláusula y cada cláusula—, cada una editable aquí con la letra
  del Word. Al guardar se reescribe solo lo que cambió (`componerWordXml()`); mover, quitar o
  añadir cláusulas renumera los encabezados. Tiene «Deshacer» (`versionesWord`, en memoria).
- **«Subir la versión editada»**: compara cláusula por cláusula con la anterior
  (`cambiosDeClausulas()`).
- **Una variante del repositorio que se guarda** (`ofrecerVarianteAWords()`).

En los tres casos se ofrece llevar el cambio a las otras plantillas Word que tenían el mismo
texto y a las variantes del repositorio (`buscarDestinos()`, `aplicarTraspaso()`, con
«Deshacer»). Y cada Word tiene una sola composición (`origenId`): indexarlo otra vez la rehace.

### El motor: cambiar solo lo que cambió

`reconstruirBloques()` recibe los bloques originales y el HTML nuevo, y empareja unidad por
unidad (párrafo, punto de lista, tabla). Lo que no cambió sale **byte por byte**; un párrafo
que cambió se compara palabra por palabra (`reescribirParrafoXml()`): las palabras que siguen
igual conservan sus corridas —letra, tamaño, color, cuadros combinados—, y las nuevas toman
el formato de la que reemplazan o de la vecina. Reglas que lo sostienen:

- **Abrir y guardar sin tocar deja el Word idéntico.** `probar_instrumentos.js` (sección 11)
  lo comprueba con las 22 plantillas Word del repositorio. Si cambias cómo se lee o se pinta
  un párrafo, esa es la prueba que se rompe primero.
- Negrita, cursiva y subrayado se leen con una sola regla (`banderasRpr()`), la misma para el
  HTML del editor, el del repositorio y la comparación; si no, un párrafo intacto parecería
  cambiado de formato. Y en un rPr/pPr el orden de los hijos es el del esquema (`ORDEN_RPR`,
  `ORDEN_PPR`): `ponerHijoPr()` pone cada uno en su sitio.
- Lo que aquí no se puede editar (párrafos con imágenes, campos, notas al pie, saltos de
  sección) va con 🔒 y sale tal cual. Llevado a otra plantilla, si cambió, se rechaza con su
  razón en vez de reescribirse.
- Un párrafo nuevo copia el formato del vecino, con sus párrafos vacíos de separación; un
  punto nuevo sigue la lista de al lado; una lista nueva estrena un `<w:num>` que reinicia en 1
  (`nuevaNumeracion()`) en vez de continuar la de otra cláusula.
- Las tablas cambian celda por celda; una fila nueva copia la de al lado. Cambiar columnas o
  añadir una tabla nueva se hace en Word.
- Al llevar un cambio a otra plantilla manda **su** formato: se aplica el texto nuevo sobre
  sus párrafos (`pegarClausulaXml()`). Solo si eso no se puede y el cambio vino de otro Word se
  copian los párrafos de origen (`copiarClausulaXml()`), traduciendo listas e ids.
- La cláusula se reconoce por su título (`claveClausula()`) y solo se toca un texto **igual al
  anterior** (`huella`); otra redacción es otra variante. Para saber si cambió se usa `exacto`,
  que sí ve una coma.
- Si el resultado no es XML bien formado o deja de compilar en docxtemplater, no se guarda
  nada (`problemaDeWord()`).

```bash
npm install jsdom pizzip@3.2.0 docxtemplater@3.66.4
node scripts/probar_instrumentos.js    # después de tocar el editor, el traspaso o las cláusulas
```

Lo prueba con el acta de terminación embebida —listas, tablas, comentarios y 14 cuadros
combinados— y pasa por `validar_docx.py` cada Word que sale.

### Lo que dejó la auditoría de usuario (octubre 2026)

Se recorrió la herramienta en Chromium, como una AC: escritorio, celular, un lote, importar y
exportar. Lo que salió, y la regla que queda:

- **Las dos plantillas Word de fábrica son las del CRM, no una copia.** El seed de Instrumentos
  (`window.__DOCX_SEEDS__`) se había copiado una vez y quedó atrás: cuando `crm/plantillas/`
  pasó sus cuadros combinados a variables, aquí siguieron saliendo «Administrador/a contador/a» y
  «del/la» con barra, en un papel que se firma. Ahora `embeber_plantillas.py` las reconstruye de
  `crm/plantillas/` y `--check` (en el CI) avisa si se separan. Y como una plantilla nueva trae tags
  que la instalación no conoce, `asegurarOrigenSemillas()` completa al arrancar los grupos de
  concordancia (solo AÑADE, nunca pisa) y las variables que falten.
- **En el lote, el género se elige por documento.** Un lote mezcla personas naturales y
  empresas: cada fila trae sus selectores (`fila._conc`) y, al pegar desde Excel, una columna con el
  nombre del grupo («contratista», «administradorAP») y «femenino» / «masculino» / «empresa».
  Una columna que se llama como un grupo es la elección del grupo, **no** el texto del tag del mismo
  nombre: pegar «femenino» en `administradorAP` imprimía «femenino» en el acta.
- **Nada destructivo se decide con «Cancelar».** Importar una biblioteca preguntaba con un
  `confirm()` donde «Cancelar» REEMPLAZABA todo: ahora es un cuadro con Fusionar / Reemplazar todo /
  Cancelar, y reemplazar baja antes una copia de lo actual.
- **En pantalla estrecha la lista de plantillas es un cajón**, cerrado al inicio y que se cierra
  al elegir plantilla; antes se quedaba al lado y el formulario quedaba en 160 px. Todo lo que
  llame a `window.matchMedia` va protegido: en jsdom y en Safari antiguo no existe, y un error
  ahí en el arranque deja la aplicación en blanco.
- Los rótulos de los campos salen de `etiqueta()` («Cédula del/la AC», no «Cedula ac»): los
  más comunes en `ETIQUETAS`, el resto partiendo el nombre y corrigiendo siglas y tildes.

### Tres cosas que el formulario no sabía hacer (noviembre 2026)

**Texto largo.** Todo campo libre era una casilla de una línea. Una variable de tipo
`parrafo` se llena en un cuadro que crece, y al generar **cada línea sale como un párrafo de
Word de verdad** (`partirParrafosXml()`), con el `<w:pPr>` del párrafo de la plantilla y el
`<w:rPr>` de la corrida de la etiqueta. No se usa el salto de línea de docxtemplater: en un
texto justificado Word estira la última línea de cada tramo. El párrafo que sigue no repite
la viñeta ni los ids del original —en una lista toma la sangría del texto del punto, de
`numbering.xml`—; dentro de un hipervínculo, un control o un campo —y en un párrafo que cierra
sección— se queda como salto de línea, que es lo único seguro. Es **la misma función** que usa
La Mágica, letra por letra (lo comprueba `probar_generador.js`). En las plantillas HTML lo mismo lo hace `partirParrafosHtml()`. Un campo corto se
vuelve largo con el botón ¶ o solo, al pegarle varios párrafos (`pegarEnCampo()`); el tipo
vive en el repositorio de variables, así que vale para todas las plantillas. `parrafo` es un
tipo **de esta herramienta**: `generador/variables_fap.json` no lo usa, y un archivo de
variables exportado de aquí lo lleva — si el sistema no lo conoce, ahí es `texto`.

**Los datos de un documento sirven para el siguiente.** «Reusar datos» solo reabría la misma
plantilla. Ahora `pasarDatos()` lleva a otra plantilla lo que se llama igual —es para lo que
existe el catálogo—: «Tomar datos de otro documento» en el formulario, «Usar estos datos en
otra plantilla» tras descargar, y «En otra plantilla» en el Historial. Tres reglas: **no
adivina** (un dato pasa si se llama igual, sin contar mayúsculas ni guiones bajos; nada por
parecido), **lo que se calcula se rehace** (letras, totales) y **el género viaja**: el
historial guarda `conc`, y para los documentos de antes se lee de lo que quedó escrito
(`concDeDatos()`); si dos opciones dan el mismo texto no se elige ninguna y se avisa. De paso,
«Reusar datos» ya no deja el género que hubiera en pantalla. Entre computadoras: se abre el
historial exportado de la otra persona, solo para tomar datos, sin mezclarlo con el propio.
Los datos **no** viajan escondidos dentro del Word: ese archivo lo recibe el proveedor.

**Las contrapartes: los proveedores del Excel, solo aquí y desde la base.** Con los secretos de
Supabase, el robot copia cédula o RUC, representante, correo y dirección (hoja «Proveedores» y, si
la hay, la columna RUC de «2026»; columnas por su rótulo, todas opcionales menos el nombre) a
`proveedores_registro`, una sola fila que reemplaza entera. **La lee solo quien está en
`acceso_instrumentos`** (`supabase/11_instrumentos.sql`): ni las ACs ni la UO por ser UO. Antes iban
en `instrumentos/proveedores_export.json`, cifrados con una frase propia, en un repositorio público:
cualquiera podía bajar el archivo e intentar la frase sin límite, y ni quitar el acceso a nadie ni
borrar una copia era posible. **No vuelvas a publicar proveedores en un archivo.** Reglas: sin los
secretos no se lee la hoja; `contratos_export.json` no cambia ni un byte; el registro del robot dice
cuántos, nunca cuáles; ninguna otra herramienta lee la tabla. En el Generador, `cargarProveedores()`
la lee con la sesión de Microsoft (sin sesión: «Entrar con Microsoft»; sin acceso: dice dónde se da);
lo leído vive solo en memoria. **No se copia a las contrapartes**: `contrapartesVista()` junta las
guardadas con las del Excel por nombre, y **lo guardado manda** —el Excel solo llena lo vacío—;
editar uno del Excel guarda una copia propia. `contraparteDe()` y el selector leen de la vista, así
que «Tomar datos del registro» trae el RUC solo. Sección 3 de `probar_robot.py` y 22 de
`probar_instrumentos.js`.

**La biblioteca, en la base.** Plantillas (con su Word), cláusulas, variables, concordancias,
contrapartes e historial se guardan también en la tabla `instrumentos`, una fila por plantilla y una
por lista, y cada persona ve solo lo suyo. Es el método de La Mágica: el navegador sigue siendo la
copia de trabajo (sin señal todo funciona), `guardar()` programa `nubeEmpujar()`, que sube solo lo
que cambió desde lo último que la base confirmó (`NUBE.hash`, en `fap_gen_nube`), y al abrir
`nubeSincronizar()` compara huellas y baja solo las filas que cambiaron. **La huella va sobre
`jsonEstable()`**, con las claves ordenadas: jsonb las devuelve en otro orden y, sin eso, cada
plantilla parecería cambiada al volver. Nada se pierde: si las dos computadoras cambiaron la misma
plantilla, la de aquí se queda y la de la nube entra como «(copia de la nube)»; en las listas se
juntan las dos. Una instalación nueva toma la biblioteca de la base sin preguntar
(`bibliotecaDeFabrica()`); una con trabajo propio pregunta, y si elige la nube baja antes una copia de
lo suyo. **Nada se sube hasta haber leído la base** (`NUBE.leida`): un navegador nuevo —el cambio de dominio
a `gestionfap.fias.org.ec`— subió su biblioteca de fábrica encima de la buena mientras la bajaba. El lote y los
borradores del formulario se quedan en el navegador. El estado va en
`#chip-nube`. Sección 27 de `probar_instrumentos.js`.

Sin el secreto queda el camino a mano: «Traer datos del Excel maestro» lee el `.xlsx` ahí mismo (`leerXlsx()`, con el PizZip que ya
está; o las filas pegadas): no se sube nada. Como con el robot, **no se confía en
posiciones**: la hoja, la fila de encabezados y las columnas se proponen por su rótulo
(`proponerHojaCp()`, `adivinarColumnasCp()`) y se corrigen antes de traer; un «Correo
electrónico AC» no es el correo del proveedor. Se empareja por nombre (`normalizar()`, nada
por parecido), se completa **solo lo vacío** y antes de tocar nada se dice qué va a pasar. A
una cédula de 9 dígitos o un RUC de 12 se le repone el cero que Excel quita. Y «Tomar datos
del registro» trae de una vez los datos de la contraparte guardada de ese proveedor
(`aplicarContraparteDeRegistro()`); si el proveedor cambió y no tiene ficha, borra los del
anterior: un RUC ajeno junto a otro nombre es peor que el hueco.

Secciones 19, 20, 21 y 22 de `probar_instrumentos.js`.

**El proceso que envió la AC llena el contrato.** Al enviar a la Unidad Operativa —renovación, contrato
u orden que firma el Director—, `marcarEnviadoUO()` de La Mágica guarda en el expediente
(`enviadoUO.datos`) lo que arma `datosInstrumento()`, con los nombres del catálogo, y sube a la base con
él. En el Generador, «Proceso enviado por una AC» los lee de `magica` (`cargarEnviados()`; las reglas de
08 dejan leer a la UO) y los pasa con el mismo `pasarDatos()`. Nadie manda ni abre un archivo. Reglas:
fechas y montos viajan **en crudo**, como los guarda el formulario (`fechaLimite`, que lleva hora, va
escrita); de una renovación **no viaja nada del contrato anterior** —en el catálogo `contratoNro`,
`fechaContrato` y `fechaFin` se llaman igual y saldrían impresos en el nuevo—, `fechaFin` es la del período
nuevo, y el número lo pone la Unidad; de cada grupo de concordancia va **una** palabra, la que se escribe
igual en las dos herramientas, y de ella sale la opción (`concDeDatos()`). Un dato nuevo se añade en
`datosInstrumento()`. Lo que va a contrato (`vaAContrato()`) lleva además esos datos **en un archivo**,
`FAP_<código>_datos.json` (`jsonContrato()`, con la forma del historial de Instrumentos): baja junto con el
último documento de la vía (`docConDatos()`), como el del cierre, y es requisito de `checklistEnvio()`. Al
enviar se adjunta solo **recién armado** —en la renovación, el monto llega después del último documento— y un
`.json` agregado a mano se descarta. En La Mágica se llama «archivo de sincronización», igual que
el del cierre, y no lleva tarjeta propia. Si llega por otro medio, se abre en el mismo cuadro, «Ábrelo aquí», sin
sesión. Sección 33 de `probar_generador.js` y 29 de
`probar_instrumentos.js`.

### El diseño: el del CLM, y la vista previa no se toca (diciembre 2026)

Cabecera blanca con el nombre de la herramienta (sin el cuadro azul «FAP», que no gustó), los colores del CLM (`--linea`, `--gris-meta`) y
**íconos de línea, no emojis**: `ic('nombre')` delante de una palabra, `icSolo('nombre')` en un botón
sin texto (con `aria-label`), todos de `ICONOS`. El registro es un estado: un punto en `#chip-registro`.
Se probó una identidad propia (franja verde, resaltador amarillo) y se descartó: quien la usa prefiere
esta. No es una herramienta del CLM, pero se ve como él a propósito.

La concordancia se elige con **botones de un toque** (radios nativos dentro de `fieldset#conc_<grupo>`:
las flechas funcionan solas), no con un desplegable. La ayuda de un campo no sale si solo repite el
rótulo (`repiteRotulo()`: «Nombre del área protegida» bajo «Área protegida»). Sección 26 de
`probar_instrumentos.js`.

**La vista previa del Word es contenido, no interfaz.** docx-preview pinta el encabezado de la página
como `<header>` y sus tablas como `<table>`, así que una regla suelta `header{…}` o `td{…}` de la app
le cae encima: así salió meses el encabezado del acta en un bloque azul con letra blanca. Los estilos
de la cabecera van con `body>header`, y los de tablas con `:not(.docx …)`.

### Singular y plural: como el género (diciembre 2026)

Las palabras de número del catálogo (`cumpleCumplen`, `diaDias`, `delBienDelServicio`… el grupo
«Concordancia derivada») llegaban aquí como campos sueltos: había que teclear «cumplen» a mano, y
siete casillas por documento. Ahora son dos grupos de concordancia más (`gruposNumero()`), con las
mismas palabras de `concordancias()` de La Mágica —la prueba las compara—:

- **«Lo que se adquiere o contrata»**: Un bien / Varios bienes / Un servicio / Varios servicios. Una
  sola pregunta para número y bien/servicio, porque `{delBienDelServicio}` depende de los dos: dos
  preguntas aparte podrían imprimir «cumple» junto a «de los bienes».
- **El plazo no se pregunta**: el grupo lleva `segun:'plazo'` y, si la plantilla trae `{plazo}`, sale
  de ahí (`indiceSegun()`: 1 → «día», otro número → «días»), también fila por fila en el lote. El campo
  del plazo dice qué ajusta. Sin `{plazo}` en la plantilla, se elige como cualquier grupo.

Se añaden una vez (`fap_gen_conc_numero`), como el resto de grupos: quien borre uno, así se queda.
Sección 25 de `probar_instrumentos.js`, que compara cada palabra, en cada opción, con La Mágica. Al
hacerlo salió que La Mágica imprimía «adquisición del bien» y «se han entregado los bienes» fuera cual
fuera el número de ítems: hoy esas dos también siguen a `varios`.

**El plazo en letras no se escribe.** `{plazoenletras}` sale de `{plazo}` en las dos herramientas
(`plazoEnLetras()` en La Mágica, `formatoLetras()` aquí): «quince», en minúscula y con «un» delante de
«días». En Instrumentos el campo quedaba automático y vacío porque la sincronización del catálogo no
copiaba el `origen` de la variable; ahora lo copia si la variable no tiene uno. Ninguna plantilla de La
Mágica lo usa todavía: va en el Word como `{plazoenletras} ({plazo}) {diaDias}`. Formato, en
`formatos.md` de la skill.

**Las filas repetidas salen sin los ids de Word.** docxtemplater repite una fila copiándola con su
`w14:paraId`, que Word exige único. En diciembre de 2026 un contrato salió bien (3 productos) y en Word
aparecieron repetidos el 2 y el 3, justo las copias; esa es la causa probable, no confirmada.
`generarBlobDocx()` quita esos ids (son opcionales) antes de rellenar, solo en documento, encabezados y
pies: los de `comments.xml` enlazan las respuestas de los comentarios. Sección 28 de
`probar_instrumentos.js`. La Mágica (`fillDoc()`, sección 32 de `probar_generador.js`) y el
Calificador (`generarActaWord()`, sección 7 de `probar_calificador.js`) hacen lo mismo.

## El CRM ya no existe como pantalla

`crm/index.html` se quitó: el CLM lo sustituyó. La carpeta `crm/` queda por lo que contiene —los
archivos que publica el robot y `crm/plantillas/`—, no por una herramienta. Cualquier mención de
«CRM» en una plantilla o en un comentario se refiere a eso.

**Instrumentos lee el registro de la base nueva** (`cargarRegistroSb()`): con la sesión de
Microsoft del CLM —mismo sitio, misma sesión— trae `contratos` de Supabase y no pide frase. Sin
sesión, el chip dice «entrar con Microsoft»; si la base no responde, queda el archivo cifrado de
siempre. Quien está en `acceso_instrumentos` lee todos los contratos, como cuando abría el archivo
con la frase. Los proveedores (RUC) y la biblioteca también salen de la base (ver «Las
contrapartes» y «La biblioteca, en la base»). Sección 24 de `probar_instrumentos.js`.

## Una hoja por año: «2026», «2027»…

El Excel maestro lleva **una hoja por año**, con los mismos encabezados en la fila 2. El robot
lee **toda** hoja cuyo nombre sea un año, así que la de 2027 se suma sola el día que nace. Reglas:

- **Cada hoja se mide aparte** (`columnas()`): una columna movida en 2027 no rompe nada.
- **Una hoja recién creada, sin encabezados ni contratos, se salta.** Una que tiene contratos pero le
  faltan columnas **aborta sin publicar**, y dice qué hoja y qué columnas faltan.
- **Un número que aparece en dos hojas se publica una vez**, con la fila de la primera, y se avisa.
- **El freno de 10 contratos es del total**, no de cada hoja: una hoja de enero con dos contratos es normal.
- **El link va en la fila del contrato** (columna «Link» o «Enlace», opcional). La hoja «Export» —fórmulas
  que copian la 2026 fila por fila y el link escrito al lado— obligaba a añadir allí cada contrato nuevo y
  solo cubría 2026; hoy solo completa el link de lo que no lo trae en su hoja. Sección 8 de `probar_robot.py`.
- **No se publica ninguna llave nueva.** El año sale del número (`FIAS-FAP-2027-001`) o, si no lo
  trae, de la firma: `anioDe()` en el CLM. `contratos_export.json` tiene la misma forma; con solo la
  hoja 2026 se publica exactamente lo de antes.

En el CLM, cada año es un apartado (pestañas junto al título). `myContracts()` da los del año que se
mira (`anioVisto()`: el año en curso si tiene contratos, si no el último), y `misContratos()` da los de
todos los años. Esta última es la que usan **el pool de proveedores y el buscador de arriba**, porque
la historia de un proveedor y la búsqueda cruzan los años. Con un solo año no hay pestañas y todo se ve
como antes. `pendientesDe(y)` es el «9 por cerrar» de la pestaña del año anterior; sale también con ese
año abierto, para que el selector no cambie de ancho al tocarlo. **La Mágica tiene el mismo selector** en
Mis procesos y en el Historial (`aniosHTML()`, `cambiarAnio()`): el año de un proceso es el de su código
(fecha de inicio, no la de cierre) y uno sin fecha va con lo de este año. La transición es del navegador
(View Transitions, clase `.anio-hoja`); sin ella el año cambia igual, y con «reducir movimiento» solo se
funde. El CSS es el mismo en las dos: si cambias uno, cambia el otro (sección 41 de `probar_generador.js`). El CRM, al abrir el
Excel a mano, lee las hojas igual que el robot.

Lo prueban la sección 6 de `probar_robot.py` y la 32 de `probar_clm.js`. El plan completo de 2027
(registrar subiendo el PDF, base de datos, quién ve qué) está en `plan/PLAN_CLM_2027.md`.

## La base nueva: Supabase (en prueba)

Los contratos están también en Supabase (`supabase/`: tablas, reglas, su prueba con personas
inventadas, y `importar/` para pasarlos desde el archivo del robot). **Quién ve qué lo deciden
las reglas de la base, no las páginas**: la UO (3 correos en `personas`) ve y corrige todo; una
administradora ve solo los contratos cuyo `correo` es el de su cuenta Microsoft y solo marca
cumplidas sus obligaciones; sin sesión, nada. Cualquier cambio a `01_tablas_y_reglas.sql` se
prueba corriendo `02_prueba_de_reglas.sql`, que tiene que terminar en «TODAS LAS REGLAS FUNCIONAN».

**La base nueva es lo normal en el CLM** (`FUENTE_SB`); el CLM de siempre (archivo cifrado y frase
compartida) queda de **salvavidas**: `?fuente=excel` lo prende en ese navegador y `?fuente=supabase`
lo apaga. **Se entra una vez**: sin sesión, el CLM abre Microsoft solo (`autoLoginOk()`), sin botón;
no insiste en un bucle —si acaba de intentarlo, si la persona apretó «Salir» o si Microsoft devolvió
un error, muestra el botón—. **Red de seguridad** (`sinAcceso()`, `renderSinAcceso()`): una cuenta
que no está en `personas`, o una AC cuyo correo no está en ningún contrato, ve «No encontré tus
contratos» con su correo exacto y una salida al CLM de siempre, y queda en la bitácora (la ve la UO)
para corregir el correo. Las pruebas de siempre de `probar_clm.js` corren en modo `excel`
(`nuevoDom()` lo pone); las de la base nueva son las secciones 33, 33b y 34. Con la base nueva se entra con Microsoft (`renderLoginMS()`,
`bootSupabase()`), `deSupabase()` devuelve cada fila con los nombres del archivo del robot —el
resto del CLM no cambia— y la AC se reconoce por `SES.correo`, no por el nombre (en el Excel un
mismo nombre se escribe de varias formas): lo usan `misContratos()` y `puedeCalificar()`. El
Registro de Calificaciones tampoco sale del archivo en ese modo: lo lee de la base con
`registro_calificaciones_mio()` (`supabase/10_…sql`), que da solo las filas de los contratos de quien
pregunta (la UO, todas) y la hora a la que el robot leyó el Excel; sin esa fila todavía, se pausa.
Sección 33 de `probar_clm.js`. La clave de Supabase en las páginas es la **pública**
(`sb_publishable_…`): está hecha para eso; la llave secreta no va nunca en el repositorio.

**Lo que el CLM guardaba en el navegador (`CLM.overlay`, `.solicitudes`, `.log`) va a la base** con
el interruptor prendido: `seguimiento` (una fila por contrato, `datos` jsonb), `solicitudes` y `bitacora`
(`supabase/07_…sql`). El resto del CLM no cambió: sigue llamando a `saveCLM()`, que en ese modo
(`guardarEnBase()`) calcula qué cambió desde lo último que la base confirmó y lo sube a los 700 ms
(`empujarSb()`). **Nada del estado va a `localStorage` salvo la cola de lo que aún no subió**
(`fap_clm_cola`): sin señal se sube sola al volver, y si la pestaña se cierra, al abrir. Si no se pudo
leer lo propio de la base (`SYNC.on` apagado), `saveCLM()` no guarda nada, para no pisarlo con un
estado vacío. La copia vieja del navegador se sube una vez, sin pisar lo que la base ya tenga y solo
de los contratos y solicitudes de esa persona (`migrarLocal()`), y se deja como respaldo. Quién puede
escribir qué lo decide la base; `02_prueba_de_reglas.sql` exige correr antes 01, 06, 07, 08, 09, 11, 12 y 13.
Sección 34 de `probar_clm.js`.

**Solo consulta (auditoría)**: quien está en `acceso_consulta` (`supabase/12_consulta.sql`), y no en
`personas`, entra con `SES.rol==="consulta"` y ve solo `VISTAS_CONSULTA` (panel, contratos, detalle,
alertas, reportes, mapa): todo el portafolio, el detalle sin acciones, las alertas con «Abrir», y
`saveCLM()` no guarda nada. Lo que de verdad lo sostiene es la base: lee `contratos` y nada más, no
escribe ni en la bitácora, y el Worker no le abre los flujos. Una pantalla nueva no le aparece
hasta que se añade a `VISTAS_CONSULTA`. Sección 33c de `probar_clm.js`.

**El robot copia los contratos del Excel a Supabase** cada mañana, después de publicar el archivo de
siempre, si existe el secreto `SUPABASE_SECRET_KEY` (sin él no lo intenta). Solo toca la tabla
`contratos` —nunca seguimiento, solicitudes ni bitácora—, actualiza por número sin duplicar y no borra;
y, si existe la hoja, reemplaza de una vez la única fila de `registro_calificaciones`.
Si falla, el archivo de siempre ya se publicó y el último paso del workflow queda en rojo para que
GitHub avise. Del error se imprime solo el estado HTTP y el código: el mensaje de una restricción
incumplida trae la fila entera, y el registro del robot es público. Mientras el Excel sea la fuente,
manda sobre la base: corregir un contrato en Supabase no sirve, el robot lo pisa al día siguiente.
Sección 7 de `probar_robot.py`.

## La mudanza a `gestionfap.fias.org.ec` — `mudanza/`

**Lo que guarda un navegador es de una sola dirección**: al cambiar de dominio, el mismo navegador
empieza en blanco. Así se perdió la biblioteca de Instrumentos en diciembre de 2026 —el navegador
nuevo subió la de fábrica encima de la buena—. Cuatro cosas lo impiden hoy:

- **Nada se sube hasta haber leído la base** (`NUBE.leida`), en Instrumentos y en La Mágica. Si la
  lectura falla no se sube nada y se reintenta; si la base aparece vacía, no se borra lo de aquí: se
  vuelve a subir. En La Mágica, en un navegador nuevo **manda la Hoja de Datos de la nube** y lo
  escrito aquí solo llena lo vacío (`unirCfg()`, que junta las áreas por nombre); y **solo se borra de
  la nube lo que la AC quita** en esa sesión: lo que falta al abrir se trae.
- **La Mágica sube todo lo suyo**: además de la Hoja de Datos y los expedientes, `historial` y
  `tpl:<archivo>` (las plantillas subidas a mano; al abrir se pide solo su huella, no el Word). La
  huella va sobre `jsonEstable()`: con `JSON.stringify` a secas salían «(copia de la nube)» de más.
  **Un campo nuevo en `dataDef()` no es un cambio de la AC**: `completarExp()` completa también lo que llega de
  la base antes de compararlo, y `ANTES_DE_COMPLETAR` reconoce lo ya confirmado. Sin eso, «¿cumplió?» duplicó
  el 30 de diciembre de 2026 todos los procesos de quien abría La Mágica; `quitarCopiasIguales()` quita las copias
  idénticas a su original y deja las que difieren en algo.
- **`mudanza/index.html` pasa el trabajo con un botón.** En la dirección vieja guarda una copia entera
  (`CLAVES`, lista blanca: ni la frase ni la sesión) en la fila `mudanza:<navegador>` de `magica`, **la
  vuelve a leer para comprobarla**, y abre por detrás La Mágica, Instrumentos y el CLM para que suban
  con sus propias reglas. Solo si todo quedó ofrece pasar; no borra nada. En la nueva baja lo de cada
  herramienta y pone lo que ninguna sube sola (Calificador, Planificador), sin pisar lo que haya. Una
  herramienta que guarde algo nuevo solo en el navegador: su clave va a `CLAVES` y a `ponerSueltas()`.
- **`supabase/13_versiones.sql`**: lo que se pisa o se borra en `magica` e `instrumentos` queda en
  `versiones` 60 días (una por hora). Se devuelve con `select public.recuperar_version(<id>);`.

`mudanza/aviso.js` muestra en las direcciones viejas el botón «Pasa tu trabajo a la nueva dirección», arriba
del menú de La Mágica y del CLM (`.btn-mudanza`, que nace oculto en la plantilla; el script solo lo destapa). No
se puede cerrar: desaparece para siempre cuando la persona pasa su trabajo (`fap_mudanza_lista`). Tiene **un solo
interruptor** (`ACTIVO`). El script lo cargan **solo La Mágica, el CLM y el Calificador**, este último sin botón. Está prendido desde el 29 de diciembre de 2026: quien ya pasó entra directo a la misma pantalla en la
nueva. Apagado, `?mudanza=prueba` lo muestra. El Generador de Instrumentos no es de las ACs: en la
página de la mudanza sale solo a quien está en `acceso_instrumentos`; el Planificador, solo si hay un plan propio. `node scripts/probar_mudanza.js` y la sección 35 de `probar_generador.js`.

## La plataforma de bienes — `bienes/index.html`

**La matriz de bienes es el Excel de la administradora de bienes, y manda él.** El robot la copia
cada mañana a la tabla `bienes` de Supabase (`scripts/copiar_bienes.py`, secreto `BIENES_URL`):
cada fila con sus encabezados tal cual, que la página lee con `bienDesdeFilaFlow()` igual que el
`.xlsx` abierto a mano. Lo único que calcula el robot es la sigla del área, porque es lo que la base
usa para decidir quién ve la fila; las abreviaturas viejas las lee de `SIGLA_ALIAS` de la página y
`probar_bienes.js` compara las dos reglas. El RUC del proveedor no se copia. De la factura, el acta y la foto se copia el
enlace de la celda (`enlace()`): Excel guarda los de OneDrive a medias («../../:b:/g/personal/…») y hay que rehacerlos. Un bien que desaparece
del Excel se borra de la copia solo si la lectura trajo al menos 100.

Quién ve qué lo deciden las reglas de `supabase/09_bienes.sql`, **como en el CLM**: la UO todo, y cada
AC las áreas de sus contratos (`contratos.correo` = su cuenta), que `mis_siglas()` traduce a sigla con la
tabla `area_siglas` (nombre exacto, nada por parecido). Nadie asigna nada a mano; `ac_areas` queda
solo para sumar un área extra en «Accesos», y un nombre de área nuevo en los contratos no da acceso
hasta que se añade a `area_siglas` (Accesos lo avisa). Lo registrado va a `bienes_nuevos` y,
por el Worker (`/api/flujo/bienes`), al flujo que le avisa por correo a la administradora; si el
aviso falla, el registro ya está en la base y ella lo ve en «Revisión». **El Excel se escribe al
aprobar, no al registrar**: «Revisado» manda la fila a `/api/flujo/bienesmatriz` (solo la UO,
secreto `FLUJO_BIENES_MATRIZ`) y solo si el flujo responde marca el estado (`marcarRevision()`), para
no dejar un «revisado» que no llegó al Excel; el flujo no repite una fila con el mismo código. Después, el
Office Script `bienes/acomodar_en_su_area.ts` (lo corre el flujo) lleva la fila al bloque de su área y
renumera la columna A; su regla de sigla es copia de la página (sección 11). Lo registrado que la copia
aún no trae se ve ya en la lista con su estado (`recienRegistrados()`), y deja de sumarse cuando llega. El
código propuesto cuenta también lo registrado y aún no copiado. **Un código no se
repite**: lo impide la base (`bienes_nuevos_codigo`, `codigo_libre()`), y al guardar la página pide antes los
usados del área (`codigos_ocupados()`), porque una AC no ve lo que registró otra persona. **Lo que la UO devuelve
lo corrige quien lo registró** (`corregirRegistro()`): es la misma fila, conserva su código mientras no cambien
área ni tipo, y vuelve a pendiente. El valor pasa por `valorTecleado()`, no por `Number()`: «1.265» es mil. Desde La Mágica, el acta de entrega
de un bien ofrece «Registrar en Bienes» (`registrarEnBienes()`): deja `localStorage
['fap_bienes_precarga']` con una unidad por cosa comprada y su valor con IVA. Cada registro guarda de qué
unidad salió (`_magica`), y al volver se sigue con la que falta (`unidadLibre()`). Pruebas:
`node scripts/probar_bienes.js` y la sección 37 de `probar_generador.js`.

**Se ve y se usa como el CLM** (diciembre de 2026): misma letra (`instrumentos/fuentes/`), mismos colores
y los íconos del CLM (`IC`), y en el teléfono el menú es una fila que se desliza. La AC abre en **Mis
bienes** —cifras que son filtros, y en el teléfono cada bien es una tarjeta— con «Registrar un bien» a
un toque; desde La Mágica abre directo el formulario. El formulario pide primero **lo esencial** y deja
detalle, enlaces, seguro y garantía en «Más datos»; el código y lo que sale solo van al lado
(`tarjetaAutomatica()`), con el botón de registrar. Sí/No y el estado físico son botones (`seg()`). **Lo que se teclea no repinta la página**: valor y fechas solo rehacen la tarjeta de al lado (`.resumen`, `enlazarResumen()`); un `render()` por cifra la hacía saltar.
**Foto y acta que faltan no cuentan como «requiere atención»** (`porCompletar()`, `estadoCorto()`): son
casi toda la matriz y se dicen en una línea, no en etiquetas de color. Sección 8 de `probar_bienes.js`.
**La etiqueta QR sale al registrar** (`abrirEtiqueta()`) y desde «Lo que registré»: lo recién registrado no
está en la copia de la matriz hasta el día siguiente, y la etiqueta se pega con el bien en la mano. Sección 9.
**El panel de la UO lleva el mapa del CLM** (`mapaAreas()`): un círculo por sigla —su área crece con el valor,
rojo si hay algo urgente— que abre la lista de esa área, como las filas. Encuadre, silueta y puntos (`MAP_VIEW`,
`MAP_PATHS`, `GEO`) son copia de los del CLM por sigla; la sección 10 comprueba que no se separen.

## Datos de contratos

**Nunca publiques datos de contratos en claro.** El sitio es público y estático:
`crm/contratos_export.json` va cifrado con AES-256-GCM y lo sobrescribe el robot
diario (`scripts/actualizar_datos.py`); no se edita a mano. El detalle contrato por
contrato tampoco va en los documentos del repositorio — vive en el anexo que genera
`scripts/plan_renovaciones.py` fuera de aquí.

**Para leer la base desde una terminal** —una persona o una sesión de Claude, sin
que nadie suba el Excel—: `python3 scripts/leer_contratos.py` (resumen),
`--buscar <texto>`, `--json`, y `--fresco` para traer antes lo último que publicó
el robot. La frase va en la variable de entorno `DATA_KEY` y nunca como
argumento; nada se escribe en disco. Los proveedores (RUC) no los lee.

## Los flujos de Power Automate

**Las direcciones de los flujos no van en las páginas.** Llevan su firma (`sig=…`): quien las ve
puede mandar lo que quiera. Viven como secretos del Worker de Cloudflare (`worker.js`:
`FLUJO_DOCS`, `FLUJO_CALIF`, `FLUJO_CENTRAL`, `FLUJO_REGISTRO`) y las páginas llaman a
`/api/flujo/<docs|calif|central|registro>` con su sesión de Microsoft; el Worker la comprueba en
Supabase y exige estar en `personas` (`registro`, además, ser de la UO). Las firmas que ya
estuvieron en el repositorio están quemadas aunque se borren: hay que **regenerarlas** en Power
Automate. `scripts/probar_worker.js`.

El CLM (documentos y calificaciones), La Mágica (documentos y registro central) y `registro/` ya
no llevan ninguna dirección: llaman a `API_FLUJO + '<nombre>'` con `postFlujo()`, que pone el token
de la sesión. Sin sesión, La Mágica deja el registro central en su cola (`fap_pendientes`) y lo
manda al entrar; `registro/` usa la sesión del CLM (mismo sitio). `probar_clm.js` comprueba que
ninguna de esas páginas vuelva a llevar `powerplatform` ni `sig=`; `bienes/` también va por ahí
(`/api/flujo/bienes`). **Queda fuera** `renovaciones/` (`FLOW_URL`).

`tipoProceso` llega al registro central **en crudo**, sin pasar por `uoTipoForms()`: por eso las
renovaciones se pueden contar aparte, y por eso no conviene mapearlas a «contratación directa».

## Idioma

Todo en español: interfaz, comentarios, mensajes de commit y documentación. Es una
herramienta que usan 20 administradoras contadoras en Ecuador.
