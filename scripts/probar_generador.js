/*
 * Comprobaciones de La Mágica (generador/index.html).
 *
 * La herramienta es un solo HTML sin build ni framework, así que la única forma
 * de verificar su lógica sin ir haciendo clic es cargarla en un DOM de mentira y
 * manejarla desde fuera. Esto cubre lo que se añadió para el plan de
 * renovaciones 2027: la vía de renovación, los arreglos de almacenamiento, la
 * pantalla Mis procesos y la lista de verificación que bloquea el envío — y
 * comprueba de paso que las tres vías de siempre siguen intactas.
 *
 * Uso (las dependencias no se guardan en el repositorio):
 *     npm install jsdom pizzip@3.2.0 docxtemplater@3.66.4
 *     node scripts/probar_generador.js
 *
 * Sale con código 1 si algo falla, para poder colgarlo de un workflow.
 */
const fs=require('fs'), path=require('path');
let JSDOM, PizZip, Docxtemplater;
try{
  JSDOM=require('jsdom').JSDOM;
  PizZip=require('pizzip');
  Docxtemplater=require('docxtemplater');
}catch(e){
  console.error('Faltan las dependencias de la prueba. Instálalas con:\n'
    +'    npm install jsdom pizzip@3.2.0 docxtemplater@3.66.4\n');
  process.exit(2);
}
const RAIZ=path.dirname(__dirname);
const HTML=fs.readFileSync(path.join(RAIZ,'generador','index.html'),'utf8');

let fallos=0, pruebas=0;
function ok(cond,msg,extra){ pruebas++; if(cond){ console.log('  ✓ '+msg); } else { fallos++; console.log('  ✗ '+msg+(extra?('  → '+extra):'')); } }
function seccion(t){ console.log('\n'+t); }

// hash: con qué enlace se abre (p. ej. el que arma el CLM, #precarga=…).
function nuevoDom(pre,hash){
  const dom=new JSDOM(HTML,{url:'http://localhost/generador/index.html'+(hash||''),runScripts:'dangerously',
    beforeParse(win){ win.fetch=undefined; if(pre) pre(win); }});
  const w=dom.window;
  w.PizZip=PizZip; w.docxtemplater=Docxtemplater;
  w.confirm=()=>true; w.prompt=()=>'Proceso de prueba'; w.alert=()=>{};
  return w;
}

// ---------------------------------------------------------------- 1
seccion('1 · El seed ya no se copia a localStorage');
let w=nuevoDom();
ok(Object.keys(w.ST.tpls).length===18,'las 18 plantillas están en memoria', Object.keys(w.ST.tpls).length);
ok(w.localStorage.getItem('fap_tpls')===null,'fap_tpls no existe (antes eran ~2 MB duplicados)');
const usado=w.bytesGuardados();
ok(usado<200*1024,'localStorage ocupa poco: '+w.kb(usado));
ok(!!w.ST.tpls['19_Informe_satisfaccion_renovacion.docx'],'la plantilla del informe de renovación está cargada');

// ---------------------------------------------------------------- 2
seccion('2 · Migración de una instalación vieja (fap_tpls con el seed dentro)');
w=nuevoDom(win=>{
  const falsa='UEsDBBQABgAIAAAAIQ=='.repeat(3);
  win.localStorage.setItem('fap_tpls',JSON.stringify({'7_Orden_de_compra.docx':falsa,'1_Inicio_comparacion.docx':'basura'}));
  win.localStorage.setItem('fap_tpls_propias',JSON.stringify({'7_Orden_de_compra.docx':true}));
  win.localStorage.setItem('fap_seed_v','1');
});
ok(w.localStorage.getItem('fap_tpls')===null,'fap_tpls se borró y liberó su espacio');
ok(w.localStorage.getItem('fap_seed_v')===null,'fap_seed_v se limpió');
ok(w.TPL_PROPIAS['7_Orden_de_compra.docx'] && w.TPL_PROPIAS['7_Orden_de_compra.docx'].indexOf('UEsDBBQ')===0,'la plantilla propia se rescató');
ok(w.ST.tpls['1_Inicio_comparacion.docx']===w.__SEED__.tpls['1_Inicio_comparacion.docx'],'la que no era propia volvió a la oficial');

// ---------------------------------------------------------------- 3
seccion('3 · Vía de renovación — Momento 1 se cierra sin monto');
w=nuevoDom();
w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'Jorge Andrade',maeCargo:'Jefe del Área Protegida',lugar:'El Coca'}];
w.ST.cfg.ac='Lcda. María Salazar'; w.ST.cfg.acCorreo='msalazar@fias.org.ec';
w.newExp('Mantenimiento vehículos 2027');
const d=w.D();
d.areaId='a1'; d.tipoProceso='Renovación'; d.bienServicio='Servicio';
d.fechaInicio='2026-10-19'; d.numero='14';
d.objeto='Servicio de mantenimiento de vehículos del área protegida';
d.contratoAnterior='FIAS-FAP-2026-114'; d.fechaSuscripcionAnt='2026-02-12';
d.fechaFinAnterior='2026-12-31'; d.montoAnterior='8400'; d.consumoEjecutado='9120.45';
d.provs[0].razon='Talleres del Oriente Cía. Ltda.'; d.provs[0].ruc='1791234567001';
d.provs[0].dir='Av. Quito y Napo, El Coca'; d.provs[0].genero='E';
d.clausulaRenovacion='Sí, el contrato vigente la contempla';
d.periodoDesde='2027-01-01'; d.periodoHasta='2027-12-31';
d.arranqueSucesor='2027-01-01'; d.semanaAsignada='2026-10-19';
d.partida='3.1.3.2'; d.fuente='Fondo de Áreas Protegidas - FAP'; d.plazo='30';
d.formaPago='Factura, informe de conformidad y comprobante de retención';
d.fechaInforme='2026-10-19';
d.items=[{desc:'Mantenimiento preventivo camioneta 4x4',unidad:'Servicio',cantidad:'12',punit:''}];
ok(w.m1Done()===false,'Momento 1 no se cierra sin decir si el proveedor cumplió');
w.D().cumplio='cumple';
ok(w.buildTemplateData().cumplio==='Cumplió','{cumplio} sale «Cumplió»');
w.D().cumplio='no';
ok(w.documents()[0].ready===false && /otro proveedor/.test(w.documents()[0].bloqueo) && /otro proveedor/.test(w.cartelNC()),'con un «No cumplió» el informe queda bloqueado y manda a un proceso nuevo con otro proveedor');
ok(w.documents()[1].ready===false,'y tampoco sale la solicitud de cotización');
{ const viejo=w.cur().id, n=w.ST.exps.length;
  w.nuevoConOtroProveedor();
  const d2=w.D();
  ok(w.ST.exps.length===n+1 && d2.tipoProceso==='Comparación de precios' && d2.objeto===d.objeto && d2.items[0].desc===d.items[0].desc && !d2.cumplio && !d2.provs[0].razon,'el botón abre el proceso nuevo con objeto y detalle, sin el proveedor anterior');
  w.ST.curId=viejo; w.nuevoConOtroProveedor();
  ok(w.ST.exps.length===n+1,'y la segunda vez no lo duplica');
  w.ST.exps.pop(); w.ST.curId=viejo; delete w.D().sucesorId; }
w.D().cumplio='no';
ok(w.checklistPendientes().some(x=>x.label==='El proveedor cumplió'),'y el envío a la Unidad lo señala');
w.D().cumplio='cumple';
w.save();
ok(w.esRenov(),'el expediente es de vía renovación');
ok(w.m1Done()===true,'Momento 1 completo SIN presupuesto ni monto');
ok(!w.D().presupuesto && w.adjMonto()===0,'efectivamente no hay monto todavía');
ok(w.m2Done()===false,'Momento 2 aún no');
const docsRen=w.documents();
ok(docsRen.length===3 && docsRen[0].id==='informeRen' && docsRen[0].ready===true,'el informe de satisfacción de renovación está listo');
ok(!docsRen.some(x=>x.id==='notif'),'ya no hay documento de notificación: esa la hace el Director Ejecutivo con la Unidad');
ok(docsRen[2].id==='contratoUO' && !docsRen[2].tpl,'el contrato de renovación queda del lado de la Unidad Operativa');
ok(w.momentosNombres()[2]==='Cotización recibida','el Momento 3 es ahora la cotización recibida');
ok(w.requiereUnidadOperativa()===true && w.puedeOrden()===false,'la renovación va por contrato, no por orden');

seccion('4 · El expediente se aparca esperando el PAG');
w.D().esperandoPAG=true; w.save();
ok(w.enEsperaPAG()===true,'queda en espera del PAG');
const docsEspera=w.documents();
ok(docsEspera[1].espera===true && docsEspera[1].ready===false,'la solicitud de cotización aparece EN ESPERA, no bloqueada');
ok(w.momentoAlcanzado()===1,'momento alcanzado: 1 de 4');

seccion('5 · La lista de verificación bloquea el envío');
ok(w.envioBloqueado()===true,'con el bloque 2 sin hacer, el envío está bloqueado');
const pend=w.checklistPendientes().map(x=>x.label);
ok(pend.indexOf('PAG del nuevo período aprobado')>=0,'la lista señala que falta el PAG', pend.join(' | '));
ok(pend.indexOf('Documentos obligatorios generados')>=0,'y que faltan documentos');

seccion('6 · Sale el PAG: el expediente se reactiva y se completa');
const d2=w.D();
d2.pagAprobado='2027-01-15'; d2.esperandoPAG=false;
d2.presupuesto='9500'; d2.fechaSolCotizacion='2027-01-20'; d2.fechaLimite='2027-01-27';
d2.items[0].punit='669.5652174';   // 12 x punit x 1,15 = 9240,00 d2.ivaPct='15';
w.save();
ok(w.enEsperaPAG()===false,'ya no está en espera');
ok(w.m2Done()===true,'Momento 2 completo con el PAG y la solicitud, sin la cotización');
ok(w.m3Done()===false,'Momento 3 todavía no: falta la cotización');
d2.fechaCotizacion='2027-01-26'; d2.provs[0].monto='9240';
w.save();
ok(w.m3Done()===true,'Momento 3 completo');
ok(Math.abs(w.adjMonto()-9240)<0.01,'monto de la renovación: '+w.money(w.adjMonto()));
const cuadra=Math.abs(w.adjMonto()-w.itemTotals().total);
ok(cuadra<0.5,'el monto cuadra con el detalle de ítems (dif '+cuadra.toFixed(2)+')');
const docs2=w.documents();
ok(docs2[1].ready===true,'la solicitud de cotización queda lista');

seccion('7 · Generación real de los dos documentos de renovación');
let descargas=[];
w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{};
const realCreate=w.document.createElement.bind(w.document);
w.document.createElement=function(t){ const el=realCreate(t); if(t==='a'){ el.click=function(){ descargas.push(el.download); }; } return el; };
w.gen('informeRen');
ok(!descargas.some(x=>/_datos\.json$/.test(x)),'el informe, que es del Momento 1, sale solo');
ok(w.checklistPendientes().some(x=>/sincronización/.test(x.label)&&/Solicitud de cotización.*genéralo en Documentos/.test(x.detalle)),'y el envío pide el archivo de sincronización, y dice con qué documento baja');
w.gen('solCot');
ok(descargas.filter(x=>/^FAP_.*_datos\.json$/.test(x)).length===1,'con el último documento baja también su archivo de sincronización',descargas.join(' | '));
ok(descargas.filter(x=>x&&x.indexOf('.docx')>0).length>=2,'se generaron los 2 .docx sin error de plantilla', descargas.join(' | '));
ok(w.cur().generated.informeRen && w.cur().generated.solCot,'quedan marcados como generados');
ok(w.loadHistorial().length===0,'ningún documento cierra la renovación: el cierre es la salida a la Unidad');
w.marcarEnviadoUO(4);
ok(w.loadHistorial().length===1,'el envío a la Unidad Operativa sí registró el cierre en el Historial');

seccion('8 · Con todo hecho, el envío se desbloquea');
const pend2=w.checklistPendientes().map(x=>x.label);
ok(w.envioBloqueado()===false,'el expediente ya puede enviarse a la Unidad Operativa', pend2.join(' | '));

seccion('9 · Mis procesos');
const html=w.renderProcesos();
ok(html.indexOf('Mantenimiento vehículos 2027')>0,'la fila del expediente aparece');
ok(html.indexOf('Renovación')>0,'se distingue la vía');
ok(html.indexOf('FIAS-FAP-2026-114')>0,'muestra el contrato que reemplaza');
ok(html.indexOf('01/01/2027')>0,'muestra cuándo arranca el sucesor');
ok(html.indexOf('19/10/2026')>0,'muestra la semana asignada');
const r=w.resumenExp(w.cur());
ok(r.docsGen===2 && r.obligPend===0,'cuenta los documentos generados: '+r.docsGen+'/'+r.docsTot);
w.go('procesos');
ok(w.document.getElementById('app').innerHTML.indexOf('Mis procesos')>0,'la pantalla se pinta sin romper el render');

seccion('10 · El fallo de cuota se ve (se llena de verdad el almacenamiento)');
// Se llena hasta el borde: trozos grandes primero y cada vez más finos, para
// que no quede hueco donde quepa el expediente.
let llenos=0;
[100000,10000,1000,100,10,1].forEach(function(tam){
  for(let i=0;i<600;i++){
    try{ w.localStorage.setItem('relleno'+(llenos),'x'.repeat(tam)); llenos++; }
    catch(e){ break; }
  }
});
// Y ahora la AC sigue escribiendo: el expediente crece y ya no cabe.
const objetoOriginal=w.ST.exps[0].data.objeto;
w.ST.exps[0].data.objeto='x'.repeat(40000);
const guardado=w.save();
ok(guardado===false,'save() devuelve false cuando no pudo guardar');
ok(w.ESPACIO.fallo!=='','queda marcado el fallo de espacio: "'+w.ESPACIO.fallo+'"');
ok(w.bannerEspacioHTML().indexOf('sin espacio')>0,'la barra roja avisa a la AC');
w.render();
ok(w.document.getElementById('espaciobar').innerHTML.indexOf('Descargar respaldo ahora')>0,'y ofrece descargar el respaldo ahí mismo');
w.ST.exps[0].data.objeto=objetoOriginal;
for(let i=0;i<llenos;i++) w.localStorage.removeItem('relleno'+i);
ok(w.save()===true,'al liberarse, vuelve a guardar');
ok(w.ESPACIO.fallo==='','y la barra se apaga sola');

seccion('11 · Respaldo y restauración');
let respaldo=null;
w.downloadBlob=function(txt,nombre){ respaldo=JSON.parse(txt); };
w.exportRespaldo();
ok(respaldo && respaldo.exps.length===1,'el respaldo lleva los expedientes en curso');
ok(respaldo.historial.length===1,'y el historial');
ok(w.diasSinRespaldo()===0,'queda registrado el último respaldo');
const idViejo=w.ST.exps[0].id;
w.ST.exps=[]; w.ST.curId=null; w.save();
w.confirm=()=>false;                       // Cancelar = combinar
w.restaurarRespaldo(respaldo);
ok(w.ST.exps.length===1 && w.ST.exps[0].id===idViejo,'restaurar recupera el expediente perdido');
ok(w.ST.exps[0].data.contratoAnterior==='FIAS-FAP-2026-114','con todos sus datos');

seccion('12 · Topes de cola e historial');
w.savePendientes([]);
for(let i=0;i<310;i++) w.encolarPendiente({idRegistro:'x'+i});
const cola=w.loadPendientes();
ok(cola.length===300,'la cola se queda en 300, no crece sin fin: '+cola.length);
ok(cola[cola.length-1].idRegistro==='x309','conserva lo más reciente');
ok(Number(w.localStorage.getItem('fap_pendientes_perdidos'))===10,'y deja constancia de los 10 que salieron');
let archivados=null; w.downloadBlob=function(txt,n){ archivados=n; };
const h=[]; for(let i=0;i<2005;i++) h.push({expId:'e'+i,fecha:'2026-01-01T00:00:0'+(i%10)+'.000Z'});
w.saveHistorial(h);
ok(w.loadHistorial().length===2000,'el historial se recorta a 2000');
ok(archivados && archivados.indexOf('FAP_historial_archivado')===0,'y descarga los antiguos antes de soltarlos: '+archivados);

seccion('13 · Las otras vías siguen funcionando');
w=nuevoDom();
w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
w.ST.cfg.ac='Lcda. Ana Torres'; w.ST.cfg.acCorreo='atorres@fias.org.ec';
w.newExp('Combustible Q1');
const c=w.D();
c.areaId='a1'; c.tipoProceso='Comparación de precios'; c.bienServicio='Bien'; c.tipoBien='Activo fijo';
c.fechaInicio='2026-09-10'; c.numero='3'; c.objeto='Adquisición de combustible';
c.partida='3.1.3.1'; c.fuente='Fondo de Áreas Protegidas - FAP'; c.plazo='20';
c.presupuesto='5000'; c.formaPago='Factura'; c.fechaInvitacion='2026-09-11'; c.fechaLimite='2026-09-18'; c.horaLimite='17:00';
c.pagoContraEntrega=true;
c.provs[0]={razon:'Proveedor A',ruc:'1',dir:'',tel:'',monto:'4000',fof:'2026-09-15'};
c.provs[1]={razon:'Proveedor B',ruc:'2',dir:'',tel:'',monto:'4500',fof:'2026-09-15'};
c.provs[2]={razon:'Proveedor C',ruc:'3',dir:'',tel:'',monto:'4800',fof:'2026-09-15'};
c.items=[{desc:'Diésel',unidad:'Galón',cantidad:'100',punit:'34.7826087'}];
c.fechaAdj='2026-09-16'; c.adjudicado='Proveedor A';
w.save();
// El acta dice «se reúnen de manera…», así que sin ese dato el Momento 2 no cierra.
ok(w.m1Done()===true && w.m2Done()===false,'sin saber cómo sesionó la Comisión, el Momento 2 no cierra');
ok(w.faltan(1).some(x=>x.campo==='presencialVirtual'),'y el aviso lo nombra',
   w.faltan(1).map(x=>x.label).join(' | '));
c.presencialVirtual='presencial'; w.save();
// El acta también imprime la sesión y la evaluación de cada oferta.
ok(w.m2Done()===false,'sin la sesión ni la evaluación técnica, el Momento 2 sigue abierto');
['fechaConvocatoria','horaSesion','horaCierre','lugarSesion','p0.hof','p0.tec','p1.tec'].forEach(function(k){
  ok(w.faltan(1).some(x=>x.campo===k),'el aviso pide '+k, w.faltan(1).map(x=>x.campo).join(' | '));
});
Object.assign(c,{fechaConvocatoria:'2026-09-15',horaSesion:'09:30',horaCierre:'11:00',lugarSesion:'Sala de reuniones del área'});
c.provs.forEach(p=>{ p.hof='10:00'; p.tec='cumple'; }); w.save();
ok(w.m1Done()===true && w.m2Done()===true,'comparación de precios: momentos 1 y 2 siguen cerrando',w.faltan(1).map(x=>x.label).join(' | '));
const dc=w.documents();
ok(dc.map(x=>x.id).join(',')==='inicio,invit,acta,orden,recep,entrega','los documentos de siempre siguen ahí: '+dc.map(x=>x.id).join(','));
ok(w.momentosNombres()[1]==='Adjudicación','los rótulos de momento no cambiaron para esta vía');
ok(w.esRenov()===false,'no se confunde con renovación');
const mn=w.renderProcesos();
ok(mn.indexOf('Proceso nuevo')>0,'Mis procesos la clasifica como proceso nuevo');

seccion('14 · Cada expediente es suyo (ids únicos)');
w=nuevoDom();
w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
// Creados de corrido: antes compartían 'e'+Date.now() y cur() devolvía siempre el
// primero, así que en Mis procesos las tres filas mostraban lo mismo.
w.newExp('A'); w.D().areaId='a1'; w.D().tipoProceso='Renovación'; w.D().numero='1'; w.D().fechaInicio='2026-10-19'; w.D().contratoAnterior='CONTRATO-A';
w.newExp('B'); w.D().areaId='a1'; w.D().tipoProceso='Compra directa'; w.D().numero='2'; w.D().fechaInicio='2026-10-19'; w.D().contratoAnterior='CONTRATO-B';
w.newExp('C'); w.D().areaId='a1'; w.D().tipoProceso='Comparación de precios'; w.D().numero='3'; w.D().fechaInicio='2026-10-19'; w.D().contratoAnterior='CONTRATO-C';
w.save();
const ids=w.ST.exps.map(e=>e.id);
ok(new Set(ids).size===3,'los tres ids son distintos: '+ids.join(', '));
const res=w.ST.exps.map(w.resumenExp);
ok(res.map(x=>x.via).join('|')==='Renovación|Compra directa|Comparación de precios','cada fila muestra SU vía: '+res.map(x=>x.via).join('|'));
ok(res.map(x=>x.contrato).join('|')==='CONTRATO-A|CONTRATO-B|CONTRATO-C','y SU contrato anterior');
ok(res.map(x=>x.codigo).join('|')==='PNY-2026-001|PNY-2026-002|PNY-2026-003','y SU código: '+res.map(x=>x.codigo).join('|'));
ok(w.ST.curId===ids[2] && w.cur().nombre==='C','el expediente activo sigue siendo el último creado');
// y una instalación vieja con ids repetidos se repara sola al cargar
w=nuevoDom(win=>{
  win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{areas:[{id:'a1',ap:'PNY',siglas:'PNY'}]},
    exps:[{id:'e1',nombre:'viejo A',data:{},generated:{}},{id:'e1',nombre:'viejo B',data:{},generated:{}}],curId:'e1'}));
});
const idsRep=w.ST.exps.map(e=>e.id);
ok(new Set(idsRep).size===2,'los ids repetidos de una versión anterior se separan: '+idsRep.join(', '));
ok(w.ST.exps[0].id==='e1','el primero conserva el id al que apunta el historial');

