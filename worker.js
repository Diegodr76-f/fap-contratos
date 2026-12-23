/* Intermediario de los flujos de Power Automate.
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
  bienes:   { secreto: 'FLUJO_BIENES' },     // bien nuevo → correo a la administradora de bienes (bienes/)
  bienesmatriz: { secreto: 'FLUJO_BIENES_MATRIZ', soloUO: true },  // bien aprobado → fila en la matriz (solo quien revisa)
  bienescorreccion: { secreto: 'FLUJO_BIENES_CORRECCION', soloUO: true }  // corrección pedida → correo a la AC (solo quien revisa)
};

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
    const flujo = m && Object.prototype.hasOwnProperty.call(FLUJOS, m[1]) ? FLUJOS[m[1]] : null;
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

    const destino = env[flujo.secreto];
    if (!destino) return responde(503, 'Este flujo no está configurado', o);
    try {
      const r = await fetch(destino, { method: 'POST', headers: { 'content-type': req.headers.get('content-type') || 'application/json' }, body: req.body });
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain', ...cors(o) } });
    } catch (e) { return responde(502, 'El flujo no respondió', o); }   // sin detalle: el error podría traer la dirección
  }
};
