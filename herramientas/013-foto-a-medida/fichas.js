/* Foto a Medida · fase 2: revisión de fichas y archivo complementario para Merchant Center.
   Lógica sin interfaz. Plataforma 013 del Laboratorio Pymes.
   Reglas tomadas de la ayuda oficial de Google Merchant Center, consultada el 09-12-2026 (enlaces en FUENTES_FICHA).
   Funciona en el navegador (window.FotoAMedidaFichas, requiere logica.js antes) y en Node (module.exports). */
(function (raiz) {
  'use strict';
  var F = (typeof module === 'object' && module.exports) ? require('./logica.js') : raiz.FotoAMedida;
  var plegar = F.plegar;

  var LIMITES = { titulo: 150, tituloVisible: 70, descripcion: 5000, marca: 70, mpn: 70, adicionales: 10 };
  var FUENTES_FICHA = {
    gtin: 'https://support.google.com/merchants/answer/6324461?hl=es',
    identifier_exists: 'https://support.google.com/merchants/answer/6324478?hl=es',
    title: 'https://support.google.com/merchants/answer/6324415?hl=es',
    description: 'https://support.google.com/merchants/answer/6324468?hl=es',
    availability: 'https://support.google.com/merchants/answer/6324448?hl=es',
    price: 'https://support.google.com/merchants/answer/6324371?hl=es',
    sale_price: 'https://support.google.com/merchants/answer/6324471?hl=es',
    condition: 'https://support.google.com/merchants/answer/6324469?hl=es',
    brand: 'https://support.google.com/merchants/answer/6324351?hl=es',
    mpn: 'https://support.google.com/merchants/answer/6324482?hl=es',
    complementaria: 'https://support.google.com/merchants/answer/14990942?hl=es',
    archivo: 'https://support.google.com/merchants/answer/14989239?hl=es'
  };

  // ---------- Columnas de la ficha ----------
  // Shopify (ayuda oficial, 09-12-2026): «Barcodes» (antes «Barcode»/«Variant Barcode»), «SKU», «Price», «Compare-at price»,
  // «Inventory quantity», «Continue selling when out of stock» (deny/continue), «Weight value (grams)», «Vendor», «Description»,
  // «Status», «Google Shopping / MPN», «Google Shopping / Condition». WooCommerce: «GTIN, UPC, EAN, or ISBN», «Regular price»,
  // «Sale price», «In stock?», «Stock», «Backorders allowed?», «Description», «Short description», «Published».
  var COLS_FICHA = {
    sku: ['sku', 'variant sku', 'codigo interno', 'código interno'],
    gtin: ['gtin', 'barcodes', 'barcode', 'variant barcode', 'gtin, upc, ean, or isbn', 'ean', 'upc', 'isbn', 'codigo de barras', 'código de barras'],
    descripcion: ['description', 'body (html)', 'descripcion', 'descripción', 'short description', 'descripcion corta'],
    marca: ['brand', 'vendor', 'marca', 'brands', 'fabricante'],
    mpn: ['mpn', 'google shopping / mpn', 'numero de pieza', 'número de pieza'],
    condicion: ['condition', 'google shopping / condition', 'condicion', 'condición', 'estado del producto'],
    precio: ['price', 'variant price', 'regular price', 'precio', 'precio normal'],
    comparacion: ['compare-at price', 'variant compare at price', 'compare at price'],
    oferta: ['sale_price', 'sale price', 'precio oferta', 'precio de oferta'],
    disponibilidad: ['availability', 'disponibilidad', 'in stock?', 'stock status', 'estado de stock'],
    cantidad: ['inventory quantity', 'variant inventory qty', 'stock', 'cantidad', 'existencias', 'inventario'],
    seguirVendiendo: ['continue selling when out of stock', 'variant inventory policy', 'backorders allowed?'],
    fechaDisp: ['availability_date', 'availability date', 'fecha de disponibilidad'],
    peso: ['shipping_weight', 'weight value (grams)', 'variant grams', 'peso', 'peso (g)'],
    estadoTienda: ['status', 'published']
  };
  function detectarCamposFicha(encabezado, base) {
    var enc = (encabezado || []).map(plegar), usadas = {}, r = {};
    if (base) ['id', 'titulo', 'imagen', 'adicionales', 'variante', 'posicion'].forEach(function (k) { if (base[k] >= 0) usadas[base[k]] = 1; });
    Object.keys(COLS_FICHA).forEach(function (k) {
      r[k] = -1;
      var lista = COLS_FICHA[k].map(plegar);
      for (var j = 0; j < lista.length && r[k] < 0; j++) { var i = enc.indexOf(lista[j]); if (i >= 0 && !usadas[i]) { r[k] = i; usadas[i] = 1; } }
    });
    // WooCommerce escribe el peso como «Weight (kg)» o «Weight (lbs)»
    if (r.peso < 0) enc.forEach(function (e, i) { if (r.peso < 0 && !usadas[i] && /^weight( \(|$)/.test(e)) { r.peso = i; usadas[i] = 1; } });
    return r;
  }

  // ---------- GTIN ----------
  function digitoControl(cuerpo) {
    var t = 0;
    for (var i = 0; i < cuerpo.length; i++) { var d = +cuerpo.charAt(cuerpo.length - 1 - i); t += d * (i % 2 === 0 ? 3 : 1); }
    return (10 - t % 10) % 10;
  }
  function controlOk(g) { return digitoControl(g.slice(0, -1)) === +g.slice(-1); }
  // UPC-E (8 dígitos, empieza con 0 o 1) a UPC-A (12 dígitos), regla de GS1
  function upcEaUpcA(e) {
    if (!/^[01]\d{7}$/.test(e)) return null;
    var s = e.charAt(0), d = e.slice(1, 7), c = e.charAt(7), x = d.charAt(5), m;
    if (x === '0' || x === '1' || x === '2') m = d.slice(0, 2) + x + '0000' + d.slice(2, 5);
    else if (x === '3') m = d.slice(0, 3) + '00000' + d.slice(3, 5);
    else if (x === '4') m = d.slice(0, 4) + '00000' + d.charAt(4);
    else m = d.slice(0, 5) + '0000' + x;
    return s + m + c;
  }
  function isbn10a13(s) {
    if (!/^\d{9}[\dX]$/i.test(s)) return null;
    var t = 0; for (var i = 0; i < 9; i++) t += (10 - i) * +s.charAt(i);
    var c = s.charAt(9).toUpperCase(); t += c === 'X' ? 10 : +c;
    if (t % 11 !== 0) return null;
    var cuerpo = '978' + s.slice(0, 9);
    return cuerpo + digitoControl(cuerpo);
  }
  // Shopify «Barcodes» puede traer varios valores con prefijo: «gtin:7801234567894;upc:012345678905»
  function candidatosGtin(crudo) {
    return String(crudo == null ? '' : crudo).split(';').map(function (x) { return x.replace(/^\s*(gtin|upc|ean|isbn|jan)\s*:/i, '').trim(); }).filter(Boolean);
  }
  function revisarGtin(crudo) {
    var lista = candidatosGtin(crudo);
    if (!lista.length) return { estado: 'vacio', valor: '' };
    var s = lista[0], limpio = s.replace(/[\s-]/g, '');
    if (/^\d+([.,]\d+)?e\+?\d+$/i.test(limpio)) return { estado: 'notacion', valor: '', original: s };
    if (/^\d{9}[\dX]$/i.test(limpio) && limpio.length === 10) {
      var i13 = isbn10a13(limpio);
      return i13 ? { estado: 'convertir', valor: i13, original: s, motivo: 'isbn10' } : { estado: 'control', valor: '', original: s };
    }
    if (!/^\d+$/.test(limpio)) return { estado: 'caracteres', valor: '', original: s };
    if ([8, 12, 13, 14].indexOf(limpio.length) < 0) {
      // Una planilla que lo guardó como número pierde los ceros de la izquierda
      if (limpio.length === 11 && controlOk('0' + limpio)) return { estado: 'convertir', valor: '0' + limpio, original: s, motivo: 'cero' };
      return { estado: 'largo', valor: '', original: s, largo: limpio.length };
    }
    if (!controlOk(limpio)) {
      if (limpio.length === 8) { var a = upcEaUpcA(limpio); if (a && controlOk(a)) return { estado: 'convertir', valor: a, original: s, motivo: 'upce' }; }
      return { estado: 'control', valor: '', original: s, esperado: digitoControl(limpio.slice(0, -1)) };
    }
    if (/^0+$/.test(limpio.slice(0, -1))) return { estado: 'control', valor: '', original: s };
    if (limpio.length > 8) {
      var g13 = limpio.length === 12 ? '0' + limpio : limpio.length === 14 ? limpio.slice(1) : limpio;
      if (/^(02|04|2)/.test(g13)) return { estado: 'restringido', valor: '', original: s };
      if (/^(05|98|99)/.test(g13)) return { estado: 'cupon', valor: '', original: s };
    }
    return { estado: 'ok', valor: limpio, original: s, distinto: limpio !== s };
  }
  var GTIN_TXT = {
    vacio: 'Sin GTIN.',
    notacion: 'El código quedó en notación científica (por ejemplo 7,8E+12): la planilla lo convirtió en número y perdió dígitos. Vuelve a escribirlo como texto.',
    caracteres: 'El GTIN tiene letras o símbolos: solo lleva dígitos.',
    largo: 'El GTIN debe tener 8, 12, 13 o 14 dígitos.',
    control: 'El último dígito (dígito de control) no cuadra: el código está mal copiado.',
    restringido: 'Empieza con 2, 02 o 04: son códigos de uso interno (por ejemplo de balanza) que Google no acepta como GTIN.',
    cupon: 'Empieza con 05, 98 o 99: son rangos de cupones que Google no acepta.',
    convertir: { isbn10: 'Es un ISBN-10: Google pide el ISBN-13. Va convertido en el archivo complementario.', cero: 'Le falta el cero de la izquierda (la planilla lo borró). Va corregido en el archivo complementario.', upce: 'Es un UPC-E de 8 dígitos: Google lo pide como UPC-A de 12. Va convertido en el archivo complementario.' }
  };

  // ---------- Texto ----------
  function sinHtml(s) {
    return String(s == null ? '' : s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/li>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  }
  var PROMO = ['gratis', 'envio gratis', 'despacho gratis', 'oferta', 'descuento', 'rebaja', 'liquidacion', 'promo', 'promocion', '2x1', '3x2', 'black friday', 'cyber', 'cyberday', 'hot sale', 'free shipping', 'sale', 'outlet', 'ultimas unidades', 'compra ya', 'mejor precio', 'precio especial', 'dto'];
  function promocional(texto) {
    var t = ' ' + plegar(texto).replace(/[^a-z0-9%$€ ]+/g, ' ') + ' ', r = [];
    var VER = { 'envio gratis': 'envío gratis', liquidacion: 'liquidación', promocion: 'promoción', 'ultimas unidades': 'últimas unidades' };
    PROMO.forEach(function (p) { if (t.indexOf(' ' + p + ' ') >= 0) r.push(VER[p] || p); });
    if (/\d+\s?%\s?(dto|off|desc)/.test(t) || /-\s?\d+\s?%/.test(texto)) r.push('% de descuento');
    if (/[$€]\s?\d|\d\s?(€|eur|clp|usd)\b/.test(t)) r.push('precio en el texto');
    return r;
  }
  function mayusculas(texto) {
    var letras = String(texto || '').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
    if (letras.length < 8) return false;
    var may = letras.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '').length;
    return may / letras.length > 0.7;
  }
  function revisarTitulo(t) {
    var s = String(t == null ? '' : t), p = [];
    if (!s.trim()) return [{ campo: 'title', nivel: 'error', codigo: 'titulo-vacio', texto: 'Sin título: es obligatorio.' }];
    var largo = s.trim().length;
    if (largo > LIMITES.titulo) p.push({ campo: 'title', nivel: 'error', codigo: 'titulo-largo', texto: 'El título tiene ' + largo + ' caracteres: Google acepta hasta 150 y corta el resto.' });
    else if (largo > LIMITES.tituloVisible) p.push({ campo: 'title', nivel: 'consejo', codigo: 'titulo-visible', texto: 'Pasa de 70 caracteres: deja lo importante (qué es, marca, variante) al principio, porque es lo que se alcanza a ver.' });
    if (mayusculas(s)) p.push({ campo: 'title', nivel: 'aviso', codigo: 'titulo-mayusculas', texto: 'Está casi todo en mayúsculas: Google no las permite para destacar.' });
    var pr = promocional(s);
    if (pr.length) p.push({ campo: 'title', nivel: 'aviso', codigo: 'titulo-promo', texto: 'Tiene texto promocional («' + pr.join('», «') + '»): el precio, las ofertas y el envío van en sus propios campos, no en el título.' });
    if (/<[a-z/][^>]*>/i.test(s)) p.push({ campo: 'title', nivel: 'aviso', codigo: 'titulo-html', texto: 'Tiene etiquetas HTML.' });
    if (/[★☆✔✓♥❤✨🔥]|!!|\s{2,}/.test(s)) p.push({ campo: 'title', nivel: 'aviso', codigo: 'titulo-simbolos', texto: 'Tiene símbolos decorativos, signos repetidos o espacios de más.' });
    return p;
  }
  function estadisticaDescripcion(d) {
    var crudo = String(d == null ? '' : d), texto = sinHtml(crudo);
    return { largo: texto.length, html: /<[a-z/][^>]*>/i.test(crudo), enlaces: /(https?:\/\/|www\.)\S+/i.test(texto), promo: promocional(texto), mayusculas: mayusculas(texto) };
  }
  function revisarDescripcion(st) {
    var p = [];
    if (!st || !st.largo) return [{ campo: 'description', nivel: 'error', codigo: 'desc-vacia', texto: 'Sin descripción: es obligatoria.' }];
    if (st.largo > LIMITES.descripcion) p.push({ campo: 'description', nivel: 'error', codigo: 'desc-larga', texto: 'La descripción tiene ' + F.numero(st.largo) + ' caracteres de texto: Google acepta hasta 5.000 y corta el resto.' });
    else if (st.largo < 50) p.push({ campo: 'description', nivel: 'consejo', codigo: 'desc-corta', texto: 'La descripción es muy corta (' + st.largo + ' caracteres): cuenta material, medidas, uso y para quién es.' });
    if (st.enlaces) p.push({ campo: 'description', nivel: 'aviso', codigo: 'desc-enlaces', texto: 'Tiene enlaces: Google pide no incluirlos en la descripción.' });
    if (st.promo.length) p.push({ campo: 'description', nivel: 'aviso', codigo: 'desc-promo', texto: 'Tiene texto promocional («' + st.promo.join('», «') + '»): Google pide no hablar de precio, envío ni ofertas en la descripción.' });
    if (st.mayusculas) p.push({ campo: 'description', nivel: 'aviso', codigo: 'desc-mayusculas', texto: 'Está casi toda en mayúsculas.' });
    return p;
  }

  // ---------- Precio ----------
  var MONEDAS = { CLP: 0, EUR: 2, USD: 2, MXN: 2, COP: 2, PEN: 2, ARS: 2, UYU: 2, GBP: 2 };
  function leerPrecio(crudo, monedaBase) {
    var s = String(crudo == null ? '' : crudo).trim();
    if (!s) return null;
    var moneda = '', m = /\b([A-Z]{3})\b/.exec(s.toUpperCase());
    if (m && MONEDAS.hasOwnProperty(m[1])) moneda = m[1];
    else if (/€/.test(s)) moneda = 'EUR';
    moneda = moneda || monedaBase || 'CLP';
    var num = s.replace(/[^\d.,-]/g, '');
    if (!/\d/.test(num)) return { error: true, moneda: moneda, crudo: s };
    var u = Math.max(num.lastIndexOf('.'), num.lastIndexOf(','));
    var valor;
    if (num.indexOf('.') >= 0 && num.indexOf(',') >= 0) valor = parseFloat(num.slice(0, u).replace(/[.,]/g, '') + '.' + num.slice(u + 1));
    else if (u >= 0) {
      var dec = num.slice(u + 1), sep = num.charAt(u), veces = num.split(sep).length - 1;
      // «12.990» en pesos chilenos o «1.234» con un solo separador y tres dígitos: separador de miles
      if (veces > 1 || (dec.length === 3 && (MONEDAS[moneda] === 0 || sep === '.'))) valor = parseFloat(num.replace(/[.,]/g, ''));
      else valor = parseFloat(num.slice(0, u).replace(/[.,]/g, '') + '.' + dec);
    } else valor = parseFloat(num);
    if (isNaN(valor)) return { error: true, moneda: moneda, crudo: s };
    return { valor: valor, moneda: moneda, crudo: s };
  }
  function formatoPrecio(p) {
    if (!p || p.error) return '';
    var dec = MONEDAS.hasOwnProperty(p.moneda) ? MONEDAS[p.moneda] : 2;
    return p.valor.toFixed(dec) + ' ' + p.moneda;
  }

  // ---------- Disponibilidad ----------
  function siNo(v) {
    var s = plegar(v);
    if (['1', 'si', 'yes', 'true', 'verdadero', 'continue', 'notify', 'x'].indexOf(s) >= 0) return true;
    if (['0', 'no', 'false', 'falso', 'deny', ''].indexOf(s) >= 0) return false;
    return null;
  }
  // Devuelve { valor: in_stock|out_of_stock|preorder|backorder|'', origen, nota }
  function leerDisponibilidad(d) {
    var dir = plegar(d.disponibilidad), cant = String(d.cantidad == null ? '' : d.cantidad).trim(), seguir = siNo(d.seguirVendiendo);
    var mapa = { in_stock: 'in_stock', 'in stock': 'in_stock', instock: 'in_stock', disponible: 'in_stock', 'en stock': 'in_stock', 'con stock': 'in_stock', si: 'in_stock', '1': 'in_stock',
      out_of_stock: 'out_of_stock', 'out of stock': 'out_of_stock', outofstock: 'out_of_stock', agotado: 'out_of_stock', 'sin stock': 'out_of_stock', 'no disponible': 'out_of_stock', no: 'out_of_stock', '0': 'out_of_stock',
      preorder: 'preorder', 'pre-order': 'preorder', preventa: 'preorder', 'pre venta': 'preorder', backorder: 'backorder', onbackorder: 'backorder', 'bajo pedido': 'backorder', 'por encargo': 'backorder' };
    if (dir) {
      if (mapa[dir]) return { valor: mapa[dir], origen: 'columna', distinto: d.disponibilidad.trim() !== mapa[dir] };
      return { valor: '', origen: 'desconocido', crudo: d.disponibilidad };
    }
    if (cant !== '' && cant !== 'parent' && !isNaN(Number(cant.replace(',', '.')))) {
      var n = Number(cant.replace(',', '.'));
      if (n > 0) return { valor: 'in_stock', origen: 'cantidad', distinto: true };
      if (seguir) return { valor: 'in_stock', origen: 'cantidad', distinto: true, nota: 'sigue-vendiendo' };
      return { valor: 'out_of_stock', origen: 'cantidad', distinto: true };
    }
    return { valor: '', origen: 'sin-dato' };
  }
  var DISP_NOMBRE = { in_stock: 'En stock (in_stock)', out_of_stock: 'Agotado (out_of_stock)', preorder: 'Preventa (preorder)', backorder: 'Bajo pedido (backorder)' };
  function leerCondicion(c) {
    var s = plegar(c);
    if (!s) return '';
    return { new: 'new', nuevo: 'new', nueva: 'new', used: 'used', usado: 'used', usada: 'used', 'segunda mano': 'used', refurbished: 'refurbished', reacondicionado: 'refurbished', reacondicionada: 'refurbished', restaurado: 'refurbished' }[s] || null;
  }

  // ---------- Fichas desde la tabla ----------
  // Una ficha por fila que trae datos de venta (precio, SKU o código). En Shopify las filas que solo traen una foto se saltan
  // y las variantes heredan el título, la descripción y la marca de la primera fila del producto.
  function fichasDesdeTabla(filas, cols, cf) {
    if (!filas || filas.length < 2) return [];
    cols = cols || F.detectarColumnas(filas[0]);
    cf = cf || detectarCamposFicha(filas[0], cols);
    function celda(f, i) { return i >= 0 ? String(f[i] == null ? '' : f[i]).trim() : ''; }
    var padre = {}, lista = [], ventas = ['precio', 'sku', 'gtin', 'disponibilidad', 'cantidad'].filter(function (k) { return cf[k] >= 0; });
    for (var n = 1; n < filas.length; n++) {
      var f = filas[n], id = celda(f, cols.id), titulo = celda(f, cols.titulo);
      var clave = id || titulo || ('fila ' + (n + 1));
      var base = padre[clave];
      if (!base) {
        base = padre[clave] = { producto: id || ('fila-' + (n + 1)), titulo: titulo, desc: estadisticaDescripcion(celda(f, cf.descripcion)), marca: celda(f, cf.marca), condicion: celda(f, cf.condicion), hayDesc: cf.descripcion >= 0, n: 0 };
      } else {
        if (!base.titulo && titulo) base.titulo = titulo;
        if (!base.desc.largo && celda(f, cf.descripcion)) base.desc = estadisticaDescripcion(celda(f, cf.descripcion));
        if (!base.marca && celda(f, cf.marca)) base.marca = celda(f, cf.marca);
      }
      var tieneVenta = ventas.some(function (k) { return celda(f, cf[k]) !== ''; });
      // Planilla sin columnas de venta: cada producto cuenta como una ficha
      if (!ventas.length) tieneVenta = base.n === 0;
      if (!tieneVenta) continue;
      base.n++;
      lista.push({
        producto: base.producto, fila: n + 1, id: id || base.producto, sku: celda(f, cf.sku), variante: base.n,
        base: base, gtin: celda(f, cf.gtin), mpn: celda(f, cf.mpn), condicionFila: celda(f, cf.condicion),
        precio: celda(f, cf.precio), comparacion: celda(f, cf.comparacion), oferta: celda(f, cf.oferta),
        disponibilidad: celda(f, cf.disponibilidad), cantidad: celda(f, cf.cantidad), seguirVendiendo: celda(f, cf.seguirVendiendo),
        fechaDisp: celda(f, cf.fechaDisp), peso: celda(f, cf.peso), estadoTienda: celda(f, cf.estadoTienda)
      });
    }
    // Se aplana para que se pueda guardar en JSON
    return lista.map(function (x) {
      var b = x.base; delete x.base;
      x.titulo = b.titulo; x.desc = b.desc; x.marca = b.marca; x.hayDesc = b.hayDesc; x.condicion = x.condicionFila || b.condicion; delete x.condicionFila;
      x.variantes = b.n;
      return x;
    });
  }

  // ---------- Revisión de una ficha ----------
  // opciones: { moneda, cols: {gtin, mpn, marca, condicion, precio, disponibilidad...} presentes (>= 0) }
  function revisarFicha(x, cf, opciones) {
    opciones = opciones || {}; cf = cf || {};
    var p = [], norm = {}, moneda = opciones.moneda || 'CLP';
    function add(campo, nivel, codigo, texto) { p.push({ campo: campo, nivel: nivel, codigo: codigo, texto: texto }); }
    if (x.estadoTienda && ['draft', 'archived', '0', '-1', 'borrador', 'archivado'].indexOf(plegar(x.estadoTienda)) >= 0) norm.inactivo = true;
    p = p.concat(revisarTitulo(x.titulo));
    if (cf.descripcion >= 0) p = p.concat(revisarDescripcion(x.desc));

    // GTIN, marca y MPN
    var g = revisarGtin(x.gtin);
    norm.gtin = g.valor; norm.gtinEstado = g.estado;
    if (g.estado === 'convertir') add('gtin', 'aviso', 'gtin-convertir', GTIN_TXT.convertir[g.motivo]);
    else if (g.estado === 'ok' && g.distinto) add('gtin', 'consejo', 'gtin-limpio', 'El GTIN tiene espacios, guiones o prefijo: va limpio en el archivo complementario.');
    else if (g.estado !== 'ok' && g.estado !== 'vacio') add('gtin', 'error', 'gtin-' + g.estado, GTIN_TXT[g.estado] + (g.original ? ' (' + g.original + ')' : ''));
    var marca = String(x.marca || '').trim(), mpn = String(x.mpn || '').trim();
    if (cf.marca >= 0 && !marca) add('brand', 'aviso', 'marca-vacia', 'Sin marca: es obligatoria si el producto tiene una marca clara o si lo fabricas tú (en ese caso, tu marca).');
    if (marca.length > LIMITES.marca) add('brand', 'error', 'marca-larga', 'La marca pasa de 70 caracteres.');
    if (mpn.length > LIMITES.mpn) add('mpn', 'error', 'mpn-largo', 'El MPN pasa de 70 caracteres.');
    if (g.estado === 'vacio' && (cf.gtin >= 0 || cf.mpn >= 0)) {
      if (!mpn) { norm.sinIdentificadores = true; add('identifier_exists', 'aviso', 'sin-identificadores', 'Sin GTIN ni MPN. Si el producto no tiene código de fabricante (lo haces tú, es a medida o artesanal), envía identifier_exists = no. Si sí lo tiene, búscalo en el envase y agrégalo.'); }
      else if (!marca) add('mpn', 'aviso', 'mpn-sin-marca', 'Tiene MPN pero no marca: sin GTIN, Google pide marca y MPN juntos.');
    }

    // Condición
    if (x.condicion) {
      var c = leerCondicion(x.condicion);
      if (c === null) add('condition', 'error', 'condicion-invalida', 'Condición «' + x.condicion + '» no válida: usa new, refurbished o used.');
      else { norm.condicion = c; if (c !== x.condicion) add('condition', 'consejo', 'condicion-traducida', 'La condición «' + x.condicion + '» va como ' + c + ' en el archivo complementario.'); }
    }

    // Precio y precio de oferta. Shopify: «Compare-at price» es el precio normal y «Price» el de venta.
    if (cf.precio >= 0) {
      var pr = leerPrecio(x.precio, moneda), cmp = leerPrecio(x.comparacion, moneda), of = leerPrecio(x.oferta, moneda);
      if (cmp && !cmp.error && pr && !pr.error && cmp.valor > pr.valor) { of = pr; pr = cmp; }
      if (!pr) add('price', 'error', 'precio-vacio', 'Sin precio: es obligatorio.');
      else if (pr.error) add('price', 'error', 'precio-ilegible', 'No se entiende el precio «' + pr.crudo + '».');
      else if (!(pr.valor > 0)) add('price', 'error', 'precio-cero', 'El precio es 0 o negativo: Google solo acepta 0 en suscripciones.');
      else {
        norm.precio = formatoPrecio(pr);
        if (MONEDAS[pr.moneda] === 0 && Math.round(pr.valor) !== pr.valor) add('price', 'aviso', 'precio-decimales', 'El ' + pr.moneda + ' no usa decimales: revisa que el precio no esté mal leído.');
      }
      if (of && !of.error && norm.precio) {
        if (of.valor >= pr.valor) add('sale_price', 'error', 'oferta-mayor', 'El precio de oferta no es menor que el precio normal.');
        else norm.oferta = formatoPrecio(of);
      } else if (of && of.error) add('sale_price', 'error', 'oferta-ilegible', 'No se entiende el precio de oferta «' + of.crudo + '».');
    }

    // Disponibilidad
    if (cf.disponibilidad >= 0 || cf.cantidad >= 0) {
      var d = leerDisponibilidad(x);
      norm.disponibilidad = d.valor;
      if (d.origen === 'desconocido') add('availability', 'error', 'disp-desconocida', 'Disponibilidad «' + d.crudo + '» no válida: usa in_stock, out_of_stock, preorder o backorder.');
      else if (d.origen === 'sin-dato') add('availability', 'error', 'disp-vacia', 'Sin disponibilidad: es obligatoria.');
      else if (d.origen === 'columna' && d.distinto) add('availability', 'consejo', 'disp-traducida', 'La disponibilidad va como ' + d.valor + ' en el archivo complementario.');
      if (d.nota === 'sigue-vendiendo') add('availability', 'consejo', 'disp-sin-stock-vende', 'Sin stock, pero tu tienda sigue vendiendo: queda como in_stock. Si la entrega se alarga, usa backorder con fecha de disponibilidad.');
      if ((d.valor === 'preorder' || d.valor === 'backorder') && !x.fechaDisp) add('availability_date', 'error', 'disp-sin-fecha', 'En preventa o bajo pedido Google exige la fecha de disponibilidad (availability_date).');
    }
    var errores = p.filter(function (q) { return q.nivel === 'error'; }).length, avisos = p.filter(function (q) { return q.nivel === 'aviso'; }).length;
    return { problemas: p, norm: norm, nivel: errores ? 'error' : avisos ? 'aviso' : 'ok', errores: errores, avisos: avisos };
  }
  var NIVEL = { error: { nombre: 'Google la puede rechazar', orden: 0, clase: 'pend' }, aviso: { nombre: 'Con avisos', orden: 1, clase: 'revisar' }, ok: { nombre: 'Ficha bien', orden: 2, clase: 'alta' } };
  var CAMPOS = { title: 'Título', description: 'Descripción', gtin: 'GTIN', brand: 'Marca', mpn: 'MPN', identifier_exists: 'Identificadores', condition: 'Condición', price: 'Precio', sale_price: 'Precio de oferta', availability: 'Disponibilidad', availability_date: 'Fecha de disponibilidad' };

  function informeFichas(fichas, cf, opciones) {
    var rev = (fichas || []).map(function (x) { var r = revisarFicha(x, cf, opciones); r.ficha = x; return r; });
    var k = { fichas: rev.length, error: 0, aviso: 0, ok: 0, porCampo: {}, gtinMal: 0, sinIdentificadores: 0, corregibles: 0 };
    rev.forEach(function (r) {
      k[r.nivel]++;
      if (r.norm.sinIdentificadores) k.sinIdentificadores++;
      r.problemas.forEach(function (q) {
        if (q.nivel !== 'consejo') k.porCampo[q.campo] = (k.porCampo[q.campo] || 0) + 1;
        if (/^gtin-(control|restringido|cupon|largo|caracteres|notacion)$/.test(q.codigo)) k.gtinMal++;
        if (/convertir|limpio|traducida/.test(q.codigo)) k.corregibles++;
      });
    });
    rev.sort(function (a, b) { return NIVEL[a.nivel].orden - NIVEL[b.nivel].orden || b.errores - a.errores || a.ficha.fila - b.ficha.fila; });
    k.pctOk = k.fichas ? Math.round(100 * (k.ok + k.aviso) / k.fichas) : 0;
    return { fichas: rev, kpis: k };
  }
  function exportarFichasCSV(inf) {
    var filas = [['Fila', 'ID', 'SKU', 'Producto', 'Situación', 'Campo', 'Nivel', 'Problema']];
    inf.fichas.forEach(function (r) {
      var x = r.ficha;
      if (!r.problemas.length) filas.push([x.fila, x.id, x.sku, x.titulo, NIVEL[r.nivel].nombre, '', '', 'Nada que corregir']);
      r.problemas.forEach(function (q) { filas.push([x.fila, x.id, x.sku, x.titulo, NIVEL[r.nivel].nombre, CAMPOS[q.campo] || q.campo, q.nivel === 'error' ? 'Error' : q.nivel === 'aviso' ? 'Aviso' : 'Consejo', q.texto]); });
    });
    return F.aCSV(filas);
  }

  // ---------- Archivo complementario (fuente de datos complementaria de Merchant Center) ----------
  // Texto separado por tabuladores, primera fila con los nombres de los atributos en inglés, la columna id igual a la de la
  // fuente principal. Los valores repetidos (additional_image_link) van separados por coma; una coma dentro de la URL va como %2C.
  var ATRIBUTOS = ['image_link', 'additional_image_link', 'gtin', 'identifier_exists', 'condition', 'price', 'sale_price', 'availability'];
  function urlFeed(u) { return String(u || '').replace(/,/g, '%2C').replace(/[\t\r\n]/g, ''); }
  function celdaTSV(v) { return String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ').trim(); }
  function unirUrl(base, nombre) {
    base = String(base || '').trim();
    if (!base) return '';
    return base.replace(/\/*$/, '/') + encodeURIComponent(nombre).replace(/%2F/g, '/');
  }
  // fotosNuevas: { url original → nombre del archivo preparado }
  function imagenesFeed(producto, fotosNuevas, baseUrl) {
    if (!producto) return { principal: '', adicionales: [], cambio: false };
    var cambio = false;
    function nueva(u) { var n = fotosNuevas && fotosNuevas[u]; if (n && baseUrl) { cambio = true; return unirUrl(baseUrl, n); } return u; }
    var principal = '', adic = [];
    producto.imagenes.forEach(function (im) {
      if (im.rol === 'principal' && !principal) principal = nueva(im.url);
      else if (im.rol === 'adicional') adic.push(nueva(im.url));
    });
    return { principal: principal, adicionales: adic.slice(0, LIMITES.adicionales), cambio: cambio };
  }
  // opciones: { atributos: [...], idDesde: 'id'|'sku', baseUrl, fotosNuevas, productos (de la fase 1), soloConCambios, sinIdentificadoresNo }
  function feedComplementario(inf, opciones) {
    opciones = opciones || {};
    var attrs = (opciones.atributos || ['gtin', 'price', 'availability']).filter(function (a) { return ATRIBUTOS.indexOf(a) >= 0; });
    var porProducto = {};
    (opciones.productos || []).forEach(function (p) { porProducto[p.id] = p; });
    var filas = [], omitidas = { sinId: 0, sinCambios: 0, inactivas: 0, repetidas: 0 }, vistos = {};
    inf.fichas.forEach(function (r) {
      var x = r.ficha, n = r.norm;
      var id = opciones.idDesde === 'sku' ? x.sku : x.id;
      if (!id) { omitidas.sinId++; return; }
      if (n.inactivo) { omitidas.inactivas++; return; }
      if (vistos[id]) { omitidas.repetidas++; return; }
      var img = imagenesFeed(porProducto[x.producto], opciones.fotosNuevas, opciones.baseUrl);
      var v = {
        image_link: img.principal,
        additional_image_link: img.adicionales.map(urlFeed).join(','),
        gtin: n.gtin,
        identifier_exists: n.sinIdentificadores && opciones.sinIdentificadoresNo ? 'no' : '',
        condition: n.condicion || '',
        price: n.precio || '',
        sale_price: n.oferta || '',
        availability: n.disponibilidad || ''
      };
      v.image_link = urlFeed(v.image_link);
      // Hay cambio si algún atributo elegido corrige algo respecto del archivo original
      var cambia = attrs.some(function (a) {
        if (a === 'image_link' || a === 'additional_image_link') return img.cambio;
        if (a === 'gtin') return !!n.gtin && n.gtin !== String(x.gtin || '').trim();
        if (a === 'identifier_exists') return v.identifier_exists === 'no';
        if (a === 'condition') return !!v.condition && v.condition !== x.condicion;
        if (a === 'availability') return !!v.availability && v.availability !== x.disponibilidad;
        if (a === 'price' || a === 'sale_price') return !!v[a];
        return false;
      });
      if (opciones.soloConCambios !== false && !cambia) { omitidas.sinCambios++; return; }
      if (!attrs.some(function (a) { return v[a]; })) { omitidas.sinCambios++; return; }
      vistos[id] = 1;
      filas.push([id].concat(attrs.map(function (a) { return v[a]; })));
    });
    var tsv = [['id'].concat(attrs)].concat(filas).map(function (f) { return f.map(celdaTSV).join('\t'); }).join('\n') + '\n';
    return { tsv: tsv, filas: filas.length, omitidas: omitidas, atributos: attrs };
  }
  function leerTSV(txt) { return String(txt || '').replace(/\n$/, '').split('\n').map(function (l) { return l.split('\t'); }); }

  // ---------- Ejemplo: el mismo catálogo inventado de la fase 1, con datos de venta ----------
  function ejemploFichasCSV(base) {
    base = base || '';
    var desc = {
      taza: '<p>Taza de cerámica esmaltada a mano en Pomaire. Capacidad 350 ml. Apta para lavavajillas y microondas.</p>',
      polera: 'POLERA DE ALGODÓN ORGÁNICO, SUPER SUAVE. ¡ENVÍO GRATIS EN TODO CHILE!',
      mermelada: 'Mermelada artesanal de frambuesa con 60 % de fruta, endulzada con azúcar de caña. Frasco de vidrio de 250 g.',
      vela: 'Vela de cera de soja con aceite esencial de lavanda. Mecha de algodón, 40 horas de duración aproximada.',
      tabla: 'Tabla para picar de madera de lenga, 40 × 25 cm, terminada con aceite mineral apto para alimentos.',
      jabon: 'Jabón de avena y miel. Más productos en https://ejemplo.cl/jabones',
      llavero: 'Llavero de cuero curtido al vegetal, cosido a mano.'
    };
    return [
      ['URL handle', 'Title', 'Description', 'Vendor', 'SKU', 'Barcodes', 'Price', 'Compare-at price', 'Inventory quantity', 'Continue selling when out of stock', 'Google Shopping / Condition', 'Product image URL', 'Image position', 'Variant image URL'],
      ['taza-ceramica-azul', 'Taza de cerámica azul', desc.taza, 'Greda Viva', 'TAZ-AZ', '7801234567895', '8990', '', '12', 'deny', 'new', 'ejemplo/taza-azul.png', '1', ''],
      ['taza-ceramica-azul', '', '', '', '', '', '', '', '', '', '', 'ejemplo/taza-azul-detalle.png', '2', ''],
      ['polera-algodon', 'POLERA ALGODÓN ORGÁNICO OFERTA 2X1', desc.polera, 'Hilo Sur', 'POL-M', 'gtin:7809876543214', '12990', '15990', '4', 'deny', 'nuevo', 'ejemplo/polera.png', '1', 'ejemplo/polera-verde.png'],
      ['polera-algodon', '', '', '', 'POL-L', '780987654321', '12990', '15990', '0', 'deny', '', 'ejemplo/polera-espalda.png', '2', ''],
      ['mermelada-frambuesa', 'Mermelada de frambuesa 250 g', desc.mermelada, 'Huerto Austral', 'MER-250', '7805550001117', '3.990', '', '30', 'deny', '', 'ejemplo/mermelada.png', '1', ''],
      ['vela-soja', 'Vela de soja con lavanda', desc.vela, 'Luz de Campo', 'VEL-LAV', '2001234567893', '6490', '', '0', 'continue', '', 'ejemplo/vela.png', '1', ''],
      ['vela-soja', '', '', '', '', '', '', '', '', '', '', 'ejemplo/sin-foto.png', '2', ''],
      ['tabla-madera', 'Tabla de madera nativa', desc.tabla, 'Taller Lenga', 'TAB-40', '', '24990', '', '3', 'deny', '', 'ejemplo/tabla.png', '1', ''],
      ['jabon-avena', 'Jabón de avena y miel', desc.jabon, '', 'JAB-AV', '7,80555E+12', '2990', '', '50', 'deny', '', 'ejemplo/jabon chico.png', '1', ''],
      ['llavero-cuero', 'Llavero de cuero', desc.llavero, 'Taller Lenga', 'LLA-01', '', '', '', '8', 'deny', '', '', '', '']
    ].map(function (f) { return f.map(function (c) { var s = String(c).replace(/ejemplo\//g, base + 'ejemplo/'); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n');
  }

  var API = {
    LIMITES: LIMITES, FUENTES_FICHA: FUENTES_FICHA, COLS_FICHA: COLS_FICHA, GTIN_TXT: GTIN_TXT, MONEDAS: MONEDAS, NIVEL: NIVEL, CAMPOS: CAMPOS, ATRIBUTOS: ATRIBUTOS, DISP_NOMBRE: DISP_NOMBRE,
    detectarCamposFicha: detectarCamposFicha, digitoControl: digitoControl, upcEaUpcA: upcEaUpcA, isbn10a13: isbn10a13, revisarGtin: revisarGtin,
    sinHtml: sinHtml, promocional: promocional, mayusculas: mayusculas, revisarTitulo: revisarTitulo, estadisticaDescripcion: estadisticaDescripcion, revisarDescripcion: revisarDescripcion,
    leerPrecio: leerPrecio, formatoPrecio: formatoPrecio, leerDisponibilidad: leerDisponibilidad, leerCondicion: leerCondicion,
    fichasDesdeTabla: fichasDesdeTabla, revisarFicha: revisarFicha, informeFichas: informeFichas, exportarFichasCSV: exportarFichasCSV,
    unirUrl: unirUrl, imagenesFeed: imagenesFeed, feedComplementario: feedComplementario, leerTSV: leerTSV, ejemploFichasCSV: ejemploFichasCSV
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.FotoAMedidaFichas = API;
})(typeof self !== 'undefined' ? self : this);