seccion('15 · La Mágica habla el idioma del catálogo de variables');
// El otro extremo de scripts/variables.py: aquel comprueba las plantillas, este
// comprueba lo que La Mágica les entrega. Si divergen, una etiqueta queda vacía
// en el Word sin que nadie se entere hasta que el documento está firmado.
{
  const cat=JSON.parse(fs.readFileSync(path.join(RAIZ,'generador','variables_fap.json'),'utf8'));
  const conocidas=new Set(cat.variables.map(v=>v.nombre));
  cat.variables.filter(v=>v.tipo==='repetible').forEach(v=>{
    const m=/(?:[Cc]ampos:?)\s+([a-zA-Z0-9_,\s]+)/.exec(v.descripcion||'');
    if(m) m[1].split(',').map(x=>x.trim()).filter(Boolean).forEach(c=>conocidas.add(c));
  });
  const w2=nuevoDom();
  w2.ST.cfg.areas=[{id:'a1',ap:'PNY',siglas:'PNY',ciudad:'Quito',mae:'m',maeCargo:'c',lugar:'l'}];
  w2.newExp('x'); w2.D().areaId='a1'; w2.D().tipoProceso='Renovación';
  const datos=w2.buildTemplateData();
  const fuera=Object.keys(datos).filter(k=>!conocidas.has(k));
  ok(fuera.length===0,'las '+Object.keys(datos).length+' claves que emite buildTemplateData están catalogadas', fuera.join(', '));
  const subItems=Object.keys((datos.items&&datos.items[0])||{});
  const fueraItems=subItems.filter(k=>!conocidas.has(k));
  ok(fueraItems.length===0,'y los subcampos de {#items} también', fueraItems.join(', '));
}

seccion('16 · Orden o contrato: lo decide el plazo, no las garantías');
{
  function expediente(){
    const w4=nuevoDom();
    w4.ST.cfg.areas=[{id:'a1',ap:'PN Yasuní',siglas:'PNY',ciudad:'Quito',mae:'m',maeCargo:'c',maeGenero:'M',apGenero:'M',lugar:'l'}];
    w4.newExp('x'); const dd=w4.D();
    Object.assign(dd,{areaId:'a1',tipoProceso:'Selección directa por excepción',bienServicio:'Servicio',
      fechaInicio:'2026-11-10',numero:'7',objeto:'Servicio',causal:'Único proveedor cerca del AP',
      partida:'1.1.3',fuente:'Fondo de Áreas Protegidas - FAP',presupuesto:'12000',formaPago:'Contado',
      fechaInvitacion:'2026-11-11',fechaLimite:'2026-11-18',horaLimite:'17:00',fechaAdj:'2026-11-20',adjudicado:'P',
      items:[{desc:'Limpieza',unidad:'Servicio',cantidad:'12',punit:'869.5652174'}]});
    dd.provs[0]={razon:'P',ruc:'1',dir:'',tel:'',monto:'12000',fof:'2026-11-15',genero:'M'};
    w4.save(); return w4;
  }
  // El caso que motivó el cambio: un contrato de enero a diciembre sin ninguna
  // garantía. Antes la tarjeta de la orden quedaba ready:true y solo avisaba.
  const anual=expediente();
  Object.assign(anual.D(),{tipoPlazo:'continuo',ejecDesde:'2027-01-01',ejecHasta:'2027-12-31',plazo:'365'});
  anual.save();
  ok(anual.diasEntre('2027-01-01','2027-12-31')===365,'del 1 de enero al 31 de diciembre son 365 días, no 364');
  ok(anual.esContrato()===true,'enero a diciembre sin garantías → contrato');
  ok(anual.puedeOrden()===false,'y la orden no aplica');
  ok(anual.documents().find(x=>x.id==='orden').ready===false,'la tarjeta de la orden queda BLOQUEADA, no solo avisada');
  ok(anual.motivoContrato()==='plazo','el motivo es el plazo, no las garantías');

  const corto=expediente();
  Object.assign(corto.D(),{tipoPlazo:'entrega',plazo:'20'}); corto.save();
  ok(corto.puedeOrden()===true && corto.documents().find(x=>x.id==='orden').ready===true,'entrega de 20 días → orden, sin marcar ninguna casilla');

  const largo=expediente();
  Object.assign(largo.D(),{tipoPlazo:'entrega',plazo:'45'}); largo.save();
  ok(largo.motivoContrato()==='plazo','45 días de entrega → contrato');

  const conGar=expediente();
  Object.assign(conGar.D(),{tipoPlazo:'entrega',plazo:'20',garFielCumpl:true}); conGar.save();
  ok(conGar.motivoContrato()==='garantias','20 días pero con fiel cumplimiento → contrato por la garantía');

  // Y la lista de verificación ya no obliga a declarar una modalidad falsa
  const pend=anual.checklistPendientes().map(x=>x.label);
  ok(pend.indexOf('Modalidad de pago o garantías definida')<0,'ya no se exige marcar una modalidad de pago');
  ok(pend.indexOf('Plazo de ejecución definido')<0,'y el plazo cuenta como definido: '+(pend.join(' | ')||'nada pendiente'));
  const sinPlazo=expediente();
  ok(sinPlazo.checklistPendientes().map(x=>x.label).indexOf('Plazo de ejecución definido')>=0,'sin plazo, la lista lo reclama');
}

seccion('17 · Concordancia: el género se resuelve solo');
{
  const w3=nuevoDom();
  w3.ST.cfg.ac='Lcda. María Salazar'; w3.ST.cfg.acGenero='F';
  w3.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi Cayapas',siglas:'RECC',ciudad:'Quito',
    mae:'Ing. Rosa Tapia',maeCargo:'Jefa',maeGenero:'F',apGenero:'F',lugar:'Oficina'}];
  w3.newExp('x');
  const dd=w3.D();
  Object.assign(dd,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',
    fechaInicio:'2026-09-10',numero:'3',objeto:'Combustible',plazo:'20',
    items:[{desc:'Diésel',unidad:'Galón',cantidad:'100',punit:'10'}]});
  dd.provs[0]={razon:'Combustibles del Oriente S.A.',ruc:'1',dir:'',tel:'',monto:'1150',fof:'2026-09-15',genero:'E'};
  dd.adjudicado='Combustibles del Oriente S.A.';
  w3.save();
  const t=w3.buildTemplateData();
  ok(t.administradoracontadora==='administradora contadora','AC mujer → «administradora contadora»: '+t.administradoracontadora);
  ok(t.ellaadministradorAP==='la administradora','jefa mujer → «la administradora»: '+t.ellaadministradorAP);
  ok(t.dellaAP==='de la','Reserva → «de la»: '+t.dellaAP);
  ok(t.proveedorTrato==='Señores','empresa → «Señores»: '+t.proveedorTrato);
  ok(t.elLaProveedor==='la empresa proveedora','empresa → «la empresa proveedora»: '+t.elLaProveedor);
  ok(t.elLosProducto==='el producto','un solo ítem → «el producto»: '+t.elLosProducto);
  ok(t.diaContadoDiasContados==='días contados','plazo de 20 → «días contados»: '+t.diaContadoDiasContados);
  ok(t.adquisicionContratacion==='adquisición','bien → «adquisición»: '+t.adquisicionContratacion);
  ok(t.adquisicioncontrato==='adquirir','y en forma verbal, bien → «por adquirir»: '+t.adquisicioncontrato);
  ok(t.adquisicionBienContratacionServicio==='adquisición del bien' && t.finalizadoEntregado==='se ha entregado el bien','un solo ítem → «adquisición del bien», «se ha entregado el bien»: '+t.finalizadoEntregado);
  ok(t.plazoenletras==='veinte','el plazo sale también en letras, sin escribirlo: '+t.plazoenletras);
  ok(w3.plazoEnLetras(21)==='veintiún' && w3.plazoEnLetras(31)==='treinta y un' && w3.plazoEnLetras(15)==='quince' && w3.plazoEnLetras('')==='','en minúscula y con «un» delante de «días»: veintiún, treinta y un');
  // y el mismo expediente, cambiando solo lo que se elige
  w3.ST.cfg.acGenero='M'; w3.D().provs[0].genero='F'; w3.D().plazo='1';
  w3.D().items.push({desc:'Gasolina',unidad:'Galón',cantidad:'50',punit:'10'});
  const t2=w3.buildTemplateData();
  ok(t2.administradoracontadora==='administrador contador','AC hombre → «administrador contador»');
  ok(t2.proveedorTrato==='Señora','proveedora mujer → «Señora»');
  ok(t2.diaContadoDiasContados==='día contado','plazo de 1 → «día contado»');
  ok(t2.elLosProducto==='los productos','dos ítems → «los productos»');
  ok(t2.adquisicionBienContratacionServicio==='adquisición de los bienes' && t2.finalizadoEntregado==='se han entregado los bienes','y «adquisición de los bienes», «se han entregado los bienes»');
  ok(t2.plazoenletras==='un','plazo de 1 → «un (1) día»: '+t2.plazoenletras);
  w3.D().bienServicio='Servicio';
  ok(w3.buildTemplateData().adquisicioncontrato==='contratar','servicio → «por contratar»');
  ok(w3.buildTemplateData().finalizadoEntregado==='finalizados los servicios' && w3.buildTemplateData().adquisicionBienContratacionServicio==='contratación de los servicios','dos servicios → «finalizados los servicios»');
  ok(t2.ellaadministradorAP==='la administradora','la jefa no cambió al cambiar la AC: son personas distintas');
  // el género del área se propone desde su nombre
  ok(w3.generoAreaInferido('Reserva Ecológica Cotacachi Cayapas')==='F','«Reserva…» se propone femenino');
  ok(w3.generoAreaInferido('Parque Nacional Yasuní')==='M','«Parque…» se propone masculino');
  ok(w3.generoAreaInferido('Estación Científica Coca')==='F','«Estación…» se propone femenino');
}

seccion('18 · Todas las pantallas se pintan, en las dos vías');
function pintaTodo(w,etiqueta){
  ['guia','plantillas','captura','documentos','historial','datos','procesos','unidad'].forEach(function(nav){
    [0,1,2,3].forEach(function(step){
      if(nav!=='captura' && step>0) return;
      try{
        w.ST.nav=nav; w.ST.step=step; w.render();
        const html=w.document.getElementById('app').innerHTML;
        ok(html.length>500, etiqueta+' · '+nav+(nav==='captura'?(' momento '+(step+1)):'')+' se pinta');
      }catch(e){ ok(false, etiqueta+' · '+nav+' se pinta', e.message); }
    });
  });
}
pintaTodo(w,'comparación de precios');
// vuelve al expediente de renovación completo
w=nuevoDom();
w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
w.newExp('Renovación de prueba');
const dr=w.D();
dr.areaId='a1'; dr.tipoProceso='Renovación'; dr.bienServicio='Servicio';
dr.fechaInicio='2026-10-19'; dr.numero='2'; dr.objeto='Servicio recurrente';
dr.contratoAnterior='FIAS-FAP-2026-090'; dr.clausulaRenovacion='No, el contrato vigente no la contempla';
dr.esperandoPAG=true; dr.partida='OTRO'; dr.partidaOtroCod='3.4.5'; dr.partidaOtroNom='Otro';
w.save();
pintaTodo(w,'renovación');
const capt=(w.ST.nav='captura', w.ST.step=0, w.render(), w.document.getElementById('app').innerHTML);
ok(capt.indexOf('Sin cláusula no hay renovación')>0,'sin cláusula, la captura avisa que pasa a proceso nuevo');
w.ST.step=1; w.render();
ok(w.document.getElementById('app').innerHTML.indexOf('en espera del PAG')>0,'el Momento 2 explica la espera del PAG');

seccion('19 · Las 18 plantillas se rellenan de verdad');
// Esto es lo que faltaba el día que dos plantillas llegaron con «{monto (» —una
// llave sin cerrar— y la orden de servicio no se podía generar: el .docx abría
// perfecto en Word y validaba contra el esquema, pero docxtemplater lo rechaza
// al compilarlo. Aquí se compilan las 18 con datos reales.
{
  const w4=nuevoDom();
  w4.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi',siglas:'RECC',ciudad:'Quito',
    mae:'Ing. Rosa Tapia',maeCargo:'Jefa del Área Protegida',maeGenero:'F',apGenero:'F',lugar:'Otavalo'}];
  w4.ST.cfg.ac='Lcda. María Salazar'; w4.ST.cfg.acCorreo='m@fias.org.ec';
  w4.newExp('Plantillas');
  const dp=w4.D();
  Object.assign(dp,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',
    tipoBien:'Activo fijo',fechaInicio:'2026-09-10',numero:'3',objeto:'Equipos de campo',
    plazo:'20',presupuesto:'2000',partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',
    presencialVirtual:'virtual',periodoDesde:'2027-01-01',periodoHasta:'2027-12-31',
    montoAnterior:'8400',contratoAnterior:'FIAS-FAP-2026-114',
    items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:'500'}]});
  dp.provs[0]={razon:'Equipos del Norte S.A.',ruc:'1791234567001',dir:'Av. Amazonas N34',tel:'02',monto:'1150',fof:'2026-09-15',genero:'E'};
  dp.adjudicado='Equipos del Norte S.A.';
  w4.save();
  const datos=w4.buildTemplateData({invitado:'Equipos del Norte S.A.'});
  const slots=w4.TPL_SLOTS.map(x=>x.f);
  ok(slots.length===18,'la app declara 18 plantillas: '+slots.length);
  slots.forEach(function(f){
    const b64=w4.ST.tpls[f];
    if(!b64){ ok(false,f+' está en el seed'); return; }
    try{
      const doc=new Docxtemplater(new PizZip(b64,{base64:true}),
        {paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
      doc.render(datos);
      ok(true,f+' se rellena');
    }catch(e){
      let msg=e.message;
      if(e.properties&&e.properties.errors) msg=e.properties.errors.map(x=>(x.properties&&x.properties.explanation)||x.message).join(' · ');
      ok(false,f+' se rellena',msg);
    }
  });
  // y las etiquetas que las plantillas nuevas estrenaron tienen dato
  ok(datos.presencialVirtual==='virtual','el acta sabe cómo sesionó la Comisión: '+datos.presencialVirtual);
  ok(datos.ubicacioncontratista==='Av. Amazonas N34','la ubicación tributaria del contratista llega a la plantilla');
  ok(datos.allaadministradorAP==='a la administradora','concordancia «al/a la administrador/a del AP»: '+datos.allaadministradorAP);
  ok(datos.ElLaContratista==='La empresa contratista','concordancia «El/La contratista»: '+datos.ElLaContratista);
  ok(datos.anioRenovacion==='2027','el año de renovación sale del período, no de la plantilla: '+datos.anioRenovacion);
  // «…Letras» son solo las palabras: la cifra la pone la plantilla.
  ok(datos.montoTotal==='8.400,00' && datos.montoTotalLetras.indexOf('Ocho mil cuatrocientos con 00/100')===0,
     'el monto del contrato original: la cifra por un lado y las palabras por otro: '+datos.montoTotalLetras);
}

seccion('20 · Nadie trata de «Señores» a una persona natural');
// La solicitud de cotización salía «Señores / José Lecaro … mantiene con
// ustedes»: la plantilla llevaba el trato y el número escritos a mano, y ningún
// control lo miraba porque las etiquetas que sí tenía estaban todas bien.
{
  const w6=nuevoDom();
  const texto=b64=>{
    const zip=new PizZip(b64,{base64:true}); let t='';
    zip.file(/word\/(document|header\d*|footer\d*)\.xml/).forEach(f=>{
      t+=f.asText().replace(/<\/w:p>/g,'\n').replace(/<(?!\/?w:t[ >])[^>]*>/g,'').replace(/<\/?w:t[^>]*>/g,'')+'\n';
    });
    return t;
  };
  const trampas=[
    [/\bustedes?\b/i,'«usted/ustedes» escrito a mano (va {ustedUstedes})'],
    [/\bSeñor(?:es|a)?\b/,'«Señor/es/a» escrito a mano (va {proveedorTrato})'],
    [/\b(?:del|al|el|la)\s+\{area\}/,'artículo escrito a mano delante de {area} (va {dellaAP}, {ellaAP} o {allaAP})'],
  ];
  Object.keys(w6.ST.tpls).sort().forEach(function(f){
    const t=texto(w6.ST.tpls[f]);
    const malas=trampas.filter(([re])=>re.test(t)).map(([re,msg])=>msg+': «'+(t.match(re)||[''])[0]+'»');
    ok(malas.length===0, f+' no le pone género ni número a mano', malas.join(' · '));
  });
  // y el resultado, de punta a punta
  w6.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi',siglas:'RECC',ciudad:'Quito',mae:'R. Tapia',maeCargo:'Jefa',maeGenero:'F',apGenero:'F',lugar:'Otavalo'}];
  w6.ST.cfg.ac='Lcda. María Salazar';
  w6.newExp('Combustible');
  const dc=w6.D();
  Object.assign(dc,{areaId:'a1',tipoProceso:'Renovación',bienServicio:'Servicio',
    fechaInicio:'2026-11-11',numero:'2',objeto:'Abastecimiento de combustible',
    contratoAnterior:'FIAS-FAP-2026-014',periodoDesde:'2027-01-01',periodoHasta:'2027-12-31',
    items:[{desc:'Combustible',unidad:'Galón',cantidad:'1200',punit:''}]});
  dc.provs[0]={razon:'José Lecaro',ruc:'1723551758001',dir:'Quito',tel:'',monto:'',fof:'',genero:'M'};
  w6.save();
  const sale=()=>{
    const doc=new Docxtemplater(new PizZip(w6.ST.tpls['20_Solicitud_cotizacion_renovacion.docx'],{base64:true}),
      {paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
    doc.render(w6.buildTemplateData());
    return texto(doc.getZip().generate({type:'base64'}));
  };
  let out=sale();
  ok(out.indexOf('Señor')>0 && out.indexOf('Señores')<0,'a una persona natural, «Señor» — no «Señores»');
  ok(out.indexOf('mantiene con usted el contrato')>0,'y «mantiene con usted», no «con ustedes»');
  ok(out.indexOf('Plan Anual de Gasto de la Reserva')>0,'«de la Reserva», no «del Reserva»');
  dc.provs[0].genero='E'; dc.provs[0].razon='Combustibles del Oriente S.A.'; w6.save();
  out=sale();
  ok(out.indexOf('Señores')>0 && out.indexOf('mantiene con ustedes el contrato')>0,
     'y a una empresa, «Señores» y «con ustedes»');
}

seccion('21 · Ningún documento se marca LISTO con un hueco dentro');
// El informe de renovación decía «suscrito el , cuyo objeto es…»: la fecha de
// suscripción se IMPRIME pero el Momento 1 se cerraba sin ella, así que el
// documento quedaba listo con el hueco dentro. Esto llena solo lo que la app
// exige para cerrar cada momento —nada de más— y comprueba que cada etiqueta de
// cada documento listo tenga dato.
{
  const etiquetasDe=b64=>{
    const zip=new PizZip(b64,{base64:true}); let t='';
    zip.file(/word\/(document|header\d*|footer\d*)\.xml/).forEach(f=>{
      t+=f.asText().replace(/<\/w:p>/g,'\n').replace(/<(?!\/?w:t[ >])[^>]*>/g,'').replace(/<\/?w:t[^>]*>/g,'')+'\n';
    });
    // Solo las de primer nivel: lo de dentro de un bucle es del bucle, también
    // con un bucle dentro de otro ({#tecnicos}…{#reqs}…{/reqs}…{resultado}).
    const out=[]; let m, nivel=0; const re=/\{([^{}]+)\}/g;
    while((m=re.exec(t))){ const g=m[1].trim();
      if(g[0]==='#'||g[0]==='^'){nivel++;continue;}
      if(g[0]==='/'){nivel--;continue;}
      if(!nivel) out.push(g); }
    return [...new Set(out)];
  };
  // Vacíos legítimos, por plantilla (hoy ninguno).
  const PERDONADAS={};
  const base=w7=>{
    w7.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi',siglas:'RECC',ciudad:'Quito',
      mae:'R. Tapia',maeCargo:'Jefa del Área',maeGenero:'F',apGenero:'F',lugar:'Otavalo'}];
    w7.ST.cfg.ac='Lcda. María Salazar'; w7.ST.cfg.acCorreo='m@fias.org.ec';
    w7.ST.cfg.director='Ing. Luis Vega'; w7.ST.cfg.directorCargo='Director Ejecutivo';
  };
  const revisa=(nombre,llena,extra,despues)=>{
    const w7=nuevoDom(); base(w7); w7.newExp(nombre); llena(w7.D(), w7);
    if(despues) despues(w7);
    w7.save();
    ok(w7.doneArr().every(Boolean), nombre+': sus '+w7.nMomentos()+' momentos se cierran con lo que la app exige',
       w7.doneArr().join('·'));
    const datos=w7.buildTemplateData(extra||{});
    w7.documents().filter(x=>x.tpl&&x.ready).forEach(doc=>{
      const perdon=PERDONADAS[doc.tpl]||[];
      const vacias=etiquetasDe(w7.ST.tpls[doc.tpl]).filter(t=>
        perdon.indexOf(t)<0 && (datos[t]===undefined||String(datos[t]).trim()===''));
      ok(vacias.length===0, nombre+' · '+doc.tpl+' sale sin huecos',
         vacias.map(x=>'{'+x+'}').join(', '));
    });
  };

  revisa('Renovación', d=>{
    Object.assign(d,{areaId:'a1',tipoProceso:'Renovación',bienServicio:'Servicio',
      fechaInicio:'2026-11-11',numero:'2',objeto:'Abastecimiento de combustible',
      contratoAnterior:'FIAS-FAP-2026-014',fechaSuscripcionAnt:'2026-02-12',fechaFinAnterior:'2026-12-31',
      montoAnterior:'10000',clausulaRenovacion:'Sí, el contrato vigente la contempla',
      periodoDesde:'2027-01-01',periodoHasta:'2027-12-31',arranqueSucesor:'2027-01-01',
      partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',plazo:'365',formaPago:'Factura',
      consumoEjecutado:'9120.45',fechaInforme:'2026-11-11',cumplio:'cumple',
      pagAprobado:'2027-01-15',presupuesto:'12000',fechaSolCotizacion:'2026-11-11',
      fechaLimite:'2026-11-20',horaLimite:'17:00',fechaCotizacion:'2026-11-19',
      items:[{desc:'Combustible',unidad:'Galón',cantidad:'1200',punit:'8.3333333'}]});
    d.provs[0]={razon:'José Lecaro',ruc:'1723551758001',dir:'Quito, Av. Amazonas',tel:'',monto:'11500',fof:'',genero:'M'};
  }, null, w7=>{ w7.cur().enviadoUO={fecha:new Date().toISOString(),archivos:3,por:'AC'}; });
  revisa('Comparación de precios', d=>{
    Object.assign(d,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Activo fijo',
      fechaInicio:'2026-09-10',numero:'3',objeto:'Equipos de campo',plazo:'20',presupuesto:'2000',
      partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
      fechaInvitacion:'2026-09-11',fechaLimite:'2026-09-18',horaLimite:'17:00',fechaAdj:'2026-09-20',
      adjudicado:'Equipos del Norte S.A.',fechaRecepcion:'2026-10-01',
      garantiaAplica:'Aplica',garantiaMeses:'12',cedulaJefe:'1712345678',correoJefe:'j@mae.gob.ec',
      presencialVirtual:'presencial',fechaConvocatoria:'2026-09-19',horaSesion:'09:30',horaCierre:'11:00',lugarSesion:'Microsoft Teams',
      items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:'500'}]});
    d.provs[0]={razon:'Equipos del Norte S.A.',ruc:'1791234567001',dir:'Av. Amazonas',tel:'02',monto:'1150',fof:'2026-09-15',hof:'16:20',tec:'cumple',genero:'E'};
  }, {invitado:'Equipos del Norte S.A.'});
  revisa('Selección directa', d=>{
    Object.assign(d,{areaId:'a1',tipoProceso:'Selección directa por excepción',bienServicio:'Servicio',
      fechaInicio:'2026-09-10',numero:'4',objeto:'Mantenimiento',plazo:'20',presupuesto:'2000',
      causal:'Proveedor único',partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
      fechaInvitacion:'2026-09-11',fechaLimite:'2026-09-18',horaLimite:'17:00',fechaAdj:'2026-09-20',
      adjudicado:'Talleres del Oriente',fechaRecepcion:'2026-10-01',
      items:[{desc:'Mantenimiento',unidad:'Servicio',cantidad:'1',punit:'1000'}]});
    d.provs[0]={razon:'Talleres del Oriente',ruc:'1791234567001',dir:'Napo y Quito',tel:'02',monto:'1150',fof:'2026-09-15',genero:'E'};
  }, {invitado:'Talleres del Oriente'});
  // Por contrato: tres momentos, y el tercero se cierra con el envío.
  revisa('Selección directa por contrato', d=>{
    Object.assign(d,{areaId:'a1',tipoProceso:'Selección directa por excepción',bienServicio:'Servicio',
      fechaInicio:'2026-11-10',numero:'6',objeto:'Mantenimiento preventivo y correctivo de vehículos',
      tipoPlazo:'continuo',ejecDesde:'2027-01-01',ejecHasta:'2027-12-31',plazo:'365',presupuesto:'6000',
      causal:'Único proveedor cerca del AP',partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura mensual',
      fechaInvitacion:'2026-11-11',fechaLimite:'2026-11-18',horaLimite:'17:00',fechaAdj:'2026-11-20',adjudicado:'Talleres del Oriente',
      items:[{desc:'Mantenimiento mensual',unidad:'Mes',cantidad:'12',punit:'434.7826087'}]});
    d.provs[0]={razon:'Talleres del Oriente',ruc:'1791234567001',dir:'Napo y Quito',tel:'02',monto:'6000',fof:'2026-11-15',genero:'E'};
  }, {invitado:'Talleres del Oriente'}, w7=>{ w7.cur().enviadoUO={fecha:new Date().toISOString(),archivos:3,por:'AC'}; });
  revisa('Compra directa', d=>{
    Object.assign(d,{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Bien',tipoBien:'Bien de control',
      fechaInicio:'2026-09-10',numero:'5',objeto:'Insumos de oficina',plazo:'10',presupuesto:'500',
      partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
      fechaRecepcion:'2026-10-01',garantiaAplica:'No aplica',cedulaJefe:'1712345678',correoJefe:'j@mae.gob.ec',
      items:[{desc:'Insumos',unidad:'Unidad',cantidad:'5',punit:'20'}]});
    d.provs[0]={razon:'Bazar Central',ruc:'1791234567001',dir:'Sucre y Bolívar',tel:'02',monto:'115',fof:'',genero:'E'};
  });
}

