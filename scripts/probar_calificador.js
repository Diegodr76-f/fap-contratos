/*
 * Comprobaciones del Calificador de Ofertas (calificacion/index.html).
 *
 * Es la herramienta que dice a quién se recomienda adjudicar, así que aquí se
 * prueba lo que decide eso: cómo se lee un precio tecleado, el puntaje, el
 * umbral, el orden de prelación y qué pasa cuando dos ofertas empatan.
 *
 * Igual que el CLM, la app declara su estado con `let S`, que no cuelga de
 * window: se llega con w.eval().
 *
 * Uso (las dependencias no se guardan en el repositorio):
 *     npm install jsdom
 *     node scripts/probar_calificador.js
 *
 * Sale con código 1 si algo falla, para poder colgarlo de un workflow.
 */
const fs = require('fs'), path = require('path');
let JSDOM, VirtualConsole;
try{
  ({ JSDOM, VirtualConsole } = require('jsdom'));
}catch(e){
  console.error('Falta jsdom. Instálalo con:\n    npm install jsdom\n');
  process.exit(2);
}

const HTML = fs.readFileSync(path.join(path.dirname(__dirname), 'calificacion', 'index.html'), 'utf8');

let fallos = 0, pruebas = 0;
function ok(cond, msg, extra){ pruebas++; if(cond){ console.log('  ✓ ' + msg); } else { fallos++; console.log('  ✗ ' + msg + (extra !== undefined ? ('  → ' + extra) : '')); } }
function seccion(t){ console.log('\n' + t); }

const errores = [];
const consola = new VirtualConsole();
consola.on('jsdomError', e => errores.push(e.message));
const dom = new JSDOM(HTML, {
  url: 'http://localhost/calificacion/index.html', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: consola,
  beforeParse(w){
    w.fetch = () => Promise.reject(new Error('sin red'));
    w.alert = () => {}; w.confirm = () => true;
    w.addEventListener('error', e => errores.push(e.message));
  }
});
const w = dom.window;
const ev = js => w.eval(js);
const texto = sel => (w.document.querySelector(sel) || {}).textContent || '';

/* Una oferta que cumple todos los requisitos del ejemplo de bienes. */
function ofertaQueCumple(nombre, precio){
  return `{id:uid('of'), nombre:${JSON.stringify(nombre)}, ruc:'', precio:${JSON.stringify(precio)}, obs:'',
    gates:Object.fromEntries([...S.reqLegales,...S.reqTecnicos].map(r=>[r.id,true])), gatesDoc:{}, scores:{}}`;
}
function bienes(ofertas){
  ev(`S = normalize(presetBienes()); S.oferentes = [${ofertas.map(o => ofertaQueCumple(o[0], o[1])).join(',')}]; render();`);
  return ev('compute()');
}

seccion('1. Un precio se lee igual en cualquier formato');
for(const [tecleado, esperado] of [
  ['12.500,00', 12500], ['12,500.00', 12500], ['1,234,567.89', 1234567.89], ['1.234.567,89', 1234567.89],
  ['$ 45.000', 45000], ['45000', 45000], ['12500.50', 12500.5], ['12,5', 12.5], ['1,250,000', 1250000], ['', 0],
]){
  ok(ev(`num(${JSON.stringify(tecleado)})`) === esperado, `«${tecleado}» → ${esperado}`, ev(`num(${JSON.stringify(tecleado)})`));
}

seccion('2. Cumple / No cumple: gana el menor precio, escriba como se escriba');
let R = bienes([['Uno', '12,500.00'], ['Dos', '11.900,00'], ['Tres', '13000']]);
ok(R.winner && R.winner.nombre === 'Dos', 'recomienda la oferta de 11.900', R.winner && R.winner.nombre);
ok(R.ranked.map(o => o.nombre).join(',') === 'Dos,Uno,Tres', 'orden de prelación Dos, Uno, Tres', R.ranked.map(o => o.nombre).join(','));
ok(/Oferta recomendada/.test(texto('#resultados')), 'el cartel dice «Oferta recomendada»');

