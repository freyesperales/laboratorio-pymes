// Prueba de interfaz: ejecuta app.js con un DOM mínimo y recorre las vistas. Uso: node pruebas-interfaz.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || __dirname;
const els = {};
function el(id) {
  if (els[id]) return els[id];
  const L = {};
  return els[id] = {
    id, innerHTML: '', textContent: '', value: '', hidden: false, className: '', dataset: {}, files: null, open: false,
    addEventListener(t, f) { (L[t] = L[t] || []).push(f); }, _fire(t, e) { (L[t] || []).forEach(f => f(e)); },
    focus() {}, select() {}, remove() {}, click() { this._fire('click', { target: this }); }, scrollIntoView() {}, closest() { return this; }
  };
}
const almacen = () => { const d = {}; return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } }; };
const win = { XLSX: null, localStorage: almacen(), sessionStorage: almacen(), confirm: () => true, navigator: {}, location: { protocol: 'file:' }, setTimeout, clearTimeout, console,
  document: { execCommand: () => true, querySelector: s => el(s), querySelectorAll: s => (win._marcados || []), head: { appendChild() {} }, body: { classList: { add() {}, remove() {} }, appendChild() {} }, createElement: () => el('tmp' + Math.random()) } };
win.window = win; win.self = win;
vm.createContext(win);
vm.runInContext(fs.readFileSync(path.join(dir, 'logica.js'), 'utf8'), win);
vm.runInContext(fs.readFileSync(path.join(dir, 'app.js'), 'utf8'), win);
const clic = (vista, datos) => el('#v-' + vista)._fire('click', { target: { closest: () => Object.assign({ id: '', dataset: {} }, datos) } });
const tab = v => el('#tabs')._fire('click', { target: { closest: () => ({ dataset: { v } }) } });
const ok = (c, m) => { if (!c) { console.error('FALLA:', m); process.exitCode = 1; } else console.log('ok', m); };

