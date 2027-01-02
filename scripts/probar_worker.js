/* Comprobaciones del intermediario de flujos (worker.js): quién pasa y quién no, y que la dirección
 * secreta no se escape. Sin red: fetch va simulado.   node scripts/probar_worker.js */
const fs = require('fs'), path = require('path'), os = require('os');
let fallos = 0, n = 0;
const ok = (c, m, x) => { n++; if (c) console.log('  ✓ ' + m); else { fallos++; console.log('  ✗ ' + m + (x !== undefined ? ' → ' + x : '')); } };
const SECRETO = 'https://flujo.ejemplo.test/invoke?sig=SECRETISIMO';

(async () => {
  const f = path.join(os.tmpdir(), 'worker_prueba.mjs'); fs.copyFileSync(path.join(__dirname, '..', 'worker.js'), f);
  const W = (await import(f)).default;
  const personas = { 'ana@fias.org.ec': 'ac', 'uo@fias.org.ec': 'uo', 'otra@gmail.com': 'ac' };
  const tokens = { tAna: 'ana@fias.org.ec', tUO: 'uo@fias.org.ec', tGmail: 'otra@gmail.com', tSinFicha: 'nadie@fias.org.ec' };
  // Lo que la base dejaría leer: la UO todo, y cada AC lo suyo.
  const reg = (correo, estado, nota) => ({ correo, estado, nota, sigla: 'PNS', datos: { codigo: '02-PNS-003-MA', descripcion: 'MOTOSIERRA\nroja', valor: 640, _usuario: 'Ana', _area: 'Sangay' } });
  const registros = { 1: reg('ana@fias.org.ec', 'pendiente'), 2: reg('ana@fias.org.ec', 'corregir', 'Falta la serie'), 3: reg('ana@fias.org.ec', 'revisado'), 4: reg('rosa@fias.org.ec', 'pendiente'), 5: reg('ana@fias.org.ec', 'pendiente', 'Falta la serie') };
  let reenviado = null, caeFlujo = false;
  global.fetch = async (u, op = {}) => {
    u = String(u);
    if (u.includes('/auth/v1/user')) { const c = tokens[(op.headers.Authorization || '').slice(7)]; return c ? new Response(JSON.stringify({ email: c }), { status: 200 }) : new Response('{}', { status: 401 }); }
    if (u.includes('/rest/v1/personas')) { const c = decodeURIComponent(u.split('email=eq.')[1]); return new Response(JSON.stringify(personas[c] ? [{ rol: personas[c] }] : []), { status: 200 }); }
    if (u.includes('/rest/v1/bienes_nuevos')) { const x = registros[u.split('id=eq.')[1]], t = tokens[op.headers.Authorization.slice(7)]; return new Response(JSON.stringify(x && (personas[t] === 'uo' || x.correo === t) ? [x] : []), { status: 200 }); }
    if (u === SECRETO) { if (caeFlujo) throw new Error('falló ' + SECRETO); reenviado = { op, cuerpo: await new Response(op.body).text() }; return new Response('{"ok":true}', { status: 202, headers: { 'content-type': 'application/json' } }); }
    throw new Error('fetch inesperado ' + u);
  };
  const env = { FLUJO_DOCS: SECRETO, FLUJO_REGISTRO: SECRETO };
  const llama = (ruta, { token, origen, metodo = 'POST', cuerpo = '{"a":1}', e = env } = {}) => W.fetch(new Request('https://sitio.test/api/flujo/' + ruta, {
    method: metodo, body: metodo === 'POST' ? cuerpo : undefined, headers: { 'content-type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(origen ? { Origin: origen } : {}) } }), e);
  const tx = async r => (await r.text());

  console.log('\nIntermediario de flujos');
  let r = await llama('docs', { token: 'tAna' });
  ok(r.status === 202 && reenviado && reenviado.cuerpo === '{"a":1}', 'una AC registrada llega al flujo con su contenido', r.status);
  ok(!(await tx(r)).includes('SECRETISIMO'), 'y la respuesta no trae la dirección');
  ok((r.headers.get('Access-Control-Allow-Origin') || '') === 'https://sitio.test', 'sin Origin, responde para el propio sitio');
  r = await llama('docs', { token: 'tAna', origen: 'https://diegodr76-f.github.io' });
  ok(r.status === 202 && r.headers.get('Access-Control-Allow-Origin') === 'https://diegodr76-f.github.io', 'la página de GitHub también puede llamar');
  r = await llama('docs', { token: 'tAna', origen: 'https://malo.example' });
  ok(r.status === 403, 'otro origen no', r.status);
  r = await llama('docs', { token: 'tAna', origen: 'https://fap-contratos.drodriguez-97d.workers.dev' });
  ok(r.status === 202 && r.headers.get('Access-Control-Allow-Origin') === 'https://fap-contratos.drodriguez-97d.workers.dev', 'una página abierta con el enlace viejo (workers.dev) también puede llamar');
  // Las páginas llaman a los flujos por la dirección del FIAS, no por la de workers.dev.
  const paginas = ['clm', 'generador', 'registro', 'bienes'].map(d => [d, fs.readFileSync(path.join(__dirname, '..', d, 'index.html'), 'utf8')]);
  ok(paginas.every(([, h]) => h.includes('https://gestionfap.fias.org.ec/api/flujo/') && !h.includes('workers.dev/api/flujo')),
     'el CLM, La Mágica, el registro y Bienes llaman a gestionfap.fias.org.ec', paginas.filter(([, h]) => !h.includes('https://gestionfap.fias.org.ec/api/flujo/')).map(([d]) => d));
  r = await llama('docs', { metodo: 'OPTIONS', origen: 'https://diegodr76-f.github.io' });
  ok(r.status === 204 && /authorization/.test(r.headers.get('Access-Control-Allow-Headers')), 'la consulta previa del navegador se contesta sin sesión');
  reenviado = null;
  r = await llama('docs'); ok(r.status === 401 && !reenviado, 'sin sesión no pasa');
  r = await llama('docs', { token: 'caducado' }); ok(r.status === 401 && !reenviado, 'con una sesión que Supabase no reconoce, no');
  r = await llama('docs', { token: 'tGmail' }); ok(r.status === 403 && !reenviado, 'una cuenta que no es del FIAS, no');
  r = await llama('docs', { token: 'tSinFicha' }); ok(r.status === 403 && !reenviado, 'una cuenta del FIAS que no está en personas, no');
  r = await llama('docs', { metodo: 'GET', token: 'tAna' }); ok(r.status === 405, 'solo POST');
  r = await llama('no-existe', { token: 'tAna' }); ok(r.status === 404, 'un flujo que no existe, 404');
  r = await llama('constructor', { token: 'tAna' }); ok(r.status === 404, 'ni los nombres que trae todo objeto');
  r = await llama('registro', { token: 'tAna' }); ok(r.status === 403 && !reenviado, 'registrar un contrato: una AC no');
  r = await llama('registro', { token: 'tUO' }); ok(r.status === 202 && reenviado, 'la Unidad Operativa sí');
  reenviado = null; r = await llama('bienesmatriz', { token: 'tAna', e: { FLUJO_BIENES_MATRIZ: SECRETO } });
  ok(r.status === 403 && !reenviado, 'escribir en la matriz de bienes: una AC no');
  r = await llama('bienesmatriz', { token: 'tUO', e: { FLUJO_BIENES_MATRIZ: SECRETO } });
  ok(r.status === 202 && reenviado, 'la Unidad Operativa sí');
  reenviado = null; r = await llama('bienesmatriz'); ok(r.status === 401 && !reenviado, 'sin sesión, no');
  r = await llama('calif', { token: 'tAna' }); ok(r.status === 503 && !(await tx(r)).includes('SECRETISIMO'), 'un flujo sin secreto puesto dice «no configurado»');
  console.log('\nLos correos de bienes');
  let enviado = null;
  const buzon = { EMAIL: { send: async m => { enviado = m; return { messageId: 'x' }; } } };
  const correo = (id, token, e = buzon) => { enviado = null; return W.fetch(new Request('https://sitio.test/api/correo/bien', { method: 'POST', body: JSON.stringify({ id, to: 'otro@fuera.test' }), headers: token ? { Authorization: 'Bearer ' + token } : {} }), e); };
  r = await correo(1, 'tAna');
  ok(r.status === 200 && enviado.to === 'ctapia@fias.org.ec' && enviado.replyTo === 'ana@fias.org.ec' && /02-PNS-003-MA/.test(enviado.subject) && !/\n/.test(enviado.subject) && /640/.test(enviado.text), 'un bien nuevo le llega a la administradora, aunque la página pida otro destinatario', enviado);
  r = await correo(5, 'tAna'); ok(/corregido/.test(enviado.subject) && /Falta la serie/.test(enviado.text), 'uno corregido dice qué se había pedido');
  r = await correo(2, 'tUO'); ok(r.status === 200 && enviado.to === 'ana@fias.org.ec' && /Falta la serie/.test(enviado.text), 'la corrección le llega a la AC que lo registró, con la nota');
  r = await correo(3, 'tUO'); ok(enviado.to === 'ana@fias.org.ec' && /ya está en la matriz/.test(enviado.subject), 'y el aprobado también');
  r = await correo(3, 'tAna'); ok(r.status === 403 && !enviado, 'una AC no manda avisos de revisión');
  r = await correo(4, 'tAna'); ok(r.status === 404 && !enviado, 'ni avisa de un registro ajeno');
  r = await correo(1); ok(r.status === 401 && !enviado, 'sin sesión no sale ningún correo');
  r = await correo('1 or 1=1', 'tAna'); ok(r.status === 400 && !enviado, 'el registro tiene que ser un número');
  r = await correo(1, 'tAna', {}); ok(r.status === 503, 'sin el envío activado dice «no configurado»');
  r = await correo(2, 'tUO', { EMAIL: { send: async () => { throw Object.assign(new Error('x'), { code: 'E_RECIPIENT_PLAN_RESTRICTED' }); } } });
  ok(r.status === 502 && /E_RECIPIENT_PLAN_RESTRICTED/.test(await tx(r)), 'si Cloudflare lo rechaza, dice el motivo');
  caeFlujo = true; r = await llama('docs', { token: 'tAna' });
  ok(r.status === 502 && !(await tx(r)).includes('SECRETISIMO'), 'si el flujo falla, el error no deja ver la dirección', r.status);
  console.log(`\n${n - fallos}/${n} comprobaciones bien.`); process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