seccion('3. Empate en el primer lugar: la herramienta no elige');
R = bienes([['Alfa', '10.000,00'], ['Beta', '10000'], ['Gamma', '12000']]);
ok(R.winner === null, 'no hay oferta recomendada', R.winner && R.winner.nombre);
ok(R.empatados.map(o => o.nombre).join(',') === 'Alfa,Beta', 'las empatadas son Alfa y Beta', R.empatados.map(o => o.nombre).join(','));
ok(/Empate en el primer lugar/.test(texto('#resultados')), 'el cartel avisa del empate');
ok(/Alfa y Beta/.test(texto('#resultados')), 'y nombra a las dos');
ok(/quedaron empatadas/.test(texto('#acta')) && !/☑ Declara desierto/.test(texto('#acta')), 'el acta deja el desempate a la Comisión, sin declarar desierto');
R = bienes([['Alfa', '10000'], ['Beta', '10500']]);
ok(R.winner && R.winner.nombre === 'Alfa' && R.empatados.length === 0, 'sin empate, recomienda como siempre');

seccion('4. Por puntos: puntaje, umbral y su motivo');
ev(`S = normalize(presetConsultoria());
    const pleno = Object.fromEntries(S.reqDocs.map(d=>[d.id,true]));
    const notas = f => Object.fromEntries(critList().map(c=>[c.id,{m1:c.max*f,m2:c.max*f,m3:c.max*f,m4:c.max*f}]));
    S.oferentes = [
      {id:'a', nombre:'Alta', ruc:'', precio:'40.000,00', gates:{}, gatesDoc:pleno, scores:notas(1)},
      {id:'b', nombre:'Barata', ruc:'', precio:'30000', gates:{}, gatesDoc:pleno, scores:notas(0.8)},
      {id:'c', nombre:'Corta', ruc:'', precio:'20000', gates:{}, gatesDoc:pleno, scores:notas(0.7)},
    ];
    render();`);
R = ev('compute()');
const por = n => R.ranked.concat(ev('S.oferentes')).find(o => o.nombre === n);
ok(por('Alta')._tec === 80 && por('Barata')._tec === 64, 'técnico: 80 y 64 sobre 80', por('Alta')._tec + ' / ' + por('Barata')._tec);
ok(!por('Barata')._pasa && !por('Corta')._pasa, 'con umbral 75 solo pasa Alta');
ok(R.winner && R.winner.nombre === 'Alta' && R.winner._total === 100, 'Alta gana con 80 + 20 = 100', R.winner && R.winner._total);
ev('S.umbralTecnico = 60; render();');
R = ev('compute()');
ok(por('Barata')._pasa && por('Barata')._eco === 20 && por('Alta')._eco === 15, 'con umbral 60 pasa Barata; económico inverso: 20 y 15', por('Barata')._eco + ' / ' + por('Alta')._eco);
ok(R.winner && R.winner.nombre === 'Alta', 'Alta sigue primera (95 contra 84)', R.winner && R.winner._total);
ok(ev("S.oferentes.find(o=>o.id==='c')._motivo") === 'No alcanza el umbral técnico (60)', 'el motivo dice el umbral real, no 75', ev("S.oferentes.find(o=>o.id==='c')._motivo"));