seccion('22 · El aviso dice QUÉ falta, no solo que falta algo');
// Antes la AC veía el momento sin palomita y tenía que adivinar cuál de los
// veinte campos era. Ahora la lista de requisitos es una sola: de ella salen el
// ✓ del momento, el aviso de arriba y la marca de cada campo, así que no pueden
// contradecirse.
{
  const w8=nuevoDom();
  w8.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
  w8.ST.cfg.ac='Lcda. Ana Torres'; w8.ST.cfg.acCorreo='atorres@fias.org.ec';
  w8.newExp('Aviso');
  const da=w8.D();
  Object.assign(da,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien'});
  w8.save();
  // el ✓ y el aviso no pueden decir cosas distintas, en ningún momento
  [0,1,2,3].forEach(i=>ok(w8.doneArr()[i]===(w8.faltan(i).length===0),
    'momento '+(i+1)+': el ✓ y la lista de lo que falta coinciden'));
  const pendientes=w8.faltan(0).map(x=>x.label);
  ok(pendientes.indexOf('Objeto del proceso')>=0,'el aviso nombra el objeto con el mismo rótulo que el formulario', pendientes.join(' | '));
  ok(pendientes.indexOf('Tipo de bien')>=0,'y el tipo de bien, que solo aplica a bienes');
  ok(w8.faltan(0).every(x=>x.label&&x.label.length>3),'todo lo que falta tiene nombre legible');
  w8.ST.nav='captura'; w8.ST.step=0; w8.render();
  let html=w8.document.getElementById('app').innerHTML;
  ok(html.indexOf('Faltan '+pendientes.length+' datos en este momento')>0,
     'la captura lo anuncia arriba: «Faltan '+pendientes.length+' datos»');
  ok(html.indexOf('Objeto del proceso')>0,'y lista el campo por su nombre');
  // el campo pendiente queda marcado en su sitio
  const objeto=w8.document.querySelector("[data-k='objeto']");
  ok(objeto && /E5C98A/.test(objeto.getAttribute('style')||''),'el campo pendiente se marca en el formulario');
  // y al llenarlo, deja de estar marcado y desaparece de la lista
  da.objeto='Adquisición de combustible'; w8.save(); w8.render();
  ok(w8.faltan(0).every(x=>x.campo!=='objeto'),'al llenarlo, sale de la lista');
  const objeto2=w8.document.querySelector("[data-k='objeto']");
  ok(objeto2 && !/E5C98A/.test(objeto2.getAttribute('style')||''),'y el campo deja de estar marcado');
  // en Documentos se dice por qué está bloqueado
  w8.ST.nav='documentos'; w8.render();
  html=w8.document.getElementById('app').innerHTML;
  ok(html.indexOf('Falta por llenar:')>0,'en Documentos, cada documento bloqueado dice qué falta');
  // momento completo: el aviso cambia de tono
  Object.assign(da,{tipoBien:'Activo fijo',fechaInicio:'2026-09-10',numero:'3',plazo:'20',
    presupuesto:'2000',partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
    fechaInvitacion:'2026-09-11',fechaLimite:'2026-09-18',horaLimite:'17:00',
    items:[{desc:'Diésel',unidad:'Galón',cantidad:'100',punit:'20'}]});
  da.provs[0]={razon:'Proveedor A',ruc:'1',dir:'',tel:'',monto:'2000',fof:'2026-09-15',genero:'E'};
  w8.save();
  ok(w8.faltan(0).length===0,'con todo lleno no falta nada', w8.faltan(0).map(x=>x.label).join(' | '));
  w8.ST.nav='captura'; w8.render();
  ok(w8.document.getElementById('app').innerHTML.indexOf('Este momento está completo')>0,
     'y el aviso lo dice: «Este momento está completo»');
}

seccion('23 · La Hoja de Datos avisa de lo suyo: sale impresa en todo');
{
  const w9=nuevoDom();
  // La app viene con un área y una AC de ejemplo; esto simula a quien las borra.
  w9.ST.cfg.ac=''; w9.ST.cfg.acCorreo='';
  w9.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
  w9.newExp('Sin hoja de datos');
  Object.assign(w9.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Servicio'});
  w9.save();
  const fd=w9.faltanDeDatos().map(x=>x.label);
  ok(fd.indexOf('Nombre de la administradora contadora')>=0,'sin AC, la Hoja de Datos lo pide', fd.join(' | '));
  ok(fd.indexOf('Siglas del área')>=0,'y las siglas, que arman el código del expediente');
  w9.ST.nav='datos'; w9.render();
  ok(w9.document.getElementById('app').innerHTML.indexOf('Faltan '+fd.length+' datos aquí')>0,
     'la Hoja de Datos lo anuncia arriba');
  // y desde el Momento 1 se ve que el problema está allá
  ok(w9.faltan(0).some(x=>x.nav==='datos'),'el Momento 1 remite a la Hoja de Datos',
     w9.faltan(0).map(x=>x.label).join(' | '));
  w9.ST.cfg.ac='Lcda. María Salazar'; w9.ST.cfg.acCorreo='m@fias.org.ec';
  w9.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
  w9.D().areaId='a1'; w9.save(); w9.render();
  ok(w9.faltanDeDatos().length===0,'completa, ya no falta nada', w9.faltanDeDatos().map(x=>x.label).join(' | '));
  ok(!w9.faltan(0).some(x=>x.nav==='datos'),'y el Momento 1 deja de remitir allá');
}

seccion('24 · Al cambiar de momento la vista sube');
{
  const w5=nuevoDom();
  w5.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
  w5.newExp('Subir');
  Object.assign(w5.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Servicio',
    fechaInicio:'2026-09-10',numero:'3',objeto:'Servicio'});
  w5.ST.nav='captura'; w5.render();
  const main=w5.document.querySelector('main');
  main.scrollTop=900;                       // la AC estaba abajo, junto al botón
  w5.setStep(1);
  ok(w5.document.querySelector('main').scrollTop===0,'el contenedor vuelve al principio');
  const foco=w5.document.activeElement;
  ok(foco && foco.classList && foco.classList.contains('inp') && !foco.disabled,
     'el cursor queda en un campo por llenar: '+(foco&&(foco.dataset.k||foco.dataset.pk||foco.dataset.ik||foco.tagName)));
  ok(String(foco.value||'')==='','y ese campo está vacío, que es el que toca llenar');
}

seccion('25 · Lo que viene del CLM no se vuelve a teclear');
{
  // Lo que ya tenía la AC en este navegador: dos áreas en la Hoja de Datos, y
  // la del contrato escrita a su manera («RPF Chimborazo»).
  const areas=[
    {id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca',maeGenero:'M',apGenero:'M'},
    {id:'a2',ap:'RPF Chimborazo',siglas:'RPFCH',ciudad:'Riobamba',mae:'L. Paca',maeCargo:'Jefa',lugar:'Riobamba',maeGenero:'F',apGenero:'F'}];
  const hoja=exps=>JSON.stringify({cfg:{ac:'Lcda. María Salazar',acCorreo:'msalazar@fias.org.ec',acGenero:'F',areas:areas},exps:exps||[],curId:null});
  const buzonRen={id:'ren:FIAS-FAP-2026-114',via:'renovacion',desde:'CLM',datos:{
    contratoNro:'FIAS-FAP-2026-114',fechaContrato:'2026-02-12',fechaFin:'2026-12-31',montoTotal:8400,
    objeto:'Servicio de mantenimiento de vehículos del área protegida',proveedor:'Talleres del Oriente Cía. Ltda.',
    area:'Reserva de Producción de Fauna Chimborazo'}};
  const conBuzon=(buzon,exps)=>win=>{
    win.localStorage.setItem('fap_v3',hoja(exps));
    if(buzon) win.localStorage.setItem('fap_precarga',JSON.stringify(buzon));
  };

  // --- Renovación
  let wp=nuevoDom(conBuzon(buzonRen),'#precarga=ren%3AFIAS-FAP-2026-114');
  ok(wp.ST.exps.length===1,'el enlace del CLM crea el expediente, sin «+ Nuevo proceso»',wp.ST.exps.length);
  let dp=wp.D();
  ok(dp.tipoProceso==='Renovación','ya es de vía renovación');
  ok(dp.contratoAnterior==='FIAS-FAP-2026-114' && dp.fechaSuscripcionAnt==='2026-02-12'
     && dp.fechaFinAnterior==='2026-12-31' && dp.montoAnterior==='8400',
     'con los cuatro datos del contrato vigente puestos',
     [dp.contratoAnterior,dp.fechaSuscripcionAnt,dp.fechaFinAnterior,dp.montoAnterior].join(' | '));
  ok(dp.provs[0].razon==='Talleres del Oriente Cía. Ltda.' && /mantenimiento de vehículos/.test(dp.objeto),'y el proveedor y el objeto');
  ok(dp.areaId==='a2','«Reserva de Producción de Fauna Chimborazo» se reconoce como «RPF Chimborazo»',dp.areaId);
  const tdP=wp.buildTemplateData();
  ok(tdP.contratoNro==='FIAS-FAP-2026-114' && tdP.fechaContrato==='12 de febrero de 2026'
     && tdP.fechaFin==='31 de diciembre de 2026' && tdP.montoTotal==='8.400,00',
     'llegan al Word con los nombres del catálogo',[tdP.contratoNro,tdP.fechaContrato,tdP.fechaFin,tdP.montoTotal].join(' | '));
  const faltaP=wp.faltan(0).map(x=>x.label);
  ok(!faltaP.some(l=>/contrato vigente|Monto contratado|Razón social/.test(l)),'el aviso ya no pide lo que se trajo',faltaP.join(' | '));
  ok(faltaP.indexOf('Consumo ejecutado del período')>=0 && wp.m1Done()===false,
     'pero lo que no se trajo se sigue exigiendo: el momento no se cierra con huecos');
  ok(wp.localStorage.getItem('fap_precarga')===null,'el buzón se vacía al usarlo');
  ok(wp.location.hash==='','y el enlace se limpia: recargar no vuelve a precargar',wp.location.hash);
  ok(wp.ST.nav==='captura' && /Traído del CLM/.test(wp.document.getElementById('app').textContent),
     'la AC cae en la captura, con el aviso de qué se trajo');
  const btnEnt=[...wp.document.querySelectorAll('button')].find(b=>b.textContent==='Entendido');
  btnEnt.onclick();
  ok(wp.cur().precarga.visto===true && !/Traído del CLM/.test(wp.document.getElementById('app').textContent),'y el aviso se va con «Entendido»');

  // --- Pulsar otra vez no duplica
  const guardado=wp.localStorage.getItem('fap_v3');
  wp=nuevoDom(win=>{win.localStorage.setItem('fap_v3',guardado);},'#precarga=ren%3AFIAS-FAP-2026-114');
  ok(wp.ST.exps.length===1 && wp.cur().origen==='ren:FIAS-FAP-2026-114','volver a pulsar «Renovar» abre el mismo expediente, no otro');
  ok(/Ya tenías este expediente/.test(wp.document.getElementById('toast').textContent),'y lo dice');

  // --- Una renovación empezada a mano, antes del botón
  wp=nuevoDom(conBuzon(buzonRen,[{id:'e1',nombre:'Mantenimiento 2027 (a mano)',generated:{},
    data:Object.assign(nuevoDom().dataDef(),{tipoProceso:'Renovación',contratoAnterior:'FIAS-FAP-2026-114',areaId:'a2'})}]),
    '#precarga=ren%3AFIAS-FAP-2026-114');
  ok(wp.ST.exps.length===1 && wp.ST.curId==='e1','si la AC ya la había empezado a mano, se abre esa y no se duplica');

  // --- Solicitud
  const buzonSol={id:'sol:s1726',via:'solicitud',desde:'CLM',datos:{objeto:'Mantenimiento de senderos 2027',
    area:'Parque Nacional Yasuní',bienServicio:'Servicio',presupuesto:4500,plazo:45,garantias:true}};
  wp=nuevoDom(conBuzon(buzonSol),'#precarga=sol%3As1726');
  dp=wp.D();
  ok(wp.ST.exps.length===1 && wp.cur().nombre==='Mantenimiento de senderos 2027','la solicitud abre su expediente, con su nombre');
  ok(dp.objeto==='Mantenimiento de senderos 2027' && dp.bienServicio==='Servicio' && dp.presupuesto==='4500'
     && dp.plazo==='45' && dp.tipoPlazo==='entrega' && dp.areaId==='a1','objeto, bien/servicio, presupuesto, plazo y área puestos');
  ok(!dp.tipoProceso,'la vía no se inventa: la elige la AC entre las tres');
  ok(wp.diasEjecucion()===45 && wp.motivoContrato()==='plazo','45 días de plazo: La Mágica deriva «contrato», como el CLM');
  ok(!dp.garAnticipo && !dp.garFielCumpl,'las garantías no se marcan a ciegas: el CLM no dice cuál');
  ok(wp.cur().precarga.notas.some(n=>/garantías/.test(n)),'pero se le avisa que la solicitud las pedía');

  // --- Sin buzón: no se crea nada vacío
  wp=nuevoDom(conBuzon(null),'#precarga=sol%3Aperdida');
  ok(wp.ST.exps.length===0,'un enlace sin datos detrás no crea un expediente vacío');
  ok(/No llegaron los datos desde el CLM/.test(wp.document.getElementById('toast').textContent),'y dice qué hacer');

  // --- Área dudosa: no se adivina
  wp=nuevoDom(win=>{
    win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{ac:'A',acCorreo:'a@b',areas:[
      {id:'x1',ap:'PN Cotopaxi',siglas:'PNC'},{id:'x2',ap:'Parque Nacional Cotopaxi',siglas:'PNCX'}]},exps:[]}));
    win.localStorage.setItem('fap_precarga',JSON.stringify(Object.assign({},buzonSol,{id:'sol:s2',datos:Object.assign({},buzonSol.datos,{area:'Parque Nacional Cotopaxi'})})));
  },'#precarga=sol%3As2');
  ok(wp.D().areaId==='x2','con el nombre exacto, esa área',wp.D().areaId);
  wp=nuevoDom(win=>{
    win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{ac:'A',acCorreo:'a@b',areas:[
      {id:'x1',ap:'PN Cotopaxi',siglas:'PNC'},{id:'x2',ap:'Cotopaxi',siglas:'PNCX'}]},exps:[]}));
    win.localStorage.setItem('fap_precarga',JSON.stringify(Object.assign({},buzonSol,{id:'sol:s3',datos:Object.assign({},buzonSol.datos,{area:'Parque Nacional Cotopaxi'})})));
  },'#precarga=sol%3As3');
  ok(wp.D().areaId==='' && wp.cur().precarga.notas.some(n=>/elígela arriba/.test(n)),
     'con dos candidatas no se elige: se le pide a la AC',wp.D().areaId);

  // --- Proceso nuevo: el contrato ya es una renovación y no se renueva otra vez
  // (el FIAS permite una sola). El servicio sigue, con el mismo proveedor, por
  // selección directa por excepción — 74 de los 84 contratos así en la consulta
  // de 2027. El CLM manda lo que sabe; la AC no vuelve a teclearlo.
  const buzonNue={id:'nue:FIAS-FAP-2026-007',via:'nuevo',desde:'CLM',datos:{
    tipo_proceso:'Selección directa por excepción',contratoNro:'FIAS-FAP-2026-007',
    objeto:'Mantenimiento preventivo y correctivo de los vehículos del área',proveedor:'Talleres del Oriente Cía. Ltda.',
    area:'Reserva de Producción de Fauna Chimborazo',fechaFin:'2026-12-31',montoTotal:5600,bienServicio:'Servicio'}};
  wp=nuevoDom(conBuzon(buzonNue),'#precarga=nue%3AFIAS-FAP-2026-007');
  dp=wp.D();
  ok(wp.ST.exps.length===1 && /^Proceso nuevo FIAS-FAP-2026-007/.test(wp.cur().nombre),
     'el proceso nuevo abre su expediente, con el contrato que continúa en el nombre',wp.cur().nombre);
  ok(dp.tipoProceso==='Selección directa por excepción','con la vía que la AC eligió en el CLM',dp.tipoProceso);
  ok(wp.esRenov()===false && !dp.contratoAnterior,'NO es una renovación: ni la vía ni los campos del contrato vigente');
  ok(dp.provs[0].razon==='Talleres del Oriente Cía. Ltda.' && /Mantenimiento preventivo/.test(dp.objeto)
     && dp.bienServicio==='Servicio' && dp.areaId==='a2','proveedor, objeto, servicio y área puestos');
  ok(dp.tipoPlazo==='continuo' && dp.ejecDesde==='2027-01-01' && !dp.ejecHasta,
     'servicio continuo que arranca al día siguiente del vencimiento; cuándo termina no se inventa',[dp.tipoPlazo,dp.ejecDesde,dp.ejecHasta].join(' | '));
  ok(!dp.presupuesto,'el presupuesto NO se copia del contrato vigente: lo fija el PAG',dp.presupuesto);
  const notasN=wp.cur().precarga.notas.join(' ¶ ');
  ok(/USD 5\.600,00/.test(notasN) && /PAG/.test(notasN),'pero el monto vigente se le deja a la vista, como referencia',notasN);
  ok(!dp.causal,'la causal no se elige por ella (el aviso de lo que falta se la pide, abajo)');
  ok(wp.cur().precarga.notas.length<=4,'y las notas son pocas: solo lo que se supuso o no viene',wp.cur().precarga.notas.length);
  ok(!dp.provs[0].ruc && /RUC/.test(notasN),'del proveedor viaja solo el nombre (el CLM no tiene su RUC), y se dice');
  const faltaN=wp.faltan(0).map(x=>x.label);
  ok(!faltaN.some(l=>/Tipo de proceso|Objeto del proceso|Bien o servicio|Área protegida/.test(l)),'el aviso no pide lo que se trajo',faltaN.join(' | '));
  ok(faltaN.indexOf('Causal de excepción')>=0 && faltaN.indexOf('Presupuesto referencial (USD)')>=0
     && faltaN.indexOf('Fechas de ejecución (inicio y fin)')>=0 && wp.m1Done()===false,
     'y lo demás se sigue exigiendo: causal, presupuesto y fin de la ejecución',faltaN.join(' | '));
  wp.D().ejecHasta='2027-12-31';
  ok(wp.diasEjecucion()===365 && wp.motivoContrato()==='plazo','con la fecha de fin, un año de servicio va por contrato',wp.diasEjecucion()+' · '+wp.motivoContrato());
  const tx=wp.document.getElementById('app').textContent;
  ok(/Traído del CLM/.test(tx) && /Tipo de proceso/.test(tx) && /Razón social \(solo el nombre\)/.test(tx),
     'el aviso de lo traído usa los rótulos de los campos');
  ok(wp.localStorage.getItem('fap_precarga')===null && wp.cur().origen==='nue:FIAS-FAP-2026-007','buzón vacío y expediente atado al contrato');
  // Pulsar otra vez en el CLM no crea otro
  const guardadoN=wp.localStorage.getItem('fap_v3');
  wp=nuevoDom(win=>{win.localStorage.setItem('fap_v3',guardadoN);win.localStorage.setItem('fap_precarga',JSON.stringify(buzonNue));},'#precarga=nue%3AFIAS-FAP-2026-007');
  ok(wp.ST.exps.length===1 && wp.localStorage.getItem('fap_precarga')===null,'volver a pulsar en el CLM abre el mismo expediente');
  // Y no se confunde con la renovación del mismo contrato, que es otro expediente
  wp=nuevoDom(win=>{win.localStorage.setItem('fap_v3',guardadoN);
    win.localStorage.setItem('fap_precarga',JSON.stringify(Object.assign({},buzonRen,{id:'ren:FIAS-FAP-2026-007',datos:Object.assign({},buzonRen.datos,{contratoNro:'FIAS-FAP-2026-007'})})));},
    '#precarga=ren%3AFIAS-FAP-2026-007');
  ok(wp.ST.exps.length===2,'un proceso nuevo no se toma por la renovación del mismo contrato',wp.ST.exps.length);

  // Comparación de precios: el proveedor vigente no viaja; se invita a tres.
  wp=nuevoDom(conBuzon({id:'nue:FIAS-FAP-2026-011',via:'nuevo',desde:'CLM',datos:Object.assign({},buzonNue.datos,
    {tipo_proceso:'Comparación de precios',contratoNro:'FIAS-FAP-2026-011',proveedor:'',bienServicio:''})}),'#precarga=nue%3AFIAS-FAP-2026-011');
  dp=wp.D();
  ok(dp.tipoProceso==='Comparación de precios' && wp.nInv()===3 && !dp.provs[0].razon,
     'por comparación de precios: tres invitaciones, y ningún proveedor copiado',dp.tipoProceso+' · '+dp.provs[0].razon);
  ok(wp.cur().precarga.notas.some(n=>/3 proveedores/.test(n)),'y se le dice que el del contrato vigente no se copió');
  ok(!dp.bienServicio,'sin certeza de si es bien o servicio (combustible), no se marca',dp.bienServicio);
  // Una vía que el CLM no ofrece no entra: la elige la AC.
  wp=nuevoDom(conBuzon({id:'nue:FIAS-FAP-2026-012',via:'nuevo',desde:'CLM',datos:Object.assign({},buzonNue.datos,
    {tipo_proceso:'Renovación',contratoNro:'FIAS-FAP-2026-012'})}),'#precarga=nue%3AFIAS-FAP-2026-012');
  ok(!wp.D().tipoProceso,'un proceso nuevo nunca entra como «Renovación», venga lo que venga en el buzón',wp.D().tipoProceso);

  // --- Sin enlace, La Mágica arranca como siempre
  wp=nuevoDom(conBuzon(buzonRen));
  ok(wp.ST.exps.length===0 && wp.localStorage.getItem('fap_precarga')!==null,'sin #precarga no se toca nada, aunque haya un buzón');
}

