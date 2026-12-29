/* Comprobaciones de la mudanza a gestionfap.fias.org.ec (mudanza/): que la copia llegue completa, que
 * la llegada no pise nada y que nadie pase a la dirección nueva con algo sin subir. La nube va simulada.
 *     npm install jsdom && node scripts/probar_mudanza.js */
const fs=require('fs'), path=require('path'), {JSDOM}=require('jsdom');
const RAIZ=path.dirname(__dirname), lee=f=>fs.readFileSync(path.join(RAIZ,f),'utf8');
let fallos=0, n=0;
const ok=(c,m,x)=>{ n++; if(c) console.log('  ✓ '+m); else { fallos++; console.log('  ✗ '+m+(x!==undefined?' → '+x:'')); } };
const VIEJA='https://diegodr76-f.github.io/fap-contratos/', NUEVA='https://gestionfap.fias.org.ec/';

const filas=[]; let estropea=false;
const acceso=[]; // cuentas con acceso a Instrumentos
const db={ from(tabla){ return {
  upsert(a){ a.forEach(x=>{ x=JSON.parse(JSON.stringify(x)); if(estropea) x.datos.claves.fap_v3='{}'; const i=filas.findIndex(f=>f.dueno===x.dueno&&f.clave===x.clave); i<0?filas.push(x):filas[i]=x; }); return Promise.resolve({}); },
  select(){ const t=[], q={ eq:(c,v)=>(t.push(f=>f[c]===v),q), like:(c,v)=>(t.push(f=>f[c].startsWith(v.replace('%',''))),q), order:()=>q,
    then:(si,no)=>Promise.resolve({data:(tabla==='magica'?filas:tabla==='acceso_instrumentos'?acceso:[{dueno:'ana@ejemplo.org',clave:'pl:1'}]).filter(f=>t.every(g=>g(f)))}).then(si,no) }; return q; } }; } };
function pagina(base,guardado){
  const w=new JSDOM(lee('mudanza/index.html'),{url:base+'mudanza/',runScripts:'dangerously',beforeParse(win){ Object.entries(guardado||{}).forEach(([k,v])=>win.localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))); }}).window;
  w.M.db=db; w.M.correo='ana@ejemplo.org'; w.subirMagica=async()=>{};
  ['magica','instrumentos','clm'].forEach(k=>{ w.ABRIR[k]=async()=>({remove(){}}); });
  return w;
}
const PLAN=(id,nombre)=>({planes:{[id]:{id,nombre,senales:[]}}});
const TRABAJO={ fap_v3:{cfg:{ac:'Ana Ejemplo'},exps:[{id:'e1'},{id:'e2'}]}, fap_historial:[{expId:'e0'}], fap_calificador_v1:{tipo:'puntos',codigo:'FAP-001',oferentes:[]},
  fap_planificador_v1:PLAN('p1','Plan viejo'), fap_generos:{ac:{a:'F'}}, fap_data_key:'LA FRASE', 'sb-x-auth-token':'LA SESION' };

