# Tags de las plantillas del acta

> **Los nombres no se inventan aquí.** El vocabulario de todo el repositorio vive en
> `generador/variables_fap.json`; este documento solo dice cuáles de esas variables envía el
> Calificador y cómo se arman sus bucles. Antes de añadir una etiqueta a una plantilla:
>
> ```bash
> python3 scripts/variables.py --buscar <palabra>          # ¿ya tiene nombre?
> python3 scripts/variables.py "Calificador de ofertas"    # lo propio de esta herramienta
> python3 scripts/variables.py --check                     # ¿las plantillas lo respetan?
> ```
>
> Si el dato es nuevo de verdad, se da de alta en el catálogo **antes** de escribirlo en el Word.

El botón **Acta Word** del Calificador rellena la plantilla que corresponde al esquema,
con `docxtemplater`. Para cambiar el formato: edita el `.docx` en Word conservando los
`{tags}` y reemplaza el archivo en esta carpeta (GitHub) — igual que las plantillas de La
Mágica. Un tag que agregues sin que la herramienta lo envíe queda en blanco (no rompe nada).

## Reglas de oro (bucles)

1. **Repetir una fila de tabla**: `{#lista}` al inicio de la primera celda y `{/lista}` al
   final de la última celda de esa misma fila. Word repite la fila por cada elemento.
2. **Repetir un bloque** (título + tabla + párrafos): `{#lista}` y `{/lista}` cada uno solo
   en su párrafo, antes y después del bloque.
3. **Word no repite columnas.** Por eso la tabla de notas por miembro tiene **4 columnas**
   (`{m1nom}`…`{m4nom}`, `{n1}`…`{n4}`, `{t1}`…`{t4}`, `{e1}`…`{e4}`) y va envuelta en `{#columnasMiembros}` …
   `{/columnasMiembros}` (párrafos propios, antes y después de la tabla): con más de cuatro
   miembros con voz y voto, la tabla se repite con los siguientes cuatro. Las **firmas** son una
   fila de 4 columnas (`{v1nom}` `{v1rol}` `{v1cargo}` … `v4`) con `{#firmasVoto}` al inicio de la
   primera celda y `{/firmasVoto}` al final de la última, que repite la fila; lo mismo
   `{#firmasSinVoto}` con `s1..s4`. Así firman todos, sean los que sean.

## La Mágica usa esta misma acta

`generador/plantillas/5_Acta_adjudicacion.docx` es una copia exacta de
`Acta_de_adjudicacion.docx`: La Mágica la llena con lo que registra la Comisión en su
Momento 2 (`datosActa()`). Si cambias el formato aquí, cópialo allá y corre
`python3 scripts/embeber_plantillas.py`; `node scripts/probar_generador.js` (sección 38) la rellena
y comprueba que no quede nada por elegir.

## Nada se elige en Word

Las actas traían cuadros combinados y casillas ☐ que la AC marcaba a mano —«Presencial /
Virtual», «el/la ordenador/a», «(Memorando / Resolución)», «A tiempo ☐ Extemporánea ☐», la
negociación, «adjudica ☐ / desierto ☐» y la fecha «xx de XX de XX» de la convocatoria—. Hoy todo eso se elige en el Calificador (o lo
decide la calificación) y el Word sale escrito, como en La Mágica:

- `{presencialVirtual}` (cómo sesionó), `{memoTipo}` (Memorando / Resolución) y
  `{elLaOrdenador}` (el ordenador / la ordenadora) — panel 1. Sin lo que no tiene
  respuesta por defecto (sesión, ordenador/a y fecha de convocatoria), «Acta Word» no genera
  y dice qué falta.
- `{asistencia}` dentro de `{#votM}` / `{#sinVoto}`: la del miembro, o la de la sesión.
- `{estado}` dentro de `{#provs}`: «A tiempo» o «Extemporánea» (casilla de cada oferta).
- `{convalidaciones}`, `{ofertasRechazadas}` y `{ofertasNoConsideradas}`: lo que el acta pedía
  «(detallar…)». Las convalidaciones las escribe la Comisión (vacío: «no se solicitaron»); las
  rechazadas salen de «Rechazar» con su motivo, y las no consideradas de los requisitos que no
  cumplió cada oferta. Sin ninguna, «ninguna».
- Firmas: las columnas 2 a 4 van envueltas en `{#v2nom}…{/v2nom}` (y `s2`…`s4`), en párrafos
  propios, con un párrafo vacío al final de la celda: una columna sin miembro no imprime la raya.
  En la cuarta, `{/firmasVoto}` va en ese último párrafo, para no cruzarse con `{/v4nom}`.
- `{#adjudica}…{razonAdjudicacion}…{/adjudica}` y `{#desierto}…{motivoDesierto}…{/desierto}`:
  son filas de tabla; sale solo la que corresponde, ya marcada ☒.
- Bienes: `{^negociacion}☒ No se aplicó negociación.{/negociacion}` o
  `{#negociacion}☒ Se aplicó negociación con el proponente {proveedor}. … {condicionesNegociacion}{/negociacion}`
  (casilla del panel 4, solo con adjudicatario).

Si vuelves a editar el Word, no reintroduzcas ningún control ni ☐:
`node scripts/probar_calificador.js` (sección 5) rellena las dos actas y lo vigila.

---

## Plantilla `Acta_de_adjudicacion.docx` — Bienes / Servicios (Cumple/No cumple)