seccion('26 · IVA por ítem: una compra puede mezclar 15 % y 0 %');
// Antes había un solo IVA para todo el detalle. Una compra de víveres y
// combustible —arroz al 0 %, gasolina al 15 %— salía con IVA de más: el total
// no cuadraba con la oferta, la orden decía una cifra en letras y otra en la
// tabla, y podía cruzar en falso el umbral de USD 8.000 del Director.
{
  const textoDocx=b64=>{
    const zip=new PizZip(b64,{base64:true}); let t='';
    zip.file(/word\/document\.xml/).forEach(f=>{
      t+=f.asText().replace(/<\/w:p>/g,'\n').replace(/<(?!\/?w:t[ >])[^>]*>/g,'').replace(/<\/?w:t[^>]*>/g,'')+'\n';
    });
    return t;
  };
  const rellena=(w,slot)=>{
    const doc=new Docxtemplater(new PizZip(w.ST.tpls[slot],{base64:true}),{paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
    doc.render(w.buildTemplateData());
    return textoDocx(doc.getZip().generate({type:'base64'}));
  };
  const viveres=()=>{
    const wi=nuevoDom();
    wi.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',maeGenero:'M',apGenero:'M',lugar:'El Coca'}];
    wi.ST.cfg.ac='Lcda. María Salazar'; wi.ST.cfg.acCorreo='m@fias.org.ec';
    wi.newExp('Víveres y combustible');
    Object.assign(wi.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Bien',tipoBien:'Activo fijo',
      fechaInicio:'2026-10-20',numero:'9',objeto:'Víveres y combustible para patrullaje',plazo:'5',presupuesto:'1000',fechaRecepcion:'2026-10-25',
      partida:'3.1.2.2',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
      items:[{desc:'Arroz 50 kg',unidad:'Unidad',cantidad:'10',punit:'48',iva:'0'},
             {desc:'Gasolina súper',unidad:'Galón',cantidad:'80',punit:'3.9',iva:'15'},
             {desc:'Repelente 200 ml',unidad:'Unidad',cantidad:'20',punit:'4.5',iva:'15'}]});
    wi.D().provs[0]={razon:'Comercial Orellana',ruc:'1790012345001',dir:'Av. 9 de Octubre',tel:'',monto:'948.30',fof:'',genero:'E'};
    wi.save(); return wi;
  };
  const wi=viveres();
  const t=wi.itemTotals();
  ok(t.sub===882 && t.iva===60.3 && t.total===942.3,'subtotal 882,00 · IVA 60,30 · total 942,30',[t.sub,t.iva,t.total].join(' · '));
  ok(t.tarifas.length===2 && t.tarifas[0].pct===15 && t.tarifas[0].base===402 && t.tarifas[1].pct===0 && t.tarifas[1].base===480,
     'el IVA se agrupa por tarifa, de la mayor a la menor: 15 % sobre 402,00 y 0 % sobre 480,00');
  // La oferta de 948,30 no cuadra con el detalle: el momento no se cierra y dice por qué
  ok(wi.m2Done()===false,'si el detalle no cuadra con el monto, el Momento 2 no se cierra');
  const fc=wi.faltan(1).find(x=>x.campo==='cuadre');
  ok(fc && /cuadre con el monto del proveedor/.test(fc.label) && /6,00/.test(fc.label),'y el aviso dice qué falta y por cuánto: '+(fc&&fc.label));
  ok(wi.documents().find(x=>x.id==='entrega').ready===false,'el acta que imprime la tabla de valores no sale con dos cifras distintas');
  ok(wi.checklistPendientes().some(x=>x.label==='El monto cuadra con el detalle de ítems'),'y la lista de verificación también lo frena');
  wi.ST.nav='captura'; wi.ST.step=1; wi.render();
  let html=wi.document.getElementById('app').innerHTML;
  ok(/No cuadra con el monto del proveedor/.test(html),'el recuadro de totales lo avisa en el momento, al lado de los números');
  // Con el monto bien puesto, cuadra
  wi.D().provs[0].monto='942.30'; wi.save(); wi.render();
  ok(wi.m2Done()===true,'con la oferta real (942,30) el Momento 2 se cierra',wi.faltan(1).map(x=>x.label).join(' | '));
  ok(/Cuadra con el monto del proveedor/.test(wi.document.getElementById('app').innerHTML),'y el recuadro lo confirma en verde');
  ok(wi.documents().find(x=>x.id==='entrega').ready===true,'y el acta ya se puede generar');
  const iv=wi.checklistEnvio().find(x=>x.label==='IVA aplicado y declarado');
  ok(iv.ok && /15 % sobre USD 402,00 y del 0 % sobre USD 480,00/.test(iv.detalle),'la lista de verificación declara cada tarifa con su base: '+iv.detalle);

  // Lo que recibe la plantilla
  const datos=wi.buildTemplateData();
  ok(datos.ivaMixto===true && datos.ivas.length===2,'{#ivas} trae una fila por tarifa e {ivaMixto} es verdadero');
  ok(datos.ivas[0].ivaPct==='15' && datos.ivas[0].subtotal==='402,00' && datos.ivas[0].iva==='60,30'
     && datos.ivas[1].ivaPct==='0' && datos.ivas[1].subtotal==='480,00' && datos.ivas[1].iva==='0,00',
     'cada fila con su tarifa, su base y su IVA',JSON.stringify(datos.ivas));
  ok(datos.ivaPct==='15% y 0','{ivaPct} suelto enumera las tarifas, para la plantilla que no use el bloque: '+datos.ivaPct);
  ok(datos.items.map(x=>x.ivaPct).join(',')==='0,15,15','y cada ítem lleva la suya en {#items}');
  // El documento de verdad
  const out=rellena(wi,'7_Orden_de_compra.docx');
  ok(/IVA \(15%\) sobre USD 402,00\s*60,30/.test(out),'la orden imprime «IVA (15%) sobre USD 402,00 · 60,30»');
  ok(/IVA \(0%\) sobre USD 480,00\s*0,00/.test(out),'y «IVA (0%) sobre USD 480,00 · 0,00»');
  ok(/TOTAL\s*942,30/.test(out),'con el total que cuadra con la oferta');

  // Con una sola tarifa, el documento sale exactamente como antes
  wi.ivaATodos('15');
  ok(wi.D().items.every(x=>x.iva==='15') && wi.D().ivaPct==='15','«Todos al 15 %» pone la misma tarifa a todos los ítems');
  const out1=rellena(wi,'7_Orden_de_compra.docx');
  ok(/IVA \(15%\)\s*132,30/.test(out1) && !/sobre USD/.test(out1),'con una sola tarifa: «IVA (15%) · 132,30», sin «sobre», igual que siempre');
  ok(wi.buildTemplateData().ivaPct==='15' && wi.buildTemplateData().ivaMixto===false,'y {ivaPct} vuelve a ser «15»');
  // Un ítem nuevo nace con la última tarifa aplicada a todos
  wi.ivaATodos('0'); wi.addItem();
  ok(wi.D().items[3].iva==='0','un ítem nuevo nace con la tarifa que se aplicó a todos');

  // Las ocho plantillas con tabla de valores se rellenan con tarifas mezcladas
  const wm=viveres(); wm.D().provs[0].monto='942.30'; wm.save();
  ['7_Orden_de_compra.docx','8_Orden_de_servicio.docx','9_Acta_entrega_recepcion.docx','10_Informe_satisfaccion.docx',
   '12_Acta_entrega_area_protegida.docx','16_Orden_de_compra_director.docx','17_Orden_de_servicio.docx','18_Informe_satisfaccion_CD.docx']
  .forEach(f=>{
    let o=''; try{ o=rellena(wm,f); }catch(e){ o='ERROR '+e.message; }
    ok(/IVA \(15%\) sobre USD 402,00/.test(o) && /IVA \(0%\) sobre USD 480,00/.test(o), f+' imprime una fila de IVA por tarifa', o.slice(0,80));
  });

  // «Otra…»: cualquier porcentaje, validado
  wm.ST.nav='captura'; wm.ST.step=1; wm.render();
  wm.prompt=()=>'8';
  const sel=wm.document.querySelector("select[data-ik='iva'][data-i='2']");
  sel.value='otra'; wm.onItem(sel);
  ok(wm.D().items[2].iva==='8','«Otra…» acepta una tarifa que no está en la lista: 8 %');
  ok([...wm.document.querySelectorAll("select[data-ik='iva'][data-i='0'] option")].some(o=>o.value==='8'),'y desde ahí se ofrece en todos los ítems');
  wm.prompt=()=>'ciento';
  const sel2=wm.document.querySelector("select[data-ik='iva'][data-i='1']");
  sel2.value='otra'; wm.onItem(sel2);
  ok(wm.D().items[1].iva==='15' && /no es válida/.test(wm.document.getElementById('toast').textContent),'una tarifa que no es número se rechaza y el ítem queda como estaba');
  // Cambiar la tarifa en el desplegable recalcula en el momento
  const sel3=wm.document.querySelector("select[data-ik='iva'][data-i='1']");
  sel3.value='0'; wm.onItem(sel3);
  ok(wm.itemTotals().iva===round2js(90*0.08) && /IVA \(8 %\) sobre USD 90,00/.test(wm.document.getElementById('a_totales').textContent),
     'cambiar la tarifa de un ítem recalcula el recuadro sin recargar: '+wm.document.getElementById('a_totales').textContent.replace(/\s+/g,' ').slice(0,120));

  // El umbral de USD 8.000 se mide con el IVA real
  const wd=viveres();
  wd.D().items=[{desc:'Raciones de campaña',unidad:'Unidad',cantidad:'500',punit:'14',iva:'0'},{desc:'Fundas',unidad:'Unidad',cantidad:'100',punit:'1',iva:'15'}];
  wd.save();
  ok(wd.montoConIva()===7115 && wd.firmaDirector()===false,'7.000 al 0 % y 100 al 15 %: total 7.115,00, la firma la AC (con un 15 % único eran 8.165,00 y pasaba al Director)');

  // Un expediente viejo no cambia ni un centavo
  const wv=nuevoDom(win=>{
    win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{areas:[{id:'a1',ap:'PNY',siglas:'PNY'}]},
      exps:[{id:'e1',nombre:'viejo',generated:{},data:{ivaPct:'12',items:[{desc:'A',unidad:'Unidad',cantidad:'2',punit:'100'}]}}],curId:'e1'}));
  });
  ok(wv.D().items[0].iva==='12','un expediente de antes hereda su IVA único en cada ítem (12 %)');
  ok(wv.itemTotals().total===224,'y su total sigue siendo el mismo: 224,00');
  // Un ítem cargado sin tarifa (a mano, desde fuera) toma la del expediente
  const ws=viveres(); ws.D().ivaPct='15'; ws.D().items=[{desc:'X',unidad:'Unidad',cantidad:'1',punit:'100'}];
  ok(ws.itemTotals().total===115,'un ítem sin tarifa propia lleva la del expediente');
  // y el subtotal + IVA impresos suman exactamente el total
  ws.D().items=[{desc:'X',unidad:'Unidad',cantidad:'3',punit:'0.333',iva:'15'},{desc:'Y',unidad:'Unidad',cantidad:'7',punit:'1.115',iva:'5'}];
  const tr=ws.itemTotals();
  ok(round2js(tr.sub+tr.iva)===tr.total,'subtotal + IVA = total, al centavo, también con precios de tres decimales');
}
function round2js(n){ return Math.round((n+Number.EPSILON)*100)/100; }

seccion('27 · Pegar el detalle desde Excel');
{
  const wx=nuevoDom();
  wx.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
  wx.newExp('Pegado');
  Object.assign(wx.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Bien'});
  wx.save();
  const pega=(texto,modo)=>{ wx.PASTE_OPEN=true; wx.ST.nav='captura'; wx.ST.step=1; wx.render();
    wx.document.getElementById('pastebox').value=texto; wx.procesarPaste(modo||'reemplazar'); };
  // La proforma del proveedor, copiada con su fila de títulos y en su orden
  pega(['Ítem\tCant.\tDescripción\tUnidad\tP. Unitario\tIVA %\tTotal',
        '1\t10\tArroz 50 kg\tu\t48,00\t0%\t480,00',
        '2\t150\tGasolina súper\tgal\t3,90\t15%\t585,00',
        '3\t2\tAgua destilada\tBidón\t1.150,50\tExento\t2.301,00',
        '\t\tSUBTOTAL\t\t\t\t3.366,00',
        '\t\tTOTAL\t\t\t\t3.453,75'].join('\n'));
  const it=wx.D().items;
  ok(it.length===3,'se leen los 3 ítems; la fila de títulos y las de totales no son ítems',it.map(x=>x.desc).join(' | '));
  ok(it[0].desc==='Arroz 50 kg' && it[0].cantidad==='10' && it[0].punit==='48','las columnas se reconocen por su título, en cualquier orden');
  ok(it[0].unidad==='Unidad' && it[1].unidad==='Galón','«u» y «gal» se vuelven Unidad y Galón');
  ok(it[2].unidad==='Bidón','una unidad que no está en la lista se conserva');
  ok(wx.document.querySelector("select[data-i='2'][data-ik='unidad']").value==='Bidón','y el desplegable la muestra, no se queda en «—»');
  ok(it[2].punit==='1150.5' && it[1].punit==='3.9','«1.150,50» y «3,90» se leen como en Ecuador');
  ok(it[0].iva==='0' && it[1].iva==='15' && it[2].iva==='0','la columna IVA trae la tarifa de cada ítem («0%», «15%», «Exento»)');
  // Una columna «IVA» con el VALOR del impuesto no se toma por tarifa: «12,00»
  // parecería un 12 %, pero «3,75» delata que la columna es de valores.
  pega('Descripción\tCantidad\tPrecio\tIVA\nBotas\t2\t40\t12,00\nPoncho\t1\t25\t3,75');
  ok(wx.D().items.length===2 && wx.D().items[0].punit==='40','«Precio» a secas se lee como precio unitario');
  ok(wx.D().items.every(x=>x.iva===wx.tarifaNueva()),'una columna IVA con valores y no tarifas se ignora entera: los ítems toman la de siempre',
     wx.D().items.map(x=>x.iva).join(','));
  // Sin títulos, el orden de siempre
  pega('Linterna\tUnidad\t4\t12.5\t15\nPilas AA\tunid\t24\t0,80\t15');
  ok(wx.D().items.length===2 && wx.D().items[1].desc==='Pilas AA' && wx.D().items[1].punit==='0.8' && wx.D().items[1].cantidad==='24',
     'sin fila de títulos: Descripción · Unidad · Cantidad · Precio · IVA');
  // Una primera fila que parece de títulos pero trae cifras es un ítem
  pega('Servicio de mantenimiento\tUnidad\t1\t500\nRevisión de frenos\tServicio\t2\t80');
  ok(wx.D().items.length===2 && wx.D().items[0].desc==='Servicio de mantenimiento' && wx.D().items[0].punit==='500',
     'una primera fila con cifras no se toma por títulos: no se pierde el primer ítem',wx.D().items.map(x=>x.desc).join(' | '));
  pega('Linterna\tUnidad\t4\t12.5\t15\nPilas AA\tunid\t24\t0,80\t15');
  // Agregar no borra lo que había
  pega('3 Machetes\n2 Limas','agregar');
  ok(wx.D().items.length===4 && wx.D().items[2].desc==='Machetes' && wx.D().items[2].cantidad==='3','«Agregar al final» suma a lo que había');
  // Reemplazar lo que ya tiene descripción, solo si la AC confirma
  wx.confirm=()=>false;
  pega('1 Otra cosa');
  ok(wx.D().items.length===4,'reemplazar el detalle pide confirmación y, si la AC dice que no, no toca nada');
  wx.confirm=()=>true;
  pega('');
  ok(/vacío/.test(wx.document.getElementById('toast').textContent),'pegar nada avisa, sin alert');
}

seccion('28 · Compra directa: hasta USD 1.000, con IVA');
// Por encima, la vía es comparación de precios o selección directa por
// excepción. Se mide lo mayor de lo que haya: presupuesto, oferta o detalle.
{
  const cd=()=>{
    const wc=nuevoDom();
    wc.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',lugar:'El Coca'}];
    wc.ST.cfg.ac='Lcda. Ana Torres'; wc.ST.cfg.acCorreo='atorres@fias.org.ec';
    wc.newExp('Víveres');
    Object.assign(wc.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Servicio',fechaInicio:'2026-11-03',numero:'12',
      objeto:'Alimentación del personal',partida:'3.1.2.2',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',plazo:'5',
      presupuesto:'1800',items:[{desc:'Raciones',unidad:'Servicio',cantidad:'100',punit:'',iva:'15'}]});
    wc.D().provs[0]={razon:'Comedor La Selva',ruc:'',dir:'',tel:'',monto:'',fof:'',genero:'M'};
    wc.save(); return wc;
  };
  const wc=cd();
  const r=wc.faltan(0).find(x=>/Compra directa solo hasta/.test(x.label));
  ok(r && r.campo==='presupuesto' && /USD 1\.000,00/.test(r.label) && /USD 1\.800,00/.test(r.label),
     'con un presupuesto de 1.800 el Momento 1 dice por qué no sigue: '+(r&&r.label));
  ok(wc.m1Done()===false,'y no se cierra');
  ok(wc.documents().every(x=>!x.ready && x.bloqueo),'ningún documento de la compra directa se puede generar');
  ok(wc.checklistPendientes().some(x=>x.label==='Compra directa dentro del límite'),'y la lista de verificación lo frena');
  wc.ST.nav='captura'; wc.ST.step=0; wc.render();
  let html=wc.document.getElementById('app').innerHTML;
  ok(/La compra directa llega hasta USD 1\.000,00/.test(html) && /Pasar a comparación de precios/.test(html),'el cartel lo explica junto al presupuesto y ofrece cambiar de vía en un clic');
  ok([...wc.document.querySelectorAll(".opcion[data-k='tipoProceso']")].some(o=>/Compra directa/.test(o.textContent)&&/1 proveedor, hasta USD 1\.000/.test(o.textContent)),
     'la opción ya lo dice al elegir: «Compra directa · 1 proveedor, hasta USD 1.000»');
  // Al escribir el presupuesto el cartel aparece y desaparece solo
  const pres=wc.document.querySelector("[data-k='presupuesto']");
  pres.value='900'; wc.onField(pres);
  ok(wc.document.querySelector('.cartel-cd').innerHTML==='' && !wc.faltan(0).some(x=>/Compra directa solo/.test(x.label)),'con 900 el cartel se va, sin recargar la pantalla');
  pres.value='1000'; wc.onField(pres);
  ok(!wc.cdExcede(),'USD 1.000 justos todavía es compra directa');
  pres.value='1000.01'; wc.onField(pres);
  ok(/llega hasta/.test(wc.document.querySelector('.cartel-cd').innerHTML),'y un centavo más ya no');
  // La oferta también cuenta
  const wo=cd(); Object.assign(wo.D(),{presupuesto:'950'}); wo.D().provs[0].monto='1150'; wo.save();
  ok(wo.faltan(1).some(x=>x.campo==='p0.monto' && /Compra directa solo hasta/.test(x.label)),'un presupuesto de 950 con una oferta de 1.150 tampoco pasa');
  // Cambiar de vía conserva lo escrito
  wc.D().presupuesto='1800'; wc.save();
  wc.cambiarVia('Comparación de precios');
  ok(wc.D().tipoProceso==='Comparación de precios' && wc.D().presupuesto==='1800' && wc.D().provs[0].razon==='Comedor La Selva' && wc.D().items[0].desc==='Raciones',
     '«Pasar a comparación de precios» cambia la vía y conserva presupuesto, proveedor e ítems');
  ok(wc.ST.nav==='captura' && wc.ST.step===0 && !wc.cdExcede(),'y deja a la AC en el Momento 1 para completar lo que pide la vía nueva');
}