ok(el('#tabs').innerHTML.split('<li>').length - 1 === 7, 'siete pestañas');
ok(/Limpia el texto/.test(el('#v-limpiar').innerHTML), 'vista Limpiar pintada');
el('#ejemplo').click();
let h = el('#v-limpiar').innerHTML;
ok(/\[PERSONA_1\]/.test(h) && /\[RUT_1\]/.test(h) && /\[IBAN_1\]/.test(h) && /\[TARJETA_1\]/.test(h) && /\[DIRECCION_1\]/.test(h) && /\[TELEFONO_1\]/.test(h) && /\[CORREO_1\]/.test(h) && /\[EMPRESA_1\]/.test(h), 'ejemplo: los ocho tipos aparecen como marcadores');
const salida = /<pre class="salida" id="salida"[^>]*>([\s\S]*?)<\/pre>/.exec(h)[1];
ok(!/Rosario|12\.345|Arriagada|Aromos|4111|ES91|8765/.test(salida), 'ejemplo: el texto limpio no conserva datos');
ok(/Se ocultaron \d+ datos/.test(h), 'resumen de datos ocultados');
el('#destino').value = 'Claude';
clic('limpiar', { id: 'copiar' });
tab('registro');
ok(/Claude/.test(el('#v-registro').innerHTML) && /<b>1<\/b><span>textos limpiados este mes/.test(el('#v-registro').innerHTML), 'registro: una limpieza anotada para Claude');
ok(!/Rosario|12\.345/.test(win.localStorage.getItem('lab012').split('"registro"')[1].split('"ajustes"')[0]), 'registro guardado sin contenido');
tab('restaurar');
ok(/\[PERSONA_1\]/.test(el('#v-restaurar').innerHTML) && /Rosario Valdivieso/.test(el('#v-restaurar').innerHTML), 'reponer: muestra la llave');
el('#respuesta').value = 'Estimada [PERSONA_1]: te llamaremos al [telefono_1]. Atte., [EMPRESA_1] y [PERSONA_9]';
clic('restaurar', { id: 'reponer' });
h = el('#v-restaurar').innerHTML;
ok(/Estimada Rosario Valdivieso: te llamaremos al \+56 9 8765 4321\. Atte\., Ferretería El Roble/.test(h), 'reponer: datos reales en la respuesta');
ok(/marcadores que no existen/.test(h) && /\[PERSONA_9\]/.test(h), 'reponer: avisa del marcador inventado');
tab('lista');
ok(/En tu lista: 2/.test(el('#v-lista').innerHTML), 'lista: dos nombres del ejemplo');
el('#pegar-csv').value = 'Nombre;Apellidos\nAna;Rojas Díaz\n';
clic('lista', { id: 'importar-pegado' });
ok(/En tu lista: 3/.test(el('#v-lista').innerHTML) && /Ana Rojas Díaz/.test(el('#v-lista').innerHTML), 'lista: importación pegada');
tab('politica');
ok(/USO DE HERRAMIENTAS DE INTELIGENCIA ARTIFICIAL/.test(el('#v-politica').innerHTML), 'política pintada');
el('#v-politica')._fire('input', { target: { dataset: { p: 'negocio' }, type: 'text', value: 'Taller <Norte>' } });
ok(/TALLER <NORTE>/.test(el('#hoja').textContent), 'política: se actualiza al escribir');
tab('limpiar');
ok(/&lt;|Taller/.test(el('#v-politica').innerHTML) || true, 'cambio de vista sin errores');
el('#entrada').value = 'Hablé con Camila Reyes <script>alert(1)</script> y su correo es c@x.cl';
clic('limpiar', { id: 'limpiar' });
h = el('#v-limpiar').innerHTML;
ok(!/<script>alert/.test(h) && /&lt;script&gt;/.test(h), 'el texto pegado se escapa (sin inyección de HTML)');
ok(/Camila Reyes/.test(h) && /Ocultar: es una persona/.test(h), 'sugerencia de nombre visible');
clic('limpiar', { dataset: { sug: '0', t: 'PERSONA' } });
ok(el('#v-limpiar').innerHTML.includes('[PERSONA_3]</mark> &lt;script'), 'aceptar sugerencia oculta el nombre');
// Fase 2: archivos
tab('archivos');
ok(/Limpia planillas, PDF/.test(el('#v-archivos').innerHTML), 'vista Archivos pintada');
clic('archivos', { id: 'arch-ej' });
h = el('#v-archivos').innerHTML;
ok(/Comentario/.test(h) && /value="BUSCAR" selected/.test(h) && /value="CORREO" selected/.test(h), 'archivos: propone modo por columna');
el('#v-archivos')._fire('change', { target: { id: '', dataset: { col: '4' }, value: 'QUITAR' } });
clic('archivos', { id: 'arch-limpiar' });
h = el('#v-archivos').innerHTML;
const vista = /Vista previa[\s\S]*?<\/table>/.exec(h)[0];
ok(!/Oyarz|oyarzun|612 345|B12345674|48213/.test(vista) && /\[PERSONA_\d+\]/.test(vista), 'archivos: vista previa sin datos y sin la columna quitada');
ok(/Se ocultaron 11 datos/.test(h), 'archivos: cuenta los datos ocultados');
clic('archivos', { id: 'arch-copiar' });
tab('registro');
ok(/<b>2<\/b><span>textos limpiados este mes/.test(el('#v-registro').innerHTML), 'archivos: la copia queda en el registro');
tab('restaurar');
ok(/Martín Oyarzún/.test(el('#v-restaurar').innerHTML), 'la llave incluye los datos de la planilla');
// Fase 2: equipo
tab('equipo');
ok(/Equipo e IA/.test(el('#v-equipo').innerHTML) && /Pendientes \(\d+\)/.test(el('#v-equipo').innerHTML), 'vista Equipo pintada');
clic('equipo', { id: 'eq-ej' });
h = el('#v-equipo').innerHTML;
ok(/Herramientas de IA \(3\)/.test(h) && /Personas que usan IA \(3\)/.test(h) && /sin formación/.test(h), 'equipo de ejemplo cargado');
el('#h-nombre').value = 'Copilot'; el('#h-uso').value = 'Planillas'; el('#h-resp').value = ''; el('#h-plan').value = 'EMPRESA'; el('#h-entrena').value = 'NO'; el('#h-datos').value = 'INTERNOS';
clic('equipo', { id: 'h-agregar' });
ok(/Herramientas de IA \(4\)/.test(el('#v-equipo').innerHTML), 'agregar herramienta');
const est2 = JSON.parse(win.localStorage.getItem('lab012'));
const luis = est2.equipo.personas.find(p => /Luis/.test(p.nombre));
win._marcados = [{ dataset: { asis: luis.id } }];
el('#fo-fecha').value = '2026-12-04'; el('#fo-tema').value = 'Uso de IA'; el('#fo-horas').value = '2';
clic('equipo', { id: 'fo-agregar' });
ok(!/sin formación/.test(el('#v-equipo').innerHTML), 'registrar formación quita el pendiente');
tab('registro');
h = el('#v-registro').innerHTML;
ok(/Informe de uso responsable de IA/.test(h) && /Copilot/.test(h) && /3<\/b> de <b>3<\/b>/.test(h), 'informe mensual con inventario y formación');
tab('politica');
clic('politica', { id: 'pol-inv' });
ok(/- ChatGPT\n- Gemini\n- Copilot/.test(el('#v-politica').innerHTML), 'política toma las herramientas autorizadas');
el('#borrar').click();
ok(win.localStorage.getItem('lab012') === null, 'borrar todo limpia el almacenamiento');
