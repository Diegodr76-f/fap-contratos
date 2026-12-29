/* El botón de la mudanza a gestionfap.fias.org.ec. Lo cargan La Mágica, el CLM y el Calificador, y solo
   hace algo en las direcciones viejas:
     · quien ya pasó su trabajo (mudanza/index.html) entra directo a la misma pantalla en la nueva;
     · a quien no, le muestra el botón del menú (.btn-mudanza, en La Mágica y el CLM), que nace oculto.
   No se puede cerrar: desaparece para siempre al pasar el trabajo.
   ACTIVO en false lo apaga: nadie ve nada ni pasa solo, salvo con «?mudanza=prueba». Prendido el 29 de diciembre de 2026. */
(function(){
  var ACTIVO = true;
  var NUEVA = 'https://gestionfap.fias.org.ec';
  var VIEJAS = ['diegodr76-f.github.io', 'fap-contratos.drodriguez-97d.workers.dev'];
  if(VIEJAS.indexOf(location.hostname) < 0 || window.top !== window.self) return;
  var lista = null; try{ lista = localStorage.getItem('fap_mudanza_lista'); }catch(e){}
  if(ACTIVO && lista){
    location.replace(NUEVA + location.pathname.replace(/^\/fap-contratos/, '') + (/[?&]code=/.test(location.search) ? '' : location.search) + location.hash);
    return;
  }
  if(lista || (!ACTIVO && !/[?&]mudanza=prueba\b/.test(location.search))) return;
  var CEL = 'position:sticky;left:0;z-index:1;box-shadow:0 0 0 6px #fff;align-self:center;margin:0 6px 0 0;width:150px;padding:6px 10px;font-size:12px;line-height:1.25';
  var st = document.createElement('style');
  st.id = 'ver-mudanza';
  st.textContent = ".btn-mudanza{display:block!important;box-sizing:border-box;flex:none;margin:10px 8px 6px;padding:10px 12px;border-radius:9px;background:#FBF1E1;border:1px solid #E9C98F;color:#6B3F06;font-weight:700;font-size:13px;line-height:1.35;text-decoration:none}"
    + ".btn-mudanza:hover{background:#F6E4C4}.btn-mudanza:focus-visible{outline:2px solid #00249C;outline-offset:2px}"
    + ".app-nav .btn-mudanza{margin:0 0 8px}"
    + "@media(max-width:860px){.btn-mudanza{" + CEL + "}}@media(max-width:760px){.app-nav .btn-mudanza{" + CEL + "}}";   // donde cada menú se vuelve una fila
  document.head.appendChild(st);
})();
