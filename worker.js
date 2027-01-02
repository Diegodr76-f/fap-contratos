/* Intermediario de los flujos de Power Automate, y los correos de bienes.
 *
 * Las direcciones de los flujos llevan su firma (sig=…) dentro: quien las ve puede mandar
 * lo que quiera. Aquí viven como SECRETOS del Worker (Cloudflare → Settings → Variables and
 * Secrets), y las páginas llaman a /api/flujo/<nombre> con su sesión de Microsoft. El Worker
 * comprueba esa sesión en Supabase y, solo si es de alguien registrado en `personas`, reenvía.
 *
 * Todo lo demás (las páginas) lo sirve Cloudflare tal cual; ver wrangler.jsonc.
 */
const SB_URL = 'https://ydbjbrxfejcvtlhcslza.supabase.co';
const SB_KEY = 'sb_publishable_V4aHNDinxcKd66h1DbjJjg_rZvjznGJ';   // la pública: está hecha para ir en páginas
const DOMINIO = '@fias.org.ec';
// Las páginas llaman a gestionfap.fias.org.ec; estas son las otras direcciones del mismo sitio, que
// siguen abiertas mientras alguien tenga el enlace viejo (GitHub Pages y el workers.dev de antes).
const ORIGENES = ['https://diegodr76-f.github.io', 'https://fap-contratos.drodriguez-97d.workers.dev'];
const MAX_BYTES = 100 * 1024 * 1024;   // el tope de Cloudflare (plan gratuito) para lo que se le envía

// nombre en la ruta → secreto que guarda su dirección. `soloUO`: solo la Unidad Operativa.
const FLUJOS = {
  docs:     { secreto: 'FLUJO_DOCS' },       // envío de documentos a la Unidad Operativa (CLM y La Mágica)
  calif:    { secreto: 'FLUJO_CALIF' },      // registro de calificaciones de proveedores (CLM)
  central:  { secreto: 'FLUJO_CENTRAL' },    // registro central de procesos (La Mágica)
  registro: { secreto: 'FLUJO_REGISTRO', soloUO: true },  // contrato firmado → Excel (solo quien registra)
  bienesmatriz: { secreto: 'FLUJO_BIENES_MATRIZ', soloUO: true }  // bien aprobado → fila en la matriz (solo quien revisa)
};

/* Los correos de bienes los manda este Worker (Cloudflare Email Sending, binding EMAIL), sin flujo.
 * La página solo dice de qué registro se trata: el destinatario y el texto salen de la base, leída con la
 * sesión de quien llama, así que nadie puede usar esto para escribirle lo que quiera a otra persona.
 * shortcut: en el plan gratuito de Cloudflare solo llega a direcciones verificadas en la cuenta; para
 * escribirle a cualquiera sin verificarla, plan de pago. */
const REMITENTE = { email: 'avisos@fapcontratos.org', name: 'Bienes FAP' };
const ADMIN_BIENES = 'ctapia@fias.org.ec';
const PAGINA_BIENES = 'https://gestionfap.fias.org.ec/bienes/';
function correoDelBien(r, quien) {
  const d = r.datos || {}, bien = (d.codigo || 'sin código') + ' · ' + (d.descripcion || '');
  const c = r.estado === 'pendiente'
    ? { to: ADMIN_BIENES, replyTo: r.correo, subject: (r.nota ? 'Bien corregido: ' : 'Bien nuevo por revisar: ') + bien,
        text: `${d._usuario || r.correo} ${r.nota ? 'corrigió' : 'registró'} un bien.\n\n${bien}\nÁrea: ${d._area || r.sigla}\nValor con IVA: USD ${d.valor || ''}` +
              (r.nota ? `\nLe habías pedido: ${r.nota}` : '') + `\n\nRevísalo aquí: ${PAGINA_BIENES}` }
    : r.estado === 'corregir'
    ? { to: r.correo, replyTo: quien, subject: 'Hay que corregir un bien: ' + bien,
        text: `Un bien que registraste necesita una corrección.\n\n${bien}\nQué corregir: ${r.nota || '(sin nota)'}\n\nCorrígelo en «Lo que registré»: ${PAGINA_BIENES}` }
    : { to: r.correo, replyTo: quien, subject: 'Tu bien ya está en la matriz: ' + bien,
        text: `El bien que registraste fue revisado y ya está en la matriz.\n\n${bien}\n\nPuedes verlo en ${PAGINA_BIENES}` };
  c.subject = c.subject.replace(/\s+/g, ' ').trim().slice(0, 200);
  return { from: REMITENTE, ...c };
}