(async()=>{
  console.log('\n1 · Salida');
  let w=pagina(VIEJA,TRABAJO);
  w.M.filas=w.inventario(false); w.M.fase='inicio'; w.pintar();
  const t=w.document.getElementById('app').textContent;
  ok(/2 procesos, 1 cierre en el historial/.test(t)&&/FAP-001/.test(t)&&/1 plan/.test(t)&&!/Instrumentos/.test(t),'dice qué hay en este navegador',t);
  const fabrica={planes:{'fap-renovaciones-2027':{id:'fap-renovaciones-2027',actualizado:/actualizado:"([^"]+)"/.exec(lee('planificador/index.html'))[1]}}};
  ok(!pagina(VIEJA,{fap_planificador_v1:fabrica}).inventario(false).length,'el plan de fábrica no cuenta: una AC no ve el Planificador');
  estropea=true; await w.salir();
  ok(/no llegó completa/.test(w.M.aviso)&&!w.localStorage.getItem('fap_mudanza_lista'),'si la copia no llega igual, lo dice y no deja pasar');
  estropea=false; w.subirMagica=async()=>{ throw new Error('sin señal'); }; await w.salir();
  ok(w.M.fase==='fallo'&&!w.localStorage.getItem('fap_mudanza_lista')&&!/nueva dirección<\/a>/.test(w.document.body.innerHTML.split('<script')[0]),'si una herramienta no terminó de subir, tampoco');
  w.subirMagica=async()=>{}; await w.salir();
  ok(w.M.fase==='listo'&&!!w.localStorage.getItem('fap_mudanza_lista')&&!!w.document.querySelector('a.btn[href="'+NUEVA+'mudanza/"]'),'con todo arriba, ofrece pasar');
  ok(Object.keys(TRABAJO).every(k=>w.localStorage.getItem(k)!==null),'no borra nada de la dirección vieja');
  ok(filas.length===1&&filas[0].datos.claves.fap_v3===w.localStorage.getItem('fap_v3'),'reintentar no llena la nube de copias: una por navegador');
  ok(!/LA FRASE|LA SESION/.test(JSON.stringify(filas)),'ni la frase de la base ni la sesión viajan');

  console.log('\n2 · Llegada');
  w=pagina(NUEVA); await w.llegar();
  ok(w.leerJson('fap_calificador_v1').codigo==='FAP-001'&&w.leerJson('fap_planificador_v1').planes.p1&&w.leer('fap_generos')===JSON.stringify(TRABAJO.fap_generos),'en un navegador en blanco aparece lo que no sube ninguna herramienta');
  ok(w.leer('fap_v3')===null,'los procesos los baja La Mágica con sus reglas, no se ponen a mano');
  w.localStorage.setItem('fap_planificador_v1',JSON.stringify(PLAN('p1','Cambiado aquí'))); await w.llegar();
  ok(Object.keys(w.leerJson('fap_planificador_v1').planes).length===1,'volver a entrar no lo trae otra vez');
  w=pagina(NUEVA,{fap_calificador_v1:{tipo:'puntos',codigo:'NUEVO-9'},fap_planificador_v1:PLAN('p1','Hecho aquí'),fap_generos:'{"x":1}'}); await w.llegar();
  const pl=w.leerJson('fap_planificador_v1').planes;
  ok(w.leerJson('fap_calificador_v1').codigo==='NUEVO-9'&&/FAP-001/.test(w.M.bajar)&&/Descarga la anterior/.test(w.document.body.textContent),'si ya había otra evaluación, no la toca y ofrece descargar la anterior');
  ok(pl.p1.nombre==='Hecho aquí'&&/Plan viejo \(de la dirección anterior\)/.test(pl['p1-ant'].nombre)&&w.leer('fap_generos')==='{"x":1}','un plan que cambió en las dos queda dos veces, no pisado');
  ok(!/Instrumentos/.test(w.document.getElementById('app').textContent),'una AC no ve el Generador de Instrumentos, aunque alguna vez lo haya abierto');
  acceso.push({email:'ana@ejemplo.org'}); w=pagina(NUEVA); await w.llegar(); acceso.length=0;
  ok(/Generador de Instrumentos/.test(w.document.getElementById('app').textContent),'quien tiene acceso, sí');
  filas.length=0; w=pagina(NUEVA); await w.llegar();
  ok(/No encontré nada guardado con ana@ejemplo.org/.test(w.document.body.textContent),'si no hay nada en la nube, lo dice y explica qué hacer');

  console.log('\n3 · El botón en las herramientas');
  const aviso=(host,op)=>{ op=op||{}; const d=new JSDOM('<body></body>').window.document; let va=null;
    const win={}; win.top=op.marco?{}:win; win.self=win;
    new Function('window','location','document','localStorage',lee('mudanza/aviso.js').replace('ACTIVO = false','ACTIVO = '+!!op.activo))(win,{hostname:host,pathname:'/fap-contratos/clm/',search:op.search||'',hash:'#/contratos',replace:u=>{ va=u; }},d,{getItem:()=>op.lista||null});
    return {barra:!!d.getElementById('ver-mudanza'),va}; };
  const gh='diegodr76-f.github.io';
  ok(/ACTIVO = (true|false);/.test(lee('mudanza/aviso.js')),'hay un solo interruptor');
  ok(!aviso(gh).barra&&aviso(gh,{search:'?mudanza=prueba'}).barra,'apagado no se ve, salvo con «?mudanza=prueba»');
  ok(aviso(gh,{activo:1}).barra&&!aviso('gestionfap.fias.org.ec',{activo:1}).barra&&!aviso(gh,{activo:1,marco:1}).barra,'prendido, sale en la dirección vieja; no en la nueva ni dentro de un marco');
  ok(aviso(gh,{activo:1,lista:'x'}).va===NUEVA+'clm/#/contratos'&&!aviso(gh,{lista:'x'}).va,'quien ya pasó entra directo a la misma pantalla en la nueva');
  ok(!aviso(gh,{lista:'x',search:'?mudanza=prueba'}).barra,'y el botón no le vuelve a salir');
  const lleva=fs.readdirSync(RAIZ).filter(h=>h!=='mudanza'&&fs.existsSync(path.join(RAIZ,h,'index.html'))&&/mudanza\/aviso\.js/.test(lee(h+'/index.html')));
  ok(lleva.sort().join()==='calificacion,clm,generador','solo lo llevan La Mágica, el CLM y el Calificador',lleva.join());

  ok(['clm','generador'].every(h=>/class=["']btn-mudanza["'] href=["']\.\.\/mudanza\/["'] style=["']display:none["']/.test(lee(h+'/index.html')))&&!/btn-mudanza/.test(lee('calificacion/index.html')),'el botón está en el menú de La Mágica y del CLM, oculto hasta que toque');
  w=pagina(VIEJA); w.M.fase='entrar'; w.pintar(); const antes=w.leer('fap_mudanza_lista'); w.M.fase='inicio'; w.pintar();
  ok(!antes&&!!w.leer('fap_mudanza_lista'),'sin nada que pasar, también se da por pasado, pero solo después de entrar');

  console.log('\n'+(fallos?'✗ '+fallos+' fallo(s) de '+n:'✓ '+n+' comprobaciones, todas pasan'));
  process.exit(fallos?1:0);
})();
