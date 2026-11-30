/* Plazo Abierto · interfaz. La lógica vive en logica.js (global PlazoAbierto). */
(function () {
  'use strict';
  var P = window.PlazoAbierto, CLAVE = 'plazo-abierto-v1';
  var VISTAS = [['tienda', 'Tu tienda'], ['ventas', 'Ventas'], ['plazos', 'Plazos'], ['solicitudes', 'Solicitudes'], ['dinero', 'Dinero en juego'], ['politica', 'Política y botón'], ['informe', 'Informe']];
  var CANALES = { correo: 'Correo', whatsapp: 'WhatsApp', web: 'Botón de la web', telefono: 'Teléfono', presencial: 'En el local', otro: 'Otro' };
  var filtroCaso = 'activas', nuevaSol = null, mesInf = '', kitOpc = { color: '#0f5c4a', endpoint: '' };
  var ETQ = { 'abierto': 'Plazo abierto', 'cerrado': 'Plazo cerrado', 'sin-iniciar': 'Sin recibir', 'no-aplica': 'Sin derecho legal', 'excluido': 'Excluido', 'ejercido': 'Pidió devolución' };
  var est, vista = 'tienda', filtro = 'todos', editando = null;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hoy() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function L() { return P.LEY[est.tienda.pais] || P.LEY.CL; }
  function plata(n) { return P.dinero(n, est.tienda.pais); }
  function cargar() {
    try { var t = localStorage.getItem(CLAVE); if (t) return P.leerRespaldo(t); } catch (e) { /* sin almacenamiento o dañado */ }
    return { tienda: P.tiendaVacia(), pedidos: [], casos: [] };
  }
  function ahoraLegible() { return P.fechaHoraLegible(new Date()); }
  function buscarCaso(id) { for (var i = 0; i < est.casos.length; i++) if (est.casos[i].id === id) return est.casos[i]; return null; }
  function sincronizar(k) { var p = buscar(k.pedidoId); if (p) P.aplicarCaso(k, p); }
  // Datos de la fase 1: una devolución anotada en el pedido pasa a ser una solicitud
  function migrar() {
    var n = 0;
    est.pedidos.forEach(function (p) {
      if (!p.fechaRetracto || est.casos.some(function (k) { return k.pedidoId === p.id && k.tipo === 'desistimiento'; })) return;
      var k = P.casoVacio(p.id, 'desistimiento', p.fechaRetracto);
      if (p.reembolsado) { k.fechaReembolso = p.fechaRetracto; k.notas = 'Reembolso anotado antes de existir las solicitudes: confirma su fecha real.'; }
      est.casos.push(k); n++;
    });
    if (n) guardar();
    return n;
  }
  function abrirCaso(pedidoId, tipo) {
    var ya = est.casos.filter(function (k) { return k.pedidoId === pedidoId && k.tipo === tipo && !k.fechaReembolso && !k.fechaCierre; })[0];
    if (ya) return ya;
    var k = P.casoVacio(pedidoId, tipo, hoy()); est.casos.push(k); sincronizar(k); return k;
  }
  function guardar() { try { localStorage.setItem(CLAVE, P.respaldo(est)); } catch (e) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); } }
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
  function cambio() { guardar(); pintarEstado(); }
  function buscar(id) { for (var i = 0; i < est.pedidos.length; i++) if (est.pedidos[i].id === id) return est.pedidos[i]; return null; }
  function calc(p) { return P.calcularPedido(p, est.tienda, hoy()); }

  // ---------- Pestañas y barra de estado ----------
  function pintarTabs() {
    $('#tabs').innerHTML = VISTAS.map(function (v, i) {
      return '<li><button type="button" role="tab" id="t-' + v[0] + '" aria-controls="v-' + v[0] + '" aria-selected="' + (v[0] === vista) + '" tabindex="' + (v[0] === vista ? 0 : -1) + '" data-v="' + v[0] + '"><span class="n">' + (i + 1) + '.</span> ' + v[1] + '</button></li>';
    }).join('');
  }
  function ir(v) { vista = v; pintarTabs(); VISTAS.forEach(function (x) { $('#v-' + x[0]).hidden = x[0] !== v; }); pintar(); }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) ir(b.dataset.v); });
  $('#tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var i = VISTAS.findIndex(function (x) { return x[0] === vista; }) + (e.key === 'ArrowRight' ? 1 : -1);
    i = (i + VISTAS.length) % VISTAS.length; ir(VISTAS[i][0]); $('#t-' + VISTAS[i][0]).focus();
  });
  function pintarEstado() {
    if (!est.pedidos.length) { $('#estado').innerHTML = '<span>' + esc(L().nombre) + ' · aún no hay ventas. Agrégalas en «Ventas» o prueba el ejemplo.</span>'; return; }
    var e = P.exposicion(est.pedidos, est.tienda, hoy()), urg = 0;
    est.pedidos.forEach(function (p) { if (calc(p).alertas.some(function (a) { return a.nivel === 'error'; })) urg++; });
    var h = '<span class="pill a">' + plata(e.abierto + e.sinIniciar) + ' todavía devolvible</span>';
    if (e.nAlargados) h += '<span class="pill e">' + e.nAlargados + (e.nAlargados === 1 ? ' pedido con plazo alargado' : ' pedidos con plazo alargado') + '</span>';
    if (urg) h += '<span class="pill e">' + urg + (urg === 1 ? ' con error o reembolso vencido' : ' con errores o reembolsos vencidos') + '</span>';
    var activas = est.casos.filter(function (k) { var c = P.calcularCaso(k, buscar(k.pedidoId), est.tienda, hoy()); return c.etapa !== 'cerrado' && c.etapa !== 'fuera-de-plazo' && c.etapa !== 'fuera-de-garantia' && c.etapa !== 'sin-derecho'; }).length;
    if (activas) h += '<span class="pill a">' + activas + (activas === 1 ? ' solicitud activa' : ' solicitudes activas') + '</span>';
    h += '<span class="pill k">' + plata(e.firme) + ' firme</span>';
    $('#estado').innerHTML = h;
  }
  function pintar() { ({ tienda: vTienda, ventas: vVentas, plazos: vPlazos, solicitudes: vSolicitudes, dinero: vDinero, politica: vPolitica, informe: vInforme })[vista](); pintarEstado(); }

  // ---------- 1. Tu tienda ----------
  function campo(id, et, v, extra) { return '<div><label for="' + id + '">' + et + '</label><input id="' + id + '" value="' + esc(v) + '"' + (extra || '') + '></div>'; }
  function vTienda() {
    var t = est.tienda, es = t.pais === 'ES', Ly = L();
    var h = '<h2>Tu tienda</h2><p class="sub">Las reglas cambian según el país desde el que vendes y según si cumples un paso formal que casi nadie conoce.</p>';
    h += '<fieldset style="border:0;padding:0;margin:12px 0 0"><legend style="font-weight:700;margin-bottom:6px">¿Desde qué país vendes?</legend><div class="radios">' +
      '<label><input type="radio" name="pais" value="CL"' + (es ? '' : ' checked') + '> Chile</label>' +
      '<label><input type="radio" name="pais" value="ES"' + (es ? ' checked' : '') + '> España</label></div></fieldset>';
    h += '<div class="reglas">' +
      '<div class="regla-c"><b>' + Ly.diasBase + ' días</b><span>' + (es ? 'naturales para desistir, desde que el cliente recibe el último producto del pedido' : 'corridos para retractarse, desde que el cliente recibe el producto') + ' · ' + esc(Ly.citaRetracto) + '</span></div>' +
      '<div class="regla-c"><b>' + (es ? '+12 meses' : '90 días') + '</b><span>' + (es ? 'si no informaste del derecho ni entregaste el formulario' : 'si no enviaste la confirmación escrita con copia del contrato') + ' · ' + esc(Ly.citaAlargue) + '</span></div>' +
      '<div class="regla-c"><b>' + Ly.reembolsoDias + ' días</b><span>para devolver el dinero desde que el cliente te avisa · ' + esc(Ly.citaReembolso) + '</span></div></div>';
    h += '<h3>El paso formal</h3>';
    if (es) h += '<div class="radios" role="radiogroup" aria-label="Informas del desistimiento"><label><input type="radio" name="paso" value="si"' + (t.informa !== false ? ' checked' : '') + '> Sí: antes de la compra informo del derecho y entrego el formulario de desistimiento</label><label><input type="radio" name="paso" value="no"' + (t.informa === false ? ' checked' : '') + '> No, o no estoy seguro</label></div>';
    else h += '<div class="radios" role="radiogroup" aria-label="Envías confirmación escrita"><label><input type="radio" name="paso" value="si"' + (t.confirmacion !== false ? ' checked' : '') + '> Sí: después de cada venta envío por escrito la confirmación con una copia completa de las condiciones</label><label><input type="radio" name="paso" value="no"' + (t.confirmacion === false ? ' checked' : '') + '> No, o no estoy seguro</label></div>';
    h += '<p class="sub">' + (es ? 'Si no lo haces, el plazo de 14 días se alarga 12 meses (art. 105). Si lo informas después, corren 14 días desde que el cliente recibe la información.' : 'Un correo automático de «gracias por tu compra» sin las condiciones no basta: la ley pide una copia íntegra, clara y legible del contrato (art. 12 A).') + ' Puedes corregirlo pedido por pedido en «Ventas».</p>';
    h += '<h3>Datos para tu política</h3><div class="grid">' + campo('t-nombre', 'Nombre de la tienda', t.nombre) + campo('t-id', es ? 'NIF' : 'RUT', t.id) + campo('t-correo', 'Correo para devoluciones', t.correo, ' type="email"') +
      campo('t-dir', 'Dirección', t.direccion) + campo('t-web', 'Web o red social', t.web) +
      '<div><label for="t-costo">¿Quién paga el envío de vuelta?</label><select id="t-costo"><option value="cliente"' + (t.costoDevolucion !== 'tienda' ? ' selected' : '') + '>El cliente</option><option value="tienda"' + (t.costoDevolucion === 'tienda' ? ' selected' : '') + '>La tienda</option></select></div>' +
      campo('t-extra', 'Días extra que regalas (opcional)', t.diasExtra || '', ' inputmode="numeric"') + '</div>';
    h += '<p class="sub">Los días extra solo aparecen en tu política: los plazos legales de la pestaña «Plazos» no cambian.</p>';
    h += '<div class="acc"><button class="b prim" type="button" data-ir="ventas">Seguir a Ventas</button></div>';
    $('#v-tienda').innerHTML = h;
  }
  $('#v-tienda').addEventListener('change', function (e) {
    var t = est.tienda, el = e.target;
    if (el.name === 'pais') { t.pais = el.value; cambio(); vTienda(); aviso('Reglas de ' + L().nombre + ' activadas.'); return; }
    if (el.name === 'paso') { if (t.pais === 'ES') t.informa = el.value === 'si'; else t.confirmacion = el.value === 'si'; cambio(); return; }
  });
  $('#v-tienda').addEventListener('input', function (e) {
    var m = { 't-nombre': 'nombre', 't-id': 'id', 't-correo': 'correo', 't-dir': 'direccion', 't-web': 'web', 't-costo': 'costoDevolucion', 't-extra': 'diasExtra' }[e.target.id];
    if (m) { est.tienda[m] = e.target.value; cambio(); }
  });

  // ---------- 2. Ventas ----------
  function opcionesExclusion(v) {
    var ex = L().exclusiones, h = '<option value="">Ninguna</option>';
    Object.keys(ex).forEach(function (k) { h += '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + esc(ex[k].texto) + '</option>'; });
    if (v && !ex[v]) h += '<option value="' + esc(v) + '" selected>(no corresponde a este país)</option>';
    return h;
  }
  function formPedido(p) {
    var es = est.tienda.pais === 'ES', sel = function (v, o) { return v === o ? ' selected' : ''; };
    return '<form class="form-ped" id="f-ped" data-id="' + esc(p.id) + '"><h3 style="margin-top:0">' + (buscar(p.id) ? 'Editar venta ' + esc(p.numero) : 'Nueva venta') + '</h3><div class="grid">' +
      campo('p-numero', 'N° de pedido', p.numero) + campo('p-cliente', 'Cliente', p.cliente) + campo('p-monto', 'Monto', p.monto, ' inputmode="decimal"') +
      '<div><label for="p-compra">Fecha de compra</label><input type="date" id="p-compra" value="' + esc(p.fechaCompra) + '" required></div>' +
      '<div><label for="p-recep">Fecha en que lo recibió</label><input type="date" id="p-recep" value="' + esc(p.fechaRecepcion) + '"></div>' +
      '<div><label for="p-tipo">Qué vendiste</label><select id="p-tipo"><option value="bien"' + sel(p.tipo, 'bien') + '>Producto</option><option value="servicio"' + sel(p.tipo, 'servicio') + '>Servicio</option><option value="digital"' + sel(p.tipo, 'digital') + '>Contenido digital</option></select></div>' +
      '<div><label for="p-canal">Dónde compró</label><select id="p-canal"><option value="distancia"' + sel(p.canal, 'distancia') + '>Internet, WhatsApp, redes o catálogo</option>' + (es ? '' : '<option value="presencial-sin-acceso"' + sel(p.canal, 'presencial-sin-acceso') + '>En el local, sin ver el producto</option>') + '<option value="presencial"' + sel(p.canal, 'presencial') + '>En el local, viendo el producto</option></select></div>' +
      '<div><label for="p-excl">Excepción legal</label><select id="p-excl">' + opcionesExclusion(p.exclusion) + '</select></div>' +
      '<div><label for="p-paso">' + (es ? '¿Informaste del desistimiento?' : '¿Enviaste la confirmación escrita?') + '</label><select id="p-paso"><option value=""' + sel(p.paso, '') + '>Según lo que dice la tienda</option><option value="si"' + sel(p.paso, 'si') + '>Sí, en este pedido</option><option value="no"' + sel(p.paso, 'no') + '>No, en este pedido</option></select></div>' +
      campo('p-gar', 'Garantía propia en meses (opcional)', p.garantiaMeses, ' inputmode="numeric"') +
      '<div><label for="p-retr">El cliente pidió devolver el</label><input type="date" id="p-retr" value="' + esc(p.fechaRetracto) + '"></div>' +
      '<div><label class="check"><input type="checkbox" id="p-reemb"' + (p.reembolsado ? ' checked' : '') + '> Ya le devolví el dinero</label>' + (es ? '<label class="check"><input type="checkbox" id="p-2mano"' + (p.segundaMano ? ' checked' : '') + '> Producto de segunda mano</label>' : '') + '</div>' +
      '</div><div><label for="p-notas">Notas</label><input id="p-notas" value="' + esc(p.notas) + '"></div>' +
      '<div class="acc"><button class="b prim" type="submit">Guardar venta</button><button class="b" type="button" id="p-cancelar">Cancelar</button></div></form>';
  }
  function leerForm() {
    var p = Object.assign({}, buscar(editando.id) || editando), v = function (id) { var el = $('#' + id); return el ? el.value.trim() : ''; };
    p.numero = v('p-numero'); p.cliente = v('p-cliente'); p.monto = v('p-monto') === '' ? '' : (P.num(v('p-monto')) == null ? v('p-monto') : P.num(v('p-monto')));
    p.fechaCompra = v('p-compra'); p.fechaRecepcion = v('p-recep'); p.tipo = v('p-tipo'); p.canal = v('p-canal'); p.exclusion = v('p-excl'); p.paso = v('p-paso');
    p.garantiaMeses = v('p-gar'); p.fechaRetracto = v('p-retr'); p.reembolsado = $('#p-reemb').checked; p.segundaMano = $('#p-2mano') ? $('#p-2mano').checked : false; p.notas = v('p-notas');
    return p;
  }
  function vVentas() {
    var h = '<h2>Ventas</h2><p class="sub">Anota cada venta con su fecha de compra y la fecha en que el cliente la recibió. También puedes subir la planilla de pedidos de tu tienda (CSV) o pegarla.</p>';
    h += '<div class="acc"><button class="b prim" type="button" id="nueva">Agregar venta</button><label class="b archivo">Subir planilla CSV<input type="file" id="imp-csv" accept=".csv,text/csv,.txt"></label><button class="b" type="button" id="ver-pegar" aria-expanded="false" aria-controls="pegar">Pegar desde la planilla</button></div>';
    h += '<div id="pegar" hidden><label for="txt-csv">Copia las filas de tu planilla, con la fila de encabezados, y pégalas aquí</label><textarea id="txt-csv" placeholder="pedido;cliente;fecha;entrega;total&#10;1001;Ana;27-11-2026;30-11-2026;12990"></textarea><div class="acc"><button class="b" type="button" id="imp-pegado">Importar lo pegado</button></div></div>';
    h += '<div class="grid"><div><label for="imp-plat">Formato del archivo</label><select id="imp-plat"><option value="auto">Detectar solo</option><option value="shopify">Shopify (Pedidos › Exportar)</option><option value="woocommerce">WooCommerce (Analytics › Pedidos › Descargar)</option><option value="generico">Otra planilla</option></select></div>' +
      '<div><label for="imp-transito">Días de despacho a entrega (opcional)</label><input id="imp-transito" inputmode="numeric" placeholder="por ejemplo 3"></div></div>';
    h += '<p class="sub">Shopify y WooCommerce se reconocen por sus encabezados en inglés. Shopify trae la fecha de despacho («Fulfilled at»), no la de entrega: si indicas los días de tránsito, la recepción se estima y queda marcada para que la confirmes. En otras planillas reconoce número de pedido, cliente, fecha de compra, fecha de entrega o recepción y total. Si un pedido aparece en varias filas (una por producto), queda como una sola venta.</p>';
    h += '<div id="form-zona">' + (editando ? formPedido(editando) : '') + '</div>';
    if (!est.pedidos.length) h += '<p class="vacio">Todavía no hay ventas. Usa «Probar con un ejemplo» abajo para ver cómo funciona.</p>';
    else {
      h += '<div class="tabla"><table><thead><tr><th>Pedido</th><th>Cliente</th><th>Compra</th><th>Recibido</th><th class="num">Monto</th><th>Plazo</th><th><span class="saltar">Acciones</span></th></tr></thead><tbody>';
      est.pedidos.slice().sort(function (a, b) { return (b.fechaCompra || '').localeCompare(a.fechaCompra || ''); }).forEach(function (p) {
        var c = calc(p);
        h += '<tr><td>' + esc(p.numero) + '</td><td>' + esc(p.cliente) + '</td><td>' + esc(P.fechaCorta(p.fechaCompra) || p.fechaCompra) + '</td><td>' + (p.fechaRecepcion ? esc(P.fechaCorta(p.fechaRecepcion)) : '<button class="b chico" type="button" data-recibido="' + esc(p.id) + '">Recibido hoy</button>') + '</td><td class="num">' + plata(c.monto) + '</td><td><span class="tag t-' + c.retracto.estado + '">' + esc(ETQ[c.retracto.estado] || '—') + '</span></td>' +
          '<td><button class="b chico" type="button" data-editar="' + esc(p.id) + '">Editar</button> <button class="b chico" type="button" data-quitar="' + esc(p.id) + '" aria-label="Quitar venta ' + esc(p.numero) + '">Quitar</button></td></tr>';
      });
      h += '</tbody></table></div>';
    }
    $('#v-ventas').innerHTML = h;
  }
  function importarTexto(texto) {
    var plat = $('#imp-plat') ? $('#imp-plat').value : 'auto', tr = $('#imp-transito') ? $('#imp-transito').value : '';
    var r = P.importarVentas(texto, { plataforma: plat, diasTransito: tr });
    var existentes = {}; est.pedidos.forEach(function (p) { if (p.numero) existentes[p.numero] = true; });
    var nuevos = r.pedidos.filter(function (p) { return !p.numero || !existentes[p.numero]; }), repetidos = r.pedidos.length - nuevos.length;
    if (nuevos.length) { est.pedidos = est.pedidos.concat(nuevos); cambio(); }
    vVentas();
    var msg = (nuevos.length ? 'Importé ' + nuevos.length + (nuevos.length === 1 ? ' venta' : ' ventas') + ' desde ' + (P.PLATAFORMAS[r.plataforma] || 'la planilla') + '.' : 'No importé ninguna venta nueva.') + (repetidos ? ' ' + repetidos + ' ya estaban (mismo número de pedido) y no se duplicaron.' : '');
    if (r.errores.length) aviso(msg + '\n' + r.errores.slice(0, 6).map(function (x) { return x.texto; }).join('\n') + (r.errores.length > 6 ? '\n… y ' + (r.errores.length - 6) + ' avisos más.' : ''), !nuevos.length);
    else aviso(msg + ' Revisa la pestaña «Plazos».');
  }
  $('#v-ventas').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'nueva') { editando = P.pedidoVacio(hoy()); vVentas(); $('#p-numero').focus(); return; }
    if (b.id === 'p-cancelar') { editando = null; vVentas(); return; }
    if (b.id === 'ver-pegar') { var z = $('#pegar'); z.hidden = !z.hidden; b.setAttribute('aria-expanded', String(!z.hidden)); if (!z.hidden) $('#txt-csv').focus(); return; }
    if (b.id === 'imp-pegado') { importarTexto($('#txt-csv').value); return; }
    if (b.dataset.editar) { editando = Object.assign({}, buscar(b.dataset.editar)); vVentas(); $('#p-numero').focus(); return; }
    if (b.dataset.recibido) { var p = buscar(b.dataset.recibido); p.fechaRecepcion = hoy(); p.recepcionEstimada = false; cambio(); vVentas(); aviso('Marcado como recibido hoy: el plazo empezó a correr.'); return; }
    if (b.dataset.quitar) { var q = buscar(b.dataset.quitar); if (confirm('¿Quitar la venta ' + (q.numero || '') + ' y sus solicitudes? No se puede deshacer, salvo con un respaldo.')) { est.pedidos = est.pedidos.filter(function (x) { return x.id !== q.id; }); est.casos = est.casos.filter(function (k) { return k.pedidoId !== q.id; }); cambio(); vVentas(); } }
  });
  $('#v-ventas').addEventListener('submit', function (e) {
    e.preventDefault();
    var p = leerForm();
    if (!P.esFecha(p.fechaCompra)) { aviso('Falta la fecha de compra.', true); $('#p-compra').focus(); return; }
    var previo = buscar(p.id);
    if (previo && previo.fechaRecepcion !== p.fechaRecepcion) p.recepcionEstimada = false;
    // Si se anota o cambia la devolución desde aquí, se refleja en «Solicitudes»
    if (p.fechaRetracto) { var kc = est.casos.filter(function (k) { return k.pedidoId === p.id && k.tipo === 'desistimiento'; })[0]; if (!kc) { kc = P.casoVacio(p.id, 'desistimiento', p.fechaRetracto); est.casos.push(kc); } kc.fechaSolicitud = p.fechaRetracto; if (p.reembolsado && !kc.fechaReembolso) kc.fechaReembolso = hoy(); if (!p.reembolsado) kc.fechaReembolso = ''; }
    else est.casos = est.casos.filter(function (k) { return !(k.pedidoId === p.id && k.tipo === 'desistimiento'); });
    var i = est.pedidos.findIndex(function (x) { return x.id === p.id; });
    if (i >= 0) est.pedidos[i] = p; else est.pedidos.push(p);
    editando = null; cambio(); vVentas();
    var c = calc(p);
    aviso('Venta guardada. ' + (c.retracto.finPrudente ? 'El plazo vence el ' + P.fechaCorta(c.retracto.finPrudente) + '.' : ETQ[c.retracto.estado] + '.'));
  });
  $('#v-ventas').addEventListener('change', function (e) {
    if (e.target.id !== 'imp-csv' || !e.target.files[0]) return;
    var f = e.target.files[0], r = new FileReader();
    r.onload = function () { importarTexto(String(r.result)); };
    r.onerror = function () { aviso('No se pudo leer el archivo.', true); };
    r.readAsText(f);
  });

  // ---------- 3. Plazos ----------
  var FILTROS = [['todos', 'Todos'], ['abierto', 'Abiertos'], ['semana', 'Vencen en 7 días'], ['sin-iniciar', 'Sin recibir'], ['alargado', 'Plazo alargado'], ['ejercido', 'Devoluciones pedidas'], ['cerrado', 'Cerrados']];
  function pasa(c) {
    var R = c.retracto;
    switch (filtro) {
      case 'abierto': return R.estado === 'abierto';
      case 'semana': return R.estado === 'abierto' && R.diasRestantes <= 7;
      case 'sin-iniciar': return R.estado === 'sin-iniciar';
      case 'alargado': return R.alargado;
      case 'ejercido': return R.estado === 'ejercido';
      case 'cerrado': return R.estado === 'cerrado' || R.estado === 'no-aplica' || R.estado === 'excluido';
      default: return true;
    }
  }
  function vPlazos() {
    var Ly = L(), h = '<h2>Plazos por pedido</h2><p class="sub">Para cada venta: hasta qué día puede ' + (est.tienda.pais === 'ES' ? 'desistir' : 'retractarse') + ' tu cliente, hasta cuándo responde la garantía legal y qué revisar. Cada aviso lleva el artículo que lo respalda.</p>';
    if (!est.pedidos.length) { $('#v-plazos').innerHTML = h + '<p class="vacio">Agrega ventas en la pestaña anterior.</p>'; return; }
    h += '<div class="filtros" role="group" aria-label="Filtrar">' + FILTROS.map(function (f) { return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (filtro === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>';
    var lista = est.pedidos.map(function (p) { return { p: p, c: calc(p) }; }).filter(function (x) { return pasa(x.c); });
    var orden = { 'ejercido': 0, 'abierto': 1, 'sin-iniciar': 2, 'excluido': 3, 'no-aplica': 4, 'cerrado': 5 };
    var pos = function (x) { return orden.hasOwnProperty(x) ? orden[x] : 9; };
    lista.sort(function (a, b) { var d = pos(a.c.retracto.estado) - pos(b.c.retracto.estado); return d || (a.c.retracto.finPrudente || '9').localeCompare(b.c.retracto.finPrudente || '9'); });
    if (!lista.length) h += '<p class="vacio">Ningún pedido en este filtro.</p>';
    lista.forEach(function (x) {
      var p = x.p, c = x.c, R = c.retracto, G = c.garantia, est_ = R.estado || 'sin-iniciar';
      h += '<article class="item ' + est_ + '"><div class="fila"><div><b>Pedido ' + esc(p.numero || 's/n') + '</b>' + (p.cliente ? ' · ' + esc(p.cliente) : '') + ' <span class="tag t-' + est_ + '">' + esc(ETQ[est_] || '—') + '</span>' + (R.alargado ? ' <span class="tag t-ejercido">Alargado</span>' : '') + '</div><span class="monto">' + plata(c.monto) + '</span></div>';
      h += '<div class="datos">';
      if (R.estado === 'abierto') h += '<span>' + (Ly.palabra === 'retracto' ? 'Retracto' : 'Desistimiento') + ' hasta el <b>' + esc(P.fechaLarga(R.finPrudente)) + '</b> (' + (R.diasRestantes === 0 ? 'vence hoy' : R.diasRestantes === 1 ? 'queda 1 día' : 'quedan ' + R.diasRestantes + ' días') + ')</span>';
      else if (R.estado === 'cerrado') h += '<span>Plazo cerrado el ' + esc(P.fechaCorta(R.finPrudente)) + '</span>';
      else if (R.estado === 'sin-iniciar') h += '<span>El plazo empieza cuando el cliente lo reciba</span>';
      else if (R.estado === 'no-aplica' || R.estado === 'excluido') h += '<span>' + esc(R.motivo) + '</span>';
      if (c.reembolso) h += '<span>Pidió devolver el ' + esc(P.fechaCorta(c.reembolso.pedido)) + (c.reembolso.dentroDePlazo ? ' · reembolso <b>antes del ' + esc(P.fechaCorta(c.reembolso.antesDe)) + '</b>' + (c.reembolso.reembolsado ? ' (hecho)' : '') : ' · fuera de plazo') + '</span>';
      if (c.reembolso && c.reembolso.devolucionCliente && c.reembolso.dentroDePlazo) h += '<span>El cliente debe devolver el producto antes del ' + esc(P.fechaCorta(c.reembolso.devolucionCliente)) + '</span>';
      if (G.aplica && G.fin) h += '<span>Garantía legal hasta el <b>' + esc(P.fechaCorta(G.fin)) + '</b></span>';
      else if (!G.aplica) h += '<span>' + esc(G.nota) + '</span>';
      h += '</div>';
      if (R.cita && R.aplica) h += '<p class="sub">Base: ' + esc(R.cita) + (G.aplica ? ' · ' + esc(G.cita) : '') + '</p>';
      if (c.alertas.length) h += '<ul class="alertas">' + c.alertas.map(function (a) { return '<li class="' + a.nivel + '">' + esc(a.texto) + (a.cita ? '<small>' + esc(a.cita) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
      h += '<div class="acc">';
      if (R.estado === 'sin-iniciar' && p.tipo === 'bien') h += '<button class="b chico" type="button" data-recibido="' + esc(p.id) + '">Lo recibió hoy</button>';
      if (R.estado === 'abierto') h += '<button class="b chico" type="button" data-pidio="' + esc(p.id) + '">Pidió devolver hoy</button>';
      if (R.estado === 'ejercido') h += '<button class="b chico" type="button" data-ver-sol="' + esc(p.id) + '">Ver la solicitud</button>';
      if (G.aplica && G.fin && G.vigente) h += '<button class="b chico" type="button" data-gar="' + esc(p.id) + '">Reclamo de garantía</button>';
      if (R.alargado || est.tienda.pais === 'CL') h += '<button class="b chico" type="button" data-conf="' + esc(p.id) + '">Copiar mensaje de confirmación</button>';
      h += '</div></article>';
    });
    $('#v-plazos').innerHTML = h;
  }
  $('#v-plazos').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filtro = b.dataset.f; vPlazos(); return; }
    var p = buscar(b.dataset.recibido || b.dataset.pidio || b.dataset.verSol || b.dataset.gar || b.dataset.conf); if (!p) return;
    if (b.dataset.recibido) { p.fechaRecepcion = hoy(); p.recepcionEstimada = false; cambio(); vPlazos(); aviso('Plazo iniciado hoy.'); }
    else if (b.dataset.pidio) { abrirCaso(p.id, 'desistimiento'); cambio(); filtroCaso = 'activas'; ir('solicitudes'); var c = calc(p); aviso('Solicitud abierta. Devuelve el dinero antes del ' + P.fechaCorta(c.reembolso.antesDe) + '. Empieza por enviarle el acuse de recibo.'); }
    else if (b.dataset.verSol) { migrar(); filtroCaso = 'todas'; ir('solicitudes'); }
    else if (b.dataset.gar) { abrirCaso(p.id, 'garantia'); cambio(); filtroCaso = 'activas'; ir('solicitudes'); aviso('Reclamo de garantía abierto para el pedido ' + (p.numero || '') + '.'); }
    else if (b.dataset.conf) copiar(P.mensajeConfirmacion(est.tienda, p), 'Mensaje copiado. Adjunta tus condiciones completas al enviarlo.');
  });

  // ---------- 4. Solicitudes (fase 2) ----------
  var FILTROS_SOL = [['activas', 'Activas'], ['desistimiento', 'Devoluciones'], ['garantia', 'Garantías'], ['cerradas', 'Cerradas'], ['todas', 'Todas']];
  function opcionesPedido(sel) {
    return est.pedidos.slice().sort(function (a, b) { return (b.fechaCompra || '').localeCompare(a.fechaCompra || ''); }).map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc((p.numero || 's/n') + (p.cliente ? ' · ' + p.cliente : '') + ' · ' + P.fechaCorta(p.fechaCompra)) + '</option>';
    }).join('');
  }
  function fechaCampo(id, et, v) { return '<div><label for="' + id + '">' + et + '</label><input type="date" id="' + id + '" value="' + esc(v) + '"></div>'; }
  function vSolicitudes() {
    var es = est.tienda.pais === 'ES', Ly = L();
    var h = '<h2>Solicitudes de devolución y garantía</h2><p class="sub">Cada vez que un cliente pide devolver o reclama una falla, ábrela aquí: Plazo Abierto calcula hasta cuándo debes reembolsar' + (es ? ', hasta cuándo debe devolverte el producto y cuándo puedes retener el dinero' : '') + ', y te da el mensaje para cada paso.</p>';
    if (!est.pedidos.length) { $('#v-solicitudes').innerHTML = h + '<p class="vacio">Primero agrega ventas.</p>'; return; }
    h += '<div class="acc"><button class="b prim" type="button" id="sol-nueva">Nueva solicitud</button><button class="b" type="button" id="sol-ics">Agendar vencimientos (.ics)</button></div>';
    if (nuevaSol) {
      h += '<form class="form-ped" id="f-sol"><h3 style="margin-top:0">Nueva solicitud</h3><div class="grid">' +
        '<div><label for="s-ped">Pedido</label><select id="s-ped" required>' + opcionesPedido(nuevaSol.pedidoId) + '</select></div>' +
        '<div><label for="s-tipo">Qué pide</label><select id="s-tipo"><option value="desistimiento"' + (nuevaSol.tipo === 'desistimiento' ? ' selected' : '') + '>' + (es ? 'Desistir (devolver sin motivo)' : 'Retractarse (devolver sin motivo)') + '</option><option value="garantia"' + (nuevaSol.tipo === 'garantia' ? ' selected' : '') + '>Garantía (el producto falla)</option></select></div>' +
        fechaCampo('s-fecha', 'Fecha de la solicitud', nuevaSol.fechaSolicitud) +
        '<div><label for="s-canal">Por dónde llegó</label><select id="s-canal">' + Object.keys(CANALES).map(function (k) { return '<option value="' + k + '">' + CANALES[k] + '</option>'; }).join('') + '</select></div>' +
        '<div style="grid-column:1/-1"><label for="s-motivo">Motivo que dio el cliente (opcional)</label><input id="s-motivo"></div>' +
        '</div><div class="acc"><button class="b prim" type="submit">Abrir solicitud</button><button class="b" type="button" id="s-cancelar">Cancelar</button></div></form>';
    }
    h += '<div class="filtros" role="group" aria-label="Filtrar solicitudes">' + FILTROS_SOL.map(function (f) { return '<button type="button" data-fs="' + f[0] + '" aria-pressed="' + (filtroCaso === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>';
    var lista = est.casos.map(function (k) { var p = buscar(k.pedidoId); return { k: k, p: p, c: P.calcularCaso(k, p, est.tienda, hoy()) }; }).filter(function (x) {
      var fin = x.c.etapa === 'cerrado' || x.c.etapa === 'fuera-de-plazo' || x.c.etapa === 'fuera-de-garantia' || x.c.etapa === 'sin-derecho';
      switch (filtroCaso) { case 'activas': return !fin; case 'cerradas': return fin; case 'desistimiento': case 'garantia': return x.k.tipo === filtroCaso; default: return true; }
    });
    lista.sort(function (a, b) { var va = a.c.pasos.some(function (s) { return s.vencido; }) ? 0 : 1, vb = b.c.pasos.some(function (s) { return s.vencido; }) ? 0 : 1; return va - vb || (a.c.limite || '9').localeCompare(b.c.limite || '9') || b.k.fechaSolicitud.localeCompare(a.k.fechaSolicitud); });
    if (!lista.length) h += '<p class="vacio">' + (est.casos.length ? 'Ninguna solicitud en este filtro.' : 'Todavía no hay solicitudes. Ábrelas desde «Plazos» con «Pidió devolver hoy» o «Reclamo de garantía», o con «Nueva solicitud».') + '</p>';
    lista.forEach(function (x) {
      var k = x.k, p = x.p || {}, c = x.c, gar = k.tipo === 'garantia', remedios = P.REMEDIOS[c.pais] || P.REMEDIOS.CL;
      h += '<article class="item ' + esc(c.etapa) + '" aria-label="Solicitud del pedido ' + esc(p.numero || '') + '"><div class="fila"><div><b>' + (gar ? 'Garantía' : (es ? 'Desistimiento' : 'Retracto')) + ' · pedido ' + esc(p.numero || 's/n') + '</b>' + (p.cliente ? ' · ' + esc(p.cliente) : '') + ' <span class="tag t-' + esc(c.etapa) + '">' + esc(P.ETAPAS[c.etapa] || c.etapa) + '</span></div><span class="monto">' + plata(P.num(p.monto)) + '</span></div>';
      h += '<div class="datos"><span>Pedida el <b>' + esc(P.fechaCorta(k.fechaSolicitud)) + '</b> por ' + esc(CANALES[k.canal] || k.canal) + '</span>' + (k.motivo ? '<span>Motivo: ' + esc(k.motivo) + '</span>' : '') + (gar && c.limite ? '<span>Garantía legal hasta el ' + esc(P.fechaCorta(c.limite)) + '</span>' : '') + '</div>';
      if (c.pasos.length) h += '<ol class="pasos-caso">' + c.pasos.map(function (s) { return '<li class="' + (s.hecho ? 'hecho' : s.vencido ? 'vencido' : '') + '"><span>' + esc(s.texto) + (s.fecha && s.codigo !== 'acuse' ? ' · <b>a más tardar el ' + esc(P.fechaCorta(s.fecha)) + '</b>' : '') + (s.codigo === 'acuse' && k.acuse ? ' · enviado: ' + esc(P.esFecha(k.acuse) ? P.fechaCorta(k.acuse) : k.acuse) : '') + (s.cita ? '<small>' + esc(s.cita) + '</small>' : '') + '</span></li>'; }).join('') + '</ol>';
      if (c.alertas.length) h += '<ul class="alertas">' + c.alertas.map(function (a) { return '<li class="' + a.nivel + '">' + esc(a.texto) + (a.cita ? '<small>' + esc(a.cita) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
      if (k.notas) h += '<p class="sub">Nota: ' + esc(k.notas) + '</p>';
      h += '<div class="acc">';
      var cerrado = c.etapa === 'cerrado';
      if (!k.acuse && !cerrado) h += '<button class="b chico" type="button" data-k="acuse" data-id="' + esc(k.id) + '">Acuse enviado</button>';
      if (!cerrado && p.tipo !== 'servicio' && !k.fechaProductoRecibido && c.etapa !== 'fuera-de-plazo' && c.etapa !== 'sin-derecho') h += '<button class="b chico" type="button" data-k="producto" data-id="' + esc(k.id) + '">Producto recibido hoy</button>';
      if (!cerrado && es && !gar && !k.fechaProductoRecibido && !k.fechaPruebaEnvio && p.tipo === 'bien' && c.dentroDePlazo) h += '<button class="b chico" type="button" data-k="prueba" data-id="' + esc(k.id) + '">Me mandó la prueba de envío</button>';
      if (!gar && c.dentroDePlazo && !k.fechaReembolso) h += '<button class="b chico" type="button" data-k="reembolso" data-id="' + esc(k.id) + '">Reembolsé hoy</button>';
      if (gar && !k.fechaCierre && c.dentroDePlazo !== false) h += '<label class="sr" for="rem-' + esc(k.id) + '">Solución</label><select id="rem-' + esc(k.id) + '" data-rem="' + esc(k.id) + '" style="width:auto;min-height:36px;padding:4px 8px"><option value="">Solución…</option>' + Object.keys(remedios).map(function (r) { return '<option value="' + r + '"' + (k.remedio === r ? ' selected' : '') + '>' + esc(remedios[r]) + '</option>'; }).join('') + '</select><button class="b chico" type="button" data-k="cerrar" data-id="' + esc(k.id) + '">Solucionado hoy</button>';
      if ((c.etapa === 'fuera-de-plazo' || c.etapa === 'fuera-de-garantia' || c.etapa === 'sin-derecho') && !k.fechaCierre) h += '<button class="b chico" type="button" data-k="cerrar" data-id="' + esc(k.id) + '">Cerrar</button>';
      h += '<button class="b chico" type="button" data-k="editar" data-id="' + esc(k.id) + '" aria-expanded="false">Fechas y notas</button><button class="b chico" type="button" data-k="quitar" data-id="' + esc(k.id) + '">Quitar</button></div>';
      var msgs = [['acuse', 'Acuse de recibo']];
      if (!gar && c.dentroDePlazo && p.tipo === 'bien') msgs.push(['devolver', 'Cómo devolver']);
      if (!gar && k.fechaReembolso) msgs.push(['reembolso', 'Reembolso hecho']);
      if (c.dentroDePlazo === false) msgs.push(['fuera', 'Fuera de plazo']);
      if (gar && c.dentroDePlazo !== false) msgs.push(['solucion', 'Solución']);
      h += '<div class="mensajes" aria-label="Copiar mensaje para el cliente"><span class="sub">Copiar mensaje:</span>' + msgs.map(function (m) { return '<button class="b chico" type="button" data-msg="' + m[0] + '" data-id="' + esc(k.id) + '">' + m[1] + '</button>'; }).join('') + '</div>';
      h += '<div id="ed-' + esc(k.id) + '" hidden class="form-ped"><div class="grid">' + fechaCampo('e-sol-' + k.id, 'Fecha de la solicitud', k.fechaSolicitud) + fechaCampo('e-prod-' + k.id, 'Producto recibido', k.fechaProductoRecibido) + (es && !gar ? fechaCampo('e-prue-' + k.id, 'Prueba de envío recibida', k.fechaPruebaEnvio) : '') + (gar ? fechaCampo('e-cie-' + k.id, 'Solucionado el', k.fechaCierre) : fechaCampo('e-ree-' + k.id, 'Reembolsado el', k.fechaReembolso)) +
        '<div><label for="e-mot-' + esc(k.id) + '">Motivo</label><input id="e-mot-' + esc(k.id) + '" value="' + esc(k.motivo) + '"></div><div><label for="e-not-' + esc(k.id) + '">Notas</label><input id="e-not-' + esc(k.id) + '" value="' + esc(k.notas) + '"></div>' + (gar ? '<div style="grid-column:1/-1"><label for="e-res-' + esc(k.id) + '">Detalle de la solución (va en el mensaje)</label><input id="e-res-' + esc(k.id) + '" value="' + esc(k.resultado) + '"></div>' : '') +
        '</div><div class="acc"><button class="b prim chico" type="button" data-k="guardar" data-id="' + esc(k.id) + '">Guardar cambios</button></div></div>';
      h += '</article>';
    });
    $('#v-solicitudes').innerHTML = h;
  }
  $('#v-solicitudes').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sol-nueva') { nuevaSol = P.casoVacio(est.pedidos[0] && est.pedidos[0].id, 'desistimiento', hoy()); vSolicitudes(); $('#s-ped').focus(); return; }
    if (b.id === 's-cancelar') { nuevaSol = null; vSolicitudes(); return; }
    if (b.id === 'sol-ics') { descargarICS(); return; }
    if (b.dataset.fs) { filtroCaso = b.dataset.fs; vSolicitudes(); return; }
    var k = buscarCaso(b.dataset.id); if (!k) return;
    var p = buscar(k.pedidoId);
    if (b.dataset.msg) { copiar(P.mensajeCaso(b.dataset.msg, k, p, est.tienda, hoy()), 'Mensaje copiado. Pégalo en el correo o en WhatsApp.'); return; }
    switch (b.dataset.k) {
      case 'acuse': k.acuse = ahoraLegible(); aviso('Acuse marcado como enviado (' + k.acuse + ').'); break;
      case 'producto': k.fechaProductoRecibido = hoy(); aviso('Producto recibido: ' + (k.tipo === 'garantia' ? 'revísalo y elige la solución.' : 'ahora reembolsa.')); break;
      case 'prueba': k.fechaPruebaEnvio = hoy(); aviso('Prueba de envío anotada: ya no puedes retener el reembolso.'); break;
      case 'reembolso': k.fechaReembolso = hoy(); aviso('Reembolso anotado. Copia el mensaje «Reembolso hecho» para avisarle.'); break;
      case 'cerrar': k.fechaCierre = hoy(); var sr = document.getElementById('rem-' + k.id); if (sr && sr.value) k.remedio = sr.value; aviso('Solicitud cerrada.'); break;
      case 'editar': var z = document.getElementById('ed-' + k.id); z.hidden = !z.hidden; b.setAttribute('aria-expanded', String(!z.hidden)); return;
      case 'guardar':
        var v = function (id) { var el = document.getElementById(id + '-' + k.id); return el ? el.value.trim() : null; }, ff = { 'e-sol': 'fechaSolicitud', 'e-prod': 'fechaProductoRecibido', 'e-prue': 'fechaPruebaEnvio', 'e-cie': 'fechaCierre', 'e-ree': 'fechaReembolso', 'e-mot': 'motivo', 'e-not': 'notas', 'e-res': 'resultado' };
        if (!P.esFecha(v('e-sol'))) { aviso('La fecha de la solicitud no es válida.', true); return; }
        Object.keys(ff).forEach(function (id) { var x = v(id); if (x !== null) k[ff[id]] = x; });
        aviso('Solicitud actualizada.'); break;
      case 'quitar': if (!confirm('¿Quitar esta solicitud? La venta se mantiene.')) return; est.casos = est.casos.filter(function (x) { return x.id !== k.id; }); if (k.tipo === 'desistimiento' && p) { p.fechaRetracto = ''; p.reembolsado = false; } cambio(); vSolicitudes(); return;
      default: return;
    }
    sincronizar(k); cambio(); vSolicitudes();
  });
  $('#v-solicitudes').addEventListener('change', function (e) { var k = buscarCaso(e.target.dataset.rem); if (k) { k.remedio = e.target.value; cambio(); } });
  $('#v-solicitudes').addEventListener('submit', function (e) {
    e.preventDefault();
    var pid = $('#s-ped').value, f = $('#s-fecha').value, tipo = $('#s-tipo').value;
    if (!buscar(pid)) { aviso('Elige el pedido.', true); return; }
    if (!P.esFecha(f)) { aviso('Falta la fecha de la solicitud.', true); $('#s-fecha').focus(); return; }
    if (tipo === 'desistimiento' && est.casos.some(function (x) { return x.pedidoId === pid && x.tipo === 'desistimiento'; })) { aviso('Ese pedido ya tiene una solicitud de devolución. Edítala en la lista.', true); return; }
    var k = P.casoVacio(pid, tipo, f); k.canal = $('#s-canal').value; k.motivo = $('#s-motivo').value.trim();
    est.casos.push(k); sincronizar(k); nuevaSol = null; filtroCaso = 'activas'; cambio(); vSolicitudes();
    var c = P.calcularCaso(k, buscar(pid), est.tienda, hoy());
    aviso(c.dentroDePlazo === false ? 'Solicitud abierta, pero llegó fuera del plazo legal.' : 'Solicitud abierta. Primer paso: envía el acuse de recibo.');
  });
  function descargarICS() {
    var ev = P.eventosCalendario(est, hoy());
    if (!ev.length) { aviso('No hay vencimientos futuros para agendar.', true); return; }
    descargar('plazo-abierto-vencimientos-' + hoy() + '.ics', P.generarICS(est, hoy()), 'text/calendar;charset=utf-8');
    aviso(ev.length + (ev.length === 1 ? ' vencimiento listo' : ' vencimientos listos') + ' para tu calendario. Ábrelo con Google Calendar, Outlook o el calendario del teléfono.');
  }

  // ---------- 5. Dinero en juego ----------
  function vDinero() {
    var h = '<h2>Dinero en juego</h2><p class="sub">Lo que vendiste se divide en dinero que el cliente todavía puede pedir de vuelta y dinero firme. El calendario muestra qué semana se libera cada parte.</p>';
    if (!est.pedidos.length) { $('#v-dinero').innerHTML = h + '<p class="vacio">Agrega ventas para ver tu exposición.</p>'; return; }
    var e = P.exposicion(est.pedidos, est.tienda, hoy()), total = e.abierto + e.sinIniciar + e.enDevolucion + e.firme || 1;
    h += '<div class="kpis"><div class="kpi"><b>' + plata(e.abierto) + '</b><span>con plazo abierto (' + e.nAbiertos + (e.nAbiertos === 1 ? ' pedido' : ' pedidos') + ')</span></div>' +
      '<div class="kpi"><b>' + plata(e.sinIniciar) + '</b><span>sin recibir: su plazo ni siquiera empieza (' + e.nSinIniciar + ')</span></div>' +
      '<div class="kpi"><b>' + plata(e.enDevolucion) + '</b><span>en devolución pedida, por reembolsar</span></div>' +
      '<div class="kpi"><b>' + plata(e.firme) + '</b><span>firme: plazo cerrado o sin derecho legal</span></div></div>';
    h += '<div class="barra" role="img" aria-label="' + Math.round(e.firme / total * 100) + ' % del dinero ya es firme"><i style="width:' + Math.round(e.firme / total * 100) + '%"></i></div><p class="sub">' + Math.round(e.firme / total * 100) + ' % de lo vendido ya es firme.' + (e.sinMonto ? ' ' + e.sinMonto + (e.sinMonto === 1 ? ' venta sin monto no se cuenta.' : ' ventas sin monto no se cuentan.') : '') + '</p>';
    if (e.porAlargue > 0) h += '<div class="alerta-grande"><b>' + plata(e.porAlargue) + ' ya serían firmes</b> si hubieras ' + (est.tienda.pais === 'ES' ? 'informado del desistimiento y entregado el formulario' : 'enviado la confirmación escrita con copia del contrato') + '. Ese dinero sigue devolvible por el plazo alargado. ' + (est.tienda.pais === 'ES' ? 'Si informas ahora, a cada cliente le quedan 14 días desde que reciba la información (art. 105.2).' : 'Envía la confirmación desde ahora en cada venta: el mensaje está en «Política y mensajes».') + '</div>';
    else if (e.nAlargados) h += '<div class="alerta-grande">' + e.nAlargados + (e.nAlargados === 1 ? ' pedido tiene' : ' pedidos tienen') + ' el plazo alargado. Todavía no te cuesta nada, pero lo hará cuando pasen los primeros ' + L().diasBase + ' días.</div>';
    h += '<h3>Calendario: cuándo se libera el dinero abierto</h3>';
    if (!e.semanas.length) h += '<p class="vacio">No hay plazos abiertos con fecha.' + (e.sinIniciar ? ' Anota la recepción de los pedidos sin recibir para ver cuándo se liberan.' : '') + '</p>';
    else {
      var max = Math.max.apply(null, e.semanas.map(function (s) { return s.monto; })) || 1;
      h += '<div class="tabla"><table><thead><tr><th>Semana</th><th class="num">Pedidos</th><th>Se libera</th><th class="num">Firme acumulado</th></tr></thead><tbody>' + e.semanas.map(function (s) {
        return '<tr><td>' + esc(P.fechaCorta(s.desde)) + ' al ' + esc(P.fechaCorta(s.hasta)) + '</td><td class="num">' + s.pedidos + '</td><td><div class="semana-barra"><i style="width:' + Math.max(2, Math.round(s.monto / max * 140)) + 'px" aria-hidden="true"></i>' + plata(s.monto) + '</div></td><td class="num">' + plata(s.firmeAcumulado) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      h += '<p class="sub">El último plazo abierto vence el <b>' + esc(P.fechaLarga(e.ultimoCierre)) + '</b>. Los pedidos sin recibir no están en el calendario porque su plazo aún no empieza.</p>';
    }
    h += '<div class="acc"><button class="b" type="button" id="din-ics">Agendar vencimientos en mi calendario (.ics)</button></div><p class="sub">Un evento por cada plazo que vence, cada reembolso pendiente' + (est.tienda.pais === 'ES' ? ', cada devolución que te debe el cliente y la entrada en vigor del botón de desistimiento' : '') + ', con aviso la tarde anterior.</p>';
    $('#v-dinero').innerHTML = h;
  }

  // ---------- 5. Política y mensajes ----------
  function vPolitica() {
    var t = est.tienda, es = t.pais === 'ES', pol = P.politica(t);
    var h = '<h2>Política y mensajes</h2><p class="sub">Textos listos con tus datos. Los corchetes marcan lo que falta completar en «Tu tienda». Revísalos con tu asesor antes de publicarlos.</p>';
    h += '<h3>Política de ' + (es ? 'devoluciones y desistimiento' : 'cambios, devoluciones y retracto') + '</h3><label for="txt-pol" class="saltar">Texto de la política</label><textarea class="texto" id="txt-pol" readonly>' + esc(pol.texto) + '</textarea>';
    h += '<div class="acc"><button class="b prim" type="button" data-copia="txt-pol">Copiar política</button><button class="b" type="button" id="desc-pol">Descargar (.txt)</button></div>';
    if (es) {
      h += '<h3>Formulario de desistimiento</h3><p class="sub">La ley pide entregarlo con la información precontractual (art. 97.1.j). Es el modelo del anexo B con tus datos.</p><label for="txt-form" class="saltar">Formulario</label><textarea class="texto" id="txt-form" readonly style="min-height:200px">' + esc(P.formularioDesistimiento(t)) + '</textarea><div class="acc"><button class="b" type="button" data-copia="txt-form">Copiar formulario</button></div>';
      var faltan = P.diasEntre(hoy(), P.VIGENCIA_106BIS);
      h += '<div class="alerta-grande"><b>Desde el 25 de enero de 2027' + (faltan > 0 ? ' (en ' + faltan + ' días)' : '') + '</b>, si vendes por una web o una aplicación necesitas un botón «<b>desistir del contrato aquí</b>» visible durante todo el plazo, un paso «<b>confirmar desistimiento</b>» y un acuse de recibo con fecha y hora. No puede pedir más datos que el nombre, el pedido y el medio para enviar la confirmación. Lo agrega el <a href="https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-24702">Real Decreto-ley 44/2026</a> (art. 106 bis). <b>Ojo:</b> al 30-11-2026 ese real decreto-ley todavía debe convalidarse en el Congreso y hay asociaciones que piden no hacerlo por otras partes del texto; si decae, la fecha puede cambiar, pero la obligación viene de la Directiva (UE) 2023/2673 y llegará igual.</div>';
      h += '<h3 id="kit">Kit del botón «desistir del contrato aquí»</h3><p class="sub">Un bloque de HTML que pegas en tu web (página de pedidos, pie o página de devoluciones). Pide solo los tres datos que permite la ley, tiene el paso de confirmación y le entrega al cliente su acuse con fecha y hora, para guardar.</p>';
      h += '<div class="grid"><div><label for="kit-color">Color del botón</label><input id="kit-color" type="color" value="' + esc(kitOpc.color) + '"></div><div style="grid-column:span 2"><label for="kit-dest">Dirección que recibe la declaración (opcional, https)</label><input id="kit-dest" inputmode="url" placeholder="https://tu-tienda.es/desistimiento" value="' + esc(kitOpc.endpoint) + '"></div></div>';
      h += '<p class="sub">Sin esa dirección, el cliente ve su acuse y un enlace para enviarte la declaración por correo a ' + esc(t.correo || '[tu correo, complétalo en «Tu tienda»]') + '. <b>Límite honesto:</b> sin un servidor tuyo, Plazo Abierto no puede garantizar que el correo te llegue ni enviar el acuse a la bandeja del cliente; para eso usa la dirección https de tu tienda o tu plataforma. Shopify y WooCommerce pueden traer su propia función: revísala antes.</p>';
      var kit = P.kit106bis(t, kitOpc);
      h += '<label for="txt-kit">Código para pegar</label><textarea class="texto" id="txt-kit" readonly style="min-height:160px;font-family:ui-monospace,Consolas,monospace;font-size:.78rem">' + esc(kit) + '</textarea><div class="acc"><button class="b prim" type="button" data-copia="txt-kit">Copiar código</button><button class="b" type="button" id="desc-kit">Descargar (.html)</button></div>';
      h += '<h3>Vista previa (puedes probarlo aquí)</h3><iframe class="vista" title="Vista previa del botón de desistimiento" sandbox="allow-scripts allow-downloads" srcdoc="' + esc('<!doctype html><meta charset="utf-8"><body style="margin:16px">' + kit) + '"></iframe>';
      h += '<h3>Lista de verificación del art. 106 bis</h3><ul class="checklist">' + P.CHECK_106BIS.map(function (c) { return '<li><label class="check"><input type="checkbox" data-chk="' + c[0] + '"' + ((t.check106 || {})[c[0]] ? ' checked' : '') + '> ' + esc(c[1]) + '</label><small>Art. ' + esc(c[2]) + '</small></li>'; }).join('') + '</ul>';
      var hechos = P.CHECK_106BIS.filter(function (c) { return (t.check106 || {})[c[0]]; }).length;
      h += '<p class="sub">' + hechos + ' de ' + P.CHECK_106BIS.length + ' puntos revisados en tu tienda.</p>';
    }
    var ej = est.pedidos[0] || { numero: '1001', cliente: 'Ana', fechaCompra: hoy() };
    h += '<h3>Mensaje de confirmación después de cada venta</h3><p class="sub">' + (es ? 'Acompáñalo de las condiciones completas y del formulario.' : 'Este es el paso que evita que el retracto se alargue a 90 días: adjunta siempre la copia completa de las condiciones de la venta (art. 12 A).') + '</p><label for="txt-conf" class="saltar">Mensaje de confirmación</label><textarea class="texto" id="txt-conf" readonly style="min-height:120px">' + esc(P.mensajeConfirmacion(t, ej)) + '</textarea><div class="acc"><button class="b" type="button" data-copia="txt-conf">Copiar mensaje</button></div>';
    $('#v-politica').innerHTML = h;
  }
  $('#v-politica').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.copia) copiar($('#' + b.dataset.copia).value, 'Texto copiado.');
    if (b.id === 'desc-pol') descargar('politica-devoluciones.txt', P.politica(est.tienda).texto, 'text/plain;charset=utf-8');
    if (b.id === 'desc-kit') descargar('boton-desistimiento.html', '<!doctype html>\n<html lang="es"><meta charset="utf-8"><title>Desistir del contrato</title><body>\n' + P.kit106bis(est.tienda, kitOpc) + '\n</body></html>', 'text/html;charset=utf-8');
  });
  $('#v-politica').addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.chk) { est.tienda.check106 = Object.assign({}, est.tienda.check106 || {}); est.tienda.check106[el.dataset.chk] = el.checked; cambio(); vPolitica(); var c = document.querySelector('[data-chk="' + el.dataset.chk + '"]'); if (c) c.focus(); return; }
    if (el.id === 'kit-color' || el.id === 'kit-dest') {
      var dest = $('#kit-dest').value.trim();
      if (dest && !/^https:\/\/[^\s"'<>]+$/.test(dest)) { aviso('La dirección debe empezar con https:// (se ignora hasta corregirla).', true); }
      kitOpc = { color: $('#kit-color').value, endpoint: dest }; vPolitica(); var f = $('#' + el.id); if (f) f.focus();
    }
  });
  $('#v-dinero').addEventListener('click', function (e) { if (e.target.closest('#din-ics')) descargarICS(); });

  // ---------- 7. Informe mensual ----------
  function mesesDisponibles() {
    var m = {}; m[hoy().slice(0, 7)] = true;
    est.pedidos.forEach(function (p) { if (P.esFecha(p.fechaCompra)) m[p.fechaCompra.slice(0, 7)] = true; });
    est.casos.forEach(function (k) { if (P.esFecha(k.fechaSolicitud)) m[k.fechaSolicitud.slice(0, 7)] = true; });
    return Object.keys(m).sort().reverse();
  }
  function vInforme() {
    var meses = mesesDisponibles();
    if (!mesInf || meses.indexOf(mesInf) === -1) mesInf = meses[0];
    var I = P.informeMensual(est, mesInf, hoy()), es = est.tienda.pais === 'ES', pal = es ? 'desistimientos' : 'retractos';
    var h = '<div class="inf-cab"><div><h2>Informe de devoluciones · ' + esc(P.nombreMes(mesInf)) + '</h2><p class="sub">' + esc(est.tienda.nombre || 'Tu tienda') + ' · ' + esc(L().nombre) + ' · generado el ' + esc(P.fechaCorta(hoy())) + '</p></div>' +
      '<div class="acc noimp" style="margin:0"><label class="sr" for="inf-mes">Mes</label><select id="inf-mes" style="width:auto">' + meses.map(function (m) { return '<option value="' + m + '"' + (m === mesInf ? ' selected' : '') + '>' + esc(P.nombreMes(m)) + '</option>'; }).join('') + '</select><button class="b prim" type="button" id="inf-imp">Imprimir o guardar en PDF</button></div></div>';
    h += '<div class="kpis"><div class="kpi"><b>' + I.ventas.n + '</b><span>ventas del mes · ' + plata(I.ventas.monto) + '</span></div>' +
      '<div class="kpi"><b>' + Math.round(I.tasa * 1000) / 10 + ' %</b><span>tasa de devolución (' + I.devueltas.n + ' ' + pal + ' en plazo, ' + plata(I.devueltas.monto) + ')</span></div>' +
      '<div class="kpi"><b>' + (I.solicitudes.desistimiento + I.solicitudes.garantia) + '</b><span>solicitudes recibidas: ' + I.solicitudes.desistimiento + ' ' + pal + ' y ' + I.solicitudes.garantia + ' de garantía</span></div>' +
      '<div class="kpi"><b>' + I.reembolsos.aTiempo + ' / ' + I.reembolsos.hechos + '</b><span>reembolsos hechos a tiempo' + (I.reembolsos.pendientes ? ' · ' + I.reembolsos.pendientes + ' pendientes' : '') + (I.reembolsos.vencidos ? ' · ' + I.reembolsos.vencidos + ' vencidos' : '') + '</span></div></div>';
    h += '<div class="tabla"><table><caption class="sr">Detalle del mes</caption><tbody>' +
      '<tr><th>Solicitudes abiertas / cerradas</th><td class="num">' + I.solicitudes.abiertas + ' / ' + I.solicitudes.cerradas + '</td></tr>' +
      '<tr><th>Solicitudes que llegaron fuera de plazo</th><td class="num">' + I.solicitudes.fueraDePlazo + '</td></tr>' +
      '<tr><th>Reembolsos hechos tarde</th><td class="num">' + I.reembolsos.tarde + '</td></tr>' +
      '<tr><th>Ventas del mes con plazo alargado</th><td class="num">' + I.alargados + '</td></tr>' +
      '<tr><th>Ventas del mes sin fecha de recepción</th><td class="num">' + I.sinRecepcion + '</td></tr>' +
      '<tr><th>Hoy, dinero todavía devolvible (todas las ventas)</th><td class="num">' + plata(I.exposicion.abierto + I.exposicion.sinIniciar + I.exposicion.enDevolucion) + '</td></tr>' +
      '<tr><th>Hoy, dinero firme (todas las ventas)</th><td class="num">' + plata(I.exposicion.firme) + '</td></tr></tbody></table></div>';
    h += '<h3>Qué hacer</h3><ul class="inf-recs">' + I.recomendaciones.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>';
    h += '<p class="sub">La tasa de devolución considera las ventas del mes con ' + (es ? 'desistimiento' : 'retracto') + ' pedido dentro de plazo. Plazo Abierto calcula con las reglas de ' + esc(L().norma) + '; no reemplaza la revisión de un abogado.</p>';
    $('#v-informe').innerHTML = h;
  }
  $('#v-informe').addEventListener('change', function (e) { if (e.target.id === 'inf-mes') { mesInf = e.target.value; vInforme(); $('#inf-mes').focus(); } });
  $('#v-informe').addEventListener('click', function (e) {
    if (!e.target.closest('#inf-imp')) return;
    document.body.classList.add('imprimiendo'); window.print();
  });
  window.addEventListener('afterprint', function () { document.body.classList.remove('imprimiendo'); });
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir); });

  // ---------- Respaldo ----------
  $('#ejemplo').addEventListener('click', function () {
    if (est.pedidos.length && !confirm('El ejemplo reemplaza tus ventas actuales. ¿Seguir? (Exporta un respaldo antes si las quieres conservar.)')) return;
    est = P.ejemplo(hoy(), est.tienda.pais); est.casos.forEach(sincronizar); editando = null; nuevaSol = null; filtro = 'todos'; filtroCaso = 'activas'; cambio(); ir('plazos'); aviso('Ejemplo de ' + L().nombre + ' cargado con 10 ventas y 2 solicitudes. Mira también «Solicitudes» e «Informe», y cambia el país en «Tu tienda» para ver el otro caso.');
  });
  $('#exp-json').addEventListener('click', function () { descargar('plazo-abierto-respaldo-' + hoy() + '.json', P.respaldo(est), 'application/json'); });
  $('#exp-csv').addEventListener('click', function () {
    if (!est.pedidos.length) { aviso('No hay ventas para exportar.', true); return; }
    descargar('plazo-abierto-plazos-' + hoy() + '.csv', '﻿' + P.exportarCSV(est.pedidos, est.tienda, hoy()), 'text/csv;charset=utf-8');
  });
  $('#exp-ics').addEventListener('click', descargarICS);
  $('#imp-json').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () { try { est = P.leerRespaldo(String(r.result)); migrar(); editando = null; nuevaSol = null; cambio(); ir('plazos'); aviso('Respaldo importado: ' + est.pedidos.length + ' ventas.'); } catch (err) { aviso(err.message, true); } e.target.value = ''; };
    r.readAsText(f);
  });
  $('#borrar').addEventListener('click', function () {
    if (!confirm('¿Borrar la tienda y todas las ventas de este navegador? No se puede deshacer.')) return;
    est = { tienda: P.tiendaVacia(), pedidos: [], casos: [] }; editando = null; nuevaSol = null; try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ } ir('tienda'); aviso('Datos borrados de este navegador.');
  });

  est = cargar(); if (!est.casos) est.casos = []; migrar();
  pintarTabs(); ir(est.pedidos.length ? 'plazos' : 'tienda');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* sin conexión sin caché */ });
})();