seccion('29 · Lo que encontró el recorrido como AC');
{
  // Una instalación nueva empieza en blanco: nada de ejemplo pasa por real
  const wn=nuevoDom();
  ok(!wn.__SEED__.cfg,'el seed del repositorio no trae una Hoja de Datos de ejemplo');
  ok(wn.ST.cfg.ac==='' && wn.ST.cfg.areas.length===1 && wn.ST.cfg.areas[0].ap==='','instalación nueva: AC vacía y un área en blanco para llenar');
  ok(wn.faltanDeDatos().map(x=>x.label).indexOf('Nombre de la administradora contadora')>=0,'y la Hoja de Datos lo pide');
  wn.render();
  ok(wn.document.getElementById('badge_datos').style.display!=='none','el menú marca la Hoja de Datos mientras le falte algo');
  // El relleno «XXX» de versiones anteriores no es un nombre
  const wx=nuevoDom(win=>win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{ac:'XXX',acCorreo:'XXX@fias.org.ec',areas:[{id:'a1',ap:'PNY',siglas:'PNY',mae:'M',maeCargo:'J',ciudad:'Quito'}]},exps:[]})));
  ok(wx.faltanDeDatos().map(x=>x.label).join('|')==='Nombre de la administradora contadora|Correo de la administradora contadora','«XXX» cuenta como vacío');
  // La copia que exporta un coordinador trae su Hoja de Datos: hay que confirmarla
  const HTMLc=HTML.replace('window.__SEED__={"v":','window.__SEED__={"cfg":{"ac":"Lcda. Coordinadora","acCorreo":"c@fias.org.ec","ap":"RPF Chimborazo","siglas":"RPFCH","mae":"L. Paca","maeCargo":"Jefa"},"v":');
  const wcf=new JSDOM(HTMLc,{url:'http://localhost/generador/index.html',runScripts:'dangerously',beforeParse(win){win.fetch=undefined;}}).window;
  ok(wcf.ST.cfg.revisar===true && /Confirmar que la Hoja de Datos es la tuya/.test(wcf.faltanDeDatos()[0].label),'una Hoja de Datos que llega precargada se pide confirmar antes de firmar con ella');
  wcf.ST.nav='datos'; wcf.render();
  const btnConf=[...wcf.document.querySelectorAll('button')].find(b=>/son mis datos/.test(b.textContent));
  ok(!!btnConf,'la Hoja de Datos ofrece «Revisé: son mis datos»');
  btnConf.onclick();
  ok(!wcf.ST.cfg.revisar && wcf.faltanDeDatos().length===0,'y con eso queda confirmada');
  // El género del área se propone al escribir su nombre, y el desplegable lo muestra
  wn.ST.nav='datos'; wn.render();
  const apIn=wn.document.querySelector("[data-ai='0'][data-ak='ap']");
  apIn.value='Reserva Ecológica Cofán Bermejo'; wn.onArea(apIn);
  ok(wn.ST.cfg.areas[0].apGenero==='F' && wn.document.querySelector("select[data-ai='0'][data-ak='apGenero']").value==='F',
     '«Reserva…» propone femenino y el desplegable lo muestra al escribir');

  // Un proceso recién creado no aparenta tener momentos completos
  const wp=nuevoDom();
  wp.ST.cfg.ac='A'; wp.ST.cfg.acCorreo='a@b'; Object.assign(wp.ST.cfg.areas[0],{ap:'PN Yasuní',siglas:'PNY',mae:'M'});
  wp.prompt=()=>{ throw new Error('no debería preguntar'); };
  wp.crearExp();
  ok(wp.ST.exps.length===1 && wp.ST.nav==='captura','«+ Nuevo proceso» abre la captura sin preguntar nada');
  ok(wp.doneArr().every(x=>!x) && wp.momentoAlcanzado()===0,'y ningún momento sale con ✓ antes de elegir la vía (antes el 4 aparecía hecho)');
  ok(wp.faltan(3)[0].nav==='m1','lo que falta en los demás momentos remite al Momento 1');
  ok(/Empieza por el tipo de proceso/.test(wp.document.getElementById('aviso_momento').textContent),'en vez de doce pendientes, por dónde empezar');
  // El nombre sale del objeto mientras la AC no le ponga otro
  const dp=wp.D(); dp.tipoProceso='Compra directa'; dp.bienServicio='Bien'; wp.save(); wp.render();
  const obj=wp.document.querySelector("[data-k='objeto']");
  obj.value='Adquisición de botas de caucho para guardaparques'; wp.onField(obj);
  ok(wp.cur().nombre==='Adquisición de botas de caucho para guardaparques','el proceso toma el nombre de su objeto');
  ok(wp.document.getElementById('cap_nombre').textContent===wp.cur().nombre,'y el título lo muestra al momento');
  wp.prompt=()=>'Botas 2026'; wp.renombrarExp();
  obj.value='Otra cosa'; wp.onField(wp.document.querySelector("[data-k='objeto']"));
  ok(wp.cur().nombre==='Botas 2026','con «✎ Cambiar nombre» el nombre ya es de la AC y el objeto no lo pisa');
  // El aviso de arriba y la marca del campo se apagan al escribir, sin recargar
  wp.ST.step=0; wp.render();
  ok(/Fecha de inicio/.test(wp.document.getElementById('aviso_momento').textContent),'antes de llenarla, la fecha de inicio está en el aviso');
  const fi=wp.document.querySelector("[data-k='fechaInicio']");
  fi.value='2026-11-03'; wp.onField(fi);
  ok(!/Fecha de inicio/.test(wp.document.getElementById('aviso_momento').textContent),'al llenarla sale del aviso en el momento');
  ok(wp.document.querySelector("[data-dot='fechaInicio']").style.display==='none' && fi.style.borderColor==='','y su punto y su borde ámbar se apagan');
  // La unidad se propone al escribir la descripción
  const desc=wp.document.querySelector("[data-i='0'][data-ik='desc']");
  desc.value='Botas de caucho talla 42'; wp.onItem(desc);
  ok(wp.D().items[0].unidad==='Unidad' && wp.document.querySelector("[data-i='0'][data-ik='unidad']").value==='Unidad','la unidad se propone sola («Unidad» en un bien)');
  // El trato del proveedor se propone desde la razón social
  const raz=wp.document.querySelector("[data-p='0'][data-pk='razon']");
  raz.value='Comercial Orellana Cía. Ltda.'; wp.onProv(raz);
  ok(wp.D().provs[0].genero==='E' && wp.document.querySelector("[data-p='0'][data-pk='genero']").value==='E','«Comercial Orellana Cía. Ltda.» se propone como empresa');
  raz.value='José Lecaro'; wp.onProv(raz);
  ok(wp.D().provs[0].genero==='M','y si resulta una persona, vuelve a persona natural');
  const gsel=wp.document.querySelector("[data-p='0'][data-pk='genero']"); gsel.value='F'; wp.onProv(gsel);
  raz.value='Ferretería La Económica'; wp.onProv(raz);
  ok(wp.D().provs[0].genero==='F','lo que la AC eligió a mano no se pisa');
  // El número: se recuerda el último de esa área y ese año
  Object.assign(wp.D(),{fechaInicio:'2026-11-03',numero:'7',areaId:wp.ST.cfg.areas[0].id}); wp.save();
  wp.newExp('Otro'); Object.assign(wp.D(),{fechaInicio:'2026-11-20',areaId:wp.ST.cfg.areas[0].id}); wp.save();
  ok(/El último que usaste en PNY en 2026 es el 7/.test(wp.ayudaNumero()),'al numerar se recuerda el último usado: '+wp.ayudaNumero());

  // Lo que no aplica se dice así, no «Bloqueado» con una lista vacía
  const wa=nuevoDom();
  wa.ST.cfg.areas=[{id:'a1',ap:'PN Yasuní',siglas:'PNY',ciudad:'Quito',mae:'M',maeCargo:'J',lugar:'L'}];
  wa.ST.cfg.ac='A'; wa.ST.cfg.acCorreo='a@b';
  wa.newExp('Activo'); Object.assign(wa.D(),{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Activo fijo'}); wa.save();
  const recep=wa.documents().find(x=>x.id==='recep');
  ok(recep.noAplica===true,'el acta del Momento 3 de un bien no aplica: su acta va en el 4');
  wa.ST.nav='documentos'; wa.render();
  const htmlDocs=wa.document.getElementById('app').innerHTML;
  ok(/No aplica/.test(htmlDocs),'Documentos la muestra como «No aplica»');
  ok(!/Falta por llenar:<\/b>\s*<\/div>/.test(htmlDocs),'y ningún documento dice «Falta por llenar:» sin decir qué');
  wa.ST.nav='captura'; wa.render(); wa.renderRail();
  const rail=wa.document.getElementById('rail').textContent;
  ok((rail.match(/Acta de entrega-recepción/g)||[]).length===1,'el panel «Documentos que aplican» ya no la lista dos veces');
  ok(wa.resumenExp(wa.cur()).docsTot===wa.documents().filter(x=>x.tpl&&!x.noAplica).length,'y Mis procesos no la cuenta como pendiente');
  // Un documento del Momento 2 dice también lo que falta del 1
  const total=wa.faltan(0).length+wa.faltan(1).length;
  ok(/^M1: /.test(wa.resumenFaltanHasta(1)) && new RegExp('y '+(total-3)+' más$').test(wa.resumenFaltanHasta(1)),
     'lo que le falta a un documento del Momento 2 cuenta también lo del 1: '+wa.resumenFaltanHasta(1));
}

seccion('30 · El detalle de ítems se llena como una hoja de cálculo');
{
  const wt=nuevoDom();
  wt.ST.cfg.areas=[{id:'a1',ap:'PN Yasuní',siglas:'PNY',ciudad:'Quito',mae:'M',maeCargo:'J',lugar:'L'}];
  wt.ST.cfg.ac='A'; wt.ST.cfg.acCorreo='a@b';
  wt.newExp('Uniformes');
  Object.assign(wt.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Bien',tipoBien:'Bien de control',
    items:[{desc:'',unidad:'',cantidad:'',punit:'',iva:'15'}]});
  wt.save(); wt.ST.nav='captura'; wt.ST.step=0; wt.render();
  const q=(i,k)=>wt.document.querySelector("[data-i='"+i+"'][data-ik='"+k+"']");
  const tecla=(el,key)=>{ const ev=new wt.KeyboardEvent('keydown',{key:key,bubbles:true,cancelable:true}); el.dispatchEvent(ev); return ev.defaultPrevented; };
  const escribe=(el,v)=>{ el.value=v; wt.onItem(el); };
  ok(!wt.document.getElementById('itemcount') && !/Número de ítems/.test(wt.document.getElementById('app').innerHTML),
     'ya no está «Número de ítems / Aplicar», que borraba filas sin avisar al bajar el número');
  // Crear muchas filas de golpe, que solo agrega
  const caja=wt.document.getElementById('itemmas');
  ok(!!caja && caja.value===String(wt.D().items.length),'el número muestra cuántas filas hay');
  wt.fijarItems('100');
  ok(wt.D().items.length===100 && wt.document.activeElement===q(1,'desc'),'escribir 100 deja 100 filas (no suma) y el cursor en la primera nueva');
  wt.fijarItems('500');
  ok(wt.D().items.length===300,'el tope es de 300 ítems en total');
  wt.fijarItems('abc'); wt.fijarItems('0');
  ok(wt.D().items.length===300,'un número que no sirve no hace nada');
  wt.D().items[4].desc='Algo escrito'; wt.fijarItems('2');
  ok(wt.D().items.length===5 && wt.D().items[4].desc==='Algo escrito','al bajar solo se quitan filas vacías del final: lo escrito no se borra');
  wt.D().items[4].desc=''; wt.fijarItems('2');
  ok(wt.D().items.length===2 && wt.document.getElementById('itemmas').value==='2','y sin nada escrito quedan las que se pidieron');
  wt.D().items.length=1; wt.save(); wt.render();
  // Escribir y Enter: el siguiente ítem aparece con el cursor puesto
  escribe(q(0,'desc'),'Buzos volatilizados varios');
  ok(wt.D().items[0].unidad==='Unidad','la unidad se propone al escribir la descripción');
  ok(tecla(q(0,'desc'),'Enter') && wt.D().items.length===2,'Enter en el último ítem crea otro');
  ok(wt.document.activeElement===q(1,'desc'),'y deja el cursor en su descripción');
  ok(!tecla(q(1,'desc'),'Tab') && wt.D().items.length===2,'otras teclas no hacen nada raro');
  tecla(q(1,'desc'),'Enter');
  ok(wt.D().items.length===2,'Enter en un ítem vacío no crea otro vacío');
  escribe(q(1,'desc'),'Buzos estampados personalizados');
  // Cantidades: coma o punto, sin flechitas
  ok(q(0,'cantidad').type==='text' && q(0,'cantidad').getAttribute('inputmode')==='decimal','la cantidad es un campo de texto con teclado numérico: sin flechitas ni rueda que la cambien');
  escribe(q(0,'cantidad'),'60');
  tecla(q(0,'cantidad'),'Enter');
  ok(wt.document.activeElement===q(1,'cantidad'),'Enter en la cantidad baja a la cantidad del ítem siguiente');
  tecla(q(1,'cantidad'),'ArrowUp');
  ok(wt.document.activeElement===q(0,'cantidad'),'y la flecha hacia arriba sube');
  escribe(q(1,'cantidad'),'2,5');
  ok(wt.D().items[1].cantidad==='2.5','«2,5» se guarda como 2,5 y no como 25');
  ok(wt.numTecleado('1.250,5')==='1250.5' && wt.numTecleado('1,250.5')==='1250.5' && wt.numTecleado('abc')==='' && wt.numTecleado('1.5')==='1.5',
     'los dos separadores se entienden: «1.250,5», «1,250.5», «1.5»');
  ok(wt.fmtCantidad('1500')==='1.500' && wt.fmtCantidad('2.5')==='2,5' && wt.fmtCantidad('60')==='60','en el documento la cantidad sale a la ecuatoriana: «1.500», «2,5»');
  ok(wt.buildTemplateData().items[1].cantidad==='2,5','y así llega a la plantilla');
  // Cada ítem con su cantidad, no solo el primero
  escribe(q(1,'cantidad'),'');
  const fc=wt.faltan(0).find(x=>/Cantidad y unidad de cada ítem/.test(x.label));
  ok(fc && fc.campo==='i1.cantidad' && /ítem 2/.test(fc.label),'un segundo ítem sin cantidad ya no pasa: «'+(fc&&fc.label)+'»');
  ok(/E5C98A/i.test(q(1,'cantidad').getAttribute('style')||'') || q(1,'cantidad').style.borderColor!=='','la celda que falta se marca en ámbar');
  wt.irACampo('i1.cantidad');
  ok(wt.document.activeElement===q(1,'cantidad'),'el enlace del aviso lleva el cursor a esa celda');
  escribe(q(1,'cantidad'),'30');
  ok(q(1,'cantidad').style.borderColor==='' && !/Cantidad y unidad/.test(wt.document.getElementById('aviso_momento').textContent),'al llenarla se apaga la marca y sale del aviso, sin recargar');
  // Duplicar para tallas y variantes
  wt.duplicarItem(0);
  ok(wt.D().items.length===3 && wt.D().items[1].desc==='Buzos volatilizados varios' && wt.D().items[1].cantidad==='60','⧉ duplica el ítem justo debajo, con su cantidad y unidad');
  ok(wt.document.activeElement===q(1,'desc'),'y deja el cursor en la copia para cambiarle la talla');
  // Quitar con deshacer
  wt.delItem(1);
  ok(wt.D().items.length===2 && /Deshacer/.test(wt.document.getElementById('app').innerHTML),'quitar un ítem ofrece «Deshacer»');
  wt.delItem(0);
  wt.deshacerBorrado();
  ok(wt.D().items.length===2 && wt.D().items[0].desc==='Buzos volatilizados varios','«Deshacer» lo devuelve a su lugar');
  // Pegar varias filas directo en una descripción
  wt.addItem();
  let prevenido=false;
  wt.pegarEnItem({clipboardData:{getData:()=>'Gorras\tUnidad\t40\nBotas de caucho\tpares\t25\nPonchos de agua\tu\t25\n'},preventDefault(){prevenido=true;}}, q(2,'desc'));
  ok(prevenido && wt.D().items.length===5 && wt.D().items[2].desc==='Gorras' && wt.D().items[4].desc==='Ponchos de agua','tres filas de Excel pegadas en una descripción se vuelven tres ítems, sin abrir el panel');
  ok(wt.D().items[3].unidad==='Par' && wt.D().items[3].cantidad==='25','«pares» se reconoce como Par');
  prevenido=false;
  wt.pegarEnItem({clipboardData:{getData:()=>'Una sola línea\n'},preventDefault(){prevenido=true;}}, q(4,'desc'));
  ok(!prevenido && wt.D().items.length===5,'una sola línea se pega normal, dentro de la celda');
  escribe(q(4,'desc'),'Ponchos\nde agua');
  ok(wt.D().items[4].desc==='Ponchos de agua','un salto de línea en la descripción se vuelve espacio');
  ok(wt.UNIDAD.indexOf('Par')>=0 && wt.UNIDAD.indexOf('Resma')>=0 && wt.UNIDAD.indexOf('Quintal')>=0,'hay unidades para lo que se compra: Par, Resma, Quintal…');
  ok(/5 ítems/.test(wt.document.getElementById('a_nitems').textContent),'el contador dice cuántos ítems hay');
  // En el Momento 2, el aviso lleva a la primera celda sin precio
  Object.assign(wt.D().provs[0],{razon:'P',monto:'100'}); wt.save();
  wt.ST.step=1; wt.render();
  const fp=wt.faltan(1).find(x=>/Precio unitario de cada ítem/.test(x.label));
  ok(fp && fp.campo==='i0.punit' && /ítem 1/.test(fp.label),'en el Momento 2 el aviso nombra el primer ítem sin precio y lleva a su celda');
  escribe(q(0,'punit'),'12,50');
  ok(wt.D().items[0].punit==='12.5' && wt.document.getElementById('a_ptot0').textContent==='750,00','el precio acepta coma y el total de la fila se calcula al momento');
  tecla(q(0,'punit'),'Enter');
  ok(wt.document.activeElement===q(1,'punit'),'Enter baja al precio del ítem siguiente');
}

