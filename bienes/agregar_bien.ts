/*
 * Office Script «Agregar bien» — lo corre el flujo «A la matriz» cuando la administradora da un bien
 * por revisado. Recibe el bien entero (el JSON que manda la página, en un solo texto) y hace todo:
 * busca las columnas por su título, mete la fila debajo del último bien de su área, le pone el número
 * (A) y el nombre del área (B), escribe las fórmulas de depreciación y corre en uno los números de abajo.
 *
 * No usa las tablas del Excel: da igual si existen, hasta dónde llegan o qué fórmulas arrastran.
 * Se pega tal cual en Excel para la web: Automatizar → Nuevo script. Guía en SIGUIENTES_PASOS.md.
 * Si el área todavía no tiene bienes en esa hoja, la fila va al final, con una fila de color encima.
 * Si el código ya está en la hoja no escribe nada: aprobar dos veces no repite el bien.
 *
 * SIGLA_ALIAS y siglaDeCodigo() son copia de bienes/index.html; probar_bienes.js (sección 11)
 * comprueba que no se separen y corre este mismo archivo contra una hoja de mentira.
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

type Celda = string | number | boolean;

/* Título de la columna (sin tildes, saltos ni signos) → dato del bien. El primero que calce se la queda.
 * T: texto que Excel no debe convertir (el RUC y la cédula pierden el cero; «1-2» se vuelve fecha). F: fecha. */
const COLUMNAS: [string, string, string][] = [
  ['CODIGO QR', '', ''], ['CODIGO', 'codigo', 'T'], ['DESCRIPCION ADICIONAL', 'detalle', ''], ['DESCRIPCION', 'descripcion', ''],
  ['CANTIDAD', 'cantidad', ''], ['TIPO DE BIEN SEGUROS', 'tipoSeguros', ''], ['TIPO DE BIEN SISTEMA', 'tipoContable', ''],
  ['PROYECTO', 'proyecto', ''], ['FECHA DE COMPRA', 'fechaCompra', 'F'], ['DONANTE', 'donante', ''], ['PROVEEDOR', 'proveedor', ''],
  ['RUC', 'ruc', 'T'], ['FACTURA DIGITAL', 'facturaLink', ''], ['N FACTURA', 'factura', 'T'], ['VALOR DEL BIEN', 'valor', ''],
  ['MARCA', 'marca', 'T'], ['MODELO', 'modelo', 'T'], ['NUMERO DE SERIE', 'serie', 'T'], ['CEDULA', 'cedula', 'T'],
  ['NOMBRES Y APELLIDOS', 'custodio', ''], ['INSTITUCION', 'institucion', ''], ['UBICACION', 'ubicacion', ''], ['ACTA ENTREGA', 'acta', ''],
  ['ASEGURADORA', 'aseguradora', ''], ['ASEGURADO', 'asegurado', ''], ['INICIO SEGURO', 'inicioSeguro', 'F'], ['FIN SEGURO', 'finSeguro', 'F'],
  ['NRO DE POLIZA', 'poliza', 'T'], ['GARANTIA TECNICA', 'garantia', ''], ['INICIO GARANTIA', 'inicioGarantia', 'F'],
  ['FIN DE GARANTIA', 'finGarantia', 'F'], ['ESTADO DE GARANTIA', 'estadoGarantia', ''], ['ESTADO FISICO', 'estadoFisico', ''],
  ['VIDA UTIL', 'vida', ''], ['DEPRECIACION LINEAL ANUAL', 'depAnual', ''], ['DEPRECIACION ACUMULADA CAMPO', 'depAcumulada', ''],
  ['DEPRECIACION MENSUAL', 'depMensual', ''], ['VALOR RESIDUAL CAMPO', 'residual', ''], ['FECHA DE BAJA', 'fechaBaja', 'F'],
  ['MOTIVO DE BAJA', 'motivoBaja', ''], ['OBSERVACIONES', 'observaciones', ''], ['FOTOGRAFIA', 'foto', '']
];

function limpio(s: Celda): string {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function letra(c: number): string {
  return c < 26 ? String.fromCharCode(65 + c) : String.fromCharCode(64 + Math.floor(c / 26)) + String.fromCharCode(65 + (c % 26));
}

// «2026-12-30» → el número con que Excel guarda ese día (así no depende del idioma del Excel).
function fecha(s: string): Celda {
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) + 25569 : s;
}

/* La fila lista para escribir. Las columnas automáticas van como fórmula propia, con las cuentas de
 * la matriz: las que arrastran sus tablas apuntan a otros libros y muchas dan #REF!. Una columna
 * que no se reconoce (el QR, los cortes de diciembre) queda vacía. */
