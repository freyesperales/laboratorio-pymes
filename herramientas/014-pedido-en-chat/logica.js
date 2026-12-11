/* Pedido en Chat · lógica (sin interfaz). Plataforma 014 del Laboratorio Pymes.
   Desde el 15-11-2026 la app WhatsApp Business retira sus herramientas de pedidos: el catálogo y los
   carritos siguen, pero el registro, el estado y el seguimiento de cada pedido quedan fuera de la app.
   Esta lógica lee el mensaje del cliente contra tu catálogo, arma el pedido, calcula totales y saldos,
   escribe los mensajes de confirmación y resume qué cobrar, preparar y despachar.
   Funciona en el navegador (window.PedidoEnChat) y en Node (module.exports). */
(function (raiz) {
  'use strict';

  var FUENTES = {
    cambio: 'https://faq.whatsapp.com/945451233102323',
    compras: 'https://faq.whatsapp.com/1312962072846852'
  };
  var FECHAS = { retiro: '2026-11-15', finGracia: '2026-12-28' };

  var PAISES = {
    CL: { nombre: 'Chile', moneda: 'CLP', locale: 'es-CL', decimales: 0, prefijo: '56', pagos: ['Transferencia', 'Efectivo', 'Link de pago', 'Tarjeta al entregar'] },
    ES: { nombre: 'España', moneda: 'EUR', locale: 'es-ES', decimales: 2, prefijo: '34', pagos: ['Bizum', 'Transferencia', 'Efectivo', 'Tarjeta al entregar'] },
    OTRO: { nombre: 'Otro país', moneda: 'USD', locale: 'es', decimales: 2, prefijo: '', pagos: ['Transferencia', 'Efectivo', 'Link de pago', 'Tarjeta al entregar'] }
  };

  // Orden del flujo. «cancelado» queda fuera del flujo.
  var ESTADOS = {
    nuevo: { nombre: 'Por confirmar', orden: 0, clase: 'nuevo' },
    confirmado: { nombre: 'Confirmado', orden: 1, clase: 'conf' },
    preparado: { nombre: 'Preparado', orden: 2, clase: 'prep' },
    despachado: { nombre: 'En camino o listo para retiro', orden: 3, clase: 'desp' },
    entregado: { nombre: 'Entregado', orden: 4, clase: 'entr' },
    cancelado: { nombre: 'Cancelado', orden: 9, clase: 'canc' }
  };
  var FLUJO = ['nuevo', 'confirmado', 'preparado', 'despachado', 'entregado'];

  // ---------- Texto ----------
  function plegar(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function htmlSeguro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pais(cod) { return PAISES[cod] || PAISES.CL; }
  function dinero(n, cod) {
    var p = pais(cod);
    var v = Number(n || 0);
    var s = v.toLocaleString(p.locale, { minimumFractionDigits: p.decimales, maximumFractionDigits: p.decimales });
    return p.moneda === 'EUR' ? s + ' €' : p.moneda === 'CLP' ? '$' + s : s + ' ' + p.moneda;
  }
  function redondear(n, cod) { var f = Math.pow(10, pais(cod).decimales); return Math.round(Number(n || 0) * f) / f; }

  // «$12.990», «12.990», «12,90 €», «12.90», «1.299,50», «1,299.50»
  function leerPrecio(s, cod) {
    if (typeof s === 'number') return isFinite(s) ? s : 0;
    var t = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
    if (!t) return 0;
    var coma = t.lastIndexOf(','), punto = t.lastIndexOf('.');
    if (coma >= 0 && punto >= 0) {
      t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    } else if (coma >= 0) {
      // una coma con 3 dígitos detrás en Chile es separador de miles; si no, decimal
      t = /,\d{3}$/.test(t) && pais(cod).decimales === 0 ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.');
    } else if (punto >= 0) {
      var partes = t.split('.');
      if (partes.length > 2 || (/\.\d{3}$/.test(t) && pais(cod).decimales === 0)) t = t.replace(/\./g, '');
    }
    var v = parseFloat(t);
    return isFinite(v) ? v : 0;
  }

  // ---------- CSV ----------
  function leerCSV(txt) {
    txt = String(txt == null ? '' : txt).replace(/^﻿/, '');
    var primera = txt.split(/\r?\n/)[0] || '', sep = ',', max = -1;
    [';', '\t', ','].forEach(function (s) { var n = primera.split(s).length; if (n > max) { max = n; sep = s; } });
    var filas = [], fila = [], campo = '', comillas = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt.charAt(i);
      if (comillas) {
        if (c === '"') { if (txt.charAt(i + 1) === '"') { campo += '"'; i++; } else comillas = false; }
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === sep) { fila.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && txt.charAt(i + 1) === '\n') i++;
        fila.push(campo); campo = '';
        if (fila.some(function (x) { return x.trim() !== ''; })) filas.push(fila);
        fila = [];
      } else campo += c;
    }
    fila.push(campo);
    if (fila.some(function (x) { return x.trim() !== ''; })) filas.push(fila);
    return filas;
  }
  function celdaCSV(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita que una planilla lo ejecute como fórmula
    return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function aCSV(filas) { return '﻿' + filas.map(function (f) { return f.map(celdaCSV).join(';'); }).join('\r\n') + '\r\n'; }

  // ---------- Catálogo ----------
  // Shopify («Title», «Variant Price», «Variant SKU», «Variant Inventory Qty», «Option1 Value»),
  // WooCommerce («Name», «Regular price», «Sale price», «SKU», «Stock»), Meta/Merchant («title», «price», «id»)
  // o una planilla propia (nombre, precio, stock, alias).
  var COLS = {
    nombre: ['nombre', 'producto', 'title', 'titulo', 'name', 'item', 'articulo'],
    variante: ['option1 value', 'variante', 'variant', 'talla', 'color', 'formato'],
    precio: ['precio', 'variant price', 'sale price', 'regular price', 'price', 'valor', 'precio venta'],
    sku: ['sku', 'variant sku', 'codigo', 'id', 'referencia'],
    stock: ['stock', 'variant inventory qty', 'inventario', 'cantidad', 'existencias', 'disponible'],
    alias: ['alias', 'tambien se dice', 'otros nombres', 'palabras']
  };
  function detectarColumnas(cab) {
    var p = cab.map(plegar), res = {};
    Object.keys(COLS).forEach(function (k) {
      for (var i = 0; i < COLS[k].length && res[k] == null; i++) {
        var j = p.indexOf(COLS[k][i]);
        if (j >= 0 && Object.keys(res).map(function (x) { return res[x]; }).indexOf(j) < 0) res[k] = j;
      }
    });
    return res;
  }
  function catalogoDesdeTabla(filas, cod) {
    if (!filas || filas.length < 2) throw new Error('El archivo no tiene filas de productos.');
    var c = detectarColumnas(filas[0]);
    if (c.nombre == null) throw new Error('No encontré la columna del nombre del producto (nombre, producto, title o name).');
    if (c.precio == null) throw new Error('No encontré la columna del precio (precio, price o Variant Price).');
    var lista = [], ultimoNombre = '', vistos = {};
    filas.slice(1).forEach(function (f, i) {
      var nombre = (f[c.nombre] || '').trim();
      // Shopify deja vacío el título en las filas de variantes del mismo producto
      if (!nombre && c.variante != null && (f[c.variante] || '').trim()) nombre = ultimoNombre;
      if (!nombre) return;
      ultimoNombre = nombre;
      var variante = c.variante != null ? (f[c.variante] || '').trim() : '';
      if (/^default title$/i.test(variante)) variante = '';
      var completo = variante ? nombre + ' ' + variante : nombre;
      var precio = leerPrecio(f[c.precio], cod);
      var stockTxt = c.stock != null ? String(f[c.stock] || '').trim() : '';
      var clave = plegar(completo);
      if (vistos[clave]) return;
      vistos[clave] = 1;
      lista.push({
        id: (c.sku != null && (f[c.sku] || '').trim()) || 'p' + (i + 1),
        nombre: completo,
        precio: precio,
        stock: stockTxt === '' ? null : Math.max(0, Math.round(Number(stockTxt.replace(',', '.')) || 0)),
        alias: c.alias != null ? String(f[c.alias] || '').split(/[,|/]/).map(function (s) { return s.trim(); }).filter(Boolean) : []
      });
    });
    if (!lista.length) throw new Error('No encontré productos con nombre en el archivo.');
    // ids repetidos (variantes con el mismo SKU vacío o duplicado)
    var ids = {};
    lista.forEach(function (p, i) { if (ids[p.id]) p.id = p.id + '-' + (i + 1); ids[p.id] = 1; });
    return lista;
  }
  function catalogoACSV(cat) {
    return aCSV([['nombre', 'precio', 'sku', 'stock', 'alias']].concat(cat.map(function (p) {
      return [p.nombre, p.precio, p.id, p.stock == null ? '' : p.stock, (p.alias || []).join(', ')];
    })));
  }

  // ---------- Lector de mensajes ----------
  var NUMEROS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30 };
  var RELLENO = ('hola buenas buenos buen dia dias tarde tardes noche noches quiero quisiera queria me te le nos das dar da mandas manda mandame envias envia enviame ' +
    'porfa porfi por favor porfavor gracias necesito seria serian para de del la las el los lo al unidades unidad unid u x c/u cu cada ' +
    'si tienes tiene tienen hay pedido pedir comprar encargar encargo hacer quedo saludos ok vale perfecto mas tambien ademas con sin otro otra otros otras ' +
    'kilos kilo kg gr gramos litro litros lt que y o a en mi mis su sus favor tal como estas esta ' +
    'cuanto cuesta sale valor precio total envio despacho retiro retirar mañana manana hoy pasado lunes martes miercoles jueves viernes sabado domingo').split(' ');
  var RELLENO_SET = {}; RELLENO.forEach(function (w) { RELLENO_SET[w] = 1; });
  // Palabras de cantidad que no deben tratarse como producto
  ['un', 'una', 'uno', 'par', 'media', 'medio', 'docena', 'docenas'].forEach(function (w) { RELLENO_SET[w] = 1; });

  // En los nombres del catálogo solo se ignoran artículos y preposiciones (y unidades sueltas como «g» o «ml»)
  var STOP_PRODUCTO = {}; 'de del la las el los y con sin para al a en por g gr ml cc kg lt un una'.split(' ').forEach(function (w) { STOP_PRODUCTO[w] = 1; });
  function singular(w) {
    if (w.length > 4 && /ces$/.test(w)) return w.slice(0, -3) + 'z';
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function fichas(texto) {
    return plegar(texto).replace(/[^a-z0-9ñ\s]/g, ' ').split(/\s+/).filter(Boolean).map(singular);
  }
  function fichasProducto(p) {
    var util = function (w) { return !STOP_PRODUCTO[w] && !/^\d+$/.test(w) && w.length > 1; };
    var todos = [fichas(p.nombre).filter(util)];
    (p.alias || []).forEach(function (a) { var f = fichas(a).filter(util); if (f.length) todos.push(f); });
    return todos;
  }
  function distancia(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    var m = [], i, j;
    for (i = 0; i <= a.length; i++) m[i] = [i];
    for (j = 0; j <= b.length; j++) m[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }
  function parecida(a, b) {
    if (a === b) return true;
    // «panes» → «pane» frente a «pan»; «flores» → «flore» frente a «flor»
    if (a === b + 'e' || b === a + 'e') return true;
    if (a.length >= 4 && b.length >= 4 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) return true;
    return a.length >= 5 && b.length >= 5 && distancia(a, b) <= 1;
  }
  // Separa el mensaje en trozos: líneas, comas, punto y coma, « y », « + », « más »
  function trozos(texto) {
    return String(texto || '').split(/\r?\n|[,;•·]|[.!?¡¿]+(?:\s+|$)|\s\+\s|\s(?:y|e|mas|más|tambien|también|ademas|además)\s/i)
      .map(function (s) { return s.replace(/^[\s\-*–]+|[\s.!?¡¿:]+$/g, '').trim(); })
      .filter(Boolean);
  }
  function cantidadDe(t) {
    var p = plegar(t);
    var m;
    if ((m = p.match(/(?:^|\s)x\s*(\d{1,3})\b/)) || (m = p.match(/\b(\d{1,3})\s*x(?:\s|$)/))) return Number(m[1]);
    if (/\bmedia docena\b/.test(p)) return 6;
    if ((m = p.match(/\b(\d{1,2})\s*docenas?\b/))) return Number(m[1]) * 12;
    if (/\bdocena\b/.test(p)) return 12;
    if (/\bun par\b/.test(p)) return 2;
    if ((m = p.match(/(?:^|\s)(\d{1,3})(?:\s|$|u\b|un)/))) return Number(m[1]);
    var palabras = p.replace(/[^a-z\s]/g, ' ').split(/\s+/);
    for (var i = 0; i < palabras.length; i++) if (NUMEROS[palabras[i]] && palabras[i] !== 'un' && palabras[i] !== 'una' && palabras[i] !== 'uno') return NUMEROS[palabras[i]];
    return null;
  }
  function puntuar(fr, fp) {
    var hits = 0;
    fp.forEach(function (w) { if (fr.some(function (x) { return parecida(x, w); })) hits++; });
    return { hits: hits, score: fp.length ? hits / fp.length : 0 };
  }
  // Devuelve { lineas: [{productoId, nombre, cantidad, precio, texto, confianza, opciones}], dudas: [texto] }
  function leerMensaje(texto, catalogo) {
    var lineas = [], dudas = [];
    var cat = (catalogo || []).map(function (p) { return { p: p, f: fichasProducto(p) }; });
    trozos(texto).forEach(function (t) {
      var fr = fichas(t).filter(function (w) { return !RELLENO_SET[w] && !NUMEROS[w] && !/^\d+$/.test(w) && !/^\d+x$|^x\d+$/.test(w); });
      var cant = cantidadDe(t);
      if (!fr.length) return; // saludo, cantidades sueltas o relleno
      var mejores = [], mejor = { score: 0, hits: 0 };
      cat.forEach(function (c) {
        var best = { score: 0, hits: 0 };
        c.f.forEach(function (fp) { var r = puntuar(fr, fp); if (r.score > best.score || (r.score === best.score && r.hits > best.hits)) best = r; });
        if (best.hits === 0) return;
        if (best.score > mejor.score || (best.score === mejor.score && best.hits > mejor.hits)) { mejor = best; mejores = [c.p]; }
        else if (best.score === mejor.score && best.hits === mejor.hits) mejores.push(c.p);
      });
      if (!mejores.length || mejor.score < 0.5) {
        // Solo es duda si parece un pedido (trae cantidad o dos palabras con contenido)
        if (cant != null || fr.length >= 2) dudas.push(t);
        return;
      }
      var elegido = mejores[0];
      var conf = mejores.length > 1 ? 'duda' : mejor.score >= 0.99 ? 'alta' : 'media';
      var existente = mejores.length === 1 && lineas.filter(function (l) { return l.productoId === elegido.id && l.confianza !== 'duda'; })[0];
      if (existente) { existente.cantidad += cant || 1; existente.texto += ' / ' + t; return; }
      lineas.push({
        productoId: elegido.id, nombre: elegido.nombre, cantidad: cant || 1, precio: elegido.precio, texto: t, confianza: conf,
        opciones: mejores.length > 1 ? mejores.map(function (p) { return p.id; }) : []
      });
    });
    return { lineas: lineas, dudas: dudas };
  }

  // ---------- Pedidos ----------
  function hoyISO(d) { d = d || new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function siguienteNumero(pedidos) {
    var max = 0;
    (pedidos || []).forEach(function (p) { var m = /^P-(\d+)$/.exec(p.id || ''); if (m) max = Math.max(max, Number(m[1])); });
    return 'P-' + String(max + 1).padStart(4, '0');
  }
  function pedidoVacio(pedidos, fecha) {
    return {
      id: siguienteNumero(pedidos), creado: fecha || hoyISO(), estado: 'nuevo',
      cliente: { nombre: '', telefono: '' }, lineas: [],
      entrega: { tipo: 'retiro', direccion: '', costo: 0, fecha: '' },
      pago: { medio: '', pagado: 0 }, descuento: 0, notas: '', seguimiento: '',
      historial: [{ fecha: fecha || hoyISO(), estado: 'nuevo' }]
    };
  }
  function totales(p, cod) {
    var sub = 0;
    (p.lineas || []).forEach(function (l) { sub += Math.max(0, Number(l.cantidad) || 0) * Math.max(0, Number(l.precio) || 0); });
    sub = redondear(sub, cod);
    var desc = Math.min(sub, Math.max(0, Number(p.descuento) || 0));
    var envio = p.entrega && p.entrega.tipo === 'despacho' ? Math.max(0, Number(p.entrega.costo) || 0) : 0;
    var total = redondear(sub - desc + envio, cod);
    var pagado = Math.max(0, Number(p.pago && p.pago.pagado) || 0);
    var saldo = p.estado === 'cancelado' ? 0 : redondear(Math.max(0, total - pagado), cod);
    return { subtotal: sub, descuento: desc, envio: envio, total: total, pagado: pagado, saldo: saldo, unidades: (p.lineas || []).reduce(function (a, l) { return a + (Number(l.cantidad) || 0); }, 0), estadoPago: pagado <= 0 ? 'pendiente' : pagado + 1e-9 < total ? 'parcial' : 'pagado' };
  }
  function cambiarEstado(p, nuevo, fecha) {
    if (!ESTADOS[nuevo]) throw new Error('Estado desconocido: ' + nuevo);
    if (p.estado === nuevo) return p;
    p.estado = nuevo;
    p.historial = (p.historial || []).concat([{ fecha: fecha || hoyISO(), estado: nuevo }]);
    return p;
  }
  function siguienteEstado(e) { var i = FLUJO.indexOf(e); return i >= 0 && i < FLUJO.length - 1 ? FLUJO[i + 1] : null; }
  function abierto(p) { return p.estado !== 'entregado' && p.estado !== 'cancelado'; }

  // ---------- Teléfono y enlaces ----------
  function normalizarTelefono(tel, cod) {
    var d = String(tel || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.charAt(0) === '+') return d.slice(1).replace(/\D/g, '');
    d = d.replace(/\D/g, '').replace(/^00/, '');
    var pre = pais(cod).prefijo;
    if (pre === '56' && /^9\d{8}$/.test(d)) return '56' + d;
    if (pre === '34' && /^[6789]\d{8}$/.test(d)) return '34' + d;
    return d;
  }
  function enlaceWhatsApp(tel, texto, cod) {
    var n = normalizarTelefono(tel, cod);
    return 'https://wa.me/' + (n ? n : '') + '?text=' + encodeURIComponent(texto || '');
  }

  // ---------- Mensajes ----------
  function negocioVacio() {
    return { nombre: '', pais: 'CL', datosPago: '', retiro: '', plazo: '', firma: '' };
  }
  function listaTexto(p, cod) {
    return (p.lineas || []).map(function (l) {
      return '• ' + l.cantidad + ' × ' + l.nombre + ' — ' + dinero(l.cantidad * l.precio, cod);
    }).join('\n');
  }
  function fechaLarga(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    var d = new Date(iso + 'T12:00:00');
    var dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    return dias[d.getDay()] + ' ' + iso.slice(8, 10) + '-' + iso.slice(5, 7);
  }
  function saludo(p) { var n = (p.cliente && p.cliente.nombre || '').trim().split(/\s+/)[0]; return n ? 'Hola, ' + n + '.' : 'Hola.'; }
  function mensaje(tipo, p, neg) {
    neg = neg || negocioVacio();
    var cod = neg.pais, t = totales(p, cod), out = [];
    var firma = neg.firma || neg.nombre;
    if (tipo === 'confirmacion') {
      out.push(saludo(p) + ' Te confirmo tu pedido ' + p.id + (neg.nombre ? ' en ' + neg.nombre : '') + ':');
      out.push('');
      out.push(listaTexto(p, cod));
      if (t.descuento) out.push('Descuento: −' + dinero(t.descuento, cod));
      if (p.entrega.tipo === 'despacho') out.push('Despacho' + (p.entrega.direccion ? ' a ' + p.entrega.direccion : '') + ': ' + (t.envio ? dinero(t.envio, cod) : 'sin costo'));
      else out.push('Retiro' + (neg.retiro ? ' en ' + neg.retiro : '') + ': sin costo');
      out.push('*Total: ' + dinero(t.total, cod) + '*');
      if (t.pagado > 0 && t.saldo > 0) out.push('Ya recibimos ' + dinero(t.pagado, cod) + '; queda por pagar ' + dinero(t.saldo, cod) + '.');
      if (p.entrega.fecha) out.push((p.entrega.tipo === 'despacho' ? 'Entrega' : 'Retiro') + ' el ' + fechaLarga(p.entrega.fecha) + '.');
      else if (neg.plazo) out.push('Plazo: ' + neg.plazo + '.');
      out.push('');
      if (t.saldo > 0) {
        out.push('Pago' + (p.pago.medio ? ' por ' + p.pago.medio.toLowerCase() : '') + '.' + (neg.datosPago ? '\n' + neg.datosPago : ''));
        out.push('Cuando pagues, mándame el comprobante por aquí.');
      }
      out.push('¿Está todo correcto? Respóndeme «sí» y lo dejamos listo.');
    } else if (tipo === 'pago') {
      out.push(saludo(p) + ' Recibimos tu pago de ' + dinero(t.pagado, cod) + ' del pedido ' + p.id + '. ¡Gracias!');
      if (t.saldo > 0) out.push('Queda un saldo de ' + dinero(t.saldo, cod) + '.');
      out.push('Te aviso cuando esté listo.');
    } else if (tipo === 'cobro') {
      out.push(saludo(p) + ' Te escribo por el pedido ' + p.id + ' (' + t.unidades + (t.unidades === 1 ? ' producto' : ' productos') + '). Queda pendiente el pago de ' + dinero(t.saldo, cod) + '.');
      if (neg.datosPago) out.push(neg.datosPago);
      out.push('Si ya pagaste, mándame el comprobante y lo reviso.');
    } else if (tipo === 'despachado') {
      if (p.entrega.tipo === 'despacho') {
        out.push(saludo(p) + ' Tu pedido ' + p.id + ' va en camino' + (p.entrega.direccion ? ' a ' + p.entrega.direccion : '') + '.');
        if (p.seguimiento) out.push('Seguimiento: ' + p.seguimiento);
      } else {
        out.push(saludo(p) + ' Tu pedido ' + p.id + ' está listo para retiro' + (neg.retiro ? ' en ' + neg.retiro : '') + '.');
      }
      if (t.saldo > 0) out.push('Recuerda que queda por pagar ' + dinero(t.saldo, cod) + '.');
    } else if (tipo === 'entregado') {
      out.push(saludo(p) + ' Gracias por tu compra. Si algo no llegó como esperabas, respóndeme por aquí y lo vemos.');
    } else if (tipo === 'cancelado') {
      out.push(saludo(p) + ' Tu pedido ' + p.id + ' quedó cancelado.' + (t.pagado > 0 ? ' Te devolveremos ' + dinero(t.pagado, cod) + ' por el mismo medio en que pagaste.' : ''));
    } else throw new Error('Tipo de mensaje desconocido: ' + tipo);
    if (firma) out.push('— ' + firma);
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  // ---------- Tablero ----------
  function tablero(pedidos, catalogo, fecha, cod) {
    fecha = fecha || hoyISO();
    var r = { porConfirmar: [], porCobrar: [], aPreparar: [], aDespachar: [], atrasados: [], hoy: [], montoPorCobrar: 0, ventasAbiertas: 0, preparacion: [], stock: [] };
    var prep = {}, reservado = {};
    (pedidos || []).forEach(function (p) {
      if (p.estado === 'cancelado') return;
      var t = totales(p, cod);
      if (abierto(p)) {
        r.ventasAbiertas += t.total;
        if (p.estado === 'nuevo') r.porConfirmar.push(p);
        if (p.estado !== 'nuevo' && t.saldo > 0) { r.porCobrar.push(p); r.montoPorCobrar += t.saldo; }
        if (p.estado === 'confirmado') r.aPreparar.push(p);
        if (p.estado === 'preparado') r.aDespachar.push(p);
        if (p.entrega.fecha && p.entrega.fecha < fecha) r.atrasados.push(p);
        if (p.entrega.fecha === fecha) r.hoy.push(p);
        if (p.estado === 'nuevo' || p.estado === 'confirmado') {
          (p.lineas || []).forEach(function (l) {
            var k = l.productoId || plegar(l.nombre);
            if (p.estado === 'confirmado') {
              if (!prep[k]) prep[k] = { nombre: l.nombre, cantidad: 0, pedidos: [] };
              prep[k].cantidad += Number(l.cantidad) || 0;
              if (prep[k].pedidos.indexOf(p.id) < 0) prep[k].pedidos.push(p.id);
            }
          });
        }
        // Reserva de stock: todo lo abierto que aún no sale (nuevo, confirmado, preparado)
        if (p.estado !== 'despachado') (p.lineas || []).forEach(function (l) { if (l.productoId) reservado[l.productoId] = (reservado[l.productoId] || 0) + (Number(l.cantidad) || 0); });
      }
    });
    r.preparacion = Object.keys(prep).map(function (k) { return prep[k]; }).sort(function (a, b) { return b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre); });
    (catalogo || []).forEach(function (p) {
      if (p.stock == null || !reservado[p.id]) return;
      r.stock.push({ id: p.id, nombre: p.nombre, stock: p.stock, reservado: reservado[p.id], libre: p.stock - reservado[p.id] });
    });
    r.stock.sort(function (a, b) { return a.libre - b.libre; });
    return r;
  }

  // ---------- Exportar e importar ----------
  var CAB_LINEAS = ['pedido', 'fecha', 'estado', 'cliente', 'telefono', 'producto', 'sku', 'cantidad', 'precio', 'subtotal_linea', 'entrega', 'direccion', 'fecha_entrega', 'costo_envio', 'descuento', 'total_pedido', 'medio_pago', 'pagado', 'saldo', 'seguimiento', 'notas'];
  function pedidosACSV(pedidos, cod) {
    var filas = [CAB_LINEAS];
    (pedidos || []).forEach(function (p) {
      var t = totales(p, cod);
      var lineas = p.lineas && p.lineas.length ? p.lineas : [{ nombre: '', productoId: '', cantidad: 0, precio: 0 }];
      lineas.forEach(function (l, i) {
        filas.push([p.id, p.creado, p.estado, p.cliente.nombre, p.cliente.telefono, l.nombre, l.productoId || '', l.cantidad, l.precio, redondear(l.cantidad * l.precio, cod),
          p.entrega.tipo, p.entrega.direccion, p.entrega.fecha, i === 0 ? t.envio : '', i === 0 ? t.descuento : '', i === 0 ? t.total : '', p.pago.medio, i === 0 ? t.pagado : '', i === 0 ? t.saldo : '', p.seguimiento, i === 0 ? p.notas : '']);
      });
    });
    return aCSV(filas);
  }
  function pedidosDesdeCSV(txt, cod) {
    var filas = leerCSV(txt);
    if (filas.length < 2) throw new Error('El CSV no tiene pedidos.');
    var cab = filas[0].map(plegar), col = {};
    CAB_LINEAS.forEach(function (c) { col[c] = cab.indexOf(c); });
    if (col.pedido < 0 || col.producto < 0) throw new Error('Este CSV no es una exportación de Pedido en Chat (faltan las columnas «pedido» y «producto»).');
    var por = {}, orden = [];
    function v(f, k) { return col[k] >= 0 ? String(f[col[k]] == null ? '' : f[col[k]]).replace(/^'/, '').trim() : ''; }
    filas.slice(1).forEach(function (f) {
      var id = v(f, 'pedido'); if (!id) return;
      var p = por[id];
      if (!p) {
        p = por[id] = pedidoVacio([], v(f, 'fecha') || hoyISO());
        p.id = id; orden.push(id);
        p.estado = ESTADOS[v(f, 'estado')] ? v(f, 'estado') : 'nuevo';
        p.historial = [{ fecha: p.creado, estado: p.estado }];
        p.cliente = { nombre: v(f, 'cliente'), telefono: v(f, 'telefono') };
        p.entrega = { tipo: v(f, 'entrega') === 'despacho' ? 'despacho' : 'retiro', direccion: v(f, 'direccion'), costo: leerPrecio(v(f, 'costo_envio'), cod), fecha: /^\d{4}-\d{2}-\d{2}$/.test(v(f, 'fecha_entrega')) ? v(f, 'fecha_entrega') : '' };
        p.descuento = leerPrecio(v(f, 'descuento'), cod);
        p.pago = { medio: v(f, 'medio_pago'), pagado: leerPrecio(v(f, 'pagado'), cod) };
        p.seguimiento = v(f, 'seguimiento'); p.notas = v(f, 'notas');
      }
      var nombre = v(f, 'producto');
      if (nombre) p.lineas.push({ productoId: v(f, 'sku') || null, nombre: nombre, cantidad: Math.max(0, Number(v(f, 'cantidad').replace(',', '.')) || 0), precio: leerPrecio(v(f, 'precio'), cod) });
    });
    return orden.map(function (id) { return por[id]; });
  }
  function estadoVacio() { return { negocio: negocioVacio(), catalogo: [], pedidos: [] }; }
  function respaldo(est, fecha) { return JSON.stringify({ app: 'pedido-en-chat', version: 1, exportado: fecha || hoyISO(), negocio: est.negocio, catalogo: est.catalogo, pedidos: est.pedidos }, null, 1); }
  function limpiarPedido(p) {
    if (!p || typeof p !== 'object' || !p.id) return null;
    var base = pedidoVacio([], /^\d{4}-\d{2}-\d{2}$/.test(p.creado) ? p.creado : hoyISO());
    base.id = String(p.id).slice(0, 20);
    base.estado = ESTADOS[p.estado] ? p.estado : 'nuevo';
    base.cliente = { nombre: String((p.cliente || {}).nombre || '').slice(0, 120), telefono: String((p.cliente || {}).telefono || '').slice(0, 30) };
    base.lineas = (Array.isArray(p.lineas) ? p.lineas : []).map(function (l) {
      return { productoId: l.productoId == null ? null : String(l.productoId), nombre: String(l.nombre || '').slice(0, 200), cantidad: Math.max(0, Number(l.cantidad) || 0), precio: Math.max(0, Number(l.precio) || 0) };
    }).filter(function (l) { return l.nombre; });
    var e = p.entrega || {};
    base.entrega = { tipo: e.tipo === 'despacho' ? 'despacho' : 'retiro', direccion: String(e.direccion || '').slice(0, 300), costo: Math.max(0, Number(e.costo) || 0), fecha: /^\d{4}-\d{2}-\d{2}$/.test(e.fecha || '') ? e.fecha : '' };
    base.pago = { medio: String((p.pago || {}).medio || '').slice(0, 60), pagado: Math.max(0, Number((p.pago || {}).pagado) || 0) };
    base.descuento = Math.max(0, Number(p.descuento) || 0);
    base.notas = String(p.notas || '').slice(0, 2000);
    base.seguimiento = String(p.seguimiento || '').slice(0, 300);
    base.historial = Array.isArray(p.historial) && p.historial.length ? p.historial.filter(function (h) { return h && ESTADOS[h.estado]; }).map(function (h) { return { fecha: String(h.fecha || '').slice(0, 10), estado: h.estado }; }) : base.historial;
    return base;
  }
  function leerRespaldo(txt) {
    var o;
    try { o = JSON.parse(txt); } catch (e) { throw new Error('El archivo no es un respaldo válido (JSON dañado).'); }
    if (!o || o.app !== 'pedido-en-chat') throw new Error('Este archivo no es un respaldo de Pedido en Chat.');
    var e = estadoVacio();
    var n = o.negocio || {};
    Object.keys(e.negocio).forEach(function (k) { if (typeof n[k] === 'string') e.negocio[k] = n[k].slice(0, 600); });
    if (!PAISES[e.negocio.pais]) e.negocio.pais = 'CL';
    e.catalogo = (Array.isArray(o.catalogo) ? o.catalogo : []).filter(function (p) { return p && p.nombre; }).map(function (p, i) {
      return { id: String(p.id || 'p' + (i + 1)), nombre: String(p.nombre).slice(0, 200), precio: Math.max(0, Number(p.precio) || 0), stock: p.stock == null || p.stock === '' ? null : Math.max(0, Math.round(Number(p.stock) || 0)), alias: Array.isArray(p.alias) ? p.alias.map(String) : [] };
    });
    e.pedidos = (Array.isArray(o.pedidos) ? o.pedidos : []).map(limpiarPedido).filter(Boolean);
    return e;
  }

  // ---------- Ejemplo ----------
  function ejemploCatalogoCSV() {
    return 'nombre;precio;sku;stock;alias\n' +
      'Polera algodón verde;12990;POL-VER;8;polera verde, remera verde\n' +
      'Polera algodón negra;12990;POL-NEG;5;polera negra\n' +
      'Taza cerámica azul;6990;TAZ-AZU;12;taza azul, tazón azul\n' +
      'Vela de soya lavanda;8490;VEL-LAV;3;vela lavanda\n' +
      'Jabón artesanal avena;3990;JAB-AVE;20;jabon avena, jaboncito\n' +
      'Mermelada frambuesa 250 g;4990;MER-FRA;10;mermelada, frambuesa\n' +
      'Caja regalo grande;4500;CAJ-GDE;15;caja de regalo, envoltorio\n';
  }
  var MENSAJES_EJEMPLO = [
    { cliente: 'Camila Rojas', telefono: '+56 9 1111 1111', texto: 'Hola! quiero 2 poleras verdes talla M y una taza azul porfa. ¿Me las envuelves? 🎁', entrega: 'despacho', direccion: 'Av. Ejemplo 123, depto 45', costo: 3500, dias: 1, pagado: 0, estado: 'nuevo' },
    { cliente: 'Diego Muñoz', telefono: '+56 9 2222 2222', texto: 'Buenas, me das media docena de jabones de avena y 2 mermeladas', entrega: 'retiro', dias: 0, pagado: 0, estado: 'confirmado' },
    { cliente: 'Paula Soto', telefono: '+56 9 3333 3333', texto: '3 velas lavanda\n1 caja regalo grande', entrega: 'despacho', direccion: 'Calle Prueba 456', costo: 3500, dias: -1, pagado: 30470, estado: 'preparado' },
    { cliente: 'Andrés Pérez', telefono: '+56 9 4444 4444', texto: 'polera negra x2 + tazón azul', entrega: 'retiro', dias: 2, pagado: 15000, estado: 'confirmado' }
  ];
  function ejemplo(fecha) {
    fecha = fecha || hoyISO();
    var est = estadoVacio();
    est.negocio = { nombre: 'Tienda Ejemplo', pais: 'CL', datosPago: 'Transferencia a Tienda Ejemplo · Banco de ejemplo · Cuenta 000-00000-00 · RUT 11.111.111-1 · ejemplo@correo.cl', retiro: 'Calle Ficticia 100 (lunes a sábado, 10:00 a 19:00)', plazo: 'despacho en 2 días hábiles', firma: 'Tienda Ejemplo' };
    est.catalogo = catalogoDesdeTabla(leerCSV(ejemploCatalogoCSV()), 'CL');
    function mas(d) { var x = new Date(fecha + 'T12:00:00'); x.setDate(x.getDate() + d); return hoyISO(x); }
    MENSAJES_EJEMPLO.forEach(function (m) {
      var p = pedidoVacio(est.pedidos, fecha);
      var leido = leerMensaje(m.texto, est.catalogo);
      p.cliente = { nombre: m.cliente, telefono: m.telefono };
      p.lineas = leido.lineas.map(function (l) { return { productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio }; });
      p.entrega = { tipo: m.entrega, direccion: m.direccion || '', costo: m.costo || 0, fecha: mas(m.dias) };
      p.pago = { medio: 'Transferencia', pagado: m.pagado };
      p.notas = 'Mensaje original: ' + m.texto;
      FLUJO.slice(1, FLUJO.indexOf(m.estado) + 1).forEach(function (e) { cambiarEstado(p, e, fecha); });
      est.pedidos.push(p);
    });
    return est;
  }

  var API = {
    FUENTES: FUENTES, FECHAS: FECHAS, PAISES: PAISES, ESTADOS: ESTADOS, FLUJO: FLUJO,
    plegar: plegar, htmlSeguro: htmlSeguro, dinero: dinero, redondear: redondear, leerPrecio: leerPrecio,
    leerCSV: leerCSV, aCSV: aCSV, detectarColumnas: detectarColumnas, catalogoDesdeTabla: catalogoDesdeTabla, catalogoACSV: catalogoACSV,
    singular: singular, trozos: trozos, cantidadDe: cantidadDe, leerMensaje: leerMensaje,
    hoyISO: hoyISO, siguienteNumero: siguienteNumero, pedidoVacio: pedidoVacio, totales: totales, cambiarEstado: cambiarEstado, siguienteEstado: siguienteEstado, abierto: abierto,
    normalizarTelefono: normalizarTelefono, enlaceWhatsApp: enlaceWhatsApp, negocioVacio: negocioVacio, mensaje: mensaje, fechaLarga: fechaLarga,
    tablero: tablero, pedidosACSV: pedidosACSV, pedidosDesdeCSV: pedidosDesdeCSV,
    estadoVacio: estadoVacio, respaldo: respaldo, leerRespaldo: leerRespaldo, ejemploCatalogoCSV: ejemploCatalogoCSV, ejemplo: ejemplo
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.PedidoEnChat = API;
})(typeof self !== 'undefined' ? self : this);