seccion('5. El acta Word sale escrita: nada que elegir en Word');
{
  const PizZip = require('pizzip'), Docxtemplater = require('docxtemplater');
  const puntos = ev('JSON.stringify(S)');   // el de la sección 4: gana Alta
  /* Rellena la plantilla del esquema actual con lo que mandaría «Acta Word» y devuelve
     el texto del documento, más las etiquetas que se quedaron sin dato. */
  function rellenar(){
    const { data, tpl } = ev('datosActa()');
    const zip = new PizZip(fs.readFileSync(path.join(path.dirname(__dirname), 'calificacion', tpl)));
    const sinDato = new Set();
    const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true,
      nullGetter: p => { if(p.module !== 'loop') sinDato.add(p.value); return ''; } });
    doc.render(JSON.parse(JSON.stringify(data)));
    const xml = doc.getZip().file('word/document.xml').asText();
    return { texto: (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''), sinDato: [...sinDato] };
  }
  const BARRAS = ['☐', 'Presencial / Virtual', 'el/la', 'Memorando / Resolución', 'A tiempo ☐', 'siguiente razón: ____', 'xx de XX'];
  const elegir = `S.presencialVirtual='virtual'; S.fechaConvocatoria='29 de julio de 2026'; S.elLaOrdenador='la ordenadora'; S.memoTipo='Resolución';
    S.comision[0].asistencia='Presencial'; S.oferentes[1].extemporanea=true;`;

  ok(ev("S = normalize(presetBienes()); faltaElegir().join()") === 'Quién pidió el inicio,Fecha de convocatoria', 'sin el/la ordenador/a ni la fecha de convocatoria, el acta no se genera', ev('faltaElegir().join()'));

  bienes([['Alfa', '1.000,00'], ['Beta', '900,00']]);
  ev(elegir + "S.negociacion=true; S.condicionesNegociacion='Entrega en 15 días.'; render();");
  ok(ev('faltaElegir().length') === 0, 'elegido todo, ya se puede generar');
  let r = rellenar();
  ok(BARRAS.every(b => !r.texto.includes(b)), 'bienes: ni casillas ni barras', BARRAS.filter(b => r.texto.includes(b)).join(' · '));
  ok(r.sinDato.length === 0, 'bienes: toda etiqueta tiene dato', r.sinDato.join(', '));
  for(const frase of ['se reúnen de manera virtual', 'Mediante Resolución Nro.', 'la ordenadora de gasto solicitó',
    'A tiempo', 'Extemporánea', '☒ Se aplicó negociación con el proponente BetaCondiciones acordadas:', 'Entrega en 15 días.',
    'Recomienda la adjudicación a favor de Beta', 'ofertar el precio más bajo.'])
    ok(r.texto.includes(frase), `bienes: «${frase}»`);
  ok(ev('datosActa().data.votM.map(m=>m.asistencia).join()') === 'Presencial,Virtual', 'bienes: cada miembro con su asistencia; sin elegir, la de la sesión',
    ev('datosActa().data.votM.map(m=>m.asistencia).join()'));
  ok(!r.texto.includes('No se aplicó') && !r.texto.includes('Declara desierto'), 'bienes: solo sale lo que se eligió y lo que decidió la Comisión');
  ok(r.texto.includes('Convalidaciones solicitadas: no se solicitaron.') && r.texto.includes('Ofertas rechazadas: ninguna.') && !r.texto.includes('detallar'),
    'bienes: lo que el acta pedía «detallar» sale escrito', (r.texto.match(/Convalidaciones[^.]*\.[^.]*\.[^.]*\./) || [])[0]);
  ev("S.convalidaciones='Alfa, firma del formulario.'; S.oferentes[0].descal=true; S.oferentes[0].descalMotivo='documentos alterados'; render();");
  r = rellenar();
  ok(r.texto.includes('Convalidaciones solicitadas: Alfa, firma del formulario.') && r.texto.includes('Ofertas rechazadas: Alfa (documentos alterados).'),
    'bienes: las convalidaciones escritas y la rechazada con su motivo');
  ev("S.oferentes[0].descal=false; S.oferentes[0].descalMotivo=''; S.oferentes[0].gates[S.reqTecnicos[0].id]=false; S.convalidaciones=''; render();");
  r = rellenar();
  ok(r.texto.includes('no cumplir con las condiciones solicitadas: Alfa, que no cumple: ' + ev('S.reqTecnicos[0].nombre.charAt(0).toLowerCase()+S.reqTecnicos[0].nombre.slice(1)') + '.'),
    'bienes: la que no pasa lo técnico, con lo que no cumple', (r.texto.match(/condiciones solicitadas: [^.]*\./) || [])[0]);
  ev("S.oferentes[0].gates[S.reqTecnicos[0].id]=true; render();");

  ev("S.negociacion=false; S.oferentes.forEach(o=>o.precio='5000'); S.presupuesto='1000'; render();");
  r = rellenar();
  ok(r.texto.includes('☒ No se aplicó negociación.') && !r.texto.includes('Se aplicó negociación'), 'bienes: sin adjudicatario no hay negociación');
  ok(r.texto.includes('Declara desierto el procedimiento debido a que ninguna de las ofertas se ajusta a lo solicitado.') && !r.texto.includes('Recomienda'),
    'bienes: desierto, con su motivo, y sin la fila de adjudicar');

  ev(`S = normalize(JSON.parse(${JSON.stringify(puntos)})); render();`);
  ev(elegir.replace('S.oferentes[1]', 'S.oferentes[0]') + 'render();');
  const g = ev('compute().winner');
  r = rellenar();
  ok(BARRAS.every(b => !r.texto.includes(b)), 'por puntos: ni casillas ni barras', BARRAS.filter(b => r.texto.includes(b)).join(' · '));
  ok(r.sinDato.length === 0, 'por puntos: toda etiqueta tiene dato', r.sinDato.join(', '));
  ok(g && r.texto.includes(`Recomienda la adjudicación a favor de ${g.nombre}`) && r.texto.includes('obtener el mayor puntaje total') && !r.texto.includes('Declara desierto'),
    'por puntos: adjudica al de mayor puntaje', g && g.nombre);
  ok(r.texto.includes('por un valor total de USD 40.000,00'), 'por puntos: con el monto adjudicado', (r.texto.match(/valor total de [^,]*/) || [])[0]);
  ok(r.texto.includes('la ordenadora de gasto solicitó') && !r.texto.includes('de gasto de gasto'), 'por puntos: «de gasto» una sola vez');
  ok(!/comparación de precios/i.test(r.texto) && r.texto.includes('inicio del proceso de selección para') && r.texto.includes(ev('S.modalidad')),
    'por puntos: una consultoría no dice «comparación de precios»; la modalidad sale del formulario');
  ev("S.fechaConvocatoria='30 de julio de 2026'; render();");
  ok(rellenar().texto.includes('a través de Secretaría el día 30 de julio de 2026.'), 'la fecha de convocatoria va al acta');
}

