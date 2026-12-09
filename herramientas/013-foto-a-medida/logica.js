/* Foto a Medida · lógica (sin interfaz). Plataforma 013 del Laboratorio Pymes.
   Revisa las fotos del catálogo de una tienda contra el mínimo de 500 × 500 px que Google Merchant Center
   exige desde el 31-01-2027 y deja las fotos listas en el propio equipo.
   Funciona en el navegador (window.FotoAMedida) y en Node (module.exports). */
(function (raiz) {
  'use strict';

  // ---------- Reglas (Google Merchant Center, consultadas el 07-12-2026) ----------
  var REGLAS = {
    minimo: 500,            // px por lado, desde el 31-01-2027, image_link y additional_image_link
    recomendado: 1500,      // px por lado, «1500 × 1500 píxeles o más»
    maxMegapixeles: 64,
    maxBytes: 16 * 1024 * 1024,
    maxAdicionales: 10,
    maxLargoUrl: 2000,
    ocupacionMin: 0.75,     // el producto ocupa «al menos el 75 %, pero sin superar el 90 %»
    ocupacionMax: 0.90,
    fechaExigencia: '2027-01-31',
    formatos: ['jpg', 'jpeg', 'webp', 'png', 'gif', 'bmp', 'tif', 'tiff']
  };
  var FUENTES = {
    exigencia: 'https://support.google.com/merchants/answer/16989427?hl=es',
    imagen: 'https://support.google.com/merchants/answer/6324350?hl=es',
    adicionales: 'https://support.google.com/merchants/answer/6324370?hl=es'
  };

  // ---------- Texto ----------
  function plegar(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function htmlSeguro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function numero(n) { return Number(n || 0).toLocaleString('es-CL'); }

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

  // ---------- Columnas del catálogo ----------
  // Nombres oficiales: Merchant/Meta (id, title, image_link, additional_image_link), Shopify («URL handle»,
  // «Product image URL», «Variant image URL»; plantillas antiguas «Handle», «Image Src», «Variant Image»)
  // y WooCommerce («Images», varias URL separadas por coma).
  var COLS = {
    id: ['id', 'url handle', 'handle', 'sku', 'item id', 'id producto', 'codigo', 'código', 'offer id', 'retailer id'],
    titulo: ['title', 'titulo', 'título', 'name', 'nombre', 'product name', 'nombre producto', 'producto'],
    imagen: ['image_link', 'image link', 'product image url', 'image src', 'imagen', 'imagen principal', 'image', 'image url', 'foto', 'url imagen', 'url de imagen'],
    adicionales: ['additional_image_link', 'additional image link', 'additional image links', 'images', 'imagenes', 'imágenes', 'imagenes adicionales', 'fotos'],
    variante: ['variant image url', 'variant image', 'imagen de variante'],
    posicion: ['image position', 'posicion de imagen']
  };
  function detectarColumnas(encabezado) {
    var enc = (encabezado || []).map(plegar), r = { id: -1, titulo: -1, imagen: -1, adicionales: -1, variante: -1, posicion: -1 };
    Object.keys(COLS).forEach(function (k) {
      var lista = COLS[k].map(plegar);
      for (var j = 0; j < lista.length && r[k] < 0; j++) {
        var i = enc.indexOf(lista[j]);
        if (i >= 0 && Object.keys(r).every(function (o) { return r[o] !== i; })) r[k] = i;
      }
    });
    // Último recurso: cualquier columna que diga imagen/image/foto
    if (r.imagen < 0 && r.adicionales < 0) {
      enc.forEach(function (e, i) { if (r.imagen < 0 && /(image|imagen|foto)/.test(e) && Object.keys(r).every(function (o) { return r[o] !== i; })) r.imagen = i; });
    }
    var plataforma = 'otro';
    if (enc.indexOf('image_link') >= 0 || enc.indexOf('additional_image_link') >= 0) plataforma = 'merchant';
    else if (enc.indexOf('url handle') >= 0 || enc.indexOf('handle') >= 0 || enc.indexOf('product image url') >= 0 || enc.indexOf('image src') >= 0) plataforma = 'shopify';
    else if (enc.indexOf('images') >= 0 && (enc.indexOf('name') >= 0 || enc.indexOf('sku') >= 0)) plataforma = 'woocommerce';
    r.plataforma = plataforma;
    return r;
  }
  var PLATAFORMAS = { merchant: 'Google Merchant Center o Meta (feed)', shopify: 'Shopify (exportación de productos)', woocommerce: 'WooCommerce (exportación de productos)', otro: 'Planilla propia' };

  function partirUrls(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return [];
    // Separador: coma o salto de línea seguido de una URL (las comas dentro de una URL se conservan)
    return s.split(/\s*[,|\n]\s*(?=(?:https?:)?\/\/|\.{0,2}\/|[a-z0-9.-]+\.[a-z]{2,}\/)/i).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function productosDesdeTabla(filas, cols) {
    if (!filas || filas.length < 2) return [];
    var c = cols || detectarColumnas(filas[0]);
    var porClave = {}, lista = [];
    function celda(f, i) { return i >= 0 ? String(f[i] == null ? '' : f[i]).trim() : ''; }
    for (var n = 1; n < filas.length; n++) {
      var f = filas[n];
      var id = celda(f, c.id), titulo = celda(f, c.titulo);
      var clave = id || titulo || ('fila ' + (n + 1));
      var p = porClave[clave];
      if (!p) { p = { id: id || ('fila-' + (n + 1)), titulo: titulo, fila: n + 1, imagenes: [] }; porClave[clave] = p; lista.push(p); }
      if (!p.titulo && titulo) p.titulo = titulo;
      var principal = celda(f, c.imagen), adic = partirUrls(celda(f, c.adicionales)), vari = celda(f, c.variante);
      var pos = c.posicion >= 0 ? parseInt(celda(f, c.posicion), 10) : NaN;
      // En Shopify cada fila trae una imagen y su posición: la 1 es la principal
      if (c.plataforma === 'shopify' && principal) {
        agregar(p, principal, (pos === 1 || (isNaN(pos) && !p.imagenes.some(function (x) { return x.rol === 'principal'; }))) ? 'principal' : 'adicional');
      } else if (principal) agregar(p, principal, p.imagenes.some(function (x) { return x.rol === 'principal'; }) ? 'adicional' : 'principal');
      // WooCommerce: la primera de «Images» es la destacada
      adic.forEach(function (u, k) {
        var rol = (c.imagen < 0 && k === 0 && !p.imagenes.some(function (x) { return x.rol === 'principal'; })) ? 'principal' : 'adicional';
        agregar(p, u, rol);
      });
      if (vari) agregar(p, vari, 'variante');
    }
    return lista;
  }
  function agregar(p, url, rol) {
    var ya = p.imagenes.filter(function (x) { return x.url === url; })[0];
    if (ya) { ya.repetida = (ya.repetida || 0) + 1; return; }
    p.imagenes.push({ url: url, rol: rol });
  }

  // ---------- Revisión de la dirección (sin descargar) ----------
  function extension(url) {
    var limpio = String(url || '').split(/[?#]/)[0], m = /\.([a-z0-9]{2,5})$/i.exec(limpio);
    return m ? m[1].toLowerCase() : '';
  }
  function revisarUrl(url) {
    var u = String(url || ''), p = [];
    if (!u.trim()) return ['vacia'];
    if (!/^https?:\/\//i.test(u)) p.push('sin-protocolo');
    else if (/^http:\/\//i.test(u)) p.push('http');
    if (/\s/.test(u)) p.push('espacios');
    if (/[^\x21-\x7e]/.test(u.replace(/\s/g, ''))) p.push('no-ascii');
    if (u.length > REGLAS.maxLargoUrl) p.push('larga');
    var ext = extension(u);
    if (ext && REGLAS.formatos.indexOf(ext) < 0 && ['php', 'aspx', 'html', 'htm'].indexOf(ext) < 0) p.push('formato');
    return p;
  }
  var AVISOS_URL = {
    vacia: 'La celda de la imagen está vacía.',
    'sin-protocolo': 'La dirección no empieza con http:// o https://: Google no la acepta así.',
    http: 'La dirección usa http://. Google la acepta, pero conviene https://; este navegador puede no abrirla.',
    espacios: 'La dirección tiene espacios: hay que codificarlos (%20).',
    'no-ascii': 'La dirección tiene tildes, eñes u otros caracteres sin codificar.',
    larga: 'La dirección pasa de 2.000 caracteres.',
    formato: 'La extensión no es de un formato que Google acepte (JPEG, WebP, PNG, GIF, BMP o TIFF).',
    'demasiadas-adicionales': 'Tiene más de 10 imágenes adicionales: Google usa solo 10.',
    repetida: 'La misma imagen aparece más de una vez en el producto.'
  };

  // ---------- Clasificación por tamaño ----------
  var ESTADOS = {
    error: { nombre: 'No se pudo abrir', orden: 0, clase: 'pend' },
    oculta: { nombre: 'Se ocultará', orden: 1, clase: 'pend' },
    excede: { nombre: 'Demasiado grande', orden: 2, clase: 'revisar' },
    justa: { nombre: 'Pasa justo', orden: 3, clase: 'revisar' },
    ok: { nombre: 'Bien', orden: 4, clase: 'alta' },
    pendiente: { nombre: 'Sin medir', orden: 5, clase: 'sin' }
  };
  function clasificar(m) {
    if (!m) return 'pendiente';
    if (m.error) return 'error';
    var lado = Math.min(m.ancho, m.alto);
    if (!(lado > 0)) return 'error';
    if (lado < REGLAS.minimo) return 'oculta';
    if (m.ancho * m.alto > REGLAS.maxMegapixeles * 1e6 || (m.bytes && m.bytes > REGLAS.maxBytes)) return 'excede';
    if (lado < REGLAS.recomendado) return 'justa';
    return 'ok';
  }
  function queHacer(estado, m) {
    switch (estado) {
      case 'error': return 'Abre la dirección en el navegador: si no carga, Google tampoco podrá leerla.';
      case 'oculta':
        return 'Reemplázala por una de al menos 500 × 500 px antes del 31-01-2027.' + (m && Math.min(m.ancho, m.alto) < 350 ? ' Es muy chica: agrandarla se notará borrosa; mejor vuelve a sacarla o busca el original.' : ' Si tienes el original, súbelo; si no, Foto a Medida la agranda.');
      case 'excede': return 'Pasa de 64 megapíxeles o de 16 MB: redúcela.';
      case 'justa': return 'Cumple el mínimo. Google recomienda 1500 × 1500 px o más para que se vea nítida al hacer zoom.';
      case 'ok': return 'Nada.';
      default: return 'Mide las fotos.';
    }
  }
  function claveImagen(url) { return String(url || ''); }

  // ---------- Informe ----------
  function revisarProducto(p, med) {
    med = med || {};
    var adicionales = p.imagenes.filter(function (x) { return x.rol === 'adicional'; }).length;
    var imgs = p.imagenes.map(function (im) {
      var m = med[claveImagen(im.url)] || null, est = clasificar(m), avisos = revisarUrl(im.url);
      if (im.repetida) avisos = avisos.concat(['repetida']);
      return { url: im.url, rol: im.rol, medida: m, estado: est, avisos: avisos };
    });
    var avisosProd = adicionales > REGLAS.maxAdicionales ? ['demasiadas-adicionales'] : [];
    var principal = imgs.filter(function (x) { return x.rol === 'principal'; })[0] || null;
    var peor = imgs.reduce(function (a, x) { return !a || ESTADOS[x.estado].orden < ESTADOS[a].orden ? x.estado : a; }, null) || 'error';
    var gravedad;
    if (!principal) gravedad = 'sin-principal';
    else if (principal.estado === 'oculta' || principal.estado === 'error') gravedad = 'principal';
    else if (imgs.some(function (x) { return x.estado === 'oculta' || x.estado === 'error'; })) gravedad = 'adicional';
    else if (imgs.some(function (x) { return x.estado === 'justa' || x.estado === 'excede'; }) || avisosProd.length || imgs.some(function (x) { return x.avisos.length; })) gravedad = 'aviso';
    else if (imgs.some(function (x) { return x.estado === 'pendiente'; })) gravedad = 'pendiente';
    else gravedad = 'ok';
    return { id: p.id, titulo: p.titulo, fila: p.fila, imagenes: imgs, principal: principal, peor: peor, gravedad: gravedad, avisos: avisosProd, adicionales: adicionales };
  }
  var GRAVEDAD = {
    'sin-principal': { nombre: 'Sin foto principal', orden: 0, clase: 'pend' },
    principal: { nombre: 'Foto principal se ocultará', orden: 1, clase: 'pend' },
    adicional: { nombre: 'Alguna adicional se ocultará', orden: 2, clase: 'exp' },
    aviso: { nombre: 'Cumple, con avisos', orden: 3, clase: 'revisar' },
    pendiente: { nombre: 'Sin medir', orden: 4, clase: 'sin' },
    ok: { nombre: 'Todo bien', orden: 5, clase: 'alta' }
  };
  function informe(productos, med) {
    var rev = (productos || []).map(function (p) { return revisarProducto(p, med); });
    rev.sort(function (a, b) { return GRAVEDAD[a.gravedad].orden - GRAVEDAD[b.gravedad].orden || a.fila - b.fila; });
    var k = { productos: rev.length, imagenes: 0, medidas: 0, porEstado: {}, porGravedad: {} };
    Object.keys(ESTADOS).forEach(function (e) { k.porEstado[e] = 0; });
    Object.keys(GRAVEDAD).forEach(function (g) { k.porGravedad[g] = 0; });
    rev.forEach(function (r) {
      k.porGravedad[r.gravedad]++;
      r.imagenes.forEach(function (im) { k.imagenes++; k.porEstado[im.estado]++; if (im.estado !== 'pendiente') k.medidas++; });
    });
    k.enRiesgo = k.porGravedad['sin-principal'] + k.porGravedad.principal;
    k.listos = k.porGravedad.ok + k.porGravedad.aviso;
    k.pctListos = k.productos ? Math.round(100 * k.listos / k.productos) : 0;
    return { productos: rev, kpis: k };
  }
  function diasHasta(fechaISO, hoyISO) {
    var a = Date.UTC(+hoyISO.slice(0, 4), +hoyISO.slice(5, 7) - 1, +hoyISO.slice(8, 10));
    var b = Date.UTC(+fechaISO.slice(0, 4), +fechaISO.slice(5, 7) - 1, +fechaISO.slice(8, 10));
    return Math.round((b - a) / 86400000);
  }
  var ROLES = { principal: 'Principal', adicional: 'Adicional', variante: 'Variante' };
  function exportarInformeCSV(inf) {
    var filas = [['ID', 'Producto', 'Situación del producto', 'Rol de la imagen', 'Dirección', 'Ancho (px)', 'Alto (px)', 'Estado', 'Avisos', 'Qué hacer']];
    inf.productos.forEach(function (r) {
      r.imagenes.forEach(function (im) {
        var avisos = im.avisos.concat(r.avisos).map(function (a) { return AVISOS_URL[a]; }).join(' ');
        filas.push([r.id, r.titulo, GRAVEDAD[r.gravedad].nombre, ROLES[im.rol] || im.rol, im.url, im.medida && !im.medida.error ? im.medida.ancho : '', im.medida && !im.medida.error ? im.medida.alto : '', ESTADOS[im.estado].nombre, avisos, queHacer(im.estado, im.medida)]);
      });
      if (!r.imagenes.length) filas.push([r.id, r.titulo, GRAVEDAD[r.gravedad].nombre, '', '', '', '', '', '', 'Agrega una foto principal: sin ella el producto no se publica.']);
    });
    return aCSV(filas);
  }

  // ---------- Medidas objetivo y encuadre ----------
  // modo 'escalar': agranda (o achica) manteniendo la proporción hasta que el lado menor llegue al objetivo.
  // modo 'cuadrado': lienzo cuadrado del objetivo; el producto queda al 85 % del lado (entre 75 % y 90 %).
  function tamanoDestino(ancho, alto, objetivo, modo) {
    objetivo = Number(objetivo) || REGLAS.recomendado;
    if (modo === 'cuadrado') return { ancho: objetivo, alto: objetivo, ampliada: Math.max(ancho, alto) < objetivo * 0.85 };
    var menor = Math.min(ancho, alto), f = objetivo / menor;
    var maxF = Math.sqrt((REGLAS.maxMegapixeles * 1e6 * 0.98) / (ancho * alto));
    if (f > maxF) f = maxF;
    return { ancho: Math.round(ancho * f), alto: Math.round(alto * f), factor: f, ampliada: f > 1.001 };
  }
  // Rectángulo a recortar (en coordenadas de la foto original, puede salirse de ella: se rellena con el fondo)
  function recorteCuadrado(caja, ancho, alto, meta) {
    meta = meta || 0.85;
    if (!caja) { var l = Math.max(ancho, alto); return { x: (ancho - l) / 2, y: (alto - l) / 2, lado: l }; }
    var lado = Math.max(caja.ancho, caja.alto) / meta;
    var cx = caja.x + caja.ancho / 2, cy = caja.y + caja.alto / 2;
    return { x: cx - lado / 2, y: cy - lado / 2, lado: lado };
  }

  // Análisis de píxeles (RGBA): color de fondo según el borde, caja del producto, ocupación y foto de un solo color.
  function distancia(d, i, c) { return Math.max(Math.abs(d[i] - c[0]), Math.abs(d[i + 1] - c[1]), Math.abs(d[i + 2] - c[2])); }
  function mediana(v) { v = v.slice().sort(function (a, b) { return a - b; }); return v.length ? v[Math.floor(v.length / 2)] : 0; }
  function analizarPixeles(d, ancho, alto, tol) {
    tol = tol || 28;
    var R = [], G = [], B = [], paso = Math.max(1, Math.floor((ancho + alto) / 400));
    function borde(x, y) { var i = (y * ancho + x) * 4; if (d[i + 3] < 16) { R.push(255); G.push(255); B.push(255); } else { R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); } }
    for (var x = 0; x < ancho; x += paso) { borde(x, 0); borde(x, alto - 1); }
    for (var y = 0; y < alto; y += paso) { borde(0, y); borde(ancho - 1, y); }
    var fondo = [mediana(R), mediana(G), mediana(B)];
    var igualBorde = 0;
    for (var k = 0; k < R.length; k++) if (Math.max(Math.abs(R[k] - fondo[0]), Math.abs(G[k] - fondo[1]), Math.abs(B[k] - fondo[2])) <= tol) igualBorde++;
    var uniforme = R.length ? igualBorde / R.length : 0;
    var x0 = ancho, y0 = alto, x1 = -1, y1 = -1, distintos = 0, total = 0;
    var pasoI = Math.max(1, Math.floor(Math.sqrt(ancho * alto / 250000)));
    for (var yy = 0; yy < alto; yy += pasoI) {
      for (var xx = 0; xx < ancho; xx += pasoI) {
        var i = (yy * ancho + xx) * 4; total++;
        var transparente = d[i + 3] < 16;
        if (!transparente && distancia(d, i, fondo) > tol) {
          distintos++;
          if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
        }
      }
    }
    var fraccion = total ? distintos / total : 0;
    var res = { fondo: fondo, fondoUniforme: uniforme, fraccionDistinta: fraccion, monocromo: fraccion < 0.003, caja: null, ocupacion: null, encuadre: 'sin-estimar' };
    if (res.monocromo) { res.encuadre = 'monocromo'; return res; }
    if (uniforme < 0.8) return res; // foto con ambiente: no se puede separar el producto del fondo
    x1 = Math.min(ancho - 1, x1 + pasoI - 1); y1 = Math.min(alto - 1, y1 + pasoI - 1);
    res.caja = { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
    res.ocupacion = Math.max(res.caja.ancho / ancho, res.caja.alto / alto);
    res.encuadre = res.ocupacion < REGLAS.ocupacionMin ? 'chico' : res.ocupacion > REGLAS.ocupacionMax ? 'justo' : 'bien';
    return res;
  }
  var ENCUADRE = {
    bien: 'El producto ocupa entre el 75 % y el 90 % de la foto, como pide Google.',
    chico: 'El producto se ve chico: ocupa menos del 75 % de la foto. «Encuadrar» lo acerca.',
    justo: 'El producto toca casi los bordes: ocupa más del 90 %. «Encuadrar» le deja aire.',
    monocromo: 'La foto es de un solo color: Google no acepta un cuadrado liso como imagen.',
    'sin-estimar': 'Foto con fondo de ambiente: no se puede medir el encuadre de forma automática.'
  };

  // ---------- Archivos locales y emparejamiento ----------
  function nombreBase(s) {
    var n = String(s || '').split(/[?#]/)[0].split('/').pop();
    try { n = decodeURIComponent(n); } catch (e) { /* queda como está */ }
    return n.replace(/\.[a-z0-9]{2,5}$/i, '');
  }
  function normalizarNombre(s) {
    // Shopify agrega sufijos de tamaño (_1024x1024) y de versión; se quitan para comparar
    return plegar(nombreBase(s)).replace(/_(?:\d+x\d*|\d*x\d+|small|medium|large|grande|master|compact)$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function emparejar(productos, nombresArchivos) {
    var idx = {};
    (productos || []).forEach(function (p) { p.imagenes.forEach(function (im) { var k = normalizarNombre(im.url); if (k) (idx[k] = idx[k] || []).push({ id: p.id, titulo: p.titulo, rol: im.rol, url: im.url }); }); });
    var r = {};
    (nombresArchivos || []).forEach(function (n) { r[n] = idx[normalizarNombre(n)] || []; });
    return r;
  }
  function nombreSalida(original, usados) {
    var base = nombreBase(original).replace(/[^\w.\-]+/g, '-').replace(/^-+|-+$/g, '') || 'foto';
    var n = base + '.jpg', i = 2;
    while (usados && usados[n]) n = base + '-' + (i++) + '.jpg';
    if (usados) usados[n] = true;
    return n;
  }

  // ---------- ZIP sin compresión (método «stored») ----------
  var TABLA_CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = TABLA_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    return Uint8Array.from(Buffer.from(s, 'utf8'));
  }
  function fechaDos(f) {
    f = f || new Date(2026, 0, 1);
    return { hora: (f.getHours() << 11) | (f.getMinutes() << 5) | Math.floor(f.getSeconds() / 2), dia: ((f.getFullYear() - 1980) << 9) | ((f.getMonth() + 1) << 5) | f.getDate() };
  }
  function crearZip(archivos, fecha) {
    var partes = [], central = [], desplaz = 0, fd = fechaDos(fecha);
    archivos.forEach(function (a) {
      var nombre = utf8(a.nombre), datos = a.datos, crc = crc32(datos);
      var loc = new DataView(new ArrayBuffer(30));
      loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
      loc.setUint16(10, fd.hora, true); loc.setUint16(12, fd.dia, true); loc.setUint32(14, crc, true);
      loc.setUint32(18, datos.length, true); loc.setUint32(22, datos.length, true); loc.setUint16(26, nombre.length, true); loc.setUint16(28, 0, true);
      partes.push(new Uint8Array(loc.buffer), nombre, datos);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
      cen.setUint16(12, fd.hora, true); cen.setUint16(14, fd.dia, true); cen.setUint32(16, crc, true);
      cen.setUint32(20, datos.length, true); cen.setUint32(24, datos.length, true); cen.setUint16(28, nombre.length, true);
      cen.setUint32(42, desplaz, true);
      central.push(new Uint8Array(cen.buffer), nombre);
      desplaz += 30 + nombre.length + datos.length;
    });
    var tamCentral = central.reduce(function (s, p) { return s + p.length; }, 0);
    var fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, tamCentral, true); fin.setUint32(16, desplaz, true);
    var todo = partes.concat(central, [new Uint8Array(fin.buffer)]);
    var total = todo.reduce(function (s, p) { return s + p.length; }, 0), out = new Uint8Array(total), o = 0;
    todo.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }
  // Lector mínimo, para las pruebas y para verificar lo generado
  function leerZip(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), r = [], o = 0;
    while (o + 30 <= bytes.length && dv.getUint32(o, true) === 0x04034b50) {
      var tam = dv.getUint32(o + 18, true), ln = dv.getUint16(o + 26, true), lx = dv.getUint16(o + 28, true);
      var nombre = new TextDecoder().decode(bytes.subarray(o + 30, o + 30 + ln));
      var datos = bytes.subarray(o + 30 + ln + lx, o + 30 + ln + lx + tam);
      r.push({ nombre: nombre, datos: datos, crc: dv.getUint32(o + 14, true), crcOk: crc32(datos) === dv.getUint32(o + 14, true) });
      o += 30 + ln + lx + tam;
    }
    return r;
  }

  // ---------- Estado guardado ----------
  function ajustesVacios() { return { objetivo: 1500, modo: 'escalar', calidad: 0.9, moneda: 'CLP', idDesde: '', baseUrl: '', atributos: ['image_link', 'additional_image_link', 'gtin', 'condition'], sinIdNo: false }; }
  function estadoVacio() { return { version: 1, ajustes: ajustesVacios(), historial: [], ultimo: null }; }
  function entradaHistorial(nombre, plataforma, inf, fechaISO) {
    var k = inf.kpis;
    return { fecha: fechaISO, archivo: nombre || 'catálogo', plataforma: plataforma, productos: k.productos, imagenes: k.imagenes, enRiesgo: k.enRiesgo, adicionalesOcultas: k.porGravedad.adicional, ocultas: k.porEstado.oculta, errores: k.porEstado.error, justas: k.porEstado.justa, ok: k.porEstado.ok, pctListos: k.pctListos };
  }
  function comparar(antes, despues) {
    if (!antes || !despues) return null;
    return { enRiesgo: despues.enRiesgo - antes.enRiesgo, ocultas: despues.ocultas - antes.ocultas, pctListos: despues.pctListos - antes.pctListos };
  }
  function exportarHistorialCSV(h) {
    var filas = [['Fecha', 'Archivo', 'Origen', 'Productos', 'Imágenes', 'Productos con principal oculta o sin foto', 'Imágenes que se ocultarán', 'No se pudieron abrir', 'Pasan justo', 'Bien', '% productos listos']];
    (h || []).forEach(function (e) { filas.push([e.fecha, e.archivo, PLATAFORMAS[e.plataforma] || e.plataforma, e.productos, e.imagenes, e.enRiesgo, e.ocultas, e.errores, e.justas, e.ok, e.pctListos]); });
    return aCSV(filas);
  }
  function respaldo(est, fechaISO) { return JSON.stringify({ app: 'foto-a-medida', version: 1, exportado: fechaISO, ajustes: est.ajustes, historial: est.historial, ultimo: est.ultimo }, null, 1); }
  function leerRespaldo(txt) {
    var o;
    try { o = JSON.parse(txt); } catch (e) { throw new Error('El archivo no es un respaldo válido (JSON dañado).'); }
    if (!o || o.app !== 'foto-a-medida') throw new Error('Este archivo no es un respaldo de Foto a Medida.');
    var e = estadoVacio();
    if (o.ajustes) {
      var a = o.ajustes;
      e.ajustes.objetivo = [500, 1000, 1500, 2000].indexOf(Number(a.objetivo)) >= 0 ? Number(a.objetivo) : 1500;
      e.ajustes.modo = a.modo === 'cuadrado' ? 'cuadrado' : 'escalar';
      e.ajustes.calidad = Math.min(1, Math.max(0.5, Number(a.calidad) || 0.9));
      // Fase 2: moneda y opciones del archivo complementario
      if (/^[A-Z]{3}$/.test(a.moneda || '')) e.ajustes.moneda = a.moneda;
      if (a.idDesde === 'sku' || a.idDesde === 'id') e.ajustes.idDesde = a.idDesde;
      if (typeof a.baseUrl === 'string' && /^https?:\/\//i.test(a.baseUrl) && a.baseUrl.length < 500) e.ajustes.baseUrl = a.baseUrl;
      if (Array.isArray(a.atributos)) e.ajustes.atributos = a.atributos.filter(function (x) { return typeof x === 'string' && /^[a-z_]{2,30}$/.test(x); });
      e.ajustes.sinIdNo = a.sinIdNo === true;
    }
    e.historial = Array.isArray(o.historial) ? o.historial.filter(function (x) { return x && typeof x.fecha === 'string' && typeof x.productos === 'number'; }) : [];
    if (o.ultimo && Array.isArray(o.ultimo.productos) && o.ultimo.medidas && typeof o.ultimo.medidas === 'object') e.ultimo = o.ultimo;
    return e;
  }

  // ---------- Ejemplo (fotos inventadas, alojadas junto a la demo) ----------
  function ejemploCSV(base) {
    base = base || '';
    return [
      'URL handle,Title,Product image URL,Image position,Variant image URL',
      'taza-ceramica-azul,Taza de cerámica azul,ejemplo/taza-azul.png,1,',
      'taza-ceramica-azul,,ejemplo/taza-azul-detalle.png,2,',
      'polera-algodon,Polera de algodón orgánico,ejemplo/polera.png,1,ejemplo/polera-verde.png',
      'polera-algodon,,ejemplo/polera-espalda.png,2,',
      'mermelada-frambuesa,Mermelada de frambuesa 250 g,ejemplo/mermelada.png,1,',
      'vela-soja,Vela de soja con lavanda,ejemplo/vela.png,1,',
      'vela-soja,,ejemplo/sin-foto.png,2,',
      'tabla-madera,Tabla de madera nativa,ejemplo/tabla.png,1,',
      'jabon-avena,Jabón de avena y miel,ejemplo/jabon chico.png,1,',
      'llavero-cuero,Llavero de cuero,,,'
    ].join('\n').replace(/ejemplo\//g, base + 'ejemplo/');
  }

  var API = {
    REGLAS: REGLAS, FUENTES: FUENTES, ESTADOS: ESTADOS, GRAVEDAD: GRAVEDAD, AVISOS_URL: AVISOS_URL, PLATAFORMAS: PLATAFORMAS, ENCUADRE: ENCUADRE, ROLES: ROLES,
    plegar: plegar, htmlSeguro: htmlSeguro, numero: numero, leerCSV: leerCSV, aCSV: aCSV,
    detectarColumnas: detectarColumnas, partirUrls: partirUrls, productosDesdeTabla: productosDesdeTabla,
    extension: extension, revisarUrl: revisarUrl, clasificar: clasificar, queHacer: queHacer, claveImagen: claveImagen,
    revisarProducto: revisarProducto, informe: informe, diasHasta: diasHasta, exportarInformeCSV: exportarInformeCSV,
    tamanoDestino: tamanoDestino, recorteCuadrado: recorteCuadrado, analizarPixeles: analizarPixeles,
    nombreBase: nombreBase, normalizarNombre: normalizarNombre, emparejar: emparejar, nombreSalida: nombreSalida,
    crc32: crc32, crearZip: crearZip, leerZip: leerZip,
    ajustesVacios: ajustesVacios, estadoVacio: estadoVacio, entradaHistorial: entradaHistorial, comparar: comparar, exportarHistorialCSV: exportarHistorialCSV,
    respaldo: respaldo, leerRespaldo: leerRespaldo, ejemploCSV: ejemploCSV
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.FotoAMedida = API;
})(typeof self !== 'undefined' ? self : this);