function filaDelBien(encabezados: Celda[], bien: { [k: string]: Celda }, fila: number): { valores: Celda[], tipos: string[] } {
  const donde: { [k: string]: string } = {};
  const campos: string[] = [];
  const tipos: string[] = [];
  encabezados.forEach((h, i) => {
    const t = limpio(h);
    const def = COLUMNAS.find((x) => t.indexOf(x[0]) === 0 && (x[1] === '' || donde[x[1]] === undefined));
    campos.push(def ? def[1] : '');
    tipos.push(def ? def[2] : '');
    if (def && def[1]) donde[def[1]] = letra(i) + fila;
  });
  ['codigo', 'descripcion', 'valor', 'fechaCompra'].forEach((k) => {
    if (donde[k] === undefined) throw new Error('No encontré la columna de «' + k + '» en la primera fila de la hoja');
  });
  const formulas: { [k: string]: string } = {};
  const d = donde;
  if (d.finGarantia && bien.finGarantia) formulas.estadoGarantia = '=IF(' + d.finGarantia + '<TODAY(),"Caducado","Vigente")';
  if (d.vida && d.depAnual && d.depAcumulada && Number(bien.vida) > 0) {
    formulas.depAnual = '=' + d.valor + '/' + d.vida;
    formulas.depMensual = '=' + d.depAnual + '/12';
    formulas.depAcumulada = '=MIN(' + d.depAnual + '/12*MAX(0,(YEAR(TODAY())-YEAR(' + d.fechaCompra + '))*12+MONTH(TODAY())-MONTH(' + d.fechaCompra + ')+1),' + d.valor + ')';
    formulas.residual = '=' + d.valor + '-' + d.depAcumulada;
  }
  const valores = campos.map((k, i): Celda => {
    if (k === '') return '';
    if (formulas[k]) return formulas[k];
    const v = bien[k];
    if (v === undefined || v === null || v === '') return '';
    if (tipos[i] === 'F') return fecha(String(v));
    // Lo que alguien escribió empezando con «=» o «+» es texto, no una fórmula.
    return typeof v === 'string' && tipos[i] !== 'T' && /^[=+\-@]/.test(v) ? "'" + v : v;
  });
  return { valores: valores, tipos: tipos };
}

function main(workbook: ExcelScript.Workbook, bien: string): string {
  const b: { [k: string]: Celda } = JSON.parse(bien);
  const codigo = String(b.codigo || '').trim();
  const hoja = String(b._hoja || '').trim();
  if (!codigo) throw new Error('El bien llegó sin código');
  // Un for y no .filter: Office Scripts no admite callbacks sobre lo que devuelve la API (filterAsync).
  let ws: ExcelScript.Worksheet | undefined;
  for (const w of workbook.getWorksheets()) if (w.getName().trim() === hoja) ws = w;
  if (!ws) throw new Error('No encontré la hoja ' + hoja);

  const usado = ws.getUsedRange(true);
  const filas: Celda[][] = ws.getRange('A1:AT' + (usado.getRowIndex() + usado.getRowCount())).getValues();
  const titulos = filas[0].map((h) => limpio(h));
  const colCod = titulos.indexOf('CODIGO');
  const colUbic = titulos.indexOf('UBICACION');
  if (colCod < 0) throw new Error('No encontré la columna CODIGO en la hoja ' + hoja);
  const cod = (i: number) => String(filas[i][colCod]).trim();

  // La sigla sale del código, con la misma regla de la página; la que manda la página es el respaldo.
  const deCodigo = siglaDeCodigo(codigo, String(b.ubicacion || ''));
  const sigla = deCodigo !== '—' ? deCodigo : String(b._sigla || '');
  let ultima = 0;    // el último bien de la hoja
  let vecina = -1;   // el último bien de su área
  for (let i = 1; i < filas.length; i++) {
    if (cod(i) === '') continue;
    if (cod(i) === codigo) return 'El código ' + codigo + ' ya estaba en la fila ' + (i + 1);
    ultima = i;
    if (siglaDeCodigo(cod(i), colUbic >= 0 ? String(filas[i][colUbic]) : '') === sigla) vecina = i;
  }

  // En Excel las filas cuentan desde 1: la que sigue a la fila de índice i es la i + 2.
  const nueva = vecina < 0 && ultima > 0;
  const arriba = vecina >= 0 ? vecina : ultima;
  let fila = arriba + 2;
  const armada = filaDelBien(filas[0], b, nueva ? fila + 1 : fila);   // antes de tocar la hoja: si algo falta, falla aquí
  // Se inserta la fila entera, para que tome el formato del área, que está encima.
  ws.getRange(fila + ':' + fila).insert(ExcelScript.InsertShiftDirection.down);
  if (nueva) {
    // Área nueva en esta hoja: encima va una fila de color, copiada de la última que separe dos áreas
    // (la administradora puede cambiarle el color si quiere otro).
    let sep = -1;
    for (let i = ultima - 1; i > 0; i--) if (cod(i) === '' && cod(i - 1) !== '') { sep = i + 1; break; }
    ws.getRange((fila + 1) + ':' + (fila + 1)).insert(ExcelScript.InsertShiftDirection.down);
    if (sep > 0) {
      ws.getRange(fila + ':' + fila).copyFrom(ws.getRange(sep + ':' + sep), ExcelScript.RangeCopyType.formats);
      ws.getRange(fila + ':' + fila).getFormat().setRowHeight(ws.getRange(sep + ':' + sep).getFormat().getRowHeight());
    }
    fila = fila + 1;
    ws.getRange(fila + ':' + fila).copyFrom(ws.getRange((arriba + 1) + ':' + (arriba + 1)), ExcelScript.RangeCopyType.formats);
  }

  let numero = 0;
  for (let i = arriba; i > 0; i--) { const v = filas[i][0]; if (typeof v === 'number') { numero = Math.floor(v) + 1; break; } }
  armada.valores[0] = numero || '';
  armada.valores[1] = vecina >= 0 ? filas[vecina][1] : String(b._area || '').toUpperCase();
  armada.tipos.forEach((t, i) => {
    if (t) ws!.getRange(letra(i) + fila + ':' + letra(i) + fila).setNumberFormat(t === 'T' ? '@' : 'dd/mm/yyyy');
  });
  ws.getRange('A' + fila + ':AT' + fila).setValues([armada.valores]);

  // Lo de debajo corre su número en uno, solo donde hay número: las filas de color quedan vacías.
  if (numero && arriba + 1 < filas.length) {
    const desde = fila + 1;
    const nums = filas.slice(arriba + 1).map((f) => [typeof f[0] === 'number' ? f[0] + 1 : f[0]]);
    ws.getRange('A' + desde + ':A' + (desde + nums.length - 1)).setValues(nums);
  }
  return codigo + ' quedó en la fila ' + fila + ' de ' + hoja;
}
