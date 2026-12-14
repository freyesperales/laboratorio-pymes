/* Pedido en Chat · interfaz. Plataforma 014 del Laboratorio Pymes. */
(function () {
  'use strict';
  var P = window.PedidoEnChat, h = P.htmlSeguro;
  var CLAVE = 'lab014';
  var VISTAS = [['hoy', 'Hoy'], ['nuevo', 'Nuevo pedido'], ['pedidos', 'Pedidos'], ['despachos', 'Despachos'], ['resumen', 'Resumen'], ['chat', 'Importar chat'], ['catalogo', 'Catálogo'], ['negocio', 'Tu negocio'], ['cambio', 'Qué cambió']];
  var vista = 'hoy';
  var est = P.estadoVacio();
  // Borrador del pedido que se está armando o editando
  var bor = null, ultimoLeido = null, msgTxt = '';
  var filtro = 'abiertos', busca = '';
  var dlgPedido = null;
  var fechaRuta = '', periodo = '4';
  var chatEst = null; // { archivo, chat, vendedor, candidatos }

  function $(s) { return document.querySelector(s); }
  function hoy() { return P.hoyISO(); }
  function cod() { return est.negocio.pais || 'CL'; }
  function $$(n) { return P.dinero(n, cod()); }
  function guardar() {
    try { localStorage.setItem(CLAVE, P.respaldo(est, hoy())); }
    catch (e) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); }
  }
  function cargar() {
    try { var t = localStorage.getItem(CLAVE); if (t) est = P.leerRespaldo(t); }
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
  function buscarPedido(id) { return est.pedidos.filter(function (p) { return p.id === id; })[0]; }
  function tagEstado(e) { return '<span class="tag t-' + P.ESTADOS[e].clase + '">' + h(P.ESTADOS[e].nombre) + '</span>'; }
  function tagPago(t) {
    if (t.total <= 0) return '';
    return t.estadoPago === 'pagado' ? '<span class="tag t-entr">Pagado</span>' : t.estadoPago === 'parcial' ? '<span class="tag t-prep">Abono · falta ' + h($$(t.saldo)) + '</span>' : '<span class="tag t-nuevo">Sin pago</span>';
  }

  function pintarCuenta() {
    var d = Math.round((new Date(P.FECHAS.finGracia + 'T12:00:00') - new Date(hoy() + 'T12:00:00')) / 864e5);
    $('#cuenta').textContent = d > 0 ? '⏳ Quedan ' + d + ' días para cerrar en la app los pedidos que ya tenías aceptados' : '⏳ La app ya no gestiona pedidos: todo pasa por el chat';
  }

  // ---------- Pestañas ----------
  function pintarTabs() {
    var t = P.tablero(est.pedidos, est.catalogo, hoy(), cod());
    var cuentas = { hoy: t.porConfirmar.length + t.atrasados.length || '', pedidos: est.pedidos.filter(P.abierto).length || '', catalogo: est.catalogo.length || '' };
    $('#tabs').innerHTML = VISTAS.map(function (v, i) {
      var n = cuentas[v[0]] ? ' <span class="cnt">' + cuentas[v[0]] + '</span>' : '';
      return '<li><button type="button" role="tab" id="t-' + v[0] + '" aria-controls="v-' + v[0] + '" aria-selected="' + (v[0] === vista) + '" tabindex="' + (v[0] === vista ? 0 : -1) + '" data-v="' + v[0] + '"><span class="n">' + (i + 1) + '.</span> ' + v[1] + n + '</button></li>';
    }).join('');
  }
  function ir(v, foco) {
    vista = v;
    VISTAS.forEach(function (x) { $('#v-' + x[0]).hidden = x[0] !== v; });
    pintarTabs(); pintar();
    if (foco) $('#t-' + v).focus();
  }
  function pintar() { ({ hoy: pintarHoy, nuevo: pintarNuevo, pedidos: pintarPedidos, despachos: pintarDespachos, resumen: pintarResumen, chat: pintarChat, catalogo: pintarCatalogo, negocio: pintarNegocio, cambio: pintarCambio })[vista](); }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-v]'); if (b) ir(b.dataset.v); });
  $('#tabs').addEventListener('keydown', function (e) {
    var i = VISTAS.map(function (x) { return x[0]; }).indexOf(vista), n = VISTAS.length;
    if (e.key === 'ArrowRight') { ir(VISTAS[(i + 1) % n][0], true); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { ir(VISTAS[(i + n - 1) % n][0], true); e.preventDefault(); }
  });

  // ---------- Tarjeta de pedido (se usa en Hoy y en Pedidos) ----------
  function tarjeta(p) {
    var t = P.totales(p, cod()), sig = P.siguienteEstado(p.estado);
    var atras = P.abierto(p) && p.entrega.fecha && p.entrega.fecha < hoy();
    var entrega = (p.entrega.tipo === 'despacho' ? '🚚 Despacho' + (p.entrega.direccion ? ': ' + h(p.entrega.direccion) : '') : '🏪 Retiro') + (p.entrega.fecha ? ' · ' + h(P.fechaLarga(p.entrega.fecha)) : '');
    var nombresSig = { confirmado: 'Marcar confirmado', preparado: 'Marcar preparado', despachado: p.entrega.tipo === 'despacho' ? 'Marcar en camino' : 'Marcar listo para retiro', entregado: 'Marcar entregado' };
    return '<article class="item ' + P.ESTADOS[p.estado].clase + (atras ? ' atras' : '') + '" data-id="' + h(p.id) + '">' +
      '<div class="fila"><div><b>' + h(p.id) + '</b> · ' + h(p.cliente.nombre || 'Sin nombre') + ' ' + tagEstado(p.estado) + tagPago(t) + (atras ? '<span class="tag t-nuevo">Atrasado</span>' : '') + '</div><span class="monto">' + h($$(t.total)) + '</span></div>' +
      '<p class="sub">' + p.lineas.map(function (l) { return h(l.cantidad + ' × ' + l.nombre); }).join(' · ') + '</p>' +
      '<p class="sub">' + entrega + (p.pago.medio ? ' · 💳 ' + h(p.pago.medio) : '') + '</p>' +
      '<div class="acc chica">' +
      (sig && p.estado !== 'cancelado' ? '<button class="b chico prim" type="button" data-acc="avanzar" data-a="' + sig + '">' + nombresSig[sig] + '</button>' : '') +
      (P.abierto(p) && t.saldo > 0 ? '<button class="b chico" type="button" data-acc="pago">Registrar pago</button>' : '') +
      '<button class="b chico" type="button" data-acc="mensaje">Mensaje</button>' +
      '<button class="b chico" type="button" data-acc="editar">Editar</button>' +
      (P.abierto(p) ? '<button class="b chico" type="button" data-acc="cancelar">Cancelar</button>' : '') +
      '</div></article>';
  }
  function accionPedido(e) {
    var b = e.target.closest('button[data-acc]'); if (!b) return;
    var art = b.closest('[data-id]'), p = art && buscarPedido(art.dataset.id); if (!p) return;
    var acc = b.dataset.acc;
    if (acc === 'avanzar') {
      if (b.dataset.a === 'despachado' && p.entrega.tipo === 'despacho' && !p.seguimiento) {
        var s = prompt('Número o enlace de seguimiento del envío (opcional):', '');
        if (s === null) return;
        p.seguimiento = s.trim().slice(0, 300);
      }
      P.cambiarEstado(p, b.dataset.a, hoy()); guardar(); pintarTabs(); pintar();
      var tipo = { confirmado: 'confirmacion', despachado: 'despachado', entregado: 'entregado' }[b.dataset.a];
      if (tipo) abrirMensaje(p, tipo); else aviso(p.id + ': ' + P.ESTADOS[p.estado].nombre.toLowerCase() + '.');
    } else if (acc === 'pago') {
      var t = P.totales(p, cod());
      var v = prompt('¿Cuánto pagó? Falta ' + $$(t.saldo) + '.', String(t.saldo));
      if (v === null) return;
      var m = P.leerPrecio(v, cod());
      if (!(m > 0)) { aviso('Escribe un monto mayor que cero.', true); return; }
      p.pago.pagado = P.redondear(t.pagado + m, cod());
      if (p.estado === 'nuevo') P.cambiarEstado(p, 'confirmado', hoy());
      guardar(); pintarTabs(); pintar(); abrirMensaje(p, 'pago');
    } else if (acc === 'mensaje') abrirMensaje(p, p.estado === 'nuevo' ? 'confirmacion' : P.totales(p, cod()).saldo > 0 ? 'cobro' : p.estado === 'despachado' ? 'despachado' : 'confirmacion');
    else if (acc === 'editar') { bor = JSON.parse(JSON.stringify(p)); bor._editando = true; ultimoLeido = null; msgTxt = ''; ir('nuevo'); }
    else if (acc === 'cancelar') {
      if (!confirm('¿Cancelar el pedido ' + p.id + '? Queda en el historial como cancelado.')) return;
      P.cambiarEstado(p, 'cancelado', hoy()); guardar(); pintarTabs(); pintar(); abrirMensaje(p, 'cancelado');
    }
  }
  $('#v-hoy').addEventListener('click', accionPedido);
  $('#v-pedidos').addEventListener('click', accionPedido);

  // ---------- Hoy ----------
  function pintarHoy() {
    var t = P.tablero(est.pedidos, est.catalogo, hoy(), cod()), el = $('#v-hoy');
    if (!est.pedidos.length) {
      el.innerHTML = '<h2>Hoy</h2><p class="vacio">Todavía no tienes pedidos. ' + (est.catalogo.length ? 'Ve a <b>Nuevo pedido</b> y pega el mensaje de un cliente.' : 'Empieza por <b>Catálogo</b> (basta con nombre y precio) o toca «Probar con un ejemplo».') + '</p>' +
        '<div class="acc"><button class="b prim" type="button" data-ir="' + (est.catalogo.length ? 'nuevo' : 'catalogo') + '">' + (est.catalogo.length ? 'Crear el primer pedido' : 'Cargar mi catálogo') + '</button><button class="b" type="button" data-ej="1">Probar con un ejemplo</button></div>';
      return;
    }
    var html = '<h2>Hoy, ' + h(P.fechaLarga(hoy())) + '</h2>' +
      '<div class="kpis">' +
      '<div class="kpi"><b>' + t.porConfirmar.length + '</b><span>por confirmar</span></div>' +
      '<div class="kpi"><b>' + h($$(t.montoPorCobrar)) + '</b><span>por cobrar en ' + t.porCobrar.length + (t.porCobrar.length === 1 ? ' pedido' : ' pedidos') + ' confirmados</span></div>' +
      '<div class="kpi"><b>' + t.aPreparar.length + '</b><span>por preparar</span></div>' +
      '<div class="kpi"><b>' + t.aDespachar.length + '</b><span>listos para despachar o entregar</span></div>' +
      '</div>';
    if (t.atrasados.length) html += '<div class="err">⚠️ ' + t.atrasados.length + (t.atrasados.length === 1 ? ' pedido tiene' : ' pedidos tienen') + ' la fecha de entrega vencida: ' + t.atrasados.map(function (p) { return h(p.id + ' (' + (p.cliente.nombre || 'sin nombre') + ')'); }).join(', ') + '.</div>';
    if (t.preparacion.length) {
      html += '<h3>Lista de preparación</h3><p class="sub">Todo lo de los pedidos confirmados, sumado por producto. Imprímela o tenla en el teléfono mientras armas.</p><div class="tabla"><table><thead><tr><th>Producto</th><th class="num">Cantidad</th><th>Pedidos</th></tr></thead><tbody>' +
        t.preparacion.map(function (r) { return '<tr><td>' + h(r.nombre) + '</td><td class="num">' + r.cantidad + '</td><td>' + h(r.pedidos.join(', ')) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<div class="acc"><button class="b chico" type="button" id="imprimir">Imprimir la lista</button></div>';
    }
    var corto = t.stock.filter(function (s) { return s.libre < 0; });
    if (corto.length) html += '<div class="err">📦 No te alcanza el stock para lo comprometido: ' + corto.map(function (s) { return h(s.nombre + ' (tienes ' + s.stock + ', comprometidos ' + s.reservado + ')'); }).join('; ') + '.</div>';
    var grupos = [['Por confirmar', t.porConfirmar], ['Con fecha para hoy', t.hoy.filter(function (p) { return t.porConfirmar.indexOf(p) < 0; })], ['Por cobrar', t.porCobrar.filter(function (p) { return t.hoy.indexOf(p) < 0; })], ['Por preparar', t.aPreparar.filter(function (p) { return t.porCobrar.indexOf(p) < 0 && t.hoy.indexOf(p) < 0; })], ['Listos para despachar o entregar', t.aDespachar.filter(function (p) { return t.porCobrar.indexOf(p) < 0 && t.hoy.indexOf(p) < 0; })]];
    grupos.forEach(function (g) { if (g[1].length) html += '<h3>' + g[0] + ' (' + g[1].length + ')</h3>' + g[1].map(tarjeta).join(''); });
    el.innerHTML = html;
  }
  $('#v-hoy').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'imprimir') window.print();
    else if (b.dataset.ir) ir(b.dataset.ir);
    else if (b.dataset.ej) cargarEjemplo();
  });

  // ---------- Nuevo pedido ----------
  function nuevoBorrador() { msgTxt = ''; bor = P.pedidoVacio(est.pedidos, hoy()); if (P.PAISES[cod()].pagos[0]) bor.pago.medio = P.PAISES[cod()].pagos[0]; ultimoLeido = null; }
  function opcionesProducto(sel) {
    return '<option value="">— Producto libre —</option>' + est.catalogo.map(function (p) { return '<option value="' + h(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + h(p.nombre) + ' · ' + h($$(p.precio)) + '</option>'; }).join('');
  }
  function pintarNuevo() {
    if (!bor) nuevoBorrador();
    var el = $('#v-nuevo'), t = P.totales(bor, cod()), pagos = P.PAISES[cod()].pagos;
    var html = '<h2>' + (bor._editando ? 'Editar el pedido ' + h(bor.id) : 'Nuevo pedido ' + h(bor.id)) + '</h2>';
    if (!est.catalogo.length) html += '<p class="sub">⚠️ Aún no cargas tu catálogo: puedes escribir los productos a mano, pero el lector de mensajes necesita el catálogo para reconocerlos. <button class="b chico" type="button" data-ir="catalogo">Cargar catálogo</button></p>';
    html += '<label for="n-msg">1. Pega el mensaje del cliente</label>' +
      '<textarea id="n-msg" rows="4" placeholder="Hola, quiero 2 poleras verdes y una taza azul. ¿Me la mandan a Av. Siempre Viva 742?">' + h(msgTxt) + '</textarea>' +
      '<div class="acc"><button class="b prim" type="button" id="n-leer">Leer mensaje</button><span class="sub">Entiende cantidades en número o en palabras («dos», «media docena», «x2») y nombres en plural o con errores leves.</span></div>';
    if (ultimoLeido) {
      var r = ultimoLeido;
      html += '<div class="' + (r.lineas.length ? 'ok' : 'err') + '">' + (r.lineas.length ? 'Reconocí ' + r.lineas.length + (r.lineas.length === 1 ? ' producto' : ' productos') + '. Revisa los marcados en amarillo.' : 'No reconocí productos del catálogo en el mensaje.') +
        (r.dudas.length ? '\nNo entendí: ' + r.dudas.map(function (d) { return '«' + d + '»'; }).join(', ') + '. Agrégalo a mano si es un producto, o súmalo como alias en el catálogo.' : '') + '</div>';
    }
    html += '<h3>2. Productos</h3>';
    if (bor.lineas.length) {
      html += '<div class="tabla"><table class="lineas"><thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Subtotal</th><th><span class="vh">Quitar</span></th></tr></thead><tbody>' +
        bor.lineas.map(function (l, i) {
          var cls = l.confianza === 'duda' || l.confianza === 'media' ? ' class="dudosa"' : '';
          var nota = l.confianza === 'duda' ? '<div class="sub">⚠️ «' + h(l.texto) + '» calza con varios productos: elige el correcto.</div>' : l.confianza === 'media' ? '<div class="sub">Revisa: «' + h(l.texto) + '»</div>' : '';
          return '<tr' + cls + ' data-i="' + i + '"><td><label class="vh" for="l-p' + i + '">Producto</label><select id="l-p' + i + '" data-campo="producto">' + opcionesProducto(l.productoId) + '</select>' +
            (l.productoId ? '' : '<label class="vh" for="l-n' + i + '">Nombre</label><input id="l-n' + i + '" data-campo="nombre" value="' + h(l.nombre) + '" placeholder="Nombre del producto">') + nota + '</td>' +
            '<td class="num"><label class="vh" for="l-c' + i + '">Cantidad</label><input id="l-c' + i + '" class="corta" type="number" min="0" step="1" inputmode="numeric" data-campo="cantidad" value="' + l.cantidad + '"></td>' +
            '<td class="num"><label class="vh" for="l-v' + i + '">Precio unitario</label><input id="l-v' + i + '" class="media" inputmode="decimal" data-campo="precio" value="' + l.precio + '"></td>' +
            '<td class="num">' + h($$(l.cantidad * l.precio)) + '</td>' +
            '<td><button class="b chico" type="button" data-quitar="' + i + '" aria-label="Quitar ' + h(l.nombre || 'línea') + '">✕</button></td></tr>';
        }).join('') + '</tbody></table></div>';
    } else html += '<p class="vacio">Sin productos todavía.</p>';
    html += '<div class="acc"><button class="b chico" type="button" id="n-linea">+ Agregar producto</button></div>';
    html += '<h3>3. Cliente y entrega</h3><div class="grid dos">' +
      '<div><label for="n-cli">Nombre del cliente</label><input id="n-cli" data-b="cliente.nombre" value="' + h(bor.cliente.nombre) + '" autocomplete="off"></div>' +
      '<div><label for="n-tel">WhatsApp del cliente (opcional)</label><input id="n-tel" data-b="cliente.telefono" value="' + h(bor.cliente.telefono) + '" inputmode="tel" placeholder="' + (cod() === 'ES' ? '+34 600 000 000' : '+56 9 1234 5678') + '"></div>' +
      '<div><label for="n-tipo">Entrega</label><select id="n-tipo" data-b="entrega.tipo"><option value="retiro"' + (bor.entrega.tipo === 'retiro' ? ' selected' : '') + '>Retira en tienda</option><option value="despacho"' + (bor.entrega.tipo === 'despacho' ? ' selected' : '') + '>Despacho</option></select></div>' +
      '<div><label for="n-fecha">Fecha de entrega o retiro</label><input id="n-fecha" type="date" data-b="entrega.fecha" value="' + h(bor.entrega.fecha) + '"></div>' +
      (bor.entrega.tipo === 'despacho' ? '<div><label for="n-dir">Dirección</label><input id="n-dir" data-b="entrega.direccion" value="' + h(bor.entrega.direccion) + '" autocomplete="off"></div>' +
        '<div><label for="n-zona">Comuna o barrio (para la hoja de ruta)</label><input id="n-zona" data-b="entrega.zona" value="' + h(bor.entrega.zona || '') + '" autocomplete="off" placeholder="' + (cod() === 'ES' ? 'Chamberí' : 'Ñuñoa') + '"></div>' +
        '<div><label for="n-envio">Costo del despacho</label><input id="n-envio" inputmode="decimal" data-b="entrega.costo" data-num="1" value="' + (bor.entrega.costo || '') + '" placeholder="0"></div>' : '') +
      '</div>';
    html += '<h3>4. Pago</h3><div class="grid">' +
      '<div><label for="n-medio">Medio de pago</label><select id="n-medio" data-b="pago.medio">' + ['<option value="">Sin definir</option>'].concat(pagos.map(function (m) { return '<option' + (m === bor.pago.medio ? ' selected' : '') + '>' + h(m) + '</option>'; })).join('') + '</select></div>' +
      '<div><label for="n-desc">Descuento (monto)</label><input id="n-desc" inputmode="decimal" data-b="descuento" data-num="1" value="' + (bor.descuento || '') + '" placeholder="0"></div>' +
      '<div><label for="n-pag">Ya pagó (abono o total)</label><input id="n-pag" inputmode="decimal" data-b="pago.pagado" data-num="1" value="' + (bor.pago.pagado || '') + '" placeholder="0"></div>' +
      '</div>' +
      '<label for="n-notas" style="margin-top:12px">Notas internas</label><input id="n-notas" data-b="notas" value="' + h(bor.notas) + '" placeholder="Talla, envoltorio, horario…">';
    html += '<div class="total-box"><span>Subtotal ' + h($$(t.subtotal)) + (t.descuento ? ' · descuento −' + h($$(t.descuento)) : '') + (t.envio ? ' · despacho ' + h($$(t.envio)) : '') + (t.pagado ? ' · pagado ' + h($$(t.pagado)) : '') + '</span><b>Total ' + h($$(t.total)) + (t.pagado && t.saldo ? ' · falta ' + h($$(t.saldo)) : '') + '</b></div>';
    html += '<div class="acc"><button class="b prim" type="button" id="n-guardar">' + (bor._editando ? 'Guardar cambios' : 'Guardar y armar la confirmación') + '</button><button class="b" type="button" id="n-limpiar">' + (bor._editando ? 'Descartar cambios' : 'Empezar de nuevo') + '</button></div>';
    el.innerHTML = html;
  }
  function setRuta(obj, ruta, v) { var k = ruta.split('.'); var o = obj; for (var i = 0; i < k.length - 1; i++) o = o[k[i]]; o[k[k.length - 1]] = v; }
  $('#v-nuevo').addEventListener('change', function (e) {
    var x = e.target;
    if (x.dataset.b) {
      var v = x.dataset.num ? P.leerPrecio(x.value, cod()) : x.value;
      setRuta(bor, x.dataset.b, v);
      if (x.dataset.b === 'entrega.tipo' || x.dataset.num) pintarNuevo();
      else if (x.dataset.b !== 'notas' && x.dataset.b.indexOf('cliente') < 0 && x.dataset.b !== 'entrega.direccion' && x.dataset.b !== 'entrega.zona') pintarNuevo();
      return;
    }
    var tr = x.closest('tr[data-i]'); if (!tr) return;
    var l = bor.lineas[Number(tr.dataset.i)];
    if (x.dataset.campo === 'producto') {
      var p = est.catalogo.filter(function (c) { return c.id === x.value; })[0];
      if (p) { l.productoId = p.id; l.nombre = p.nombre; l.precio = p.precio; } else { l.productoId = null; }
      l.confianza = 'manual'; l.opciones = [];
    } else if (x.dataset.campo === 'cantidad') l.cantidad = Math.max(0, Math.round(Number(x.value) || 0));
    else if (x.dataset.campo === 'precio') l.precio = Math.max(0, P.leerPrecio(x.value, cod()));
    else if (x.dataset.campo === 'nombre') l.nombre = x.value.slice(0, 200);
    pintarNuevo();
    var foco = document.getElementById(x.id); if (foco) foco.focus();
  });
  $('#v-nuevo').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ir) { ir(b.dataset.ir); return; }
    if (b.id === 'n-leer') {
      var txt = $('#n-msg').value.trim(); msgTxt = txt;
      if (!txt) { aviso('Pega primero el mensaje del cliente.', true); $('#n-msg').focus(); return; }
      ultimoLeido = P.leerMensaje(txt, est.catalogo);
      ultimoLeido.lineas.forEach(function (l) { bor.lineas.push({ productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, confianza: l.confianza, texto: l.texto, opciones: l.opciones }); });
      bor.notas = bor.notas || ('Mensaje: ' + txt.replace(/\s+/g, ' ').slice(0, 400));
      pintarNuevo();
      var f = document.querySelector('#v-nuevo .lineas select'); if (f) f.focus();
    } else if (b.id === 'n-linea') { bor.lineas.push({ productoId: null, nombre: '', cantidad: 1, precio: 0, confianza: 'manual' }); pintarNuevo(); var s = document.getElementById('l-p' + (bor.lineas.length - 1)); if (s) s.focus(); }
    else if (b.dataset.quitar != null) { bor.lineas.splice(Number(b.dataset.quitar), 1); pintarNuevo(); }
    else if (b.id === 'n-limpiar') { bor = null; ultimoLeido = null; pintarNuevo(); }
    else if (b.id === 'n-guardar') guardarBorrador();
  });
  function guardarBorrador() {
    // Recoge lo que se escribió sin salir del campo
    document.querySelectorAll('#v-nuevo [data-b]').forEach(function (x) { setRuta(bor, x.dataset.b, x.dataset.num ? P.leerPrecio(x.value, cod()) : x.value); });
    bor.lineas = bor.lineas.filter(function (l) { return (l.nombre || '').trim() && l.cantidad > 0; });
    if (!bor.lineas.length) { aviso('El pedido no tiene productos. Lee un mensaje o agrega un producto.', true); pintarNuevo(); return; }
    if (bor.lineas.some(function (l) { return l.confianza === 'duda'; }) && !confirm('Hay productos que calzan con varias opciones del catálogo y no los revisaste. ¿Guardar igual?')) return;
    var limpio = JSON.parse(JSON.stringify(bor));
    delete limpio._editando;
    limpio.lineas = limpio.lineas.map(function (l) { return { productoId: l.productoId || null, nombre: l.nombre.trim(), cantidad: l.cantidad, precio: l.precio }; });
    var i = est.pedidos.map(function (p) { return p.id; }).indexOf(limpio.id);
    var editando = i >= 0;
    if (editando) est.pedidos[i] = limpio; else est.pedidos.unshift(limpio);
    guardar();
    bor = null; ultimoLeido = null;
    ir(editando ? 'pedidos' : 'hoy');
    if (!editando) abrirMensaje(limpio, 'confirmacion'); else aviso('Pedido ' + limpio.id + ' actualizado.');
  }

  // ---------- Pedidos ----------
  var FILTROS = [['abiertos', 'Abiertos'], ['nuevo', 'Por confirmar'], ['cobrar', 'Por cobrar'], ['confirmado', 'Por preparar'], ['despachado', 'En camino o por retirar'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados'], ['todos', 'Todos']];
  function pasaFiltro(p) {
    if (busca) { var q = P.plegar(busca); if ((P.plegar(p.id + ' ' + p.cliente.nombre + ' ' + p.cliente.telefono + ' ' + p.lineas.map(function (l) { return l.nombre; }).join(' '))).indexOf(q) < 0) return false; }
    if (filtro === 'todos') return true;
    if (filtro === 'abiertos') return P.abierto(p);
    if (filtro === 'cobrar') return P.abierto(p) && P.totales(p, cod()).saldo > 0;
    return p.estado === filtro;
  }
  function pintarPedidos() {
    var el = $('#v-pedidos');
    var lista = est.pedidos.filter(pasaFiltro).sort(function (a, b) { return (a.entrega.fecha || '9999') < (b.entrega.fecha || '9999') ? -1 : (a.entrega.fecha || '9999') > (b.entrega.fecha || '9999') ? 1 : a.id < b.id ? 1 : -1; });
    var html = '<h2>Pedidos</h2>' +
      '<div class="grid dos"><div><label for="p-busca">Buscar por cliente, número o producto</label><input id="p-busca" type="search" value="' + h(busca) + '"></div></div>' +
      '<div class="filtros" role="group" aria-label="Filtrar pedidos">' + FILTROS.map(function (f) { var n = est.pedidos.filter(function (p) { var g = filtro; filtro = f[0]; var r = pasaFiltro(p); filtro = g; return r; }).length; return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (filtro === f[0]) + '">' + f[1] + ' (' + n + ')</button>'; }).join('') + '</div>';
    html += lista.length ? lista.map(tarjeta).join('') : '<p class="vacio">No hay pedidos con este filtro.</p>';
    html += '<h3>Exportar e importar</h3><p class="sub">El CSV trae una fila por producto, con el total, lo pagado y el saldo en la primera fila de cada pedido. Se abre en Excel o Google Sheets.</p>' +
      '<div class="acc"><button class="b" type="button" id="p-csv">Descargar pedidos (CSV)</button><label class="b archivo">Importar pedidos (CSV)<input type="file" id="p-imp" accept=".csv,text/csv"></label></div>';
    el.innerHTML = html;
  }
  $('#v-pedidos').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { filtro = b.dataset.f; pintarPedidos(); var x = document.querySelector('#v-pedidos [data-f="' + filtro + '"]'); if (x) x.focus(); }
    else if (b.id === 'p-csv') { if (!est.pedidos.length) { aviso('No hay pedidos para exportar.', true); return; } descargar('pedidos-' + hoy() + '.csv', P.pedidosACSV(est.pedidos, cod()), 'text/csv;charset=utf-8'); }
  });
  $('#v-pedidos').addEventListener('input', function (e) { if (e.target.id === 'p-busca') { busca = e.target.value; var pos = e.target.selectionStart; pintarPedidos(); var x = $('#p-busca'); x.focus(); x.setSelectionRange(pos, pos); } });
  $('#v-pedidos').addEventListener('change', function (e) {
    if (e.target.id !== 'p-imp' || !e.target.files[0]) return;
    leerArchivo(e.target.files[0], function (txt) {
      var nuevos = P.pedidosDesdeCSV(txt, cod()), ids = {}, agregados = 0, actualizados = 0;
      est.pedidos.forEach(function (p, i) { ids[p.id] = i; });
      nuevos.forEach(function (p) { if (ids[p.id] != null) { est.pedidos[ids[p.id]] = p; actualizados++; } else { est.pedidos.push(p); agregados++; } });
      guardar(); pintarTabs(); pintarPedidos();
      aviso('Importados: ' + agregados + ' pedidos nuevos y ' + actualizados + ' actualizados.');
    });
    e.target.value = '';
  });

  // ---------- Despachos: hoja de ruta y etiquetas ----------
  function pintarDespachos() {
    var el = $('#v-despachos'), f = fechaRuta || hoy(), hr = P.hojaRuta(est.pedidos, f, cod());
    var html = '<h2>Despachos</h2><p class="sub">Los pedidos con despacho que están confirmados o preparados y tienen entrega hasta el día que elijas (o sin fecha), agrupados por comuna o barrio. Escribe la comuna en cada pedido; si no, se toma lo que va después de la última coma de la dirección.</p>' +
      '<div class="grid dos"><div><label for="r-fecha">Despachos hasta el día</label><input id="r-fecha" type="date" value="' + h(f) + '"></div></div>';
    if (!hr.total.paradas) {
      el.innerHTML = html + '<p class="vacio">No hay despachos pendientes hasta esa fecha. Los pedidos con retiro en tienda no aparecen aquí.</p>';
      return;
    }
    html += '<div class="kpis"><div class="kpi"><b>' + hr.total.paradas + '</b><span>' + (hr.total.paradas === 1 ? 'parada' : 'paradas') + ' en ' + hr.zonas.length + (hr.zonas.length === 1 ? ' zona' : ' zonas') + '</span></div>' +
      '<div class="kpi"><b>' + hr.total.unidades + '</b><span>productos a entregar</span></div>' +
      '<div class="kpi"><b>' + h($$(hr.total.cobrar)) + '</b><span>por cobrar al entregar</span></div></div>' +
      '<div class="acc"><button class="b prim" type="button" id="r-imp">Imprimir hoja de ruta</button><button class="b" type="button" id="r-etq">Imprimir etiquetas</button><button class="b" type="button" id="r-csv">Descargar hoja de ruta (CSV)</button></div>';
    var orden = 0;
    hr.zonas.forEach(function (z) {
      html += '<h3>' + h(z.zona) + ' · ' + z.paradas.length + (z.paradas.length === 1 ? ' parada' : ' paradas') + (z.cobrar ? ' · cobrar ' + h($$(z.cobrar)) : '') + '</h3>' +
        '<div class="tabla"><table><thead><tr><th class="num">#</th><th>Pedido</th><th>Cliente</th><th>Dirección</th><th class="num">Prod.</th><th class="num">Cobrar</th></tr></thead><tbody>' +
        z.paradas.map(function (s) {
          return '<tr><td class="num">' + (++orden) + '</td><td>' + h(s.id) + (s.atrasado ? ' <span class="tag t-nuevo">Atrasado</span>' : '') + (s.estado === 'confirmado' ? ' <span class="tag t-conf">Falta preparar</span>' : '') + '</td><td>' + h(s.cliente || 'Sin nombre') + (s.telefono ? '<div class="sub">' + h(s.telefono) + '</div>' : '') + '</td><td>' + h(s.direccion || '—') + '</td><td class="num">' + s.unidades + '</td><td class="num">' + (s.cobrar ? h($$(s.cobrar)) : 'Pagado') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      var enl = P.enlacesMapa(z.paradas);
      if (enl.length) html += '<p class="sub noimp">' + enl.map(function (u, i) { return '<a href="' + h(u) + '" target="_blank" rel="noopener">🗺️ Abrir ' + (enl.length > 1 ? 'tramo ' + (i + 1) : 'la ruta') + ' en Google Maps</a>'; }).join(' · ') + ' <span>(al abrirlo, las direcciones se envían a Google; el orden lo ajustas allá)</span></p>';
    });
    el.innerHTML = html;
  }
  function pintarEtiquetas(hr) {
    var neg = est.negocio, html = '';
    hr.zonas.forEach(function (z) {
      z.paradas.forEach(function (s) {
        html += '<div class="etq"><div class="etq-de">' + h(neg.nombre || 'Remitente') + (neg.retiro ? ' · ' + h(neg.retiro) : '') + '</div>' +
          '<div class="etq-para">' + h(s.cliente || 'Sin nombre') + '</div>' +
          '<div>' + h(s.direccion || '') + '</div><div><b>' + h(z.zona === P.SIN_ZONA ? '' : z.zona) + '</b></div>' +
          (s.telefono ? '<div>Tel. ' + h(s.telefono) + '</div>' : '') +
          '<div class="etq-pie"><b>' + h(s.id) + '</b> · ' + s.unidades + (s.unidades === 1 ? ' producto' : ' productos') + (s.cobrar ? ' · <b>Cobrar ' + h($$(s.cobrar)) + '</b>' : ' · Pagado') + '</div></div>';
      });
    });
    $('#etiquetas').innerHTML = html;
  }
  function imprimirCon(clase) {
    document.body.classList.add(clase);
    var fin = function () { document.body.classList.remove(clase); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    window.print();
    setTimeout(fin, 1500);
  }
  $('#v-despachos').addEventListener('change', function (e) { if (e.target.id === 'r-fecha') { fechaRuta = e.target.value || hoy(); pintarDespachos(); $('#r-fecha').focus(); } });
  $('#v-despachos').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var hr = P.hojaRuta(est.pedidos, fechaRuta || hoy(), cod());
    if (b.id === 'r-imp') imprimirCon('imp-ruta');
    else if (b.id === 'r-etq') { pintarEtiquetas(hr); imprimirCon('imp-etq'); }
    else if (b.id === 'r-csv') descargar('hoja-de-ruta-' + hr.fecha + '.csv', P.hojaRutaACSV(hr), 'text/csv;charset=utf-8');
  });

  // ---------- Resumen: ventas y clientes ----------
  function pintarResumen() {
    var el = $('#v-resumen'), f = hoy();
    var desde = periodo === 'todo' ? '' : P.semanaISO(P.sumarDias(f, -7 * (Number(periodo) - 1))).lunes;
    var r = P.resumenVentas(est.pedidos, cod(), { desde: desde }), cl = P.clientes(est.pedidos, cod(), f);
    var html = '<h2>Resumen de ventas</h2><p class="sub">Cuenta como venta todo pedido confirmado o más avanzado (no los «por confirmar» ni los cancelados), por la fecha en que se creó.</p>' +
      '<div class="filtros" role="group" aria-label="Periodo">' + [['4', 'Últimas 4 semanas'], ['12', 'Últimas 12 semanas'], ['todo', 'Todo']].map(function (x) { return '<button type="button" data-per="' + x[0] + '" aria-pressed="' + (periodo === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
    if (!r.totales.pedidos) {
      el.innerHTML = html + '<p class="vacio">Aún no hay ventas confirmadas en este periodo.</p>';
      return;
    }
    var t = r.totales;
    html += '<div class="kpis"><div class="kpi"><b>' + h($$(t.total)) + '</b><span>vendido en ' + t.pedidos + (t.pedidos === 1 ? ' pedido' : ' pedidos') + '</span></div>' +
      '<div class="kpi"><b>' + h($$(t.ticket)) + '</b><span>ticket promedio</span></div>' +
      '<div class="kpi"><b>' + h($$(t.cobrado)) + '</b><span>cobrado</span></div>' +
      '<div class="kpi"><b>' + h($$(t.porCobrar)) + '</b><span>por cobrar</span></div></div>';
    var max = Math.max.apply(null, r.semanas.map(function (w) { return w.total; }).concat([1]));
    html += '<h3>Por semana</h3><div class="tabla"><table><thead><tr><th>Semana</th><th class="num">Pedidos</th><th class="num">Productos</th><th class="num">Ventas</th><th class="barra-c"><span class="vh">Gráfico</span></th></tr></thead><tbody>' +
      r.semanas.map(function (w) { return '<tr><td>' + h(w.lunes.slice(8, 10) + '-' + w.lunes.slice(5, 7) + ' al ' + w.domingo.slice(8, 10) + '-' + w.domingo.slice(5, 7)) + '</td><td class="num">' + w.pedidos + '</td><td class="num">' + w.unidades + '</td><td class="num">' + h($$(w.total)) + '</td><td class="barra-c" aria-hidden="true"><span class="barra" style="width:' + Math.round(w.total / max * 100) + '%"></span></td></tr>'; }).join('') + '</tbody></table></div>';
    html += '<h3>Por producto</h3><div class="tabla"><table><thead><tr><th>Producto</th><th class="num">Unidades</th><th class="num">Ventas</th><th class="num">% del total</th><th class="num">Pedidos</th></tr></thead><tbody>' +
      r.productos.slice(0, 15).map(function (x) { return '<tr><td>' + h(x.nombre) + '</td><td class="num">' + x.unidades + '</td><td class="num">' + h($$(x.monto)) + '</td><td class="num">' + String(x.participacion).replace('.', ',') + ' %</td><td class="num">' + x.pedidos + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (r.productos.length > 15 ? '<p class="sub">Se muestran los 15 que más venden de ' + r.productos.length + '.</p>' : '');
    var frec = cl.filter(function (c) { return c.frecuente; });
    html += '<h3>Clientes</h3><p class="sub">' + cl.length + (cl.length === 1 ? ' cliente' : ' clientes') + ' con compras (todas las fechas); ' + frec.length + ' compraron dos veces o más. Se reconoce a un cliente por su teléfono o, si no hay, por su nombre. «Invitar a volver» arma un mensaje con lo que más compra.</p>' +
      '<div class="tabla"><table><thead><tr><th>Cliente</th><th class="num">Pedidos</th><th class="num">Total</th><th class="num">Ticket</th><th>Última compra</th><th>Lo que más lleva</th><th><span class="vh">Mensaje</span></th></tr></thead><tbody>' +
      cl.slice(0, 50).map(function (c, i) { return '<tr><td>' + h(c.nombre || c.telefono) + (c.frecuente ? ' <span class="tag t-entr">Frecuente</span>' : '') + '</td><td class="num">' + c.pedidos + '</td><td class="num">' + h($$(c.total)) + '</td><td class="num">' + h($$(c.ticket)) + '</td><td>' + h(P.fechaLarga(c.ultima)) + '<div class="sub">hace ' + c.diasSinComprar + (c.diasSinComprar === 1 ? ' día' : ' días') + '</div></td><td>' + h(c.favorito) + '</td><td><a class="b chico" href="' + h(P.enlaceWhatsApp(c.telefono, P.mensajeVolver(c, est.negocio), cod())) + '" target="_blank" rel="noopener">Invitar a volver</a></td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="acc"><button class="b" type="button" id="s-cli">Descargar clientes (CSV)</button><button class="b" type="button" id="s-imp">Imprimir resumen</button></div>';
    el.innerHTML = html;
  }
  $('#v-resumen').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.per) { periodo = b.dataset.per; pintarResumen(); var x = document.querySelector('#v-resumen [data-per="' + periodo + '"]'); if (x) x.focus(); }
    else if (b.id === 's-cli') descargar('clientes-' + hoy() + '.csv', P.clientesACSV(P.clientes(est.pedidos, cod(), hoy())), 'text/csv;charset=utf-8');
    else if (b.id === 's-imp') window.print();
  });

  // ---------- Importar chat exportado de WhatsApp ----------
  var C = window.ChatWA;
  function recalcularChat() {
    if (!chatEst) return;
    chatEst.candidatos = C.candidatos(chatEst.chat, chatEst.vendedor, est.catalogo, cod(), est.pedidos);
  }
  function pintarChat() {
    var el = $('#v-chat');
    var html = '<h2>Importar un chat de WhatsApp</h2>' +
      '<p class="sub">Para encontrar pedidos en conversaciones largas. En el teléfono, abre el chat del cliente, toca el menú (⋮ en Android, el nombre del contacto en iPhone) y elige <b>Exportar chat</b> → <b>Sin archivos</b>. Guarda el .txt (si llega como .zip, ábrelo y saca el .txt) y súbelo aquí. Sirve también un grupo de pedidos.</p>' +
      '<p class="sub">🔒 El archivo se lee en este navegador y no se guarda: solo quedan los pedidos que tú crees.</p>' +
      '<div class="acc"><label class="b prim archivo">Subir chat (.txt)<input type="file" id="ch-imp" accept=".txt,text/plain"></label><button class="b" type="button" id="ch-ej">Probar con un chat de ejemplo</button></div>';
    if (!est.catalogo.length) html += '<div class="err">Primero carga tu catálogo: el lector reconoce los productos comparándolos con él.</div>';
    if (!chatEst) { el.innerHTML = html; return; }
    var ch = chatEst.chat, lista = chatEst.autores;
    html += '<div class="ok">«' + h(chatEst.archivo) + '»: ' + ch.mensajes.length + ' mensajes de ' + lista.length + (lista.length === 1 ? ' persona' : ' personas') + (ch.mensajes.length ? ', del ' + h(P.fechaLarga(ch.mensajes[0].fecha)) + ' al ' + h(P.fechaLarga(ch.mensajes[ch.mensajes.length - 1].fecha)) : '') + '. Fechas leídas como ' + { dmy: 'día/mes/año', mdy: 'mes/día/año', ymd: 'año/mes/día' }[ch.orden] + '.</div>';
    if (!ch.mensajes.length) { el.innerHTML = html + '<div class="err">No encontré mensajes en el archivo. ¿Es el .txt de «Exportar chat»? Si lo abriste y guardaste con otro programa, vuelve a exportarlo.</div>'; return; }
    html += '<div class="grid dos"><div><label for="ch-vend">¿Quién eres tú en este chat? (tus mensajes no se leen como pedidos)</label><select id="ch-vend"><option value="">Nadie: leer a todos</option>' +
      lista.map(function (a) { return '<option value="' + h(a.autor) + '"' + (a.autor === chatEst.vendedor ? ' selected' : '') + '>' + h(a.autor) + ' (' + a.mensajes + ')</option>'; }).join('') + '</select></div></div>';
    var cs = chatEst.candidatos, nuevos = cs.filter(function (c) { return !c.yaCreado; });
    html += '<h3>' + cs.length + (cs.length === 1 ? ' posible pedido' : ' posibles pedidos') + '</h3>';
    if (!cs.length) html += '<p class="vacio">No encontré mensajes que nombren productos de tu catálogo. Suma alias a tus productos («remera», «tazón») y vuelve a probar.</p>';
    else html += '<p class="sub">Un posible pedido es todo lo que una persona escribió en un día y nombra productos de tu catálogo. «Crear pedido» lo deja «por confirmar» con la fecha del chat; revísalo en Pedidos.</p>' +
      (nuevos.length > 1 ? '<div class="acc"><button class="b" type="button" id="ch-todos">Crear los ' + nuevos.length + ' pedidos nuevos</button></div>' : '');
    html += cs.slice(0, 60).map(function (c, i) {
      return '<article class="cand' + (c.yaCreado ? ' hecho' : '') + '"><div class="fila"><div><b>' + h(c.autor) + '</b> · ' + h(P.fechaLarga(c.fecha)) + ' ' + h(c.hora) + (c.conRespuesta ? ' <span class="tag t-conf">Le respondiste con un monto</span>' : '') + (c.yaCreado ? ' <span class="tag t-entr">Ya creado: ' + h(c.yaCreado) + '</span>' : '') + '</div><span class="monto">' + h($$(c.total)) + '</span></div>' +
        '<blockquote>' + h(c.texto) + '</blockquote>' +
        '<p class="sub">' + c.lineas.map(function (l) { return (l.confianza === 'alta' ? '' : '⚠️ ') + h(l.cantidad + ' × ' + l.nombre); }).join(' · ') + (c.dudas.length ? ' · No entendí: ' + c.dudas.map(function (d) { return '«' + h(d) + '»'; }).join(', ') : '') + '</p>' +
        (c.yaCreado ? '' : '<div class="acc chica"><button class="b chico prim" type="button" data-cand="' + i + '">Crear pedido</button><button class="b chico" type="button" data-revisar="' + i + '">Revisar antes de crear</button></div>') + '</article>';
    }).join('');
    if (cs.length > 60) html += '<p class="sub">Se muestran los 60 más recientes de ' + cs.length + '.</p>';
    el.innerHTML = html;
  }
  function cargarChat(nombre, txt) {
    var ch = C.leerChat(txt), lista = C.autores(ch);
    chatEst = { archivo: nombre, chat: ch, autores: lista, vendedor: C.adivinarVendedor(lista), candidatos: [] };
    recalcularChat(); pintarChat();
    aviso(ch.mensajes.length ? 'Chat leído: ' + chatEst.candidatos.length + ' posibles pedidos.' : 'No encontré mensajes en el archivo.', !ch.mensajes.length);
  }
  function crearDesde(c) {
    var p = C.pedidoDesdeCandidato(c, est.pedidos, est.negocio);
    est.pedidos.unshift(p);
    return p;
  }
  $('#v-chat').addEventListener('change', function (e) {
    if (e.target.id === 'ch-imp' && e.target.files[0]) {
      var f = e.target.files[0];
      if (f.size > 30 * 1024 * 1024) { aviso('El archivo pesa más de 30 MB. Exporta el chat «Sin archivos».', true); e.target.value = ''; return; }
      leerArchivo(f, function (txt) { cargarChat(f.name, txt); });
      e.target.value = '';
    } else if (e.target.id === 'ch-vend') { chatEst.vendedor = e.target.value; recalcularChat(); pintarChat(); $('#ch-vend').focus(); }
  });
  $('#v-chat').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'ch-ej') {
      if (!est.catalogo.length) est.catalogo = P.catalogoDesdeTabla(P.leerCSV(P.ejemploCatalogoCSV()), cod());
      cargarChat('chat-de-ejemplo.txt', CHAT_EJEMPLO);
    } else if (b.dataset.cand != null) {
      var p = crearDesde(chatEst.candidatos[Number(b.dataset.cand)]);
      guardar(); recalcularChat(); pintarTabs(); pintarChat(); aviso('Pedido ' + p.id + ' creado por confirmar. Revísalo en Pedidos.');
    } else if (b.dataset.revisar != null) {
      var c = chatEst.candidatos[Number(b.dataset.revisar)], q = C.pedidoDesdeCandidato(c, est.pedidos, est.negocio);
      bor = q; msgTxt = c.texto;
      bor.lineas = c.lineas.map(function (l) { return { productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, confianza: l.confianza, texto: l.texto, opciones: l.opciones }; });
      ultimoLeido = { lineas: c.lineas, dudas: c.dudas };
      ir('nuevo');
    } else if (b.id === 'ch-todos') {
      var n = 0;
      chatEst.candidatos.slice().reverse().forEach(function (x) { if (!x.yaCreado) { crearDesde(x); n++; recalcularChat(); } });
      guardar(); recalcularChat(); pintarTabs(); pintarChat(); aviso(n + ' pedidos creados por confirmar.');
    }
  });
  // Chat de ejemplo con el formato de exportación de Android en español (dd/mm/aa, hh:mm - Autor: texto; ver muestras/LEEME.md)
  var CHAT_EJEMPLO = (function () {
    function d(n) { var x = P.sumarDias(hoy(), -n); return x.slice(8, 10) + '/' + x.slice(5, 7) + '/' + x.slice(2, 4) + ','; }
    return [
      d(3) + ' 10:02 - Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos, escucharlos o compartirlos.',
      d(3) + ' 10:02 - Rocío Díaz: Hola!! vi las velas en el catálogo',
      d(3) + ' 10:03 - Rocío Díaz: quiero 2 velas lavanda y 3 jabones de avena',
      d(3) + ' 10:03 - Rocío Díaz: para regalo',
      d(3) + ' 10:15 - Tienda Ejemplo: Hola Rocío, son $28.950 en total, más la caja de regalo si la quieres. Te mando los datos de transferencia',
      d(3) + ' 10:16 - Rocío Díaz: <Multimedia omitido>',
      d(2) + ' 18:40 - Rocío Díaz: Gracias, ya llegó todo 😊',
      d(1) + ' 09:12 - +56 9 7777 7777: Buenas, tienen poleras negras talla M?',
      d(1) + ' 09:20 - Tienda Ejemplo: Sí, quedan 5. $12.990 cada una',
      d(1) + ' 09:21 - +56 9 7777 7777: Ya, me llevo 2 poleras negras',
      d(1) + ' 09:21 - +56 9 7777 7777: y una caja de regalo',
      d(0) + ' 11:30 - Rocío Díaz: Hola de nuevo! ahora necesito media docena de mermeladas',
      d(0) + ' 11:31 - Rocío Díaz: se eliminó este mensaje'
    ].join('\n');
  })();

  // ---------- Mensajes ----------
  var dlg = $('#dlg');
  function abrirMensaje(p, tipo) {
    dlgPedido = p;
    $('#dlg-tipo').value = tipo;
    llenarMensaje();
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    var ta = $('#dlg-txt'); ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0;
  }
  function llenarMensaje() {
    var txt = P.mensaje($('#dlg-tipo').value, dlgPedido, est.negocio);
    $('#dlg-txt').value = txt;
    actualizarEnlace();
    $('#dlg-t').textContent = 'Mensaje para ' + (dlgPedido.cliente.nombre || 'el cliente') + ' · ' + dlgPedido.id;
    $('#dlg-nota').textContent = dlgPedido.cliente.telefono ? '«Abrir en WhatsApp» abre el chat con este cliente y el texto escrito; lo envías tú.' : 'Sin teléfono del cliente: «Abrir en WhatsApp» te deja elegir el chat. También puedes copiar y pegar.';
    if (!est.negocio.datosPago && $('#dlg-tipo').value === 'confirmacion') $('#dlg-nota').textContent += ' Consejo: escribe tus datos de pago en «Tu negocio» para que salgan en cada confirmación.';
  }
  function actualizarEnlace() { $('#dlg-wa').href = P.enlaceWhatsApp(dlgPedido.cliente.telefono, $('#dlg-txt').value, cod()); }
  $('#dlg-tipo').addEventListener('change', llenarMensaje);
  $('#dlg-txt').addEventListener('input', actualizarEnlace);
  $('#dlg-copiar').addEventListener('click', function () {
    var t = $('#dlg-txt');
    function listo() { aviso('Mensaje copiado. Pégalo en el chat del cliente.'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(listo, function () { t.select(); document.execCommand('copy'); listo(); });
    else { t.select(); document.execCommand('copy'); listo(); }
  });

  // ---------- Catálogo ----------
  function pintarCatalogo() {
    var el = $('#v-catalogo');
    var html = '<h2>Catálogo</h2><p class="sub">Sube tu planilla (CSV con <b>nombre</b> y <b>precio</b>; opcional <b>stock</b>, <b>sku</b> y <b>alias</b>) o la exportación de productos de Shopify, WooCommerce o el catálogo de Meta. Los <b>alias</b> son otras formas en que tus clientes piden el producto («remera», «tazón»), separadas por coma.</p>' +
      '<div class="acc"><label class="b prim archivo">Subir catálogo (CSV)<input type="file" id="c-imp" accept=".csv,.txt,text/csv"></label>' +
      (est.catalogo.length ? '<button class="b" type="button" id="c-csv">Descargar catálogo (CSV)</button>' : '') +
      '<button class="b" type="button" id="c-plantilla">Descargar plantilla</button></div>';
    html += '<h3>Agregar un producto</h3><div class="grid"><div><label for="c-n">Nombre</label><input id="c-n" autocomplete="off"></div><div><label for="c-p">Precio</label><input id="c-p" inputmode="decimal"></div><div><label for="c-s">Stock (opcional)</label><input id="c-s" type="number" min="0" inputmode="numeric"></div></div>' +
      '<label for="c-a" style="margin-top:10px">Alias (opcional, separados por coma)</label><input id="c-a" placeholder="remera verde, polera M">' +
      '<div class="acc"><button class="b" type="button" id="c-agregar">Agregar al catálogo</button></div>';
    if (est.catalogo.length) {
      html += '<h3>' + est.catalogo.length + (est.catalogo.length === 1 ? ' producto' : ' productos') + '</h3><div class="tabla"><table><thead><tr><th>Producto</th><th class="num">Precio</th><th class="num">Stock</th><th>Alias</th><th><span class="vh">Quitar</span></th></tr></thead><tbody>' +
        est.catalogo.map(function (p, i) { return '<tr><td>' + h(p.nombre) + '</td><td class="num">' + h($$(p.precio)) + '</td><td class="num">' + (p.stock == null ? '—' : p.stock) + '</td><td>' + h((p.alias || []).join(', ')) + '</td><td><button class="b chico" type="button" data-qc="' + i + '" aria-label="Quitar ' + h(p.nombre) + '">✕</button></td></tr>'; }).join('') + '</tbody></table></div>';
    } else html += '<p class="vacio">Tu catálogo está vacío.</p>';
    el.innerHTML = html;
  }
  $('#v-catalogo').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'c-csv') descargar('catalogo-' + hoy() + '.csv', P.catalogoACSV(est.catalogo), 'text/csv;charset=utf-8');
    else if (b.id === 'c-plantilla') descargar('plantilla-catalogo.csv', P.aCSV([['nombre', 'precio', 'sku', 'stock', 'alias'], ['Polera algodón verde', 12990, 'POL-VER', 8, 'polera verde, remera verde']]), 'text/csv;charset=utf-8');
    else if (b.id === 'c-agregar') {
      var n = $('#c-n').value.trim(), pr = P.leerPrecio($('#c-p').value, cod());
      if (!n) { aviso('Escribe el nombre del producto.', true); $('#c-n').focus(); return; }
      if (est.catalogo.some(function (p) { return P.plegar(p.nombre) === P.plegar(n); })) { aviso('Ese producto ya está en el catálogo.', true); return; }
      var s = $('#c-s').value.trim();
      est.catalogo.push({ id: 'p' + Date.now().toString(36), nombre: n.slice(0, 200), precio: pr, stock: s === '' ? null : Math.max(0, Math.round(Number(s) || 0)), alias: $('#c-a').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) });
      guardar(); pintarTabs(); pintarCatalogo(); aviso('Agregado: ' + n + '.'); $('#c-n').focus();
    } else if (b.dataset.qc != null) {
      var p = est.catalogo[Number(b.dataset.qc)];
      if (p && confirm('¿Quitar «' + p.nombre + '» del catálogo? Los pedidos ya guardados no cambian.')) { est.catalogo.splice(Number(b.dataset.qc), 1); guardar(); pintarTabs(); pintarCatalogo(); }
    }
  });
  $('#v-catalogo').addEventListener('change', function (e) {
    if (e.target.id !== 'c-imp' || !e.target.files[0]) return;
    leerArchivo(e.target.files[0], function (txt) {
      var lista = P.catalogoDesdeTabla(P.leerCSV(txt), cod());
      if (est.catalogo.length && !confirm('¿Reemplazar tu catálogo actual (' + est.catalogo.length + ' productos) por el del archivo (' + lista.length + ')? Los pedidos ya guardados no cambian.')) return;
      est.catalogo = lista; guardar(); pintarTabs(); pintarCatalogo();
      aviso('Catálogo cargado: ' + lista.length + ' productos.' + (lista.some(function (p) { return !p.precio; }) ? ' Ojo: algunos quedaron sin precio.' : ''));
    });
    e.target.value = '';
  });

  // ---------- Tu negocio ----------
  function pintarNegocio() {
    var n = est.negocio;
    $('#v-negocio').innerHTML = '<h2>Tu negocio</h2><p class="sub">Estos datos salen en los mensajes que copias o envías. Se guardan solo en este navegador.</p>' +
      '<div class="grid dos">' +
      '<div><label for="g-nombre">Nombre del negocio</label><input id="g-nombre" data-g="nombre" value="' + h(n.nombre) + '"></div>' +
      '<div><label for="g-pais">País (moneda y medios de pago)</label><select id="g-pais" data-g="pais">' + Object.keys(P.PAISES).map(function (k) { return '<option value="' + k + '"' + (k === n.pais ? ' selected' : '') + '>' + h(P.PAISES[k].nombre + ' · ' + P.PAISES[k].moneda) + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="g-retiro">Dirección y horario de retiro</label><input id="g-retiro" data-g="retiro" value="' + h(n.retiro) + '" placeholder="Calle 123, lunes a sábado de 10:00 a 19:00"></div>' +
      '<div><label for="g-plazo">Plazo habitual</label><input id="g-plazo" data-g="plazo" value="' + h(n.plazo) + '" placeholder="despacho en 2 días hábiles"></div>' +
      '</div>' +
      '<label for="g-pago" style="margin-top:12px">Datos para pagar (transferencia, Bizum, enlace de pago)</label><textarea id="g-pago" data-g="datosPago" rows="3" placeholder="' + (n.pais === 'ES' ? 'Bizum al 600 000 000 o transferencia a ES00 0000 0000 0000 0000 0000' : 'Transferencia a: nombre, banco, tipo y número de cuenta, RUT y correo') + '">' + h(n.datosPago) + '</textarea>' +
      '<label for="g-firma" style="margin-top:12px">Firma de los mensajes</label><input id="g-firma" data-g="firma" value="' + h(n.firma) + '" placeholder="Equipo de tu tienda">' +
      '<p class="sub">Consejo: no pongas en los mensajes datos que no quieras que el cliente reenvíe.</p>';
  }
  $('#v-negocio').addEventListener('change', function (e) {
    var k = e.target.dataset.g; if (!k) return;
    est.negocio[k] = e.target.value.slice(0, 600);
    guardar();
    if (k === 'pais') { pintarNegocio(); aviso('País cambiado: los montos se muestran en ' + P.PAISES[est.negocio.pais].moneda + '. Los precios no se convierten.'); }
    else aviso('Guardado.');
  });

  // ---------- Qué cambió ----------
  function pintarCambio() {
    $('#v-cambio').innerHTML = '<h2>Qué cambió en WhatsApp Business</h2>' +
      '<p>Según el <a href="' + P.FUENTES.cambio + '">servicio de ayuda de WhatsApp</a>, desde el <b>15 de noviembre de 2026</b> la app WhatsApp Business retira sus herramientas de pedidos. Si tenías pedidos aceptados y activos, puedes terminarlos en la app <b>hasta el 28 de diciembre de 2026</b>.</p>' +
      '<h3>Lo que deja de estar en la app</h3><ul><li>La pestaña Pedidos dentro de las herramientas para empresas.</li><li>Crear pedidos para clientes, también desde un carrito o desde productos del catálogo.</li><li>Cambiar el estado del pedido o agregar el seguimiento con botones de la app.</li></ul>' +
      '<h3>Lo que sigue funcionando</h3><ul><li>Tu catálogo, tus colecciones y tu perfil de empresa.</li><li>Los clientes pueden mirar el catálogo y enviarte un carrito.</li><li>WhatsApp indica confirmar en el chat los productos, el precio, la entrega y el pago, y avisar por el chat si algo cambia o se cancela (<a href="' + P.FUENTES.compras + '">ayuda para compradores</a>).</li></ul>' +
      '<h3>Qué hacer esta semana</h3><ol><li>Antes del 28-12, anota en Pedido en Chat los pedidos que sigan abiertos en la app (cliente, productos, pago y entrega). Usa «Nuevo pedido» y escribe o pega el detalle.</li><li>Carga tu catálogo con alias: es lo que permite leer los mensajes y los carritos que te pegan los clientes.</li><li>Escribe tus datos de pago en «Tu negocio» para que cada confirmación salga completa.</li><li>Descarga un respaldo (JSON) una vez por semana.</li></ol>' +
      '<p class="sub">Consultado el 11-12-2026. La página de ayuda puede cambiar; si ves una diferencia, manda la que diga WhatsApp. Pedido en Chat no se conecta a WhatsApp: no lee tus chats ni envía nada por ti.</p>';
  }

  // ---------- Respaldo ----------
  function cargarEjemplo() {
    if ((est.pedidos.length || est.catalogo.length) && !confirm('El ejemplo reemplaza tu catálogo, tus pedidos y tus ajustes. ¿Seguir? (Exporta un respaldo antes si quieres conservarlos.)')) return;
    est = P.ejemplo(hoy()); bor = null; ultimoLeido = null; filtro = 'abiertos'; busca = '';
    guardar(); ir('hoy'); aviso('Ejemplo cargado: 7 productos, 5 pedidos abiertos y 6 ventas entregadas de las semanas anteriores. Prueba «Nuevo pedido» con tu propio mensaje.');
  }
  $('#ejemplo').addEventListener('click', cargarEjemplo);
  $('#exp-json').addEventListener('click', function () { descargar('pedido-en-chat-respaldo-' + hoy() + '.json', P.respaldo(est, hoy()), 'application/json'); });
  $('#imp-json').addEventListener('change', function (e) {
    if (!e.target.files[0]) return;
    leerArchivo(e.target.files[0], function (txt) {
      var nuevo = P.leerRespaldo(txt);
      if ((est.pedidos.length || est.catalogo.length) && !confirm('¿Reemplazar todo por el respaldo (' + nuevo.pedidos.length + ' pedidos y ' + nuevo.catalogo.length + ' productos)?')) return;
      est = nuevo; bor = null; guardar(); ir('hoy'); aviso('Respaldo importado: ' + est.pedidos.length + ' pedidos y ' + est.catalogo.length + ' productos.');
    });
    e.target.value = '';
  });
  $('#borrar').addEventListener('click', function () {
    if (!confirm('¿Borrar el catálogo, los pedidos y los ajustes de este navegador? No se puede deshacer si no tienes un respaldo.')) return;
    est = P.estadoVacio(); bor = null; ultimoLeido = null; guardar(); ir('hoy'); aviso('Datos borrados de este navegador.');
  });

  // ---------- Inicio ----------
  cargar(); pintarCuenta(); ir('hoy');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
