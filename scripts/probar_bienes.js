/* Comprobaciones de la plataforma de bienes (bienes/index.html) con la base nueva, sin red:
 * Supabase de mentira (scripts/supabase_falso.js) con las reglas de supabase/09_bienes.sql.
 *
 *   npm install jsdom
 *   node scripts/probar_bienes.js
 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; } catch (e) { console.error('Falta jsdom: npm install jsdom'); process.exit(1); }
const supabaseFalso = require('./supabase_falso.js');
const RAIZ = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(RAIZ, 'bienes', 'index.html'), 'utf8');
const QR = fs.readFileSync(path.join(RAIZ, 'clm', 'vendor', 'qrcode.js'), 'utf8');
let fallos = 0, n = 0;
const ok = (c, m, x) => { n++; if (c) console.log('  ✓ ' + m); else { fallos++; console.log('  ✗ ' + m + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
const pausa = ms => new Promise(r => setTimeout(r, ms));

// Una fila como la deja el robot: los encabezados del Excel tal cual.
const fila = (codigo, sigla, hoja, desc, valor, extra) => ({
  clave: hoja + '|' + codigo + '|1', codigo, sigla, hoja, corrida: 'r',
  datos: Object.assign({ 'CODIGO': codigo, 'DESCRIPCIÓN': desc, 'VALOR DEL BIEN(INC.IMP)': valor,
    'FECHA DE COMPRA\n(DD/MM/AAA)': '2025-03-10', 'NOMBRES Y APELLIDOS CUSTODIO': 'CUSTODIO ' + sigla,
    'CEDULA CUSTODIO': '1700000001', 'UBICACIÓN': 'Oficina ' + sigla }, extra || {})
});
const nuevaBd = () => ({
  personas: { 'uo@fias.org.ec': { rol: 'uo', nombre: 'Cata' }, 'ana@fias.org.ec': { rol: 'ac', nombre: 'Ana' },
              'rosa@fias.org.ec': { rol: 'ac', nombre: 'Rosa' }, 'nueva@fias.org.ec': { rol: 'ac', nombre: 'Nueva' } },
  ac_areas: [{ correo: 'ana@fias.org.ec', sigla: 'PNS' }, { correo: 'ana@fias.org.ec', sigla: 'REEA' }, { correo: 'rosa@fias.org.ec', sigla: 'PNC' }],
  bienes: [
    fila('02-PNS-001-EC', 'PNS', 'Activos ', 'COMPUTADOR PORTÁTIL', 1265.6),
    fila('02-PNS-002-MA', 'PNS', 'Bienes control', 'GPS', 300),
    fila('02-REEA-028-MA', 'REEA', 'Bienes control', 'BINOCULARES', 198.99),
    fila('02-REEA-030-ME', 'REEA', 'B. para baja APs', 'SILLA', 120),
    fila('02-PNC-001-EC', 'PNC', 'Activos ', 'IMPRESORA', 800)
  ],
  bienes_nuevos: [], llamadas: [],
  contratos: [{ correo: 'rosa@fias.org.ec', area: 'Parque Nacional Cotopaxi' }, { correo: 'rosa@fias.org.ec', area: 'Reserva Biológica El Condor' },
              { correo: 'ana@fias.org.ec', area: 'Parque Nacional Sangay' }, { correo: 'ana@fias.org.ec', area: 'Unidad Operativa FAP' }],
  area_siglas: { 'Parque Nacional Cotopaxi': 'PNC', 'Reserva Biológica El Condor': 'RBEC', 'Parque Nacional Sangay': 'PNS' }
});

async function abrir(correo, op) {
  op = op || {};
  const bd = op.bd || nuevaBd(), flujo = [];
  const dom = new JSDOM(HTML, { url: 'http://localhost/bienes/index.html', runScripts: 'dangerously',
    beforeParse(win) {
      win.supabase = supabaseFalso(bd, correo);
      win.fetch = (u, o) => { flujo.push({ u: String(u), o }); return op.flujoFalla ? Promise.reject(new Error('sin red')) : Promise.resolve({ ok: true, status: op.estado || 200, text: () => Promise.resolve('') }); };
      win.scrollTo = () => {}; win.open = () => {};
      win.eval(QR);   // la página lo carga con <script src>, que jsdom no sigue
      Object.keys(op.ls || {}).forEach(k => win.localStorage.setItem(k, op.ls[k]));
    } });
  const w = dom.window;
  for (let i = 0; i < 100 && !w.document.querySelector('.navitem,.gate'); i++) await pausa(10);
  await pausa(20);
  w._bd = bd; w._flujo = flujo;
  return w;
}
const ir = async (w, vista) => { w.document.querySelector('.navitem[data-v="' + vista + '"]').click(); await pausa(5); };
const texto = w => w.document.body.textContent;
// Llena lo que exige el formulario y envía.
async function registrar(w, campos) {
  const S = w.eval('S');
  Object.assign(S.form, { descripcion: 'MOTOSIERRA', tipoContable: 'MAQUINARIA Y EQUIPO DE CAMPO', valor: '640', fechaCompra: '2026-11-20',
    proveedor: 'Ferretería X', factura: '001-001-000123', custodio: 'JUAN PÉREZ', ubicacion: 'Bodega' }, campos || {});
  await w.eval('enviar()');
  await pausa(10);
}

(async () => {
  console.log('\n1. Una AC con dos áreas ve las dos, y nada más');
  let w = await abrir('ana@fias.org.ec');
  let S = w.eval('S');
  ok(S.sb && S.rol === 'area', 'entra con la base, como AC');
  ok(JSON.stringify(S.siglas.sort()) === '["PNS","REEA"]', 'sus áreas son las de ac_areas', S.siglas);
  ok(S.bienes.length === 4 && S.bienes.every(b => b.sigla !== 'PNC'), 've los 4 bienes de sus dos áreas y ninguno del área de Rosa', S.bienes.length);
  await ir(w, 'bienes');
  ok(!!w.document.querySelector('#fArea'), 'con dos áreas, la lista de sus bienes se filtra por área');
  ok(/2 áreas: PNS, REEA|2 áreas: REEA, PNS/.test(texto(w)), 'el pie dice qué áreas lleva');
  const baja = S.bienes.find(b => b.codigo === '02-REEA-030-ME');
  ok(baja && baja.paraBaja && w.eval('alertasDe')(baja).some(a => a.k === 'parabaja'), 'lo de la hoja «para baja» sale marcado para dar de baja');
  ok(S.bienes.find(b => b.codigo === '02-PNS-001-EC').hoja === 'Activos', 'la hoja «Activos » (con espacio) se reconoce');
  await ir(w, 'registrar');
  const opciones = [...w.document.querySelectorAll('#f-sigla option')].map(o => o.value).filter(Boolean);
  ok(JSON.stringify(opciones.sort()) === '["PNS","REEA"]', 'en el formulario elige solo entre sus áreas', opciones);
  ok(!w.document.querySelector('.navitem[data-v="revision"]') && !w.document.querySelector('.navitem[data-v="areas"]'), 'no ve Revisión ni Accesos');

  console.log('\n2. Registrar: queda en la base y avisa por el Worker');
  S.form.sigla = 'REEA';
  await registrar(w);
  const reg = w._bd.bienes_nuevos[0];
  ok(reg && reg.correo === 'ana@fias.org.ec' && reg.sigla === 'REEA' && reg.estado === 'pendiente', 'queda en bienes_nuevos, a su nombre y pendiente', reg);
  ok(reg && /^02-REEA-\d{3}-/.test(reg.datos.codigo), 'con el código siguiente del área', reg && reg.datos.codigo);
  const llamada = w._flujo.find(f => /api\/correo\/bien$/.test(f.u));
  ok(llamada && llamada.o.headers.Authorization === 'Bearer token-ana@fias.org.ec', 'el aviso va al Worker con la sesión, sin dirección firmada en la página');
  ok(llamada && llamada.o.body === JSON.stringify({ id: reg.id }), 'y solo dice de qué registro se trata: el destinatario y el texto los pone el Worker', llamada && llamada.o.body);
  ok(!/powerplatform|[?&]sig=/.test(HTML), 'la página ya no lleva ninguna dirección de Power Automate');
  ok(S.form.descripcion === '' && S.form.sigla === 'REEA', 'el formulario queda limpio y en la misma área');
  ok(S.enviados.length === 1, '«Lo que registré» lo muestra');
  const recien = S.bienes.find(b => b.codigo === reg.datos.codigo);
  ok(recien && recien.recien === 'pendiente' && w.eval('alertasDe')(recien).some(a => a.t === 'Registrado, por revisar'),
    'y ya está en la lista de sus bienes, marcado «Registrado, por revisar», sin esperar la copia de mañana');

  console.log('\n3. Si algo falla, no se pierde nada');
  w = await abrir('ana@fias.org.ec', { flujoFalla: true });
  w.eval('S').form.sigla = 'PNS';
  await registrar(w);
  ok(w._bd.bienes_nuevos.length === 1, 'sin el correo, el registro igual queda en la base');
  ok(/lo ve en su lista de revisión/.test(texto(w)), 'y se dice que la administradora lo ve igual');
  const bd = nuevaBd(); bd.falla = true;
  w = await abrir('ana@fias.org.ec', { bd });
  w.eval('S').form.sigla = 'PNS';
  await registrar(w, { descripcion: 'BOTE' });
  ok(w.eval('S').form.descripcion === 'BOTE' && !w._flujo.length, 'si la base no responde, lo escrito sigue en el formulario y no se avisa nada');
  w = await abrir('ana@fias.org.ec');
  w.eval('S').form.sigla = 'PNC';   // a la fuerza: el área de Rosa
  await registrar(w);
  ok(!w._bd.bienes_nuevos.length, 'la base no deja registrar en un área ajena');

  console.log('\n4. La Unidad Operativa ve todo, revisa y asigna');
  const bd4 = nuevaBd();
  bd4.bienes_nuevos.push({ id: 1, creado: '2026-12-10T10:00:00Z', correo: 'ana@fias.org.ec', sigla: 'PNS', estado: 'pendiente',
    datos: { codigo: '02-PNS-003-MA', descripcion: 'MOTOSIERRA', valor: 640, _usuario: 'Ana' } });
  w = await abrir('uo@fias.org.ec', { bd: bd4 });
  S = w.eval('S');
  ok(S.rol === 'cata' && S.bienes.length === 6, 've los bienes de todas las áreas, y lo registrado que aún no llega en la copia');
  const bdCopia = nuevaBd(); bdCopia.bienes_nuevos = bd4.bienes_nuevos.slice(); bdCopia.bienes.push(fila('02-PNS-003-MA', 'PNS', 'Activos ', 'MOTOSIERRA', 640));
  const Sc = (await abrir('uo@fias.org.ec', { bd: bdCopia })).eval('S');
  ok(Sc.bienes.filter(b => b.codigo === '02-PNS-003-MA').length === 1 && !Sc.bienes.some(b => b.recien), 'cuando la copia ya lo trae, sale una sola vez, la de la matriz');
  ok(/Revisión\s*1/.test(w.document.querySelector('.navitem[data-v="revision"]').textContent), 'el menú cuenta lo que espera revisión');
  await ir(w, 'revision');
  w.document.querySelector('tr[data-nuevo="1"] td').click();
  ok(/MOTOSIERRA/.test(w.document.querySelector('#modal').textContent) && /02-PNS-003-MA/.test(w.document.querySelector('#modal h3').textContent),
    'en Revisión, tocar un bien abre todos sus datos');
  w.eval('cerrarModal')();
  w.document.querySelector('[data-revmal="1"]').click();
  w.document.querySelector('#nct-1').value = 'Falta la serie';
  w.document.querySelector('[data-revenv="1"]').click(); await pausa(10);
  ok(bd4.bienes_nuevos[0].estado === 'corregir' && bd4.bienes_nuevos[0].nota === 'Falta la serie' && bd4.bienes_nuevos[0].revisado_por === 'uo@fias.org.ec',
    'pide una corrección con su nota', bd4.bienes_nuevos[0]);
  ok(w._flujo.some(f => /api\/correo\/bien$/.test(f.u) && f.o.body === '{"id":1}'), 'y a la AC le va un correo');
  await ir(w, 'areas');
  await pausa(20);
  ok(/Por sus contratos/.test(texto(w)) && /RBEC/.test(texto(w)), 'Accesos muestra las áreas que salen de los contratos', texto(w).slice(0, 400));
  ok(/Unidad Operativa FAP/.test(texto(w)), 'y avisa del área de contrato que no tiene sigla');
  const bdR = nuevaBd(); bdR.ac_areas = [];
  w = await abrir('rosa@fias.org.ec', { bd: bdR });
  S = w.eval('S');
  ok(S.rol === 'area' && S.bienes.length === 1 && S.siglas.join() === 'PNC,RBEC', 'como en el CLM: la AC ve las áreas de sus contratos sin asignarlas a mano', S.siglas);
  w = await abrir('ana@fias.org.ec', { bd: bd4 });
  await ir(w, 'enviados');
  ok(/Corregir/.test(texto(w)) && /Falta la serie/.test(texto(w)), 'la AC ve en «Lo que registré» qué tiene que corregir');
  // Aprobar escribe en la matriz: primero el flujo y, si responde, la base.
  w = await abrir('uo@fias.org.ec', { bd: bd4 }); await ir(w, 'revision');
  bd4.bienes_nuevos.push({ id: 2, creado: '2026-12-10T11:00:00Z', correo: 'ana@fias.org.ec', sigla: 'PNS', estado: 'pendiente',
    datos: { codigo: '02-PNS-004-MA', descripcion: 'GPS', valor: 300, _id: '02-PNS-004-MA|1' } });
  w = await abrir('uo@fias.org.ec', { bd: bd4, flujoFalla: true }); await ir(w, 'revision');
  w.document.querySelector('[data-revok="2"]').click(); await pausa(30);
  ok(bd4.bienes_nuevos[1].estado === 'pendiente', 'si el flujo de la matriz falla, no se marca revisado');
  w = await abrir('uo@fias.org.ec', { bd: bd4, estado: 202 }); await ir(w, 'revision');
  w.document.querySelector('[data-revok="2"]').click(); await pausa(30);
  ok(bd4.bienes_nuevos[1].estado === 'pendiente', 'ni si el flujo contesta 202, que es antes de haber escrito nada');
  w = await abrir('uo@fias.org.ec', { bd: bd4 }); await ir(w, 'revision');
  w.document.querySelector('[data-revok="2"]').click(); await pausa(30);
  const aMatriz = w._flujo.find(f => /api\/flujo\/bienesmatriz$/.test(f.u));
  ok(bd4.bienes_nuevos[1].estado === 'revisado' && aMatriz && JSON.parse(aMatriz.o.body)._id === '02-PNS-004-MA|1' && JSON.parse(aMatriz.o.body)._aprobadoPor === 'uo@fias.org.ec',
    'al aprobar, la fila va a la matriz con su _id original y se marca revisado', aMatriz && aMatriz.o.body);
  ok(w._flujo.some(f => /api\/correo\/bien$/.test(f.u) && f.o.body === '{"id":2}'), 'y después va el correo a la AC que lo registró');

  console.log('\n5. Lo que trae La Mágica');
  const pre = { proceso: 'Compra de equipos', siglas: 'REEA', area: 'Reserva Ecológica El Ángel', proveedor: 'Ferretería X', ruc: '1790000000001',
    fechaCompra: '2026-11-20', tipoBien: 'Bien de control', unidades: [{ descripcion: 'Binoculares', valor: 228.85 }, { descripcion: 'Binoculares', valor: 228.85 }] };
  w = await abrir('ana@fias.org.ec', { ls: { fap_bienes_precarga: JSON.stringify(pre) } });
  S = w.eval('S');
  ok(S.vista === 'registrar' && S.form.descripcion === 'BINOCULARES' && S.form.valor === '228.85' && S.form.sigla === 'REEA' && S.form.proveedor === 'Ferretería X',
    'el formulario llega lleno con la primera unidad', S.form);
  ok(/Unidad\s*1 de 2/.test(texto(w)), 'y dice cuántas unidades faltan');
  await registrar(w, { descripcion: S.form.descripcion, valor: S.form.valor });
  ok(w.eval('S').precargaI === 1 && w.eval('S').form.descripcion === 'BINOCULARES', 'al enviar, pasa a la siguiente unidad');
  await registrar(w, { descripcion: 'BINOCULARES', valor: '228.85' });
  ok(!w.eval('S').precarga && !w.localStorage.getItem('fap_bienes_precarga'), 'con la última, lo traído se suelta');
  ok(w._bd.bienes_nuevos.length === 2 && w._bd.bienes_nuevos[0].datos.codigo !== w._bd.bienes_nuevos[1].datos.codigo, 'dos unidades, dos registros con códigos distintos');
  w = await abrir('rosa@fias.org.ec', { ls: { fap_bienes_precarga: JSON.stringify(pre) } });
  ok(w.eval('S').form.sigla !== 'REEA', 'a otra AC no se le pone un área que no es suya');

  console.log('\n6. Sin áreas o sin sesión');
  w = await abrir('nueva@fias.org.ec');
  ok(/no encontré contratos con ese correo/.test(texto(w)) && /nueva@fias\.org\.ec/.test(texto(w)), 'una cuenta sin contratos ve su correo y a quién pedirlas');
  w = await abrir(null);
  w.document.querySelector('#gMs').click(); await pausa(10);
  ok(w._bd.llamadas.some(l => l[0] === 'login' && l[1].provider === 'azure'), 'sin sesión, entra con Microsoft');

  console.log('\n7. La sigla del robot es la de la página');
  const casos = [['02-REEA-028-MA', ''], ['02-RVSMEM-004-EC', ''], ['02 RPFMS-026-001-EO', ''], ['02-RVSP-010-ME', 'Pambilar, oficina'],
                 ['02-RVSP-010-ME', 'Pasochoa'], ['02-REMCHU-001-ME', ''], ['', ''], ['02-PNSNG-013-BC-EC', ''], ['02-ANRPV-001-EC', ''], ['02-FAP-094-EC', '']];
  w = await abrir(null);
  const js = casos.map(c => w.eval('siglaDeCodigo')(c[0], c[1]));
  const py = JSON.parse(execFileSync('python3', ['-c', `import sys,json; sys.path.insert(0,${JSON.stringify(path.join(RAIZ, 'scripts'))})
import copiar_bienes as c; a=c.alias_de_la_pagina(); print(json.dumps([c.sigla_de_codigo(x,u,a) for x,u in json.loads(sys.argv[1])]))`, JSON.stringify(casos)]).toString());
  ok(JSON.stringify(js) === JSON.stringify(py), 'los mismos casos dan la misma sigla en las dos', { js, py });

  console.log('\n8. Lo que ve primero la AC');
  w = await abrir('ana@fias.org.ec');
  S = w.eval('S');
  ok(S.vista === 'bienes' && !!w.document.querySelector('[data-v2="registrar"]'), 'abre en sus bienes, con «Registrar un bien» a un toque');
  const sinDocs = { codigo: 'X', foto: '', acta: '', custodio: 'A', asegurado: 'SI', finSeguro: '2099-01-01', fechaCompra: '2026-01-01', valor: 100, hoja: 'Bienes control', dep: {} };
  ok(!w.eval('porCompletar')(sinDocs) && /Falta foto y acta/.test(w.eval('estadoCorto')(sinDocs)), 'sin foto ni acta: una línea tranquila, no «requiere atención»');
  ok(w.eval('porCompletar')(Object.assign({}, sinDocs, { custodio: '' })), 'sin custodio sí requiere atención');
  w.document.querySelector('[data-cifra="completar"]').click();
  ok(w.eval('S').filtro.alerta === 'completar', 'la cifra «Requieren atención» filtra la lista');
  w.document.querySelector('[data-v2="registrar"]').click();
  w.document.querySelector('[data-seg="garantia"][data-val="SI"]').click();
  ok(w.eval('S').form.garantia === 'SI' && !!w.document.querySelector('#f-finGarantia'), 'Sí/No es un toque, y con garantía aparece hasta cuándo');

  w.eval('S').errores = {}; w.document.querySelector('#btn-enviar').click(); await new Promise(r => setTimeout(r, 50));
  const antes = Object.keys(w.eval('S').errores).length, campo = w.document.querySelector('#f-factura');
  campo.value = '001-001-1'; campo.dispatchEvent(new w.Event('input'));
  ok(antes > 1 && Object.keys(w.eval('S').errores).length === antes - 1 && !campo.classList.contains('bad') && /Faltan? /.test(w.document.querySelector('#faltan').textContent),
    'lo que se corrige deja de marcarse y de contarse al momento');
  w.document.querySelector('#f-tipoContable').value = 'EQUIPO DE COMPUTACIÓN'; w.document.querySelector('#f-tipoContable').dispatchEvent(new w.Event('change'));
  const valor = w.document.querySelector('#f-valor'), pagina = w.document.querySelector('.content');
  valor.value = '1265'; valor.dispatchEvent(new w.Event('input'));
  ok(w.document.querySelector('#f-valor') === valor && w.document.querySelector('.content') === pagina && /Activo fijo/.test(w.document.querySelector('.resumen').textContent),
    'escribir el valor no repinta la página (no salta): solo cambia la tarjeta de al lado');
  w.document.querySelector('#btn-limpiar').click();
  ok(w.eval('S').form.valor === '', 'y los botones de la tarjeta siguen funcionando');

  console.log('\n9. La etiqueta QR sale al registrar');
  w = await abrir('ana@fias.org.ec');
  await registrar(w, {});
  const cod = w.eval('S').enviados[0] && w.eval('S').enviados[0].codigo;
  ok(cod && w.document.querySelector('#modal .etiqueta .cod') && w.document.querySelector('#modal .etiqueta .cod').textContent === cod && !!w.document.querySelector('#modal svg'),
    'al registrar aparece la etiqueta con el QR del código nuevo', cod);
  w.eval('cerrarModal')(); w.document.querySelector('.navitem[data-v="enviados"]').click();
  w.document.querySelector('[data-qr="0"]').click();
  ok(w.document.querySelector('#modal .etiqueta .cod').textContent === cod, 'y se vuelve a sacar desde «Lo que registré»');

  console.log('\n10. El mapa del panel de la UO');
  w = await abrir('uo@fias.org.ec');
  const pts = [...w.document.querySelectorAll('.map-pt')].map(c => c.dataset.area).sort();
  ok(pts.join() === 'PNC,PNS,REEA', 'un círculo por área con bienes', pts);
  w.document.querySelector('.map-pt[data-area="REEA"]').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' }));
  ok(w.eval('S').vista === 'bienes' && w.eval('S').filtro.area === 'REEA', 'tocar un área (o Enter) abre la lista de esa área');
  // Los puntos son los del mapa del CLM: si uno se mueve allá, se mueve aquí.
  const CLM = fs.readFileSync(path.join(__dirname, '..', 'clm', 'index.html'), 'utf8');
  const clave = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const geoClm = {}; for (const m of CLM.matchAll(/\{n:"([^"]+)",\s*lat:\s*(-?[\d.]+),\s*lon:\s*(-?[\d.]+)/g)) geoClm[clave(m[1])] = [+m[2], +m[3]];
  geoClm[clave('Refugio de Vida Silvestre Estuario del Río Esmeraldas')] = geoClm[clave('Refugio de Vida Silvestre Estuario Río Esmeraldas')];
  geoClm[clave('Parque Nacional Río Negro Sopladora')] = geoClm[clave('Parque Nacional Río Negro Sopladora Tinajillas Río Gualaceño')];
  const GEO = w.eval('GEO'), AREAS = w.eval('AREAS');
  const distintos = AREAS.filter(a => a.s !== 'RPFMS' && a.s !== 'FAP' && String(geoClm[clave(a.n)]) !== String(GEO[a.s])).map(a => a.s);
  ok(!distintos.length && AREAS.every(a => GEO[a.s] || a.s === 'FAP'), 'cada área tiene su punto, el mismo del mapa del CLM', distintos);
  ok(w.eval('MAP_PATHS').ec === (CLM.match(/ec:"([^"]+)"/) || [])[1], 'y la misma silueta del Ecuador');

  console.log('\n11. El script que agrega el bien a la matriz, en su área');
  // Se corre el .ts de verdad (sin tipos) contra una hoja de mentira: lo que importa es no
  // desordenar la matriz de la administradora, sobre todo los números de la columna A.
  const vm = require('vm');
  const TS = require('node:module').stripTypeScriptTypes(fs.readFileSync(path.join(RAIZ, 'bienes', 'agregar_bien.ts'), 'utf8'));
  const col = l => l.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const hojaFalsa = (nombre, celdas) => {
    const ws = { getName: () => nombre };
    const rango = dir => {
      let m = dir.match(/^(\d+):(\d+)$/), f0, f1, c0, c1;
      if (m) { f0 = +m[1] - 1; f1 = +m[2] - 1; c0 = 0; c1 = 45; }
      else { m = dir.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/); c0 = col(m[1]); f0 = +m[2] - 1; c1 = col(m[3]); f1 = +m[4] - 1; }
      const fila = i => { while (celdas.length <= i) celdas.push(Array(46).fill('')); return celdas[i]; };
      return {
        getValues: () => { const r = []; for (let i = f0; i <= f1; i++) r.push(fila(i).slice(c0, c1 + 1)); return r; },
        setValues: v => v.forEach((r, i) => r.forEach((x, j) => { fila(f0 + i)[c0 + j] = x; })),
        insert: () => celdas.splice(f0, 0, Array(46).fill('')),
        delete: () => celdas.splice(f0, 1),
        copyFrom: () => {},   // solo se copian formatos
        getRowIndex: () => f0, getRowCount: () => f1 - f0 + 1,
        setNumberFormat: f => { (ws.formatos = ws.formatos || {})[dir] = f; },
        getFormat: () => ({ getRowHeight: () => 13.5, setRowHeight: () => {} })
      };
    };
    ws.getRange = rango; ws.getUsedRange = () => rango('A1:AT' + celdas.length);
    return ws;
  };
  const ctx = vm.createContext({ ExcelScript: { InsertShiftDirection: { down: 'down' }, DeleteShiftDirection: { up: 'up' }, RangeCopyType: { formats: 'fmt' } } });
  vm.runInContext(TS, ctx);
  w = await abrir(null);
  ok(JSON.stringify(vm.runInContext('SIGLA_ALIAS', ctx)) === JSON.stringify(w.eval('SIGLA_ALIAS')), 'las abreviaturas viejas son las de la página');
  const casosTs = casos.map(c => ctx.siglaDeCodigo(c[0], c[1]));
  ok(JSON.stringify(casosTs) === JSON.stringify(js), 'y la sigla sale igual que en la página', casosTs);
  // Los títulos de la matriz de verdad, con sus saltos de línea y paréntesis.
  const TIT = ['NÚMERO SECUENCIAL', 'NOMBRE DEL ÁREA PROTEGIDA', 'CODIGO', 'DESCRIPCIÓN', 'DESCRIPCIÓN(ADICIONAL)', 'CANTIDAD', 'TIPO DE BIEN SEGUROS ', 'TIPO DE BIEN  SISTEMA CONTABLE',
    'PROYECTO (FIAS-FEIG-FAP-PASF-CONSERVA AVES-BIOECONOMIA)', 'FECHA DE COMPRA\n(DD/MM/AAA)', 'DONANTE', 'PROVEEDOR', 'RUC DE PROVEEDOR', 'N° Factura\n*001-001-0001*/ACTA DE DON ACIÓN', 'FACTURA DIGITAL',
    'VALOR DEL BIEN(INC.IMP)', 'MARCA', 'MODELO', 'NUMERO DE SERIE', 'CEDULA CUSTODIO', 'NOMBRES Y APELLIDOS CUSTODIO', 'INSTITUCIÓN', 'UBICACIÓN', 'ACTA ENTREGA \n(link de share point)', 'ASEGURADO (SI/NO)',
    'INICIO SEGURO', 'FIN SEGURO', 'ASEGURADORA', 'NRO DE POLIZA', 'GARANTIA TECNICA (SI-NO-N/A)', 'INICIO GARANTIA\n(FECHA)', 'FIN DE GARANTIA\n(FECHA)', 'ESTADO DE GARANTIA\n(VIGENTE-CADUCADA-NA)',
    'Estado físico detallado\n(BUENO-MALO-REGULAR)', 'Vida útil estimada (AÑOS)', 'Depreciación Lineal Anual (Campo Automatico)', 'Depreciación Acumulada (Campo Automatico)', 'Depreciación Acumulada Diciembre',
    'Depreciación Mensual (Campo Automatico)', 'Valor residual (Campo Automatico)', 'Valor residual diciembre 2025', 'Fecha de baja (SI APLICA)', 'Motivo de baja (SI APLICA)', 'OBSERVACIONES',
    'Fotografía del bien (link en share point)', 'Código QR (Campo Automatico)'];
  const filaM = (a, area, cod, desc) => { const r = Array(46).fill(''); r[0] = a; r[1] = area; r[2] = cod; r[3] = desc; return r; };
  const matriz = () => [TIT.slice(),
    filaM(1, 'RESERVA ECOLÓGICA EL ÁNGEL', '02-REEA-001-MA', 'A'), filaM(2, 'RESERVA ECOLÓGICA EL ÁNGEL', '02-REEA-002-MA', 'B'),
    filaM('', '', '', ''),
    filaM(3, 'PARQUE NACIONAL COTOPAXI', 'FIAS-PNC-001-EO', 'C'), filaM(4, 'PARQUE NACIONAL COTOPAXI', '02-PNC-002-ME ', 'D'),
    filaM('', '', '', ''),
    filaM(5, 'FAP UO', '02-FAP-001-EC', 'E')];
  // El bien, tal como lo arma la página al registrar.
  w = await abrir('ana@fias.org.ec');
  w.eval('S').form.sigla = 'REEA';
  await registrar(w, { ruc: '0201152046001', cedula: '0401351010', modelo: '1-2', detalle: '=1+1', garantia: 'SI', inicioGarantia: '2026-11-20', finGarantia: '2027-11-20', acta: 'https://x.test/acta.pdf' });
  const bienPagina = JSON.parse(JSON.stringify(w._bd.bienes_nuevos[0].datos));
  const agrega = (cel, cambios, hoja) => { const h = hojaFalsa(hoja || 'Activos ', cel); const m = ctx.main({ getWorksheets: () => [h] }, JSON.stringify(Object.assign({}, bienPagina, { _hoja: (hoja || 'Activos').trim() }, cambios))); return { m, h }; };
  const revienta = f => { try { f(); return ''; } catch (e) { return e.message; } };
  let cel = matriz();
  let r = agrega(cel, { codigo: '02-REEA-003-MA' });
  const n3 = cel[3], c3 = t => n3[TIT.findIndex(x => x.startsWith(t))];
  ok(n3[2] === '02-REEA-003-MA' && n3[0] === 3 && n3[1] === 'RESERVA ECOLÓGICA EL ÁNGEL' && /fila 4/.test(r.m), 'la fila nueva va debajo del último bien de su área, con su número y el nombre de la matriz', r.m);
  ok(cel.length === 9 && cel[4][2] === '' && cel.map(f => f[0]).slice(4).join() === ',4,5,,6', 'la fila de color sigue en su sitio y los de abajo corren su número', cel.map(f => f[0]));
  ok(c3('PROVEEDOR') === 'Ferretería X' && c3('N° Factura') === '001-001-000123' && c3('VALOR DEL') === 640 && c3('NOMBRES') === 'JUAN PÉREZ' && c3('ACTA') === 'https://x.test/acta.pdf' && c3('ASEGURADORA') === bienPagina.aseguradora && c3('ASEGURADO') === 'SI',
    'cada dato cae en su columna, que se busca por el título', n3);
  const sinEscribir = TIT.filter((t, i) => i > 1 && n3[i] === '' && !/Diciembre|diciembre|baja|QR/.test(t)).map(t => t.split('\n')[0]);
  ok(sinEscribir.every(t => /MARCA|SERIE|FACTURA DIGITAL|OBSERV|Fotograf/.test(t)), 'y solo queda vacío lo que la AC no llenó', sinEscribir);
  ok(c3('RUC') === '0201152046001' && c3('CEDULA') === '0401351010' && c3('MODELO') === '1-2' && ['M', 'T', 'R'].every(l => r.h.formatos[l + '4:' + l + '4'] === '@'),
    'el RUC y la cédula conservan su cero, y un modelo «1-2» no se vuelve fecha: van como texto', r.h.formatos);
  ok(c3('FECHA DE COMPRA') === 46346 && r.h.formatos['J4:J4'] === 'dd/mm/yyyy', 'la fecha va como fecha de Excel (20/11/2026)', c3('FECHA DE COMPRA'));
  ok(c3('DESCRIPCIÓN(ADICIONAL)') === "'=1+1", 'lo que alguien escribe con «=» no se vuelve fórmula');
  ok(c3('Depreciación Lineal') === '=P4/AI4' && /^=MIN\(AJ4\/12\*/.test(c3('Depreciación Acumulada (')) && c3('Valor residual (') === '=P4-AK4' && n3.every(x => !/\[|#REF/.test(String(x))),
    'la depreciación va con fórmulas de su propia fila, sin apuntar a tablas ni a otros libros', [c3('Depreciación Lineal'), c3('Depreciación Acumulada (')]);
  const intactaAntes = JSON.stringify(cel);
  r = agrega(cel, { codigo: '02-REEA-003-MA' });
  ok(/ya estaba/.test(r.m) && JSON.stringify(cel) === intactaAntes, 'aprobado dos veces no repite la fila ni renumera nada', r.m);
  agrega(cel = matriz(), { codigo: '02-PNC-002-ME' });
  ok(cel.length === 8, 'y reconoce el código aunque en la matriz tenga un espacio de más');
  r = agrega(cel = matriz(), { codigo: '02-DAPOFC-009-EC', _area: 'Dirección de Áreas Protegidas' }, 'Bienes control');
  ok(cel.length === 10 && cel[9][2] === '02-DAPOFC-009-EC' && cel[9][0] === 6 && cel[9][1] === 'DIRECCIÓN DE ÁREAS PROTEGIDAS' && cel[8].every(x => x === '') && c3('VALOR DEL') && cel[9][35] === '=P10/AI10',
    'un área sin bienes en esa hoja va al final, con su número, su nombre y una fila de color encima', cel.slice(8).map(f => f.slice(0, 4)));
  agrega(cel = matriz(), { codigo: '02-FAP-002-EC' });
  ok(cel.length === 9 && cel[8][0] === 6 && cel[8][1] === 'FAP UO', 'si su área es la última, queda al final y toma su nombre');
  cel = matriz(); cel.forEach(f => { f.splice(3, 0, ''); f.pop(); }); cel[0][3] = 'COLUMNA NUEVA';
  agrega(cel, { codigo: '02-REEA-003-MA' });
  ok(cel[3][4] === 'MOTOSIERRA' && cel[3][36] === '=Q4/AJ4', 'si alguien inserta una columna en la matriz, todo se corre con ella', cel[3].slice(0, 6));
  cel = matriz(); cel[0][15] = 'OTRA COSA'; const intacta = JSON.stringify(cel);
  ok(/columna de «valor»/.test(revienta(() => agrega(cel, { codigo: '02-REEA-003-MA' }))) && JSON.stringify(cel) === intacta, 'si falta una columna indispensable, falla diciendo cuál y sin tocar la hoja');
  ok(/No encontré la hoja/.test(revienta(() => agrega(matriz(), { _hoja: 'Otra' }))), 'y si la hoja no existe, también falla: no se marca como revisado');

  console.log('\n12. El valor, el código y las correcciones');
  w = await abrir('ana@fias.org.ec');
  const vt = w.eval('valorTecleado');
  const casosV = [['1.265,60', 1265.6], ['1265,60', 1265.6], ['1265.60', 1265.6], ['1.265', 1265], ['1,265.60', 1265.6], ['1.265.300', 1265300], ['0,5', 0.5], ['0.125', 0.13],
    ['$ 640', 640], ['228.85', 228.85], ['12,5', 12.5], ['', 0], ['abc', 0], ['-5', 0], ['.', 0], ['1.2x', 0]];
  ok(casosV.every(c => vt(c[0]) === c[1]), 'el valor se entiende con coma, con punto y con miles', casosV.map(c => [c[0], vt(c[0])]).filter((c, i) => c[1] !== casosV[i][1]));
  w.eval('S').form.sigla = 'PNS';
  await registrar(w, { valor: '1.265' });
  ok(w._bd.bienes_nuevos[0].datos.valor === 1265 && w._bd.bienes_nuevos[0].datos._hoja === 'Activos', '«1.265» se guarda como 1265, activo fijo');

  // La AC tiene la página abierta y la UO registra en su área: no lo ve, pero no repite el código.
  const bdC = nuevaBd(), ana = await abrir('ana@fias.org.ec', { bd: bdC }), uo = await abrir('uo@fias.org.ec', { bd: bdC });
  uo.eval('S').form.sigla = 'PNS'; await registrar(uo);
  ana.eval('S').form.sigla = 'PNS'; await registrar(ana);
  ok(bdC.bienes_nuevos.map(r => r.datos.codigo).join() === '02-PNS-003-MA,02-PNS-004-MA' && /ya lo había usado otra persona/.test(texto(ana)), 'dos personas en la misma área: códigos distintos, y se dice', bdC.bienes_nuevos.map(r => r.datos.codigo));
  await registrar(ana, { codigoManual: '02-PNS-003-MA' });
  ok(bdC.bienes_nuevos.length === 2 && /ya existe/.test(ana.eval('S').errores.codigo) && ana.eval('S').form.descripcion === 'MOTOSIERRA', 'un código escrito a mano que ya usó otra persona no se guarda, y lo escrito sigue ahí');

  // La AC corrige lo que le devolvieron.
  const bdD = nuevaBd(); w = await abrir('ana@fias.org.ec', { bd: bdD });
  w.eval('S').form.sigla = 'REEA';
  await registrar(w, { tipoContable: 'OTRO', tipoContableOtro: 'Herramienta menor', donante: 'OTRO', donanteOtro: 'GEF', garantia: 'SI', inicioGarantia: '2026-11-20', finGarantia: '2027-11-20' });
  const codD = bdD.bienes_nuevos[0].datos.codigo, datosD = Object.assign({}, bdD.bienes_nuevos[0].datos);
  Object.assign(bdD.bienes_nuevos[0], { estado: 'corregir', nota: 'Falta la serie', revisado_por: 'uo@fias.org.ec' });
  w = await abrir('ana@fias.org.ec', { bd: bdD }); await ir(w, 'enviados');
  w.document.querySelector('[data-corrige="0"]').click();
  ok(/Estás corrigiendo/.test(texto(w)) && /Falta la serie/.test(texto(w)) && w.document.querySelector('#f-tipoContableOtro').value === 'HERRAMIENTA MENOR' && w.document.querySelector('#f-donanteOtro').value === 'GEF',
    'el formulario vuelve lleno, con lo que se pidió corregir');
  const serie = w.document.querySelector('#f-serie'); serie.value = 'ABC-1'; serie.dispatchEvent(new w.Event('input'));
  w.document.querySelector('#btn-enviar').click(); await pausa(30);
  const corrD = bdD.bienes_nuevos[0], cambios = Object.keys(datosD).filter(k => JSON.stringify(datosD[k]) !== JSON.stringify(corrD.datos[k]) && !/^_(id|enviado)$/.test(k));
  ok(bdD.bienes_nuevos.length === 1 && corrD.estado === 'pendiente' && corrD.datos.codigo === codD && cambios.join() === 'serie', 'al guardar es el mismo registro, con su código, otra vez por revisar, y solo cambió la serie', { cambios, corrD });
  ok(w.eval('S').vista === 'enviados' && !w.document.querySelector('[data-corrige]') && w._flujo.length === 1, 'vuelve a «Lo que registré», y la administradora recibe el aviso');
  w = await abrir('uo@fias.org.ec', { bd: bdD }); await ir(w, 'revision');
  ok(/Ya corregido. Pediste: Falta la serie/.test(texto(w)), 'en Revisión se ve qué se había pedido');

  // La Mágica: cerrar a la mitad y volver.
  const bdM = nuevaBd(), pre3 = { fap_bienes_precarga: JSON.stringify(Object.assign({}, pre, { id: 'e1', unidades: [1, 2, 3].map(k => ({ descripcion: 'GPS ' + k, valor: 300 })) })) };
  w = await abrir('ana@fias.org.ec', { bd: bdM, ls: pre3 }); await registrar(w, { descripcion: 'GPS 1' });
  w = await abrir('ana@fias.org.ec', { bd: bdM, ls: pre3 });
  ok(w.eval('S').form.descripcion === 'GPS 2' && /Unidad\s*2 de 3/.test(texto(w)), 'al volver, La Mágica sigue en la unidad que falta', w.eval('S').form.descripcion);
  await registrar(w, { descripcion: 'GPS 2' }); await registrar(w, { descripcion: 'GPS 3' });
  w = await abrir('ana@fias.org.ec', { bd: bdM, ls: pre3 });
  ok(!w.eval('S').precarga && /Ya están registradas todas/.test(texto(w)) && bdM.bienes_nuevos.length === 3, 'y si ya están todas, lo dice y no las repite');

  // Los enlaces de la factura, el acta y la foto.
  const casosE = [['../../../../../../:b:/g/personal/x_fias_org_ec/ABC?e=1', '02-PNS-001.pdf'], ['https://usc-excel.officeapps.live.com/:i:/r/personal/x/F.jpg?e=2', 'Ver'],
    ['file:///C:\\Users\\c\\:b:\\g\\personal\\x\\DEF?e=3', 'Ver'], ['https://drive.google.com/x', 'Ver'], ['../1. FACTURAS/a.pdf', 'a.pdf'], ['../../:b:/g/personal/x/Z', 'https://fiasec-my.sharepoint.com/ya'], [null, 'Verificar']];
  const enl = JSON.parse(execFileSync('python3', ['-c', `import sys,json; sys.path.insert(0,${JSON.stringify(path.join(RAIZ, 'scripts'))})
import copiar_bienes as c; from types import SimpleNamespace as N
print(json.dumps([c.enlace(N(value=t,hyperlink=N(target=d) if d else None)) for d,t in json.loads(sys.argv[1])]))`, JSON.stringify(casosE)]).toString());
  ok(JSON.stringify(enl) === JSON.stringify(['https://fiasec-my.sharepoint.com/:b:/g/personal/x_fias_org_ec/ABC?e=1', 'https://fiasec-my.sharepoint.com/:i:/r/personal/x/F.jpg?e=2',
    'https://fiasec-my.sharepoint.com/:b:/g/personal/x/DEF?e=3', 'https://drive.google.com/x', null, null, null]), 'el robot rehace el enlace de OneDrive que Excel guardó a medias', enl);
  const bdE = nuevaBd(); bdE.bienes[0].datos['ACTA ENTREGA \n(link de share point)'] = 'Verificar'; bdE.bienes[0].datos['FACTURA DIGITAL'] = 'https://fiasec-my.sharepoint.com/a';
  w = await abrir('ana@fias.org.ec', { bd: bdE }); w.eval('abrirFicha')('02-PNS-001-EC');
  ok([...w.document.querySelectorAll('.dl a')].map(x => x.href).join() === 'https://fiasec-my.sharepoint.com/a' && /Verificar \(sin enlace\)/.test(texto(w)), 'un texto sin enlace se muestra como texto, no como un enlace roto');

  console.log(`\n${n - fallos}/${n} comprobaciones bien.`); process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