seccion('6. Una Comisión de más de cuatro: todos salen en el Word');
{
  const PizZip = require('pizzip'), Docxtemplater = require('docxtemplater');
  const texto = () => {
    const { data, tpl } = ev('datosActa()');
    const doc = new Docxtemplater(new PizZip(fs.readFileSync(path.join(path.dirname(__dirname), 'calificacion', tpl))),
      { paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
    doc.render(JSON.parse(JSON.stringify(data)));
    return doc.getZip().file('word/document.xml').asText().replace(/<[^>]+>/g, '');
  };
  const grande = `S.comision = [1,2,3,4,5,6].map(i=>({id:'v'+i, nombre:'Votante'+i, cargo:'', rol:'Miembro', voto:true}))
      .concat([1,2,3,4,5].map(i=>({id:'s'+i, nombre:'SinVoto'+i, cargo:'', rol:'Invitado', voto:false})));
    S.presencialVirtual='virtual'; S.elLaOrdenador='el ordenador'; S.fechaConvocatoria='1 de agosto de 2026';`;
  const nombres = [1,2,3,4,5,6].map(i => 'Votante' + i).concat([1,2,3,4,5].map(i => 'SinVoto' + i));
  const firmas = t => t.slice(t.lastIndexOf('Miembros con voz y voto'));

  bienes([['Alfa', '1.000,00']]);
  ev(grande + 'render();');
  let t = texto();
  ok(nombres.every(n => firmas(t).includes(n)), 'bienes: firman los once', nombres.filter(n => !firmas(t).includes(n)).join(', '));
  // Once firmantes: 6 con voto (dos filas) y 5 sin voto (dos filas). Las columnas sin
  // nadie no llevan raya: 11 rayas, no 16.
  const rayas = () => { const { data, tpl } = ev('datosActa()');
    const doc = new Docxtemplater(new PizZip(fs.readFileSync(path.join(path.dirname(__dirname), 'calificacion', tpl))), { paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
    doc.render(JSON.parse(JSON.stringify(data))); const x = doc.getZip().file('word/document.xml').asText();
    return (x.slice(x.lastIndexOf('Miembros con voz y voto')).match(/<w:pBdr><w:top /g) || []).length; };
  ok(rayas() === 11, 'bienes: una raya por firmante, ninguna vacía', rayas());

  ev(`S = normalize(presetConsultoria()); ${grande}
    const pleno = Object.fromEntries(S.reqDocs.map(d=>[d.id,true]));
    S.oferentes = [{id:'a', nombre:'Alta', ruc:'', precio:'40000', gates:{}, gatesDoc:pleno,
      scores:Object.fromEntries(critList().map(c=>[c.id,Object.fromEntries(S.comision.filter(m=>m.voto).map((m,i)=>[m.id, i===5 ? c.max*0.9 : c.max]))]))}];
    render();`);
  t = texto();
  ok(nombres.every(n => firmas(t).includes(n)), 'por puntos: firman los once', nombres.filter(n => !firmas(t).includes(n)).join(', '));
  ok(rayas() === 11, 'por puntos: una raya por firmante, ninguna vacía', rayas());
  const tec = t.slice(t.indexOf('SEGUNDO'), t.indexOf('TERCERO'));
  ok(['Votante5', 'Votante6'].every(n => tec.includes(n)), 'por puntos: la nota del quinto y del sexto sale en la tabla técnica');
  ok(ev('compute(), S.oferentes[0]._tec') < 80, 'y cuenta en el promedio (el sexto puso menos)', ev('S.oferentes[0]._tec'));
  const eco = t.slice(t.indexOf('TERCERO'), t.indexOf('CUARTO'));
  ok(eco.includes('Votante6'), 'por puntos: y en la tabla económica');
  const col = ev('datosActa().data.ecoOfs[0].columnasMiembros[1]');
  ok(col.e2 !== '' && col.e3 === '' && col.e4 === '', 'el puntaje económico no sale bajo una columna sin miembro', JSON.stringify([col.e1, col.e2, col.e3, col.e4]));
}

seccion('7. El acta descargada no repite identificadores de Word');
(async () => {
  const PizZip = require('pizzip');
  w.PizZip = PizZip; w.docxtemplater = require('docxtemplater');
  let blob = null;
  w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = () => {};
  // La plantilla real, leída del disco en vez de pedida a la red.
  w.fetch = url => Promise.resolve({ ok: true, arrayBuffer: async () => fs.readFileSync(path.join(path.dirname(__dirname), 'calificacion', url)) });
  bienes([['Alfa', '1.000,00'], ['Beta', '900,00'], ['Gama', '950,00']]);
  ev("S.elLaOrdenador='el ordenador'; S.fechaConvocatoria='1 de agosto de 2026'; S.presencialVirtual='virtual'; render(); generarActaWord()");
  for(let i = 0; i < 100 && !blob; i++) await new Promise(r => setTimeout(r, 50));
  const x = blob ? new PizZip(Buffer.from(await blob.arrayBuffer())).file('word/document.xml').asText() : '';
  const ids = x.match(/w14:paraId="[^"]*"/g) || [];
  ok(x.includes('Gama') && new Set(ids).size === ids.length, 'con tres oferentes, ningún id de párrafo o fila repetido', blob ? ids.length - new Set(ids).size + ' repetidos' : 'no salió el Word');

seccion('8. Sin errores de JavaScript');
ok(errores.length === 0, 'ningún error en todo el recorrido', errores.join(' | '));

console.log(`\n${fallos ? '✗' : '✓'} ${pruebas - fallos}/${pruebas} comprobaciones bien.`);
process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
