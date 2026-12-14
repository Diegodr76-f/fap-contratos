/*
 * Office Script «Acomodar bien en su área» — lo corre el flujo «A la matriz» después de «Agregar una
 * fila a una tabla». Esa acción solo sabe poner la fila al final; este script la lleva debajo del
 * último bien de su área (antes de la fila de color que separa), copia el nombre del área en la
 * columna B, le da su número secuencial en la A y corre en uno los números de lo que queda debajo.
 *
 * Se pega tal cual en Excel para la web: Automatizar → Nuevo script. Guía en SIGUIENTES_PASOS.md.
 * Si el área todavía no tiene bienes en esa hoja, la fila se queda al final, con su A y su B y, encima,
 * una fila de color como las que separan las áreas.
 * Correrlo dos veces con el mismo código no mueve nada: si la fila ya está en su área, la deja.
 *
 * SIGLA_ALIAS y siglaDeCodigo() son copia de bienes/index.html; probar_bienes.js (sección 11)
 * comprueba que no se separen y prueba ubicar() con la matriz.
 */
const SIGLA_ALIAS: { [s: string]: string } = {
  'RMPCPS': 'REVISICOF',
  'REVISIC': 'REVISICOF',
  'RVSMEM': 'REVISMEM',
  'RPFMCPSE': 'RMPSE',
  'REMCHU': 'REMCH',
  'RECM': 'RCM',
  'ANRPV': 'ANRPL'
};

function siglaDeCodigo(cod: string, ubicacion: string): string {
  const partes = String(cod || '').replace(/[\s\n]+/g, '-').split('-').filter((p) => p !== '');
  let s = partes.length > 1 ? partes[1] : '';
  if (/^\d+$/.test(s) && partes.length > 2) s = partes[0].replace(/^\d+/, '') || partes[2];
  s = SIGLA_ALIAS[s] || s;
  if (s === 'RVSP' && /pambilar/i.test(String(ubicacion || ''))) s = 'RVSEP';
  return s || '—';
}

/* Dónde está la fila nueva y debajo de cuál va. Índices de la hoja contando desde 0 (fila 1 = 0).
 * destino = -1: el área no tiene otros bienes en esta hoja, se queda donde está. */
function ubicar(filas: (string | number | boolean)[][], colUbic: number, codigo: string, sigla: string): { nueva: number, destino: number } {
  const cod = String(codigo).trim();
  let nueva = -1;
  for (let i = filas.length - 1; i > 0; i--) if (String(filas[i][2]).trim() === cod) { nueva = i; break; }
  let destino = -1;
  for (let i = 1; i < filas.length; i++) {
    if (i === nueva || String(filas[i][2]).trim() === '') continue;
    if (siglaDeCodigo(String(filas[i][2]), colUbic >= 0 ? String(filas[i][colUbic]) : '') === sigla) destino = i;
  }
  // Ya está dentro de su área (otro bien de la misma área va debajo): no se toca.
  if (destino > nueva) destino = nueva;
  return { nueva: nueva, destino: destino };
}

/* «Fecha de baja» y «Motivo de baja» de la tabla de Activos traen de otro libro una fórmula de
 * depreciación rota (#REF!) que toda fila nueva hereda, y como la depreciación y el valor residual
 * preguntan si hay fecha de baja, se rompen todas. Un bien recién registrado no está dado de baja:
 * si esas dos celdas quedaron en error se vacían, y la depreciación se calcula sola. */
function limpiarBaja(ws: ExcelScript.Worksheet, encabezados: (string | number | boolean)[], fila: number) {
  const quitar = (t: string) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  ['FECHA DE BAJA', 'MOTIVO DE BAJA'].forEach((nombre) => {
    const c = encabezados.findIndex((h) => quitar(String(h)).indexOf(nombre) === 0);
    if (c < 0) return;
    const letra = c < 26 ? String.fromCharCode(65 + c) : String.fromCharCode(64 + Math.floor(c / 26)) + String.fromCharCode(65 + (c % 26));
    const celda = ws.getRange(letra + fila + ':' + letra + fila);
    if (String(celda.getValues()[0][0]).charAt(0) === '#') celda.clear(ExcelScript.ClearApplyTo.contents);
  });
}