seccion('31 · Los datos de ejemplo de versiones anteriores se vacían');
{
  const wv=nuevoDom(win=>win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{ac:'Lcda. María Salazar',acCorreo:'msalazar@fias.org.ec',
    areas:[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',mae:'Tnte. Crnl. Jorge Andrade',maeCargo:'Jefe',ciudad:'Quito',lugar:'Estación El Coca, Orellana'}]},exps:[]})));
  const c=wv.ST.cfg;
  ok(c.ac==='' && c.acCorreo==='' && c.areas[0].mae==='' && c.areas[0].ap==='' && c.areas[0].siglas==='','la AC, el correo, el jefe y el área de ejemplo se vacían al abrir');
  ok(wv.faltanDeDatos().length>0,'y la Hoja de Datos los pide de nuevo');
  const wr=nuevoDom(win=>win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{ac:'Lcda. Ana Torres',acCorreo:'atorres@fias.org.ec',
    areas:[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',mae:'Ing. Rosa Tapia',maeCargo:'Jefa',ciudad:'Quito',lugar:'Otavalo'}]},exps:[]})));
  ok(wr.ST.cfg.ac==='Lcda. Ana Torres' && wr.ST.cfg.areas[0].ap==='Parque Nacional Yasuní','los datos reales no se tocan');
}

seccion('32 · Texto largo: cada línea, un párrafo de Word');
// Las invitaciones y la solicitud de cotización traían escrito «(Detallar
// información técnica, cronograma…)» y salía tal cual si la AC no lo cambiaba en
// Word. Hoy es {condicionesEspecificas}, opcional, y lo que se escribe con varias
// líneas sale con un párrafo por línea —no con saltos de línea, que en un texto
// justificado estiran la última línea de cada tramo—.
const seccion35=async()=>{
// ---------------------------------------------------------------- 35
seccion('35 · La nube: lo de cada AC se guarda en la tabla `magica` sin perder nada');
{
  // Base de mentira con la misma forma que usa la página: from().select/upsert/delete.
  const filas=[]; // {dueno,clave,datos}
  // jsonb devuelve las claves en otro orden: la base de mentira también, para que se note.
  const jsonb=v=>Array.isArray(v)?v.map(jsonb):v&&typeof v==='object'?Object.keys(v).sort((x,y)=>x.length-y.length||(x<y?-1:1)).reduce((o,k)=>(o[k]=jsonb(v[k]),o),{}):v;
  const pedidos=[];
  const db={ from(){ return {
    select(cols){ const t=[]; pedidos.push(cols);
      const q={ eq:(c,v)=>(t.push(f=>f[c]===v),q), like:(c,v)=>(t.push(f=>f[c].startsWith(v.replace('%',''))),q), not:(c,_,v)=>(t.push(f=>!f[c].startsWith(v.replace('%',''))),q),
        then:(si,no)=>Promise.resolve({data:filas.filter(f=>t.every(g=>g(f))).map(f=>/h:/.test(cols)?{clave:f.clave,h:f.datos.h}:{clave:f.clave,datos:jsonb(JSON.parse(JSON.stringify(f.datos)))})}).then(si,no) }; return q; },
    upsert(arr){ arr.forEach(x=>{ const i=filas.findIndex(f=>f.dueno===x.dueno&&f.clave===x.clave); if(i<0) filas.push(x); else filas[i]=x; }); return Promise.resolve({}); },
    delete(){ return { eq:(c,v)=>({ in:(c2,ks)=>{ ks.forEach(k=>{ const i=filas.findIndex(f=>f.dueno===v&&f.clave===k); if(i>=0) filas.splice(i,1); }); return Promise.resolve({}); } }) }; }
  }; } };
  const conNube=pre=>{ const x=nuevoDom(pre); x.NUBE.db=db; x.NUBE.correo='ana@fias.org'; return x; };

  let a=conNube(); a.newExp('Compra uno'); a.newExp('Compra dos');
  await a.nubeSincronizar();
  ok(filas.length===3 && filas.every(f=>f.dueno==='ana@fias.org'),'primera vez: sube la Hoja de Datos y cada expediente en su fila',filas.map(f=>f.clave).join());

  // Otro navegador de la misma AC, vacío: trae todo.
  let b=conNube(); await b.nubeSincronizar();
  ok(b.ST.exps.length===2 && b.ST.exps[0].nombre==='Compra uno','un navegador nuevo recibe sus expedientes');

  // Cambios en uno llegan al otro; quitar un expediente lo quita de la base.
  b.ST.exps[0].nombre='Compra uno (editada)'; b.save(); await b.nubeEmpujar();
  await a.nubeSincronizar();
  ok(a.ST.exps[0].nombre==='Compra uno (editada)','lo que cambió en un navegador llega al otro');
  a.ST.exps=a.ST.exps.filter(e=>e.nombre!=='Compra dos'); a.save(); await a.nubeEmpujar();
  ok(!filas.some(f=>f.datos.nombre==='Compra dos'),'quitar un expediente lo quita de la base');

  // Conflicto: las dos cambiaron lo mismo → nada se pierde, la otra entra como copia.
  a.ST.exps[0].nombre='Versión de A'; a.save(); b.ST.exps[0].nombre='Versión de B'; b.save();
  await b.nubeEmpujar(); await a.nubeSincronizar();
  const nombres=a.ST.exps.map(e=>e.nombre);
  ok(nombres.includes('Versión de A') && nombres.some(n=>/Versión de B.*copia de la nube/.test(n)),'si cambiaron las dos, se conserva la local y la otra entra como copia',nombres.join(' | '));

  // La AC de otro correo no ve nada de esto.
  const c=conNube(); c.NUBE.correo='luis@fias.org'; await c.nubeSincronizar();
  ok(c.ST.exps.length===0,'otra persona no recibe los expedientes de Ana');

  // Lo que pasó con Instrumentos en el cambio de dominio: un navegador nuevo, a media bajada, subía
  // lo suyo —en blanco— encima de lo bueno.
  const mia=c=>filas.find(f=>f.dueno==='ana@fias.org'&&f.clave===c);
  a.ST.cfg.ac='Ana Ejemplo'; a.ST.cfg.areas=[{id:'a1',ap:'Reserva Ejemplo',siglas:'RE'},{id:'a2',ap:'Parque Ejemplo',siglas:'PE'}]; a.ST.exps[0].data.areaId='a1'; a.save(); await a.nubeEmpujar();
  const n1=conNube(); n1.ST.cfg.ac='Ana'; n1.ST.cfg.areas=[{id:'z9',ap:'reserva ejemplo',siglas:'',lugar:'Oficina nueva'}]; n1.newExp('Hecho en la dirección nueva'); n1.D().areaId='z9';
  const leyendo=n1.nubeLeer(); n1.save(); await n1.nubeEmpujar();
  ok(mia('cfg').datos.cfg.areas.length===2,'mientras no ha leído la base, un navegador nuevo no sube nada');
  await leyendo;
  ok(n1.ST.cfg.ac==='Ana Ejemplo' && n1.ST.cfg.areas.map(x=>x.id).join()==='a1,a2' && mia('cfg').datos.cfg.ac==='Ana Ejemplo','en un navegador nuevo manda la Hoja de Datos de la nube, aunque aquí se haya escrito otra');
  ok(n1.ST.cfg.areas[0].lugar==='Oficina nueva' && n1.ST.exps.find(e=>/dirección nueva/.test(e.nombre)).data.areaId==='a1','lo que solo estaba aquí llena lo vacío, y el proceso apunta al área que quedó');
  const roto=conNube(); roto.newExp('Sin leer'); const antes=JSON.stringify(filas); const from=db.from; db.from=()=>{ throw new Error('sin red'); };
  await roto.nubeLeer(); db.from=from;
  ok(JSON.stringify(filas)===antes && roto.NUBE.estado==='error' && !roto.NUBE.leida,'si la lectura falla, no sube nada y lo dice');
  await roto.nubeEmpujar();
  ok(roto.NUBE.leida && filas.some(f=>f.datos.nombre==='Sin leer'),'y al reintentar lee primero y después sube');

  // Un proceso editado y no subido (pestaña cerrada antes de tiempo) no se duplica al volver.
  await a.nubeSincronizar(); const cuantos=a.ST.exps.length; a.ST.exps[0].nombre='Editado y sin subir'; a.save();
  await a.nubeSincronizar();
  ok(a.ST.exps.length===cuantos,'si la base no cambió, no sale una «copia de la nube» de más',a.ST.exps.map(e=>e.nombre).join(' | '));
  // Las huellas de la versión anterior (dependían del orden de las claves) se rehacen.
  const viejas={}; Object.entries(a.nubeFilas()).forEach(([k,v])=>viejas[k]=a.huella(JSON.stringify(v)));
  const v1=conNube(win=>{ win.localStorage.setItem('fap_v3',a.localStorage.getItem('fap_v3')); win.localStorage.setItem('fap_nube',JSON.stringify({correo:'ana@fias.org',hash:viejas})); });
  v1.nubeLeerHash(); v1.ST.exps[0].nombre='Editado con la versión nueva'; await v1.nubeSincronizar();
  ok(v1.ST.exps.length===cuantos,'al pasar de la versión anterior tampoco se duplica nada',v1.ST.exps.map(e=>e.nombre).join(' | '));

  // Diciembre de 2026: con el campo «¿cumplió?» recién añadido, cada proceso salía repetido al abrir.
  // La base y este navegador guardan lo mismo, sin el campo nuevo, y la huella es de cualquiera de las dos versiones.
  const sinCampo=x=>{ const y=JSON.parse(JSON.stringify(x)); delete y.data.cumplio; return y; };
  for(const [v,h] of [[1,(w,e)=>w.huella(JSON.stringify(e))],[2,(w,e)=>w.huella(w.jsonEstable(e))]]){
    const viejo=JSON.parse(a.localStorage.getItem('fap_v3')); viejo.exps=viejo.exps.slice(0,2).map((e,i)=>Object.assign(sinCampo(e),{id:'c'+v+i,nombre:'Campo nuevo '+v+i}));
    const hash={}, correo='campo'+v+'@fias.org'; viejo.exps.forEach(e=>{ hash['exp:'+e.id]=h(a,e); filas.push({dueno:correo,clave:'exp:'+e.id,datos:JSON.parse(JSON.stringify(e))}); });
    // Y la primera la cambió en otra computadora: tiene que llegar, no duplicarse.
    filas.find(f=>f.dueno===correo&&f.clave==='exp:c'+v+'0').datos.nombre='Cambiado en la otra';
    const w=conNube(win=>{ win.localStorage.setItem('fap_v3',JSON.stringify(viejo)); win.localStorage.setItem('fap_nube',JSON.stringify(v===2?{v,correo,hash}:{correo,hash})); });
    w.NUBE.correo=correo; w.nubeLeerHash(); await w.nubeSincronizar();
    ok(w.ST.exps.map(e=>e.nombre).join()==='Cambiado en la otra,Campo nuevo '+v+'1','un campo nuevo en la app no duplica los procesos (huellas v'+v+')',w.ST.exps.map(e=>e.nombre).join(' | '));
  }
  // Las copias que ya salieron: se quitan solas las que dicen lo mismo que su original.
  const q=conNube(); q.NUBE.correo='copias@fias.org'; q.newExp('Limpieza'); q.D().objeto='Aseo'; const o1=q.ST.exps[0];
  const cop=(id,f)=>{ const x=JSON.parse(JSON.stringify(o1)); x.id=id; x.nombre='Limpieza (copia de la nube)'; if(f) f(x); q.ST.exps.push(x); };
  cop('igual',x=>delete x.data.cumplio); cop('distinta',x=>x.data.objeto='Aseo y jardines'); cop('cerrada'); q.saveHistorial([{expId:'cerrada'}]); q.ST.curId='igual';
  filas.push({dueno:'copias@fias.org',clave:'exp:igual',datos:JSON.parse(JSON.stringify(q.ST.exps[1]))}); await q.nubeSincronizar();
  ok(q.ST.exps.map(e=>e.id).join()===[o1.id,'distinta','cerrada'].join()&&q.ST.curId===o1.id&&!filas.some(f=>f.clave==='exp:igual'),'la copia idéntica se quita; la que difiere o ya se cerró, no',q.ST.exps.map(e=>e.id).join());

  // El navegador perdió un proceso (sin espacio, por ejemplo): vuelve de la base en vez de borrarse allá.
  await a.nubeSincronizar(); const perdido=a.ST.exps[1].id; a.ST.exps.splice(1,1); await a.nubeSincronizar();
  ok(a.ST.exps.some(e=>e.id===perdido) && !!mia('exp:'+perdido),'lo que falta al abrir se trae de la nube: solo se borra lo que la AC quita');

  // Historial y plantillas propias: antes vivían solo en el navegador.
  a.saveHistorial([{expId:'e1',fecha:'2026-10-01'}]); a.TPL_PROPIAS['7_Orden_de_compra.docx']='V29yZCBwcm9waW8='; a.guardarPropias(); await a.nubeEmpujar();
  const n2=conNube(win=>win.localStorage.setItem('fap_historial',JSON.stringify([{expId:'e2',fecha:'2026-11-01'}]))); pedidos.length=0; await n2.nubeSincronizar();
  ok(n2.loadHistorial().map(h=>h.expId).join()==='e1,e2' && mia('historial').datos.length===2,'el historial viaja, y los dos se juntan sin repetir');
  ok(n2.ST.tpls['7_Orden_de_compra.docx']==='V29yZCBwcm9waW8=' && n2.tplEsPropia('7_Orden_de_compra.docx'),'la plantilla que subió a mano también');
  pedidos.length=0; await n2.nubeSincronizar();
  ok(pedidos.join('|')==='clave,datos|clave,h:datos->>h','y no se vuelve a bajar el Word si no cambió',pedidos.join('|'));
  n2.delTpl('7_Orden_de_compra.docx'); await n2.nubeEmpujar();
  ok(!mia('tpl:7_Orden_de_compra.docx'),'quitarla la quita de la nube');

  // La base se vació: lo que aquí consta como «ya guardado» se vuelve a subir.
  filas.length=0; await n2.nubeSincronizar();
  ok(n2.ST.exps.length>0 && filas.filter(f=>/^exp:/.test(f.clave)).length===n2.ST.exps.length,'si la base aparece vacía, se sube todo otra vez en vez de darlo por guardado');

  // Sin sesión: save() no intenta nada y La Mágica sigue igual.
  const d=nuevoDom(); d.newExp('Solo local'); ok(d.NUBE.db===null && d.ST.exps.length===1,'sin sesión todo queda en el navegador');
}
};
(async()=>{
  const SAL='';
  const parrafos=xml=>(xml.match(/<w:p[ >](?:(?!<w:p[ >])[\s\S])*?<\/w:p>/g)||[]);
  const txt=p=>p.replace(/<w:br\/>/g,'↵').replace(/<(?!\/?w:t[ >])[^>]*>/g,'').replace(/<\/?w:t[^>]*>/g,'');
  const wl=nuevoDom();
  ['3_Invitacion_comparacion.docx','4_Invitacion_seleccion.docx','20_Solicitud_cotizacion_renovacion.docx'].forEach(f=>{
    const x=new PizZip(wl.ST.tpls[f],{base64:true}).file('word/document.xml').asText();
    ok(x.indexOf('(Detallar')<0 && /\{#condicionesEspecificas\}[\s\S]*\{condicionesEspecificas\}[\s\S]*\{\/condicionesEspecificas\}/.test(x),
       f+': la nota «(Detallar…)» es ahora {condicionesEspecificas}, dentro de su condición');
  });
  // Un expediente de comparación con dos textos largos
  wl.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi',siglas:'RECC',ciudad:'Quito',mae:'R. Tapia',maeCargo:'Jefa',maeGenero:'F',apGenero:'F',lugar:'Otavalo'}];
  wl.ST.cfg.ac='Lcda. María Salazar';
  wl.newExp('Equipos');
  const d=wl.D();
  const COND='Los GPS deben traer cargador de vehículo.\n\nEntrega en la sede de Otavalo, de lunes a viernes.';
  ok('condicionesEspecificas' in d,'un expediente nuevo trae el campo');
  Object.assign(d,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Activo fijo',
    fechaInicio:'2026-09-10',numero:'3',objeto:'Equipos de campo\nsegunda línea del objeto',plazo:'20',presupuesto:'2000',
    partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',
    formaPago:'Factura electrónica\r\nActa de entrega-recepción  \n',
    condicionesEspecificas:COND,
    fechaInvitacion:'2026-09-11',fechaLimite:'2026-09-18',horaLimite:'17:00',items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:''}]});
  d.provs[0]={razon:'Equipos del Norte S.A.',ruc:'',dir:'',tel:'',monto:'',fof:'',genero:'E'};
  wl.save();
  // La pantalla: el campo está donde se describe el requerimiento
  wl.ST.nav='captura'; wl.ST.step=0; wl.render();
  const campo=wl.document.querySelector('textarea[data-k="condicionesEspecificas"]');
  ok(!!campo && /Si lo dejas vacío, no sale nada/.test(campo.parentNode.textContent),'el Momento 1 de una comparación pide las condiciones, opcionales');
  ok(/Cada línea sale como un párrafo/.test(wl.document.querySelector('textarea[data-k="formaPago"]').parentNode.textContent),'y la forma de pago avisa que cada línea es un párrafo');
  campo.value='Escrito en pantalla.\nSegunda línea.'; wl.onField(campo);
  ok(wl.D().condicionesEspecificas==='Escrito en pantalla.\nSegunda línea.','lo escrito en el campo se guarda en el expediente');
  wl.D().condicionesEspecificas=COND;
  // Generar de verdad, por fillDoc
  let blob=null;
  wl.URL.createObjectURL=b=>{ blob=b; return 'blob:x'; }; wl.URL.revokeObjectURL=()=>{};
  const realCreate=wl.document.createElement.bind(wl.document);
  wl.document.createElement=function(t){ const el=realCreate(t); if(t==='a') el.click=function(){}; return el; };
  const generar=async(slot,extra)=>{ blob=null; const ok1=wl.fillDoc(slot, wl.buildTemplateData(extra||{}), 'x');
    if(!ok1||!blob) return null; const ab=await blob.arrayBuffer(); return new PizZip(Buffer.from(ab)); };
  const z3=await generar('3_Invitacion_comparacion.docx',{invitado:'Equipos del Norte S.A.'});
  ok(!!z3,'la invitación se genera');
  const x3=z3.file('word/document.xml').asText(), ps3=parrafos(x3), t3=ps3.map(txt);
  ok(x3.indexOf(SAL)<0,'la marca interna no queda en el documento');
  const iPago=t3.findIndex(t=>/^Forma de pago: Factura electrónica$/.test(t));
  ok(iPago>=0 && t3[iPago+1]==='Acta de entrega-recepción','la forma de pago: cada línea un párrafo, sin espacios ni líneas en blanco colgando', t3.slice(Math.max(iPago,0),iPago+2).join(' ‖ '));
  const numXml=z3.file('word/numbering.xml').asText();
  const numId=(ps3[iPago].match(/<w:numId w:val="(\d+)"/)||[])[1];
  const abs=(numXml.match(new RegExp('<w:num w:numId="'+numId+'"[^>]*>[\\s\\S]*?<w:abstractNumId w:val="(\\d+)"'))||[])[1];
  const izq=((numXml.match(new RegExp('<w:abstractNum\\b[^>]*w:abstractNumId="'+abs+'"[\\s\\S]*?<w:lvl w:ilvl="0"[\\s\\S]*?w:left="(\\d+)"'))||[])[1]);
  ok(!!numId && !/<w:numPr>/.test(ps3[iPago+1]) && new RegExp('<w:ind w:left="'+izq+'" w:firstLine="0"/>').test(ps3[iPago+1]),
     'en una lista, la segunda línea no repite la viñeta: queda alineada con el texto del punto', 'numId '+numId+' · left '+izq);
  const iCond=t3.indexOf('Los GPS deben traer cargador de vehículo.');
  ok(iCond>=0 && t3[iCond+1]==='' && t3[iCond+2]==='Entrega en la sede de Otavalo, de lunes a viernes.','las condiciones salen en sus párrafos (la línea en blanco se respeta)', t3.slice(Math.max(iCond,0),iCond+3).join(' ‖ '));
  ok(!/<w:i\/>/.test(ps3[iCond]) && /<w:jc w:val="both"\/>/.test(ps3[iCond+2]),'sin la cursiva de la nota, y justificadas como el párrafo de la plantilla');
  ok(t3.some(t=>t.indexOf('Equipos de campo↵segunda línea del objeto')>=0),'{objeto}, que va entre comillas dentro de una frase, no se parte en párrafos');
  const dir=require('fs').mkdtempSync(require('path').join(require('os').tmpdir(),'largo-'));
  const ruta=require('path').join(dir,'invitacion.docx');
  require('fs').writeFileSync(ruta, z3.generate({type:'nodebuffer'}));
  const v=require('child_process').spawnSync('python3',[require('path').join(__dirname,'validar_docx.py'),ruta],{encoding:'utf8'});
  if(v.error) console.log('  · (sin python3: no se pasó por validar_docx.py)');
  else ok(v.status===0,'validar_docx.py dice que Word abre la invitación', (v.stdout+v.stderr).trim().split('\n').slice(-2).join(' | '));
  // Vacío: el párrafo desaparece
  wl.D().condicionesEspecificas=''; wl.save();
  const zv=await generar('3_Invitacion_comparacion.docx',{invitado:'Equipos del Norte S.A.'});
  const tv=parrafos(zv.file('word/document.xml').asText()).map(txt);
  ok(tv.length===ps3.length-3 && !tv.some(t=>/Detallar|condicionesEspecificas/.test(t)),'sin condiciones, ese párrafo no sale: ni la nota ni un hueco', tv.length+' / '+ps3.length);
  // Una fila repetida no repite los ids de Word
  wl.D().items=[1,2,3].map(i=>({desc:'Cosa '+i,unidad:'Unidad',cantidad:'1',punit:'10'})); wl.save();
  const zFilas=await generar('8_Orden_de_servicio.docx'), xFilas=zFilas.file('word/document.xml').asText(), ids=xFilas.match(/w14:paraId="[^"]*"/g)||[];
  ok(xFilas.indexOf('Cosa 3')>=0 && new Set(ids).size===ids.length,'una orden con tres ítems no repite ningún identificador de párrafo o fila', ids.length-new Set(ids).size+' repetidos');
  // Formato en las condiciones: negrita y viñetas llegan al Word, que sigue abriendo
  wl.D().condicionesEspecificas='Entrega **en sitio**\n- GPS con *cargador*\n- Manual en __español__'; wl.save();
  const zf=await generar('3_Invitacion_comparacion.docx',{invitado:'Equipos del Norte S.A.'});
  const xf=zf.file('word/document.xml').asText(), tf=parrafos(xf).map(txt);
  const iF=tf.findIndex(t=>/^Entrega en sitio$/.test(t));
  ok(iF>=0 && /^•/.test(tf[iF+1]) && /GPS con cargador/.test(tf[iF+1]) && /Manual en español/.test(tf[iF+2]) && !/[-]|\*\*/.test(xf),
     'en la invitación, las condiciones salen con su negrita y sus viñetas', tf.slice(Math.max(iF,0),iF+3).join(' ‖ '));
  ok(/<w:b\/>[\s\S]{0,200}?en sitio/.test(xf) && /<w:i\/>[\s\S]{0,200}?cargador/.test(xf) && /<w:u w:val="single"\/>[\s\S]{0,200}?español/.test(xf),'negrita, cursiva y subrayado de verdad, no asteriscos');
  const rutaF=require('path').join(dir,'formato.docx');
  require('fs').writeFileSync(rutaF, zf.generate({type:'nodebuffer'}));
  const vf=require('child_process').spawnSync('python3',[require('path').join(__dirname,'validar_docx.py'),rutaF],{encoding:'utf8'});
  if(!vf.error) ok(vf.status===0,'validar_docx.py dice que Word abre la invitación con formato', (vf.stdout+vf.stderr).trim().split('\n').slice(-2).join(' | '));
  wl.ST.nav='captura'; wl.ST.step=0; wl.render();
  ok(!!wl.document.querySelector('#f_condicionesEspecificas') && wl.document.querySelector('#f_condicionesEspecificas').previousElementSibling.getAttribute('role')==='toolbar','la captura trae la barra de formato junto al texto largo');
  // En la orden, la forma de pago va sola en su párrafo
  Object.assign(wl.D(),{fechaAdj:'2026-09-20',adjudicado:'Equipos del Norte S.A.'});
  Object.assign(wl.D().provs[0],{ruc:'1791234567001',dir:'Av. Amazonas',monto:'1150',fof:'2026-09-15'});
  wl.save();
  const z7=await generar('7_Orden_de_compra.docx');
  const t7=parrafos(z7.file('word/document.xml').asText()).map(txt);
  const i7=t7.indexOf('Factura electrónica');
  ok(i7>=0 && t7[i7+1]==='Acta de entrega-recepción.','en la orden de compra, un párrafo por documento requerido', t7.slice(Math.max(i7,0),i7+2).join(' ‖ '));
  // La renovación también lo pide
  wl.newExp('Renovación'); Object.assign(wl.D(),{areaId:'a1',tipoProceso:'Renovación',bienServicio:'Servicio'}); wl.save();
  wl.ST.nav='captura'; wl.ST.step=0; wl.render();
  ok(!!wl.document.querySelector('textarea[data-k="condicionesEspecificas"]'),'el Momento 1 de una renovación también pide las condiciones (van en la solicitud de cotización)');
  wl.newExp('Compra'); Object.assign(wl.D(),{areaId:'a1',tipoProceso:'Compra directa',bienServicio:'Bien'}); wl.save();
  wl.ST.nav='captura'; wl.ST.step=0; wl.render();
  ok(!wl.document.querySelector('textarea[data-k="condicionesEspecificas"]'),'una compra directa no lo pide: no tiene invitación');
  // Un expediente de antes, sin el campo, lo recibe al abrir
  const wvieja=nuevoDom(win=>{ const e={id:'e1',nombre:'Viejo',data:{areaId:'',tipoProceso:'Comparación de precios',provs:[],items:[]}};
    win.localStorage.setItem('fap_v3',JSON.stringify({cfg:{},exps:[e],curId:'e1'})); });
  ok(wvieja.ST.exps[0].data.condicionesEspecificas==='','un expediente de antes recibe el campo al abrir, para que lo escrito se guarde');
  // Una sola función, en las dos herramientas
  const fuente=archivo=>{ const t=require('fs').readFileSync(require('path').join(__dirname,'..',archivo),'utf8');
    const i=t.indexOf('function partirParrafosXml('); return i<0?null:t.slice(i, t.indexOf('\n}\n',i)+2); };
  const fm=fuente('generador/index.html'), fi=fuente('instrumentos/index.html');
  ok(!!fm && fm===fi,'partirParrafosXml es la misma, letra por letra, en La Mágica y en el Generador de Instrumentos');
  const fuenteDe=(archivo,nombre)=>{ const t=require('fs').readFileSync(require('path').join(__dirname,'..',archivo),'utf8');
    const i=t.indexOf('function '+nombre+'('); return i<0?null:t.slice(i, t.indexOf('\n}\n',i)+2); };
  ok(['marcarFormato','barraFormato','aplicarFormato','teclaFormato','teclaBarraFormato'].every(n=>{ const a=fuenteDe('generador/index.html',n); return !!a && a===fuenteDe('instrumentos/index.html',n); }),
     'la barra de formato y marcarFormato son las mismas en las dos herramientas');

})().then(async()=>{
  seccion('33 · Lo que va por contrato termina en el envío a la Unidad Operativa');
// La recepción y la entrega de un contrato vienen después, con el contrato
// firmado, y no las hace La Mágica. Un proceso por contrato mostraba cuatro
// momentos y dejaba el «Informe de satisfacción» o el «Acta de entrega» como
// pendientes que no le tocaban a la AC.
{
  const arma=(extra)=>{
    const w8=nuevoDom();
    w8.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',maeGenero:'M',apGenero:'M',lugar:'El Coca'}];
    w8.ST.cfg.ac='Lcda. Ana Torres'; w8.ST.cfg.acCorreo='atorres@fias.org.ec';
    w8.newExp('Mantenimiento 2027'); const d=w8.D();
    Object.assign(d,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Activo fijo',
      fechaInicio:'2026-11-10',numero:'8',objeto:'Mantenimiento',plazo:'20',presupuesto:'6000',
      partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
      fechaInvitacion:'2026-11-11',fechaLimite:'2026-11-18',horaLimite:'17:00',fechaAdj:'2026-11-20',adjudicado:'Proveedor A',presencialVirtual:'presencial',
      fechaConvocatoria:'2026-11-19',horaSesion:'09:30',horaCierre:'11:00',lugarSesion:'Oficina del área',
      items:[{desc:'Repuestos',unidad:'Juego',cantidad:'2',punit:'2608.6956522'}]},extra||{});
    d.provs[0]={razon:'Proveedor A',ruc:'1',dir:'x',tel:'',monto:'6000',fof:'2026-11-15',hof:'10:00',tec:'cumple',genero:'E'};
    w8.save(); return w8;
  };
  // Por orden (20 días): todo como antes.
  let w8=arma();
  ok(w8.vaPorContratoUO()===false && w8.nMomentos()===4,'por orden siguen siendo cuatro momentos');
  ok(w8.momentosNombres().join(',')==='Apertura,Adjudicación,Recepción,Entrega','con Recepción y Entrega');
  ok(w8.documents().map(x=>x.id).join(',')==='inicio,invit,acta,orden,recep,entrega','y sus documentos de siempre');

  // Por contrato (más de 30 días): tres momentos.
  w8=arma({plazo:'45'});
  ok(w8.vaPorContratoUO()===true && w8.nMomentos()===3,'con 45 días de plazo va por contrato: tres momentos');
  ok(w8.momentosNombres().join(',')==='Apertura,Adjudicación,Contrato · U. Operativa','el tercero es el envío a la Unidad Operativa',w8.momentosNombres().join(','));
  const docs=w8.documents();
  ok(docs.map(x=>x.id).join(',')==='inicio,invit,acta,orden,contratoUO','sin recepción ni entrega',docs.map(x=>x.id).join(','));
  ok(docs.find(x=>x.id==='orden').noAplica===true,'la orden se muestra como «No aplica», no como bloqueada');
  const ctr=docs.find(x=>x.id==='contratoUO');
  ok(ctr.m===3 && !ctr.tpl && /Unidad Operativa/.test(ctr.note),'el documento del Momento 3 es el contrato, que hace la Unidad');
  ok(w8.m1Done() && w8.m2Done() && !w8.m3Done(),'los dos primeros cierran; el tercero espera el envío');
  ok(w8.faltan(2).map(x=>x.label).join('|')==='Enviar el expediente a la Unidad Operativa','y lo único que pide es enviar',w8.faltan(2).map(x=>x.label).join('|'));
  ok(!w8.faltan(2).some(x=>/recepción|Garantía técnica|jefe de área/i.test(x.label)),'ni fecha de recepción, ni garantía técnica, ni datos de la entrega');
  ok(w8.docsObligatorios().map(x=>x.id).join(',')==='inicio,invit,acta','para enviar se exigen los de los momentos 1 y 2, no la orden',w8.docsObligatorios().map(x=>x.id).join(','));
  w8.ST.nav='captura'; w8.ST.step=2; w8.render();
  let txt=w8.document.getElementById('app').textContent;
  ok(/Contrato \(Unidad Operativa\)/.test(txt) && /Ir a Enviar a la Unidad Operativa/.test(txt),'la captura del Momento 3 lleva a enviar');
  ok(/Paso 3 de 3/.test(txt) && /0 de 3 momentos|2 de 3 momentos/.test(txt),'el paso a paso y el progreso cuentan tres',(txt.match(/\d de \d momentos/)||[''])[0]);
  ok(w8.document.querySelectorAll('.pasos .paso').length===3,'el stepper tiene tres botones');
  ok(/Ir a Documentos/.test(txt),'y desde el tercero se va a Documentos');
  w8.ST.nav='documentos'; w8.render(); txt=w8.document.getElementById('app').textContent;
  ok(/Lo hace la U\.O\./.test(txt) && /Contrato.*Enviar a la Unidad Operativa →/.test(txt) && !/Contrato[^·]*Bloqueado/.test(txt),
     'en Documentos, la tarjeta del contrato lleva al envío en vez de decir «Bloqueado»');

  // Si estaba en el Momento 4 y el plazo lo pasa a contrato, no queda en un momento que no existe.
  w8=arma(); w8.ST.nav='captura'; w8.ST.step=3; w8.render();
  w8.D().plazo='60'; w8.save(); w8.render();
  ok(w8.ST.step===2,'si estaba en el Momento 4 y pasa a contrato, cae en el 3',w8.ST.step);

  // Enviar cierra el expediente, como en la renovación.
  w8=arma({plazo:'45'});
  w8.cur().generated={inicio:true,invit:true,acta:true}; w8.save();
  w8.URL.createObjectURL=()=>'blob:prueba'; w8.URL.revokeObjectURL=()=>{};   // el cierre baja su .json
  w8.marcarEnviadoUO(3);
  ok(w8.m3Done() && w8.doneArr().length===3 && w8.doneArr().every(Boolean),'enviado, los tres momentos quedan cerrados');
  ok(w8.cur().cierreRegistrado===true,'y el cierre queda en el Historial al salir hacia la Unidad');
  const r=w8.resumenExp(w8.cur());
  ok(r.momento===3 && r.etapa==='Contrato · U. Operativa' && r.faltanDatos===0,'Mis procesos lo muestra en su último momento, sin datos pendientes',JSON.stringify({m:r.momento,e:r.etapa,f:r.faltanDatos}));

  // Con el envío viajan los datos para redactar el contrato: los lee el Generador de Instrumentos.
  const cat=new Set(JSON.parse(fs.readFileSync(path.join(RAIZ,'generador','variables_fap.json'),'utf8')).variables.map(v=>v.nombre));
  let env=w8.cur().enviadoUO.datos;
  ok(env.montoTotal==='6000.00' && env.fechaInicio==='2026-11-10' && env.fechaAdj==='2026-11-20' && env.fechaRecepOferta==='2026-11-15' && env.fechaLimite==='18 de noviembre de 2026, 17h00',
     'el envío lleva los datos del contrato: montos y fechas en crudo, la fecha límite con su hora',JSON.stringify(env));
  ok(env.proveedor==='Proveedor A' && env.proveedorRuc==='1' && env.numero_documento_inicio==='FAP-PNY-2026-008' && env.nrodeinvitados==='1' && env.items.length===1 && env.items[0].desc==='Repuestos',
     'el proveedor, el memorando de inicio y el detalle de ítems');
  ok(env.contratistaTrato==='la compañía' && env.adquisicionBienContratacionServicio==='adquisición del bien','y de qué género y número es cada quien');
  ok(!('fechaFin' in env) && !('proveedortelefono' in env),'lo que no se sabe no va: ni vacío ni supuesto',Object.keys(env).join());
  const wr=arma({tipoProceso:'Renovación',bienServicio:'Servicio',adjudicado:'',contratoAnterior:'FIAS-FAP-2026-014',fechaSuscripcionAnt:'2026-02-12',fechaFinAnterior:'2026-12-31',
    montoAnterior:'10000',periodoDesde:'2027-01-01',periodoHasta:'2027-12-31',plazo:'365'});
  const ren=wr.datosInstrumento();
  ok(ren.montoTotal==='6000.00' && ren.fechaFin==='2027-12-31' && ren.periodoDesde==='2027-01-01','en la renovación, el monto y la vigencia son los del contrato nuevo',JSON.stringify(ren));
  ok(!('contratoNro' in ren) && !('fechaContrato' in ren) && !/2026-014|10000|2026-12-31|2026-02-12/.test(JSON.stringify(ren)),'y nada del contrato anterior viaja: saldría impreso en el nuevo');
  ok([...Object.keys(env),...Object.keys(ren)].every(k=>cat.has(k)),'todos con el nombre del catálogo',[...Object.keys(env),...Object.keys(ren)].filter(k=>!cat.has(k)).join());

  // El archivo de sincronización baja con el último documento, y es requisito para enviar.
  let we=arma({plazo:'45'}); const bajados=[], nombres=[];
  const espiar=x=>{ x.URL.createObjectURL=b=>{ bajados.push(b); return 'blob:x'; }; x.URL.revokeObjectURL=()=>{};
    const crea=x.document.createElement.bind(x.document); x.document.createElement=t=>{ const el=crea(t); if(t==='a') el.click=()=>nombres.push(el.download); return el; }; };
  const orden=arma(); espiar(orden); orden.gen('acta');
  ok(nombres.length===1 && !orden.checklistEnvio().some(x=>/sincronización/.test(x.label)),'un proceso que va por orden sigue igual: ni baja ni se pide',nombres.join(' | '));
  nombres.length=0; bajados.length=0; espiar(we);
  we.gen('inicio'); ok(nombres.length===1,'los primeros documentos salen solos',nombres.join(' | '));
  we.cur().generated={inicio:true,invit:true,acta:true};   // generados antes de que existiera el archivo
  ok(we.checklistPendientes().map(x=>x.label).join()==='Archivo de sincronización (.json) descargado' && /Acta de adjudicación.*genéralo otra vez/.test(we.checklistPendientes()[0].detalle),'sin él no se envía, y dice cómo sacarlo',we.checklistPendientes().map(x=>x.label+': '+x.detalle).join('|'));
  nombres.length=0; bajados.length=0; we.gen('acta');
  ok(nombres.length===2 && nombres[1]==='FAP_PNY-2026-008_datos.json','con el acta baja también el archivo',nombres.join(' | '));
  ok(/archivo de sincronización \(\.json\)/.test(we.document.getElementById('toast').textContent),'con el mismo aviso que el del cierre',we.document.getElementById('toast').textContent);
  const leer=b=>new Promise(r=>{ const fr=new we.FileReader(); fr.onload=()=>r(JSON.parse(fr.result)); fr.readAsText(b); });
  const j=await leer(bajados[1]);
  ok(j.tipo==='historial_fap' && j.historial[0].deMagica===true && j.historial[0].datos.proveedor==='Proveedor A' && !we.cur().enviadoUO,'con la forma que abre el Generador de Instrumentos',JSON.stringify(j).slice(0,200));
  ok(we.checklistPendientes().length===0,'y el envío queda habilitado',we.checklistPendientes().map(x=>x.label).join('|'));

  // Al enviar se adjunta solo, con lo de ese momento.
  const mandados=[];
  we.fetch=(u,o)=>{ mandados.push(JSON.parse(o.body)); return Promise.resolve({ok:true,status:200}); };
  we.D().objeto='Mantenimiento de señalética';   // corregido después de generar el archivo
  we.save(); we.ST.nav='unidad'; we.render();
  ok(/Se adjunta también el archivo de sincronización: FAP_PNY-2026-008_datos\.json/.test(we.document.getElementById('app').textContent),'la pantalla de envío dice que ese archivo también va');
  const elegir=async(w,fs)=>{ Object.defineProperty(w.document.getElementById('uoFiles'),'files',{value:fs,configurable:true}); w.enviarUnidad(); for(let i=0;i<40&&!w.cur().enviadoUO;i++) await new Promise(r=>setTimeout(r,25)); };
  await elegir(we,[new we.File(['acta'],'Acta.pdf',{type:'application/pdf'}),new we.File(['{}'],'viejo.json')]);
  const env2=mandados.find(m=>m.archivos)||{archivos:[]}, adj=env2.archivos.filter(a=>/\.json$/.test(a.nombre));
  ok(env2.archivos.length===2 && adj.length===1 && adj[0].nombre==='FAP_PNY-2026-008_datos.json','van los documentos y un solo .json, aunque se haya agregado otro a mano',env2.archivos.map(a=>a.nombre).join(' | '));
  const dentro=JSON.parse(Buffer.from(adj[0].contenido,'base64').toString('utf8')).historial[0];
  ok(dentro.datos.objeto==='Mantenimiento de señalética','con la última corrección y las tildes bien',dentro.datos.objeto);
  ok(we.cur().enviadoUO&&we.cur().enviadoUO.archivos===2,'y el proceso queda enviado');

  // Un proceso desierto no llega a contrato.
  w8=arma({plazo:'45',desierto:true,adjudicado:''});
  ok(w8.vaPorContratoUO()===false,'un proceso desierto no va a la Unidad: no hay contrato');
}

seccion('34 · Menos clics: lo que la AC hace todos los días, a la mano');
{
  // El tipo de proceso y bien/servicio eran dos desplegables: dos clics cada uno
  // y la explicación escondida hasta abrirlos.
  let wa=nuevoDom();
  ok(wa.ST.nav==='guia','sin expedientes, La Mágica abre en la Guía');
  wa.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY',ciudad:'Quito',mae:'J. Andrade',maeCargo:'Jefe',maeGenero:'M',apGenero:'M',lugar:'El Coca'}];
  wa.ST.cfg.ac='Lcda. Ana Torres'; wa.ST.cfg.acCorreo='a@fias.org.ec';
  wa.crearExp();
  const ops=k=>[...wa.document.querySelectorAll(".opcion[data-k='"+k+"']")];
  ok(ops('tipoProceso').length===4 && ops('bienServicio').length===2 && !wa.document.querySelector("select[data-k='tipoProceso']"),
     'el tipo de proceso y bien/servicio son tarjetas, no desplegables',ops('tipoProceso').length+' · '+ops('bienServicio').length);
  ok(ops('tipoProceso').every(o=>o.querySelector('b')&&o.querySelector('span')),'cada tarjeta dice cuándo se usa, sin abrir nada');
  ok(wa.document.querySelector("[data-opc='tipoProceso']").classList.contains('falta'),'sin elegir, las tarjetas van marcadas como pendientes');
  ops('tipoProceso').find(o=>/Selección directa/.test(o.textContent)).onclick();
  ok(wa.D().tipoProceso==='Selección directa por excepción','un toque elige la vía',wa.D().tipoProceso);
  ok(ops('tipoProceso').filter(o=>o.classList.contains('on')).length===1 && !wa.document.querySelector("[data-opc='tipoProceso']").classList.contains('falta'),
     'la elegida queda resaltada y deja de marcarse');
  ops('bienServicio').find(o=>/^Servicio/.test(o.textContent)).onclick();
  ok(wa.D().bienServicio==='Servicio' && /Causal de excepción/.test(wa.document.getElementById('app').textContent),'y el formulario se arma con lo que esa vía pide');
  // Cambiar de vía con documentos ya generados sigue avisando, como con el desplegable.
  wa.cur().generated={inicio:true}; wa.save();
  ops('tipoProceso').find(o=>/Comparación/.test(o.textContent)).onclick();
  ok(wa.D().tipoProceso==='Comparación de precios' && !wa.cur().generated.inicio,'cambiar de vía reinicia los documentos generados, igual que antes');

  // El aviso de lo que falta va en fila: no empuja el formulario una pantalla.
  ok(wa.document.querySelectorAll('#aviso_momento ul.faltas li').length>=8,'lo que falta se lista en fila, cada dato con su enlace');

  // El menú: primero el trabajo diario; el envío aparece cuando toca.
  const menu=()=>[...wa.document.querySelectorAll('.nav-lista .navbtn')].map(b=>b.textContent.replace(/\s+/g,' ').trim());
  ok(/^≡Mis procesos/.test(menu()[0]) && /Captura/.test(menu()[1]) && /Documentos/.test(menu()[2]),'el menú empieza por Mis procesos, Captura y Documentos',menu().join(' | '));
  ok(menu().findIndex(t=>/Guía/.test(t))>menu().findIndex(t=>/Hoja de Datos/.test(t)) && menu().findIndex(t=>/Hoja de Datos/.test(t))>2,'y lo que se configura una vez va después');
  ok(!menu().some(t=>/Enviar a la U\.O\./.test(t)),'un proceso por orden no muestra «Enviar a la U.O.»');
  Object.assign(wa.D(),{plazo:'60',tipoPlazo:'entrega'}); wa.save(); wa.render();
  ok(menu().some(t=>/^3Enviar a la U\.O\./.test(t)),'uno que va por contrato sí, como paso 3',menu().join(' | '));
  [...wa.document.querySelectorAll('.nav-lista .navbtn')].find(b=>/Enviar a la U\.O\./.test(b.textContent)).onclick();
  ok(wa.ST.nav==='unidad' && /lista de verificación/i.test(wa.document.getElementById('app').textContent),'y lleva al envío en un clic');

  // Quien ya tiene expedientes entra a verlos.
  const guardado=wa.localStorage.getItem('fap_v3');
  wa=nuevoDom(win=>win.localStorage.setItem('fap_v3',guardado));
  ok(wa.ST.nav==='procesos' && /Mis procesos/.test(wa.document.querySelector('h1').textContent),'con expedientes guardados, La Mágica abre en Mis procesos y no en la Guía');
  ok(!/1 de enero/.test(wa.document.getElementById('app').textContent),'y su texto ya no habla de una fecha fija');
}


const seccion36=async()=>{
seccion('36 · Los flujos van por Cloudflare, con la sesión de Microsoft');
const wf=nuevoDom();
const llamadas=[];let estado=200;
wf.fetch=(u,o)=>{ llamadas.push({u:String(u),h:o.headers}); return Promise.resolve({ok:estado===200,status:estado}); };
ok(/^https:\/\/[^/]+\/api\/flujo\/central$/.test(wf.FLOW_URL) && /\/api\/flujo\/docs$/.test(wf.FLOW_DOCS_URL),'el registro central y el envío de documentos van al intermediario, no a Power Automate');
wf.NUBE.db={auth:{getSession:()=>Promise.resolve({data:{session:{access_token:'tk-ana'}}})}};
await wf.postFlujo(wf.FLOW_URL,'{}');
ok(llamadas[0].h.Authorization==='Bearer tk-ana','con sesión, el envío lleva el token de Microsoft');
wf.NUBE.db=null; estado=401; wf.localStorage.removeItem('fap_pendientes');
wf.enviarRegistro({idRegistro:'x|1'}); await new Promise(r=>setTimeout(r,20));
ok(!llamadas[1].h.Authorization && JSON.parse(wf.localStorage.getItem('fap_pendientes')||'[]').length===1,'sin sesión no se pierde: el registro queda en la cola y se manda al entrar');
let msg='';await wf.postFlujo(wf.FLOW_DOCS_URL,'{}').catch(e=>{msg=e.message;});
ok(/entrar con tu cuenta Microsoft/.test(msg),'y el envío de documentos dice qué hacer',msg);
};

const seccion37=async()=>{
seccion('37 · Al entregar un bien, «Registrar en Bienes» lleva lo comprado al registro de bienes');
const wb=nuevoDom();let abierto='';wb.open=u=>{abierto=u;};
wb.newExp('Equipos de campo');
Object.assign(wb.D(),{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Bien de control',
  adjudicado:'Equipos del Norte S.A.',fechaRecepcion:'2026-10-01',
  items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:'200',iva:'15'},{desc:'Brújula',unidad:'Unidad',cantidad:'1',punit:'40',iva:'0'},{desc:'',cantidad:'3',punit:'9'}]});
wb.D().provs[0]={razon:'Equipos del Norte S.A.',ruc:'1791234567001',monto:'500'};
wb.registrarEnBienes();
const pb=JSON.parse(wb.localStorage.getItem('fap_bienes_precarga')||'null');
ok(pb&&pb.unidades.length===3,'una unidad por cada cosa comprada (2 GPS y 1 brújula; el ítem vacío no)',pb&&pb.unidades);
ok(pb&&pb.unidades[0].valor===230&&pb.unidades[2].valor===40,'cada una con su valor con IVA, según la tarifa de su ítem',pb&&pb.unidades.map(u=>u.valor));
ok(pb&&pb.proveedor==='Equipos del Norte S.A.'&&pb.ruc==='1791234567001'&&pb.fechaCompra==='2026-10-01'&&pb.tipoBien==='Bien de control','con el proveedor, su RUC, la fecha y el tipo de bien');
ok(abierto==='../bienes/','y abre el registro de bienes',abierto);
ok(/registrarEnBienes\(\)/.test(wb.renderDocumentos.toString())&&/x\.id==='entrega'&&x\.ready/.test(wb.renderDocumentos.toString()),'el botón va en la tarjeta del acta de entrega, cuando está lista');
};

const seccion38=()=>{
seccion('38 · El acta de adjudicación sale escrita: nada que elegir en Word');
// Word declaraba dañada la plantilla (casillas ☐ «temporales», 21 cuadros que
// envolvían un párrafo). Hoy es la del Calificador y La Mágica la llena entera.
const arma=(extra,provs)=>{
  const w=nuevoDom();
  w.ST.cfg.areas=[{id:'a1',ap:'Reserva Ecológica Cotacachi',siglas:'RECC',ciudad:'Quito',mae:'R. Tapia',maeCargo:'Jefa',maeGenero:'F',apGenero:'F',lugar:'Otavalo'}];
  w.ST.cfg.ac='Lcda. María Salazar'; w.ST.cfg.acCorreo='m@fias.org.ec'; w.ST.cfg.acGenero='F';
  w.newExp('Acta'); const d=w.D();
  Object.assign(d,{areaId:'a1',tipoProceso:'Comparación de precios',bienServicio:'Bien',tipoBien:'Activo fijo',
    fechaInicio:'2026-09-10',numero:'3',objeto:'Equipos de campo',plazo:'20',presupuesto:'1200',
    partida:'1.1.1',fuente:'Fondo de Áreas Protegidas - FAP',formaPago:'Factura',
    fechaInvitacion:'2026-09-11',fechaLimite:'2026-09-18',horaLimite:'17:00',fechaAdj:'2026-09-20',adjudicado:'Equipos del Norte S.A.',
    presencialVirtual:'virtual',fechaConvocatoria:'2026-09-19',horaSesion:'09:30',horaCierre:'11:15',lugarSesion:'Microsoft Teams',
    items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:'500'}]},extra||{});
  (provs||[
    {razon:'Equipos del Norte S.A.',ruc:'1791234567001',monto:'1150',fof:'2026-09-15',hof:'16:20',tec:'cumple'},
    {razon:'Geo Andes Cía. Ltda.',ruc:'1792222222001',monto:'1000',fof:'2026-09-16',hof:'10:05',tec:'no',fallas:['plazo']},
    {razon:'Tecno Sur S.A.',ruc:'1793333333001',monto:'1180',fof:'2026-09-19',hof:'08:00',tec:'cumple'}
  ]).forEach((p,i)=>{ d.provs[i]=Object.assign({dir:'x',tel:'',genero:'E'},p); });
  w.save(); return w;
};
const texto=w=>{
  const zip=new PizZip(w.ST.tpls['5_Acta_adjudicacion.docx'],{base64:true});
  new Docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>''}).render(w.buildTemplateData({}));
  // Una línea por párrafo: las celdas de una fila salen una debajo de otra.
  return zip.file('word/document.xml').asText().replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,'').replace(/\n\s*\n/g,'\n');
};
const plantilla=new PizZip(nuevoDom().ST.tpls['5_Acta_adjudicacion.docx'],{base64:true}).file('word/document.xml').asText();
ok(!/<w:sdt>/.test(plantilla),'la plantilla no trae ni un control de contenido');
ok(!/w:temporary/.test(plantilla),'ni casillas «temporales», que es lo que Word no abre');
ok(fs.readFileSync(path.join(RAIZ,'generador','plantillas','5_Acta_adjudicacion.docx')).equals(fs.readFileSync(path.join(RAIZ,'calificacion','plantillas','Acta_de_adjudicacion.docx'))),
   'es la misma acta del Calificador, byte por byte: un cambio de formato se hace allá y se copia');

