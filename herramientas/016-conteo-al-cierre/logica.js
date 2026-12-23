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
    cl_mermas: 'https://www.sii.cl/normativa_legislacion/circulares/2026/circu31.pdf',
    cl_prueba: 'https://www.sii.cl/normativa_legislacion/jurisprudencia_administrativa/ley_impuesto_ventas/2015/ja1146.htm',
    es_pgc: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-19966',
    es_iva: 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740',
    nia: 'https://www.icac.gob.es/sites/default/files/documentos-listado/normas-tecnicas-auditoria/501_Evidencia_de_auditoria_-_Consideraciones_especificas_para_determinadas_areas_hasta_2024.01.01.pdf',
    barcode: 'https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector'
  };
  var PAISES = {
    CL: { nombre: 'Chile', moneda: 'CLP', decimales: 0, iva: 19 },
    ES: { nombre: 'España', moneda: 'EUR', decimales: 2, iva: 21 }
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
    return { version: 2, negocio: { nombre: '', pais: 'CL', cierre: cierrePorDefecto(hoy), responsable: '', fechaConteo: '', momento: 'fin', corteEntrada: '', corteSalida: '', precioConIva: true, iva: PAISES.CL.iva, gastoVenta: 0 }, productos: [], conteo: [], ubicaciones: [], terminado: false, seq: 0,
      borradas: [], doblesOk: {}, recuento: [], movimientos: [], mermas: [], ciego: false };
  }
  function claveProducto(p) { return plegar(p.sku || p.codigo || p.nombre); }
  function normalizarProducto(o) {
    var p = {
      sku: String(o.sku == null ? '' : o.sku).trim(),
      codigo: normalizarCodigo(o.codigo),
      nombre: String(o.nombre == null ? '' : o.nombre).trim(),
      unidad: String(o.unidad == null ? '' : o.unidad).trim() || 'un',
      costo: isFinite(leerNumero(o.costo)) ? Math.max(0, leerNumero(o.costo)) : 0,
      precio: isFinite(leerNumero(o.precio)) ? Math.max(0, leerNumero(o.precio)) : 0,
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
    var ub = ubicacionCanonica(est, o.ubicacion);
    if (!ub) throw new Error('Elige primero la ubicación que estás contando (bodega, sala, estante…).');
    var prod = resolver(est, e.codigo), t = tipoCodigo(e.codigo);
    est.seq = (est.seq || 0) + 1;
    var linea = { id: est.seq, uid: o.uid || nuevoUid(), disp: String(o.disp || ''), codigo: e.codigo, clave: prod ? claveProducto(prod) : '', cantidad: e.cantidad, ubicacion: ub, persona: String(o.persona || '').trim(), hora: o.hora || new Date().toISOString() };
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
    if (n === 0) { est.borradas.push(l.uid); est.conteo = est.conteo.filter(function (x) { return x.id !== id; }); return null; }
    l.cantidad = n; l.mod = new Date().toISOString(); return l;
  }
  // Con «disp» deshace la última lectura de este teléfono, no la que llegó de otro al fusionar
  function deshacer(est, disp) {
    for (var i = est.conteo.length - 1; i >= 0; i--) if (!disp || est.conteo[i].disp === disp || !est.conteo[i].disp) {
      var l = est.conteo.splice(i, 1)[0]; est.borradas.push(l.uid); return l;
    }
    return null;
  }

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
    est.movimientos.forEach(function (m) { var p = resolver(est, m.codigo); if (p) m.clave = claveProducto(p); else if (m.clave && !buscarClave(est, m.clave)) m.clave = ''; });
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
    var cod = est.negocio.pais, porClave = cantidades(est);
    var r = { filas: [], valorEsperado: 0, valorContado: 0, valorFaltante: 0, valorSobrante: 0, neto: 0, n: { ok: 0, falta: 0, sobra: 0, pendiente: 0, nuevo: 0 }, exactitud: null, lecturas: est.conteo.length, unidades: 0, desconocidos: desconocidos(est) };
    est.productos.forEach(function (p) {
      var k = claveProducto(p), c = porClave[k] || { total: 0, ub: {} }, esp = esperadoTotal(p), cont = Math.round(c.total * 1000) / 1000;
      var dif = Math.round((cont - esp) * 1000) / 1000, estado;
      if (cont === 0 && !est.terminado && esp !== 0 && !c.recontado) estado = 'pendiente';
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
    precio: ['precio venta', 'precio de venta', 'pvp', 'precio publico', 'precio', 'variant price', 'price'],
    fecha: ['fecha', 'fecha movimiento', 'fecha documento', 'fecha emision', 'date', 'dia'],
    tipoMov: ['tipo', 'tipo movimiento', 'movimiento', 'operacion'],
    entrada: ['entrada', 'entradas', 'ingreso', 'ingresos', 'compras'],
    salida: ['salida', 'salidas', 'egreso', 'egresos', 'ventas'],
    cantidadMov: ['cantidad', 'cant', 'unidades', 'qty', 'quantity'],
    documento: ['documento', 'factura', 'boleta', 'guia', 'folio', 'n documento', 'pedido'],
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
        if (!x.precio && p.precio) x.precio = p.precio;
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
      var h = col('handle'), t = col('title'), vs = col('variant sku'), vb = col('variant barcode'), vq = col('variant inventory qty'), cpi = col('cost per item'), vp = col('variant price');
      var o1 = col('option1 value'), o2 = col('option2 value'), o3 = col('option3 value'), titulo = {};
      for (var j = 1; j < filas.length; j++) {
        var g = filas[j], hd = g[h] || '';
        if (t >= 0 && g[t]) titulo[hd] = g[t];
        var vv = [o1, o2, o3].map(function (k) { return k >= 0 ? g[k] || '' : ''; }).filter(function (x) { return x && x !== 'Default Title'; }).join(' / ');
        if (!(vs >= 0 && g[vs]) && !(vb >= 0 && g[vb]) && !vv && !(t >= 0 && g[t])) continue; // filas solo de imágenes
        poner({ sku: vs >= 0 ? g[vs] : '', codigo: vb >= 0 ? g[vb] : '', nombre: (titulo[hd] || hd) + (vv ? ' · ' + vv : ''), costo: cpi >= 0 ? g[cpi] : '', precio: vp >= 0 ? g[vp] : '', esperado: vq >= 0 ? g[vq] : '', ubicacion: '' }, j + 1);
      }
    } else {
      var usadas = [], idx = {};
      ['codigo', 'esperado', 'costo', 'precio', 'ubicacion', 'unidad', 'sku', 'nombre'].forEach(function (k) { idx[k] = columna(cab, k, usadas); if (idx[k] >= 0) usadas.push(idx[k]); });
      if (idx.codigo < 0 && idx.sku < 0 && idx.nombre < 0) throw new Error('No encontré una columna de código, SKU o nombre del producto (por ejemplo «Código», «SKU» o «Descripción»).');
      if (idx.esperado < 0) avisos.push('No encontré una columna de stock del sistema (por ejemplo «Stock» o «Existencia»): se contará a ciegas y todo lo contado aparecerá como «No estaba en el sistema».');
      if (idx.costo < 0) avisos.push('No encontré una columna de costo: las diferencias se mostrarán en unidades, sin valor.');
      for (var k2 = 1; k2 < filas.length; k2++) {
        var r = filas[k2], val = function (key) { return idx[key] >= 0 ? r[idx[key]] : ''; };
        var esp = val('esperado');
        poner({ codigo: val('codigo'), sku: val('sku'), nombre: val('nombre'), unidad: val('unidad'), costo: val('costo'), precio: val('precio'), esperado: esp === '' ? null : esp, ubicacion: val('ubicacion') }, k2 + 1);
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
        if (p.precio) x.precio = p.precio;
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
    var filas = [cab], contadas = {}, avisos = [], omitidos = 0, vale = cantidades(est);
    est.conteo.forEach(function (l) { contadas[l.ubicacion] = 1; });
    if (!est.terminado) avisos.push('El conteo no está marcado como terminado: los productos que no alcanzaste a contar en una ubicación contada quedarán con stock 0. Termina el conteo antes de importar en Shopify.');
    est.productos.forEach(function (p) {
      if (!p.shopify) { omitidos++; return; }
      var k = claveProducto(p), ubs = Object.keys(p.esperado);
      ubs.forEach(function (u) {
        var nuevo = '';
        if (contadas[u]) nuevo = String((vale[k] && vale[k].ub[u]) || 0);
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
    if (!esISO(e.negocio.cierre)) e.negocio.cierre = cierrePorDefecto();
    if (d.negocio && d.negocio.iva == null) e.negocio.iva = pais(e.negocio.pais).iva;
    ['iva', 'gastoVenta'].forEach(function (k) { var x = leerNumero(e.negocio[k]); e.negocio[k] = isFinite(x) && x >= 0 && x < 100 ? x : 0; });
    var vistos = {};
    e.productos = d.productos.map(normalizarProducto);
    e.conteo = d.conteo.filter(function (l) { return l && l.codigo && isFinite(+l.cantidad); }).map(function (l, i) {
      // Los respaldos de la fase 1 no traían identificador: se deriva siempre igual de los datos de la lectura
      var base = 'v1|' + [l.hora, l.codigo, l.ubicacion, l.persona].join('|'); vistos[base] = (vistos[base] || 0) + 1;
      return { id: +l.id || i + 1, uid: String(l.uid || base + '#' + vistos[base]), disp: String(l.disp || ''), mod: String(l.mod || ''), codigo: normalizarCodigo(l.codigo), clave: String(l.clave || ''), cantidad: +l.cantidad, ubicacion: String(l.ubicacion || 'General'), persona: String(l.persona || ''), hora: String(l.hora || '') };
    });
    e.ubicaciones = Array.isArray(d.ubicaciones) ? d.ubicaciones.map(String) : [];
    e.conteo.forEach(function (l) { if (e.ubicaciones.indexOf(l.ubicacion) < 0) e.ubicaciones.push(l.ubicacion); });
    e.terminado = !!d.terminado; e.ciego = !!d.ciego;
    var lista = function (x) { return Array.isArray(x) ? x.filter(Boolean) : []; };
    e.borradas = lista(d.borradas).map(String);
    if (d.doblesOk && typeof d.doblesOk === 'object') Object.keys(d.doblesOk).forEach(function (k) { e.doblesOk[k] = String(d.doblesOk[k]); });
    var numero = function (x) { return x == null || x === '' || !isFinite(+x) ? null : +x; };
    e.recuento = lista(d.recuento).filter(function (t) { return t.clave && t.ubicacion; }).map(function (t) { return { clave: String(t.clave), ubicacion: String(t.ubicacion), primera: numero(t.primera), segunda: numero(t.segunda), persona: String(t.persona || ''), hora: String(t.hora || ''), decision: numero(t.decision) }; });
    e.mermas = lista(d.mermas).filter(function (m) { return m.clave && +m.cantidad > 0; }).map(function (m) { var mo = MOTIVOS[m.motivo] ? m.motivo : 'otro'; return { uid: String(m.uid || nuevoUid()), clave: String(m.clave), cantidad: +m.cantidad, motivo: mo, donde: m.donde === 'contado' || m.donde === 'faltante' ? m.donde : MOTIVOS[mo].donde, respaldo: String(m.respaldo || '') }; });
    lista(d.movimientos).forEach(function (m) { try { e.movimientos.push(normalizarMov(e, m)); } catch (x) { /* movimiento ilegible: se omite */ } });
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
      htmlAnexo(est) +
      '<p class="sub">Valorizado al costo unitario registrado (sin IVA recuperable). ' + (cod === 'CL' ? 'El SII indica que, como regla general, las existencias se determinan al 31 de diciembre de cada año.' : 'Las existencias de cierre se registran a precio de adquisición o coste de producción, no a precio de venta.') + (ventana(est).sentido !== 'mismo' && !est.movimientos.length ? ' El conteo se hizo otro día y no hay entradas ni salidas anotadas: confirma que no hubo movimientos.' : '') + ' Revisa el resultado con tu contador o gestoría.</p>' +
      '<div class="firmas"><span>Responsable del inventario</span><span>Quien contó</span><span>Revisó (contador o gestoría)</span></div>';
    return t;
  }

  // ---------- Fase 2 · conteo en equipo ----------
  function nuevoUid() {
    var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null, a = [0, 0];
    if (c) a = c.getRandomValues(new Uint32Array(2)); else a = a.map(function () { return Math.floor(Math.random() * 4294967296); });
    return a[0].toString(36) + a[1].toString(36);
  }
  function redondo3(n) { return Math.round(Number(n || 0) * 1000) / 1000; }
  // «bodega » y «Bodega» son la misma ubicación: manda la que ya existe
  function ubicacionCanonica(est, u) {
    u = String(u == null ? '' : u).replace(/\s+/g, ' ').trim();
    var f = plegar(u);
    return est.ubicaciones.filter(function (x) { return plegar(x) === f; })[0] || u;
  }
  function quien(l) { return l.persona ? plegar(l.persona) : l.disp ? 'tel-' + l.disp : 'sin-nombre'; }
  function nombreQuien(l) { return l.persona || (l.disp ? 'Teléfono ' + l.disp : 'Sin nombre'); }
  function buscarClave(est, clave) { return est.productos.filter(function (p) { return claveProducto(p) === clave; })[0] || null; }

  // Archivo para los demás teléfonos: la lista de productos, sin costos y (a ciegas) sin el stock del sistema ni el primer conteo
  function respaldoEquipo(est, op, hoy) {
    op = op || {};
    var ciego = op.ciego !== false, e = estadoVacio(hoy);
    e.negocio = Object.assign({}, est.negocio);
    e.productos = est.productos.map(function (p) { return { sku: p.sku, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, costo: 0, precio: 0, esperado: ciego ? {} : Object.assign({}, p.esperado) }; });
    e.ubicaciones = est.ubicaciones.slice();
    e.recuento = est.recuento.filter(function (t) { return t.segunda == null; }).map(function (t) { return { clave: t.clave, ubicacion: t.ubicacion, primera: null, segunda: null, persona: '', hora: '', decision: null }; });
    e.ciego = ciego;
    return JSON.stringify({ app: 'conteo-al-cierre', tipo: 'equipo', exportado: hoy || hoyISO(), datos: e }, null, 1);
  }

  // Suma el respaldo de otro teléfono. Cada lectura tiene un identificador único: sumar dos veces el mismo archivo no duplica nada.
  function fusionar(est, texto) {
    var o = leerRespaldo(texto), r = { nuevas: 0, repetidas: 0, actualizadas: 0, quitadas: 0, omitidas: 0, productosNuevos: 0, recuentos: 0, personas: [], avisos: [] };
    if (!o.conteo.length && !o.borradas.length && !o.recuento.some(function (t) { return t.segunda != null; })) throw new Error('Ese archivo no trae lecturas ni segundos conteos. ¿Es el archivo que enviaste al equipo? Pide a la otra persona que exporte su respaldo después de contar.');
    if (o.negocio.cierre !== est.negocio.cierre) r.avisos.push('El otro archivo es de un inventario al ' + fechaLarga(o.negocio.cierre) + ' y el tuyo es al ' + fechaLarga(est.negocio.cierre) + '. Revisa que sea el mismo inventario.');
    if (!est.productos.length && o.ciego) r.avisos.push('El archivo viene sin stock ni costos (conteo a ciegas): importa la planilla de tu sistema con «Combinar» para ver las diferencias.');
    // Productos: enlaza por clave o por código de barras; agrega solo los que la otra persona contó y tú no tienes
    var mapa = {}, usadas = {}, sinLista = !est.productos.length;
    o.conteo.forEach(function (l) { if (l.clave) usadas[l.clave] = 1; });
    o.recuento.forEach(function (t) { if (t.segunda != null) usadas[t.clave] = 1; });
    o.productos.forEach(function (p) {
      var k = claveProducto(p), mio = buscarClave(est, k) || (p.codigo ? est.productos.filter(function (x) { return x.codigo === p.codigo; })[0] : null);
      if (mio) {
        mapa[k] = claveProducto(mio);
        if (!mio.codigo && p.codigo && mio.sku && !est.productos.some(function (x) { return x.codigo === p.codigo; })) mio.codigo = p.codigo;
      } else if (usadas[k] || sinLista) { est.productos.push(p); mapa[k] = k; if (!sinLista) r.productosNuevos++; }
    });
    var muertas = {}, mias = {};
    est.borradas.forEach(function (u) { muertas[u] = 1; });
    o.borradas.forEach(function (u) { if (!muertas[u]) { muertas[u] = 1; est.borradas.push(u); } });
    var antes = est.conteo.length;
    est.conteo = est.conteo.filter(function (l) { return !muertas[l.uid]; });
    r.quitadas = antes - est.conteo.length;
    est.conteo.forEach(function (l) { mias[l.uid] = l; });
    var gente = {};
    o.ubicaciones.forEach(function (u) { var c = ubicacionCanonica(est, u); if (c && est.ubicaciones.indexOf(c) < 0) est.ubicaciones.push(c); });
    o.conteo.forEach(function (l) {
      if (muertas[l.uid]) { r.omitidas++; return; }
      var m = mias[l.uid];
      if (m) {
        if (l.cantidad !== m.cantidad && String(l.mod || '') > String(m.mod || '')) { m.cantidad = l.cantidad; m.mod = l.mod; r.actualizadas++; } else r.repetidas++;
        return;
      }
      est.seq++;
      var n = Object.assign({}, l, { id: est.seq, clave: mapa[l.clave] || '', ubicacion: ubicacionCanonica(est, l.ubicacion) });
      est.conteo.push(n); mias[n.uid] = n; r.nuevas++; gente[nombreQuien(n)] = 1;
    });
    o.recuento.forEach(function (t) {
      if (t.segunda == null) return;
      var k = mapa[t.clave] || t.clave, ub = ubicacionCanonica(est, t.ubicacion);
      if (!buscarClave(est, k)) return;
      var m = est.recuento.filter(function (x) { return x.clave === k && x.ubicacion === ub; })[0];
      if (!m) { m = { clave: k, ubicacion: ub, primera: null, segunda: null, persona: '', hora: '', decision: null }; est.recuento.push(m); }
      if (m.segunda != null && String(m.hora) >= String(t.hora)) return;
      m.segunda = t.segunda; m.persona = t.persona; m.hora = t.hora; m.decision = null; m.primera = primeraDe(est, k, ub); r.recuentos++;
      gente[t.persona || 'Sin nombre'] = 1;
    });
    reconciliar(est);
    r.personas = Object.keys(gente);
    r.dobles = dobles(est).filter(function (d) { return d.nivel !== 'cuadra' && !d.aceptado; }).length;
    return r;
  }

  // Un mismo producto contado en la misma ubicación por dos personas: puede ser un doble conteo
  function dobles(est) {
    var g = {};
    est.conteo.forEach(function (l) {
      var k = (l.clave || '?' + l.codigo) + '|' + l.ubicacion, x = g[k] || (g[k] = { llave: k, clave: l.clave, codigo: l.codigo, ubicacion: l.ubicacion, total: 0, por: {} });
      var q = quien(l), y = x.por[q] || (x.por[q] = { id: q, nombre: nombreQuien(l), cantidad: 0 });
      y.cantidad = redondo3(y.cantidad + l.cantidad); x.total = redondo3(x.total + l.cantidad);
    });
    var orden = { probable: 0, posible: 1, cuadra: 2 };
    return Object.keys(g).map(function (k) { return g[k]; }).filter(function (x) { return Object.keys(x.por).length > 1; }).map(function (x) {
      var p = x.clave ? buscarClave(est, x.clave) : null, esp = p && p.esperado[x.ubicacion] != null ? p.esperado[x.ubicacion] : null;
      x.personas = Object.keys(x.por).sort().map(function (q) { return x.por[q]; }); delete x.por;
      x.nombre = p ? p.nombre : 'Código ' + x.codigo; x.esperado = esp; x.costo = p ? p.costo : 0;
      var iguales = x.personas.every(function (y) { return y.cantidad === x.personas[0].cantidad; });
      var una = esp != null && x.personas.some(function (y) { return y.cantidad === esp; });
      x.nivel = esp != null && x.total === esp ? 'cuadra' : (iguales || una) ? 'probable' : 'posible';
      x.firma = x.personas.map(function (y) { return y.id + ':' + y.cantidad; }).join(',');
      x.aceptado = est.doblesOk[x.llave] === x.firma;
      return x;
    }).sort(function (a, b) { return (a.aceptado - b.aceptado) || (orden[a.nivel] - orden[b.nivel]) || (b.total * b.costo - a.total * a.costo); });
  }
  // «sumar»: son unidades distintas. O el id de una persona: se conserva solo su conteo.
  function resolverDoble(est, llave, decision) {
    var d = dobles(est).filter(function (x) { return x.llave === llave; })[0];
    if (!d) throw new Error('Ese doble conteo ya no existe.');
    if (decision === 'sumar') { est.doblesOk[llave] = d.firma; return 0; }
    if (!d.personas.some(function (p) { return p.id === decision; })) throw new Error('No encontré el conteo de esa persona.');
    var antes = est.conteo.length;
    est.conteo = est.conteo.filter(function (l) {
      if ((l.clave || '?' + l.codigo) + '|' + l.ubicacion !== llave || quien(l) === decision) return true;
      est.borradas.push(l.uid); return false;
    });
    return antes - est.conteo.length;
  }

  // ---------- Fase 2 · segundo conteo ciego ----------
  function primerConteo(est) {
    var m = {};
    est.conteo.forEach(function (l) { if (!l.clave) return; var x = m[l.clave] || (m[l.clave] = {}); x[l.ubicacion] = redondo3((x[l.ubicacion] || 0) + l.cantidad); });
    return m;
  }
  function primeraDe(est, clave, ub) { var m = primerConteo(est)[clave]; return (m && m[ub]) || 0; }
  function evaluarRecuento(est, t, primeros) {
    var p = buscarClave(est, t.clave), m = (primeros || primerConteo(est))[t.clave] || {}, ahora = m[t.ubicacion] || 0;
    var esp = p && p.esperado[t.ubicacion] != null ? p.esperado[t.ubicacion] : null, r = { primera: ahora, esperado: esp, final: null };
    if (t.segunda == null) r.estado = 'pendiente';
    else if (est.ciego) r.estado = 'anotado';
    else if (t.primera != null && t.primera !== ahora) r.estado = 'cambio';
    else if (t.decision != null) { r.estado = 'decidido'; r.final = t.decision; }
    else if (t.segunda === ahora) { r.estado = 'confirma'; r.final = ahora; }
    else if (esp != null && t.segunda === esp) { r.estado = 'sistema'; r.final = t.segunda; }
    else r.estado = 'discrepa';
    r.mismaPersona = t.segunda != null && !!t.persona && est.conteo.some(function (l) { return l.clave === t.clave && l.ubicacion === t.ubicacion && plegar(l.persona) === plegar(t.persona); });
    return r;
  }
  // Los productos con las diferencias más caras hasta cubrir una parte del valor total (por defecto, 80 %)
  function proponerRecuento(est, op) {
    op = op || {};
    var parte = op.cobertura || 0.8, max = op.max || 25;
    var F = diferencias(est).filas.filter(function (f) { return f.estado === 'falta' || f.estado === 'sobra'; });
    var conValor = F.some(function (f) { return f.valorDif !== 0; }), v = function (f) { return conValor ? Math.abs(f.valorDif) : Math.abs(f.dif); };
    F.sort(function (a, b) { return v(b) - v(a); });
    var total = F.reduce(function (s, f) { return s + v(f); }, 0), ac = 0, sel = [];
    for (var i = 0; i < F.length && sel.length < max && ac < total * parte; i++) { ac += v(F[i]); sel.push(F[i]); }
    return { filas: sel, claves: sel.map(function (f) { return f.clave; }), total: total, cubierto: total ? Math.round(ac / total * 100) : 0, porValor: conValor, diferencias: F.length };
  }
  function crearRecuento(est, claves) {
    var pr = primerConteo(est), n = 0;
    claves.forEach(function (k) {
      var p = buscarClave(est, k); if (!p) return;
      var u = {}; Object.keys(pr[k] || {}).concat(Object.keys(p.esperado)).forEach(function (x) { if (x) u[x] = 1; });
      var ubs = Object.keys(u); if (!ubs.length) ubs = ['Sin ubicación'];
      ubs.forEach(function (ub) {
        if (est.recuento.some(function (t) { return t.clave === k && t.ubicacion === ub; })) return;
        est.recuento.push({ clave: k, ubicacion: ub, primera: (pr[k] || {})[ub] || 0, segunda: null, persona: '', hora: '', decision: null }); n++;
      });
    });
    est.recuento.sort(function (a, b) { return a.ubicacion.localeCompare(b.ubicacion, 'es') || a.clave.localeCompare(b.clave, 'es'); });
    return n;
  }
  function tareaRecuento(est, clave, ub) {
    var t = est.recuento.filter(function (x) { return x.clave === clave && x.ubicacion === ub; })[0];
    if (!t) throw new Error('Ese producto no está en la lista del segundo conteo.');
    return t;
  }
  function anotarRecuento(est, clave, ub, cant, persona, hora) {
    var t = tareaRecuento(est, clave, ub), n = leerNumero(cant);
    if (!isFinite(n) || n < 0) throw new Error('Escribe cuántas unidades hay (0 si no queda ninguna).');
    t.segunda = redondo3(n); t.persona = String(persona || '').trim(); t.hora = hora || new Date().toISOString(); t.decision = null;
    t.primera = est.ciego ? null : primeraDe(est, clave, ub);
    return evaluarRecuento(est, t);
  }
  function decidirRecuento(est, clave, ub, cant) {
    var t = tareaRecuento(est, clave, ub), n = leerNumero(cant);
    if (t.segunda == null) throw new Error('Primero anota el segundo conteo.');
    if (!isFinite(n) || n < 0) throw new Error('La cantidad no es válida.');
    t.decision = redondo3(n); return t;
  }
  function resumenRecuento(est) {
    var pr = primerConteo(est), r = { total: est.recuento.length, pendiente: 0, confirma: 0, sistema: 0, discrepa: 0, cambio: 0, decidido: 0, anotado: 0 };
    est.recuento.forEach(function (t) { r[evaluarRecuento(est, t, pr).estado]++; });
    r.abiertos = r.pendiente + r.discrepa + r.cambio;
    return r;
  }
  // Cantidad que vale por producto y ubicación: el primer conteo, corregido por el segundo cuando ya está resuelto
  function cantidades(est) {
    var pr = primerConteo(est), m = {};
    Object.keys(pr).forEach(function (k) { m[k] = { ub: Object.assign({}, pr[k]), recontado: false }; });
    est.recuento.forEach(function (t) {
      var e = evaluarRecuento(est, t, pr); if (e.final == null) return;
      var x = m[t.clave] || (m[t.clave] = { ub: {}, recontado: false });
      x.ub[t.ubicacion] = e.final; x.recontado = true;
    });
    Object.keys(m).forEach(function (k) { m[k].total = redondo3(Object.keys(m[k].ub).reduce(function (s, u) { return s + m[k].ub[u]; }, 0)); });
    return m;
  }

  // ---------- Fase 2 · del día del conteo al día del cierre ----------
  function sumarDias(iso, d) { var x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); }
  function leerFecha(v) {
    var s = String(v == null ? '' : v).trim().replace(/^'/, ''), m, a, b, c;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/))) { a = +m[1]; b = +m[2]; c = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/))) { c = +m[1]; b = +m[2]; a = +m[3]; if (a < 100) a += 2000; }
    else return '';
    var d = new Date(Date.UTC(a, b - 1, c));
    return d.getUTCMonth() === b - 1 && d.getUTCDate() === c ? d.toISOString().slice(0, 10) : '';
  }
  // Si no se indicó el día del conteo, es el de la última lectura (en la hora local del equipo)
  function diaLecturas(est) {
    var u = est.conteo.reduce(function (m, l) { return l.hora > m ? l.hora : m; }, ''), d = new Date(u);
    return u && !isNaN(d) ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';
  }
  // Contar «antes de abrir» equivale a contar al terminar el día anterior
  function ventana(est) {
    var n = est.negocio, f = esISO(n.fechaConteo) ? n.fechaConteo : diaLecturas(est) || n.cierre, ef = n.momento === 'inicio' ? sumarDias(f, -1) : f;
    var s = ef > n.cierre ? 'despues' : ef < n.cierre ? 'antes' : 'mismo';
    return { conteo: f, efectiva: ef, sentido: s, desde: s === 'antes' ? sumarDias(ef, 1) : sumarDias(n.cierre, 1), hasta: s === 'antes' ? n.cierre : ef };
  }
  function enVentana(v, fecha) { return v.sentido !== 'mismo' && fecha >= v.desde && fecha <= v.hasta; }
  function normalizarMov(est, o) {
    var c = normalizarCodigo(o.codigo), p = c ? resolver(est, c) : null, cant = leerNumero(o.cantidad), f = leerFecha(o.fecha);
    if (!p && o.clave) p = buscarClave(est, o.clave);
    if (!f) throw new Error('la fecha «' + String(o.fecha == null ? '' : o.fecha) + '» no se entiende (usa día-mes-año).');
    if (!isFinite(cant) || cant <= 0) throw new Error('la cantidad debe ser mayor que cero.');
    if (o.tipo !== 'entrada' && o.tipo !== 'salida') throw new Error('indica si es entrada o salida.');
    if (!p && !c) throw new Error('falta el código o SKU del producto.');
    return { uid: o.uid || nuevoUid(), clave: p ? claveProducto(p) : '', codigo: c || (p ? p.sku || p.codigo : ''), fecha: f, tipo: o.tipo, cantidad: cant, doc: String(o.doc == null ? '' : o.doc).trim(), origen: o.origen === 'archivo' ? 'archivo' : 'mano' };
  }
  function agregarMovimiento(est, o) {
    var m; try { m = normalizarMov(est, o); } catch (e) { throw new Error('No se agregó: ' + e.message); }
    if (!m.clave) throw new Error('No encontré el producto «' + m.codigo + '» en tu lista.');
    est.movimientos.push(m); return m;
  }
  function tipoMov(v) {
    var s = plegar(v);
    if (/^(entrada|ingreso|compra|recepcion|e$|in$|\+)/.test(s)) return 'entrada';
    if (/^(salida|egreso|venta|despacho|s$|out$|-)/.test(s)) return 'salida';
    return '';
  }
  function importarMovimientos(est, texto, tipoFijo) {
    var F = leerCSV(texto), r = { formato: 'planilla', agregados: 0, repetidos: 0, dentro: 0, fuera: 0, sinProducto: [], avisos: [] }, lista = [];
    if (F.length < 2) throw new Error('El archivo no tiene movimientos (se necesita una fila de encabezados y al menos un movimiento).');
    var cp = F[0].map(plegar), errores = [];
    var poner = function (o, fila) { try { lista.push(normalizarMov(est, Object.assign(o, { origen: 'archivo' }))); } catch (e) { errores.push('Fila ' + fila + ': ' + e.message); } };
    if (cp.indexOf('lineitem quantity') >= 0 && cp.indexOf('created at') >= 0) {
      r.formato = 'shopify-pedidos';
      var c = function (n) { return cp.indexOf(n); }, ped = {}, sinEnviar = 0, anulados = {}, devueltos = {};
      F.slice(1).forEach(function (f, i) {
        var g = function (n) { return c(n) >= 0 ? String(f[c(n)] || '').trim() : ''; }, nom = g('name'), p = ped[nom] || (ped[nom] = { fecha: '', nula: false });
        if (g('fulfilled at') || g('created at')) p.fecha = p.fecha || g('fulfilled at') || g('created at');
        if (g('cancelled at')) p.nula = true;
        if (leerNumero(g('refunded amount')) > 0) devueltos[nom] = 1;
        if (p.nula) { anulados[nom] = 1; return; }
        if (!g('lineitem quantity')) return;
        if (g('lineitem fulfillment status') !== 'fulfilled') { sinEnviar++; return; }
        poner({ codigo: g('lineitem sku'), fecha: p.fecha, tipo: 'salida', cantidad: g('lineitem quantity'), doc: nom }, i + 2);
      });
      if (sinEnviar) r.avisos.push(sinEnviar + ' línea(s) sin despachar no se restan: esa mercadería todavía estaba en tu bodega.');
      if (Object.keys(anulados).length) r.avisos.push('Pedidos anulados que se omiten: ' + Object.keys(anulados).join(', ') + '.');
      if (Object.keys(devueltos).length) r.avisos.push('Pedidos con reembolso: ' + Object.keys(devueltos).join(', ') + '. Si la mercadería volvió a tu bodega en esos días, agrégala a mano como entrada.');
    } else {
      var us = [], ix = {};
      ['fecha', 'codigo', 'sku', 'tipoMov', 'entrada', 'salida', 'cantidadMov', 'documento'].forEach(function (k) { ix[k] = columna(F[0], k, us); if (ix[k] >= 0) us.push(ix[k]); });
      if (ix.fecha < 0) throw new Error('No encontré la columna de fecha del movimiento.');
      if (ix.codigo < 0 && ix.sku < 0) throw new Error('No encontré la columna de código o SKU.');
      var dos = ix.entrada >= 0 || ix.salida >= 0;
      if (!dos && ix.cantidadMov < 0) throw new Error('No encontré la columna de cantidad (o las columnas «Entrada» y «Salida»).');
      var hayNeg = !dos && F.slice(1).some(function (f) { return leerNumero(f[ix.cantidadMov]) < 0; });
      if (!dos && ix.tipoMov < 0 && !hayNeg && !tipoFijo) throw new Error('No sé si son entradas o salidas: elige «Compras (entradas)» o «Ventas (salidas)» arriba, o agrega una columna «Tipo».');
      F.slice(1).forEach(function (f, i) {
        var g = function (k) { return ix[k] >= 0 ? f[ix[k]] : ''; }, base = function (t, n) { return { codigo: normalizarCodigo(g('codigo')) || g('sku'), fecha: g('fecha'), tipo: t, cantidad: n, doc: g('documento') }; };
        if (dos) {
          var e = leerNumero(g('entrada')), s = leerNumero(g('salida'));
          if (e > 0) poner(base('entrada', e), i + 2);
          if (s > 0) poner(base('salida', s), i + 2);
          return;
        }
        var n = leerNumero(g('cantidadMov')), t = ix.tipoMov >= 0 ? tipoMov(g('tipoMov')) : hayNeg ? (n < 0 ? 'salida' : 'entrada') : tipoFijo;
        poner(base(t, isFinite(n) ? Math.abs(n) : ''), i + 2);
      });
    }
    // Reimportar el mismo archivo, o uno que se cruza con otro, no duplica: se comparan fecha, producto, tipo, cantidad y documento
    var firma = function (m) { return [m.fecha, m.clave || m.codigo, m.tipo, m.cantidad, m.doc].join('|'); }, ya = {}, v = ventana(est), sin = {};
    est.movimientos.forEach(function (m) { if (m.origen === 'archivo') ya[firma(m)] = (ya[firma(m)] || 0) + 1; });
    lista.forEach(function (m) {
      var k = firma(m); if (ya[k] > 0) { ya[k]--; r.repetidos++; return; }
      est.movimientos.push(m); r.agregados++;
      if (enVentana(v, m.fecha)) { r.dentro++; if (!m.clave) sin[m.codigo] = 1; } else r.fuera++;
    });
    r.sinProducto = Object.keys(sin);
    if (r.repetidos) r.avisos.push(r.repetidos + ' movimiento(s) ya estaban importados y no se sumaron otra vez.');
    if (r.sinProducto.length) r.avisos.push('Códigos que no están en tu lista: ' + r.sinProducto.slice(0, 8).join(', ') + '. No se aplican hasta que agregues el producto.');
    if (errores.length) r.avisos.push(errores.length + ' fila(s) con problemas:\n' + errores.slice(0, 5).join('\n'));
    if (!lista.length && errores.length) throw new Error(r.avisos.join('\n'));
    return r;
  }

  // ---------- Fase 2 · mermas ----------
  // «faltante»: explica unidades que ya no están. «contado»: están en la bodega, pero no se pueden vender.
  var MOTIVOS = {
    vencido: { txt: 'Vencido', donde: 'contado' }, danado: { txt: 'Dañado', donde: 'contado' }, obsoleto: { txt: 'Obsoleto, sin venta', donde: 'contado' },
    robo: { txt: 'Robo o hurto', donde: 'faltante' }, uso: { txt: 'Uso interno o muestra', donde: 'faltante' }, donado: { txt: 'Donado', donde: 'faltante' }, botado: { txt: 'Botado o destruido', donde: 'faltante' }, error: { txt: 'Error de registro', donde: 'faltante' }, otro: { txt: 'Otro motivo', donde: 'faltante' }
  };
  function mermaPor(est) {
    var m = {};
    est.mermas.forEach(function (x) { var y = m[x.clave] || (m[x.clave] = { faltante: 0, contado: 0 }); y[x.donde] = redondo3(y[x.donde] + x.cantidad); });
    return m;
  }
  function agregarMerma(est, o) {
    var f = diferencias(est).filas.filter(function (x) { return x.clave === o.clave; })[0], n = leerNumero(o.cantidad), mo = MOTIVOS[o.motivo];
    if (!f) throw new Error('Elige el producto.');
    if (!mo) throw new Error('Elige el motivo.');
    if (!isFinite(n) || n <= 0) throw new Error('Escribe cuántas unidades.');
    var donde = o.donde === 'contado' || o.donde === 'faltante' ? o.donde : mo.donde, ya = (mermaPor(est)[o.clave] || {})[donde] || 0;
    var tope = redondo3((donde === 'contado' ? f.contado : f.estado === 'falta' ? -f.dif : 0) - ya);
    if (n > tope) throw new Error(donde === 'contado' ? 'Solo hay ' + cantidad(Math.max(0, tope)) + ' unidad(es) contadas de ese producto sin merma anotada.' : tope > 0 ? 'A ese producto le faltan ' + cantidad(tope) + ' unidad(es) por explicar: no puedes anotar más.' : 'A ese producto no le faltan unidades por explicar. Si la mercadería dañada está en la bodega, elige «Está en la bodega».');
    var m = { uid: nuevoUid(), clave: o.clave, cantidad: redondo3(n), motivo: o.motivo, donde: donde, respaldo: String(o.respaldo || '').trim() };
    est.mermas.push(m); return m;
  }

  // ---------- Fase 2 · saldo y valor al cierre ----------
  function cierre(est) {
    var n = est.negocio, cod = n.pais, v = ventana(est), mov = {}, me = mermaPor(est), d = diferencias(est);
    var r = { ventana: v, filas: [], valorCosto: 0, bajaPrecio: 0, bajaMerma: 0, valorFinal: 0, entradas: 0, salidas: 0, negativos: [], sinPrecio: 0, pendientes: d.n.pendiente, sinProducto: 0, faltanteExplicado: 0, faltanteSinExplicar: 0, exceso: [], recuentoAbierto: resumenRecuento(est).abiertos };
    est.movimientos.forEach(function (m) {
      if (!enVentana(v, m.fecha)) return;
      if (!m.clave) { r.sinProducto++; return; }
      var x = mov[m.clave] || (mov[m.clave] = { entrada: 0, salida: 0 }); x[m.tipo] = redondo3(x[m.tipo] + m.cantidad);
    });
    r.sinConteoConMov = 0;
    d.filas.forEach(function (f) {
      var x = mov[f.clave] || { entrada: 0, salida: 0 }, w = me[f.clave] || { faltante: 0, contado: 0 }, p = buscarClave(est, f.clave);
      if (f.estado === 'pendiente') { if (x.entrada || x.salida) r.sinConteoConMov++; return; }
      var s = v.sentido === 'antes' ? 1 : -1, saldo = redondo3(f.contado + s * x.entrada - s * x.salida);
      var falta = f.estado === 'falta' ? -f.dif : 0, exp = Math.min(falta, w.faltante);
      r.faltanteExplicado += redondear(exp * f.costo, cod); r.faltanteSinExplicar += redondear((falta - exp) * f.costo, cod);
      if (w.faltante > falta || w.contado > f.contado) r.exceso.push(f.nombre);
      var base = Math.max(0, saldo), malos = Math.min(base, w.contado), vnr = null;
      if (p.precio > 0) vnr = (n.precioConIva ? p.precio / (1 + n.iva / 100) : p.precio) * (1 - n.gastoVenta / 100);
      else r.sinPrecio++;
      var unit = vnr != null && vnr < f.costo ? vnr : f.costo;
      var vc = redondear(base * f.costo, cod), bm = redondear(malos * f.costo, cod), bp = redondear((base - malos) * (f.costo - unit), cod);
      var y = { clave: f.clave, sku: f.sku, codigo: f.codigo, nombre: f.nombre, unidad: f.unidad, contado: f.contado, entradas: x.entrada, salidas: x.salida, saldo: saldo, sinVenta: malos, costo: f.costo, vnr: vnr == null ? null : redondear(vnr, cod), valorCosto: vc, bajaMerma: bm, bajaPrecio: bp, valorFinal: redondear(vc - bm - bp, cod) };
      if (saldo < 0) r.negativos.push(f.nombre);
      r.filas.push(y); r.valorCosto += vc; r.bajaMerma += bm; r.bajaPrecio += bp; r.valorFinal += y.valorFinal; r.entradas += x.entrada; r.salidas += x.salida;
    });
    ['valorCosto', 'bajaMerma', 'bajaPrecio', 'valorFinal', 'faltanteExplicado', 'faltanteSinExplicar'].forEach(function (k) { r[k] = redondear(r[k], cod); });
    r.filas.sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    return r;
  }
  function exportarCierre(est) {
    var c = cierre(est), num = function (x) { return x == null ? '' : String(x).replace('.', ','); };
    var filas = [['SKU', 'Código de barras', 'Producto', 'Unidad', 'Contado el ' + c.ventana.conteo, 'Entradas entre fechas', 'Salidas entre fechas', 'Saldo al ' + est.negocio.cierre, 'Unidades sin venta posible', 'Costo unitario', 'Valor neto realizable unitario', 'Valor al costo', 'Rebaja por unidades sin venta', 'Rebaja a valor neto realizable', 'Valor con rebajas']];
    c.filas.forEach(function (f) { filas.push([f.sku, f.codigo ? "'" + f.codigo : '', f.nombre, f.unidad, num(f.contado), num(f.entradas), num(f.salidas), num(f.saldo), num(f.sinVenta), num(redondear(f.costo, est.negocio.pais)), num(f.vnr), num(f.valorCosto), num(f.bajaMerma), num(f.bajaPrecio), num(f.valorFinal)]); });
    filas.push(['', '', 'TOTAL', '', '', '', '', '', '', '', '', num(c.valorCosto), num(c.bajaMerma), num(c.bajaPrecio), num(c.valorFinal)]);
    return aCSV(filas);
  }
  function exportarMermas(est) {
    return aCSV([['SKU', 'Producto', 'Unidades', 'Motivo', 'Dónde está', 'Costo unitario', 'Valor al costo', 'Respaldo']].concat(est.mermas.map(function (m) {
      var p = buscarClave(est, m.clave) || { sku: '', nombre: m.clave, costo: 0 };
      return [p.sku, p.nombre, String(m.cantidad).replace('.', ','), MOTIVOS[m.motivo].txt, m.donde === 'contado' ? 'En la bodega, sin venta posible' : 'Ya no está', String(redondear(p.costo, est.negocio.pais)).replace('.', ','), String(redondear(m.cantidad * p.costo, est.negocio.pais)).replace('.', ','), m.respaldo];
    })));
  }
  // Anexo del acta: conciliación al cierre, segundo conteo y mermas
  function htmlAnexo(est) {
    var c = cierre(est), v = c.ventana, h = htmlSeguro, cod = est.negocio.pais, D = function (x) { return dinero(x, cod); }, t = '';
    var th = function (a) { return '<thead><tr>' + a.map(function (x, i) { return '<th' + (i ? ' class="num"' : '') + '>' + x + '</th>'; }).join('') + '</tr></thead>'; };
    if (v.sentido !== 'mismo' || c.bajaMerma || c.bajaPrecio) {
      t += '<h3>Saldo y valor al ' + h(fechaLarga(est.negocio.cierre)) + '</h3><p>' + (v.sentido === 'mismo' ? 'El conteo corresponde al día del cierre.' : 'Conteo hecho el ' + h(fechaLarga(v.conteo)) + (est.negocio.momento === 'inicio' ? ', antes de abrir' : ', al terminar el día') + '. Saldo al cierre = contado ' + (v.sentido === 'despues' ? '− entradas + salidas' : '+ entradas − salidas') + ' entre el ' + h(fechaLarga(v.desde)) + ' y el ' + h(fechaLarga(v.hasta)) + '.') + (est.negocio.corteEntrada || est.negocio.corteSalida ? ' Último documento antes de contar: entrada ' + h(est.negocio.corteEntrada || '—') + ', salida ' + h(est.negocio.corteSalida || '—') + '.' : '') + '</p>' +
        '<div class="tabla"><table>' + th(['Producto', 'Contado', 'Entradas', 'Salidas', 'Saldo', 'Valor al costo', 'Rebajas', 'Valor con rebajas']) + '<tbody>' +
        c.filas.map(function (f) { return '<tr><td>' + h(f.nombre) + '</td>' + [cantidad(f.contado), cantidad(f.entradas), cantidad(f.salidas), cantidad(f.saldo), D(f.valorCosto), D(-(f.bajaMerma + f.bajaPrecio)), D(f.valorFinal)].map(function (x) { return '<td class="num">' + x + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="5">Total</th><td class="num">' + D(c.valorCosto) + '</td><td class="num">' + D(-(c.bajaMerma + c.bajaPrecio)) + '</td><td class="num">' + D(c.valorFinal) + '</td></tr></tfoot></table></div>' +
        (c.negativos.length ? '<p class="err">Saldo negativo en: ' + c.negativos.map(h).join(', ') + '. Falta un movimiento o hay uno de más; se valorizó en cero.</p>' : '') +
        (cod === 'CL' && (c.bajaMerma || c.bajaPrecio) ? '<p class="sub">Las rebajas son contables. El valor al costo se muestra aparte para la declaración de renta.</p>' : '');
    }
    if (est.recuento.length) {
      var pr = primerConteo(est), N = { pendiente: 'Pendiente', confirma: 'Confirma el primero', sistema: 'Coincide con el sistema', discrepa: 'Discrepa, sin resolver', cambio: 'Cambió el primer conteo', decidido: 'Resuelto por el responsable', anotado: 'Anotado' };
      t += '<h3>Segundo conteo</h3><div class="tabla"><table><thead><tr><th>Producto</th><th>Ubicación</th><th class="num">Primero</th><th class="num">Segundo</th><th class="num">Vale</th><th>Resultado</th><th>Quién</th></tr></thead><tbody>' +
        est.recuento.map(function (x) { var e = evaluarRecuento(est, x, pr), p = buscarClave(est, x.clave); return '<tr><td>' + h(p ? p.nombre : x.clave) + '</td><td>' + h(x.ubicacion) + '</td><td class="num">' + cantidad(e.primera) + '</td><td class="num">' + (x.segunda == null ? '—' : cantidad(x.segunda)) + '</td><td class="num">' + cantidad(e.final == null ? e.primera : e.final) + '</td><td>' + N[e.estado] + (e.mismaPersona ? ' (misma persona)' : '') + '</td><td>' + h(x.persona || '—') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    if (est.mermas.length) {
      t += '<h3>Mermas y unidades sin venta posible</h3><div class="tabla"><table><thead><tr><th>Producto</th><th class="num">Unidades</th><th>Motivo</th><th>Dónde está</th><th class="num">Valor al costo</th><th>Respaldo</th></tr></thead><tbody>' +
        est.mermas.map(function (m) { var p = buscarClave(est, m.clave) || { nombre: m.clave, costo: 0 }; return '<tr><td>' + h(p.nombre) + '</td><td class="num">' + cantidad(m.cantidad) + '</td><td>' + MOTIVOS[m.motivo].txt + '</td><td>' + (m.donde === 'contado' ? 'En la bodega' : 'Ya no está') + '</td><td class="num">' + D(m.cantidad * p.costo) + '</td><td>' + h(m.respaldo || 'sin respaldo') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<p>Faltante explicado: <b>' + D(c.faltanteExplicado) + '</b> · Faltante sin explicar: <b>' + D(c.faltanteSinExplicar) + '</b></p>';
    }
    return t;
  }

  // ---------- Ejemplos ----------
  function ejemploProductos() {
    // Ferretería de barrio: códigos EAN-13 de prueba con dígito verificador válido (prefijo 200, de uso interno)
    var base = [
      ['TOR-6X1', 'Tornillo madera 6 x 1" (caja 100)', 'caja', 2390, { 'Bodega': 40, 'Sala de ventas': 12 }, 4290],
      ['TAR-8', 'Tarugo plástico 8 mm (bolsa 50)', 'bolsa', 990, { 'Bodega': 60, 'Sala de ventas': 20 }, 1790],
      ['SIL-TR', 'Silicona transparente 280 ml', 'un', 2150, { 'Bodega': 24, 'Sala de ventas': 9 }, 3990],
      ['CIN-AIS', 'Cinta aisladora 10 m', 'un', 450, { 'Sala de ventas': 48 }, 990],
      ['AMP-LED9', 'Ampolleta LED 9 W', 'un', 1290, { 'Bodega': 30, 'Sala de ventas': 15 }, 2490],
      ['ALA-ROJ', 'Alargador 3 tomas 3 m', 'un', 4390, { 'Bodega': 10, 'Sala de ventas': 4 }, 4990],
      ['PIN-LAT-G', 'Pintura látex blanco 1 gal', 'un', 9900, { 'Bodega': 18, 'Sala de ventas': 6 }, 16990],
      ['BRO-2', 'Brocha 2"', 'un', 1100, { 'Sala de ventas': 25 }, 1990],
      ['GUA-NIT', 'Guante nitrilo par', 'par', 790, { 'Bodega': 50 }, 1490],
      ['CAN-PVC', 'Candado bronce 40 mm', 'un', 3490, { 'Sala de ventas': 8 }, 5990],
      ['HUI-1', 'Huincha de medir 5 m', 'un', 2490, { 'Sala de ventas': 11 }, 4490],
      ['ADH-INS', 'Adhesivo instantáneo 3 g', 'un', 590, { 'Sala de ventas': 36 }, 1190]
    ];
    return base.map(function (b, i) {
      return { sku: b[0], codigo: completarEAN13('200000' + String(1001 + i * 7).padStart(6, '0')), nombre: b[1], unidad: b[2], costo: b[3], precio: b[5], esperado: b[4] };
    });
  }
  function ejemplo(hoy) {
    var e = estadoVacio(hoy);
    e.negocio.nombre = 'Ferretería de ejemplo';
    e.negocio.responsable = 'Encargada de bodega';
    e.productos = ejemploProductos().map(normalizarProducto);
    e.ubicaciones = ['Bodega', 'Sala de ventas'];
    var P = e.productos, cod = function (i) { return P[i].codigo; }, dia2 = sumarDias(e.negocio.cierre, 2), h0 = Date.parse(dia2 + 'T18:00:00Z');
    e.negocio.fechaConteo = dia2;
    var lect = [
      ['Bodega', 'Ana', cod(0), 38], ['Bodega', 'Ana', cod(1), 60], ['Bodega', 'Ana', cod(2), 24], ['Bodega', 'Ana', cod(4), 26],
      ['Bodega', 'Ana', cod(5), 10], ['Bodega', 'Ana', cod(6), 17], ['Bodega', 'Ana', cod(8), 54], ['Bodega', 'Ana', completarEAN13('200000999999'), 6],
      ['Sala de ventas', 'Luis', cod(0), 12], ['Sala de ventas', 'Luis', cod(1), 19], ['Sala de ventas', 'Luis', cod(2), 9], ['Sala de ventas', 'Luis', cod(3), 41],
      ['Sala de ventas', 'Luis', cod(4), 15], ['Sala de ventas', 'Luis', cod(5), 3], ['Sala de ventas', 'Luis', cod(6), 6], ['Sala de ventas', 'Luis', cod(7), 25]
    ];
    lect.forEach(function (l, i) { registrar(e, { ubicacion: l[0], persona: l[1], codigo: l[2], cantidad: l[3], hora: new Date(h0 + i * 95000).toISOString() }); });
    // Se contó el 2 de enero: dos ventas y una compra ocurrieron después del cierre
    [['TOR-6X1', 'salida', 5, 'Boleta 1041'], ['AMP-LED9', 'salida', 3, 'Boleta 1042'], ['CIN-AIS', 'entrada', 24, 'Factura 882']].forEach(function (m) { agregarMovimiento(e, { codigo: m[0], fecha: dia2, tipo: m[1], cantidad: m[2], doc: m[3] }); });
    agregarMerma(e, { clave: 'pin-lat-g', cantidad: 2, motivo: 'danado', respaldo: 'Fotos del 2 de enero' });
    agregarMerma(e, { clave: 'amp-led9', cantidad: 2, motivo: 'botado', respaldo: 'Quebradas en la descarga' });
    return e;
  }
  // El respaldo de una segunda persona: completa lo que faltaba, pero también contó dos productos que ya estaban contados
  function ejemploTelefono(est, hoy) {
    var e = leerRespaldo(respaldoEquipo(est, { ciego: true }, hoy)), h0 = Date.parse(ventana(est).conteo + 'T18:30:00Z');
    [['Sala de ventas', 'CAN-PVC', 7], ['Sala de ventas', 'HUI-1', 11], ['Sala de ventas', 'ADH-INS', 35], ['Bodega', 'SIL-TR', 24], ['Bodega', 'GUA-NIT', 50]].forEach(function (l, i) {
      registrar(e, { ubicacion: l[0], persona: 'Carla', codigo: l[1], cantidad: l[2], hora: new Date(h0 + i * 80000).toISOString(), uid: 'ejemplo-carla-' + i, disp: 'CARL' });
    });
    return respaldo(e, hoy);
  }
  function ejemploMovimientos(est) {
    var v = ventana(est), f = v.sentido === 'mismo' ? est.negocio.cierre : v.hasta;
    return aCSV([['Fecha', 'SKU', 'Tipo', 'Cantidad', 'Documento'], [f, 'TAR-8', 'Venta', 4, 'Boleta 1043'], [f, 'SIL-TR', 'Compra', 12, 'Factura 883'], [sumarDias(f, 5), 'BRO-2', 'Venta', 2, 'Boleta 1060']]);
  }
  function ejemploCSV() {
    var filas = [['Código de barras', 'SKU', 'Descripción', 'Unidad', 'Costo unitario', 'Precio venta', 'Stock', 'Bodega']];
    ejemploProductos().forEach(function (p) { Object.keys(p.esperado).forEach(function (u) { filas.push(["'" + p.codigo, p.sku, p.nombre, p.unidad, p.costo, p.precio, p.esperado[u], u]); }); });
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
    htmlActa: htmlActa, htmlAnexo: htmlAnexo, MOTIVOS: MOTIVOS, nuevoUid: nuevoUid, respaldoEquipo: respaldoEquipo, fusionar: fusionar, dobles: dobles, resolverDoble: resolverDoble,
    proponerRecuento: proponerRecuento, crearRecuento: crearRecuento, anotarRecuento: anotarRecuento, decidirRecuento: decidirRecuento, evaluarRecuento: evaluarRecuento, resumenRecuento: resumenRecuento, cantidades: cantidades,
    leerFecha: leerFecha, ventana: ventana, enVentana: enVentana, agregarMovimiento: agregarMovimiento, importarMovimientos: importarMovimientos, agregarMerma: agregarMerma, cierre: cierre, exportarCierre: exportarCierre, exportarMermas: exportarMermas,
    ejemploTelefono: ejemploTelefono, ejemploMovimientos: ejemploMovimientos, ejemplo: ejemplo, ejemploProductos: ejemploProductos, ejemploCSV: ejemploCSV, ejemploShopify: ejemploShopify
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  raiz.ConteoAlCierre = API;
})(typeof self !== 'undefined' ? self : this);
