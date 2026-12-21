/* Conteo al Cierre · lógica (sin interfaz). Plataforma 016 del Laboratorio Pymes.
   Inventario físico de fin de año: importa lo que dice tu sistema, cuenta por ubicación con la cámara,
   una pistola lectora o el teclado, y obtén las diferencias valorizadas al costo, el acta del cierre
   y el archivo para corregir el stock en Shopify.
   Chile: el SII indica que, como regla general, las existencias se determinan al 31 de diciembre.
   España: las existencias de cierre se valoran a precio de adquisición o coste de producción.
   Funciona en el navegador (window.ConteoAlCierre) y en Node (module.exports). */
(function (raiz) {
  'use strict';

  var FUENTES = {
    sii: 'https://www.sii.cl/preguntas_frecuentes/inf_general/001_023_1563.htm',
    shopify: 'https://help.shopify.com/en/manual/products/inventory/setup/inventory-csv',
    es_cierre: 'https://sorianomolina.es/inventario-cierre-existencias-sociedad-2026/',
    barcode: 'https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector'
  };
  var PAISES = {
    CL: { nombre: 'Chile', moneda: 'CLP', decimales: 0 },
    ES: { nombre: 'España', moneda: 'EUR', decimales: 2 }
  };
  var ESTADOS = {
    ok: { txt: 'Cuadra', clase: 'ok' },
    falta: { txt: 'Falta', clase: 'falta' },
    sobra: { txt: 'Sobra', clase: 'sobra' },
    pendiente: { txt: 'Sin contar', clase: 'pendiente' },
    nuevo: { txt: 'No estaba en el sistema', clase: 'nuevo' }
  };

  // ---------- Utilidades ----------
  function htmlSeguro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plegar(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function pais(cod) { return PAISES[cod] || PAISES.CL; }
  function redondear(n, cod) { var f = Math.pow(10, pais(cod).decimales); return Math.round(Number(n || 0) * f) / f; }
  function miles(n, dec) {
    var v = Number(n || 0), neg = v < 0, partes = Math.abs(v).toFixed(dec).split('.');
    var s = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (partes[1] ? ',' + partes[1] : '');
    return (neg ? '-' : '') + s;
  }
  function dinero(n, cod) {
    var p = pais(cod), v = redondear(n, cod);
    var s = miles(Math.abs(v), p.decimales);
    s = (v < 0 ? '-' : '') + (p.moneda === 'EUR' ? s + ' €' : '$' + s);
    return s;
  }
  function cantidad(n) {
    var v = Math.round(Number(n || 0) * 1000) / 1000;
    return miles(v, v % 1 === 0 ? 0 : (String(v).split('.')[1] || '').length);
  }
  function hoyISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function esISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function fechaLarga(iso) {
    if (!esISO(iso)) return '';
    var M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var p = iso.split('-'); return (+p[2]) + ' de ' + M[+p[1] - 1] + ' de ' + p[0];
  }
  function cierrePorDefecto(hoy) {
    // Entre enero y marzo se asume el cierre del año anterior (conteo hecho después del 31-12)
    var h = esISO(hoy) ? hoy : hoyISO(), a = +h.slice(0, 4), m = +h.slice(5, 7);
    return (m <= 3 ? a - 1 : a) + '-12-31';
  }

  // Números escritos a la chilena, a la española o a la inglesa: «1.234,5», «1,234.5», «12,5», «1.234»
  function leerNumero(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v).trim().replace(/\s|\$|€|CLP|EUR/gi, '');
    if (s === '') return NaN;
    var neg = /^-|^\(.*\)$/.test(s); s = s.replace(/^-|[()]/g, '');
    var coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
    if (coma >= 0 && punto >= 0) {
      if (coma > punto) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    } else if (coma >= 0) {
      s = /^\d{1,3}(,\d{3})+$/.test(s) && s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    } else if (punto >= 0) {
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    }
    if (!/^\d*\.?\d+$/.test(s)) return NaN;
    var n = parseFloat(s); return neg ? -n : n;
  }

  // ---------- Códigos de barras ----------
  function normalizarCodigo(s) {
    // Quita espacios, el apóstrofo que agregan las planillas para conservar ceros y los caracteres de control de los lectores
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').replace(/^'+/, '').replace(/\s+/g, '').trim();
  }
  function digitoControl(base) {
    var suma = 0, peso = 3;
    for (var i = base.length - 1; i >= 0; i--) { suma += (+base.charAt(i)) * peso; peso = peso === 3 ? 1 : 3; }
    return (10 - (suma % 10)) % 10;
  }
  // EAN-8, UPC-A (12), EAN-13 y GTIN-14: el último dígito verifica los demás
  function tipoCodigo(cod) {
    cod = normalizarCodigo(cod);
    if (!/^\d+$/.test(cod)) return { tipo: 'interno', valido: true };
    var L = cod.length;
    if ([8, 12, 13, 14].indexOf(L) < 0) return { tipo: 'interno', valido: true };
    var ok = digitoControl(cod.slice(0, -1)) === +cod.charAt(L - 1);
    return { tipo: { 8: 'EAN-8', 12: 'UPC-A', 13: 'EAN-13', 14: 'GTIN-14' }[L], valido: ok };
  }
  function completarEAN13(doce) { doce = String(doce); return doce + digitoControl(doce); }

  // Entrada rápida: «7801234567890», «3*7801234567890», «7801234567890 x3», «7801234567890*3»
  function leerEntrada(txt) {
    var s = String(txt == null ? '' : txt).trim(), m, cant = 1, cod = s;
    // «x» solo cuenta como multiplicador con espacios alrededor, para no romper SKU como «TOR-6X1»
    if ((m = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:\*|\s[xX×]\s)\s*(\S+)$/))) { cant = leerNumero(m[1]); cod = m[2]; }
    else if ((m = s.match(/^(\S+?)\s*(?:\*|\s[xX×]\s?)\s*(\d+(?:[.,]\d+)?)$/))) { cod = m[1]; cant = leerNumero(m[2]); }
    // «7801234567890*3»: si los dos lados son números, el más largo es el código
    if (m && /^\d+$/.test(cod) && /^\d+$/.test(m[1]) && /^\d+$/.test(m[2]) && String(cant).length > cod.length) { var tmp = cod; cod = String(cant); cant = +tmp; }
    cod = normalizarCodigo(cod);
    if (!cod) return { error: 'Escribe o escanea un código.' };
    if (!isFinite(cant) || cant === 0) return { error: 'La cantidad no es válida.' };
    if (Math.abs(cant) > 100000) return { error: 'La cantidad es demasiado grande: revisa que no hayas escaneado un código en el campo de cantidad.' };
    return { codigo: cod, cantidad: cant };
  }

  // ---------- Estado ----------
  function estadoVacio(hoy) {
    return { version: 1, negocio: { nombre: '', pais: 'CL', cierre: cierrePorDefecto(hoy), responsable: '' }, productos: [], conteo: [], ubicaciones: [], terminado: false, seq: 0 };
  }
  function claveProducto(p) { return plegar(p.sku || p.codigo || p.nombre); }
  function normalizarProducto(o) {
    var p = {
      sku: String(o.sku == null ? '' : o.sku).trim(),
      codigo: normalizarCodigo(o.codigo),
      nombre: String(o.nombre == null ? '' : o.nombre).trim(),
      unidad: String(o.unidad == null ? '' : o.unidad).trim() || 'un',
      costo: isFinite(leerNumero(o.costo)) ? Math.max(0, leerNumero(o.costo)) : 0,
      esperado: {}
    };
    var e = o.esperado;
    if (e != null && typeof e === 'object') Object.keys(e).forEach(function (u) { var n = leerNumero(e[u]); if (isFinite(n)) p.esperado[String(u).trim()] = n; });
    else if (e != null && e !== '') { var n = leerNumero(e); if (isFinite(n)) p.esperado[String(o.ubicacion || '').trim()] = n; }
    if (o.shopify) p.shopify = o.shopify;
    if (!p.nombre) p.nombre = p.sku || p.codigo;
    if (!p.sku && !p.codigo && !p.nombre) throw new Error('Cada producto necesita al menos un código, un SKU o un nombre.');
    return p;
  }
  function esperadoTotal(p) { return Object.keys(p.esperado || {}).reduce(function (s, u) { return s + p.esperado[u]; }, 0); }
  function agregarProducto(est, o) {
    var p = normalizarProducto(o), k = claveProducto(p);
    var dup = est.productos.filter(function (x) { return claveProducto(x) === k || (p.codigo && x.codigo === p.codigo); })[0];
    if (dup) throw new Error('Ya existe un producto con ese ' + (dup.codigo === p.codigo && p.codigo ? 'código de barras' : 'SKU') + ': ' + dup.nombre + '.');
    est.productos.push(p);
    return p;
  }

  // Busca por código de barras, luego por SKU exacto y luego por SKU sin mayúsculas ni tildes
  function resolver(est, codigo) {
    var c = normalizarCodigo(codigo); if (!c) return null;
    var P = est.productos, i;
    for (i = 0; i < P.length; i++) if (P[i].codigo && P[i].codigo === c) return P[i];
    for (i = 0; i < P.length; i++) if (P[i].sku && P[i].sku === c) return P[i];
    var f = plegar(c);
    for (i = 0; i < P.length; i++) if (P[i].sku && plegar(P[i].sku) === f) return P[i];
    // Lectores que omiten o agregan el cero inicial (UPC-A de 12 dígitos dentro de un EAN-13)
    if (/^\d{12}$/.test(c)) for (i = 0; i < P.length; i++) if (P[i].codigo === '0' + c) return P[i];
    if (/^0\d{12}$/.test(c)) for (i = 0; i < P.length; i++) if (P[i].codigo === c.slice(1)) return P[i];
    return null;
  }

  function registrar(est, o) {
    var e = typeof o.entrada === 'string' ? leerEntrada(o.entrada) : { codigo: normalizarCodigo(o.codigo), cantidad: o.cantidad == null ? 1 : leerNumero(o.cantidad) };
    if (e.error) throw new Error(e.error);
    if (!e.codigo) throw new Error('Escribe o escanea un código.');
    var ub = String(o.ubicacion || '').trim();
    if (!ub) throw new Error('Elige primero la ubicación que estás contando (bodega, sala, estante…).');
    var prod = resolver(est, e.codigo), t = tipoCodigo(e.codigo);
    est.seq = (est.seq || 0) + 1;
    var linea = { id: est.seq, codigo: e.codigo, clave: prod ? claveProducto(prod) : '', cantidad: e.cantidad, ubicacion: ub, persona: String(o.persona || '').trim(), hora: o.hora || new Date().toISOString() };
    est.conteo.push(linea);
    if (est.ubicaciones.indexOf(ub) < 0) est.ubicaciones.push(ub);
    var aviso = '';
    if (!t.valido) aviso = 'El dígito verificador del ' + t.tipo + ' no cuadra: puede ser una mala lectura. Revísalo.';
    else if (!prod) aviso = 'Código que no está en tu lista de productos. Queda anotado para revisarlo en «Productos».';
    return { linea: linea, producto: prod, aviso: aviso, enUbicacion: contadoEn(est, linea.clave || linea.codigo, ub, !prod) };
  }
  function contadoEn(est, clave, ub, porCodigo) {
    return est.conteo.reduce(function (s, l) {
      if (l.ubicacion !== ub) return s;
      return s + ((porCodigo ? (!l.clave && l.codigo === clave) : l.clave === clave) ? l.cantidad : 0);
    }, 0);
  }
  function editarLinea(est, id, cantidad) {
    var l = est.conteo.filter(function (x) { return x.id === id; })[0];
    if (!l) throw new Error('Esa lectura ya no existe.');
    var n = leerNumero(cantidad);
    if (!isFinite(n)) throw new Error('La cantidad no es válida.');
    if (n === 0) { est.conteo = est.conteo.filter(function (x) { return x.id !== id; }); return null; }
    l.cantidad = n; return l;
  }
  function deshacer(est) { return est.conteo.pop() || null; }

  // Asigna un código desconocido a un producto: corrige las lecturas y guarda el código en el producto si no tenía
  function asignarCodigo(est, codigo, claveDestino) {
    var c = normalizarCodigo(codigo), p = est.productos.filter(function (x) { return claveProducto(x) === claveDestino; })[0];
    if (!p) throw new Error('No encontré ese producto.');
    var n = 0;
    est.conteo.forEach(function (l) { if (!l.clave && l.codigo === c) { l.clave = claveDestino; n++; } });
    if (!p.codigo) p.codigo = c;
    return n;
  }
  // Recalcula a qué producto apunta cada lectura (después de importar o editar productos)
  function reconciliar(est) {
    var n = 0;
    est.conteo.forEach(function (l) { var p = resolver(est, l.codigo); var k = p ? claveProducto(p) : (l.clave && est.productos.some(function (x) { return claveProducto(x) === l.clave; }) ? l.clave : ''); if (k !== l.clave) { l.clave = k; n++; } });
    return n;
  }

  // ---------- Resultado ----------
  function desconocidos(est) {
    var m = {};
    est.conteo.forEach(function (l) {
      if (l.clave) return;
      var x = m[l.codigo] || (m[l.codigo] = { codigo: l.codigo, cantidad: 0, ubicaciones: {}, lecturas: 0, tipo: tipoCodigo(l.codigo) });
      x.cantidad += l.cantidad; x.lecturas++; x.ubicaciones[l.ubicacion] = (x.ubicaciones[l.ubicacion] || 0) + l.cantidad;
    });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.cantidad - a.cantidad; });
  }
  function diferencias(est) {
    var cod = est.negocio.pais, porClave = {};
    est.conteo.forEach(function (l) {
      if (!l.clave) return;
      var x = porClave[l.clave] || (porClave[l.clave] = { total: 0, ub: {} });
      x.total += l.cantidad; x.ub[l.ubicacion] = (x.ub[l.ubicacion] || 0) + l.cantidad;
    });
    var r = { filas: [], valorEsperado: 0, valorContado: 0, valorFaltante: 0, valorSobrante: 0, neto: 0, n: { ok: 0, falta: 0, sobra: 0, pendiente: 0, nuevo: 0 }, exactitud: null, lecturas: est.conteo.length, unidades: 0, desconocidos: desconocidos(est) };
    est.productos.forEach(function (p) {
      var k = claveProducto(p), c = porClave[k] || { total: 0, ub: {} }, esp = esperadoTotal(p), cont = Math.round(c.total * 1000) / 1000;
      var dif = Math.round((cont - esp) * 1000) / 1000, estado;
      if (cont === 0 && !est.terminado && esp !== 0) estado = 'pendiente';
      else if (cont === 0 && esp === 0) estado = est.terminado ? 'ok' : 'pendiente';
      else if (dif === 0) estado = 'ok';
      else if (esp === 0 && Object.keys(p.esperado).length === 0) estado = 'nuevo';
      else estado = dif < 0 ? 'falta' : 'sobra';
      var f = { clave: k, sku: p.sku, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, costo: p.costo, esperado: esp, contado: cont, dif: dif, porUbicacion: c.ub, esperadoUb: p.esperado, estado: estado,
        valorEsperado: redondear(esp * p.costo, cod), valorContado: redondear(cont * p.costo, cod), valorDif: estado === 'pendiente' ? 0 : redondear(dif * p.costo, cod) };
      r.filas.push(f); r.n[estado]++;
      r.valorEsperado += f.valorEsperado;
      if (estado !== 'pendiente') {
        r.valorContado += f.valorContado; r.unidades += cont;
        if (f.valorDif < 0) r.valorFaltante += -f.valorDif; else r.valorSobrante += f.valorDif;
      }
    });
    r.neto = r.valorSobrante - r.valorFaltante;
    var contados = r.n.ok + r.n.falta + r.n.sobra + r.n.nuevo;
    r.exactitud = contados ? Math.round(r.n.ok / contados * 1000) / 10 : null;
    r.avance = est.productos.length ? Math.round(contados / est.productos.length * 1000) / 10 : 0;
    var orden = { falta: 0, sobra: 1, nuevo: 2, pendiente: 3, ok: 4 };
    r.filas.sort(function (a, b) { return (orden[a.estado] - orden[b.estado]) || (Math.abs(b.valorDif) - Math.abs(a.valorDif)) || a.nombre.localeCompare(b.nombre, 'es'); });
    return r;
  }
  // Resumen por ubicación: cuántas lecturas, unidades y quién contó
  function porUbicacion(est) {
    var m = {};
    est.ubicaciones.forEach(function (u) { m[u] = { ubicacion: u, lecturas: 0, unidades: 0, personas: {}, desconocidas: 0, primera: '', ultima: '' }; });
    est.conteo.forEach(function (l) {
      var x = m[l.ubicacion] || (m[l.ubicacion] = { ubicacion: l.ubicacion, lecturas: 0, unidades: 0, personas: {}, desconocidas: 0, primera: '', ultima: '' });
      x.lecturas++; x.unidades += l.cantidad; if (l.persona) x.personas[l.persona] = 1; if (!l.clave) x.desconocidas++;
      if (!x.primera || l.hora < x.primera) x.primera = l.hora; if (!x.ultima || l.hora > x.ultima) x.ultima = l.hora;
    });
    return Object.keys(m).map(function (k) { var x = m[k]; x.personas = Object.keys(x.personas); return x; });
  }

  // ---------- CSV ----------
  function leerCSV(txt) {
    txt = String(txt == null ? '' : txt).replace(/^\ufeff/, '');
    var primera = txt.split(/\r?\n/)[0] || '', sep = ',', max = -1;
    [';', '\t', ','].forEach(function (s) { var n = primera.split(s).length; if (n > max) { max = n; sep = s; } });
    var filas = [], fila = [], campo = '', comillas = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt.charAt(i);
      if (comillas) { if (c === '"') { if (txt.charAt(i + 1) === '"') { campo += '"'; i++; } else comillas = false; } else campo += c; }
      else if (c === '"' && campo === '') comillas = true; // solo al inicio del campo: «Clavo 2"» es texto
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
  function celdaCSV(v, sep) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    return new RegExp('["\\n\\r' + sep + ']').test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function aCSV(filas, sep) { sep = sep || ';'; return '\ufeff' + filas.map(function (f) { return f.map(function (v) { return celdaCSV(v, sep); }).join(sep); }).join('\r\n') + '\r\n'; }

  var COLS = {
    codigo: ['codigo de barras', 'cod barras', 'barcode', 'variant barcode', 'ean', 'ean13', 'gtin', 'upc', 'codigo barra'],
    sku: ['sku', 'variant sku', 'codigo', 'cod', 'codigo interno', 'referencia', 'ref', 'item', 'articulo', 'codigo producto'],
    nombre: ['nombre', 'descripcion', 'producto', 'detalle', 'title', 'titulo', 'nombre producto', 'glosa'],
    unidad: ['unidad', 'unidad de medida', 'um', 'u medida', 'unit'],
    costo: ['costo', 'coste', 'costo unitario', 'coste unitario', 'precio costo', 'precio de costo', 'cost per item', 'costo promedio', 'cpp', 'precio compra', 'precio de compra'],
    esperado: ['stock', 'existencia', 'existencias', 'cantidad', 'stock sistema', 'stock actual', 'saldo', 'on hand (current)', 'on hand', 'available', 'variant inventory qty', 'disponible', 'unidades'],
    ubicacion: ['ubicacion', 'bodega', 'sucursal', 'local', 'almacen', 'location', 'deposito']
  };
  function columna(cab, clave, usadas) {
    var c = cab.map(function (x) { return plegar(x).replace(/[º°.#:]/g, '').replace(/\s+/g, ' ').trim(); }), lista = COLS[clave];
    for (var i = 0; i < lista.length; i++) { var j = c.indexOf(lista[i]); if (j >= 0 && usadas.indexOf(j) < 0) return j; }
    for (i = 0; i < lista.length; i++) for (j = 0; j < c.length; j++) if (lista[i].length > 3 && c[j].indexOf(lista[i]) === 0 && usadas.indexOf(j) < 0) return j;
    return -1;
  }
  function detectarFormato(cab) {
    var c = cab.map(plegar);
    if (c.indexOf('handle') >= 0 && c.indexOf('location') >= 0 && c.some(function (x) { return x.indexOf('on hand') === 0; })) return 'shopify-inventario';
    if (c.indexOf('handle') >= 0 && (c.indexOf('variant sku') >= 0 || c.indexOf('variant barcode') >= 0)) return 'shopify-productos';
    return 'planilla';
  }

  // Convierte una tabla (planilla propia, exportación de inventario de Shopify o de productos de Shopify) en productos
  function productosDesdeTabla(filas) {
    if (!filas || filas.length < 2) throw new Error('El archivo no tiene filas de productos (se necesita una fila de encabezados y al menos un producto).');
    var cab = filas[0], formato = detectarFormato(cab), avisos = [], P = {}, orden = [];
    var cp = cab.map(plegar), col = function (n) { return cp.indexOf(n); };
    function poner(o, fila) {
      var p;
      try { p = normalizarProducto(o); } catch (e) { avisos.push('Fila ' + fila + ': ' + e.message); return; }
      var k = claveProducto(p);
      if (P[k]) {
        var x = P[k];
        Object.keys(p.esperado).forEach(function (u) { x.esperado[u] = (x.esperado[u] || 0) + p.esperado[u]; });
        if (!x.codigo && p.codigo) x.codigo = p.codigo;
        if (!x.costo && p.costo) x.costo = p.costo;
      } else { P[k] = p; orden.push(k); }
    }
    if (formato === 'shopify-inventario') {
      var H = col('handle'), T = col('title'), S = col('sku'), L = col('location'), ON = col('on hand (current)'), AV = col('available');
      var OP = [1, 2, 3].map(function (i) { return [col('option' + i + ' name') >= 0 ? col('option' + i + ' name') : col('option ' + i + ' name'), col('option' + i + ' value') >= 0 ? col('option' + i + ' value') : col('option ' + i + ' value')]; });
      var BIN = col('bin name');
      for (var i = 1; i < filas.length; i++) {
        var f = filas[i], v = (ON >= 0 ? f[ON] : '') || (AV >= 0 ? f[AV] : '');
        if (String(v).trim().toLowerCase() === 'not stocked') continue;
        var opciones = OP.map(function (o) { return [o[0] >= 0 ? f[o[0]] || '' : '', o[1] >= 0 ? f[o[1]] || '' : '']; });
        var variante = opciones.map(function (o) { return o[1]; }).filter(function (x) { return x && x !== 'Default Title'; }).join(' / ');
        var sku = S >= 0 ? f[S] : '';
        var nombre = (T >= 0 ? f[T] : f[H]) + (variante ? ' · ' + variante : '');
        poner({ sku: sku || (f[H] + (variante ? '-' + variante : '')), nombre: nombre, esperado: v, ubicacion: f[L] || '',
          shopify: { handle: f[H], title: T >= 0 ? f[T] : '', opciones: opciones, bin: BIN >= 0 ? f[BIN] || '' : '' } }, i + 1);
      }
      avisos.push('Archivo de inventario de Shopify: no trae costos. Si quieres el valor de las diferencias, importa después tu planilla de costos con «Combinar».');
    } else if (formato === 'shopify-productos') {
      var h = col('handle'), t = col('title'), vs = col('variant sku'), vb = col('variant barcode'), vq = col('variant inventory qty'), cpi = col('cost per item');
      var o1 = col('option1 value'), o2 = col('option2 value'), o3 = col('option3 value'), titulo = {};
      for (var j = 1; j < filas.length; j++) {
        var g = filas[j], hd = g[h] || '';
        if (t >= 0 && g[t]) titulo[hd] = g[t];
        var vv = [o1, o2, o3].map(function (k) { return k >= 0 ? g[k] || '' : ''; }).filter(function (x) { return x && x !== 'Default Title'; }).join(' / ');
        if (!(vs >= 0 && g[vs]) && !(vb >= 0 && g[vb]) && !vv && !(t >= 0 && g[t])) continue; // filas solo de imágenes
        poner({ sku: vs >= 0 ? g[vs] : '', codigo: vb >= 0 ? g[vb] : '', nombre: (titulo[hd] || hd) + (vv ? ' · ' + vv : ''), costo: cpi >= 0 ? g[cpi] : '', esperado: vq >= 0 ? g[vq] : '', ubicacion: '' }, j + 1);
      }
    } else {
      var usadas = [], idx = {};
      ['codigo', 'esperado', 'costo', 'ubicacion', 'unidad', 'sku', 'nombre'].forEach(function (k) { idx[k] = columna(cab, k, usadas); if (idx[k] >= 0) usadas.push(idx[k]); });
      if (idx.codigo < 0 && idx.sku < 0 && idx.nombre < 0) throw new Error('No encontré una columna de código, SKU o nombre del producto (por ejemplo «Código», «SKU» o «Descripción»).');
      if (idx.esperado < 0) avisos.push('No encontré una columna de stock del sistema (por ejemplo «Stock» o «Existencia»): se contará a ciegas y todo lo contado aparecerá como «No estaba en el sistema».');
      if (idx.costo < 0) avisos.push('No encontré una columna de costo: las diferencias se mostrarán en unidades, sin valor.');
      for (var k2 = 1; k2 < filas.length; k2++) {
        var r = filas[k2], val = function (key) { return idx[key] >= 0 ? r[idx[key]] : ''; };
        var esp = val('esperado');
        poner({ codigo: val('codigo'), sku: val('sku'), nombre: val('nombre'), unidad: val('unidad'), costo: val('costo'), esperado: esp === '' ? null : esp, ubicacion: val('ubicacion') }, k2 + 1);
      }
    }
    var productos = orden.map(function (k) { return P[k]; });
    if (!productos.length) throw new Error('No quedó ningún producto válido en el archivo.' + (avisos.length ? '\n' + avisos.slice(0, 5).join('\n') : ''));
    var malos = productos.filter(function (p) { return p.codigo && !tipoCodigo(p.codigo).valido; }).length;
    if (malos) avisos.push(malos + ' código(s) de barras con el dígito verificador incorrecto: revisa que la planilla no los haya convertido a notación científica (7,8E+12).');
    return { productos: productos, formato: formato, avisos: avisos };
  }

  // Importa: «reemplazar» borra la lista anterior; «combinar» actualiza por SKU o código y agrega lo nuevo
  function importar(est, texto, modo) {
    var r = productosDesdeTabla(leerCSV(texto)), agregados = 0, actualizados = 0;
    if (modo !== 'combinar') { est.productos = r.productos; agregados = r.productos.length; }
    else {
      r.productos.forEach(function (p) {
        var k = claveProducto(p), x = est.productos.filter(function (y) { return claveProducto(y) === k || (p.codigo && y.codigo === p.codigo) || (p.sku && y.sku && plegar(y.sku) === plegar(p.sku)); })[0];
        if (!x) { est.productos.push(p); agregados++; return; }
        if (p.codigo) x.codigo = p.codigo;
        if (p.costo) x.costo = p.costo;
        if (p.nombre && (!x.nombre || x.nombre === x.sku)) x.nombre = p.nombre;
        if (p.unidad && p.unidad !== 'un') x.unidad = p.unidad;
        if (Object.keys(p.esperado).length) x.esperado = p.esperado;
        if (p.shopify && !x.shopify) x.shopify = p.shopify;
        actualizados++;
      });
    }
    Object.keys(est.productos.reduce(function (m, p) { Object.keys(p.esperado).forEach(function (u) { if (u) m[u] = 1; }); return m; }, {})).forEach(function (u) { if (est.ubicaciones.indexOf(u) < 0) est.ubicaciones.push(u); });
    var relinks = reconciliar(est);
    return { formato: r.formato, avisos: r.avisos, agregados: agregados, actualizados: actualizados, relecturas: relinks, total: est.productos.length };
  }

  // ---------- Exportaciones ----------
  function exportarDiferencias(est) {
    var d = diferencias(est), cod = est.negocio.pais;
    var filas = [['SKU', 'Código de barras', 'Producto', 'Unidad', 'Costo unitario', 'Stock en sistema', 'Contado', 'Diferencia', 'Valor diferencia', 'Valor contado', 'Estado', 'Detalle por ubicación']];
    d.filas.forEach(function (f) {
      filas.push([f.sku, f.codigo ? "'" + f.codigo : '', f.nombre, f.unidad, String(redondear(f.costo, cod)).replace('.', ','), String(f.esperado).replace('.', ','), String(f.contado).replace('.', ','), String(f.dif).replace('.', ','),
        String(f.valorDif).replace('.', ','), String(f.valorContado).replace('.', ','), ESTADOS[f.estado].txt,
        Object.keys(f.porUbicacion).map(function (u) { return u + ': ' + f.porUbicacion[u]; }).join(' | ')]);
    });
    d.desconocidos.forEach(function (x) { filas.push(['', "'" + x.codigo, '(código sin producto)', '', '', '', String(x.cantidad).replace('.', ','), '', '', '', 'Revisar', Object.keys(x.ubicaciones).map(function (u) { return u + ': ' + x.ubicaciones[u]; }).join(' | ')]); });
    return aCSV(filas);
  }
  function exportarLecturas(est) {
    var nombres = {}; est.productos.forEach(function (p) { nombres[claveProducto(p)] = p.nombre; });
    return aCSV([['N', 'Hora', 'Ubicación', 'Persona', 'Código leído', 'Producto', 'Cantidad']].concat(est.conteo.map(function (l) {
      return [l.id, l.hora, l.ubicacion, l.persona, "'" + l.codigo, l.clave ? nombres[l.clave] || l.clave : '(sin producto)', String(l.cantidad).replace('.', ',')];
    })));
  }
  // CSV de inventario de Shopify, formato «todos los estados»: una fila por variante y ubicación con «On hand (new)».
  // Solo llena ubicaciones contadas; el resto queda vacío, que en Shopify significa «no cambiar».
  function exportarShopify(est) {
    var cab = ['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Option3 Name', 'Option3 Value', 'SKU', 'Location', 'Bin name', 'On hand (current)', 'On hand (new)'];
    var filas = [cab], contadas = {}, avisos = [], omitidos = 0;
    est.conteo.forEach(function (l) { contadas[l.ubicacion] = 1; });
    if (!est.terminado) avisos.push('El conteo no está marcado como terminado: los productos que no alcanzaste a contar en una ubicación contada quedarán con stock 0. Termina el conteo antes de importar en Shopify.');
    est.productos.forEach(function (p) {
      if (!p.shopify) { omitidos++; return; }
      var k = claveProducto(p), ubs = Object.keys(p.esperado);
      ubs.forEach(function (u) {
        var nuevo = '';
        if (contadas[u]) nuevo = String(est.conteo.reduce(function (s, l) { return s + (l.clave === k && l.ubicacion === u ? l.cantidad : 0); }, 0));
        var o = p.shopify.opciones || [];
        var c = function (i, j) { return o[i] ? o[i][j] || '' : ''; };
        filas.push([p.shopify.handle, p.shopify.title || '', c(0, 0), c(0, 1), c(1, 0), c(1, 1), c(2, 0), c(2, 1), p.sku, u, p.shopify.bin || '', String(p.esperado[u]), nuevo]);
      });
    });
    var sinUb = Object.keys(contadas).filter(function (u) { return !est.productos.some(function (p) { return p.shopify && u in p.esperado; }); });
    if (sinUb.length) avisos.push('Ubicaciones contadas que no existen en el archivo de Shopify (se omiten): ' + sinUb.join(', ') + '. El nombre debe ser igual al de tu ubicación en Shopify.');
    if (omitidos) avisos.push(omitidos + ' producto(s) no vienen del archivo de inventario de Shopify y no se incluyen.');
    if (filas.length === 1) throw new Error('No hay productos importados desde el archivo de inventario de Shopify. Exporta el inventario desde Shopify (Productos › Inventario › Exportar) e impórtalo aquí antes de contar.');
    return { csv: aCSV(filas, ','), avisos: avisos, filas: filas.length - 1 };
  }

  function respaldo(est, hoy) { return JSON.stringify({ app: 'conteo-al-cierre', exportado: hoy || hoyISO(), datos: est }, null, 1); }
  function leerRespaldo(txt) {
    var o; try { o = JSON.parse(txt); } catch (e) { throw new Error('El archivo no es un respaldo válido (JSON dañado).'); }
    var d = o && o.app === 'conteo-al-cierre' ? o.datos : o;
    if (!d || !Array.isArray(d.productos) || !Array.isArray(d.conteo)) throw new Error('El archivo no es un respaldo de Conteo al Cierre.');
    var e = estadoVacio();
    e.negocio = Object.assign(e.negocio, d.negocio || {});
    if (!PAISES[e.negocio.pais]) e.negocio.pais = 'CL';
    e.productos = d.productos.map(normalizarProducto);
    e.conteo = d.conteo.filter(function (l) { return l && l.codigo && isFinite(+l.cantidad); }).map(function (l, i) {
      return { id: +l.id || i + 1, codigo: normalizarCodigo(l.codigo), clave: String(l.clave || ''), cantidad: +l.cantidad, ubicacion: String(l.ubicacion || 'General'), persona: String(l.persona || ''), hora: String(l.hora || '') };
    });
    e.ubicaciones = Array.isArray(d.ubicaciones) ? d.ubicaciones.map(String) : [];
    e.conteo.forEach(function (l) { if (e.ubicaciones.indexOf(l.ubicacion) < 0) e.ubicaciones.push(l.ubicacion); });
    e.terminado = !!d.terminado;
    e.seq = Math.max(+d.seq || 0, e.conteo.reduce(function (m, l) { return Math.max(m, l.id); }, 0));
    return e;
  }

  // ---------- Acta del inventario (para imprimir o guardar en PDF) ----------
  function htmlActa(est, hoy) {
    var d = diferencias(est), cod = est.negocio.pais, h = htmlSeguro, n = est.negocio, ubs = porUbicacion(est);
    var personas = {}; ubs.forEach(function (u) { u.personas.forEach(function (p) { personas[p] = 1; }); });
    var filas = d.filas.filter(function (f) { return f.estado !== 'pendiente'; });
    var t = '<h2>Acta de toma de inventario físico</h2>' +
      '<p><b>' + h(n.nombre || 'Mi empresa') + '</b> · Inventario al <b>' + h(fechaLarga(n.cierre)) + '</b> · Emitida el ' + h(fechaLarga(hoy || hoyISO())) + '</p>' +
      '<p>Responsable: ' + h(n.responsable || '—') + ' · Contaron: ' + h(Object.keys(personas).join(', ') || '—') + ' · Ubicaciones: ' + h(ubs.map(function (u) { return u.ubicacion; }).join(', ') || '—') + '</p>' +
      (est.terminado ? '' : '<p class="err">Borrador: el conteo todavía no está marcado como terminado. Hay ' + d.n.pendiente + ' producto(s) sin contar que no aparecen en esta acta.</p>') +
      '<div class="tabla"><table><thead><tr><th>SKU</th><th>Producto</th><th>Un.</th><th class="num">Costo unit.</th><th class="num">Sistema</th><th class="num">Contado</th><th class="num">Dif.</th><th class="num">Valor contado</th><th class="num">Valor dif.</th></tr></thead><tbody>' +
      filas.map(function (f) {
        return '<tr><td>' + h(f.sku || f.codigo) + '</td><td>' + h(f.nombre) + '</td><td>' + h(f.unidad) + '</td><td class="num">' + dinero(f.costo, cod) + '</td><td class="num">' + cantidad(f.esperado) + '</td><td class="num">' + cantidad(f.contado) + '</td><td class="num">' + (f.dif > 0 ? '+' : '') + cantidad(f.dif) + '</td><td class="num">' + dinero(f.valorContado, cod) + '</td><td class="num">' + dinero(f.valorDif, cod) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th colspan="7">Totales (' + filas.length + ' productos, ' + cantidad(d.unidades) + ' unidades)</th><td class="num">' + dinero(d.valorContado, cod) + '</td><td class="num">' + dinero(d.neto, cod) + '</td></tr></tfoot></table></div>' +
      '<p>Faltantes valorizados: <b>' + dinero(d.valorFaltante, cod) + '</b> · Sobrantes valorizados: <b>' + dinero(d.valorSobrante, cod) + '</b> · Exactitud del registro: <b>' + (d.exactitud == null ? '—' : String(d.exactitud).replace('.', ',') + ' %') + '</b></p>' +
      (d.desconocidos.length ? '<p>Códigos leídos que no están en la lista de productos (no valorizados): ' + d.desconocidos.map(function (x) { return h(x.codigo) + ' (' + cantidad(x.cantidad) + ')'; }).join(', ') + '.</p>' : '') +
      '<p class="sub">Valorizado al costo unitario registrado (sin IVA recuperable). ' + (cod === 'CL' ? 'El SII indica que, como regla general, las existencias se determinan al 31 de diciembre de cada año.' : 'Las existencias de cierre se registran a precio de adquisición o coste de producción, no a precio de venta.') + ' Si el conteo se hizo otro día, documenta las entradas y salidas entre esa fecha y el cierre. Revisa el resultado con tu contador o gestoría.</p>' +
      '<div class="firmas"><span>Responsable del inventario</span><span>Quien contó</span><span>Revisó (contador o gestoría)</span></div>';
    return t;
  }

  // ---------- Ejemplos ----------
  function ejemploProductos() {
    // Ferretería de barrio: códigos EAN-13 de prueba con dígito verificador válido (prefijo 200, de uso interno)
    var base = [
      ['TOR-6X1', 'Tornillo madera 6 x 1" (caja 100)', 'caja', 2390, { 'Bodega': 40, 'Sala de ventas': 12 }],
      ['TAR-8', 'Tarugo plástico 8 mm (bolsa 50)', 'bolsa', 990, { 'Bodega': 60, 'Sala de ventas': 20 }],
      ['SIL-TR', 'Silicona transparente 280 ml', 'un', 2150, { 'Bodega': 24, 'Sala de ventas': 9 }],
      ['CIN-AIS', 'Cinta aisladora 10 m', 'un', 450, { 'Sala de ventas': 48 }],
      ['AMP-LED9', 'Ampolleta LED 9 W', 'un', 1290, { 'Bodega': 30, 'Sala de ventas': 15 }],
      ['ALA-ROJ', 'Alargador 3 tomas 3 m', 'un', 4390, { 'Bodega': 10, 'Sala de ventas': 4 }],
      ['PIN-LAT-G', 'Pintura látex blanco 1 gal', 'un', 9900, { 'Bodega': 18, 'Sala de ventas': 6 }],
      ['BRO-2', 'Brocha 2"', 'un', 1100, { 'Sala de ventas': 25 }],
      ['GUA-NIT', 'Guante nitrilo par', 'par', 790, { 'Bodega': 50 }],
      ['CAN-PVC', 'Candado bronce 40 mm', 'un', 3490, { 'Sala de ventas': 8 }],
      ['HUI-1', 'Huincha de medir 5 m', 'un', 2490, { 'Sala de ventas': 11 }],
      ['ADH-INS', 'Adhesivo instantáneo 3 g', 'un', 590, { 'Sala de ventas': 36 }]
    ];
    return base.map(function (b, i) {
      return { sku: b[0], codigo: completarEAN13('200000' + String(1001 + i * 7).padStart(6, '0')), nombre: b[1], unidad: b[2], costo: b[3], esperado: b[4] };
    });
  }
  function ejemplo(hoy) {
    var e = estadoVacio(hoy);
    e.negocio.nombre = 'Ferretería de ejemplo';
    e.negocio.responsable = 'Encargada de bodega';
    e.productos = ejemploProductos().map(normalizarProducto);
    e.ubicaciones = ['Bodega', 'Sala de ventas'];
    var P = e.productos, cod = function (i) { return P[i].codigo; }, h0 = Date.parse((e.negocio.cierre) + 'T18:00:00Z');
    var lect = [
      ['Bodega', 'Ana', cod(0), 38], ['Bodega', 'Ana', cod(1), 60], ['Bodega', 'Ana', cod(2), 24], ['Bodega', 'Ana', cod(4), 26],
      ['Bodega', 'Ana', cod(5), 10], ['Bodega', 'Ana', cod(6), 17], ['Bodega', 'Ana', cod(8), 54], ['Bodega', 'Ana', completarEAN13('200000999999'), 6],
      ['Sala de ventas', 'Luis', cod(0), 12], ['Sala de ventas', 'Luis', cod(1), 19], ['Sala de ventas', 'Luis', cod(2), 9], ['Sala de ventas', 'Luis', cod(3), 41],
      ['Sala de ventas', 'Luis', cod(4), 15], ['Sala de ventas', 'Luis', cod(5), 3], ['Sala de ventas', 'Luis', cod(6), 6], ['Sala de ventas', 'Luis', cod(7), 25]
    ];
    lect.forEach(function (l, i) { registrar(e, { ubicacion: l[0], persona: l[1], codigo: l[2], cantidad: l[3], hora: new Date(h0 + i * 95000).toISOString() }); });
    return e;
  }
  function ejemploCSV() {
    var filas = [['Código de barras', 'SKU', 'Descripción', 'Unidad', 'Costo unitario', 'Stock', 'Bodega']];
    ejemploProductos().forEach(function (p) { Object.keys(p.esperado).forEach(function (u) { filas.push(["'" + p.codigo, p.sku, p.nombre, p.unidad, p.costo, p.esperado[u], u]); }); });
    return aCSV(filas);
  }
  function ejemploShopify() {
    return aCSV([
      ['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Option3 Name', 'Option3 Value', 'SKU', 'HS Code', 'COO', 'Location', 'Bin name', 'Incoming (not editable)', 'Unavailable (not editable)', 'Committed (not editable)', 'Available (not editable)', 'On hand (current)', 'On hand (new)'],
      ['polera-algodon', 'Polera algodón', 'Talla', 'S', 'Color', 'Negro', '', '', 'POL-S-NEG', '', '', 'Bodega central', '', '0', '0', '1', '11', '12', ''],
      ['polera-algodon', 'Polera algodón', 'Talla', 'M', 'Color', 'Negro', '', '', 'POL-M-NEG', '', '', 'Bodega central', '', '0', '0', '0', '20', '20', ''],
      ['polera-algodon', 'Polera algodón', 'Talla', 'M', 'Color', 'Negro', '', '', 'POL-M-NEG', '', '', 'Tienda', '', '0', '0', '0', '5', '5', ''],
      ['taza-ceramica', 'Taza cerámica', 'Title', 'Default Title', '', '', '', '', 'TAZA-01', '', '', 'Bodega central', '', '0', '0', '2', '28', '30', ''],
      ['taza-ceramica', 'Taza cerámica', 'Title', 'Default Title', '', '', '', '', 'TAZA-01', '', '', 'Tienda', '', '0', '0', '0', 'Not stocked', 'Not stocked', '']
    ], ',');
  }

  var API = {
    FUENTES: FUENTES, PAISES: PAISES, ESTADOS: ESTADOS,
    htmlSeguro: htmlSeguro, plegar: plegar, dinero: dinero, cantidad: cantidad, redondear: redondear, hoyISO: hoyISO, fechaLarga: fechaLarga, cierrePorDefecto: cierrePorDefecto,
    leerNumero: leerNumero, normalizarCodigo: normalizarCodigo, digitoControl: digitoControl, tipoCodigo: tipoCodigo, completarEAN13: completarEAN13, leerEntrada: leerEntrada,
    estadoVacio: estadoVacio, claveProducto: claveProducto, normalizarProducto: normalizarProducto, esperadoTotal: esperadoTotal, agregarProducto: agregarProducto,
    resolver: resolver, registrar: registrar, contadoEn: contadoEn, editarLinea: editarLinea, deshacer: deshacer, asignarCodigo: asignarCodigo, reconciliar: reconciliar,
    desconocidos: desconocidos, diferencias: diferencias, porUbicacion: porUbicacion,
    leerCSV: leerCSV, aCSV: aCSV, detectarFormato: detectarFormato, productosDesdeTabla: productosDesdeTabla, importar: importar,
    exportarDiferencias: exportarDiferencias, exportarLecturas: exportarLecturas, exportarShopify: exportarShopify, respaldo: respaldo, leerRespaldo: leerRespaldo,
    htmlActa: htmlActa, ejemplo: ejemplo, ejemploProductos: ejemploProductos, ejemploCSV: ejemploCSV, ejemploShopify: ejemploShopify
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  raiz.ConteoAlCierre = API;
})(typeof self !== 'undefined' ? self : this);
