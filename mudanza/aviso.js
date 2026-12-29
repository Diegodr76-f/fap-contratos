/* El aviso de la mudanza a gestionfap.fias.org.ec. Lo cargan La Mágica, el CLM y el Calificador, y solo
   hace algo en las direcciones viejas:
     · quien ya pasó su trabajo (mudanza/index.html) entra directo a la misma pantalla en la nueva;
     · a quien no, le ofrece pasarlo.
   ACTIVO apagado: nadie ve nada. Se prende el día del cambio; antes, «?mudanza=prueba» lo muestra. */
(function(){
  var ACTIVO = false;
  var NUEVA = 'https://gestionfap.fias.org.ec';
  var VIEJAS = ['diegodr76-f.github.io', 'fap-contratos.drodriguez-97d.workers.dev'];
  if(VIEJAS.indexOf(location.hostname) < 0 || window.top !== window.self) return;
  var guardado = function(s, k){ try{ return window[s].getItem(k); }catch(e){ return null; } };
  if(ACTIVO && guardado('localStorage', 'fap_mudanza_lista')){
    location.replace(NUEVA + location.pathname.replace(/^\/fap-contratos/, '') + (/[?&]code=/.test(location.search) ? '' : location.search) + location.hash);
    return;
  }
  if((!ACTIVO && !/[?&]mudanza=prueba\b/.test(location.search)) || guardado('sessionStorage', 'fap_mudanza_luego')) return;
  function poner(){
    var d = document.createElement('div');
    d.id = 'aviso-mudanza'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Cambio de dirección');
    d.innerHTML = "<style>#aviso-mudanza{position:relative;z-index:100000;background:#00249C;color:#fff;font:600 14px/1.45 'Titillium Web',system-ui,sans-serif;padding:10px 20px;display:flex;gap:8px 18px;align-items:center;flex-wrap:wrap;flex:none}"
      + "#aviso-mudanza p{margin:0;flex:1 1 280px}#aviso-mudanza a{background:#fff;color:#00249C;font-weight:700;padding:9px 16px;border-radius:8px;text-decoration:none}"
      + "#aviso-mudanza button{all:unset;cursor:pointer;color:#fff;text-decoration:underline;padding:9px 4px}#aviso-mudanza a:focus-visible,#aviso-mudanza button:focus-visible{outline:2px solid #fff;outline-offset:2px}@media print{#aviso-mudanza{display:none}}</style>"
      + "<p>Nos cambiamos a gestionfap.fias.org.ec. Pasa tu trabajo con un botón: aquí no se borra nada.</p><a href='../mudanza/'>Pasar mi trabajo</a><button type='button'>Más tarde</button>";
    d.querySelector('button').onclick = function(){ try{ sessionStorage.setItem('fap_mudanza_luego', '1'); }catch(e){} d.remove(); };
    document.body.insertBefore(d, document.body.firstChild);
  }
  if(document.body) poner(); else document.addEventListener('DOMContentLoaded', poner);
})();
