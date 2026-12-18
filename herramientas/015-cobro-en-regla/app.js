/* Cobro en Regla · interfaz. Plataforma 015 del Laboratorio Pymes. */
(function () {
  'use strict';
  var C = window.CobroEnRegla, h = C.htmlSeguro;
  var CLAVE = 'lab015';
  var VISTAS = [['hoy', 'Hoy'], ['lote', 'Cobrar en lote'], ['facturas', 'Facturas'], ['nueva', 'Nueva factura'], ['clientes', 'Clientes'], ['importar', 'Importar'], ['reglas', 'Tu negocio y tasas'], ['ley', 'Qué dice la ley']];
  var ESCALERA = ['recordatorio', 'vencida', 'intereses', 'masc'];
  var vista = 'hoy', est = C.estadoVacio(), editando = null, filtro = 'abiertas', busca = '', abierta = null;

  function $(s) { return document.querySelector(s); }
  function hoy() { return C.hoyISO(); }
  function cod() { return est.negocio.pais; }
  function D(n) { return C.dinero(n, cod()); }
  function guardar() {
    try { localStorage.setItem(CLAVE, C.respaldo(est, hoy())); }
    catch (e) { aviso('No se pudo guardar en este navegador (modo privado o sin espacio). Exporta un respaldo.', true); }
  }
  function cargar() {
    try { var t = localStorage.getItem(CLAVE); if (t) est = C.leerRespaldo(t); }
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
  function buscar(id) { return est.facturas.filter(function (f) { return f.id === id; })[0]; }
  function tag(e) { var x = C.ETAPAS[e]; return '<span class="tag t-' + x.clase + '">' + x.txt + '</span>'; }

  // ---------- Pestañas ----------
  function pestañas() {
    $('#tabs').innerHTML = VISTAS.map(function (v) {
      return '<li><button role="tab" id="t-' + v[0] + '" aria-controls="v-' + v[0] + '" aria-selected="' + (v[0] === vista) + '" tabindex="' + (v[0] === vista ? 0 : -1) + '">' + v[1] + '</button></li>';
    }).join('');
  }
  function ir(v) {
    vista = v;
    VISTAS.forEach(function (x) { $('#v-' + x[0]).hidden = x[0] !== v; });
    pestañas(); pintar();
  }
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button[role=tab]'); if (b) ir(b.id.slice(2)); });
  $('#tabs').addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var i = VISTAS.findIndex(function (x) { return x[0] === vista; }), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + VISTAS.length) % VISTAS.length;
    ir(VISTAS[j][0]); $('#t-' + VISTAS[j][0]).focus();
  });

  function pintar() {
    ({ hoy: vHoy, lote: vLote, facturas: vFacturas, nueva: vNueva, clientes: vClientes, importar: vImportar, reglas: vReglas, ley: vLey })[vista]();
  }

  // ---------- Hoy ----------
  function vHoy() {
    var H = hoy(), r = C.resumen(est, H), p = C.pais(cod()), el = $('#v-hoy');
    if (!est.facturas.length) {
      el.innerHTML = '<h2>Tu cobranza de hoy</h2><p class="vacio">Todavía no tienes facturas. Agrega una en «Nueva factura», importa la planilla de tu programa de facturación o presiona «Probar con un ejemplo» (abajo) para ver cómo funciona.</p>' +
        '<div class="acc"><button class="b prim" data-ir="nueva" type="button">Agregar una factura</button><button class="b" data-ir="importar" type="button">Importar planilla</button><button class="b" data-ej type="button">Probar con un ejemplo</button></div>';
      return;
    }
    var maxAnt = Math.max.apply(null, C.TRAMOS_ANT.map(function (t) { return r.antiguedad[t[0]].monto; }).concat([1]));
    var faltan = est.facturas.some(function (f) { return C.calcularMora(f, est, H).faltan.length; });
    var html = '<h2>Tu cobranza de hoy <small class="sub">(' + C.fechaLarga(H) + ' · reglas de ' + p.nombre + ')</small></h2>' +
      '<div class="kpis">' +
      '<div class="kpi"><b>' + D(r.porCobrar) + '</b><span>por cobrar en ' + r.abiertas + (r.abiertas === 1 ? ' factura' : ' facturas') + '</span></div>' +
      '<div class="kpi"><b>' + D(r.vencido) + '</b><span>ya vencido</span></div>' +
      '<div class="kpi"><b>' + D(r.interes + r.compensacion) + '</b><span>interés y ' + (cod() === 'ES' ? 'costes de cobro' : 'comisión') + ' que la ley te reconoce</span></div>' +
      '<div class="kpi"><b>' + r.pronto + '</b><span>' + (r.pronto === 1 ? 'factura vence' : 'facturas vencen') + ' en los próximos ' + est.negocio.avisoDias + ' días</span></div></div>' +
      (faltan ? '<p class="err">Falta la tasa de interés de algún período: el interés mostrado está incompleto. ' + (cod() === 'CL' ? 'Carga la tasa de interés corriente de la CMF' : 'Agrega la tasa del semestre cuando el BOE la publique') + ' en «Tu negocio y tasas».</p>' : '') +
      '<h3>Antigüedad de lo vencido</h3><div class="ant">' + C.TRAMOS_ANT.map(function (t) {
        var a = r.antiguedad[t[0]];
        return '<div><span>' + t[0] + ' días</span><b>' + D(a.monto) + '</b><span>' + a.n + (a.n === 1 ? ' factura' : ' facturas') + '</span><div class="barra" aria-hidden="true"><i style="width:' + Math.round(a.monto / maxAnt * 100) + '%"></i></div></div>';
      }).join('') + '</div>' +
      '<h3>Qué hacer hoy</h3>';
    var ra = C.reclamosAbiertos(est, H);
    if (!r.acciones.length) html += '<p class="ok">Nada urgente: no hay cobros que hacer hoy.</p>';
    html += r.acciones.map(function (a) {
      return '<div class="item ' + (a.accion.urgente ? 'pend' : 'media') + '"><div class="accion"><div><b>' + h(a.cliente) + '</b> · factura ' + h(a.numero || 's/n') + ' · <span class="monto">' + D(a.saldo) + '</span>' + (a.diasMora ? ' · ' + a.diasMora + ' días de atraso' : '') +
        '<p>' + h(a.accion.txt) + '</p></div><button class="b chico prim" type="button" data-abrir="' + a.id + '" data-tipo="' + a.accion.tipo + '">' + (C.TIPOS_MSG[a.accion.tipo] ? 'Preparar mensaje' : 'Ver factura') + '</button></div></div>';
    }).join('');
    if (r.acciones.length > 1) html += '<div class="acc"><button class="b" type="button" data-ir="lote">Preparar todos los mensajes de hoy</button></div>';
    if (ra.length) html += '<h3>Plazo de reclamo abierto (Chile, 8 días)</h3><p class="sub">Mientras corre el plazo, el cliente puede reclamar la factura en el SII. Revisa en el Registro de Compras y Ventas que no tenga reclamo; si lo tiene, márcala como reclamada.</p>' +
      ra.map(function (x) { return '<div class="item media"><div class="accion"><div><b>' + h(x.f.cliente) + '</b> · factura ' + h(x.f.numero || 's/n') + '<p>' + h(x.p.txt) + '</p></div><button class="b chico" type="button" data-abrir="' + x.f.id + '">Ver factura</button></div></div>'; }).join('');
    el.innerHTML = html;
  }

  // ---------- Cobrar en lote ----------
  function vLote() {
    var H = hoy(), l = C.lote(est, H), el = $('#v-lote');
    if (!l.items.length && !l.fuera.length) { el.innerHTML = '<h2>Cobrar en lote</h2><p class="ok">No hay mensajes de cobro pendientes para hoy.</p>'; return; }
    el.innerHTML = '<h2>Cobrar en lote</h2><p class="sub">Todos los mensajes de hoy, uno por cliente y etapa: si un cliente tiene varias facturas en la misma etapa, van juntas en un solo mensaje. Revisa, copia o abre en WhatsApp, y anota como enviado. Nada se envía solo.</p>' +
      '<div class="acc"><button class="b" type="button" id="l-csv">Descargar todos (CSV)</button><button class="b" type="button" id="l-todos">Anotar todos como enviados</button></div>' +
      l.items.map(function (g, i) {
        var tel = /^\+?[\d\s]{8,}$/.test(g.contacto) ? g.contacto : '';
        return '<div class="item ' + (g.urgente ? 'pend' : 'media') + ' lote-item"><h3>' + h(g.cliente) + ' <small class="sub">· ' + h(C.TIPOS_MSG[g.tipo]) + ' · ' + g.ids.length + (g.ids.length === 1 ? ' factura' : ' facturas') + ' · ' + D(g.saldo) + '</small></h3>' +
          '<label for="l-txt-' + i + '">Mensaje</label><textarea id="l-txt-' + i + '" rows="8">' + h(g.texto) + '</textarea>' +
          '<div class="acc"><button class="b prim chico" type="button" data-l-copiar="' + i + '">Copiar y anotar</button><a class="b chico" target="_blank" rel="noopener" data-l-wa="' + i + '" href="' + h(C.enlaceWA(g.texto, tel)) + '">Abrir en WhatsApp</a><button class="b chico" type="button" data-l-marcar="' + i + '">Solo anotar como enviado</button></div></div>';
      }).join('') +
      (l.fuera.length ? '<h3>Pasos que van uno por uno</h3><p class="sub">La propuesta de negociación (España) y el plan de pago se preparan por factura, desde su ficha.</p>' +
        l.fuera.map(function (a) { return '<div class="item media"><div class="accion"><div><b>' + h(a.cliente) + '</b> · factura ' + h(a.numero || 's/n') + '<p>' + h(a.txt) + '</p></div><button class="b chico" type="button" data-abrir="' + a.id + '" data-tipo="' + a.tipo + '">Preparar</button></div></div>'; }).join('') : '');
    function marcar(i, nota) { var g = l.items[i], n = C.marcarEnviado(est, g.ids, g.tipo, H); guardar(); aviso((nota || 'Anotado') + ': ' + g.cliente + ' (' + n + (n === 1 ? ' factura' : ' facturas') + ').'); vLote(); }
    el.querySelectorAll('textarea').forEach(function (t, i) { t.addEventListener('input', function () { var g = l.items[i], tel = /^\+?[\d\s]{8,}$/.test(g.contacto) ? g.contacto : ''; el.querySelector('[data-l-wa="' + i + '"]').href = C.enlaceWA(t.value, tel); l.items[i].texto = t.value; }); });
    el.querySelectorAll('[data-l-copiar]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.dataset.lCopiar, t = $('#l-txt-' + i).value;
        if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { marcar(i, 'Copiado y anotado'); }, function () { $('#l-txt-' + i).select(); aviso('Selecciona el texto y cópialo con Ctrl+C.', true); });
        else { $('#l-txt-' + i).select(); marcar(i, 'Anotado'); }
      });
    });
    el.querySelectorAll('[data-l-marcar]').forEach(function (b) { b.addEventListener('click', function () { marcar(+b.dataset.lMarcar); }); });
    $('#l-csv').addEventListener('click', function () { descargar('mensajes-cobro-' + H + '.csv', C.loteCSV(l), 'text/csv;charset=utf-8'); });
    $('#l-todos').addEventListener('click', function () {
      if (!confirm('¿Anotar los ' + l.items.length + ' mensajes como enviados hoy? Hazlo solo si ya los enviaste.')) return;
      var n = 0; l.items.forEach(function (g) { n += C.marcarEnviado(est, g.ids, g.tipo, H); }); guardar(); aviso(n + ' gestiones anotadas.'); vLote();
    });
  }

  // ---------- Documentos para imprimir ----------
  function imprimir(html, titulo) {
    var s = $('#impresion');
    s.innerHTML = '<div class="acc noimp"><button class="b prim" type="button" id="imp-print">Imprimir o guardar en PDF</button><button class="b" type="button" id="imp-cerrar">Cerrar documento</button></div>' + html;
    s.hidden = false; s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#imp-print').addEventListener('click', function () { document.title = titulo; document.body.classList.add('imprimiendo-doc'); window.print(); });
    $('#imp-cerrar').addEventListener('click', function () { s.hidden = true; s.innerHTML = ''; });
  }
  var tituloOriginal = document.title;
  window.addEventListener('afterprint', function () { document.body.classList.remove('imprimiendo-doc'); document.title = tituloOriginal; });

  // ---------- Facturas ----------
  function vFacturas() {
    var H = hoy(), el = $('#v-facturas');
    var lista = est.facturas.map(function (f) { return { f: f, m: C.calcularMora(f, est, H), e: C.etapa(f, est, H) }; })
      .filter(function (x) {
        if (filtro === 'abiertas' && x.e === 'pagada') return false;
        if (filtro === 'vencidas' && !(x.e === 'vencida' || x.e === 'seria')) return false;
        if (filtro === 'pagadas' && x.e !== 'pagada') return false;
        return !busca || C.plegar(x.f.cliente + ' ' + x.f.numero).indexOf(C.plegar(busca)) >= 0;
      })
      .sort(function (a, b) { return C.ETAPAS[a.e].orden - C.ETAPAS[b.e].orden || (a.m.vence < b.m.vence ? -1 : 1); });
    el.innerHTML = '<h2>Facturas</h2>' +
      '<label for="busca">Buscar por cliente o número</label><input id="busca" type="search" value="' + h(busca) + '" autocomplete="off">' +
      '<div class="filtros" role="group" aria-label="Filtrar">' + [['abiertas', 'Por cobrar'], ['vencidas', 'Vencidas'], ['pagadas', 'Pagadas'], ['todas', 'Todas']].map(function (x) {
        return '<button type="button" data-filtro="' + x[0] + '" aria-pressed="' + (filtro === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      (lista.length ? '<div class="tabla"><table><thead><tr><th>Cliente</th><th>N.º</th><th>Vence</th><th class="num">Saldo</th><th class="num">Días mora</th><th class="num">Total con ley</th><th>Estado</th><th></th></tr></thead><tbody>' +
        lista.map(function (x) {
          return '<tr><td>' + h(x.f.cliente) + '</td><td>' + h(x.f.numero) + '</td><td>' + C.fechaCorta(x.m.vence) + '</td><td class="num">' + D(x.m.saldo) + '</td><td class="num">' + (x.m.diasMora || '') + '</td><td class="num">' + D(x.m.total) + '</td><td>' + tag(x.e) + '</td>' +
            '<td><button class="b chico" type="button" data-abrir="' + x.f.id + '">Abrir</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="vacio">No hay facturas con este filtro.</p>');
    var b = $('#busca'); b.addEventListener('input', function () { busca = b.value; var pos = b.selectionStart; vFacturas(); var n = $('#busca'); n.focus(); n.setSelectionRange(pos, pos); });
  }

  // ---------- Nueva / editar ----------
  function vNueva() {
    var f = editando || {}, el = $('#v-nueva'), p = C.pais(cod());
    el.innerHTML = '<h2>' + (editando ? 'Editar factura' : 'Nueva factura') + '</h2>' +
      '<p class="sub">Si no pactaste un vencimiento, déjalo en blanco: se calcula a 30 días desde la recepción (o desde la emisión si no anotas la recepción), como dice la ' + p.ley + '.</p>' +
      '<form id="f-fac" class="form" novalidate>' +
      campo('cliente', 'Cliente', f.cliente, 'text', true) + campo('contacto', 'Persona de contacto (opcional)', f.contacto) + campo('numero', 'Número o folio', f.numero) +
      campo('emision', 'Fecha de emisión', f.emision, 'date') + campo('recepcion', 'Fecha de recepción (opcional)', f.recepcion, 'date') + campo('vence', 'Vencimiento pactado (opcional)', f.vence, 'date') +
      campo('monto', 'Monto total (' + p.moneda + ')', f.monto ? String(f.monto).replace('.', ',') : '', 'text', true) +
      campo('tasaPactada', 'Interés pactado en el contrato, % anual (opcional)', f.tasaPactada != null ? String(f.tasaPactada).replace('.', ',') : '') +
      (cod() === 'ES' ? campo('masc', 'Fecha en que el cliente recibió tu propuesta de negociación (opcional)', f.masc, 'date') : '') +
      '<div class="ancho"><label for="fi-notas">Notas</label><textarea id="fi-notas" rows="3">' + h(f.notas || '') + '</textarea></div>' +
      (cod() === 'CL' ? '<label class="check ancho"><input type="checkbox" id="fi-reclamada"' + (f.reclamada ? ' checked' : '') + '> El cliente la reclamó en el SII dentro de los 8 días (queda en disputa)</label>' : '') +
      '<label class="check ancho"><input type="checkbox" id="fi-disputa"' + (f.disputa ? ' checked' : '') + '> El cliente reclamó la factura o está en disputa (no se cobra interés mientras se resuelve)</label>' +
      '<div class="acc ancho"><button class="b prim" type="submit">' + (editando ? 'Guardar cambios' : 'Agregar factura') + '</button>' + (editando ? '<button class="b" type="button" id="cancelar-ed">Cancelar</button>' : '') + '</div></form><div id="f-err"></div>';
    $('#f-fac').addEventListener('submit', function (e) {
      e.preventDefault();
      var g = function (k) { var x = $('#fi-' + k); return x ? x.value : ''; };
      var base = editando ? Object.assign({}, editando) : {};
      Object.assign(base, { cliente: g('cliente'), contacto: g('contacto'), numero: g('numero'), emision: g('emision'), recepcion: g('recepcion'), vence: g('vence'), monto: g('monto'), tasaPactada: g('tasaPactada'), masc: g('masc'), notas: g('notas'), disputa: $('#fi-disputa').checked });
      var rc = $('#fi-reclamada'); if (rc) { base.reclamada = rc.checked; if (rc.checked) base.disputa = true; }
      var fac = C.normalizarFactura(base, cod()), err = C.validarFactura(fac);
      if (g('tasaPactada') && fac.tasaPactada == null) err.push('El interés pactado tiene que ser un número (por ejemplo 12 o 12,5).');
      if (err.length) { $('#f-err').innerHTML = '<p class="err">' + err.map(h).join('\n') + '</p>'; return; }
      if (editando) est.facturas = est.facturas.map(function (x) { return x.id === fac.id ? fac : x; }); else est.facturas.push(fac);
      var av = C.avisosPlazo(fac, cod());
      guardar(); aviso((editando ? 'Factura actualizada.' : 'Factura agregada.') + (av.length ? ' Ojo: ' + av[0] : ''), !!av.length); editando = null; ir('facturas');
    });
    var c = $('#cancelar-ed'); if (c) c.addEventListener('click', function () { editando = null; ir('facturas'); });
  }
  function campo(k, lab, val, tipo, req) {
    return '<div><label for="fi-' + k + '">' + lab + '</label><input id="fi-' + k + '" type="' + (tipo || 'text') + '" value="' + h(val == null ? '' : val) + '"' + (req ? ' required aria-required="true"' : '') + (k === 'monto' || k === 'tasaPactada' ? ' inputmode="decimal"' : '') + '></div>';
  }

  // ---------- Detalle de una factura ----------
  function abrir(id, tipo) {
    var f = buscar(id); if (!f) return;
    abierta = id;
    var H = hoy(), m = C.calcularMora(f, est, H), e = C.etapa(f, est, H), a = C.proximaAccion(f, est, H), p = C.pais(cod());
    var hechos = f.gestiones.map(function (g) { return g.tipo; });
    var pasos = cod() === 'ES' ? ESCALERA : ESCALERA.slice(0, 3).concat(['acuerdo']);
    tipo = tipo && C.TIPOS_MSG[tipo] ? tipo : (a && C.TIPOS_MSG[a.tipo] ? a.tipo : (e === 'pagada' ? 'gracias' : 'recordatorio'));
    var opciones = Object.keys(C.TIPOS_MSG).filter(function (k) { return k !== 'masc' || cod() === 'ES'; });
    $('#dlg-t').textContent = f.cliente + ' · factura ' + (f.numero || 's/n');
    $('#dlg-cuerpo').innerHTML =
      '<p>' + tag(e) + ' Monto ' + D(f.monto) + ' · vence el ' + C.fechaLarga(m.vence) + (f.vence ? ' (pactado)' : ' (30 días legales)') + '</p>' +
      m.avisos.map(function (x) { return '<p class="err">' + h(x) + '</p>'; }).join('') +
      '<ol class="escalera" aria-label="Pasos de cobro">' + pasos.map(function (s) {
        return '<li class="' + (hechos.indexOf(s) >= 0 ? 'hecho' : a && a.tipo === s ? 'sigue' : '') + '">' + C.TIPOS_MSG[s].replace(' (España)', '') + '</li>';
      }).join('') + '</ol>' +
      (a ? '<p class="nota"><b>Siguiente paso:</b> ' + h(a.txt) + '</p>' : '') +
      (function () { var pr = C.plazoReclamo(f, cod(), H); return pr ? '<p class="' + (pr.estado === 'reclamada' ? 'err' : 'sub') + '"><b>Plazo de reclamo (8 días):</b> ' + h(pr.txt) + '</p>' : ''; })() +
      (m.diasMora ? '<h3>Cuánto te debe hoy</h3><p class="total-ley">' + D(m.total) + '</p>' +
        '<div class="tabla"><table><thead><tr><th>Tramo</th><th class="num">Días</th><th class="num">Saldo</th><th class="num">Tasa anual</th><th class="num">Interés</th></tr></thead><tbody>' +
        m.tramos.map(function (t) { return '<tr><td>' + C.fechaCorta(t.desde) + ' a ' + C.fechaCorta(t.hasta) + '</td><td class="num">' + t.dias + '</td><td class="num">' + D(t.saldo) + '</td><td class="num">' + (t.tasa == null ? '<b class="t-error">falta</b>' : C.pct(t.tasa)) + '</td><td class="num">' + D(t.interes) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="4">Saldo pendiente</th><td class="num">' + D(m.saldo) + '</td></tr><tr><th colspan="4">Interés (' + (m.pactada ? 'pactado' : 'legal') + ', base ' + p.base + ' días)</th><td class="num">' + D(m.interes) + '</td></tr>' +
        '<tr><th colspan="4">' + (cod() === 'ES' ? 'Costes de cobro (art. 8)' : 'Comisión fija 1 % (art. 2 ter)') + '</th><td class="num">' + D(m.compensacion) + '</td></tr></tfoot></table></div>' : '') +
      '<h3>Mensaje</h3><label for="d-tipo">Tipo de mensaje</label><select id="d-tipo">' + opciones.map(function (k) { return '<option value="' + k + '"' + (k === tipo ? ' selected' : '') + '>' + C.TIPOS_MSG[k] + '</option>'; }).join('') + '</select>' +
      '<label for="d-txt" style="margin-top:10px">Texto (puedes editarlo antes de copiar)</label><textarea id="d-txt" rows="12"></textarea>' +
      '<div class="acc"><button class="b prim" type="button" id="d-copiar">Copiar y anotar como enviado</button><a class="b" id="d-wa" href="#" target="_blank" rel="noopener">Abrir en WhatsApp</a></div>' +
      '<h3>Registrar un pago</h3><div class="acc"><input class="corto" id="d-pago" inputmode="decimal" placeholder="Monto" aria-label="Monto pagado"><input class="corto" id="d-fpago" type="date" value="' + H + '" aria-label="Fecha del pago"><button class="b" type="button" id="d-pagar">Anotar pago</button><button class="b" type="button" id="d-total">Pagó todo hoy</button></div>' +
      (f.abonos.length ? '<p class="sub">Pagos: ' + f.abonos.map(function (x) { return D(x.monto) + ' el ' + C.fechaCorta(x.fecha); }).join(' · ') + '</p>' : '') +
      '<h3>Historial de gestiones</h3>' + (f.gestiones.length ? '<ul>' + f.gestiones.slice().sort(function (x, y) { return x.fecha < y.fecha ? 1 : -1; }).map(function (g) { return '<li>' + C.fechaCorta(g.fecha) + ' · ' + h(C.TIPOS_MSG[g.tipo] || g.tipo) + (g.nota ? ': ' + h(g.nota) : '') + '</li>'; }).join('') + '</ul>' : '<p class="sub">Sin gestiones todavía.</p>') +
      '<div class="acc"><input class="corto" id="d-nota" placeholder="Anota una llamada o un compromiso de pago" aria-label="Nota de gestión"><button class="b" type="button" id="d-anotar">Anotar</button></div>' +
      '<div class="acc"><button class="b" type="button" id="d-liq">Imprimir liquidación de intereses</button><button class="b" type="button" id="d-ec">Estado de cuenta del cliente</button></div>' +
      '<div class="acc"><button class="b" type="button" id="d-editar">Editar factura</button><button class="b" type="button" id="d-borrar">Eliminar factura</button></div>';
    var sel = $('#d-tipo'), txt = $('#d-txt');
    function escribir() { txt.value = C.mensaje(sel.value, f, est, H, { cuotas: 3 }); actWA(); }
    function actWA() { $('#d-wa').href = C.enlaceWA(txt.value, /^\+?[\d\s]{8,}$/.test(f.contacto) ? f.contacto : ''); }
    sel.addEventListener('change', escribir); txt.addEventListener('input', actWA); escribir();
    $('#d-copiar').addEventListener('click', function () {
      var hecho = function () { f.gestiones.push({ fecha: H, tipo: sel.value, nota: 'mensaje copiado' }); if (sel.value === 'masc' && !f.masc) f.masc = H; guardar(); aviso('Copiado y anotado. ' + (sel.value === 'masc' ? 'Guarda la prueba de envío y de recepción: el plazo de 30 días corre desde que el cliente la recibe (ajusta la fecha en «Editar» si llega otro día).' : '')); pintar(); abrir(id, sel.value); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt.value).then(hecho, function () { txt.select(); aviso('Selecciona el texto y cópialo con Ctrl+C.', true); });
      else { txt.select(); hecho(); }
    });
    $('#d-pagar').addEventListener('click', function () {
      var v = C.leerMonto($('#d-pago').value, cod()), fp = $('#d-fpago').value;
      if (!(v > 0) || !C.esISO(fp)) { aviso('Escribe un monto y una fecha válidos.', true); return; }
      f.abonos.push({ fecha: fp, monto: v, nota: '' }); est.facturas = est.facturas.map(function (x) { return x.id === id ? C.normalizarFactura(f, cod()) : x; });
      guardar(); aviso('Pago anotado.'); pintar(); abrir(id);
    });
    $('#d-total').addEventListener('click', function () {
      var s = C.saldoEn(f, H); if (s <= 0) { aviso('Esta factura ya está pagada.'); return; }
      f.abonos.push({ fecha: H, monto: s, nota: 'pago total' }); guardar(); aviso('Factura marcada como pagada.'); pintar(); abrir(id, 'gracias');
    });
    $('#d-anotar').addEventListener('click', function () { var n = $('#d-nota').value.trim(); if (!n) return; f.gestiones.push({ fecha: H, tipo: 'nota', nota: n }); guardar(); pintar(); abrir(id); });
    $('#d-liq').addEventListener('click', function () { $('#dlg').close(); imprimir(C.htmlLiquidacion(f, est, H), 'Liquidación ' + f.cliente + ' ' + (f.numero || '') + ' ' + H); });
    $('#d-ec').addEventListener('click', function () { $('#dlg').close(); imprimir(C.htmlEstadoCuenta(C.estadoCuenta(est, f.cliente, H), est), 'Estado de cuenta ' + f.cliente + ' ' + H); });
    $('#d-editar').addEventListener('click', function () { editando = f; $('#dlg').close(); ir('nueva'); });
    $('#d-borrar').addEventListener('click', function () {
      if (!confirm('¿Eliminar la factura ' + (f.numero || '') + ' de ' + f.cliente + '? No se puede deshacer (salvo con un respaldo).')) return;
      est.facturas = est.facturas.filter(function (x) { return x.id !== id; }); guardar(); $('#dlg').close(); pintar(); aviso('Factura eliminada.');
    });
    var d = $('#dlg'); if (!d.open) d.showModal();
  }
  $('#dlg-cerrar').addEventListener('click', function () { $('#dlg').close(); });

  // ---------- Clientes ----------
  function vClientes() {
    var r = C.resumen(est, hoy()), el = $('#v-clientes');
    el.innerHTML = '<h2>Clientes</h2><p class="sub">Quién te debe más, quién se atrasa más y cuántos días tarda en pagarte cada uno (según las facturas que ya pagó).</p>' +
      (r.listaClientes.length ? '<div class="tabla"><table><thead><tr><th>Cliente</th><th class="num">Facturas</th><th class="num">Por cobrar</th><th class="num">Vencido</th><th class="num">Interés a la fecha</th><th class="num">Mayor atraso</th><th class="num">Días promedio de pago</th><th></th></tr></thead><tbody>' +
        r.listaClientes.map(function (c) {
          return '<tr><td>' + h(c.cliente) + '</td><td class="num">' + c.facturas + '</td><td class="num">' + D(c.saldo) + '</td><td class="num">' + D(c.vencido) + '</td><td class="num">' + D(c.interes) + '</td><td class="num">' + (c.maxMora ? c.maxMora + ' días' : '') + '</td><td class="num">' + (c.promedioPago == null ? 'sin datos' : c.promedioPago + ' días') + '</td><td><button class="b chico" type="button" data-ec="' + h(c.cliente) + '">Estado de cuenta</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="vacio">Sin clientes todavía.</p>');
  }

  // ---------- Importar ----------
  function vImportar() {
    var el = $('#v-importar');
    el.innerHTML = '<h2>Importar facturas</h2><p>Sube un CSV (o pégalo) con una fila por factura. Reconoce tres formatos solo:</p>' +
      '<ul><li><b>Registro de Compras y Ventas del SII (Chile)</b>: en el sitio del SII, Registro de Compras y Ventas → Ventas → «Descargar detalles». Toma la fecha de recepción, marca en disputa las facturas reclamadas y descuenta las notas de crédito de la factura que citan.</li>' +
      '<li><b>Libro registro de facturas expedidas (España)</b>, con el diseño normalizado de la AEAT que exportan muchos programas de facturación. Une las líneas de una misma factura y toma los cobros anotados.</li>' +
      '<li><b>Cualquier planilla</b> con columnas como <b>Cliente / Razón social</b>, <b>Número / Folio</b>, <b>Fecha</b>, <b>Vencimiento</b>, <b>Total / Importe</b> y <b>Pagado</b>. Desde Excel: «Guardar como» → CSV.</li></ul>' +
      '<div class="acc"><label class="b prim archivo">Elegir archivo CSV<input type="file" id="imp-csv" accept=".csv,.txt,text/csv"></label><button class="b" type="button" id="imp-ej">Ejemplo: planilla</button><button class="b" type="button" id="imp-ej-sii">Ejemplo: registro del SII</button><button class="b" type="button" id="imp-ej-aeat">Ejemplo: libro de la AEAT</button></div>' +
      '<label for="imp-txt" style="margin-top:12px">O pega aquí el contenido</label><textarea id="imp-txt" rows="7"></textarea>' +
      '<div class="acc"><button class="b" type="button" id="imp-leer">Revisar antes de importar</button></div><div id="imp-res"></div>';
    $('#imp-csv').addEventListener('change', function (e) { var f = e.target.files[0]; if (f) leerArchivo(f, function (t) { $('#imp-txt').value = t; revisar(); }); });
    $('#imp-ej').addEventListener('click', function () { $('#imp-txt').value = C.ejemploCSV(); revisar(); });
    $('#imp-ej-sii').addEventListener('click', function () { $('#imp-txt').value = C.ejemploRCV(hoy()); revisar(); });
    $('#imp-ej-aeat').addEventListener('click', function () { $('#imp-txt').value = C.ejemploLibroES(hoy()); revisar(); });
    $('#imp-leer').addEventListener('click', revisar);
  }
  function revisar() {
    var res = $('#imp-res'), r;
    try { r = C.importarTabla(C.leerCSV($('#imp-txt').value), cod()); }
    catch (e) { res.innerHTML = '<p class="err">' + h(e.message) + '</p>'; return; }
    var H = hoy();
    res.innerHTML = '<p class="sub">Formato reconocido: <b>' + h(r.nombreFormato) + '</b></p>' +
      (r.notas.length ? '<ul class="notas-imp">' + r.notas.map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + '</ul>' : '') +
      '<p class="ok">' + r.facturas.length + (r.facturas.length === 1 ? ' factura lista' : ' facturas listas') + ' para importar' + (r.omitidas.length ? ' · ' + r.omitidas.length + ' filas omitidas' : '') + '.</p>' +
      (r.omitidas.length ? '<p class="err">' + r.omitidas.map(h).join('\n') + '</p>' : '') +
      '<div class="tabla"><table><thead><tr><th>Cliente</th><th>N.º</th><th>Vence</th><th class="num">Monto</th><th class="num">Saldo</th><th></th></tr></thead><tbody>' +
      r.facturas.map(function (f) { return '<tr><td>' + h(f.cliente) + '</td><td>' + h(f.numero) + '</td><td>' + C.fechaCorta(C.vencimiento(f, cod())) + '</td><td class="num">' + D(f.monto) + '</td><td class="num">' + D(C.saldoEn(f, H)) + '</td><td>' + (f.reclamada ? '<span class="tag t-info">Reclamada</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="acc"><button class="b prim" type="button" id="imp-ok">Importar ' + r.facturas.length + '</button></div>';
    $('#imp-ok').addEventListener('click', function () {
      var ya = {}, nuevas = 0; est.facturas.forEach(function (f) { ya[C.plegar(f.cliente + '|' + f.numero)] = 1; });
      r.facturas.forEach(function (f) { if (f.numero && ya[C.plegar(f.cliente + '|' + f.numero)]) return; est.facturas.push(f); nuevas++; });
      guardar(); aviso(nuevas + ' facturas importadas' + (r.facturas.length - nuevas ? ' (' + (r.facturas.length - nuevas) + ' ya estaban y se omitieron)' : '') + '.'); ir('hoy');
    });
  }

  // ---------- Negocio y tasas ----------
  function vReglas() {
    var n = est.negocio, el = $('#v-reglas'), tabla = est.tasas[cod()] || [];
    el.innerHTML = '<h2>Tu negocio y tasas</h2><form id="f-neg" class="form">' +
      '<div><label for="n-pais">País (define la ley que se aplica)</label><select id="n-pais"><option value="CL"' + (n.pais === 'CL' ? ' selected' : '') + '>Chile · Ley 19.983</option><option value="ES"' + (n.pais === 'ES' ? ' selected' : '') + '>España · Ley 3/2004</option></select></div>' +
      '<div><label for="n-nombre">Nombre de tu empresa</label><input id="n-nombre" value="' + h(n.nombre) + '"></div>' +
      '<div><label for="n-firma">Quién firma los mensajes</label><input id="n-firma" value="' + h(n.firma) + '"></div>' +
      '<div class="ancho"><label for="n-pago">Datos para el pago (van al final de cada mensaje)</label><textarea id="n-pago" rows="3">' + h(n.pago) + '</textarea></div>' +
      '<div><label for="n-aviso">Avisar cuántos días antes del vencimiento</label><input id="n-aviso" type="number" min="1" max="30" value="' + h(n.avisoDias) + '"></div>' +
      '<div class="acc ancho"><button class="b prim" type="submit">Guardar</button></div></form>' +
      '<h3>Tasas de interés por período (' + C.pais(cod()).nombre + ')</h3>' +
      (cod() === 'ES' ? '<p class="sub">Precargadas las dos tasas de 2026 publicadas en el BOE (10,15 % y 10,40 %). La del primer semestre de 2027 se publica a fines de diciembre: agrégala cuando salga. Si tu contrato pacta otro interés, anótalo en la factura.</p>'
        : '<p class="sub">La ley usa el <b>interés corriente para operaciones no reajustables en moneda nacional de 90 días o más, de más de 200 UF y hasta 5.000 UF</b>, que la CMF publica cada mes. Búscalo en las <a href="' + C.FUENTES.cl_tasas + '" target="_blank" rel="noopener">estadísticas de la CMF</a> («tasas de interés corriente y máxima convencional») y anótalo aquí con su período. Cobro en Regla no trae una tasa precargada para Chile porque no pudimos verificar la vigente en una fuente oficial.</p>') +
      '<div class="tabla"><table><thead><tr><th>Desde</th><th>Hasta</th><th class="num">Tasa anual</th><th>Fuente o nota</th><th></th></tr></thead><tbody>' +
      tabla.map(function (t, i) { return '<tr><td>' + C.fechaCorta(t.desde) + '</td><td>' + C.fechaCorta(t.hasta) + '</td><td class="num">' + C.pct(t.tasa) + '</td><td>' + h(t.nota) + '</td><td><button class="b chico" type="button" data-quitar-tasa="' + i + '">Quitar</button></td></tr>'; }).join('') +
      (tabla.length ? '' : '<tr><td colspan="5">Sin tasas cargadas.</td></tr>') + '</tbody></table></div>' +
      '<form id="f-tasa" class="fila-ed t"><div><label for="t-desde">Desde</label><input id="t-desde" type="date" required></div><div><label for="t-hasta">Hasta</label><input id="t-hasta" type="date" required></div><div><label for="t-tasa">Tasa anual %</label><input id="t-tasa" inputmode="decimal" required></div><div><label for="t-nota">Fuente</label><input id="t-nota"></div><div></div><button class="b" type="submit">Agregar tasa</button></form><div id="t-err"></div>';
    $('#f-neg').addEventListener('submit', function (e) {
      e.preventDefault();
      var cambia = $('#n-pais').value !== n.pais;
      Object.assign(n, { pais: $('#n-pais').value, nombre: $('#n-nombre').value.trim(), firma: $('#n-firma').value.trim(), pago: $('#n-pago').value.trim(), avisoDias: Math.max(1, Math.min(30, parseInt($('#n-aviso').value, 10) || 5)) });
      guardar(); aviso('Datos guardados.' + (cambia ? ' Ahora se aplican las reglas de ' + C.pais(n.pais).nombre + '. Revisa que los montos de tus facturas estén en ' + C.pais(n.pais).moneda + '.' : '')); vReglas();
    });
    $('#f-tasa').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = { desde: $('#t-desde').value, hasta: $('#t-hasta').value, tasa: C.leerTasa($('#t-tasa').value), nota: $('#t-nota').value.trim() };
      var nueva = tabla.concat([t]), err = C.validarTabla(nueva);
      if (t.tasa == null) err.unshift('Escribe la tasa como número, por ejemplo 20,06.');
      if (err.length) { $('#t-err').innerHTML = '<p class="err">' + err.map(h).join('\n') + '</p>'; return; }
      est.tasas[cod()] = nueva.sort(function (a, b) { return a.desde < b.desde ? -1 : 1; }); guardar(); aviso('Tasa agregada.'); vReglas();
    });
  }

  // ---------- Qué dice la ley ----------
  function vLey() {
    var F = C.FUENTES;
    $('#v-ley').innerHTML = '<div class="ley"><h2>Qué dice la ley</h2><p class="sub">Resumen de lo que usa Cobro en Regla para calcular. Revisado el 16-12-2026 en las fuentes enlazadas. No es asesoría legal.</p>' +
      '<h3>Chile · Ley 19.983 (texto de la Ley 21.131, «pago a 30 días»)</h3>' +
      '<p><b>Plazo:</b> las facturas se pagan dentro de 30 días corridos desde su recepción; un plazo mayor solo vale en casos excepcionales, por escrito y registrado (art. 2).</p>' +
      '<p><b>Interés:</b> si no se paga a tiempo, el deudor queda en mora y, «desde el primer día de mora o simple retardo y hasta la fecha del pago efectivo», debe el interés corriente para operaciones no reajustables en moneda nacional de más de 90 días, de más de 200 UF y hasta 5.000 UF (art. 2 bis). Cobro en Regla lo calcula como interés simple en base de 360 días.</p>' +
      '<p><b>Comisión:</b> además, una comisión fija por recuperación de pagos del 1 % del saldo insoluto (art. 2 ter). Se calcula sobre el saldo que había al vencer.</p>' +
      '<p class="fuente">Fuentes: <a href="' + F.cl_ley + '" target="_blank" rel="noopener">Ley 21.131 en LeyChile</a>; texto de los arts. 2 bis y 2 ter citado en el boletín tributario de la Cámara Nacional de Comercio (junio de 2019). Tasas: <a href="' + F.cl_tasas + '" target="_blank" rel="noopener">CMF</a>.</p>' +
      '<h3>España · Ley 3/2004 de lucha contra la morosidad (entre empresas)</h3>' +
      '<p><b>Plazo:</b> sin plazo pactado, 30 días naturales desde la recepción de la mercancía o el servicio; el pacto no puede pasar de 60 días naturales (art. 4).</p>' +
      '<p><b>Interés:</b> se debe «automáticamente por el mero incumplimiento», sin necesidad de aviso (art. 5). Si no se pactó otro, es el tipo del BCE más 8 puntos, que se publica cada semestre en el BOE (art. 7): <b>10,15 %</b> en el primer semestre de 2026 y <b>10,40 %</b> en el segundo. Cobro en Regla lo calcula como interés simple en base de 365 días.</p>' +
      '<p><b>Costes de cobro:</b> 40 euros fijos que se añaden «sin necesidad de petición expresa», más los costes acreditados que los superen (art. 8). Se aplican por factura.</p>' +
      '<p><b>Antes de demandar:</b> desde el 3 de abril de 2025, para la mayoría de las demandas civiles (también el monitorio, según los tribunales que lo han resuelto) hay que intentar antes una negociación. Si la otra parte no responde por escrito en 30 días naturales desde que recibió tu solicitud, el intento se da por terminado sin acuerdo (Ley Orgánica 1/2025, arts. 5 y 10). Guarda la prueba de envío y de recepción.</p>' +
      '<p class="fuente">Fuentes: <a href="' + F.es_ley + '" target="_blank" rel="noopener">Ley 3/2004 (texto consolidado, BOE)</a>; tasas: <a href="' + F.es_2026s1 + '" target="_blank" rel="noopener">BOE-A-2025-27201</a> y <a href="' + F.es_2026s2 + '" target="_blank" rel="noopener">BOE-A-2026-14327</a>; <a href="' + F.masc + '" target="_blank" rel="noopener">Ley Orgánica 1/2025</a>.</p>' +
      '<h3>Lo que Cobro en Regla no hace</h3><p>No emite la factura de los intereses (en Chile se documentan con una factura exenta, según el SII), no presenta demandas y no envía nada por ti. Las ventas a consumidores finales no se rigen por estas leyes.</p></div>';
  }

  // ---------- Eventos globales ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-abrir],[data-ir],[data-ej],[data-filtro],[data-quitar-tasa],[data-ec]'); if (!t) return;
    if (t.hasAttribute('data-ec')) { imprimir(C.htmlEstadoCuenta(C.estadoCuenta(est, t.dataset.ec, hoy()), est), 'Estado de cuenta ' + t.dataset.ec + ' ' + hoy()); return; }
    if (t.dataset.abrir) abrir(t.dataset.abrir, t.dataset.tipo);
    else if (t.dataset.ir) ir(t.dataset.ir);
    else if (t.hasAttribute('data-ej')) $('#ejemplo').click();
    else if (t.dataset.filtro) { filtro = t.dataset.filtro; vFacturas(); }
    else if (t.dataset.quitarTasa) { est.tasas[cod()].splice(+t.dataset.quitarTasa, 1); guardar(); vReglas(); }
  });
  $('#ejemplo').addEventListener('click', function () {
    if (est.facturas.length && !confirm('El ejemplo reemplaza tus datos actuales. ¿Seguir? (Exporta un respaldo antes si los necesitas.)')) return;
    est = C.ejemplo(cod(), hoy()); guardar(); aviso('Ejemplo cargado con las reglas de ' + C.pais(cod()).nombre + '. Cambia el país en «Tu negocio y tasas» para ver el otro.'); ir('hoy');
  });
  $('#exp-json').addEventListener('click', function () { descargar('cobro-en-regla-' + hoy() + '.json', C.respaldo(est, hoy()), 'application/json'); });
  $('#imp-json').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    leerArchivo(f, function (t) { est = C.leerRespaldo(t); guardar(); aviso('Respaldo importado: ' + est.facturas.length + ' facturas.'); ir('hoy'); });
    e.target.value = '';
  });
  $('#exp-csv').addEventListener('click', function () { descargar('cobranza-' + hoy() + '.csv', C.exportarCSV(est, hoy()), 'text/csv;charset=utf-8'); });
  $('#exp-ics').addEventListener('click', function () { descargar('vencimientos-' + hoy() + '.ics', C.calendario(est, hoy()), 'text/calendar'); });
  $('#borrar').addEventListener('click', function () {
    if (!confirm('¿Borrar todas tus facturas y ajustes de este navegador? No se puede deshacer.')) return;
    est = C.estadoVacio(); guardar(); aviso('Datos borrados.'); ir('hoy');
  });

  cargar(); pestañas(); ir('hoy');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
