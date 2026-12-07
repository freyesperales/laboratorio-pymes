/* Foto a Medida · interfaz. Plataforma 013 del Laboratorio Pymes. */
(function () {
  'use strict';
  var F = window.FotoAMedida, h = F.htmlSeguro, R = F.REGLAS;
  var CLAVE = 'lab013';
  var VISTAS = [['catalogo', 'Catálogo'], ['informe', 'Informe'], ['arreglar', 'Arreglar fotos'], ['historial', 'Historial'], ['reglas', 'Qué pide Google']];
  var vista = 'catalogo';
  var est = F.estadoVacio();
  // Catálogo en curso: filas solo en memoria; productos y medidas se guardan como «último».
  var cat = { nombre: '', filas: null, cols: null, productos: [], plataforma: 'otro' };
  var med = {};
  var midiendo = null, filtro = 'problemas', limite = 60;
  var fotos = [], preparando = false, idFoto = 0;

  function $(s) { return document.querySelector(s); }
  function hoy() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function guardar() {
    try { localStorage.setItem(CLAVE, F.respaldo(est, hoy())); }
    catch (e) {
      // Si el catálogo es enorme, se guarda sin el último detalle
      try { var copia = Object.assign({}, est, { ultimo: null }); localStorage.setItem(CLAVE, F.respaldo(copia, hoy())); aviso('El catálogo es grande: se guardó el historial, pero no el detalle de la última revisión. Exporta el informe en CSV.', true); }
      catch (e2) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); }
    }
  }
  function aviso(t, mal) { var m = $('#msg'); m.className = mal ? 'err' : 'ok'; m.textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(function () { m.textContent = ''; m.className = ''; }, 7000); }
  function descargar(nombre, datos, tipo) {
    var b = datos instanceof Blob ? datos : new Blob([datos], { type: tipo }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function kb(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function dims(m) { return m && !m.error ? F.numero(m.ancho) + ' × ' + F.numero(m.alto) + ' px' : '—'; }
  function tagEstado(e) { return '<span class="tag t-' + F.ESTADOS[e].clase + '">' + h(F.ESTADOS[e].nombre) + '</span>'; }
  function tagGravedad(g) { return '<span class="tag t-' + F.GRAVEDAD[g].clase + '">' + h(F.GRAVEDAD[g].nombre) + '</span>'; }

  function pintarCuenta() {
    var d = F.diasHasta(R.fechaExigencia, hoy());
    $('#cuenta').textContent = d > 0 ? '⏳ Faltan ' + d + ' días' : d === 0 ? '⏳ Rige desde hoy' : '✓ Rige desde el 31-01-2027';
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
  function pintar() { ({ catalogo: pintarCatalogo, informe: pintarInforme, arreglar: pintarArreglar, historial: pintarHistorial, reglas: pintarReglas })[vista](); }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) ir(b.dataset.v); });
  $('#tabs').addEventListener('keydown', function (e) {
    var i = VISTAS.map(function (x) { return x[0]; }).indexOf(vista), n = VISTAS.length;
    if (e.key === 'ArrowRight') { ir(VISTAS[(i + 1) % n][0], true); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { ir(VISTAS[(i + n - 1) % n][0], true); e.preventDefault(); }
    else if (e.key === 'Home') { ir(VISTAS[0][0], true); e.preventDefault(); }
    else if (e.key === 'End') { ir(VISTAS[n - 1][0], true); e.preventDefault(); }
  });

  // ---------- 1. Catálogo ----------
  function cargarTexto(txt, nombre) {
    var filas = F.leerCSV(txt);
    if (filas.length < 2) { aviso('No encontré filas de productos. Revisa que el archivo tenga una fila de títulos y al menos un producto.', true); return false; }
    cat = { nombre: nombre || 'catálogo pegado', filas: filas, cols: F.detectarColumnas(filas[0]), productos: [], plataforma: 'otro' };
    cat.plataforma = cat.cols.plataforma;
    cat.productos = F.productosDesdeTabla(filas, cat.cols);
    med = {};
    if (cat.cols.imagen < 0 && cat.cols.adicionales < 0 && cat.cols.variante < 0) aviso('No encontré una columna de imágenes: elígela abajo.', true);
    return true;
  }
  function opcionesCol(sel) {
    return '<option value="-1">(ninguna)</option>' + cat.filas[0].map(function (c, i) { return '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + h(c || ('Columna ' + (i + 1))) + '</option>'; }).join('');
  }
  function totalImagenes() { var s = {}; cat.productos.forEach(function (p) { p.imagenes.forEach(function (im) { s[im.url] = 1; }); }); return Object.keys(s).length; }
  function pintarCatalogo() {
    var x = '<h2>1. Sube el archivo de productos de tu tienda</h2>' +
      '<p class="sub">Sirve la exportación de productos de <b>Shopify</b> (Productos → Exportar), de <b>WooCommerce</b> (Productos → Exportar), el feed de <b>Google Merchant Center</b> o de <b>Meta</b> en CSV o TSV, o tu propia planilla con una columna de enlaces a las fotos. Si tu planilla está en Excel, guárdala como CSV.</p>' +
      '<div class="acc"><label class="b prim archivo">Elegir archivo CSV o TSV<input type="file" id="cat-archivo" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"></label>' +
      '<button class="b" type="button" id="cat-ejemplo">Probar con un ejemplo</button></div>' +
      '<details class="regla"><summary>O pega el contenido</summary><label for="cat-texto">Contenido del archivo (con la fila de títulos)</label><textarea id="cat-texto" placeholder="id,title,image_link&#10;A1,Taza azul,https://mitienda.cl/fotos/taza.jpg"></textarea><div class="acc"><button class="b" type="button" id="cat-leer">Leer lo pegado</button></div></details>';
    if (cat.filas) {
      var c = cat.cols, n = totalImagenes();
      x += '<h3>Lo que encontré en «' + h(cat.nombre) + '»</h3>' +
        '<p>Origen: <b>' + h(F.PLATAFORMAS[cat.plataforma]) + '</b> · <b>' + F.numero(cat.productos.length) + '</b> productos · <b>' + F.numero(n) + '</b> fotos distintas.</p>' +
        '<p class="sub">Si alguna columna quedó mal, corrígela:</p><div class="grid">' +
        [['id', 'Identificador'], ['titulo', 'Nombre del producto'], ['imagen', 'Foto principal'], ['adicionales', 'Fotos adicionales (varias por celda)'], ['variante', 'Foto de variante']].map(function (k) {
          return '<div><label for="col-' + k[0] + '">' + k[1] + '</label><select id="col-' + k[0] + '" data-col="' + k[0] + '">' + opcionesCol(c[k[0]]) + '</select></div>';
        }).join('') + '</div>' +
        '<div class="acc"><button class="b prim" type="button" id="medir"' + (n ? '' : ' disabled') + '>Medir ' + F.numero(n) + ' fotos</button>' +
        (midiendo ? '<button class="b" type="button" id="parar">Detener</button>' : '') + '</div>' +
        '<div id="progreso">' + textoProgreso() + '</div>' +
        '<p class="nota">Tu navegador abre cada foto desde tu tienda, igual que un cliente. Con miles de fotos puede tardar unos minutos: deja la pestaña abierta.</p>';
    }
    $('#v-catalogo').innerHTML = x;
  }
  function textoProgreso() {
    if (!midiendo) return '';
    var pct = midiendo.total ? Math.round(100 * midiendo.hechas / midiendo.total) : 0;
    return '<p role="status">Midiendo: ' + F.numero(midiendo.hechas) + ' de ' + F.numero(midiendo.total) + ' fotos…</p><div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>';
  }
  $('#v-catalogo').addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'cat-archivo') {
      var a = t.files && t.files[0]; if (!a) return;
      var r = new FileReader();
      r.onload = function () { if (cargarTexto(String(r.result), a.name)) { aviso('Catálogo leído: ' + cat.productos.length + ' productos.'); pintarCatalogo(); } t.value = ''; };
      r.onerror = function () { aviso('No se pudo leer el archivo.', true); };
      r.readAsText(a);
    } else if (t.dataset.col) {
      cat.cols[t.dataset.col] = Number(t.value);
      cat.productos = F.productosDesdeTabla(cat.filas, cat.cols); med = {};
      pintarCatalogo();
    }
  });
  $('#v-catalogo').addEventListener('click', function (e) {
    var id = e.target.id;
    if (id === 'cat-ejemplo') cargarEjemplo();
    else if (id === 'cat-leer') { if (cargarTexto($('#cat-texto').value, 'catálogo pegado')) { aviso('Catálogo leído: ' + cat.productos.length + ' productos.'); pintarCatalogo(); } }
    else if (id === 'medir') medirTodo();
    else if (id === 'parar' && midiendo) { midiendo.parar = true; }
  });

  function baseDemo() { return location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, ''); }
  function cargarEjemplo() {
    cargarTexto(F.ejemploCSV(baseDemo()), 'ejemplo-shopify.csv');
    ir('catalogo');
    aviso('Ejemplo cargado: una tienda inventada con 7 productos. Midiendo sus fotos…');
    medirTodo();
  }

  // Medición: el navegador abre la foto como <img>; si es del mismo sitio, además se analiza el encuadre.
  function analizarImagen(img) {
    try {
      var lado = 400, k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      var w = Math.max(1, Math.round(img.naturalWidth * k)), hh = Math.max(1, Math.round(img.naturalHeight * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, hh);
      var a = F.analizarPixeles(cx.getImageData(0, 0, w, hh).data, w, hh);
      if (a.caja) a.caja = { x: a.caja.x / k, y: a.caja.y / k, ancho: a.caja.ancho / k, alto: a.caja.alto / k };
      return a;
    } catch (e) { return null; } // foto de otro sitio: el navegador no deja leer sus píxeles
  }
  function medirUrl(url) {
    return new Promise(function (ok) {
      var img = new Image(), listo = false;
      var fin = function (r) { if (!listo) { listo = true; clearTimeout(tm); ok(r); } };
      var tm = setTimeout(function () { img.src = ''; fin({ error: 'tardó más de 20 segundos' }); }, 20000);
      img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
      img.onload = function () { fin({ ancho: img.naturalWidth, alto: img.naturalHeight, analisis: analizarImagen(img) }); };
      img.onerror = function () { fin({ error: /^http:/i.test(url) && location.protocol === 'https:' ? 'el navegador bloqueó la dirección http://' : 'no se pudo abrir' }); };
      img.src = /^(https?:)?\/\//i.test(url) || /^data:|^blob:/.test(url) ? url : encodeURI(url);
    });
  }
  function medirTodo() {
    if (midiendo) return;
    var urls = {}; cat.productos.forEach(function (p) { p.imagenes.forEach(function (im) { if (!med[im.url]) urls[im.url] = 1; }); });
    var lista = Object.keys(urls);
    midiendo = { total: lista.length, hechas: 0, parar: false };
    if (vista === 'catalogo') pintarCatalogo();
    var i = 0, activos = 0, PAR = 6;
    return new Promise(function (resolver) {
      function siguiente() {
        if (midiendo.parar && activos === 0) return terminar(true);
        if (i >= lista.length && activos === 0) return terminar(false);
        while (!midiendo.parar && activos < PAR && i < lista.length) {
          var u = lista[i++]; activos++;
          (function (u) {
            medirUrl(u).then(function (m) {
              med[u] = m; activos--; midiendo.hechas++;
              var p = $('#progreso'); if (p) p.innerHTML = textoProgreso();
              siguiente();
            });
          })(u);
        }
        if (midiendo.parar && activos === 0) terminar(true);
      }
      function terminar(parado) {
        if (!midiendo) return;
        midiendo = null;
        var inf = F.informe(cat.productos, med);
        est.historial.push(F.entradaHistorial(cat.nombre, cat.plataforma, inf, hoy()));
        if (est.historial.length > 200) est.historial = est.historial.slice(-200);
        est.ultimo = { nombre: cat.nombre, plataforma: cat.plataforma, productos: cat.productos, medidas: med };
        guardar();
        aviso(parado ? 'Medición detenida: el informe muestra lo medido hasta ahora.' : 'Listo: ' + inf.kpis.medidas + ' fotos medidas. ' + (inf.kpis.enRiesgo ? inf.kpis.enRiesgo + ' productos se quedarían sin foto principal.' : 'Ningún producto se queda sin foto principal.'));
        filtro = inf.kpis.enRiesgo || inf.kpis.porGravedad.adicional || inf.kpis.porGravedad.aviso ? 'problemas' : 'todos';
        ir('informe');
        resolver();
      }
      siguiente();
    });
  }

  // ---------- 2. Informe ----------
  var FILTROS = [['problemas', 'Con problemas'], ['principal', 'Principal se ocultará'], ['adicional', 'Adicional se ocultará'], ['aviso', 'Con avisos'], ['ok', 'Todo bien'], ['todos', 'Todos']];
  function pasaFiltro(r) {
    if (filtro === 'todos') return true;
    if (filtro === 'problemas') return r.gravedad !== 'ok';
    if (filtro === 'principal') return r.gravedad === 'principal' || r.gravedad === 'sin-principal';
    return r.gravedad === filtro;
  }
  function notaEncuadre(m) {
    if (!m || !m.analisis) return '';
    var a = m.analisis, t = F.ENCUADRE[a.encuadre];
    if (a.encuadre === 'sin-estimar') return '';
    return '<p class="nota">' + (a.ocupacion != null ? 'Encuadre: ' + Math.round(a.ocupacion * 100) + ' %. ' : '') + h(t) + '</p>';
  }
  function pintarInforme() {
    var el = $('#v-informe');
    if (!cat.productos.length) { el.innerHTML = '<h2>2. Informe</h2><p class="vacio">Todavía no has medido un catálogo.</p><div class="acc"><button class="b prim" type="button" data-ir="catalogo">Subir mi catálogo</button><button class="b" type="button" data-accion="ejemplo">Probar con un ejemplo</button></div>'; return; }
    var inf = F.informe(cat.productos, med), k = inf.kpis, d = F.diasHasta(R.fechaExigencia, hoy());
    var lista = inf.productos.filter(pasaFiltro);
    var x = '<h2>2. Informe de «' + h(cat.nombre) + '»</h2>' +
      '<p class="sub">' + (d > 0 ? 'Faltan <b>' + d + ' días</b> para el 31-01-2027. ' : '') + 'Una foto «se ocultará» si su lado menor mide menos de 500 px. «Pasa justo» = cumple el mínimo pero está bajo los 1500 × 1500 px que Google recomienda.</p>' +
      '<div class="kpis">' +
      '<div class="kpi"><b>' + F.numero(k.enRiesgo) + '</b><span>productos sin foto principal visible (de ' + F.numero(k.productos) + ')</span></div>' +
      '<div class="kpi"><b>' + F.numero(k.porEstado.oculta) + '</b><span>fotos se ocultarán</span></div>' +
      '<div class="kpi"><b>' + F.numero(k.porEstado.error) + '</b><span>fotos no se pudieron abrir</span></div>' +
      '<div class="kpi"><b>' + k.pctListos + ' %</b><span>productos listos (' + F.numero(k.porEstado.justa) + ' fotos pasan justo)</span></div></div>' +
      '<div class="barra" aria-hidden="true"><i style="width:' + k.pctListos + '%"></i></div>' +
      (k.porEstado.pendiente ? '<p class="err">Quedan ' + F.numero(k.porEstado.pendiente) + ' fotos sin medir. <button class="b chico" type="button" data-accion="medir">Medirlas</button></p>' : '') +
      '<div class="filtros" role="group" aria-label="Filtrar productos">' + FILTROS.map(function (f) { return '<button type="button" data-filtro="' + f[0] + '" aria-pressed="' + (f[0] === filtro) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="acc"><button class="b" type="button" data-accion="csv">Descargar informe (CSV)</button><button class="b" type="button" data-accion="imprimir">Imprimir</button><button class="b" type="button" data-ir="arreglar">Arreglar fotos</button></div>';
    if (!lista.length) x += '<p class="vacio">No hay productos con este filtro.</p>';
    lista.slice(0, limite).forEach(function (r) {
      x += '<div class="item ' + F.GRAVEDAD[r.gravedad].clase + '"><div class="fila"><span><b>' + h(r.titulo || r.id) + '</b> <span class="url">' + h(r.id) + '</span></span>' + tagGravedad(r.gravedad) + '</div>';
      if (!r.imagenes.length) x += '<p class="nota">No tiene ninguna foto en el archivo: sin foto principal, el producto no se publica en Google.</p>';
      r.avisos.forEach(function (a) { x += '<p class="nota">⚠ ' + h(F.AVISOS_URL[a]) + '</p>'; });
      r.imagenes.forEach(function (im) {
        var src = im.medida && !im.medida.error ? im.url : '';
        x += '<div class="img-fila">' + (src ? '<img class="mini" loading="lazy" alt="" referrerpolicy="no-referrer" src="' + h(src) + '">' : '<span class="mini" aria-hidden="true"></span>') +
          '<div class="datos"><div><b>' + h(F.ROLES[im.rol]) + '</b> · ' + dims(im.medida) + ' ' + tagEstado(im.estado) + '</div>' +
          '<div class="url">' + h(im.url) + '</div>' +
          (im.estado !== 'ok' ? '<p class="nota">' + h((im.medida && im.medida.error ? 'Motivo: ' + im.medida.error + '. ' : '') + F.queHacer(im.estado, im.medida)) + '</p>' : '') +
          im.avisos.map(function (a) { return '<p class="nota">⚠ ' + h(F.AVISOS_URL[a]) + '</p>'; }).join('') + notaEncuadre(im.medida) + '</div></div>';
      });
      x += '</div>';
    });
    if (lista.length > limite) x += '<div class="mas"><button class="b" type="button" data-accion="mas">Ver ' + Math.min(60, lista.length - limite) + ' más (de ' + F.numero(lista.length - limite) + ')</button></div>';
    el.innerHTML = x;
  }
  $('#v-informe').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.filtro) { filtro = b.dataset.filtro; limite = 60; pintarInforme(); }
    else if (b.dataset.ir) ir(b.dataset.ir);
    else if (b.dataset.accion === 'csv') descargar('foto-a-medida-informe-' + hoy() + '.csv', F.exportarInformeCSV(F.informe(cat.productos, med)), 'text/csv;charset=utf-8');
    else if (b.dataset.accion === 'imprimir') window.print();
    else if (b.dataset.accion === 'mas') { limite += 60; pintarInforme(); }
    else if (b.dataset.accion === 'medir') { ir('catalogo'); medirTodo(); }
    else if (b.dataset.accion === 'ejemplo') cargarEjemplo();
  });

  // ---------- 3. Arreglar fotos ----------
  function claseFoto(f) {
    if (f.error) return 'pend';
    var e = F.clasificar(f);
    if (e === 'oculta') return 'pend';
    if (e === 'justa' || e === 'excede' || (f.analisis && /chico|justo|monocromo/.test(f.analisis.encuadre))) return 'revisar';
    return 'alta';
  }
  function necesita(f) { return !f.error && claseFoto(f) !== 'alta'; }
  function pintarArreglar() {
    var a = est.ajustes, emp = F.emparejar(cat.productos, fotos.map(function (f) { return f.nombre; }));
    var x = '<h2>3. Arreglar fotos</h2>' +
      '<p class="sub">Arrastra aquí las fotos de tus productos (o una carpeta completa). Foto a Medida mide cada una, revisa si el producto ocupa entre el 75 % y el 90 % de la imagen, y las deja a la medida en JPEG. <b>No se suben a ningún lado.</b></p>' +
      '<div class="zona" id="zona"><p><b>Suelta tus fotos aquí</b></p><div class="acc" style="justify-content:center"><label class="b prim archivo">Elegir fotos<input type="file" id="f-fotos" accept="image/*" multiple></label><label class="b archivo">Elegir una carpeta<input type="file" id="f-carpeta" webkitdirectory multiple></label></div><p class="nota">JPEG, PNG, WebP, GIF o BMP. Si tu catálogo está cargado, cada foto se une con su producto por el nombre del archivo.</p></div>' +
      '<div class="grid" style="margin-top:12px">' +
      '<div><label for="a-obj">Tamaño de destino</label><select id="a-obj">' + [[500, '500 px (el mínimo)'], [1000, '1000 px'], [1500, '1500 px (lo que recomienda Google)'], [2000, '2000 px']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === a.objetivo ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="a-modo">Cómo ajustar</label><select id="a-modo"><option value="escalar"' + (a.modo === 'escalar' ? ' selected' : '') + '>Mantener la foto y escalar el lado menor</option><option value="cuadrado"' + (a.modo === 'cuadrado' ? ' selected' : '') + '>Encuadrar: cuadrado con el producto al 85 %</option></select></div>' +
      '<div><label for="a-cal">Calidad JPEG</label><select id="a-cal">' + [[0.8, 'Liviana (80 %)'], [0.9, 'Equilibrada (90 %)'], [0.95, 'Alta (95 %)']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === a.calidad ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
      '<p class="nota">«Encuadrar» usa el color del borde de tu foto para completar el cuadrado, así no quedan franjas de otro color. Funciona mejor con fondo liso; en fotos de ambiente solo completa el cuadrado.</p>';
    if (fotos.length) {
      var listas = fotos.filter(function (f) { return f.salida; }).length, pend = fotos.filter(necesita).length;
      x += '<div class="acc"><button class="b prim" type="button" id="preparar"' + (preparando ? ' disabled' : '') + '>' + (preparando ? 'Preparando…' : 'Preparar ' + (est.ajustes.soloNecesarias === false ? fotos.filter(function (f) { return !f.error; }).length : pend) + ' fotos') + '</button>' +
        '<label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="solo-nec" style="width:auto;min-height:0"' + (est.ajustes.soloNecesarias === false ? '' : ' checked') + '> Solo las que lo necesitan (' + pend + ' de ' + fotos.length + ')</label>' +
        (listas ? '<button class="b" type="button" id="zip">Descargar ' + listas + ' en ZIP</button>' : '') +
        '<button class="b" type="button" id="limpiar-fotos">Quitar las fotos</button></div><div class="fotos">';
      fotos.forEach(function (f) {
        var est2 = f.error ? 'error' : F.clasificar(f), e = emp[f.nombre] || [];
        x += '<div class="foto ' + claseFoto(f) + '"><img class="mini" alt="" src="' + h(f.vista) + '"><div class="datos"><b>' + h(f.nombre) + '</b><div>' + (f.error ? h(f.error) : F.numero(f.ancho) + ' × ' + F.numero(f.alto) + ' px · ' + kb(f.bytes)) + ' ' + tagEstado(est2) + '</div>' +
          (f.analisis ? '<p class="nota">' + (f.analisis.ocupacion != null ? 'Encuadre ' + Math.round(f.analisis.ocupacion * 100) + ' %: ' : '') + h(F.ENCUADRE[f.analisis.encuadre]) + '</p>' : '') +
          (e.length ? '<p class="nota">Producto: ' + h(e.map(function (p) { return (p.titulo || p.id) + ' (' + F.ROLES[p.rol].toLowerCase() + ')'; }).join(', ')) + '</p>' : '') +
          (f.salida ? '<p class="nota">✓ Lista: <b>' + h(f.salida.nombre) + '</b>, ' + F.numero(f.salida.ancho) + ' × ' + F.numero(f.salida.alto) + ' px, ' + kb(f.salida.blob.size) + (f.salida.ampliada ? ' · se agrandó: revisa que no se vea borrosa' : '') + ' <button class="b chico" type="button" data-bajar="' + f.id + '">Descargar</button> <a class="b chico" href="' + h(f.salida.vista) + '" target="_blank" rel="noopener">Ver</a></p>' : '') +
          '</div></div>';
      });
      x += '</div>';
    }
    $('#v-arreglar').innerHTML = x;
    var z = $('#zona');
    z.addEventListener('dragover', function (e) { e.preventDefault(); z.classList.add('encima'); });
    z.addEventListener('dragleave', function () { z.classList.remove('encima'); });
    z.addEventListener('drop', function (e) { e.preventDefault(); z.classList.remove('encima'); agregarFotos(e.dataTransfer.files); });
  }
  function cargarImagen(src) {
    return new Promise(function (ok, mal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { mal(new Error('No se pudo abrir la imagen')); }; i.src = src; });
  }
  function agregarFotos(lista) {
    var arr = Array.prototype.filter.call(lista || [], function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(f.name); });
    if (!arr.length) { aviso('No encontré imágenes en lo que elegiste.', true); return; }
    if (fotos.length + arr.length > 500) { aviso('Hasta 500 fotos a la vez: procesa el resto en otra tanda.', true); arr = arr.slice(0, Math.max(0, 500 - fotos.length)); }
    var pend = arr.length;
    arr.forEach(function (file) {
      var f = { id: ++idFoto, file: file, nombre: file.name, bytes: file.size, vista: URL.createObjectURL(file) };
      fotos.push(f);
      cargarImagen(f.vista).then(function (img) {
        f.ancho = img.naturalWidth; f.alto = img.naturalHeight; f.analisis = analizarImagen(img);
      }, function () { f.error = 'No se pudo abrir (formato no compatible con este navegador)'; }).then(function () {
        if (--pend === 0) { aviso(arr.length + ' fotos medidas.'); if (vista === 'arreglar') pintarArreglar(); }
      });
    });
    pintarArreglar();
  }
  function aBlob(cv, calidad) { return new Promise(function (ok) { cv.toBlob(function (b) { ok(b); }, 'image/jpeg', calidad); }); }
  function prepararUna(f, usados) {
    var a = est.ajustes;
    return cargarImagen(f.vista).then(function (img) {
      var w = img.naturalWidth, hh = img.naturalHeight, t = F.tamanoDestino(w, hh, a.objetivo, a.modo);
      var cv = document.createElement('canvas'); cv.width = t.ancho; cv.height = t.alto;
      var cx = cv.getContext('2d'); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      var fondo = f.analisis && f.analisis.fondo ? f.analisis.fondo : [255, 255, 255];
      cx.fillStyle = 'rgb(' + fondo.join(',') + ')'; cx.fillRect(0, 0, t.ancho, t.alto);
      var ampliada = t.ampliada;
      if (a.modo === 'cuadrado') {
        var rc = F.recorteCuadrado(f.analisis && f.analisis.caja, w, hh), k = t.ancho / rc.lado;
        cx.drawImage(img, -rc.x * k, -rc.y * k, w * k, hh * k);
        ampliada = k > 1.001;
      } else cx.drawImage(img, 0, 0, t.ancho, t.alto);
      return aBlob(cv, a.calidad).then(function (b) {
        if (f.salida) URL.revokeObjectURL(f.salida.vista);
        f.salida = { blob: b, nombre: F.nombreSalida(f.nombre, usados), ancho: t.ancho, alto: t.alto, ampliada: ampliada, vista: URL.createObjectURL(b) };
      });
    });
  }
  function prepararTodas() {
    if (preparando) return;
    var solo = $('#solo-nec') ? $('#solo-nec').checked : true;
    var lista = fotos.filter(function (f) { return !f.error && (!solo || necesita(f)); });
    if (!lista.length) { aviso('Ninguna foto lo necesita: todas cumplen y están bien encuadradas. Desmarca «Solo las que lo necesitan» para prepararlas igual.'); return; }
    preparando = true; pintarArreglar();
    var usados = {}, i = 0;
    fotos.forEach(function (f) { if (f.salida && lista.indexOf(f) < 0) usados[f.salida.nombre] = true; });
    function sig() {
      if (i >= lista.length) { preparando = false; aviso(lista.length + ' fotos listas. Descárgalas en un ZIP.'); pintarArreglar(); return; }
      prepararUna(lista[i++], usados).catch(function () { lista[i - 1].error = 'No se pudo procesar'; }).then(sig);
    }
    sig();
  }
  function descargarZip() {
    var listas = fotos.filter(function (f) { return f.salida; });
    Promise.all(listas.map(function (f) { return f.salida.blob.arrayBuffer().then(function (b) { return { nombre: f.salida.nombre, datos: new Uint8Array(b) }; }); }))
      .then(function (arch) { descargar('fotos-a-medida-' + hoy() + '.zip', new Blob([F.crearZip(arch, new Date())], { type: 'application/zip' })); });
  }
  $('#v-arreglar').addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'f-fotos' || t.id === 'f-carpeta') { agregarFotos(t.files); t.value = ''; }
    else if (t.id === 'a-obj') { est.ajustes.objetivo = Number(t.value); guardar(); }
    else if (t.id === 'a-modo') { est.ajustes.modo = t.value; guardar(); }
    else if (t.id === 'a-cal') { est.ajustes.calidad = Number(t.value); guardar(); }
    else if (t.id === 'solo-nec') { est.ajustes.soloNecesarias = t.checked; pintarArreglar(); }
  });
  $('#v-arreglar').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'preparar') prepararTodas();
    else if (b.id === 'zip') descargarZip();
    else if (b.id === 'limpiar-fotos') { fotos.forEach(function (f) { URL.revokeObjectURL(f.vista); if (f.salida) URL.revokeObjectURL(f.salida.vista); }); fotos = []; pintarArreglar(); }
    else if (b.dataset.bajar) { var f = fotos.filter(function (x) { return String(x.id) === b.dataset.bajar; })[0]; if (f && f.salida) descargar(f.salida.nombre, f.salida.blob); }
  });

  // ---------- 4. Historial ----------
  function flecha(v, menosEsMejor) {
    if (!v) return '<span>=</span>';
    var bueno = menosEsMejor ? v < 0 : v > 0;
    return '<span class="' + (bueno ? 'flecha-baja' : 'flecha-sube') + '">' + (v > 0 ? '+' : '') + v + '</span>';
  }
  function pintarHistorial() {
    var hs = est.historial, x = '<h2>4. Historial de revisiones</h2><p class="sub">Cada vez que mides un catálogo queda una fila. Vuelve a exportar tu catálogo después de cambiar fotos y mídelo otra vez para ver el avance.</p>';
    if (!hs.length) { $('#v-historial').innerHTML = x + '<p class="vacio">Aún no hay revisiones.</p>'; return; }
    var ult = hs[hs.length - 1], ant = hs.length > 1 ? hs[hs.length - 2] : null, c = F.comparar(ant, ult);
    if (c) x += '<p class="ok">Contra la revisión anterior: productos sin foto principal visible ' + flecha(c.enRiesgo, true) + ', fotos que se ocultarán ' + flecha(c.ocultas, true) + ', productos listos ' + flecha(c.pctListos, false) + ' puntos.</p>';
    x += '<div class="tabla"><table><thead><tr><th>Fecha</th><th>Archivo</th><th class="num">Productos</th><th class="num">Sin principal visible</th><th class="num">Fotos que se ocultarán</th><th class="num">No abren</th><th class="num">Listos</th><th><span class="saltar">Acciones</span></th></tr></thead><tbody>' +
      hs.slice().reverse().map(function (e, j) {
        var i = hs.length - 1 - j;
        return '<tr><td>' + h(e.fecha) + '</td><td>' + h(e.archivo) + '</td><td class="num">' + F.numero(e.productos) + '</td><td class="num">' + F.numero(e.enRiesgo) + '</td><td class="num">' + F.numero(e.ocultas) + '</td><td class="num">' + F.numero(e.errores) + '</td><td class="num">' + e.pctListos + ' %</td><td><button class="b chico" type="button" data-quitar="' + i + '" aria-label="Quitar la revisión del ' + h(e.fecha) + '">Quitar</button></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="acc"><button class="b" type="button" id="h-csv">Descargar historial (CSV)</button></div>';
    $('#v-historial').innerHTML = x;
  }
  $('#v-historial').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'h-csv') descargar('foto-a-medida-historial-' + hoy() + '.csv', F.exportarHistorialCSV(est.historial), 'text/csv;charset=utf-8');
    else if (b.dataset.quitar) { est.historial.splice(Number(b.dataset.quitar), 1); guardar(); pintarHistorial(); }
  });

  // ---------- 5. Reglas ----------
  function pintarReglas() {
    $('#v-reglas').innerHTML = '<h2>5. Qué pide Google</h2><p class="sub">Resumen de la ayuda oficial de Merchant Center, consultada el 07-12-2026. Si algo cambia, manda lo que diga Google.</p><ul class="reglas">' +
      '<li><b>Desde el 31-01-2027</b>, la foto principal (<code>image_link</code>) y las adicionales (<code>additional_image_link</code>) deben medir <b>al menos 500 × 500 px</b>, en todas las categorías. Desde abril de 2026, Merchant Center ya marca las que no llegan con el aviso «La imagen es demasiado pequeña para el próximo cambio». <a href="' + F.FUENTES.exigencia + '">Ver anuncio</a></li>' +
      '<li>Google dice que <b>optimizará algunas</b> imágenes de menos de 500 × 500 y las marcará en «Requiere atención». Las adicionales que no cumplan <b>no se mostrarán</b>. <a href="' + F.FUENTES.adicionales + '">Ver ayuda</a></li>' +
      '<li>Recomienda <b>1500 × 1500 px o más</b>. Máximo 64 megapíxeles y 16 MB por archivo. <a href="' + F.FUENTES.imagen + '">Ver especificación</a></li>' +
      '<li>Formatos: JPEG, WebP, PNG, GIF, BMP y TIFF, con la extensión que corresponde al formato real.</li>' +
      '<li>El producto debe ocupar <b>entre el 75 % y el 90 %</b> de la imagen. Sin texto promocional, marcas de agua, logotipos añadidos ni bordes, y nada de cuadrados de un solo color como imagen.</li>' +
      '<li>La dirección empieza con <code>http</code> o <code>https</code>, usa solo caracteres ASCII (espacios y tildes codificados) y no pasa de 2.000 caracteres.</li>' +
      '<li>Hasta <b>10 fotos adicionales</b> por producto.</li></ul>' +
      '<h3>Lo que Foto a Medida no hace</h3><ul class="reglas"><li>No revisa texto promocional, marcas de agua ni logotipos dentro de la foto: eso sigue siendo tu revisión.</li><li>El encuadre se estima solo en fotos con fondo liso; en fotos de ambiente no se puede medir.</li><li>Agrandar una foto chica la hace pasar el mínimo, pero no le agrega detalle. Si tienes el original o puedes volver a sacarla, es mejor.</li><li>Los requisitos de Meta (catálogos de Facebook e Instagram) no se pudieron verificar en su página oficial al 07-12-2026, así que esta herramienta no los aplica.</li></ul>';
  }

  // ---------- Respaldo ----------
  $('#ejemplo').addEventListener('click', cargarEjemplo);
  $('#exp-json').addEventListener('click', function () { descargar('foto-a-medida-respaldo-' + hoy() + '.json', F.respaldo(est, hoy()), 'application/json'); });
  $('#imp-json').addEventListener('change', function (e) {
    var t = e.target, a = t.files && t.files[0]; if (!a) return;
    var r = new FileReader();
    r.onload = function () {
      try { est = F.leerRespaldo(String(r.result)); restaurarUltimo(); guardar(); aviso('Respaldo importado: ' + est.historial.length + ' revisiones.'); pintar(); }
      catch (err) { aviso(err.message, true); }
      t.value = '';
    };
    r.readAsText(a);
  });
  $('#borrar').addEventListener('click', function () {
    if (!confirm('¿Borrar el historial, la última revisión y tus ajustes de este navegador? No se puede deshacer.')) return;
    est = F.estadoVacio(); cat = { nombre: '', filas: null, cols: null, productos: [], plataforma: 'otro' }; med = {};
    try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    aviso('Listo: se borró todo.'); ir('catalogo');
  });
  function restaurarUltimo() {
    if (est.ultimo) { cat = { nombre: est.ultimo.nombre, filas: null, cols: null, productos: est.ultimo.productos, plataforma: est.ultimo.plataforma }; med = est.ultimo.medidas || {}; }
  }

  // ---------- Arranque ----------
  try { var g = localStorage.getItem(CLAVE); if (g) { est = F.leerRespaldo(g); restaurarUltimo(); } } catch (e) { aviso('No se pudo leer lo guardado: se empieza de cero.', true); }
  pintarCuenta();
  ir(cat.productos.length ? 'informe' : 'catalogo');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* sin conexión no disponible */ });
})();