let w=arma();
ok(w.m2Done()===true,'con la sesión y la evaluación de cada oferta, el Momento 2 cierra',w.faltan(1).map(x=>x.label).join(' | '));
let t=texto(w);
ok(!/Presencial \/ Virtual|Cumple \/ No cumple|☐|\(Memorando \/ Resolución\)|XXhXX|xx de XX/.test(t),'el Word no trae nada que elegir: ni barras, ni ☐, ni XX');
ok(/a las 09h30 horas, en Microsoft Teams, se reúnen de manera virtual/.test(t),'la sesión sale escrita: hora, lugar y manera');
ok(/convocados por su Presidente, a través de Secretaría el día 19 de septiembre de 2026/.test(t),'con la fecha de convocatoria');
ok(/Mediante Memorando Nro\. FAP-RECC-2026-003/.test(t),'y el memorando de inicio, con su número');
ok(/R\. Tapia\nAdministradora del área protegida por parte del MAE\nPresidenta de la Comisión\nVirtual/.test(t),'el quórum: la Presidenta con su asistencia');
ok(/Lcda\. María Salazar\nAdministradora Contadora\nSecretaria de la Comisión\nVirtual/.test(t),'y la Secretaria, sin voto');
ok(/Tecno Sur S\.A\.\n19 de septiembre de 2026\n08h00\nExtemporánea/.test(t),'una oferta que llegó después de la fecha límite sale «Extemporánea»');
ok(t.indexOf('Proponente: Tecno Sur')<0,'y no se evalúa: está rechazada');
ok(/Ofertas rechazadas: Tecno Sur S\.A\., por presentarse fuera del plazo \(19 de septiembre de 2026, 08h00\)\./.test(t),'el acta la nombra entre las rechazadas, con su causa');
ok(/condiciones solicitadas: Geo Andes Cía\. Ltda\., que no cumple: plazo de entrega o ejecución\./.test(t),'y la que no cumple, entre las no consideradas, con lo que no cumple');
ok(/Convalidaciones solicitadas: no se solicitaron\./.test(t)&&t.indexOf('detallar')<0,'sin convalidaciones lo dice, y ya no queda ningún «(detallar…)»');
ok(/hasta el 18 de septiembre de 2026, 17h00:/.test(t),'el plazo de presentación lleva la hora límite');
ok(/Equipos del Norte S\.A\.\n15 de septiembre de 2026\n16h20\nA tiempo/.test(t),'y la que llegó a tiempo, «A tiempo»');
ok(/Plazo de entrega o ejecución\nNo cumple/.test(t)&&/NO CALIFICA/.test(t),'la evaluación técnica dice qué no cumple y que no califica');
ok(/Garantías ofrecidas/.test(t),'en un bien se evalúan también las garantías');
const eco=t.slice(t.indexOf('TERCERO'),t.indexOf('Negociación'));
ok(eco.indexOf('Geo Andes')<0&&eco.indexOf('Equipos del Norte')>0,'a la evaluación económica pasan solo las que cumplen');
ok(/☒ No se aplicó negociación/.test(t),'sin negociación, lo dice marcado');
ok(/☒\nRecomienda la adjudicación a favor de Equipos del Norte S\.A\. con RUC 1791234567001/.test(t)&&t.indexOf('Declara desierto')<0,'adjudica, y la fila de desierto no sale');
ok(/por ajustarse a las condiciones solicitadas y ofertar el precio más bajo/.test(t),'la razón se dice sola: es la oferta más baja de las que cumplen');
ok(!/tres cotizaciones de las cuales dos/.test(t),'ya no afirma «tres cotizaciones de las cuales dos», llegaran las que llegaran');

