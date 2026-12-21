/* Conteo al Cierre · interfaz. Plataforma 016 del Laboratorio Pymes. */
(function () {
  'use strict';
  var C = window.ConteoAlCierre, h = C.htmlSeguro;
  var CLAVE = 'lab016';
  var VISTAS = [['contar', 'Contar'], ['diferencias', 'Diferencias'], ['productos', 'Productos'], ['importar', 'Importar stock'], ['cierre', 'Cierre y acta'], ['guia', 'Cómo hacer el inventario']];
  var vista = 'contar', est = C.estadoVacio(C.hoyISO()), filtro = 'dif', busca = '', ultima = null;
  var pref = { ubicacion: '', persona: '' }, cam = { stream: null, det: null, activo: false, ultimo: '', t: 0 };

  function $(s) { return document.querySelector(s); }
  function hoy() { return C.hoyISO(); }
  function D(n) { return C.dinero(n, est.negocio.pais); }
  function guardar() {
    try { localStorage.setItem(CLAVE, C.respaldo(est, hoy())); localStorage.setItem(CLAVE + '-pref', JSON.stringify(pref)); }
    catch (e) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); }
  }
  function cargar() {
    try { var t = localStorage.getItem(CLAVE); if (t) est = C.leerRespaldo(t); var p = localStorage.getItem(CLAVE + '-pref'); if (p) pref = Object.assign(pref, JSON.parse(p)); }
    catch (e) { aviso('No se pudieron leer los datos guardados: ' + e.message, true); }
  }
  function aviso(t, mal) { var m = $('#msg'); m.className = mal ? 'err' : 'ok'; m.textContent = t; clearTimeout(aviso.t); aviso.t = setTimeout(function () { m.textContent = ''; m.className = ''; }, 7000); }
  function descargar(nombre, datos, tipo) {
    var b = new Blob([datos], { type: tipo }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function leerArchivo(f, cb) {
    var r = new FileReader();
    r.onload = function () { try { cb(String(r.result)); } catch (e) { aviso(e.message, true); } };
    r.onerror = function () { aviso('No se pudo leer el archivo.', true); };
    r.readAsText(f, 'utf-8');
  }
  function tag(e) { var x = C.ESTADOS[e]; return '<span class="tag t-' + x.clase + '">' + x.txt + '</span>'; }
  function nombreDe(clave) { var p = est.productos.filter(function (x) { return C.claveProducto(x) === clave; })[0]; return p ? p.nombre : clave; }
  function pitido(bien) {
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      var ctx = pitido.ctx || (pitido.ctx = new A()), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = bien ? 1250 : 320; g.gain.value = 0.06; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + (bien ? 0.08 : 0.25));
      if (navigator.vibrate) navigator.vibrate(bien ? 30 : [60, 40, 60]);
    } catch (e) { /* sin sonido */ }
  }

  // ---------- Pestañas ----------
  function pestañas() {
    var d = C.diferencias(est), cuenta = { contar: est.conteo.length, diferencias: d.n.falta + d.n.sobra + d.n.nuevo + d.desconocidos.length, productos: est.productos.length };
    $('#tabs').innerHTML = VISTAS.map(function (v) {
      var n = cuenta[v[0]];
      return '<li><button role="tab" id="t-' + v[0] + '" aria-controls="v-' + v[0] + '" aria-selected="' + (v[0] === vista) + '" tabindex="' + (v[0] === vista ? 0 : -1) + '">' + v[1] + (n ? ' <span class="n">(' + n + ')</span>' : '') + '</button></li>';
    }).join('');
  }
  function ir(v) {
    if (vista === 'contar' && v !== 'contar') pararCamara();
    vista = v; pintar();
    var b = $('#t-' + v); if (b) b.focus();
  }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button[role=tab]'); if (b) ir(b.id.slice(2)); });
  $('#tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var i = VISTAS.map(function (v) { return v[0]; }).indexOf(vista), n = VISTAS.length;
    ir(VISTAS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n][0]); e.preventDefault();
  });

  function pintar() {
    pestañas();
    VISTAS.forEach(function (v) { $('#v-' + v[0]).hidden = v[0] !== vista; });
    ({ contar: vContar, diferencias: vDiferencias, productos: vProductos, importar: vImportar, cierre: vCierre, guia: vGuia })[vista]();
  }

  // ---------- Contar ----------
  function vContar() {
    var ubs = est.ubicaciones.slice(); if (pref.ubicacion && ubs.indexOf(pref.ubicacion) < 0) ubs.push(pref.ubicacion);
    var hayCam = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    var recientes = est.conteo.slice(-12).reverse();
    $('#v-contar').innerHTML =
      '<h2>Contar</h2>' +
      (est.productos.length ? '' : '<p class="nota">Todavía no importaste tu stock. Puedes contar igual (conteo a ciegas) e importar la lista después, o <button class="b chico" type="button" data-ir="importar">importar ahora</button>.</p>') +
      '<div class="escaner">' +
        '<div><label for="c-ub">Ubicación que estás contando</label><input id="c-ub" list="l-ub" value="' + h(pref.ubicacion) + '" placeholder="Bodega, sala, estante 3…" autocomplete="off"><datalist id="l-ub">' + ubs.map(function (u) { return '<option value="' + h(u) + '">'; }).join('') + '</datalist></div>' +
        '<div><label for="c-per">Quién cuenta</label><input id="c-per" value="' + h(pref.persona) + '" placeholder="Tu nombre" autocomplete="off"></div>' +
        '<div><label>Lectura con cámara</label>' + (hayCam ? '<button class="b" type="button" id="c-cam">' + (cam.activo ? '⏹ Apagar cámara' : '📷 Escanear con la cámara') + '</button>' : '<p class="sub">Este navegador no lee códigos con la cámara (funciona en Chrome o Edge para Android). Usa una pistola lectora USB o Bluetooth, o escribe el código.</p>') + '</div>' +
      '</div>' +
      '<form class="lector" id="c-form" autocomplete="off"><label class="sr" for="c-cod">Código</label><input id="c-cod" inputmode="text" enterkeyhint="done" placeholder="Escanea o escribe el código y Enter (5*código suma 5)"><button class="b prim" type="submit">Sumar</button></form>' +
      '<div id="c-camara"></div>' +
      pintarUltima() +
      '<div class="acc"><button class="b" type="button" id="c-deshacer"' + (est.conteo.length ? '' : ' disabled') + '>↶ Deshacer la última lectura</button><span class="sub">' + est.conteo.length + ' lecturas · ' + C.cantidad(est.conteo.reduce(function (s, l) { return s + l.cantidad; }, 0)) + ' unidades</span></div>' +
      (recientes.length ? '<h3>Últimas lecturas</h3><div class="tabla"><table class="lect"><thead><tr><th>Ubicación</th><th>Código</th><th>Producto</th><th class="num">Cant.</th><th>Corregir</th></tr></thead><tbody>' +
        recientes.map(function (l) {
          return '<tr><td>' + h(l.ubicacion) + '</td><td><code>' + h(l.codigo) + '</code></td><td>' + (l.clave ? h(nombreDe(l.clave)) : '<span class="tag t-nuevo">Sin producto</span>') + '</td><td class="num">' + C.cantidad(l.cantidad) + '</td><td><button class="b chico" type="button" data-menos="' + l.id + '" aria-label="Restar uno">−1</button> <button class="b chico" type="button" data-mas="' + l.id + '" aria-label="Sumar uno">+1</button> <button class="b chico" type="button" data-cant="' + l.id + '">Cambiar</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '');
    if (cam.activo) montarVideo();
    var cod = $('#c-cod'); if (cod && !matchMedia('(pointer:coarse)').matches) cod.focus();
  }
  function pintarUltima() {
    if (!ultima) return '<div class="ultima" id="c-ult" aria-live="polite"><p class="sub">Aquí verás cada producto que sumes, con cuántos llevas en esta ubicación y cuántos dice el sistema.</p></div>';
    var u = ultima, p = u.producto, cls = u.aviso ? (p ? 'ojo' : 'mal') : 'bien';
    var esp = p ? (p.esperado[u.linea.ubicacion] != null ? p.esperado[u.linea.ubicacion] : null) : null;
    return '<div class="ultima ' + cls + '" id="c-ult" aria-live="polite"><div class="fila" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div>' +
      '<div class="nom">' + (p ? h(p.nombre) : 'Código sin producto') + '</div><div class="sub"><code>' + h(u.linea.codigo) + '</code> · ' + h(u.linea.ubicacion) + (u.linea.cantidad !== 1 ? ' · se sumaron ' + C.cantidad(u.linea.cantidad) : '') + '</div>' +
      (u.aviso ? '<p class="sub"><b>' + h(u.aviso) + '</b></p>' : '') + '</div>' +
      '<div style="text-align:right"><div class="grande">' + C.cantidad(u.enUbicacion) + '</div><div class="sub">contados aquí' + (esp != null ? ' · sistema: ' + C.cantidad(esp) : '') + '</div></div></div></div>';
  }
  function sumar(entrada, desdeCamara) {
    pref.ubicacion = ($('#c-ub') ? $('#c-ub').value : pref.ubicacion).trim();
    pref.persona = ($('#c-per') ? $('#c-per').value : pref.persona).trim();
    try {
      ultima = C.registrar(est, { entrada: entrada, ubicacion: pref.ubicacion, persona: pref.persona });
      guardar(); pitido(!ultima.aviso);
    } catch (e) { pitido(false); aviso(e.message, true); if (!pref.ubicacion && $('#c-ub')) $('#c-ub').focus(); return false; }
    vContar(); pestañas();
    if (!desdeCamara && $('#c-cod')) $('#c-cod').focus();
    return true;
  }

  // ---------- Cámara (BarcodeDetector) ----------
  function montarVideo() {
    var c = $('#c-camara'); if (!c || !cam.stream) return;
    c.innerHTML = '<div class="camara"><video id="c-video" playsinline muted></video><div class="mira"></div></div><p class="sub">Apunta al código. Cada lectura suma una unidad; el mismo código no se repite antes de 2 segundos.</p>';
    var v = $('#c-video'); v.srcObject = cam.stream; v.play().catch(function () {});
  }
  function encenderCamara() {
    var pedir = function () {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (s) {
        cam.stream = s; cam.activo = true; vContar(); bucle();
      });
    };
    (window.BarcodeDetector.getSupportedFormats ? window.BarcodeDetector.getSupportedFormats() : Promise.resolve(['ean_13']))
      .then(function (f) {
        var quiero = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code', 'itf'].filter(function (x) { return f.indexOf(x) >= 0; });
        if (!quiero.length) throw new Error('Este equipo no reconoce códigos de barras con la cámara.');
        cam.det = new window.BarcodeDetector({ formats: quiero });
        return pedir();
      })
      .catch(function (e) { aviso(e.name === 'NotAllowedError' ? 'No diste permiso para usar la cámara. Puedes activarlo en la configuración del navegador, o usar una pistola lectora.' : 'No se pudo encender la cámara: ' + e.message, true); });
  }
  function bucle() {
    if (!cam.activo) return;
    var v = $('#c-video');
    if (v && v.readyState >= 2) {
      cam.det.detect(v).then(function (r) {
        if (r && r.length) {
          var cod = r[0].rawValue, ahora = Date.now();
          if (cod && (cod !== cam.ultimo || ahora - cam.t > 2000)) { cam.ultimo = cod; cam.t = ahora; sumar(cod, true); }
        }
      }).catch(function () {}).then(function () { setTimeout(bucle, 250); });
    } else setTimeout(bucle, 300);
  }
  function pararCamara() {
    cam.activo = false;
    if (cam.stream) cam.stream.getTracks().forEach(function (t) { t.stop(); });
    cam.stream = null;
  }

  $('#v-contar').addEventListener('submit', function (e) {
    if (e.target.id !== 'c-form') return; e.preventDefault();
    var v = $('#c-cod').value; if (!v.trim()) return;
    if (sumar(v)) $('#c-cod').value = '';
  });
  $('#v-contar').addEventListener('change', function (e) {
    if (e.target.id === 'c-ub') { pref.ubicacion = e.target.value.trim(); guardar(); }
    if (e.target.id === 'c-per') { pref.persona = e.target.value.trim(); guardar(); }
  });
  $('#v-contar').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ir) return ir(b.dataset.ir);
    if (b.id === 'c-cam') { if (cam.activo) { pararCamara(); $('#c-camara').innerHTML = ''; vContar(); } else encenderCamara(); return; }
    if (b.id === 'c-deshacer') { var l = C.deshacer(est); if (l) { ultima = null; guardar(); aviso('Se quitó la lectura de ' + l.codigo + ' (' + C.cantidad(l.cantidad) + ').'); vContar(); pestañas(); } return; }
    var id = +(b.dataset.menos || b.dataset.mas || b.dataset.cant || 0); if (!id) return;
    var lin = est.conteo.filter(function (x) { return x.id === id; })[0]; if (!lin) return;
    var nuevo = lin.cantidad;
    if (b.dataset.menos) nuevo = lin.cantidad - 1;
    else if (b.dataset.mas) nuevo = lin.cantidad + 1;
    else { var r = prompt('Cantidad correcta para esta lectura (0 la elimina):', String(lin.cantidad).replace('.', ',')); if (r === null) return; nuevo = r; }
    try { C.editarLinea(est, id, nuevo); ultima = null; guardar(); vContar(); pestañas(); } catch (er) { aviso(er.message, true); }
  });

  // ---------- Diferencias ----------
  function vDiferencias() {
    var d = C.diferencias(est);
    if (!est.productos.length && !est.conteo.length) { $('#v-diferencias').innerHTML = '<h2>Diferencias</h2><p class="vacio">Importa tu stock y empieza a contar, o prueba con el ejemplo de abajo.</p>'; return; }
    var lista = d.filas.filter(function (f) {
      if (filtro === 'dif' && !(f.estado === 'falta' || f.estado === 'sobra' || f.estado === 'nuevo')) return false;
      if (filtro !== 'dif' && filtro !== 'todas' && f.estado !== filtro) return false;
      if (busca && C.plegar(f.nombre + ' ' + f.sku + ' ' + f.codigo).indexOf(C.plegar(busca)) < 0) return false;
      return true;
    });
    var F = [['dif', 'Con diferencia', d.n.falta + d.n.sobra + d.n.nuevo], ['falta', 'Faltan', d.n.falta], ['sobra', 'Sobran', d.n.sobra], ['pendiente', 'Sin contar', d.n.pendiente], ['ok', 'Cuadran', d.n.ok], ['todas', 'Todas', d.filas.length]];
    $('#v-diferencias').innerHTML = '<h2>Diferencias</h2>' +
      '<div class="kpis">' +
        '<div class="kpi"><b>' + D(d.valorFaltante) + '</b><span>faltante valorizado (' + d.n.falta + (d.n.falta === 1 ? ' producto' : ' productos') + ')</span></div>' +
        '<div class="kpi"><b>' + D(d.valorSobrante) + '</b><span>sobrante valorizado (' + d.n.sobra + (d.n.sobra === 1 ? ' producto' : ' productos') + ')</span></div>' +
        '<div class="kpi"><b>' + (d.exactitud == null ? '—' : String(d.exactitud).replace('.', ',') + ' %') + '</b><span>exactitud: productos contados que cuadran</span></div>' +
        '<div class="kpi"><b>' + String(d.avance).replace('.', ',') + ' %</b><span>avance: ' + (d.filas.length - d.n.pendiente) + ' de ' + d.filas.length + ' productos contados</span></div>' +
      '</div><div class="barra avance" aria-hidden="true"><i style="width:' + Math.min(100, d.avance) + '%"></i></div>' +
      (est.terminado ? '' : '<p class="nota">Mientras el conteo no esté terminado, lo que no has contado aparece como «Sin contar» y no se valoriza. Cuando termines todas las ubicaciones, márcalo en «Cierre y acta».</p>') +
      (d.desconocidos.length ? '<div class="err">Hay ' + d.desconocidos.length + ' código(s) leídos que no están en tu lista: ' + d.desconocidos.slice(0, 5).map(function (x) { return x.codigo + ' (' + C.cantidad(x.cantidad) + ')'; }).join(', ') + '. Asígnalos a un producto en «Productos».</div>' : '') +
      '<div class="chips" role="group" aria-label="Filtrar">' + F.map(function (f) { return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (filtro === f[0]) + '">' + f[1] + ' (' + f[2] + ')</button>'; }).join('') + '</div>' +
      '<div style="margin-top:10px"><label for="d-busca">Buscar producto</label><input id="d-busca" type="search" value="' + h(busca) + '" placeholder="Nombre, SKU o código"></div>' +
      (lista.length ? '<div class="tabla"><table><thead><tr><th>Producto</th><th>Estado</th><th class="num">Sistema</th><th class="num">Contado</th><th class="num">Dif.</th><th class="num">Costo</th><th class="num">Valor dif.</th><th>Por ubicación</th></tr></thead><tbody>' +
        lista.map(function (f) {
          var ubs = Object.keys(Object.assign({}, f.esperadoUb, f.porUbicacion)).filter(Boolean).map(function (u) { return h(u) + ': ' + C.cantidad(f.porUbicacion[u] || 0) + (f.esperadoUb[u] != null ? '/' + C.cantidad(f.esperadoUb[u]) : ''); }).join(' · ');
          return '<tr class="e-' + f.estado + '"><td>' + h(f.nombre) + '<br><small class="sub">' + h(f.sku) + (f.codigo ? ' · ' + h(f.codigo) : '') + '</small></td><td>' + tag(f.estado) + '</td><td class="num">' + C.cantidad(f.esperado) + '</td><td class="num">' + C.cantidad(f.contado) + '</td><td class="num ' + (f.estado === 'pendiente' ? '' : f.dif < 0 ? 'neg' : f.dif > 0 ? 'pos' : '') + '">' + (f.dif > 0 ? '+' : '') + C.cantidad(f.dif) + '</td><td class="num">' + D(f.costo) + '</td><td class="num">' + D(f.valorDif) + '</td><td><small>' + ubs + '</small></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="vacio">' + (filtro === 'dif' ? 'Ningún producto contado tiene diferencias todavía.' : 'No hay productos en este filtro.') + '</p>') +
      '<div class="acc"><button class="b" type="button" id="d-csv">Descargar diferencias (CSV)</button><button class="b" type="button" data-ir="cierre">Ir al cierre y acta</button></div>';
  }
  $('#v-diferencias').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filtro = b.dataset.f; vDiferencias(); var x = $('#v-diferencias [data-f="' + filtro + '"]'); if (x) x.focus(); }
    if (b.dataset.ir) ir(b.dataset.ir);
    if (b.id === 'd-csv') { descargar('diferencias-inventario-' + est.negocio.cierre + '.csv', C.exportarDiferencias(est), 'text/csv;charset=utf-8'); aviso('Planilla de diferencias descargada.'); }
  });
  $('#v-diferencias').addEventListener('input', function (e) {
    if (e.target.id !== 'd-busca') return;
    busca = e.target.value; var pos = e.target.selectionStart; vDiferencias(); var i = $('#d-busca'); i.focus(); i.setSelectionRange(pos, pos);
  });

  // ---------- Productos ----------
  function vProductos() {
    var des = C.desconocidos(est);
    var opciones = est.productos.map(function (p) { return '<option value="' + h(C.claveProducto(p)) + '">' + h(p.nombre + (p.sku ? ' · ' + p.sku : '')) + '</option>'; }).join('');
    $('#v-productos').innerHTML = '<h2>Productos</h2>' +
      (des.length ? '<h3>Códigos leídos que no están en tu lista (' + des.length + ')</h3><p class="sub">Asigna cada código al producto que corresponde (queda guardado como su código de barras) o créalo como producto nuevo.</p>' +
        des.map(function (x, i) {
          return '<div class="item revisar"><div class="fila"><div><code>' + h(x.codigo) + '</code> · ' + C.cantidad(x.cantidad) + ' unidades en ' + h(Object.keys(x.ubicaciones).join(', ')) + (x.tipo.valido ? '' : ' · <b>dígito verificador incorrecto: probablemente es una mala lectura</b>') + '</div></div>' +
            '<div class="acc">' + (est.productos.length ? '<label class="sr" for="as-' + i + '">Producto para ' + h(x.codigo) + '</label><select id="as-' + i + '" class="corto"><option value="">Elegir producto…</option>' + opciones + '</select><button class="b chico" type="button" data-asignar="' + h(x.codigo) + '" data-sel="as-' + i + '">Asignar</button>' : '') +
            '<button class="b chico" type="button" data-crear="' + h(x.codigo) + '">Crear producto nuevo</button></div></div>';
        }).join('') : '') +
      '<h3>Agregar un producto</h3><form id="p-form" class="form">' +
        '<div><label for="p-nom">Nombre</label><input id="p-nom" required></div>' +
        '<div><label for="p-sku">SKU o código interno</label><input id="p-sku"></div>' +
        '<div><label for="p-cod">Código de barras</label><input id="p-cod" inputmode="numeric"></div>' +
        '<div><label for="p-costo">Costo unitario (sin IVA)</label><input id="p-costo" inputmode="decimal"></div>' +
        '<div><label for="p-esp">Stock en el sistema</label><input id="p-esp" inputmode="decimal"></div>' +
        '<div><label for="p-ub">Ubicación del stock</label><input id="p-ub" list="l-ub2"><datalist id="l-ub2">' + est.ubicaciones.map(function (u) { return '<option value="' + h(u) + '">'; }).join('') + '</datalist></div>' +
        '<div class="ancho acc" style="margin:0"><button class="b prim" type="submit">Agregar producto</button></div></form>' +
      '<h3>Tu lista (' + est.productos.length + ')</h3>' +
      (est.productos.length ? '<div class="tabla"><table><thead><tr><th>Producto</th><th>SKU</th><th>Código de barras</th><th class="num">Costo</th><th class="num">Stock sistema</th></tr></thead><tbody>' +
        est.productos.slice(0, 500).map(function (p) { var t = p.codigo ? C.tipoCodigo(p.codigo) : null; return '<tr><td>' + h(p.nombre) + '</td><td>' + h(p.sku) + '</td><td><code>' + h(p.codigo) + '</code>' + (t && !t.valido ? ' <span class="tag t-falta">revisar</span>' : '') + '</td><td class="num">' + D(p.costo) + '</td><td class="num">' + C.cantidad(C.esperadoTotal(p)) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' + (est.productos.length > 500 ? '<p class="sub">Se muestran los primeros 500. La búsqueda está en «Diferencias».</p>' : '') : '<p class="vacio">Sin productos. Impórtalos desde tu sistema en «Importar stock».</p>');
  }
  $('#v-productos').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.asignar) {
      var k = $('#' + b.dataset.sel).value; if (!k) return aviso('Elige el producto al que corresponde el código.', true);
      try { var n = C.asignarCodigo(est, b.dataset.asignar, k); guardar(); aviso(n + ' lectura(s) asignadas a ' + nombreDe(k) + '.'); vProductos(); pestañas(); } catch (er) { aviso(er.message, true); }
    }
    if (b.dataset.crear) {
      var nom = prompt('Nombre del producto nuevo para el código ' + b.dataset.crear + ':'); if (!nom) return;
      try { var p = C.agregarProducto(est, { nombre: nom, codigo: b.dataset.crear }); C.reconciliar(est); guardar(); aviso('Producto creado: ' + p.nombre + '. Aparecerá como «No estaba en el sistema».'); vProductos(); pestañas(); } catch (er) { aviso(er.message, true); }
    }
  });
  $('#v-productos').addEventListener('submit', function (e) {
    if (e.target.id !== 'p-form') return; e.preventDefault();
    try {
      var p = C.agregarProducto(est, { nombre: $('#p-nom').value, sku: $('#p-sku').value, codigo: $('#p-cod').value, costo: $('#p-costo').value, esperado: $('#p-esp').value, ubicacion: $('#p-ub').value });
      if ($('#p-ub').value.trim() && est.ubicaciones.indexOf($('#p-ub').value.trim()) < 0) est.ubicaciones.push($('#p-ub').value.trim());
      C.reconciliar(est); guardar(); aviso('Producto agregado: ' + p.nombre + '.'); vProductos(); pestañas();
    } catch (er) { aviso(er.message, true); }
  });

  // ---------- Importar ----------
  function vImportar() {
    $('#v-importar').innerHTML = '<h2>Importar el stock de tu sistema</h2>' +
      '<p class="sub">Sirve una planilla CSV de tu programa de ventas o de inventario con columnas como <code>Código de barras</code>, <code>SKU</code>, <code>Descripción</code>, <code>Costo</code>, <code>Stock</code> y, si tienes varias, <code>Bodega</code>. Reconoce también el <b>inventario exportado desde Shopify</b> (Productos › Inventario › Exportar) y la <b>exportación de productos de Shopify</b>. Desde Excel: «Guardar como» › CSV.</p>' +
      '<fieldset><legend>Si ya tienes productos</legend><div class="opc">' +
        '<label><input type="radio" name="modo" value="reemplazar" checked> <span><b>Reemplazar la lista</b><br><small>Para empezar el inventario. Tus lecturas se conservan y se vuelven a enlazar.</small></span></label>' +
        '<label><input type="radio" name="modo" value="combinar"> <span><b>Combinar</b><br><small>Actualiza por SKU o código y agrega lo nuevo. Útil para sumar los costos después del archivo de Shopify.</small></span></label>' +
      '</div></fieldset>' +
      '<div class="acc"><label class="b prim archivo">Elegir archivo CSV<input type="file" id="i-arch" accept=".csv,.txt,text/csv"></label>' +
      '<button class="b" type="button" id="i-ej">Cargar planilla de ejemplo</button><button class="b" type="button" id="i-ejs">Cargar ejemplo de Shopify</button></div>' +
      '<label for="i-txt" style="margin-top:14px">O pega aquí las filas copiadas de tu planilla (con la fila de encabezados)</label><textarea id="i-txt" placeholder="Código de barras;SKU;Descripción;Costo;Stock"></textarea>' +
      '<div class="acc"><button class="b" type="button" id="i-pegar">Importar lo pegado</button></div><div id="i-res"></div>' +
      '<p class="nota">Si los códigos de barras se ven como <code>7,8E+12</code> en Excel, la planilla los dañó: formatea esa columna como texto antes de exportar. Conteo al Cierre te avisa cuando un código no pasa la verificación.</p>';
  }
  function hacerImportar(txt) {
    var modo = ($('input[name=modo]:checked') || {}).value || 'reemplazar';
    if (modo === 'reemplazar' && est.productos.length && !confirm('Se reemplazará tu lista de ' + est.productos.length + ' productos. Tus lecturas se conservan. ¿Seguir?')) return;
    var r = C.importar(est, txt, modo); guardar();
    var fmt = { 'planilla': 'planilla propia', 'shopify-inventario': 'inventario de Shopify', 'shopify-productos': 'productos de Shopify' }[r.formato];
    $('#i-res').innerHTML = '<div class="ok">Formato reconocido: <b>' + fmt + '</b>. ' + r.agregados + ' producto(s) nuevos' + (r.actualizados ? ', ' + r.actualizados + ' actualizados' : '') + '. Total en tu lista: ' + r.total + '.' + (r.relecturas ? ' Se volvieron a enlazar ' + r.relecturas + ' lecturas.' : '') + '</div>' +
      (r.avisos.length ? '<div class="err">' + r.avisos.map(h).join('\n') + '</div>' : '') +
      '<div class="acc"><button class="b prim" type="button" data-ir="contar">Empezar a contar</button></div>';
    pestañas();
  }
  $('#v-importar').addEventListener('change', function (e) {
    if (e.target.id !== 'i-arch' || !e.target.files[0]) return;
    leerArchivo(e.target.files[0], function (t) { try { hacerImportar(t); } catch (er) { $('#i-res').innerHTML = '<div class="err">' + h(er.message) + '</div>'; } });
    e.target.value = '';
  });
  $('#v-importar').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ir) return ir(b.dataset.ir);
    var txt = b.id === 'i-ej' ? C.ejemploCSV() : b.id === 'i-ejs' ? C.ejemploShopify() : b.id === 'i-pegar' ? $('#i-txt').value : null;
    if (txt == null) return;
    if (!txt.trim()) return aviso('Pega primero las filas de tu planilla.', true);
    try { hacerImportar(txt); } catch (er) { $('#i-res').innerHTML = '<div class="err">' + h(er.message) + '</div>'; }
  });

  // ---------- Cierre y acta ----------
  function vCierre() {
    var n = est.negocio, d = C.diferencias(est), ubs = C.porUbicacion(est), hayShopify = est.productos.some(function (p) { return p.shopify; });
    $('#v-cierre').innerHTML = '<h2>Cierre y acta</h2>' +
      '<form id="n-form" class="form">' +
        '<div><label for="n-nom">Nombre de tu empresa</label><input id="n-nom" value="' + h(n.nombre) + '"></div>' +
        '<div><label for="n-pais">País (moneda y textos del acta)</label><select id="n-pais"><option value="CL"' + (n.pais === 'CL' ? ' selected' : '') + '>Chile (CLP)</option><option value="ES"' + (n.pais === 'ES' ? ' selected' : '') + '>España (EUR)</option></select></div>' +
        '<div><label for="n-cierre">Inventario al</label><input id="n-cierre" type="date" value="' + h(n.cierre) + '"></div>' +
        '<div><label for="n-resp">Responsable del inventario</label><input id="n-resp" value="' + h(n.responsable) + '"></div>' +
        '<div class="ancho"><label class="check"><input type="checkbox" id="n-term"' + (est.terminado ? ' checked' : '') + '> El conteo está terminado: todo lo que no se contó, no está (cuenta como faltante)</label></div>' +
      '</form>' +
      '<h3>Ubicaciones contadas</h3>' + (ubs.length ? '<div class="tabla"><table><thead><tr><th>Ubicación</th><th class="num">Lecturas</th><th class="num">Unidades</th><th>Quién contó</th><th class="num">Sin producto</th></tr></thead><tbody>' +
        ubs.map(function (u) { return '<tr><td>' + h(u.ubicacion) + '</td><td class="num">' + u.lecturas + '</td><td class="num">' + C.cantidad(u.unidades) + '</td><td>' + h(u.personas.join(', ')) + '</td><td class="num">' + u.desconocidas + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="vacio">Todavía no hay lecturas.</p>') +
      '<div class="kpis"><div class="kpi"><b>' + D(d.valorContado) + '</b><span>valor del inventario contado</span></div><div class="kpi"><b>' + D(d.valorEsperado) + '</b><span>valor según el sistema</span></div><div class="kpi"><b>' + D(d.neto) + '</b><span>diferencia neta</span></div><div class="kpi"><b>' + d.n.pendiente + '</b><span>productos sin contar</span></div></div>' +
      '<div class="acc"><button class="b prim" type="button" id="a-ver">Ver e imprimir el acta</button><button class="b" type="button" id="a-csv">Diferencias para tu contador (CSV)</button>' +
      '<button class="b" type="button" id="a-shop"' + (hayShopify ? '' : ' disabled title="Importa primero el inventario exportado desde Shopify"') + '>Archivo para corregir el stock en Shopify</button></div>' +
      (hayShopify ? '<p class="sub">El archivo usa el formato «todos los estados» de Shopify: llena «On hand (new)» solo en las ubicaciones que contaste y deja el resto vacío, que en Shopify significa no cambiar. Si alguien vendió desde que exportaste, Shopify rechaza esas filas para no pisar el stock (<a href="' + C.FUENTES.shopify + '">ayuda de Shopify</a>).</p>' : '<p class="sub">¿Vendes en Shopify? Importa el inventario exportado desde Shopify antes de contar y aquí obtendrás el archivo para dejar el stock igual a lo contado.</p>');
  }
  $('#v-cierre').addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'n-nom') est.negocio.nombre = t.value.trim();
    if (t.id === 'n-pais') est.negocio.pais = t.value;
    if (t.id === 'n-cierre' && t.value) est.negocio.cierre = t.value;
    if (t.id === 'n-resp') est.negocio.responsable = t.value.trim();
    if (t.id === 'n-term') { est.terminado = t.checked; aviso(t.checked ? 'Conteo terminado: lo que no se contó cuenta como faltante.' : 'El conteo vuelve a estar abierto.'); }
    guardar(); vCierre(); pestañas();
  });
  $('#v-cierre').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'a-csv') { descargar('diferencias-inventario-' + est.negocio.cierre + '.csv', C.exportarDiferencias(est), 'text/csv;charset=utf-8'); aviso('Planilla descargada.'); }
    if (b.id === 'a-shop') {
      try { var r = C.exportarShopify(est); descargar('shopify-inventario-' + est.negocio.cierre + '.csv', r.csv, 'text/csv;charset=utf-8'); aviso(r.filas + ' fila(s) listas para importar en Shopify.' + (r.avisos.length ? ' ' + r.avisos.join(' ') : ''), r.avisos.length > 0); }
      catch (er) { aviso(er.message, true); }
    }
    if (b.id === 'a-ver') {
      var imp = $('#impresion');
      imp.innerHTML = '<div class="acc noimp"><button class="b prim" type="button" id="a-imp">Imprimir o guardar en PDF</button><button class="b" type="button" id="a-cerrar">Cerrar el acta</button></div><div class="doc">' + C.htmlActa(est, hoy()) + '</div>';
      imp.hidden = false; imp.scrollIntoView(); $('#a-imp').focus();
    }
  });
  $('#impresion').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'a-imp') { document.body.classList.add('imprimiendo'); window.print(); setTimeout(function () { document.body.classList.remove('imprimiendo'); }, 500); }
    if (b.id === 'a-cerrar') { $('#impresion').hidden = true; $('#t-cierre').focus(); }
  });

  // ---------- Guía ----------
  function vGuia() {
    $('#v-guia').innerHTML = '<div class="guia-txt"><h2>Cómo hacer el inventario de fin de año</h2>' +
      '<h3>Antes de contar</h3><ol><li>Exporta el stock de tu sistema o de Shopify <b>el mismo día</b> que vas a contar, después de la última venta, e impórtalo aquí.</li><li>Divide el local en ubicaciones cortas (bodega, sala, estante 1, estante 2…). Cada persona cuenta una ubicación completa.</li><li>Ordena y separa lo que no es tuyo (consignación, mercadería de clientes) y lo dañado.</li><li>Si puedes, no vendas ni recibas mercadería mientras cuentas.</li></ol>' +
      '<h3>Mientras cuentas</h3><ol><li>Escribe la ubicación y tu nombre arriba de «Contar».</li><li>Escanea cada unidad, o escanea una vez y escribe la cantidad: <code>12*7801234567890</code> suma 12.</li><li>Si te equivocas, «Deshacer» quita la última lectura y cada lectura se puede corregir.</li><li>Al terminar cada ubicación, exporta un respaldo. Si cuentan varias personas en varios teléfonos, cada una exporta su respaldo (la fusión de conteos llega en la fase 2).</li></ol>' +
      '<h3>Después</h3><ol><li>Revisa «Diferencias». Vuelve a contar los productos con las diferencias más caras antes de cerrar.</li><li>Asigna los códigos que no reconoció a su producto.</li><li>Marca el conteo como terminado, imprime el acta, fírmala y entrégala con la planilla a tu contador o gestoría.</li></ol>' +
      '<h3>Qué dice la norma (en simple)</h3>' +
      '<p><b>Chile.</b> El SII responde en sus preguntas frecuentes que no es obligatorio contar cada mes y que, como regla general, las existencias se determinan <b>al 31 de diciembre de cada año</b>; además puede fiscalizar el stock en cualquier momento. <a class="fuente" href="' + C.FUENTES.sii + '">SII, preguntas frecuentes</a></p>' +
      '<p><b>España.</b> Las existencias de cierre se registran a precio de adquisición o coste de producción, sin el IVA recuperable, y cambian el resultado del año aunque no haya ventas. El recuento puede hacerse otro día si se documentan las entradas y salidas hasta el cierre. <a class="fuente" href="' + C.FUENTES.es_cierre + '">Resumen de un despacho de asesores, 14-11-2026</a></p>' +
      '<p class="nota">Conteo al Cierre valoriza con el costo que importes. Si tu sistema usa costo promedio, exporta ese costo. Revisa siempre el cierre con tu contador o gestoría: esta plataforma calcula y ordena, no asesora.</p></div>';
  }

  // ---------- Respaldo y ejemplo ----------
  $('#ejemplo').addEventListener('click', function () {
    if ((est.productos.length || est.conteo.length) && !confirm('El ejemplo reemplaza tus datos actuales. Exporta antes un respaldo si los quieres conservar. ¿Cargar el ejemplo?')) return;
    pararCamara(); est = C.ejemplo(hoy()); pref.ubicacion = 'Sala de ventas'; pref.persona = 'Luis'; ultima = null; guardar();
    vista = 'diferencias'; filtro = 'dif'; pintar(); aviso('Ejemplo cargado: una ferretería con bodega y sala de ventas, 12 productos y 16 lecturas.');
  });
  $('#exp-json').addEventListener('click', function () { descargar('conteo-al-cierre-' + hoy() + '.json', C.respaldo(est, hoy()), 'application/json'); aviso('Respaldo descargado.'); });
  $('#exp-lect').addEventListener('click', function () { descargar('lecturas-' + hoy() + '.csv', C.exportarLecturas(est), 'text/csv;charset=utf-8'); aviso('Lecturas descargadas.'); });
  $('#imp-json').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    leerArchivo(f, function (t) { est = C.leerRespaldo(t); ultima = null; guardar(); pintar(); aviso('Respaldo importado: ' + est.productos.length + ' productos y ' + est.conteo.length + ' lecturas.'); });
    e.target.value = '';
  });
  $('#borrar').addEventListener('click', function () {
    if (!confirm('Se borrarán todos tus productos y lecturas de este navegador. No se puede deshacer. ¿Borrar?')) return;
    pararCamara(); est = C.estadoVacio(hoy()); ultima = null; guardar(); vista = 'contar'; pintar(); aviso('Datos borrados.');
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && cam.activo) { pararCamara(); if (vista === 'contar') vContar(); } });

  cargar(); pintar();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
