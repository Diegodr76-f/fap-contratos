/* Una base Supabase de mentira para probar bienes/ sin red: tablas en memoria, con las reglas de
 * supabase/09_bienes.sql hechas a mano (quién ve qué). La usan scripts/probar_bienes.js y, para
 * sacar capturas, cualquier script que la inyecte en la página. Tiene que ser una sola función
 * sin nada de fuera: se pasa al navegador con toString().
 *
 *   window.supabase = supabaseFalso(bd, 'ana@fias.org.ec')
 *   bd = {personas:{correo:{rol,nombre}}, ac_areas:[], bienes:[], bienes_nuevos:[], contratos:[], llamadas:[],
 *         area_siglas:{'nombre del área en contratos':'SIGLA'}}
 *   bd.falla = true → toda escritura falla como sin red.
 */
function supabaseFalso(bd, correo) {
  var yo = correo && bd.personas[correo], esUo = !!(yo && yo.rol === 'uo');
  // Como mis_siglas() de 09_bienes.sql: las asignadas a mano y las de las áreas de sus contratos.
  var misSiglas = function () {
    var s = bd.ac_areas.filter(function (a) { return a.correo === correo; }).map(function (a) { return a.sigla; });
    (bd.contratos || []).forEach(function (c) { var x = (bd.area_siglas || {})[c.area]; if (c.correo === correo && x && s.indexOf(x) < 0) s.push(x); });
    return s;
  };
  var ve = {
    personas: function (r) { return esUo || r.email === correo; },
    ac_areas: function (r) { return esUo || r.correo === correo; },
    bienes: function (r) { return esUo || misSiglas().indexOf(r.sigla) >= 0; },
    bienes_nuevos: function (r) { return esUo || r.correo === correo; },
    contratos: function (r) { return esUo || r.correo === correo; },
    area_siglas: function () { return true; }
  };
  var tabla = function (t) {
    if (t === 'personas') return Object.keys(bd.personas).map(function (k) { return Object.assign({ email: k }, bd.personas[k]); });
    if (t === 'area_siglas') return Object.keys(bd.area_siglas || {}).map(function (k) { return { nombre: k, sigla: bd.area_siglas[k] }; });
    return bd[t];
  };
  var sinPermiso = { data: null, error: { message: 'new row violates row-level security policy' } };
  var repetido = { data: null, error: { code: '23505', message: 'ese código ya está usado' } };
  var codigoUsado = function (c, salvo) {
    return bd.bienes.some(function (r) { return r.codigo === c; }) || bd.bienes_nuevos.some(function (r) { return r.id !== salvo && r.datos.codigo === c; });
  };
  function consulta(t) {
    var q = { filtros: [], op: 'select', datos: null, uno: false, desde: 0, hasta: Infinity };
    var hacer = function () {
      if (!correo) return { data: null, error: { message: 'permission denied' } };
      var pasa = function (r) { return q.filtros.every(function (f) { return f(r); }); };
      if (q.op !== 'select') { bd.llamadas.push([q.op, t, q.datos]); if (bd.falla) return { data: null, error: { message: 'sin conexión' } }; }
      var filas;
      if (q.op === 'insert') {
        if (t === 'bienes_nuevos' && codigoUsado(q.datos.datos.codigo)) return repetido;
        filas = [].concat(q.datos).map(function (f) { return Object.assign({}, f); });
        for (var i = 0; i < filas.length; i++) {
          var f = filas[i];
          if (t === 'bienes_nuevos') {
            f.correo = f.correo || correo; f.estado = f.estado || 'pendiente';
            if (f.correo !== correo || f.estado !== 'pendiente' || !(esUo || misSiglas().indexOf(f.sigla) >= 0)) return sinPermiso;
            f.id = bd.bienes_nuevos.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
            f.creado = new Date().toISOString(); f.nota = null; f.revisado_por = null; f.revisado_en = null;
          } else if (t === 'ac_areas') { if (!esUo) return sinPermiso; }
          else return sinPermiso;
        }
        Array.prototype.push.apply(bd[t], filas);
      } else if (q.op === 'update') {
        if (t !== 'bienes_nuevos') return { data: q.uno ? null : [], error: q.uno ? { message: 'sin filas' } : null };
        filas = bd[t].filter(pasa);
        // Corregir lo devuelto: solo quien lo registró, y vuelve a quedar pendiente.
        if (q.datos.datos || !esUo) {
          filas = filas.filter(function (r) { return r.correo === correo && r.estado === 'corregir'; });
          if (q.datos.estado !== 'pendiente' || !(esUo || misSiglas().indexOf(q.datos.sigla) >= 0)) return sinPermiso;
          if (filas[0] && codigoUsado(q.datos.datos.codigo, filas[0].id)) return repetido;
          filas.forEach(function (r) { Object.assign(r, q.datos, { revisado_por: null, revisado_en: null }); });
        } else filas.forEach(function (r) { Object.assign(r, q.datos, { revisado_por: correo, revisado_en: new Date().toISOString() }); });
      } else if (q.op === 'delete') {
        if (!(t === 'ac_areas' && esUo)) return { data: null, error: null };
        bd[t] = bd[t].filter(function (r) { return !pasa(r); });
        filas = [];
      } else {
        filas = tabla(t).filter(ve[t]).filter(pasa).slice(q.desde, q.hasta + 1);
      }
      filas = JSON.parse(JSON.stringify(filas));
      return q.uno ? { data: filas[0] || null, error: filas[0] ? null : { message: 'sin filas' } } : { data: filas, error: null };
    };
    var api = {
      select: function () { return api; },
      eq: function (k, v) { q.filtros.push(function (r) { return r[k] === v; }); return api; },
      order: function () { return api; },
      range: function (a, b) { q.desde = a; q.hasta = b; return api; },
      single: function () { q.uno = true; return api; },
      insert: function (d) { q.op = 'insert'; q.datos = d; return api; },
      update: function (d) { q.op = 'update'; q.datos = d; return api; },
      delete: function () { q.op = 'delete'; return api; },
      then: function (ok, mal) { return Promise.resolve().then(hacer).then(ok, mal); }
    };
    return api;
  }
  return {
    createClient: function () {
      return {
        auth: {
          getSession: function () { return Promise.resolve({ data: { session: correo ? { user: { email: correo }, access_token: 'token-' + correo } : null } }); },
          signInWithOAuth: function (o) { bd.llamadas.push(['login', o]); return Promise.resolve({ error: null }); },
          signOut: function () { bd.llamadas.push(['salir']); return Promise.resolve({ error: null }); }
        },
        from: consulta,
        rpc: function (f, a) {
          if (f === 'codigos_ocupados' && correo && (esUo || misSiglas().indexOf(a.s) >= 0)) {
            var de = function (r) { return r.sigla === a.s; };
            return Promise.resolve({ data: bd.bienes.filter(de).map(function (r) { return r.codigo; }).concat(bd.bienes_nuevos.filter(de).map(function (r) { return r.datos.codigo; })), error: null });
          }
          return Promise.resolve(f === 'mis_siglas' && correo ? { data: misSiglas(), error: null } : { data: null, error: { message: 'sin función ' + f } });
        }
      };
    }
  };
}
if (typeof module !== 'undefined') module.exports = supabaseFalso;
