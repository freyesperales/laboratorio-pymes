/* Antes de Pegar · interfaz. Plataforma 012 del Laboratorio Pymes. */
(function () {
  'use strict';
  var P = window.AntesDePegar, h = P.htmlSeguro;
  var CLAVE = 'lab012', CLAVE_LLAVE = 'lab012-llave';
  var VISTAS = [['limpiar', 'Limpiar'], ['restaurar', 'Reponer'], ['lista', 'Mis nombres'], ['registro', 'Registro'], ['politica', 'Política de uso']];
  var vista = 'limpiar';
  var est = { diccionario: [], registro: [], ajustes: P.ajustesVacios(), politica: P.politicaVacia() };
  var mapa = P.mapaVacio();
  var ses = { entrada: '', res: null, destino: 'ChatGPT', respuesta: '', rest: null, registrada: false };

  function $(s) { return document.querySelector(s); }
  function hoy() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString(); }
  function guardar() { try { localStorage.setItem(CLAVE, P.respaldo(est, hoy().slice(0, 10))); } catch (e) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); } }
  function guardarLlave() { try { sessionStorage.setItem(CLAVE_LLAVE, P.exportarLlave(mapa, hoy().slice(0, 10))); } catch (e) { /* la llave sigue en memoria */ } }
  function aviso(t, mal) { var m = $('#msg'); m.className = mal ? 'err' : 'ok'; m.textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(function () { m.textContent = ''; m.className = ''; }, 6000); }
  function descargar(nombre, txt, tipo) {
    var b = new Blob([txt], { type: tipo }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function copiar(t, okMsg) {
    function plan() { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* nada */ } a.remove(); aviso(ok ? okMsg : 'No se pudo copiar: selecciona el texto y cópialo a mano.', !ok); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { aviso(okMsg); }, plan); else plan();
  }
  function leerArchivo(input, f) {
    var a = input.files && input.files[0]; if (!a) return;
    var r = new FileReader();
    r.onload = function () { f(String(r.result)); input.value = ''; };
    r.onerror = function () { aviso('No se pudo leer el archivo.', true); input.value = ''; };
    r.readAsText(a);
  }

  // ---------- Pestañas ----------
  function pintarTabs() {
    $('#tabs').innerHTML = VISTAS.map(function (v, i) {
      return '<li><button type="button" role="tab" id="t-' + v[0] + '" aria-controls="v-' + v[0] + '" aria-selected="' + (v[0] === vista) + '" tabindex="' + (v[0] === vista ? 0 : -1) + '" data-v="' + v[0] + '"><span class="n">' + (i + 1) + '.</span> ' + v[1] + '</button></li>';
    }).join('');
  }
  function ir(v, foco) {
    vista = v;
    VISTAS.forEach(function (x) { $('#v-' + x[0]).hidden = x[0] !== v; });
    pintarTabs(); pintar();
    if (foco) $('#t-' + v).focus();
  }
  function pintar() { ({ limpiar: pintarLimpiar, restaurar: pintarRestaurar, lista: pintarLista, registro: pintarRegistro, politica: pintarPolitica })[vista](); }

  // ---------- 1. Limpiar ----------
  function marcado(texto, clase) {
    return h(texto).replace(/\[([A-Z]+)_(\d+)\]/g, function (t) { return '<mark' + (clase ? ' class="' + clase + '"' : '') + '>' + t + '</mark>'; });
  }
  function limpiarAhora(silencio) {
    ses.entrada = $('#entrada') ? $('#entrada').value : ses.entrada;
    if (!ses.entrada.trim()) { ses.res = null; pintarLimpiar(); if (!silencio) aviso('Pega primero el texto que quieres limpiar.', true); return; }
    ses.res = P.limpiar(ses.entrada, { ajustes: est.ajustes, diccionario: est.diccionario, mapa: mapa });
    mapa = ses.res.mapa; guardarLlave(); ses.registrada = false;
    pintarLimpiar();
  }
  function pintarLimpiar() {
    var aj = est.ajustes, r = ses.res, s = '';
    s += '<h2>1. Limpia el texto antes de pegarlo en un chat de IA</h2>';
    s += '<p class="sub">Pega el correo, el reclamo, el contrato o la conversación. Incluye también tu instrucción («redacta una respuesta…»): así copias todo de una vez.</p>';
    s += '<div class="dos-col"><div><label for="entrada">Tu texto original</label><textarea id="entrada" class="grande" placeholder="Pega aquí el texto con los datos de tu cliente…">' + h(ses.entrada) + '</textarea>';
    s += '<div class="acc"><button class="b prim" id="limpiar" type="button">Limpiar texto</button><button class="b" id="vaciar" type="button">Vaciar</button></div></div>';
    s += '<div><label id="l-salida">Texto limpio, listo para pegar</label>';
    if (!r) s += '<pre class="salida" aria-labelledby="l-salida"><span class="vacio">Aquí aparecerá tu texto con marcadores en lugar de los datos personales.</span></pre>';
    else {
      s += '<pre class="salida" id="salida" tabindex="0" aria-labelledby="l-salida">' + marcado(r.texto) + '</pre>';
      s += '<div class="acc"><label for="destino" class="sr">Dónde lo vas a pegar</label><select id="destino" class="corto" style="width:auto">' + P.DESTINOS.map(function (d) { return '<option' + (d === ses.destino ? ' selected' : '') + '>' + h(d) + '</option>'; }).join('') + '</select>';
      s += '<button class="b prim" id="copiar" type="button">Copiar texto limpio</button></div>';
    }
    s += '</div></div>';
    if (r) {
      s += '<div class="' + (r.total ? 'ok' : 'alerta-grande') + '" role="status">' + (r.total
        ? '<b>Se ocultaron ' + r.total + (r.total === 1 ? ' dato' : ' datos') + ':</b> ' + h(P.resumenConteos(r.conteos)) + '.'
        : '<b>No se reconoció ningún dato personal.</b> Si el texto nombra personas, agrégalas abajo o en «Mis nombres».') + ' Lee el texto limpio antes de copiarlo.</div>';
      if (r.sinValidar) s += '<p class="nota">' + r.sinValidar + (r.sinValidar === 1 ? ' identificador no pasa' : ' identificadores no pasan') + ' la comprobación de su dígito de control (puede estar mal escrito). Se ocultó igual.</p>';
      if (r.sugerencias.length) {
        s += '<h3>¿Son nombres de personas o empresas? No se ocultaron</h3><p class="sub">Antes de Pegar reconoce los nombres que van después de «Sr.», «Estimada», «Hola» y los de tu lista. Estos otros parecen nombres: decide tú.</p>';
        s += r.sugerencias.slice(0, 12).map(function (x, i) {
          return '<div class="sug"><span>' + h(x.texto) + (x.veces > 1 ? ' <small>(' + x.veces + ' veces)</small>' : '') + '</span><button class="b chico" type="button" data-sug="' + i + '" data-t="PERSONA">Ocultar: es una persona</button><button class="b chico" type="button" data-sug="' + i + '" data-t="EMPRESA">Es una empresa</button><button class="b chico" type="button" data-nosug="' + i + '">No es un dato</button></div>';
        }).join('');
      }
      s += '<h3>Ocultar otra palabra o frase</h3><div class="acc" style="margin-top:4px"><label for="otra" class="sr">Palabra o frase que quieres ocultar</label><input id="otra" class="corto" placeholder="Por ejemplo: Proyecto Cóndor"><label for="otra-t" class="sr">Tipo</label><select id="otra-t" style="width:auto"><option value="PERSONA">Persona</option><option value="EMPRESA">Empresa</option><option value="DATO">Otro dato</option></select><button class="b" id="otra-b" type="button">Ocultar siempre</button></div>';
      if (r.hallazgos.length) {
        var vistos = {};
        s += '<h3>Qué se ocultó</h3><div class="tabla"><table><thead><tr><th>Marcador</th><th>Tipo</th><th>Dato original</th><th>Cómo se reconoció</th><th><span class="sr">Acción</span></th></tr></thead><tbody>';
        r.hallazgos.forEach(function (x, i) {
          if (vistos[x.token]) return; vistos[x.token] = true;
          s += '<tr><td class="etq"><code>' + h(x.token) + '</code></td><td>' + h(P.TIPOS[x.tipo].nombre) + '</td><td class="orig">' + h(x.texto) + '</td><td>' + (x.origen === 'lista' ? 'Tu lista' : x.origen === 'tratamiento' ? 'Saludo o tratamiento' : x.valido === false ? 'Forma (dígito de control no coincide)' : x.valido === true && /^(RUT|DNI|NIE|IBAN|TARJETA)$/.test(x.tipo) ? 'Forma y dígito de control' : 'Forma') + '</td><td><button class="b chico" type="button" data-exc="' + i + '">No ocultar</button></td></tr>';
        });
        s += '</tbody></table></div>';
      }
    }
    s += '<details class="regla"' + (pintarLimpiar.abierto ? ' open' : '') + ' id="det-aj"><summary>Qué datos se ocultan</summary>';
    s += '<div class="radios" role="radiogroup" aria-label="País de los identificadores" style="margin-top:8px">' + [['AMBOS', 'Chile y España'], ['CL', 'Solo Chile (RUT)'], ['ES', 'Solo España (DNI, NIE, NIF)']].map(function (p) { return '<label><input type="radio" name="pais" value="' + p[0] + '"' + (aj.pais === p[0] ? ' checked' : '') + '> ' + p[1] + '</label>'; }).join('') + '</div>';
    s += '<div class="tipos">' + P.ORDEN_TIPOS.map(function (t) { return '<label><input type="checkbox" data-tipo="' + t + '"' + (aj.tipos[t] ? ' checked' : '') + '> ' + h(P.TIPOS[t].nombre) + '</label>'; }).join('') + '</div>';
    s += '<p class="sub">«Número largo» oculta cualquier número de 7 cifras o más (cuentas bancarias chilenas, números de cliente). Viene apagado porque también oculta números de pedido.</p>';
    if (aj.excepciones.length) s += '<p class="sub"><b>Nunca se ocultan:</b> ' + aj.excepciones.map(function (e, i) { return h(e) + ' <button class="b chico" type="button" data-quitaexc="' + i + '" aria-label="Volver a ocultar ' + h(e) + '">×</button>'; }).join(' · ') + '</p>';
    s += '</details>';
    $('#v-limpiar').innerHTML = s;
  }
  function accionesLimpiar(e) {
    var b = e.target.closest('button'); if (!b) return;
    var r = ses.res;
    if (b.id === 'limpiar') return limpiarAhora();
    if (b.id === 'vaciar') { ses.entrada = ''; ses.res = null; pintarLimpiar(); $('#entrada').focus(); return; }
    if (b.id === 'copiar') {
      ses.destino = $('#destino').value;
      copiar(r.texto, 'Texto limpio copiado. Pégalo en ' + ses.destino + ' y vuelve con la respuesta a «Reponer».');
      if (!ses.registrada) { est.registro.push(P.entradaRegistro(hoy().slice(0, 16), ses.destino, r.conteos, r.texto.length)); ses.registrada = true; guardar(); }
      return;
    }
    if (b.dataset.sug) {
      var x = P.agregarTermino(est.diccionario, r.sugerencias[Number(b.dataset.sug)].texto, b.dataset.t);
      if (x.ok) guardar();
      return limpiarAhora(true);
    }
    if (b.dataset.nosug) { est.ajustes.excepciones.push(r.sugerencias[Number(b.dataset.nosug)].texto); guardar(); return limpiarAhora(true); }
    if (b.dataset.exc) {
      var hl = r.hallazgos[Number(b.dataset.exc)];
      if (hl.idTermino) est.diccionario = est.diccionario.filter(function (t) { return t.id !== hl.idTermino; });
      else est.ajustes.excepciones.push(hl.texto);
      mapa.entradas = mapa.entradas.filter(function (m) { return m.token !== hl.token; });
      guardar(); return limpiarAhora(true);
    }
    if (b.dataset.quitaexc) { pintarLimpiar.abierto = true; est.ajustes.excepciones.splice(Number(b.dataset.quitaexc), 1); guardar(); return limpiarAhora(true); }
    if (b.id === 'otra-b') {
      var y = P.agregarTermino(est.diccionario, $('#otra').value, $('#otra-t').value);
      if (!y.ok) return aviso(y.motivo, true);
      guardar(); limpiarAhora(true); aviso('«' + y.termino.termino + '» se ocultará siempre. Quedó en «Mis nombres».');
    }
  }
  function cambiosLimpiar(e) {
    var t = e.target;
    if (t.name === 'pais') est.ajustes.pais = t.value;
    else if (t.dataset.tipo) est.ajustes.tipos[t.dataset.tipo] = t.checked;
    else if (t.id === 'destino') { ses.destino = t.value; return; }
    else return;
    pintarLimpiar.abierto = true; guardar(); limpiarAhora(true);
  }

  // ---------- 2. Reponer ----------
  function pintarRestaurar() {
    var x = ses.rest, n = mapa.entradas.length, s = '';
    s += '<h2>2. Repón los datos en la respuesta</h2>';
    s += '<p class="sub">Copia la respuesta del chat de IA, con sus marcadores, y pégala aquí. Cada marcador vuelve a ser el dato real.</p>';
    if (!n) s += '<div class="alerta-grande">Todavía no hay una llave en esta sesión. Limpia un texto en el paso 1 o importa una llave guardada.</div>';
    s += '<div class="dos-col"><div><label for="respuesta">Respuesta del chat de IA</label><textarea id="respuesta" class="grande" placeholder="Pega aquí la respuesta, por ejemplo: Estimada [PERSONA_1]: lamentamos…">' + h(ses.respuesta) + '</textarea>';
    s += '<div class="acc"><button class="b prim" id="reponer" type="button"' + (n ? '' : ' disabled') + '>Reponer datos</button></div></div>';
    s += '<div><label id="l-final">Respuesta con los datos reales</label>';
    if (!x) s += '<pre class="salida" aria-labelledby="l-final"><span class="vacio">Aquí aparecerá la respuesta lista para enviar.</span></pre>';
    else {
      s += '<pre class="salida" tabindex="0" aria-labelledby="l-final">' + h(x.texto) + '</pre><div class="acc"><button class="b prim" id="copiar-final" type="button">Copiar respuesta</button></div>';
    }
    s += '</div></div>';
    if (x) {
      s += '<div class="' + (x.repuestos ? 'ok' : 'alerta-grande') + '" role="status">' + (x.repuestos ? '<b>Se repusieron ' + x.repuestos + (x.repuestos === 1 ? ' marcador' : ' marcadores') + '.</b> Lee la respuesta antes de enviarla: la IA se equivoca.' : '<b>No se encontró ningún marcador de esta sesión en el texto.</b>') + '</div>';
      if (x.desconocidos.length) s += '<div class="err"><b>La respuesta trae marcadores que no existen en tu llave:</b> ' + h(x.desconocidos.join(', ')) + '. Puede que la IA los haya inventado; revísalos a mano.</div>';
      if (x.faltantes.length) s += '<p class="nota">La respuesta no usó ' + (x.faltantes.length === 1 ? 'este marcador' : 'estos marcadores') + ': ' + h(x.faltantes.join(', ')) + '. Es normal si no hacía falta nombrarlos.</p>';
    }
    s += '<h3>Llave de esta sesión</h3><p class="sub">La llave dice qué dato corresponde a cada marcador. Vive solo en esta pestaña y se borra al cerrarla. Si vas a reponer mañana o en otro equipo, descárgala y guárdala como guardarías los datos originales.</p>';
    if (n) s += '<div class="tabla"><table><thead><tr><th>Marcador</th><th>Tipo</th><th>Dato original</th></tr></thead><tbody>' + mapa.entradas.map(function (m) { return '<tr><td class="etq"><code>' + h(m.token) + '</code></td><td>' + h(P.TIPOS[m.tipo].nombre) + '</td><td class="orig">' + h(m.original) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    s += '<div class="acc"><button class="b" id="exp-llave" type="button"' + (n ? '' : ' disabled') + '>Descargar llave</button><label class="b archivo">Importar llave<input type="file" id="imp-llave" accept=".json,application/json"></label><button class="b" id="olvidar" type="button"' + (n ? '' : ' disabled') + '>Olvidar llave</button></div>';
    $('#v-restaurar').innerHTML = s;
  }
  function accionesRestaurar(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'reponer') {
      ses.respuesta = $('#respuesta').value;
      if (!ses.respuesta.trim()) return aviso('Pega primero la respuesta del chat de IA.', true);
      ses.rest = P.restaurar(ses.respuesta, mapa); pintarRestaurar();
    } else if (b.id === 'copiar-final') copiar(ses.rest.texto, 'Respuesta copiada con los datos reales.');
    else if (b.id === 'exp-llave') descargar('antes-de-pegar-llave-' + hoy().slice(0, 10) + '.json', P.exportarLlave(mapa, hoy().slice(0, 10)), 'application/json');
    else if (b.id === 'olvidar') {
      if (!confirm('Se borrará la llave de esta sesión. Sin ella no podrás reponer los datos en respuestas ya pedidas. ¿Continuar?')) return;
      mapa = P.mapaVacio(); guardarLlave(); ses.res = null; ses.rest = null; pintarRestaurar(); aviso('Llave olvidada.');
    }
  }

  // ---------- 3. Mis nombres ----------
  function pintarLista() {
    var d = est.diccionario, s = '';
    s += '<h2>3. Mis nombres: lo que siempre se oculta</h2>';
    s += '<p class="sub">Un RUT o un correo se reconocen por su forma; un nombre no. Carga aquí a tus clientes, proveedores y equipo, y se ocultarán siempre, con o sin tildes y aunque falte el segundo apellido. La lista no sale de este navegador.</p>';
    s += '<div class="grid dos"><div><label for="nuevo">Nombre, empresa o frase</label><input id="nuevo" placeholder="Por ejemplo: Rosario Valdivieso Pinto"></div><div><label for="nuevo-t">Tipo</label><select id="nuevo-t"><option value="PERSONA">Persona</option><option value="EMPRESA">Empresa</option><option value="DATO">Otro dato (proyecto, producto, clave interna)</option></select></div></div>';
    s += '<div class="acc"><button class="b prim" id="agregar" type="button">Agregar a la lista</button></div>';
    s += '<h3>Cargar tu lista de clientes</h3><p class="sub">Sube un CSV exportado de tu planilla, tu tienda o tu sistema de clientes, o pega las filas. Se toman las columnas de nombre, apellidos y empresa; el resto se ignora y no se guarda.</p>';
    s += '<label for="pegar-csv" class="sr">Filas de tu lista de clientes</label><textarea id="pegar-csv" placeholder="Nombre;Apellidos;Empresa&#10;Ana;Rojas Díaz;Panadería Sol"></textarea>';
    s += '<div class="acc"><button class="b" id="importar-pegado" type="button">Cargar lo pegado</button><label class="b archivo">Subir CSV<input type="file" id="imp-csv" accept=".csv,.txt,text/csv,text/plain"></label><button class="b" id="exp-lista" type="button"' + (d.length ? '' : ' disabled') + '>Exportar lista (CSV)</button></div>';
    s += '<h3>En tu lista: ' + d.length + '</h3>';
    if (!d.length) s += '<p class="vacio">Todavía no hay nombres. Agrega uno arriba o usa «Probar con un ejemplo».</p>';
    else s += '<div class="tabla"><table><thead><tr><th>Nombre o frase</th><th>Tipo</th><th>También reconoce</th><th><span class="sr">Acción</span></th></tr></thead><tbody>' + d.slice().sort(function (a, b) { return a.termino.localeCompare(b.termino, 'es'); }).map(function (t) {
      var v = P.variantes(t).slice(1);
      return '<tr><td class="orig">' + h(t.termino) + '</td><td>' + h(P.TIPOS[t.tipo].nombre) + '</td><td class="orig">' + (v.length ? h(v.join(', ')) : '—') + '</td><td><button class="b chico" type="button" data-quita="' + h(t.id) + '" aria-label="Quitar ' + h(t.termino) + '">Quitar</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    $('#v-lista').innerHTML = s;
  }
  function importarLista(txt) {
    if (!txt.trim()) return aviso('No hay filas para cargar.', true);
    var r = P.importarDiccionario(txt, est.diccionario);
    guardar(); pintarLista();
    aviso(r.agregados + ' agregados' + (r.repetidos ? ', ' + r.repetidos + ' repetidos' : '') + (r.descartados ? ', ' + r.descartados + ' descartados (números o correos)' : '') + '. Columnas usadas: ' + (r.columnas.join(', ') || 'ninguna') + '.', !r.agregados && !r.repetidos);
  }
  function accionesLista(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'agregar') {
      var x = P.agregarTermino(est.diccionario, $('#nuevo').value, $('#nuevo-t').value);
      if (!x.ok) return aviso(x.motivo, true);
      guardar(); pintarLista(); $('#nuevo').focus(); aviso('«' + x.termino.termino + '» agregado.');
    } else if (b.id === 'importar-pegado') importarLista($('#pegar-csv').value);
    else if (b.id === 'exp-lista') descargar('antes-de-pegar-nombres.csv', P.exportarDiccionarioCSV(est.diccionario), 'text/csv;charset=utf-8');
    else if (b.dataset.quita) { est.diccionario = est.diccionario.filter(function (t) { return t.id !== b.dataset.quita; }); guardar(); pintarLista(); }
  }

  // ---------- 4. Registro ----------
  function pintarRegistro() {
    var mes = hoy().slice(0, 7), r = P.resumenRegistro(est.registro, mes), todo = P.resumenRegistro(est.registro), s = '';
    s += '<h2>4. Registro de uso</h2>';
    s += '<p class="sub">Cada vez que copias un texto limpio queda anotado cuándo, para qué herramienta y cuántos datos de cada tipo se ocultaron. <b>Nunca se guarda el texto ni los datos.</b> Sirve para mostrar, dentro de la empresa o a un cliente, que los datos personales se cuidan al usar IA.</p>';
    s += '<div class="kpis"><div class="kpi"><b>' + r.limpiezas + '</b><span>textos limpiados este mes</span></div><div class="kpi"><b>' + r.datos + '</b><span>datos personales que no llegaron a un chat este mes</span></div><div class="kpi"><b>' + todo.limpiezas + '</b><span>textos limpiados en total</span></div><div class="kpi"><b>' + todo.datos + '</b><span>datos ocultados en total</span></div></div>';
    if (todo.limpiezas) {
      s += '<div class="pills">' + P.ORDEN_TIPOS.filter(function (t) { return todo.porTipo[t]; }).map(function (t) { return '<span class="pillt">' + h(P.TIPOS[t].nombre) + ' <b>' + todo.porTipo[t] + '</b></span>'; }).join('') + '</div>';
      s += '<div class="tabla"><table><thead><tr><th>Fecha y hora</th><th>Herramienta</th><th class="num">Caracteres</th><th class="num">Datos ocultados</th><th>Detalle</th></tr></thead><tbody>' + est.registro.slice().reverse().slice(0, 200).map(function (e) {
        return '<tr><td>' + h(e.fecha.replace('T', ' ')) + '</td><td>' + h(e.destino) + '</td><td class="num">' + e.caracteres + '</td><td class="num">' + e.total + '</td><td class="orig">' + (h(P.resumenConteos(e.conteos)) || 'sin datos personales reconocidos') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    } else s += '<p class="vacio">Aún no hay registros. Aparecerán cuando copies tu primer texto limpio.</p>';
    s += '<div class="acc"><button class="b" id="exp-reg" type="button"' + (todo.limpiezas ? '' : ' disabled') + '>Exportar registro (CSV)</button><button class="b" id="vaciar-reg" type="button"' + (todo.limpiezas ? '' : ' disabled') + '>Vaciar registro</button></div>';
    $('#v-registro').innerHTML = s;
  }
  function accionesRegistro(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'exp-reg') descargar('antes-de-pegar-registro.csv', P.exportarRegistroCSV(est.registro), 'text/csv;charset=utf-8');
    else if (b.id === 'vaciar-reg') { if (!confirm('Se borrará el registro de uso de este navegador. ¿Continuar?')) return; est.registro = []; guardar(); pintarRegistro(); }
  }

  // ---------- 5. Política ----------
  function pintarPolitica() {
    var p = est.politica, s = '';
    if (!p.fecha) p.fecha = hoy().slice(0, 10);
    s += '<h2>5. Política de uso de IA para tu equipo</h2>';
    s += '<p class="sub">Una hoja simple que dice qué herramientas se usan, qué nunca se pega en ellas y quién responde. Completa cuatro datos y obtén un borrador para compartir con tu equipo. Es un punto de partida, no asesoría legal.</p>';
    s += '<div class="grid dos"><div><label for="p-negocio">Nombre del negocio</label><input id="p-negocio" data-p="negocio" value="' + h(p.negocio) + '"></div><div><label for="p-resp">Persona responsable</label><input id="p-resp" data-p="responsable" value="' + h(p.responsable) + '"></div>';
    s += '<div><label for="p-herr">Herramientas de IA autorizadas (separadas por coma)</label><input id="p-herr" data-p="herramientas" value="' + h(p.herramientas) + '" placeholder="ChatGPT, Claude, Gemini"></div><div><label for="p-fecha">Vigente desde</label><input id="p-fecha" type="date" data-p="fecha" value="' + h(p.fecha) + '"></div></div>';
    s += '<div class="acc"><label class="check"><input type="checkbox" data-p="cuentasEmpresa"' + (p.cuentasEmpresa ? ' checked' : '') + '> Se usan solo con cuentas de la empresa</label><label class="check"><input type="checkbox" data-p="revisa"' + (p.revisa ? ' checked' : '') + '> Una persona revisa todo antes de enviarlo</label></div>';
    s += '<pre class="hoja" id="hoja" tabindex="0" style="max-height:none">' + h(P.politica(p)) + '</pre>';
    s += '<div class="acc"><button class="b prim" id="copiar-pol" type="button">Copiar</button><button class="b" id="bajar-pol" type="button">Descargar (.txt)</button><button class="b" id="imprimir-pol" type="button">Imprimir</button></div>';
    $('#v-politica').innerHTML = s;
  }
  function cambiosPolitica(e) {
    var t = e.target; if (!t.dataset.p) return;
    est.politica[t.dataset.p] = t.type === 'checkbox' ? t.checked : t.value;
    guardar(); $('#hoja').textContent = P.politica(est.politica);
  }
  function accionesPolitica(e) {
    var b = e.target.closest('button'); if (!b) return;
    var txt = P.politica(est.politica);
    if (b.id === 'copiar-pol') copiar(txt, 'Política copiada.');
    else if (b.id === 'bajar-pol') descargar('politica-uso-de-ia.txt', txt, 'text/plain;charset=utf-8');
    else if (b.id === 'imprimir-pol') { document.body.classList.add('imprimiendo'); window.print(); setTimeout(function () { document.body.classList.remove('imprimiendo'); }, 500); }
  }

  // ---------- Generales ----------
  function cargarEjemplo() {
    var e = P.ejemplo();
    e.diccionario.forEach(function (d) { P.agregarTermino(est.diccionario, d.termino, d.tipo); });
    guardar(); ses.entrada = e.texto; ses.respuesta = ''; ses.rest = null;
    ir('limpiar'); $('#entrada').value = e.texto; limpiarAhora(true);
    aviso('Ejemplo cargado con datos inventados. Mira el texto limpio a la derecha y luego prueba «Reponer».');
    $('#v-limpiar').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function iniciar() {
    try { var g = localStorage.getItem(CLAVE); if (g) { var r = P.leerRespaldo(g); if (r.ok) est = r.estado; } } catch (e) { /* empieza vacío */ }
    try { var k = sessionStorage.getItem(CLAVE_LLAVE); if (k) { var x = P.leerLlave(k); if (x.ok) mapa = x.mapa; } } catch (e) { /* sin llave */ }
    pintarTabs(); pintar();
    $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) ir(b.dataset.v); });
    $('#tabs').addEventListener('keydown', function (e) {
      var i = VISTAS.map(function (v) { return v[0]; }).indexOf(vista), n = VISTAS.length;
      if (e.key === 'ArrowRight') ir(VISTAS[(i + 1) % n][0], true);
      else if (e.key === 'ArrowLeft') ir(VISTAS[(i + n - 1) % n][0], true);
      else if (e.key === 'Home') ir(VISTAS[0][0], true);
      else if (e.key === 'End') ir(VISTAS[n - 1][0], true);
      else return;
      e.preventDefault();
    });
    $('#v-limpiar').addEventListener('click', accionesLimpiar);
    $('#v-limpiar').addEventListener('change', cambiosLimpiar);
    $('#v-limpiar').addEventListener('input', function (e) { if (e.target.id === 'entrada') ses.entrada = e.target.value; });
    $('#v-limpiar').addEventListener('toggle', function (e) { if (e.target.id === 'det-aj') pintarLimpiar.abierto = e.target.open; }, true);
    $('#v-limpiar').addEventListener('keydown', function (e) { if (e.target.id === 'otra' && e.key === 'Enter') { e.preventDefault(); $('#otra-b').click(); } else if (e.target.id === 'entrada' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) limpiarAhora(); });
    $('#v-restaurar').addEventListener('click', accionesRestaurar);
    $('#v-restaurar').addEventListener('input', function (e) { if (e.target.id === 'respuesta') ses.respuesta = e.target.value; });
    $('#v-restaurar').addEventListener('change', function (e) {
      if (e.target.id !== 'imp-llave') return;
      leerArchivo(e.target, function (txt) { var x = P.leerLlave(txt); if (!x.ok) return aviso(x.motivo, true); mapa = x.mapa; guardarLlave(); ses.rest = null; pintarRestaurar(); aviso('Llave importada: ' + mapa.entradas.length + ' marcadores.'); });
    });
    $('#v-lista').addEventListener('click', accionesLista);
    $('#v-lista').addEventListener('keydown', function (e) { if (e.target.id === 'nuevo' && e.key === 'Enter') { e.preventDefault(); $('#agregar').click(); } });
    $('#v-lista').addEventListener('change', function (e) { if (e.target.id === 'imp-csv') leerArchivo(e.target, importarLista); });
    $('#v-registro').addEventListener('click', accionesRegistro);
    $('#v-politica').addEventListener('click', accionesPolitica);
    $('#v-politica').addEventListener('input', cambiosPolitica);
    $('#v-politica').addEventListener('change', cambiosPolitica);
    $('#ejemplo').addEventListener('click', cargarEjemplo);
    $('#exp-json').addEventListener('click', function () { descargar('antes-de-pegar-respaldo-' + hoy().slice(0, 10) + '.json', P.respaldo(est, hoy().slice(0, 10)), 'application/json'); });
    $('#imp-json').addEventListener('change', function (e) {
      leerArchivo(e.target, function (txt) { var r = P.leerRespaldo(txt); if (!r.ok) return aviso(r.motivo, true); est = r.estado; guardar(); ses.res = null; pintar(); aviso('Respaldo importado: ' + est.diccionario.length + ' nombres y ' + est.registro.length + ' registros.'); });
    });
    $('#borrar').addEventListener('click', function () {
      if (!confirm('Se borrarán tu lista de nombres, tus ajustes, el registro, la política y la llave de esta sesión. No se puede deshacer. ¿Continuar?')) return;
      est = { diccionario: [], registro: [], ajustes: P.ajustesVacios(), politica: P.politicaVacia() }; mapa = P.mapaVacio();
      ses = { entrada: '', res: null, destino: 'ChatGPT', respuesta: '', rest: null, registrada: false };
      try { localStorage.removeItem(CLAVE); sessionStorage.removeItem(CLAVE_LLAVE); } catch (e) { /* nada */ }
      pintar(); aviso('Todo borrado.');
    });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* sin conexión sin caché */ });
  }
  iniciar();
})();
