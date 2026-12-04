/* Antes de Pegar · interfaz. Plataforma 012 del Laboratorio Pymes. */
(function () {
  'use strict';
  var P = window.AntesDePegar, h = P.htmlSeguro;
  var CLAVE = 'lab012', CLAVE_LLAVE = 'lab012-llave';
  var VISTAS = [['limpiar', 'Limpiar'], ['archivos', 'Archivos'], ['restaurar', 'Reponer'], ['lista', 'Mis nombres'], ['equipo', 'Equipo e IA'], ['registro', 'Registro e informe'], ['politica', 'Política de uso']];
  var vista = 'limpiar';
  function estadoVacio() { return { diccionario: [], registro: [], ajustes: P.ajustesVacios(), politica: P.politicaVacia(), equipo: P.equipoVacio() }; }
  var est = estadoVacio();
  var mapa = P.mapaVacio();
  var ses = { entrada: '', res: null, destino: 'ChatGPT', respuesta: '', rest: null, registrada: false };
  // Archivo en curso (solo en memoria: nunca se guarda).
  var arch = { nombre: '', tipo: '', libro: null, hojas: [], hoja: 0, filas: null, encabezado: true, modos: [], analisis: null, res: null, texto: '', paginas: 0, registrada: false, cargando: false };
  var LIB = {
    pdf: { url: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs', sri: 'sha384-6MTG6VynDVMfHzijur0VKc9BdrA6HaXHZd+pK6iGWh2acDj3CibR0CRwHizMoy1N' },
    pdfWorker: { url: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs', sri: 'sha384-/+r9qqXFj/8aZJ0d2yiuf6sqAR9T1UyN6NdZoI8cMvzccicdUNx62wDS8JsPedce' },
    mammoth: { url: 'https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js', sri: 'sha384-8NWE3bZDrmRI4IePMoQaEoLhAQ1MmRMJkdNgnGiHRFanTqsFKr0TmK6aSZvFJ/PO' }
  };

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
  function pintar() { ({ limpiar: pintarLimpiar, archivos: pintarArchivos, restaurar: pintarRestaurar, lista: pintarLista, equipo: pintarEquipo, registro: pintarRegistro, politica: pintarPolitica })[vista](); }
  function opciones(obj, sel) { return Object.keys(obj).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + h(obj[k]) + '</option>'; }).join(''); }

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
    if (est.ajustes.ner) buscarConModelo(ses.res, ses.entrada);
  }
  // ---------- Detector opcional: modelo «rampart» (CC BY 4.0) que corre en este navegador ----------
  var NER = { modelo: 'nationaldesignstudio/rampart', lib: { url: 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js', sri: 'sha384-xFDNfwR3J/vPYzGjMr1VSM8LHIcA+ii2Ha4x+6WAuISKpT9I0dxgF/mVQW+I0kSd' }, estado: '', p: null };
  function nerListo() {
    if (NER.p) return NER.p;
    NER.estado = 'cargando'; pintarEstadoNer();
    return NER.p = moduloVerificado(NER.lib).then(function (u) { return import(u); }).then(function (T) {
      T.env.allowLocalModels = false;
      if (T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) T.env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
      return T.pipeline('token-classification', NER.modelo, { dtype: 'q4', device: 'wasm' });
    }).then(function (f) { NER.estado = 'listo'; pintarEstadoNer(); return f; }, function (e) { NER.estado = 'error'; NER.p = null; pintarEstadoNer(String(e && e.message || e)); throw e; });
  }
  function trozos(t) {
    var partes = String(t).split(/(?<=[.!?\n])\s+/), out = [], act = '';
    partes.forEach(function (p) { if ((act + ' ' + p).length > 600 && act) { out.push(act); act = p; } else act = act ? act + ' ' + p : p; });
    if (act) out.push(act);
    return out;
  }
  function buscarConModelo(res, texto) {
    nerListo().then(function (ner) {
      var pal = [], cola = trozos(texto).slice(0, 40), i = 0;
      function sig() {
        if (i >= cola.length) return Promise.resolve();
        return ner(cola[i++]).then(function (r) { pal = pal.concat(P.palabrasNer(r)); return sig(); });
      }
      return sig().then(function () {
        if (ses.res !== res) return; // el texto cambió mientras el modelo trabajaba
        var n = P.sumarSugerenciasNer(res, texto, P.ubicarNombres(texto, pal), est.diccionario, est.ajustes);
        res.nerHecho = n; pintarLimpiar();
      });
    }).catch(function () { /* el estado ya muestra el error */ });
  }
  function pintarEstadoNer(det) {
    var el = $('#ner-estado'); if (!el) return;
    el.textContent = NER.estado === 'cargando' ? 'Descargando y preparando el modelo (15 MB). La primera vez puede tardar uno o dos minutos; después queda guardado en este navegador.'
      : NER.estado === 'listo' ? 'Modelo listo. Funciona en este navegador: el texto no se envía.' : NER.estado === 'error' ? 'No se pudo cargar el modelo' + (det ? ' (' + det + ')' : '') + '. Las reglas siguen funcionando.' : '';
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
        s += '<h3>¿Son nombres de personas o empresas? No se ocultaron</h3><p class="sub">Antes de Pegar reconoce los nombres que van después de «Sr.», «Estimada», «Hola» y los de tu lista. Estos otros parecen nombres: decide tú.' + (est.ajustes.ner ? ' Los marcados «modelo» los encontró el detector opcional.' : '') + '</p>';
        s += r.sugerencias.slice(0, 12).map(function (x, i) {
          return '<div class="sug"><span>' + h(x.texto) + (x.veces > 1 ? ' <small>(' + x.veces + ' veces)</small>' : '') + (x.origen === 'modelo' ? ' <small class="tag t-info">modelo</small>' : '') + '</span><button class="b chico" type="button" data-sug="' + i + '" data-t="PERSONA">Ocultar: es una persona</button><button class="b chico" type="button" data-sug="' + i + '" data-t="EMPRESA">Es una empresa</button><button class="b chico" type="button" data-nosug="' + i + '">No es un dato</button></div>';
        }).join('');
      }
      if (est.ajustes.ner) s += '<p class="nota" id="ner-estado" role="status">' + (r.nerHecho === undefined ? 'El detector de nombres está revisando el texto…' : r.nerHecho ? 'El detector de nombres agregó ' + r.nerHecho + (r.nerHecho === 1 ? ' sugerencia.' : ' sugerencias.') : 'El detector de nombres no encontró nombres nuevos.') + '</p>';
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
    s += '<h3>Detector de nombres con IA local (opcional, experimental)</h3><label class="check"><input type="checkbox" id="ner"' + (aj.ner ? ' checked' : '') + '> Buscar más nombres con un modelo que corre en este navegador</label>';
    s += '<p class="sub">Encuentra nombres sueltos como «Antonia» o «Lucía Fernández» que las reglas no ven. Solo <b>sugiere</b>: tú decides qué ocultar. Descarga una vez un modelo de 15 MB (<a href="https://huggingface.co/nationaldesignstudio/rampart">rampart</a>, licencia CC BY 4.0) y la librería Transformers.js; el texto no sale de tu navegador. En nuestra prueba con 12 frases de pymes encontró completos 8 de 11 nombres, 2 a medias y 1 no, sin falsos positivos.</p>';
    if (aj.ner && !r) s += '<p class="nota" id="ner-estado" role="status"></p>';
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
    else if (t.id === 'ner') est.ajustes.ner = t.checked;
    else if (t.id === 'destino') { ses.destino = t.value; return; }
    else return;
    pintarLimpiar.abierto = true; guardar(); limpiarAhora(true);
  }

  // ---------- 2. Archivos: planillas, PDF y Word ----------
  // Las librerías se piden una sola vez, con su huella (SRI) comprobada; el archivo del usuario nunca sale del navegador.
  function cargarScript(src, sri) {
    return new Promise(function (ok, mal) {
      var s = document.createElement('script'); s.src = src; if (sri) { s.integrity = sri; s.crossOrigin = 'anonymous'; }
      s.onload = ok; s.onerror = function () { mal(new Error('No se pudo descargar ' + src)); }; document.head.appendChild(s);
    });
  }
  function moduloVerificado(lib) {
    return fetch(lib.url, { integrity: lib.sri, mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { return URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); });
  }
  function xlsxListo() { return window.XLSX ? Promise.resolve(window.XLSX) : cargarScript('vendor/xlsx-0.20.3.full.min.js').then(function () { return window.XLSX; }); }
  function pdfListo() {
    if (pdfListo.p) return pdfListo.p;
    return pdfListo.p = Promise.all([moduloVerificado(LIB.pdf), moduloVerificado(LIB.pdfWorker)]).then(function (u) {
      return import(u[0]).then(function (m) { m.GlobalWorkerOptions.workerSrc = u[1]; return m; });
    }).catch(function (e) { pdfListo.p = null; throw e; });
  }
  function mammothListo() { return window.mammoth ? Promise.resolve(window.mammoth) : cargarScript(LIB.mammoth.url, LIB.mammoth.sri).then(function () { return window.mammoth; }); }
  function leerBinario(a) { return new Promise(function (ok, mal) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { mal(new Error('No se pudo leer el archivo.')); }; r.readAsArrayBuffer(a); }); }
  function leerTexto(a) { return new Promise(function (ok, mal) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = function () { mal(new Error('No se pudo leer el archivo.')); }; r.readAsText(a); }); }
  function extension(n) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
  function reiniciarArchivo(nombre, tipo) { arch = { nombre: nombre, tipo: tipo, libro: null, hojas: [], hoja: 0, filas: null, encabezado: true, modos: [], analisis: null, res: null, texto: '', paginas: 0, registrada: false, cargando: false }; }
  function usarFilas(filas) {
    arch.filas = filas.map(function (f) { return f.map(function (v) { return v == null ? '' : String(v); }); });
    arch.res = null; arch.registrada = false;
    arch.analisis = P.analizarTabla(arch.filas, { ajustes: est.ajustes, diccionario: est.diccionario, encabezado: arch.encabezado });
    arch.modos = arch.analisis.columnas.map(function (c) { return c.modo; });
  }
  function filasDeHoja(X, libro, i) { return X.utils.sheet_to_json(libro.Sheets[libro.SheetNames[i]], { header: 1, raw: false, defval: '', blankrows: false }); }
  function abrirArchivo(a) {
    var ext = extension(a.name);
    if (a.size > 25 * 1024 * 1024) return aviso('El archivo pesa más de 25 MB. Divídelo o exporta solo las columnas que necesitas.', true);
    reiniciarArchivo(a.name, ext); arch.cargando = true; pintarArchivos();
    var p;
    if (ext === 'csv' || ext === 'tsv') p = leerTexto(a).then(function (t) { arch.tipo = 'tabla'; usarFilas(P.leerCSV(t)); });
    else if (ext === 'xlsx' || ext === 'xls' || ext === 'ods') p = Promise.all([xlsxListo(), leerBinario(a)]).then(function (r) {
      var libro = r[0].read(r[1], { type: 'array', cellFormula: false, cellHTML: false });
      arch.tipo = 'tabla'; arch.libro = libro; arch.hojas = libro.SheetNames.slice(); usarFilas(filasDeHoja(r[0], libro, 0));
    });
    else if (ext === 'pdf') p = Promise.all([pdfListo(), leerBinario(a)]).then(function (r) {
      return r[0].getDocument({ data: new Uint8Array(r[1]), isEvalSupported: false }).promise.then(function (doc) {
        var partes = [], i = 0;
        function sig() {
          i++; if (i > doc.numPages) return partes;
          return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (c) { partes.push(P.unirFragmentosPdf(c.items)); return sig(); });
        }
        return sig().then(function (pp) { arch.tipo = 'texto'; arch.paginas = doc.numPages; arch.texto = P.ordenarTextoExtraido(pp.join('\n\n')); });
      });
    });
    else if (ext === 'docx') p = Promise.all([mammothListo(), leerBinario(a)]).then(function (r) {
      return r[0].extractRawText({ arrayBuffer: r[1] }).then(function (x) { arch.tipo = 'texto'; arch.texto = P.ordenarTextoExtraido(x.value); });
    });
    else if (ext === 'txt' || ext === 'md' || ext === 'eml') p = leerTexto(a).then(function (t) { arch.tipo = 'texto'; arch.texto = P.ordenarTextoExtraido(t); });
    else { arch.cargando = false; pintarArchivos(); return aviso('Ese tipo de archivo no se puede leer aquí. Usa CSV, Excel (.xlsx, .xls), OpenDocument (.ods), PDF, Word (.docx) o texto (.txt).', true); }
    p.then(function () {
      arch.cargando = false; pintarArchivos();
      if (arch.tipo === 'texto' && !arch.texto.trim()) aviso(ext === 'pdf' ? 'El PDF no tiene texto seleccionable: parece escaneado. Antes de Pegar no lee imágenes.' : 'El archivo no tiene texto.', true);
      else aviso('«' + arch.nombre + '» leído en este navegador.');
    }).catch(function (e) {
      arch.cargando = false; reiniciarArchivo('', ''); pintarArchivos();
      aviso('No se pudo leer el archivo: ' + (e && e.message ? e.message : 'error desconocido') + (ext === 'pdf' || ext === 'docx' ? ' Revisa tu conexión: la primera vez se descarga el lector.' : ''), true);
    });
  }
  var NOMBRES_MODO = { DEJAR: 'Dejar igual', QUITAR: 'Quitar la columna', BUSCAR: 'Buscar datos dentro' };
  function selectModo(i, sel) {
    var s = '<select data-col="' + i + '" aria-label="Qué hacer con la columna ' + (i + 1) + '">';
    s += Object.keys(NOMBRES_MODO).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + NOMBRES_MODO[k] + '</option>'; }).join('');
    s += '<optgroup label="Ocultar la celda entera como">' + P.ORDEN_TIPOS.map(function (t) { return '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + h(P.TIPOS[t].nombre) + '</option>'; }).join('') + '</optgroup></select>';
    return s;
  }
  function tablaVista(filas, max) {
    var f = filas.slice(0, max), n = 0; f.forEach(function (x) { n = Math.max(n, x.length); });
    return '<div class="tabla"><table>' + f.map(function (x, i) {
      var c = ''; for (var j = 0; j < n; j++) c += (i === 0 && arch.encabezado ? '<th>' : '<td class="orig">') + marcado(x[j] == null ? '' : String(x[j])) + (i === 0 && arch.encabezado ? '</th>' : '</td>');
      return '<tr>' + c + '</tr>';
    }).join('') + '</table></div>';
  }
  function pintarArchivos() {
    var s = '';
    s += '<h2>2. Limpia planillas, PDF y documentos de Word</h2>';
    s += '<p class="sub">Sube una planilla (CSV, Excel u OpenDocument), un PDF o un Word. <b>El archivo se lee en este navegador y no se sube a ningún servidor.</b> Para PDF y Word, la primera vez se descarga el lector (pdf.js o mammoth) desde jsDelivr, con su huella comprobada; el lector de Excel (SheetJS) viene incluido en esta página.</p>';
    s += '<div class="acc"><label class="b prim archivo">Elegir archivo<input type="file" id="arch-in" accept=".csv,.tsv,.xlsx,.xls,.ods,.pdf,.docx,.txt,.md,.eml"></label><button class="b" id="arch-ej" type="button">Probar con una planilla de ejemplo</button>' + (arch.nombre ? '<button class="b" id="arch-cerrar" type="button">Cerrar archivo</button>' : '') + '</div>';
    if (arch.cargando) s += '<p class="nota" role="status">Leyendo «' + h(arch.nombre) + '»…</p>';
    if (arch.tipo === 'texto' && !arch.cargando) {
      s += '<h3>' + h(arch.nombre) + '</h3><p class="sub">' + arch.texto.length.toLocaleString('es') + ' caracteres' + (arch.paginas ? ' en ' + arch.paginas + (arch.paginas === 1 ? ' página' : ' páginas') : '') + '. Se extrajo solo el texto: sin imágenes, tablas dibujadas ni formato.</p>';
      s += '<pre class="salida" tabindex="0">' + h(arch.texto.slice(0, 1500)) + (arch.texto.length > 1500 ? '\n…' : '') + '</pre>';
      s += '<div class="acc"><button class="b prim" id="arch-a-limpiar" type="button"' + (arch.texto.trim() ? '' : ' disabled') + '>Llevar este texto a «Limpiar»</button></div>';
    }
    if (arch.tipo === 'tabla' && arch.filas && !arch.cargando) {
      var a = arch.analisis;
      s += '<h3>' + h(arch.nombre) + ' · ' + a.filas + (a.filas === 1 ? ' fila' : ' filas') + ' y ' + a.columnas.length + ' columnas</h3>';
      if (arch.hojas.length > 1) s += '<div class="acc"><label for="arch-hoja" style="margin:0">Hoja</label><select id="arch-hoja" style="width:auto">' + arch.hojas.map(function (n, i) { return '<option value="' + i + '"' + (i === arch.hoja ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('') + '</select></div>';
      s += '<div class="acc"><label class="check"><input type="checkbox" id="arch-enc"' + (arch.encabezado ? ' checked' : '') + '> La primera fila tiene los nombres de las columnas</label></div>';
      s += '<p class="sub">Revisa qué se hará con cada columna. La propuesta sale del nombre de la columna y de una muestra de hasta 300 filas.</p>';
      s += '<div class="tabla"><table><thead><tr><th>Columna</th><th>Ejemplos</th><th>Qué hacer</th><th>Por qué</th></tr></thead><tbody>' + a.columnas.map(function (c, i) {
        return '<tr><td>' + h(c.nombre) + '</td><td class="orig">' + h(c.ejemplos.join(' · ') || '—') + '</td><td>' + selectModo(i, arch.modos[i]) + '</td><td class="orig">' + h(c.motivo) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      s += '<div class="acc"><button class="b prim" id="arch-limpiar" type="button">Limpiar planilla</button></div>';
      if (arch.res) {
        var r = arch.res;
        s += '<div class="' + (r.total ? 'ok' : 'alerta-grande') + '" role="status">' + (r.total ? '<b>Se ocultaron ' + r.total + (r.total === 1 ? ' dato' : ' datos') + ' en ' + r.celdas + (r.celdas === 1 ? ' celda' : ' celdas') + ':</b> ' + h(P.resumenConteos(r.conteos)) + '.' : '<b>No se ocultó ningún dato.</b> Revisa las columnas de arriba.') + ' Los marcadores usan la misma llave que tus textos: la respuesta se repone en «Reponer».</div>';
        s += '<h3>Vista previa (primeras 8 filas)</h3>' + tablaVista(r.filas, 9);
        s += '<div class="acc"><label for="arch-destino" class="sr">Dónde lo vas a usar</label><select id="arch-destino" style="width:auto">' + P.DESTINOS.map(function (d) { return '<option' + (d === ses.destino ? ' selected' : '') + '>' + h(d) + '</option>'; }).join('') + '</select>';
        s += '<button class="b prim" id="arch-copiar" type="button">Copiar como texto</button><button class="b" id="arch-csv" type="button">Descargar CSV limpio</button><button class="b" id="arch-xlsx" type="button">Descargar Excel limpio</button></div>';
      }
    }
    s += '<h3>Reponer una planilla que vuelve del chat</h3><p class="sub">Si la IA te devuelve una planilla con marcadores (CSV o Excel), súbela aquí y descarga la versión con los datos reales. Usa la llave de esta sesión.</p>';
    s += '<div class="acc"><label class="b archivo">Subir planilla con marcadores<input type="file" id="arch-rep" accept=".csv,.tsv,.xlsx,.xls,.ods"></label></div>';
    $('#v-archivos').innerHTML = s;
  }
  function registrarArchivo() {
    if (arch.registrada || !arch.res) return;
    est.registro.push(P.entradaRegistro(hoy().slice(0, 16), ses.destino, arch.res.conteos, P.aCSV(arch.res.filas).length)); arch.registrada = true; guardar();
  }
  function nombreLimpio(ext) { return (arch.nombre.replace(/\.[^.]+$/, '') || 'planilla') + '-limpia.' + ext; }
  function descargarXLSX(filas, nombre) {
    xlsxListo().then(function (X) {
      var lib = X.utils.book_new(); X.utils.book_append_sheet(lib, X.utils.aoa_to_sheet(filas), 'Limpia');
      var datos = X.write(lib, { bookType: 'xlsx', type: 'array' });
      descargar(nombre, datos, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }).catch(function () { aviso('No se pudo preparar el Excel. Descarga el CSV.', true); });
  }
  function accionesArchivos(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'arch-ej') { reiniciarArchivo('planilla-de-ejemplo.csv', 'tabla'); usarFilas(P.leerCSV(P.ejemploTabla())); pintarArchivos(); aviso('Planilla de ejemplo cargada (datos inventados). Revisa las columnas y toca «Limpiar planilla».'); return; }
    if (b.id === 'arch-cerrar') { reiniciarArchivo('', ''); pintarArchivos(); return; }
    if (b.id === 'arch-a-limpiar') { ses.entrada = arch.texto; ses.res = null; ir('limpiar'); limpiarAhora(true); aviso('Texto de «' + arch.nombre + '» llevado a «Limpiar».'); return; }
    if (b.id === 'arch-limpiar') {
      arch.res = P.limpiarTabla(arch.filas, arch.modos, { ajustes: est.ajustes, diccionario: est.diccionario, mapa: mapa, encabezado: arch.encabezado });
      mapa = arch.res.mapa; guardarLlave(); arch.registrada = false; pintarArchivos(); return;
    }
    if (b.id === 'arch-copiar') { copiar(P.aCSV(arch.res.filas).replace(/^﻿/, ''), 'Planilla limpia copiada. Pégala en ' + ses.destino + ' y trae la respuesta a «Reponer».'); registrarArchivo(); return; }
    if (b.id === 'arch-csv') { descargar(nombreLimpio('csv'), P.aCSV(arch.res.filas), 'text/csv;charset=utf-8'); registrarArchivo(); return; }
    if (b.id === 'arch-xlsx') { descargarXLSX(arch.res.filas, nombreLimpio('xlsx')); registrarArchivo(); }
  }
  function cambiosArchivos(e) {
    var t = e.target;
    if (t.id === 'arch-in') { var a = t.files && t.files[0]; t.value = ''; if (a) abrirArchivo(a); return; }
    if (t.id === 'arch-rep') {
      var f = t.files && t.files[0]; t.value = ''; if (!f) return;
      if (!mapa.entradas.length) return aviso('No hay una llave en esta sesión: limpia primero o importa una llave en «Reponer».', true);
      var ext = extension(f.name), base = f.name.replace(/\.[^.]+$/, '') + '-con-datos.';
      var p = ext === 'csv' || ext === 'tsv' ? leerTexto(f).then(function (txt) { return { filas: P.leerCSV(txt), ext: 'csv' }; })
        : Promise.all([xlsxListo(), leerBinario(f)]).then(function (r) { var l = r[0].read(r[1], { type: 'array' }); return { filas: filasDeHoja(r[0], l, 0), ext: 'xlsx' }; });
      p.then(function (x) {
        var r = P.restaurarTabla(x.filas, mapa);
        if (x.ext === 'csv') descargar(base + 'csv', P.aCSV(r.filas), 'text/csv;charset=utf-8'); else descargarXLSX(r.filas, base + 'xlsx');
        aviso('Se repusieron ' + r.repuestos + (r.repuestos === 1 ? ' marcador' : ' marcadores') + '.' + (r.desconocidos.length ? ' Ojo: ' + r.desconocidos.join(', ') + ' no están en tu llave.' : ''), !!r.desconocidos.length);
      }).catch(function () { aviso('No se pudo leer la planilla.', true); });
      return;
    }
    if (t.id === 'arch-hoja') { arch.hoja = Number(t.value); usarFilas(filasDeHoja(window.XLSX, arch.libro, arch.hoja)); pintarArchivos(); return; }
    if (t.id === 'arch-enc') { arch.encabezado = t.checked; usarFilas(arch.filas); pintarArchivos(); return; }
    if (t.id === 'arch-destino') { ses.destino = t.value; return; }
    if (t.dataset.col) { arch.modos[Number(t.dataset.col)] = t.value; arch.res = null; }
  }

  // ---------- 3. Reponer ----------
  function pintarRestaurar() {
    var x = ses.rest, n = mapa.entradas.length, s = '';
    s += '<h2>3. Repón los datos en la respuesta</h2>';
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
    s += '<h2>4. Mis nombres: lo que siempre se oculta</h2>';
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
    s += '<h2>6. Registro de uso</h2>';
    s += '<p class="sub">Cada vez que copias un texto limpio queda anotado cuándo, para qué herramienta y cuántos datos de cada tipo se ocultaron. <b>Nunca se guarda el texto ni los datos.</b> Sirve para mostrar, dentro de la empresa o a un cliente, que los datos personales se cuidan al usar IA.</p>';
    s += '<div class="kpis"><div class="kpi"><b>' + r.limpiezas + '</b><span>textos limpiados este mes</span></div><div class="kpi"><b>' + r.datos + '</b><span>datos personales que no llegaron a un chat este mes</span></div><div class="kpi"><b>' + todo.limpiezas + '</b><span>textos limpiados en total</span></div><div class="kpi"><b>' + todo.datos + '</b><span>datos ocultados en total</span></div></div>';
    if (todo.limpiezas) {
      s += '<div class="pills">' + P.ORDEN_TIPOS.filter(function (t) { return todo.porTipo[t]; }).map(function (t) { return '<span class="pillt">' + h(P.TIPOS[t].nombre) + ' <b>' + todo.porTipo[t] + '</b></span>'; }).join('') + '</div>';
      s += '<div class="tabla"><table><thead><tr><th>Fecha y hora</th><th>Herramienta</th><th class="num">Caracteres</th><th class="num">Datos ocultados</th><th>Detalle</th></tr></thead><tbody>' + est.registro.slice().reverse().slice(0, 200).map(function (e) {
        return '<tr><td>' + h(e.fecha.replace('T', ' ')) + '</td><td>' + h(e.destino) + '</td><td class="num">' + e.caracteres + '</td><td class="num">' + e.total + '</td><td class="orig">' + (h(P.resumenConteos(e.conteos)) || 'sin datos personales reconocidos') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    } else s += '<p class="vacio">Aún no hay registros. Aparecerán cuando copies tu primer texto limpio.</p>';
    s += '<div class="acc"><button class="b" id="exp-reg" type="button"' + (todo.limpiezas ? '' : ' disabled') + '>Exportar registro (CSV)</button><button class="b" id="vaciar-reg" type="button"' + (todo.limpiezas ? '' : ' disabled') + '>Vaciar registro</button></div>';
    // Informe mensual
    var meses = {}; meses[mes] = true;
    est.registro.forEach(function (x) { meses[String(x.fecha).slice(0, 7)] = true; });
    est.equipo.formaciones.forEach(function (f) { meses[f.fecha.slice(0, 7)] = true; });
    var lista = Object.keys(meses).filter(function (m) { return /^\d{4}-\d{2}$/.test(m); }).sort().reverse();
    if (!pintarRegistro.mes || lista.indexOf(pintarRegistro.mes) < 0) pintarRegistro.mes = mes;
    s += '<h3>Informe mensual imprimible</h3><p class="sub">Junta en una hoja los datos protegidos del mes, las herramientas de IA del equipo, la formación y los pendientes. No incluye textos ni datos de clientes: solo cuentas. Sirve para una reunión interna o para responder a un cliente que pregunta cómo cuidas sus datos.</p>';
    s += '<div class="acc"><label for="inf-mes" style="margin:0">Mes</label><select id="inf-mes" style="width:auto">' + lista.map(function (m) { return '<option value="' + m + '"' + (m === pintarRegistro.mes ? ' selected' : '') + '>' + h(P.nombreMes(m)) + '</option>'; }).join('') + '</select>';
    s += '<button class="b prim" id="inf-imprimir" type="button">Imprimir o guardar en PDF</button><button class="b" id="inf-bajar" type="button">Descargar (.html)</button></div>';
    s += '<article class="informe" id="informe" tabindex="0" aria-label="Vista previa del informe">' + P.informeHTML(est, pintarRegistro.mes, hoy().slice(0, 10)) + '</article>';
    $('#v-registro').innerHTML = s;
  }
  function accionesRegistro(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'exp-reg') descargar('antes-de-pegar-registro.csv', P.exportarRegistroCSV(est.registro), 'text/csv;charset=utf-8');
    else if (b.id === 'vaciar-reg') { if (!confirm('Se borrará el registro de uso de este navegador. ¿Continuar?')) return; est.registro = []; guardar(); pintarRegistro(); }
    else if (b.id === 'inf-imprimir') imprimir('imprimiendo-informe');
    else if (b.id === 'inf-bajar') {
      var css = 'body{font-family:system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#13201c;line-height:1.5}table{border-collapse:collapse;width:100%;font-size:.9rem;margin:8px 0}th,td{border:1px solid #ccd3cc;padding:5px 8px;text-align:left}.num{text-align:right}.pie-inf{color:#4a5753;font-size:.85rem;margin-top:24px}';
      descargar('informe-ia-' + pintarRegistro.mes + '.html', '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Informe de uso responsable de IA · ' + h(P.nombreMes(pintarRegistro.mes)) + '</title><style>' + css + '</style></head><body>' + P.informeHTML(est, pintarRegistro.mes, hoy().slice(0, 10)) + '</body></html>', 'text/html;charset=utf-8');
    }
  }
  function imprimir(clase) { document.body.classList.add(clase); window.print(); setTimeout(function () { document.body.classList.remove(clase); }, 500); }

  // ---------- 5. Equipo e IA ----------
  var REF_ART4 = 'https://www.boe.es/doue/2026/1744/L00001-00041.pdf';
  function pintarEquipo() {
    var eq = est.equipo, hoyD = hoy().slice(0, 10), pend = P.pendientesEquipo(eq, hoyD), s = '';
    s += '<h2>5. Equipo e IA: qué herramientas se usan y quién está formado</h2>';
    s += '<p class="sub">Un inventario simple de las herramientas de IA que usa tu equipo (también las de cuentas personales), qué datos se permite llevarles, y quién recibió formación y cuándo. Todo queda en este navegador.</p>';
    s += '<p class="nota">En la Unión Europea, el artículo 4 del Reglamento de IA, en la redacción del <a href="' + REF_ART4 + '">Reglamento (UE) 2026/1744</a> (DOUE del 24-07-2026), pide a quienes usan sistemas de IA en su actividad «adoptar medidas para apoyar la promoción de la alfabetización en materia de IA» de su personal, sin exigir un nivel específico. Llevar un registro de las formaciones es una forma ordenada de mostrar esas medidas. No es asesoría legal.</p>';
    s += '<h3>Pendientes (' + pend.length + ')</h3>';
    s += pend.length ? '<ul class="pend">' + pend.map(function (p) { return '<li class="' + p.nivel + '"><span class="tag t-' + p.nivel + '">' + h(p.nivel) + '</span> ' + h(p.texto) + '</li>'; }).join('') + '</ul>' : '<p class="ok">Sin pendientes.</p>';
    // Herramientas
    s += '<h3>Herramientas de IA (' + eq.herramientas.length + ')</h3>';
    s += '<div class="grid"><div><label for="h-nombre">Herramienta</label><input id="h-nombre" placeholder="ChatGPT, Gemini, Copilot…"></div><div><label for="h-uso">Para qué se usa</label><input id="h-uso" placeholder="Responder correos"></div><div><label for="h-resp">Responsable</label><input id="h-resp"></div>';
    s += '<div><label for="h-plan">Plan o cuenta</label><select id="h-plan">' + opciones(P.PLANES, 'NOSE') + '</select></div><div><label for="h-entrena">¿Usa lo escrito para entrenar?</label><select id="h-entrena">' + opciones(P.ENTRENA, 'NOSE') + '</select></div><div><label for="h-datos">Qué datos se le pueden dar</label><select id="h-datos">' + opciones(P.DATOS_PERMITIDOS, 'LIMPIOS') + '</select></div></div>';
    s += '<div class="acc"><button class="b prim" id="h-agregar" type="button">Agregar herramienta</button><label class="b archivo">Cargar CSV<input type="file" id="h-csv" accept=".csv,.txt,text/csv"></label><button class="b" id="h-exp" type="button"' + (eq.herramientas.length ? '' : ' disabled') + '>Exportar (CSV)</button><button class="b" id="eq-ej" type="button">Cargar un equipo de ejemplo</button></div>';
    if (eq.herramientas.length) s += '<div class="tabla"><table><thead><tr><th>Herramienta</th><th>Uso y responsable</th><th>Plan</th><th>Entrena</th><th>Datos permitidos</th><th>Autorizada</th><th>Condiciones revisadas</th><th><span class="sr">Acción</span></th></tr></thead><tbody>' + eq.herramientas.map(function (x) {
      var r = P.riesgoHerramienta(x);
      return '<tr><td class="orig"><b>' + h(x.nombre) + '</b><br><span class="tag t-' + r.nivel + '" title="' + h(r.motivo) + '">riesgo ' + r.nivel + '</span></td><td class="orig">' + h(x.uso || '—') + '<br><small>' + h(x.responsable || 'sin responsable') + '</small></td>' +
        '<td><select data-h="' + h(x.id) + '" data-k="plan" aria-label="Plan de ' + h(x.nombre) + '">' + opciones(P.PLANES, x.plan) + '</select></td>' +
        '<td><select data-h="' + h(x.id) + '" data-k="entrena" aria-label="Si ' + h(x.nombre) + ' entrena con lo escrito">' + opciones(P.ENTRENA, x.entrena) + '</select></td>' +
        '<td><select data-h="' + h(x.id) + '" data-k="datos" aria-label="Datos permitidos en ' + h(x.nombre) + '">' + opciones(P.DATOS_PERMITIDOS, x.datos) + '</select></td>' +
        '<td><input type="checkbox" data-h="' + h(x.id) + '" data-k="autorizada"' + (x.autorizada ? ' checked' : '') + ' aria-label="' + h(x.nombre) + ' autorizada" style="width:auto;min-height:0"></td>' +
        '<td>' + (x.revisada ? h(x.revisada) : '—') + ' <button class="b chico" type="button" data-revisada="' + h(x.id) + '">Revisadas hoy</button></td>' +
        '<td><button class="b chico" type="button" data-quitah="' + h(x.id) + '" aria-label="Quitar ' + h(x.nombre) + '">Quitar</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    // Personas
    s += '<h3>Personas que usan IA (' + eq.personas.length + ')</h3>';
    s += '<div class="grid dos"><div><label for="pe-nombre">Nombre o identificador</label><input id="pe-nombre" placeholder="Ana (ventas)"></div><div><label for="pe-rol">Rol o área</label><input id="pe-rol" placeholder="Ventas"></div></div>';
    s += '<div class="acc"><button class="b" id="pe-agregar" type="button">Agregar persona</button></div>';
    if (eq.personas.length) s += '<div class="tabla"><table><thead><tr><th>Persona</th><th>Rol</th><th>Última formación</th><th><span class="sr">Acción</span></th></tr></thead><tbody>' + eq.personas.map(function (p) {
      var u = P.ultimaFormacion(eq, p.id);
      return '<tr><td class="orig">' + h(p.nombre) + '</td><td class="orig">' + h(p.rol || '—') + '</td><td>' + (u ? h(u) : '<span class="tag t-medio">sin formación</span>') + '</td><td><button class="b chico" type="button" data-quitape="' + h(p.id) + '" aria-label="Quitar ' + h(p.nombre) + '">Quitar</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    // Formación
    s += '<h3>Registro de formación (' + eq.formaciones.length + ')</h3>';
    if (!eq.personas.length) s += '<p class="vacio">Agrega primero a las personas del equipo.</p>';
    else {
      s += '<div class="grid"><div><label for="fo-fecha">Fecha</label><input id="fo-fecha" type="date" value="' + hoyD + '"></div><div><label for="fo-tema">Tema</label><input id="fo-tema" placeholder="Qué no se pega en un chat de IA"></div><div><label for="fo-horas">Horas</label><input id="fo-horas" type="number" min="0" step="0.5" value="1"></div></div>';
      s += '<fieldset class="asist"><legend>Asistentes</legend>' + eq.personas.map(function (p) { return '<label class="check"><input type="checkbox" data-asis="' + h(p.id) + '"> ' + h(p.nombre) + '</label>'; }).join('') + '</fieldset>';
      s += '<div class="acc"><button class="b prim" id="fo-agregar" type="button">Registrar formación</button><button class="b" id="fo-exp" type="button"' + (eq.formaciones.length ? '' : ' disabled') + '>Exportar formación (CSV)</button></div>';
    }
    if (eq.formaciones.length) {
      var nom = {}; eq.personas.forEach(function (p) { nom[p.id] = p.nombre; });
      s += '<div class="tabla"><table><thead><tr><th>Fecha</th><th>Tema</th><th class="num">Horas</th><th>Asistentes</th><th><span class="sr">Acción</span></th></tr></thead><tbody>' + eq.formaciones.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; }).map(function (f) {
        return '<tr><td>' + h(f.fecha) + '</td><td class="orig">' + h(f.tema) + '</td><td class="num">' + f.horas + '</td><td class="orig">' + h(f.asistentes.map(function (a) { return nom[a]; }).join(', ') || '—') + '</td><td><button class="b chico" type="button" data-quitafo="' + h(f.id) + '">Quitar</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    $('#v-equipo').innerHTML = s;
  }
  function accionesEquipo(e) {
    var b = e.target.closest('button'); if (!b) return;
    var eq = est.equipo;
    function val(id) { return $('#' + id).value; }
    if (b.id === 'h-agregar') {
      var x = P.herramientaIA({ nombre: val('h-nombre'), uso: val('h-uso'), responsable: val('h-resp'), plan: val('h-plan'), entrena: val('h-entrena'), datos: val('h-datos') });
      if (!x.nombre) return aviso('Escribe el nombre de la herramienta.', true);
      if (eq.herramientas.some(function (y) { return P.plegar(y.nombre) === P.plegar(x.nombre); })) return aviso('Esa herramienta ya está en el inventario.', true);
      eq.herramientas.push(x); guardar(); pintarEquipo(); $('#h-nombre').focus(); return aviso('«' + x.nombre + '» agregada.');
    }
    if (b.id === 'h-exp') return descargar('inventario-herramientas-ia.csv', P.exportarHerramientasCSV(eq), 'text/csv;charset=utf-8');
    if (b.id === 'eq-ej') {
      if ((eq.herramientas.length || eq.personas.length) && !confirm('Se reemplazará el inventario y la formación que tienes por un ejemplo. ¿Continuar?')) return;
      est.equipo = P.ejemploEquipo(); guardar(); pintarEquipo(); return aviso('Equipo de ejemplo cargado (datos inventados). Mira los pendientes.');
    }
    if (b.dataset.revisada) { eq.herramientas.forEach(function (y) { if (y.id === b.dataset.revisada) y.revisada = hoy().slice(0, 10); }); guardar(); return pintarEquipo(); }
    if (b.dataset.quitah) { eq.herramientas = eq.herramientas.filter(function (y) { return y.id !== b.dataset.quitah; }); guardar(); return pintarEquipo(); }
    if (b.id === 'pe-agregar') {
      var p = P.personaEquipo({ nombre: val('pe-nombre'), rol: val('pe-rol') });
      if (!p.nombre) return aviso('Escribe un nombre o un identificador.', true);
      eq.personas.push(p); guardar(); pintarEquipo(); $('#pe-nombre').focus(); return;
    }
    if (b.dataset.quitape) {
      if (!confirm('Se quitará a esta persona y sus asistencias a formaciones. ¿Continuar?')) return;
      eq.personas = eq.personas.filter(function (y) { return y.id !== b.dataset.quitape; });
      eq.formaciones.forEach(function (f) { f.asistentes = f.asistentes.filter(function (a) { return a !== b.dataset.quitape; }); });
      guardar(); return pintarEquipo();
    }
    if (b.id === 'fo-agregar') {
      var asis = Array.prototype.map.call(document.querySelectorAll('#v-equipo [data-asis]:checked') || [], function (c) { return c.dataset.asis; });
      var f = P.formacion({ fecha: val('fo-fecha'), tema: val('fo-tema'), horas: val('fo-horas'), asistentes: asis });
      if (!f.fecha || !f.tema) return aviso('Indica la fecha y el tema de la formación.', true);
      if (!f.asistentes.length) return aviso('Marca al menos una persona que asistió.', true);
      eq.formaciones.push(f); guardar(); pintarEquipo(); return aviso('Formación registrada para ' + f.asistentes.length + (f.asistentes.length === 1 ? ' persona.' : ' personas.'));
    }
    if (b.id === 'fo-exp') return descargar('registro-formacion-ia.csv', P.exportarFormacionCSV(eq), 'text/csv;charset=utf-8');
    if (b.dataset.quitafo) { eq.formaciones = eq.formaciones.filter(function (f) { return f.id !== b.dataset.quitafo; }); guardar(); pintarEquipo(); }
  }
  function cambiosEquipo(e) {
    var t = e.target;
    if (t.id === 'h-csv') return leerArchivo(t, function (txt) { var r = P.importarHerramientas(txt, est.equipo); guardar(); pintarEquipo(); aviso(r.agregadas + ' herramientas agregadas' + (r.repetidas ? ', ' + r.repetidas + ' ya estaban' : '') + '.', !r.agregadas); });
    if (!t.dataset.h) return;
    est.equipo.herramientas.forEach(function (y) { if (y.id === t.dataset.h) y[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value; });
    guardar(); pintarEquipo();
  }

  // ---------- 7. Política ----------
  function pintarPolitica() {
    var p = est.politica, s = '';
    if (!p.fecha) p.fecha = hoy().slice(0, 10);
    s += '<h2>7. Política de uso de IA para tu equipo</h2>';
    s += '<p class="sub">Una hoja simple que dice qué herramientas se usan, qué nunca se pega en ellas y quién responde. Completa cuatro datos y obtén un borrador para compartir con tu equipo. Es un punto de partida, no asesoría legal.</p>';
    s += '<div class="grid dos"><div><label for="p-negocio">Nombre del negocio</label><input id="p-negocio" data-p="negocio" value="' + h(p.negocio) + '"></div><div><label for="p-resp">Persona responsable</label><input id="p-resp" data-p="responsable" value="' + h(p.responsable) + '"></div>';
    s += '<div><label for="p-herr">Herramientas de IA autorizadas (separadas por coma)</label><input id="p-herr" data-p="herramientas" value="' + h(p.herramientas) + '" placeholder="ChatGPT, Claude, Gemini"></div><div><label for="p-fecha">Vigente desde</label><input id="p-fecha" type="date" data-p="fecha" value="' + h(p.fecha) + '"></div></div>';
    s += '<div class="acc"><label class="check"><input type="checkbox" data-p="cuentasEmpresa"' + (p.cuentasEmpresa ? ' checked' : '') + '> Se usan solo con cuentas de la empresa</label><label class="check"><input type="checkbox" data-p="revisa"' + (p.revisa ? ' checked' : '') + '> Una persona revisa todo antes de enviarlo</label></div>';
    s += '<pre class="hoja" id="hoja" tabindex="0" style="max-height:none">' + h(P.politica(p)) + '</pre>';
    if (est.equipo.herramientas.length) s += '<div class="acc"><button class="b chico" id="pol-inv" type="button">Usar las herramientas autorizadas del inventario</button></div>';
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
    else if (b.id === 'imprimir-pol') imprimir('imprimiendo');
    else if (b.id === 'pol-inv') {
      var aut = est.equipo.herramientas.filter(function (x) { return x.autorizada; }).map(function (x) { return x.nombre; });
      if (!aut.length) return aviso('No hay herramientas autorizadas en «Equipo e IA».', true);
      est.politica.herramientas = aut.join(', '); guardar(); pintarPolitica(); aviso('Herramientas tomadas del inventario.');
    }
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
    $('#v-registro').addEventListener('change', function (e) { if (e.target.id === 'inf-mes') { pintarRegistro.mes = e.target.value; pintarRegistro(); } });
    $('#v-archivos').addEventListener('click', accionesArchivos);
    $('#v-archivos').addEventListener('change', cambiosArchivos);
    $('#v-equipo').addEventListener('click', accionesEquipo);
    $('#v-equipo').addEventListener('change', cambiosEquipo);
    $('#v-equipo').addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; if (e.target.id === 'h-nombre' || e.target.id === 'h-uso' || e.target.id === 'h-resp') { e.preventDefault(); $('#h-agregar').click(); } else if (e.target.id === 'pe-nombre' || e.target.id === 'pe-rol') { e.preventDefault(); $('#pe-agregar').click(); } });
    $('#v-politica').addEventListener('click', accionesPolitica);
    $('#v-politica').addEventListener('input', cambiosPolitica);
    $('#v-politica').addEventListener('change', cambiosPolitica);
    $('#ejemplo').addEventListener('click', cargarEjemplo);
    $('#exp-json').addEventListener('click', function () { descargar('antes-de-pegar-respaldo-' + hoy().slice(0, 10) + '.json', P.respaldo(est, hoy().slice(0, 10)), 'application/json'); });
    $('#imp-json').addEventListener('change', function (e) {
      leerArchivo(e.target, function (txt) { var r = P.leerRespaldo(txt); if (!r.ok) return aviso(r.motivo, true); est = r.estado; guardar(); ses.res = null; pintar(); aviso('Respaldo importado: ' + est.diccionario.length + ' nombres, ' + est.registro.length + ' registros y ' + est.equipo.herramientas.length + ' herramientas de IA.'); });
    });
    $('#borrar').addEventListener('click', function () {
      if (!confirm('Se borrarán tu lista de nombres, tus ajustes, el registro, el inventario del equipo, la política y la llave de esta sesión. No se puede deshacer. ¿Continuar?')) return;
      est = estadoVacio(); mapa = P.mapaVacio(); reiniciarArchivo('', '');
      ses = { entrada: '', res: null, destino: 'ChatGPT', respuesta: '', rest: null, registrada: false };
      try { localStorage.removeItem(CLAVE); sessionStorage.removeItem(CLAVE_LLAVE); } catch (e) { /* nada */ }
      pintar(); aviso('Todo borrado.');
    });
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* sin conexión sin caché */ });
  }
  iniciar();
})();