// Con miembro técnico y negociación.
w=arma({tecnicoNombre:'Ing. Pablo Mena',tecnicoCargo:'Guardaparque',negociacion:'si'});
ok(w.faltan(1).some(x=>x.campo==='condicionesNegociacion'),'con negociación, pide las condiciones acordadas');
w.D().condicionesNegociacion='Entrega en 10 días'; w.save();
t=texto(w);
ok(/Ing\. Pablo Mena\nGuardaparque\nMiembro\nVirtual/.test(t),'el miembro técnico invitado entra al quórum');
ok(/Ing\. Pablo Mena/.test(t.slice(t.indexOf('CIERRE'))),'y firma');
// Sin miembros en las columnas 3 y 4 no hay rayas para firmar: el borde superior
// de cada firma es la raya.
const rayas=w=>{ const zip=new PizZip(w.ST.tpls['5_Acta_adjudicacion.docx'],{base64:true});
  new Docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>''}).render(w.buildTemplateData({}));
  const x=zip.file('word/document.xml').asText(); return (x.slice(x.indexOf('CIERRE DE LA')).match(/<w:pBdr><w:top /g)||[]).length; };
ok(rayas(w)===3,'tres firmantes, tres rayas: ni una de más',rayas(w));
ok(rayas(arma())===2,'y dos sin el técnico',rayas(arma()));
ok(/☒ Se aplicó negociación con el proponente Equipos del Norte S\.A\./.test(t)&&/Entrega en 10 días/.test(t),'la negociación sale con sus condiciones');

// Adjudicar a una que no es la más baja de las que cumplen: hay que decir por qué.
const aTiempo=[
  {razon:'Equipos del Norte S.A.',ruc:'1791234567001',monto:'1150',fof:'2026-09-15',hof:'16:20',tec:'cumple'},
  {razon:'Geo Andes Cía. Ltda.',ruc:'1792222222001',monto:'1000',fof:'2026-09-16',hof:'10:05',tec:'no',fallas:['plazo']},
  {razon:'Tecno Sur S.A.',ruc:'1793333333001',monto:'1180',fof:'2026-09-18',hof:'16:59',tec:'cumple'}];
w=arma({adjudicado:'Tecno Sur S.A.',items:[{desc:'GPS',unidad:'Unidad',cantidad:'2',punit:'513.04347826'}]},aTiempo);
ok(w.faltan(1).some(x=>x.campo==='razonAdjudicacion'),'sin ser la más baja, el momento pide la razón',w.faltan(1).map(x=>x.label).join(' | '));
w.D().razonAdjudicacion='garantizar la entrega en el plazo requerido'; w.save();
ok(w.m2Done()===true&&/por garantizar la entrega en el plazo requerido/.test(texto(w)),'y la escribe tras «por»',w.faltan(1).map(x=>x.label).join(' | '));

// El día límite cuenta la hora: a las 16h59 llegó a tiempo; a las 17h01, no.
w=arma({},aTiempo);
ok(!w.extemporanea(w.D().provs[2]),'el último día antes de la hora límite: a tiempo');
w.D().provs[2].hof='17:01'; w.save();
ok(w.extemporanea(w.D().provs[2]),'el último día después de la hora límite: extemporánea');
w.D().adjudicado='Tecno Sur S.A.'; w.save();
ok(w.faltan(1).some(x=>x.campo==='adjudicado'&&/fuera del plazo/.test(x.label)),'y no se le puede adjudicar');
ok(!w.faltan(1).some(x=>x.campo==='p2.tec'),'ni se le pide evaluación técnica');
w=arma({desierto:true,adjudicado:''},[aTiempo[2]].map(p=>Object.assign({},p,{fof:'2026-09-20'})));
ok(/debido a que ninguna oferta se presentó dentro del plazo/.test(texto(w)),'si todas llegaron tarde, el desierto lo dice solo');
w=arma({convalidaciones:'Geo Andes Cía. Ltda., firma del formulario, notificada el 17 de septiembre.'});
ok(/Convalidaciones solicitadas: Geo Andes Cía\. Ltda\., firma del formulario, notificada el 17 de septiembre\./.test(texto(w)),'las convalidaciones escritas salen sin punto doble');

// La invitación dice «Fecha y hora límite»: la hora se exige y viaja.
w=arma({horaLimite:''});
ok(w.faltan(0).some(x=>x.campo==='horaLimite'&&x.label==='Hora límite de cotizaciones'),'sin hora límite, el Momento 1 no cierra');
w=arma();
ok(w.buildTemplateData({}).fechaLimite==='18 de septiembre de 2026, 17h00','{fechaLimite} trae fecha y hora: '+w.buildTemplateData({}).fechaLimite);

// El memorando de inicio lleva su número, no «202X-XXX».
['1_Inicio_comparacion.docx','2_Inicio_seleccion.docx','11_Inicio_compra_directa.docx'].forEach(f=>{
  const x=new PizZip(w.ST.tpls[f],{base64:true}).file('word/document.xml').asText();
  ok(x.indexOf('202X')<0&&x.indexOf('{memoNro}')>0,f+': «MEMORANDO Nro. {memoNro}»');
});

// No se adjudica a quien no cumple.
w=arma({adjudicado:'Geo Andes Cía. Ltda.'});
ok(w.faltan(1).some(x=>x.campo==='adjudicado'&&/no cumple lo técnico/.test(x.label)),'adjudicar a una oferta que no cumple frena el momento');

// «No cumple» sin decir en qué: falta.
w=arma(); w.D().provs[1].fallas=[]; w.save();
ok(w.faltan(1).some(x=>x.campo==='p1.fallas'),'«No cumple» pide en qué no cumple');

// Desierto: el motivo sale solo si ninguna cumple; si alguna cumple, se escribe.
w=arma({desierto:true,adjudicado:''},[{razon:'Geo Andes Cía. Ltda.',monto:'1000',fof:'2026-09-16',hof:'10:05',tec:'no',fallas:['ruc']}]);
ok(w.m2Done()===true,'desierto sin ofertas que cumplan: el momento cierra',w.faltan(1).map(x=>x.label).join(' | '));
t=texto(w);
ok(/☒\nDeclara desierto el procedimiento debido a que ninguna de las ofertas se ajusta a lo solicitado/.test(t)&&t.indexOf('Recomienda la adjudicación')<0,'el acta declara desierto con su motivo, y la fila de adjudicar no sale');
w=arma({desierto:true,adjudicado:''});
ok(w.faltan(1).some(x=>x.campo==='motivoDesierto'),'desierto con ofertas que cumplen: pide el motivo');
w=arma({desierto:true,adjudicado:'',fechaAdj:''});
ok(w.faltan(1).some(x=>x.campo==='fechaAdj'&&x.label==='Fecha de la sesión'),'y la fecha de la sesión, que el acta imprime aunque sea desierto');

// Los campos del aviso existen en pantalla, con el mismo rótulo.
w=arma({},aTiempo); w.D().provs[2].hof=''; w.D().provs[2].tec=''; w.save();
w.ST.nav='captura'; w.ST.step=1; w.render();
const html=w.document.getElementById('app').innerHTML;
ok(w.document.querySelector("[data-p='2'][data-pk='hof']")&&w.document.querySelector("[data-p='2'][data-pk='tec']"),'el aviso lleva a la hora y la evaluación de la tercera oferta');
['Fecha de convocatoria','Hora de inicio de la sesión','Hora de cierre de la sesión','Lugar de la sesión','Evaluación técnica','Hora de entrega'].forEach(r=>{
  ok(html.indexOf(r)>=0,'en pantalla: «'+r+'»');
});
};

// Un solo criterio para los montos en todas las herramientas.
function seccion39(){
  seccion('39 · «…Letras» dice lo mismo en La Mágica, el CLM, el Calificador y Instrumentos');
  const copias=['generador','clm','calificacion','instrumentos'].map(c=>{
    const s=fs.readFileSync(path.join(RAIZ,c,'index.html'),'utf8');
    const i=s.indexOf('function letrasDolares(n){'); let k=s.indexOf('{',i), n=0;
    for(;i>=0&&k<s.length;k++){ if(s[k]==='{') n++; else if(s[k]==='}'&&!--n) break; }
    return i<0?c:s.slice(i,k+1);
  });
  ok(copias.every(x=>x===copias[0]),'la función es la misma, letra por letra, en las cuatro');
  const L=new Function(copias[0]+';return letrasDolares')();
  [[22,'Veintidós'],[21000,'Veintiún mil'],[31000,'Treinta y un mil'],[101000,'Ciento un mil'],[3200,'Tres mil doscientos']].forEach(([n,t])=>
    ok(L(n)===t+' con 00/100 dólares de los Estados Unidos de América', n+' → '+t, L(n)));
  // Cada «…Letras» de una plantilla va detrás de su cifra: «USD {x} ({xLetras})».
  const sueltas=[];
  ['generador','calificacion','crm'].forEach(c=>fs.readdirSync(path.join(RAIZ,c,'plantillas')).filter(f=>/\.docx$/.test(f)).forEach(f=>{
    const t=new PizZip(fs.readFileSync(path.join(RAIZ,c,'plantillas',f))).file('word/document.xml').asText().replace(/<[^>]+>/g,'');
    (t.match(/\{\w+Letras\}/g)||[]).length!==(t.match(/USD \{(\w+)\} \(\{\1Letras\}\)/g)||[]).length && sueltas.push(c+'/'+f);
  }));
  ok(!sueltas.length,'y en las plantillas la cifra va delante, en todas', sueltas.join(', '));
}

// Los montos se leen como se escriben aquí, y con el mismo criterio que el CLM.
function seccion40(){
  seccion('40 · «3.200» son tres mil doscientos, aquí y en el CLM');
  const fn=c=>{ const s=fs.readFileSync(path.join(RAIZ,c,'index.html'),'utf8'), i=s.indexOf('function numPegado(s){'); return i<0?c:s.slice(i,s.indexOf('\n}',i)); };
  ok(fn('generador')===fn('clm'),'la función es la misma, letra por letra, en las dos');
  const w=nuevoDom();
  w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY'}]; w.newExp('Montos');
  const d=w.D(); Object.assign(d,{areaId:'a1',tipoProceso:'Selección directa por excepción',bienServicio:'Servicio',presupuesto:'1500'});
  w.ST.nav='captura'; w.ST.step=0; w.render();
  const campo=()=>w.document.querySelector("[data-k='presupuesto']");
  ok(campo().type==='text' && campo().value==='1.500,00','lo guardado antes se muestra como se escribe aquí',campo().value);
  const lee=t=>{ campo().value=t; w.onField(campo()); return d.presupuesto; };
  [['3.200','3200'],['3,200','3200'],['3200','3200'],['3.200,50','3200.5'],['3200,50','3200.5'],['3,200.50','3200.5'],['12,5','12.5'],['1.250.000','1250000'],['','']]
    .forEach(([t,v])=>ok(lee(t)===v,'«'+t+'» → '+(v||'vacío'),d.presupuesto));
  lee('3.200');
  ok(w.montoEnLetras(d.presupuesto)==='Tres mil doscientos con 00/100 dólares de los Estados Unidos de América','y en letras, «Tres mil doscientos»',w.montoEnLetras(d.presupuesto));
  campo().dispatchEvent(new w.Event('change'));
  ok(campo().value==='3.200,00' && lee(campo().value)==='3200','al salir del campo se ve cómo se entendió, y releerlo da lo mismo',campo().value);
  w.ST.step=1; w.render();
  const of=w.document.querySelector("[data-pk='monto']");
  of.value='3.200'; w.onProv(of);
  ok(d.provs[0].monto==='3200','la oferta del proveedor, igual',d.provs[0].monto);
}

function seccion41(){
  seccion('41 · Mis procesos y el Historial, por año');
  const w=nuevoDom(), hoy=new Date().getFullYear();
  w.ST.cfg.areas=[{id:'a1',ap:'Parque Nacional Yasuní',siglas:'PNY'}];
  const nuevo=(n,f)=>{ w.newExp(n); Object.assign(w.D(),{areaId:'a1',fechaInicio:f}); return w.cur(); };
  const reg=(f,c)=>({fecha:f+'T12:00:00Z',areaId:'a1',codigoProceso:c,monto:1});
  nuevo('Uno',hoy+'-02-01'); nuevo('Sin fecha','');
  w.localStorage.setItem('fap_historial',JSON.stringify([reg(hoy+'-03-01','C-HOY')]));
  const ver=nav=>{ w.ST.nav=nav; w.render(); return w.document.querySelector('.app-main').textContent; };
  const bot=()=>[...w.document.querySelectorAll('.anios button')];
  ver('procesos'); ok(!bot().length,'con un solo año no hay selector'); ver('historial'); ok(!bot().length,'tampoco en el Historial');

  nuevo('Del pasado',(hoy-1)+'-05-01'); nuevo('Ya enviado',(hoy-1)+'-06-01').enviadoUO=(hoy-1)+'-12-01';
  // Cerrado en enero, pero su código es del año anterior.
  w.localStorage.setItem('fap_historial',JSON.stringify([reg(hoy+'-03-01','C-HOY'),Object.assign(reg(hoy+'-01-05','C-PASADO'),{fechaInicio:(hoy-1)+'-11-01'})]));
  let t=ver('procesos');
  ok(bot().map(b=>parseInt(b.textContent)).join()===[hoy-1,hoy].join(),'dos años: dos botones, en el orden del calendario',bot().map(b=>b.textContent).join(' | '));
  ok(/Uno/.test(t)&&/Sin fecha/.test(t)&&!/Del pasado/.test(t),'abre en el año en curso; lo que no tiene fecha va ahí y no se pierde');
  ok(/1 por cerrar/.test(bot()[0].textContent),'el año pasado dice cuánto queda por cerrar, sin contar lo enviado',bot()[0].textContent);
  bot()[0].click(); t=w.document.querySelector('.app-main').textContent;
  ok(/Del pasado/.test(t)&&/Ya enviado/.test(t)&&!/Sin fecha/.test(t),'un toque y se ve el otro año');
  ok(w.document.activeElement===w.document.querySelector('.anios .on'),'el foco se queda en el año elegido');
  t=ver('historial');
  ok(/C-PASADO/.test(t)&&!/C-HOY/.test(t),'el Historial abre en ese mismo año, y el año es el del código del proceso');
  bot()[1].click(); t=w.document.querySelector('.app-main').textContent;
  ok(/C-HOY/.test(t)&&!/C-PASADO/.test(t),'y cambia igual');
  ok(!/"anio"/.test(w.localStorage.getItem('fap_historial')),'el año se calcula, no se guarda en el registro');
  // El selector y la transición, los mismos que en el CLM.
  const vt=c=>fs.readFileSync(path.join(RAIZ,c,'index.html'),'utf8').split('\n').map(s=>s.trim()).filter(s=>/^(::view-transition-(old|new)|::view-transition-group\(anio-(hoja|luz)|@keyframes anio-)/.test(s)).join('\n');
  ok(vt('generador').length>200 && vt('generador')===vt('clm').replace(/\n::view-transition-group\(anio-barra.*/,''),'la transición es la misma en las dos herramientas');
}

return seccion35().then(seccion36).then(seccion37).then(seccion38).then(seccion39).then(seccion40).then(seccion41).then(()=>{
console.log('\n'+(fallos?('✗ '+fallos+' fallo(s) de '+pruebas):('✓ '+pruebas+' comprobaciones, todas pasan')));
  process.exit(fallos?1:0);
});
});