function cors(origen) {
  return { 'Access-Control-Allow-Origin': origen, 'Vary': 'Origin',
           'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type',
           'Access-Control-Max-Age': '86400' };
}
const responde = (estado, texto, origen) => new Response(texto, { status: estado, headers: { 'content-type': 'text/plain; charset=utf-8', ...(origen ? cors(origen) : {}) } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/api\/flujo\/([a-z]+)$/);
    const esCorreo = url.pathname === '/api/correo/bien';
    const flujo = esCorreo ? {} : m && Object.prototype.hasOwnProperty.call(FLUJOS, m[1]) ? FLUJOS[m[1]] : null;
    if (!flujo) return new Response('No encontrado', { status: 404 });

    const origen = req.headers.get('Origin');
    if (origen && origen !== url.origin && !ORIGENES.includes(origen)) return new Response('Origen no permitido', { status: 403 });
    const o = origen || url.origin;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(o) });
    if (req.method !== 'POST') return responde(405, 'Solo POST', o);

    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return responde(401, 'Entra con tu cuenta del FIAS', o);
    const largo = Number(req.headers.get('Content-Length') || 0);
    if (largo > MAX_BYTES) return responde(413, 'Demasiado grande', o);

    // ¿Quién es? Lo dice Supabase sobre ese token, no la página.
    let correo = '', rol = '';
    try {
      const u = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token } });
      if (!u.ok) return responde(401, 'La sesión no es válida: vuelve a entrar', o);
      correo = String((await u.json()).email || '').toLowerCase();
      if (!correo.endsWith(DOMINIO)) return responde(403, 'Solo cuentas del FIAS', o);
      const p = await fetch(SB_URL + '/rest/v1/personas?select=rol&email=eq.' + encodeURIComponent(correo), { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token } });
      if (!p.ok) return responde(502, 'No se pudo comprobar tu acceso', o);
      const filas = await p.json();
      if (!filas.length) return responde(403, 'Tu cuenta no está registrada', o);
      rol = filas[0].rol;
    } catch (e) { return responde(502, 'No se pudo comprobar tu acceso', o); }
    if (flujo.soloUO && rol !== 'uo') return responde(403, 'Solo la Unidad Operativa', o);

    if (esCorreo) {
      if (!env.EMAIL) return responde(503, 'El correo no está configurado', o);
      try {
        const id = Number((await req.json()).id);
        if (!Number.isInteger(id)) return responde(400, 'Falta el registro', o);
        const q = await fetch(SB_URL + '/rest/v1/bienes_nuevos?select=correo,sigla,datos,estado,nota&id=eq.' + id, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token } });
        const r = q.ok ? (await q.json())[0] : null;
        if (!r) return responde(404, 'No encontré ese registro', o);
        if (r.estado !== 'pendiente' && rol !== 'uo') return responde(403, 'Solo la Unidad Operativa', o);
        await env.EMAIL.send(correoDelBien(r, correo));
        return responde(200, 'Enviado', o);
      } catch (e) { return responde(502, 'El correo no salió' + (e && e.code ? ' (' + e.code + ')' : ''), o); }
    }

    const destino = env[flujo.secreto];
    if (!destino) return responde(503, 'Este flujo no está configurado', o);
    try {
      const r = await fetch(destino, { method: 'POST', headers: { 'content-type': req.headers.get('content-type') || 'application/json' }, body: req.body });
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain', ...cors(o) } });
    } catch (e) { return responde(502, 'El flujo no respondió', o); }   // sin detalle: el error podría traer la dirección
  }
};