Datos simples: `{objeto}` `{area}` `{modalidad}` `{presupuesto}` `{presupuestoLetras}` (solo las palabras: `USD {presupuesto} ({presupuestoLetras})`)
`{partida}` `{lineaNombre}` (= `{lineaCod}`+`{lineaNom}`) `{fechaInvitacion}` `{fechaLimite}`
`{fechaAdj}` `{horaSesion}` (hora de inicio) `{horaCierre}` (hora de cierre) `{lugarSesion}`
`{memoNro}` `{fechaInicio}` `{jefe}` (Presidente) `{ac}` (Secretario) `{proveedor}` `{proveedorRuc}`
`{monto}` `{montoLetras}` `{fechaconvocatoria}` `{presencialVirtual}` `{memoTipo}` `{elLaOrdenador}` · condiciones `{#adjudica}`
`{razonAdjudicacion}` `{#desierto}` `{motivoDesierto}` `{#negociacion}` `{condicionesNegociacion}`.

Bucles: `{#items}{miembros}{cargo}{rol}{/items}` (miembros del quórum, sin Presidente/
Secretario — variante antigua) · `{#votM}{nombre}{cargo}{rol}{asistencia}{/votM}` (quórum: voz y voto) ·
`{#sinVoto}{nombre}{cargo}{rol}{asistencia}{/sinVoto}` (quórum: voz sin voto y Secretaría) ·
`{#comision}{nombre}{rol}{cargo}{/comision}` (firmas) · `{#provs}{razon}{fof}{hof}{estado}{/provs}`
(ofertas recibidas — `{fof}` fecha de entrega, `{hof}` hora de entrega) · `{#tecnicos}{razon}{resultado}{#reqs}{req}{res}{/reqs}{/tecnicos}`
(bloque técnico por oferente) · `{#economicos}{razon}{total}{difPresupuesto}{enPresupuesto}{/economicos}`
· `{#prelacion}{orden}{razon}{tec}{eco}{totalPts}{/prelacion}`.

Nota: la plantilla admite el quórum en formato antiguo (`{#items}`, una sola lista) o en el
formato FO-AD-ABC-009 (`{#votM}`/`{#sinVoto}`, separado por si tiene voto). La herramienta
envía datos para los dos a la vez, así que puedes usar cualquiera de las dos formas en Word.

---

## Plantilla `Acta_de_adjudicacion_puntos.docx` — Consultoría (por puntos, formato FO-AD-ABC-009)

Cada miembro con voz y voto califica y se promedia. Datos simples: `{codigoProc}` `{actaNo}`
`{objeto}` `{area}` `{modalidad}` `{presupuesto}` `{presupuestoLetras}` `{fuente}` `{fechaInvitacion}`
`{fechaLimite}` `{fechaAdj}` `{horaSesion}` `{horaCierre}` `{lugarSesion}` `{memoNro}` `{fechaInicio}`
`{umbral}` `{tecMax}` `{puntosTotal}` · nombres de columnas de miembros `{m1nom}` `{m2nom}`
`{m3nom}` `{m4nom}` · adjudicación `{decisionUnica}` `{proveedor}` `{proveedorRuc}`
`{monto}` `{montoLetras}` (el del ganador) `{totalAdj}` · `{partida}` `{lineaNombre}` `{fechaconvocatoria}` `{presencialVirtual}` `{memoTipo}`
`{elLaOrdenador}` · condiciones `{#adjudica}` `{razonAdjudicacion}` `{#desierto}` `{motivoDesierto}`.

Bucles:

- **Quórum / firmas** — `{#votM}{nombre}{cargo}{rol}{asistencia}{/votM}` (voz y voto) y
  `{#sinVoto}{nombre}{cargo}{rol}{asistencia}{/sinVoto}` (voz sin voto y Secretaría).
- **Ofertas recibidas** — `{#provs}{razon}{fof}{hof}{estado}{/provs}` (`{fof}` fecha, `{hof}` hora).
- **Matriz de documentos** — `{#docs}{formulario}{detalle}{res}{/docs}`, envuelta además en
  `{#docsGate}` … `{/docsGate}` (el título "Matriz Cumple o No cumple — entrega de documentos"
  y la tabla completa). Cuando el proceso califica los documentos "Con puntaje" (panel 2,
  selector "Documentos habilitantes") la herramienta manda `docsGate:false` y todo ese bloque
  desaparece del acta — no hace falta tocar nada a mano en Word.
- **Evaluación técnica por oferente** (bloque) — `{#tecOfs}` … `{razon}`, tabla con
  `{#rows}{criterio}{max}{n1}{n2}{n3}{n4}{promedio}{/rows}`, fila total `{t1}{t2}{t3}{t4}`
  `{tecMax}` `{tecProm}`, y `{resultadoTec}` … `{/tecOfs}`.
- **Evaluación económica por oferente** (bloque) — `{#ecoOfs}` … `{razon}` `{ruc}`, la misma
  tabla `{#rows}…{/rows}`, la fila de oferta económica `{e}` `{ecoMax}`, la fila Total
  `{tt1}{tt2}{tt3}{tt4}` `{puntosTotal}` `{totProm}`, `{monto}` `{montoLetras}` `{ahorroTxt}` … `{/ecoOfs}`.

Donde `n1..n4` son las notas de los miembros 1..4 en cada criterio, `t1..t4` sus totales
técnicos, `tt1..tt4` sus totales con la económica, y `{promedio}`/`{tecProm}`/`{totProm}` los
promedios que calcula la herramienta.
