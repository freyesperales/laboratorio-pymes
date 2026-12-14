/* Pedido en Chat · lector del chat exportado de WhatsApp (.txt). Plataforma 014 del Laboratorio Pymes (fase 2).
   «Exportar chat» de WhatsApp entrega un .txt con una línea por mensaje. El formato cambia según el teléfono
   (Android o iPhone) y su configuración regional: con o sin corchetes, con « - » o sin él, día/mes o mes/día,
   año de 2 o 4 dígitos, hora de 24 h o con «a. m.»/«p. m.», con o sin segundos, y a veces con caracteres
   invisibles (U+200E, U+202F, U+00A0). Este lector acepta todas esas variantes, decide el orden día/mes mirando
   todas las fechas del archivo, une los mensajes de varias líneas y descarta los mensajes del sistema.
   Después agrupa lo que escribió cada cliente en un mismo día y lo pasa por el lector de mensajes de la fase 1.
   Todo ocurre en el navegador: el archivo no se sube a ningún lado.
   Funciona en el navegador (window.ChatWA, necesita window.PedidoEnChat) y en Node (module.exports). */
(function (raiz) {
  'use strict';
  var P = typeof module === 'object' && module.exports ? require('./logica.js') : raiz.PedidoEnChat;

  // Cabecera de un mensaje, ya normalizados los espacios invisibles:
  //   [14/12/26, 16:05:09] Ana: hola            (iPhone)
  //   14/12/26, 16:05 - Ana: hola               (Android)
  //   14/12/2026 4:05 p. m. - Ana: hola         (Android con 12 h)
  //   [12/14/26, 4:05:09 PM] Ana: hola          (iPhone en inglés de EE. UU.)
  var CABECERA = /^\[?(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap])?\.?\s*(?:m\.?)?\]?\s*(?:[-\u2013]\s*)?(.*)$/i;
  var INVISIBLES = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

  function normalizar(linea) {
    return String(linea).replace(INVISIBLES, '').replace(/[\u00A0\u202F\u2009]/g, ' ');
  }
  // Separa «Autor: texto». Sin «: » es un mensaje del sistema (cifrado, cambios de grupo, llamadas…).
  // En iPhone el nombre puede venir con «~ » delante (contacto no guardado) y el teléfono entre marcas de dirección.
  function separarAutor(resto) {
    var i = resto.indexOf(': ');
    if (i <= 0 || i > 80) return { autor: '', texto: resto, sistema: true };
    return { autor: resto.slice(0, i).replace(/^~\s*/, '').replace(/\s+/g, ' ').trim(), texto: resto.slice(i + 2), sistema: false };
  }
  // Avisos que en iPhone llegan con el nombre del grupo o del contacto como autor
  var SISTEMA = /^(los mensajes y las llamadas están cifrados|messages and calls are end-to-end encrypted|creaste el grupo|.{0,60} creó el grupo|.{0,60} te añadió|.{0,60} se unió|te uniste|.{0,60} es un contacto|.{0,60} cambió (el asunto|la descripción|el ícono|el icono|su número)|llamada( perdida| de voz| de video)?\.?(\s|$)|videollamada( perdida)?\.?(\s|$)|este chat es con una cuenta de empresa|this business uses)/i;
  // Marcas de adjuntos vistas en exportaciones reales (Android: «<Multimedia omitido>», «IMG-…jpg (archivo adjunto)»;
  // iPhone: «imagen omitida», «Video omitido», «audio omitido», «sticker omitido», «<adjunto: …>»).
  var ADJUNTOS = [
    /<\s*(multimedia omitid[oa]|media omitted|archivo omitido)\s*>/gi,
    /<\s*(adjunto|attached):[^>]*>/gi,
    /\S+\.(jpe?g|png|webp|gif|opus|mp3|m4a|mp4|3gp|pdf|docx?|xlsx?|vcf)\s*\((archivo adjunto|file attached)\)/gi,
    /\S+\.\w{2,4}\s*<\s*attached\s*>/gi,
    /\b(imagen|video|audio|sticker|gif|documento|contacto|ubicación)\s+omitid[oa]\b/gi
  ];
  var BORRADO = /^(se eliminó este mensaje|este mensaje fue eliminado|eliminaste este mensaje|this message was deleted|you deleted this message)\.?$/i;
  var EDITADO = /<\s*(se editó este mensaje|this message was edited)\.?\s*>/gi;
  function limpiarTexto(t) {
    var adj = false;
    ADJUNTOS.forEach(function (re) { t = t.replace(re, function () { adj = true; return ''; }); });
    t = t.replace(EDITADO, '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
    return { texto: t, adjunto: adj };
  }

  // Orden de la fecha con todas las fechas del archivo (como whatsapp-chat-parser): año primero si el primer número
  // tiene 4 dígitos; si algún primer número pasa de 12, día/mes; si es el segundo, mes/día; si no, gana la posición
  // que menos «retrocede» dentro de un mismo año (los meses solo avanzan). Empate: día/mes, lo habitual en español.
  function decidirOrden(crudos) {
    if (crudos.some(function (c) { return c.largoPrimero === 4; })) return 'ymd';
    if (crudos.some(function (c) { return c.f[0] > 12; })) return 'dmy';
    if (crudos.some(function (c) { return c.f[1] > 12; })) return 'mdy';
    var baja0 = 0, baja1 = 0;
    for (var i = 1; i < crudos.length; i++) {
      var a = crudos[i - 1].f, b = crudos[i].f;
      if (a[2] !== b[2]) continue;
      if (b[0] < a[0]) baja0++;
      if (b[1] < a[1]) baja1++;
    }
    return baja1 > baja0 ? 'mdy' : 'dmy';
  }

  // Devuelve { mensajes: [{fecha, hora, autor, texto, adjunto, borrado}], orden: 'dmy'|'mdy'|'ymd', lineas, sistema }
  function leerChat(txt) {
    var lineas = String(txt == null ? '' : txt).replace(/\r\n?/g, '\n').split('\n');
    var crudos = [], sistema = 0, actual = null;
    lineas.forEach(function (l0) {
      var l = normalizar(l0);
      var m = CABECERA.exec(l);
      if (m && Number(m[2]) >= 1 && Number(m[2]) <= 31) {
        var hh = Number(m[4]), mm = Number(m[5]);
        if (m[7]) { var pm = /p/i.test(m[7]); if (hh === 12) hh = pm ? 12 : 0; else if (pm) hh += 12; }
        if (hh > 23 || mm > 59) { if (actual) actual.texto += '\n' + l; return; }
        var s = separarAutor(m[8] || '');
        if (s.sistema || SISTEMA.test(s.texto.trim())) { sistema++; actual = null; return; }
        actual = { f: [Number(m[1]), Number(m[2]), Number(m[3])], largoPrimero: m[1].length, hora: String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), autor: s.autor, texto: s.texto };
        crudos.push(actual);
      } else if (actual) actual.texto += '\n' + l;
    });
    var orden = decidirOrden(crudos);
    var mensajes = [];
    crudos.forEach(function (c) {
      var d, mo, y;
      if (orden === 'ymd') { y = c.f[0]; mo = c.f[1]; d = c.f[2]; }
      else if (orden === 'mdy') { mo = c.f[0]; d = c.f[1]; y = c.f[2]; }
      else { d = c.f[0]; mo = c.f[1]; y = c.f[2]; }
      if (y < 100) y += 2000;
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return;
      var lt = limpiarTexto(c.texto);
      mensajes.push({ fecha: y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'), hora: c.hora, autor: c.autor, texto: lt.texto, adjunto: lt.adjunto, borrado: BORRADO.test(lt.texto) });
    });
    // El archivo no siempre viene en orden cronológico: se ordena por fecha y hora (orden estable)
    mensajes = mensajes.map(function (m, i) { m._i = i; return m; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : a._i - b._i; });
    mensajes.forEach(function (m) { delete m._i; });
    return { mensajes: mensajes, orden: orden, lineas: lineas.length, sistema: sistema };
  }

  function esTelefono(s) { return /^\+?[\d\s\-().]{8,20}$/.test(String(s || '').trim()) && String(s).replace(/\D/g, '').length >= 8; }

  // Autores con su cantidad de mensajes y una pista de quién es el vendedor:
  // el que más escribe montos («$», «€», «total», «transferencia»).
  function autores(chat) {
    var por = {};
    (chat.mensajes || []).forEach(function (m) {
      if (!por[m.autor]) por[m.autor] = { autor: m.autor, mensajes: 0, montos: 0, desde: m.fecha, hasta: m.fecha };
      var a = por[m.autor];
      a.mensajes++; a.hasta = m.fecha;
      if (/[$€]\s?\d|\d\s?€|\btotal\b|\btransferencia\b|\bbizum\b|\bdatos (para|de) (pago|transferencia)\b/i.test(m.texto)) a.montos++;
    });
    var lista = Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) { return b.mensajes - a.mensajes; });
    return lista;
  }
  function adivinarVendedor(lista) {
    var c = (lista || []).slice().sort(function (a, b) { return b.montos - a.montos || b.mensajes - a.mensajes; })[0];
    return c && c.montos > 0 ? c.autor : '';
  }

  // Una pregunta sin cantidad («¿tienen jabón de avena?», «me pasas precios de las velas?») es una consulta, no un pedido
  function esConsulta(t) {
    t = String(t || '').trim();
    return (/\?\s*$/.test(t) || /^¿/.test(t)) && P.cantidadDe(t) == null;
  }
  // Une lo que escribió cada cliente (todo autor que no sea el vendedor) en un mismo día, sin adjuntos, borrados ni consultas.
  function bloques(chat, vendedor) {
    var por = {}, orden = [];
    (chat.mensajes || []).forEach(function (m) {
      if (m.autor === vendedor || m.borrado || !m.texto || esConsulta(m.texto)) return;
      var k = m.autor + '|' + m.fecha;
      if (!por[k]) { por[k] = { autor: m.autor, fecha: m.fecha, hora: m.hora, textos: [] }; orden.push(k); }
      por[k].textos.push(m.texto);
    });
    return orden.map(function (k) { var b = por[k]; b.texto = b.textos.join('\n'); return b; });
  }
  // Lee cada mensaje del bloque por separado y une las líneas: una mención sin cantidad («vi las velas») no suma
  // si el mismo producto aparece con cantidad explícita en otro mensaje del día («quiero 2 velas»).
  function leerBloque(b, catalogo) {
    var lineas = [], dudas = [];
    b.textos.forEach(function (t) {
      var r = P.leerMensaje(t, catalogo);
      dudas = dudas.concat(r.dudas);
      r.lineas.forEach(function (l) {
        l.explicita = P.cantidadDe(l.texto) != null;
        var ya = l.confianza !== 'duda' && lineas.filter(function (x) { return x.productoId === l.productoId && x.confianza !== 'duda'; })[0];
        if (!ya) { lineas.push(l); return; }
        if (l.explicita && ya.explicita) { ya.cantidad += l.cantidad; ya.texto += ' / ' + l.texto; }
        else if (l.explicita && !ya.explicita) { ya.cantidad = l.cantidad; ya.texto = l.texto; ya.explicita = true; ya.confianza = l.confianza; }
      });
    });
    lineas.forEach(function (l) { delete l.explicita; });
    return { lineas: lineas, dudas: dudas };
  }

  // Bloques que parecen pedidos: al menos un producto reconocido con confianza alta o media.
  // Si el vendedor respondió ese mismo día con un monto, se anota como pista («respondiste con un total»).
  function candidatos(chat, vendedor, catalogo, cod, pedidos) {
    var hechos = {};
    (pedidos || []).forEach(function (p) { if (p.origen) hechos[p.origen] = p.id; });
    var respuestas = {};
    (chat.mensajes || []).forEach(function (m) { if (m.autor === vendedor && /[$€]\s?\d|\d\s?€|\btotal\b/i.test(m.texto)) respuestas[m.fecha] = true; });
    var out = [];
    bloques(chat, vendedor).forEach(function (b) {
      var r = leerBloque(b, catalogo);
      var buenas = r.lineas.filter(function (l) { return l.confianza === 'alta' || l.confianza === 'media'; });
      if (!buenas.length) return;
      var origen = 'chat:' + b.autor + '|' + b.fecha;
      var total = r.lineas.reduce(function (a, l) { return a + l.cantidad * l.precio; }, 0);
      out.push({
        origen: origen, autor: b.autor, telefono: esTelefono(b.autor) ? b.autor : '', fecha: b.fecha, hora: b.hora, texto: b.texto,
        lineas: r.lineas, dudas: r.dudas, total: P.redondear(total, cod), conRespuesta: !!respuestas[b.fecha], yaCreado: hechos[origen] || ''
      });
    });
    return out.sort(function (a, b) { return a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.hora < b.hora ? 1 : -1; });
  }

  // Convierte un candidato en un pedido «por confirmar» con la fecha del chat
  function pedidoDesdeCandidato(c, pedidos, neg) {
    var p = P.pedidoVacio(pedidos, c.fecha);
    p.cliente = { nombre: c.telefono ? '' : c.autor.slice(0, 120), telefono: c.telefono };
    p.lineas = c.lineas.map(function (l) { return { productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio }; });
    var pagos = P.PAISES[(neg && neg.pais) || 'CL'].pagos;
    p.pago.medio = pagos[0] || '';
    p.notas = ('Del chat del ' + c.fecha.slice(8, 10) + '-' + c.fecha.slice(5, 7) + ' (' + c.hora + '): ' + c.texto.replace(/\s+/g, ' ')).slice(0, 600);
    p.origen = c.origen;
    return p;
  }

  var API = { normalizar: normalizar, leerChat: leerChat, decidirOrden: decidirOrden, limpiarTexto: limpiarTexto, esConsulta: esConsulta, autores: autores, adivinarVendedor: adivinarVendedor, bloques: bloques, candidatos: candidatos, pedidoDesdeCandidato: pedidoDesdeCandidato, esTelefono: esTelefono };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.ChatWA = API;
})(typeof self !== 'undefined' ? self : this);