function main(workbook: ExcelScript.Workbook, hoja: string, codigo: string, sigla: string, area: string): string {
  // Un for y no .filter: Office Scripts no admite callbacks sobre lo que devuelve la API (filterAsync).
  let ws: ExcelScript.Worksheet | undefined;
  for (const w of workbook.getWorksheets()) if (w.getName().trim() === String(hoja).trim()) ws = w;
  if (!ws) return 'No encontré la hoja ' + hoja;
  const usado = ws.getUsedRange(true);
  const ultima = usado.getRowIndex() + usado.getRowCount();
  const filas = ws.getRange('A1:AT' + ultima).getValues();
  const colUbic = filas[0].map((h) => String(h).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()).indexOf('UBICACION');
  // El código manda: la sigla sale de él con la misma regla de la página, y lo que llegue en `sigla`
  // solo sirve si el código no la trae. Así un campo vacío en el flujo no deja la fila en el limbo.
  const deCodigo = siglaDeCodigo(String(codigo), '');
  const siglaFila = deCodigo !== '—' ? deCodigo : String(sigla);
  // Si el código ya estaba (se aprobó dos veces), la fila de este turno sobra: se quita y listo.
  const iguales: number[] = [];
  filas.forEach((f, i) => { if (i > 0 && String(f[2]).trim() === String(codigo).trim()) iguales.push(i); });
  if (iguales.length > 1) {
    const r = iguales[iguales.length - 1] + 1;
    ws.getRange(r + ':' + r).delete(ExcelScript.DeleteShiftDirection.up);
    return 'El código ya estaba: se quitó la fila repetida ' + r;
  }
  const u = ubicar(filas, colUbic, codigo, siglaFila);
  if (u.nueva < 0) return 'No encontré el código ' + codigo + ' en ' + hoja;
  // Ya acomodada (o ya numerada a mano): correrlo otra vez no corre los números de nuevo.
  if (u.destino === u.nueva || typeof filas[u.nueva][0] === 'number') return 'Ya estaba en su área';

  let fila = u.nueva + 1;   // en Excel las filas cuentan desde 1
  if (u.destino >= 0 && u.destino !== u.nueva - 1) {
    const dest = u.destino + 2;   // la fila debajo del último bien del área
    // Insertar la fila entera: la tabla se estira y la fila toma el formato del área, que está encima.
    ws.getRange(dest + ':' + dest).insert(ExcelScript.InsertShiftDirection.down);
    const vieja = fila + 1;   // la inserción la empujó una fila
    ws.getRange('C' + dest + ':AT' + dest).copyFrom(ws.getRange('C' + vieja + ':AT' + vieja), ExcelScript.RangeCopyType.formulas);
    ws.getRange(vieja + ':' + vieja).delete(ExcelScript.DeleteShiftDirection.up);
    fila = dest;
  } else if (u.destino < 0) {
    // Área nueva en esta hoja: arriba de la fila va una fila de color, como las que separan las
    // áreas, copiada de la última que haya (Cata puede cambiarle el color si quiere otro).
    let sep = -1;
    for (let i = u.nueva - 1; i > 0; i--) if (String(filas[i][2]).trim() === '' && String(filas[i - 1][2]).trim() !== '') { sep = i + 1; break; }
    if (sep > 0) {
      ws.getRange(fila + ':' + fila).insert(ExcelScript.InsertShiftDirection.down);
      ws.getRange(fila + ':' + fila).copyFrom(ws.getRange(sep + ':' + sep), ExcelScript.RangeCopyType.formats);
      ws.getRange(fila + ':' + fila).getFormat().setRowHeight(ws.getRange(sep + ':' + sep).getFormat().getRowHeight());
      fila = fila + 1;
    }
  }

  // Columna B: el nombre como lo escribe la matriz en esa área. Columna A: el número que sigue.
  let numero = 0;
  for (let i = fila - 2; i > 0; i--) {
    const v = filas[i][0];
    if (typeof v === 'number') { numero = v + 1; break; }
  }
  const nombre = u.destino >= 0 ? String(filas[u.destino][1]) : String(area || '').toUpperCase();
  ws.getRange('A' + fila + ':B' + fila).setValues([[numero || '', nombre]]);

  // Lo de debajo corre su número en uno, solo donde hay número: las filas de color quedan vacías.
  if (numero && fila < ultima) {
    const rango = ws.getRange('A' + (fila + 1) + ':A' + ultima);
    const nums = rango.getValues().map((r) => [typeof r[0] === 'number' ? r[0] + 1 : r[0]]);
    rango.setValues(nums);
  }
  limpiarBaja(ws, filas[0], fila);
  return 'Acomodado en la fila ' + fila;
}
