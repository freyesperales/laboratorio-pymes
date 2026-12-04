/* Antes de Pegar · lógica (sin interfaz). Plataforma 012 del Laboratorio Pymes.
   Oculta datos personales de un texto antes de llevarlo a un chat de IA y los repone en la respuesta.
   Los identificadores se reconocen por su forma y, cuando existe, por su dígito de control:
   RUT (módulo 11), DNI y NIE (resto de 23), IBAN (módulo 97) y tarjetas (Luhn).
   Funciona en el navegador (window.AntesDePegar) y en Node (module.exports). */
(function (raiz) {
  'use strict';

  // ---------- Texto ----------
  // Pliega cada carácter (sin tilde, en minúscula) sin cambiar el largo: los índices siguen valiendo.
  function plegar(s) {
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), b = c.normalize('NFD').charAt(0).toLowerCase();
      o += b.length === 1 ? b : c;
    }
    return o;
  }
  function soloDigitos(s) { return String(s).replace(/\D/g, ''); }
  function esLetraODigito(c) { return !!c && /[0-9A-Za-zÀ-ÖØ-öø-ÿ_]/.test(c); }
  function escaparRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function htmlSeguro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- Dígitos de control ----------
  function dvRut(cuerpo) {
    var d = soloDigitos(cuerpo), suma = 0, mul = 2;
    for (var i = d.length - 1; i >= 0; i--) { suma += Number(d.charAt(i)) * mul; mul = mul === 7 ? 2 : mul + 1; }
    var r = 11 - (suma % 11);
    return r === 11 ? '0' : r === 10 ? 'K' : String(r);
  }
  function rutValido(s) {
    var m = /^(\d{1,2})\.?(\d{3})\.?(\d{3})-?([\dkK])$/.exec(String(s).trim());
    return !!m && dvRut(m[1] + m[2] + m[3]) === m[4].toUpperCase();
  }
  var LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
  function letraDni(n) { return LETRAS_DNI.charAt(Number(n) % 23); }
  function dniValido(s) {
    var m = /^(\d{8})[- ]?([A-Za-z])$/.exec(String(s).trim());
    return !!m && letraDni(m[1]) === m[2].toUpperCase();
  }
  function nieValido(s) {
    var m = /^([XYZxyz])[- ]?(\d{7})[- ]?([A-Za-z])$/.exec(String(s).trim());
    if (!m) return false;
    return letraDni(String('XYZ'.indexOf(m[1].toUpperCase())) + m[2]) === m[3].toUpperCase();
  }
  function ibanValido(s) {
    var t = String(s).replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)) return false;
    var r = t.slice(4) + t.slice(0, 4), resto = 0;
    for (var i = 0; i < r.length; i++) {
      var c = r.charCodeAt(i), v = c >= 65 ? String(c - 55) : r.charAt(i);
      for (var j = 0; j < v.length; j++) resto = (resto * 10 + Number(v.charAt(j))) % 97;
    }
    return resto === 1;
  }
  function luhnValido(s) {
    var d = soloDigitos(s);
    if (d.length < 13 || d.length > 19) return false;
    var suma = 0, doble = false;
    for (var i = d.length - 1; i >= 0; i--) {
      var n = Number(d.charAt(i));
      if (doble) { n *= 2; if (n > 9) n -= 9; }
      suma += n; doble = !doble;
    }
    return suma % 10 === 0;
  }

  // ---------- Tipos ----------
  var TIPOS = {
    PERSONA: { nombre: 'Persona', plural: 'personas', prioridad: 100 },
    EMPRESA: { nombre: 'Empresa', plural: 'empresas', prioridad: 100 },
    DATO: { nombre: 'Dato propio', plural: 'datos propios', prioridad: 100 },
    CORREO: { nombre: 'Correo', plural: 'correos', prioridad: 90 },
    IBAN: { nombre: 'Cuenta (IBAN)', plural: 'cuentas (IBAN)', prioridad: 85 },
    TARJETA: { nombre: 'Tarjeta', plural: 'tarjetas', prioridad: 80 },
    RUT: { nombre: 'RUT', plural: 'RUT', prioridad: 75, pais: 'CL' },
    DNI: { nombre: 'DNI', plural: 'DNI', prioridad: 75, pais: 'ES' },
    NIE: { nombre: 'NIE', plural: 'NIE', prioridad: 75, pais: 'ES' },
    NIF: { nombre: 'NIF de empresa', plural: 'NIF de empresa', prioridad: 74, pais: 'ES' },
    DIRECCION: { nombre: 'Dirección', plural: 'direcciones', prioridad: 60 },
    TELEFONO: { nombre: 'Teléfono', plural: 'teléfonos', prioridad: 50 },
    NUMERO: { nombre: 'Número largo', plural: 'números largos', prioridad: 10 }
  };
  var ORDEN_TIPOS = Object.keys(TIPOS);
  function ajustesVacios() {
    return {
      pais: 'AMBOS', // CL, ES o AMBOS
      tipos: { PERSONA: true, EMPRESA: true, DATO: true, CORREO: true, IBAN: true, TARJETA: true, RUT: true, DNI: true, NIE: true, NIF: true, DIRECCION: true, TELEFONO: true, NUMERO: false },
      excepciones: [], // textos que nunca se ocultan
      ner: false // detector opcional de nombres con un modelo local
    };
  }
  function tipoActivo(aj, tipo) {
    if (!aj.tipos[tipo]) return false;
    var p = TIPOS[tipo].pais;
    return !p || aj.pais === 'AMBOS' || aj.pais === p;
  }

  // ---------- Detectores por forma ----------
  var MAY = 'A-ZÁÉÍÓÚÑ', MIN = 'a-záéíóúñü';
  var PALABRA = '[' + MAY + '][' + MIN + ']+';
  var NOMBRE = PALABRA + '(?:[ \\t]+(?:(?:de|del|de la|de los|de las)[ \\t]+)?' + PALABRA + '){0,3}';
  var NO_NOMBRE = ['buenas', 'buenos', 'buen', 'equipo', 'todos', 'todas', 'gracias', 'estimado', 'estimada', 'hola', 'saludos', 'atentamente', 'muchas', 'muy', 'señor', 'señora', 'cliente', 'clienta', 'equipo', 'para', 'por', 'como', 'aquí', 'junto', 'adjunto', 'favor', 'cordiales', 'cordialmente', 'quedo', 'nuestro', 'nuestra', 'les', 'te', 'le', 'sr', 'sra', 'srta', 'dr', 'dra', 'dña', 'don', 'doña', 'señorita'].map(plegar);
  var INICIOS = ['el', 'la', 'los', 'las', 'un', 'una', 'en', 'con', 'por', 'para', 'como', 'si', 'no', 'se', 'su', 'sus', 'mi', 'mis', 'tu', 'tus', 'este', 'esta', 'esto', 'estos', 'estas', 'ese', 'esa', 'hola', 'buenas', 'buenos', 'gracias', 'estimado', 'estimada', 'saludos', 'atentamente', 'necesito', 'quiero', 'favor', 'adjunto', 'según', 'cuando', 'donde', 'hoy', 'ayer', 'mañana', 'además', 'también', 'pero', 'porque', 'aunque', 'desde', 'hasta', 'sobre', 'entre', 'sin', 'te', 'le', 'les', 'nos', 'me', 'muchas', 'muy', 'ya', 'al', 'del', 'de', 'y', 'o', 'que', 'qué', 'cómo', 'cuál', 'quién', 'señor', 'señora', 'don', 'doña', 'cliente', 'asunto', 'fecha', 'nombre', 'correo', 'teléfono', 'dirección', 'pedido', 'factura', 'boleta', 'total', 'resumen', 'redacta', 'escribe', 'responde', 'revisa', 'corrige', 'traduce', 'resume', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].map(plegar);

  function buscar(re, texto, f) { var m; re.lastIndex = 0; while ((m = re.exec(texto))) { if (m[0] === '') { re.lastIndex++; continue; } f(m); } }

  function detectar(texto, aj) {
    var c = [];
    function agrega(tipo, ini, fin, extra) {
      if (!tipoActivo(aj, tipo) || fin <= ini) return;
      var h = { tipo: tipo, ini: ini, fin: fin, texto: texto.slice(ini, fin), valido: true, origen: 'forma' };
      if (extra) for (var k in extra) h[k] = extra[k];
      c.push(h);
    }
    buscar(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, texto, function (m) { agrega('CORREO', m.index, m.index + m[0].length); });
    buscar(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g, texto, function (m) {
      var ok = ibanValido(m[0]);
      if (ok || /^ES/.test(m[0]) && m[0].replace(/\s/g, '').length === 24) agrega('IBAN', m.index, m.index + m[0].length, { valido: ok });
    });
    buscar(/\b\d(?:[ -]?\d){12,18}\b/g, texto, function (m) { if (luhnValido(m[0])) agrega('TARJETA', m.index, m.index + m[0].length); });
    buscar(/\b\d{1,2}(?:\.?\d{3}){2}-[\dkK]\b/g, texto, function (m) { agrega('RUT', m.index, m.index + m[0].length, { valido: rutValido(m[0]) }); });
    buscar(/\b\d{8}[- ]?[A-Za-z]\b/g, texto, function (m) { agrega('DNI', m.index, m.index + m[0].length, { valido: dniValido(m[0]) }); });
    buscar(/\b[XYZxyz][- ]?\d{7}[- ]?[A-Za-z]\b/g, texto, function (m) { agrega('NIE', m.index, m.index + m[0].length, { valido: nieValido(m[0]) }); });
    buscar(/\b[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]\b/g, texto, function (m) { agrega('NIF', m.index, m.index + m[0].length, { valido: null }); });
    // Teléfonos: con prefijo internacional, móviles y fijos de Chile, y números de nueve cifras de España.
    buscar(/(?<![\w+])\+\d{1,3}(?:[ .-]?\(?\d{1,4}\)?){2,5}(?!\d)/g, texto, function (m) {
      var n = soloDigitos(m[0]).length; if (n >= 9 && n <= 15) agrega('TELEFONO', m.index, m.index + m[0].length);
    });
    if (aj.pais !== 'ES') buscar(/(?<![\d$€.,-])(?:9[ -]?\d{4}[ -]?\d{4}|2[ -]?2\d{3}[ -]?\d{4})(?![\d.,]\d|\d)/g, texto, function (m) { agrega('TELEFONO', m.index, m.index + m[0].length); });
    if (aj.pais !== 'CL') buscar(/(?<![\d$€.,-])[6789]\d{2}[ -]?\d{2,3}[ -]?\d{2,3}(?:[ -]?\d{2})?(?![\d.,]\d|\d)/g, texto, function (m) {
      if (soloDigitos(m[0]).length === 9) agrega('TELEFONO', m.index, m.index + m[0].length);
    });
    buscar(new RegExp('(?<![' + MAY + MIN + '\\d])(?:Calle|C\\/|Avenida|Avda\\.?|Av\\.?|Pasaje|Psje\\.?|Paseo|Plaza|Camino|Ronda|Travesía|Carrera)[ \\t]+(?:[' + MAY + MIN + '0-9][' + MAY + MIN + "0-9.'º]*[ \\t]+){0,5}?(?:(?:N[°ºo]\\.?|#|n\\.º)[ \\t]*)?\\d{1,5}(?!\\d)(?:,?[ \\t]*(?:depto\\.?|dpto\\.?|departamento|oficina|of\\.|piso|local|casa|puerta)[ \\t]*[0-9A-Za-zº]{1,5})?", 'gi'), texto, function (m) { agrega('DIRECCION', m.index, m.index + m[0].length); });
    // Nombres que siguen a un tratamiento o a un saludo.
    buscar(new RegExp('(?:(?<![' + MAY + MIN + '])(?:Sr|Sra|Srta|Dr|Dra|Dña)\\.|(?<![' + MAY + MIN + '])(?:[Dd]on|[Dd]oña|[Ss]eñor|[Ss]eñora|[Ss]eñorita|[Ee]stimad[oa]|[Hh]ola|[Cc]lient[ea]|[Pp]aciente|[Aa]tentamente,?|[Ss]aludos,?|[Ff]irmado:?|[Nn]ombre:?|[Tt]itular:?|[Cc]ontacto:?))\\s+(?:(?:Sr|Sra|Srta|Dr|Dra|Dña)\\.\\s*|(?:[Dd]on|[Dd]oña|[Ss]eñor|[Ss]eñora|[Ss]eñorita)\\s+)?(' + NOMBRE + ')', 'g'), texto, function (m) {
      var ini = m.index + m[0].length - m[1].length, palabras = m[1].split(/[ \t]+/);
      while (palabras.length && NO_NOMBRE.indexOf(plegar(palabras[0])) >= 0) { ini += palabras[0].length + 1; palabras.shift(); }
      if (palabras.length) agrega('PERSONA', ini, m.index + m[0].length, { origen: 'tratamiento' });
    });
    if (tipoActivo(aj, 'NUMERO')) buscar(/(?<![\d.,])\d{7,}(?![\d.,]\d|\d)/g, texto, function (m) { agrega('NUMERO', m.index, m.index + m[0].length); });
    return c;
  }

  // ---------- Diccionario propio (nombres de clientes, empresas y otros términos) ----------
  function terminoVacio() { return { id: '', termino: '', tipo: 'PERSONA' }; }
  function nuevoId() { return 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function limpiarTermino(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  // Una persona con tres o más palabras también se reconoce sin su último apellido.
  function variantes(t) {
    var base = limpiarTermino(t.termino), v = [base];
    if (t.tipo === 'PERSONA') { var p = base.split(' '); if (p.length >= 3) v.push(p.slice(0, -1).join(' ')); }
    return v;
  }
  function agregarTermino(dic, termino, tipo) {
    var t = limpiarTermino(termino);
    if (t.length < 3) return { ok: false, motivo: 'Escribe al menos 3 letras.' };
    if (!TIPOS[tipo] || TIPOS[tipo].prioridad !== 100) tipo = 'DATO';
    var k = plegar(t);
    for (var i = 0; i < dic.length; i++) if (plegar(dic[i].termino) === k) return { ok: false, motivo: 'Ya está en tu lista.' };
    var nuevo = { id: nuevoId(), termino: t, tipo: tipo };
    dic.push(nuevo);
    return { ok: true, termino: nuevo };
  }
  function detectarDiccionario(texto, dic, aj) {
    var c = [], plano = plegar(texto);
    dic.forEach(function (t) {
      if (!tipoActivo(aj, t.tipo)) return;
      variantes(t).forEach(function (v) {
        var re = new RegExp(plegar(v).split(' ').map(escaparRegex).join('\\s+'), 'g');
        buscar(re, plano, function (m) {
          var ini = m.index, fin = ini + m[0].length;
          if (esLetraODigito(plano.charAt(ini - 1)) || esLetraODigito(plano.charAt(fin))) return;
          c.push({ tipo: t.tipo, ini: ini, fin: fin, texto: texto.slice(ini, fin), valido: true, origen: 'lista', idTermino: t.id });
        });
      });
    });
    return c;
  }

  // ---------- Sugerencias: posibles nombres que no se ocultan solos ----------
  function sugerencias(texto, hallazgos, dic, aj) {
    var vistos = {}, lista = [];
    var conocidos = {};
    (dic || []).forEach(function (t) { variantes(t).forEach(function (v) { conocidos[plegar(v)] = true; }); });
    ((aj && aj.excepciones) || []).forEach(function (e) { conocidos[plegar(e)] = true; });
    buscar(new RegExp(PALABRA + '(?:[ \\t]+(?:(?:de|del|de la|de los|de las)[ \\t]+)?' + PALABRA + '){1,3}', 'g'), texto, function (m) {
      var ini = m.index, palabras = m[0].split(/[ \t]+/);
      while (palabras.length && INICIOS.indexOf(plegar(palabras[0])) >= 0) { ini += palabras[0].length + 1; palabras.shift(); }
      if (palabras.length < 2) return;
      var fin = m.index + m[0].length, t = texto.slice(ini, fin), k = plegar(t);
      if (conocidos[k]) return;
      for (var i = 0; i < hallazgos.length; i++) if (ini < hallazgos[i].fin && fin > hallazgos[i].ini) return;
      if (vistos[k]) { vistos[k].veces++; return; }
      vistos[k] = { texto: t, veces: 1 }; lista.push(vistos[k]);
    });
    return lista;
  }

  // ---------- Detector opcional de nombres con un modelo local ----------
  // El modelo entrega piezas en minúscula y sin tildes («cam», «##ila»). Se unen en palabras de nombre y apellido.
  function palabrasNer(tokens) {
    var pal = [];
    (tokens || []).forEach(function (t) {
      var e = String((t && (t.entity || t.entity_group)) || '').toUpperCase(), w = String((t && t.word) || '');
      if (!/GIVEN_NAME|SURNAME|PER/.test(e) || !w) return;
      if (/^##/.test(w) && pal.length) pal[pal.length - 1] += w.slice(2);
      else pal.push(w.replace(/^##|^▁/, ''));
    });
    return pal.filter(function (p) { return p.length >= 2; });
  }
  // Busca esas palabras en el texto original, en orden, y une las que van seguidas («Camila» + «Fuentes»).
  // Solo cuenta las que empiezan con mayúscula en el texto: así no se sugieren palabras comunes.
  function ubicarNombres(texto, palabras) {
    var plano = plegar(texto), cursor = 0, spans = [];
    (palabras || []).forEach(function (p) {
      var re = new RegExp(escaparRegex(plegar(p)), 'g'), m;
      re.lastIndex = cursor;
      while ((m = re.exec(plano))) {
        var ini = m.index, fin = ini + m[0].length;
        if (esLetraODigito(plano.charAt(ini - 1))) continue;
        while (esLetraODigito(plano.charAt(fin))) fin++;
        if (!/^[A-ZÁÉÍÓÚÑÜ]/.test(texto.charAt(ini))) continue;
        spans.push({ ini: ini, fin: fin }); cursor = fin; break;
      }
    });
    spans.sort(function (a, b) { return a.ini - b.ini; });
    var unidos = [];
    spans.forEach(function (s) {
      var u = unidos[unidos.length - 1];
      if (u && s.ini <= u.fin) { u.fin = Math.max(u.fin, s.fin); return; }
      if (u && /^[ \t]+(?:(?:de|del|de la|de los|de las)[ \t]+)?$/i.test(texto.slice(u.fin, s.ini))) { u.fin = s.fin; return; }
      unidos.push({ ini: s.ini, fin: s.fin });
    });
    return unidos.map(function (s) { return { texto: texto.slice(s.ini, s.fin), ini: s.ini, fin: s.fin }; });
  }
  // Agrega a las sugerencias los nombres del modelo que no estén ya ocultos ni descartados.
  function sumarSugerenciasNer(res, texto, encontrados, dic, aj) {
    var conocidos = {};
    (res.sugerencias || []).forEach(function (s) { conocidos[plegar(s.texto)] = s; });
    (dic || []).forEach(function (t) { variantes(t).forEach(function (v) { conocidos[plegar(v)] = true; }); });
    ((aj && aj.excepciones) || []).forEach(function (e) { conocidos[plegar(e)] = true; });
    var nuevos = 0;
    (encontrados || []).forEach(function (n) {
      var k = plegar(n.texto);
      if (conocidos[k]) return;
      if ((res.hallazgos || []).some(function (h) { return n.ini < h.fin && n.fin > h.ini; })) return;
      var s = { texto: n.texto, veces: 1, origen: 'modelo' }; conocidos[k] = s; res.sugerencias.push(s); nuevos++;
    });
    return nuevos;
  }

  // ---------- Mapa de marcadores («llave») ----------
  function mapaVacio() { return { entradas: [], cont: {} }; }
  function claveDe(h) {
    if (h.idTermino) return 'L:' + h.idTermino;
    if (h.tipo === 'CORREO') return 'CORREO:' + h.texto.toLowerCase();
    if (h.tipo === 'TELEFONO') { var d = soloDigitos(h.texto); return 'TELEFONO:' + (d.length > 9 ? d.slice(-9) : d); }
    if (h.tipo === 'RUT' || h.tipo === 'DNI' || h.tipo === 'NIE' || h.tipo === 'NIF' || h.tipo === 'IBAN') return h.tipo + ':' + h.texto.replace(/[\s.\-]/g, '').toUpperCase();
    if (h.tipo === 'TARJETA' || h.tipo === 'NUMERO') return h.tipo + ':' + soloDigitos(h.texto);
    return h.tipo + ':' + plegar(h.texto).replace(/\s+/g, ' ');
  }
  function marcadorPara(mapa, h) {
    var k = claveDe(h);
    for (var i = 0; i < mapa.entradas.length; i++) if (mapa.entradas[i].clave === k) return mapa.entradas[i].token;
    var n = (mapa.cont[h.tipo] || 0) + 1; mapa.cont[h.tipo] = n;
    var token = '[' + h.tipo + '_' + n + ']';
    mapa.entradas.push({ token: token, tipo: h.tipo, original: h.texto, clave: k });
    return token;
  }

  // ---------- Limpiar ----------
  function resolver(candidatos) {
    var orden = candidatos.slice().sort(function (a, b) {
      return (TIPOS[b.tipo].prioridad - TIPOS[a.tipo].prioridad) || ((b.fin - b.ini) - (a.fin - a.ini)) || (a.ini - b.ini);
    });
    var ok = [];
    orden.forEach(function (h) {
      for (var i = 0; i < ok.length; i++) if (h.ini < ok[i].fin && h.fin > ok[i].ini) return;
      ok.push(h);
    });
    return ok.sort(function (a, b) { return a.ini - b.ini; });
  }
  function limpiar(texto, opciones) {
    opciones = opciones || {};
    texto = String(texto == null ? '' : texto);
    var aj = opciones.ajustes || ajustesVacios(), dic = opciones.diccionario || [];
    var mapa = opciones.mapa ? JSON.parse(JSON.stringify(opciones.mapa)) : mapaVacio();
    var exc = {}; (aj.excepciones || []).forEach(function (e) { exc[plegar(limpiarTermino(e))] = true; });
    var cand = detectarDiccionario(texto, dic, aj).concat(detectar(texto, aj)).filter(function (h) { return !exc[plegar(limpiarTermino(h.texto))]; });
    var hall = resolver(cand), salida = '', pos = 0, conteos = {};
    hall.forEach(function (h) {
      h.token = marcadorPara(mapa, h);
      salida += texto.slice(pos, h.ini) + h.token; pos = h.fin;
      conteos[h.tipo] = (conteos[h.tipo] || 0) + 1;
    });
    salida += texto.slice(pos);
    return { texto: salida, hallazgos: hall, mapa: mapa, conteos: conteos, total: hall.length, sugerencias: sugerencias(texto, hall, dic, aj), sinValidar: hall.filter(function (h) { return h.valido === false; }).length };
  }
  function resumenConteos(conteos) {
    var SIGLA = { IBAN: 'cuenta (IBAN)', RUT: 'RUT', DNI: 'DNI', NIE: 'NIE', NIF: 'NIF de empresa' };
    return ORDEN_TIPOS.filter(function (t) { return conteos[t]; }).map(function (t) { return conteos[t] + ' ' + (conteos[t] === 1 ? (SIGLA[t] || TIPOS[t].nombre.toLowerCase()) : TIPOS[t].plural); }).join(', ');
  }

  // ---------- Restaurar ----------
  // Tolera lo que los chats suelen cambiar: minúsculas, espacio o guion en vez de guion bajo y barras de escape de Markdown.
  var RE_TOKEN = /\\?\[\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]{3,10})\s*\\?[_ -]\s*(\d{1,4})\s*\\?\]/g;
  function normalizarToken(tipo, n) { return '[' + plegar(tipo).toUpperCase() + '_' + Number(n) + ']'; }
  function restaurar(texto, mapa) {
    texto = String(texto == null ? '' : texto);
    var idx = {}, usados = {}, desconocidos = [], repuestos = 0;
    ((mapa && mapa.entradas) || []).forEach(function (e) { idx[e.token] = e; });
    var salida = texto.replace(RE_TOKEN, function (todo, tipo, n) {
      var tk = normalizarToken(tipo, n);
      if (idx[tk]) { usados[tk] = true; repuestos++; return idx[tk].original; }
      if (TIPOS[plegar(tipo).toUpperCase()] && desconocidos.indexOf(tk) < 0) desconocidos.push(tk);
      return todo;
    });
    var faltantes = ((mapa && mapa.entradas) || []).filter(function (e) { return !usados[e.token]; }).map(function (e) { return e.token; });
    return { texto: salida, repuestos: repuestos, desconocidos: desconocidos, faltantes: faltantes };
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

  var COL_PERSONA = ['nombre completo', 'nombre y apellidos', 'nombre', 'name', 'full name', 'cliente', 'contacto', 'customer', 'paciente', 'titular', 'first name', 'billing first name'];
  var COL_APELLIDO = ['apellidos', 'apellido', 'last name', 'surname', 'billing last name'];
  var COL_EMPRESA = ['empresa', 'razon social', 'compania', 'company', 'organizacion', 'billing company'];
  function colDe(enc, nombres) { for (var i = 0; i < nombres.length; i++) { var j = enc.indexOf(nombres[i]); if (j >= 0) return j; } return -1; }
  // Carga una lista de clientes: detecta las columnas de nombre, apellidos y empresa; si no hay encabezado conocido, toma la primera columna.
  function importarDiccionario(txt, dic) {
    var filas = leerCSV(txt), r = { agregados: 0, repetidos: 0, descartados: 0, columnas: [] };
    if (!filas.length) return r;
    var enc = filas[0].map(function (x) { return plegar(limpiarTermino(x)); });
    var cN = colDe(enc, COL_PERSONA), cA = colDe(enc, COL_APELLIDO), cE = colDe(enc, COL_EMPRESA);
    var conEnc = cN >= 0 || cE >= 0, datos = conEnc ? filas.slice(1) : filas;
    if (!conEnc) cN = 0;
    if (cN >= 0) r.columnas.push(conEnc ? filas[0][cN] : 'primera columna');
    if (cA >= 0) r.columnas.push(filas[0][cA]);
    if (cE >= 0) r.columnas.push(filas[0][cE]);
    function mete(v, tipo) {
      var t = limpiarTermino(v);
      if (!t) return;
      if (t.length < 3 || /^[\d\s.,-]+$/.test(t) || /@/.test(t)) { r.descartados++; return; }
      var x = agregarTermino(dic, t, tipo);
      if (x.ok) r.agregados++; else r.repetidos++;
    }
    datos.forEach(function (f) {
      if (cN >= 0) mete((f[cN] || '') + (cA >= 0 && f[cA] ? ' ' + f[cA] : ''), 'PERSONA');
      if (cE >= 0) mete(f[cE], 'EMPRESA');
    });
    return r;
  }
  function exportarDiccionarioCSV(dic) {
    return aCSV([['termino', 'tipo']].concat(dic.map(function (t) { return [t.termino, TIPOS[t.tipo].nombre]; })));
  }

  // ---------- Tablas (CSV y planillas): limpiar por columna ----------
  // Cada columna tiene un modo: DEJAR (se copia igual), QUITAR (no sale), BUSCAR (se buscan datos dentro de cada celda)
  // o un tipo (PERSONA, CORREO, RUT…), que cambia la celda entera por un marcador.
  var MODOS_COL = ['DEJAR', 'QUITAR', 'BUSCAR'];
  var ENC_TIPO = [
    ['CORREO', ['correo', 'email', 'e-mail', 'mail', 'correo electronico']],
    ['RUT', ['rut', 'run', 'rut cliente', 'rut empresa']],
    ['DNI', ['dni', 'nif', 'dni/nie', 'nif/nie', 'documento', 'documento de identidad', 'cedula']],
    ['NIE', ['nie']],
    ['TELEFONO', ['telefono', 'tel', 'tel.', 'movil', 'celular', 'fono', 'whatsapp', 'phone', 'billing phone', 'telefono movil']],
    ['DIRECCION', ['direccion', 'domicilio', 'direccion de despacho', 'direccion de envio', 'address', 'billing address 1', 'shipping address 1', 'calle']],
    ['IBAN', ['iban', 'cuenta', 'cuenta bancaria', 'numero de cuenta', 'n de cuenta']],
    ['TARJETA', ['tarjeta', 'numero de tarjeta', 'card']],
    ['EMPRESA', COL_EMPRESA],
    ['PERSONA', COL_PERSONA.concat(COL_APELLIDO, ['nombres', 'apellido paterno', 'apellido materno', 'trabajador', 'empleado', 'alumno', 'socio', 'shipping first name', 'shipping last name', 'nombre cliente', 'nombre del cliente', 'responsable'])]
  ];
  function tipoPorEncabezado(enc) {
    var k = plegar(limpiarTermino(enc)).replace(/[_:]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!k) return null;
    for (var i = 0; i < ENC_TIPO.length; i++) if (ENC_TIPO[i][1].indexOf(k) >= 0) return ENC_TIPO[i][0];
    return null;
  }
  function ancho(filas) { var n = 0; filas.forEach(function (f) { if (f.length > n) n = f.length; }); return n; }
  // Mira el encabezado y una muestra de celdas para sugerir el modo de cada columna.
  function analizarTabla(filas, opciones) {
    opciones = opciones || {};
    var aj = opciones.ajustes || ajustesVacios(), dic = opciones.diccionario || [];
    var conEnc = opciones.encabezado !== false, n = ancho(filas), datos = conEnc ? filas.slice(1) : filas, muestra = datos.slice(0, 300);
    var cols = [];
    for (var c = 0; c < n; c++) {
      var nombre = conEnc ? limpiarTermino(filas[0][c]) || 'Columna ' + (c + 1) : 'Columna ' + (c + 1);
      var llenas = 0, enteras = {}, conDatos = 0, largo = 0, ejemplos = [];
      muestra.forEach(function (f) {
        var v = String(f[c] == null ? '' : f[c]).trim();
        if (!v) return;
        llenas++; largo += v.length;
        if (ejemplos.length < 3) ejemplos.push(v.length > 40 ? v.slice(0, 40) + '…' : v);
        var r = resolver(detectarDiccionario(v, dic, aj).concat(detectar(v, aj)));
        if (r.length) conDatos++;
        if (r.length === 1 && r[0].ini === 0 && r[0].fin === v.length) enteras[r[0].tipo] = (enteras[r[0].tipo] || 0) + 1;
      });
      var porEnc = conEnc ? tipoPorEncabezado(nombre) : null, mejor = null;
      for (var t in enteras) if (!mejor || enteras[t] > enteras[mejor]) mejor = t;
      var modo = 'DEJAR', motivo = 'No se vieron datos personales en la muestra.';
      if (porEnc && tipoActivo(aj, porEnc)) { modo = porEnc; motivo = 'Por el nombre de la columna.'; }
      else if (mejor && enteras[mejor] >= Math.max(1, llenas * 0.6)) { modo = mejor; motivo = enteras[mejor] + ' de ' + llenas + ' celdas son ' + TIPOS[mejor].plural + '.'; }
      else if (conDatos) { modo = 'BUSCAR'; motivo = conDatos + ' de ' + llenas + ' celdas traen datos personales dentro.'; }
      else if (llenas && largo / llenas > 40) { modo = 'BUSCAR'; motivo = 'Es texto libre: puede nombrar personas.'; }
      cols.push({ indice: c, nombre: nombre, modo: modo, motivo: motivo, llenas: llenas, ejemplos: ejemplos });
    }
    return { columnas: cols, filas: datos.length, encabezado: conEnc };
  }
  function modoValido(m) { return MODOS_COL.indexOf(m) >= 0 || TIPOS.hasOwnProperty(m); }
  function limpiarTabla(filas, modos, opciones) {
    opciones = opciones || {};
    var aj = opciones.ajustes || ajustesVacios(), dic = opciones.diccionario || [];
    var mapa = opciones.mapa ? JSON.parse(JSON.stringify(opciones.mapa)) : mapaVacio();
    var conEnc = opciones.encabezado !== false, n = ancho(filas), conteos = {}, total = 0, celdas = 0;
    var m = []; for (var c = 0; c < n; c++) m.push(modoValido(modos[c]) ? modos[c] : 'DEJAR');
    function suma(t, k) { conteos[t] = (conteos[t] || 0) + k; total += k; }
    var salida = filas.map(function (f, i) {
      var fila = [];
      for (var c = 0; c < n; c++) {
        var v = f[c] == null ? '' : String(f[c]);
        if (m[c] === 'QUITAR') continue;
        if ((conEnc && i === 0) || m[c] === 'DEJAR' || !v.trim()) { fila.push(v); continue; }
        if (m[c] === 'BUSCAR') {
          var r = limpiar(v, { ajustes: aj, diccionario: dic, mapa: mapa });
          mapa = r.mapa; if (r.total) { celdas++; for (var t in r.conteos) suma(t, r.conteos[t]); }
          fila.push(r.texto); continue;
        }
        var lim = limpiarTermino(v), hl = null;
        var d = detectarDiccionario(lim, dic, aj).filter(function (x) { return x.ini === 0 && x.fin === lim.length; });
        hl = d.length ? d[0] : { tipo: m[c], texto: lim };
        fila.push(marcadorPara(mapa, hl)); celdas++; suma(hl.tipo, 1);
      }
      return fila;
    });
    return { filas: salida, mapa: mapa, conteos: conteos, total: total, celdas: celdas };
  }
  // Repone los datos en una planilla que vuelve del chat de IA, celda por celda.
  function restaurarTabla(filas, mapa) {
    var repuestos = 0, desconocidos = [];
    var salida = filas.map(function (f) {
      return f.map(function (v) {
        var r = restaurar(v, mapa); repuestos += r.repuestos;
        r.desconocidos.forEach(function (d) { if (desconocidos.indexOf(d) < 0) desconocidos.push(d); });
        return r.texto;
      });
    });
    return { filas: salida, repuestos: repuestos, desconocidos: desconocidos };
  }
  // Ordena el texto que sale de un PDF o un Word: sin espacios al final, sin saltos de más y sin guiones de corte de línea.
  function ordenarTextoExtraido(s) {
    return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/([a-záéíóúñ])-\n([a-záéíóúñ])/g, '$1$2').replace(/\n{3,}/g, '\n\n').trim();
  }
  // Une los fragmentos de texto de una página de PDF (pdf.js entrega trozos con su posición vertical).
  function unirFragmentosPdf(items) {
    var s = '', yAnt = null;
    (items || []).forEach(function (it) {
      if (!it || typeof it.str !== 'string') return;
      var y = it.transform ? Math.round(it.transform[5]) : null;
      if (yAnt !== null && y !== null && Math.abs(y - yAnt) > 2) s += '\n';
      else if (s && !/\s$/.test(s) && it.str && !/^\s/.test(it.str)) s += ' ';
      s += it.str; if (it.hasEOL) { s += '\n'; y = null; }
      yAnt = y;
    });
    return s;
  }

  // ---------- Equipo: inventario de herramientas de IA, personas y formación ----------
  var PLANES = { GRATIS: 'Gratis o personal', PAGO: 'De pago individual', EMPRESA: 'Plan de empresa o equipo', NOSE: 'No sé' };
  var ENTRENA = { SI: 'Sí', NO: 'No', NOSE: 'No sé' };
  var DATOS_PERMITIDOS = { NINGUNO: 'Nada de clientes ni del equipo', LIMPIOS: 'Solo textos limpiados (con marcadores)', INTERNOS: 'Información interna sin datos personales', TODO: 'Sin restricción' };
  function equipoVacio() { return { herramientas: [], personas: [], formaciones: [] }; }
  function opcion(v, lista, def) { return lista.hasOwnProperty(v) ? v : def; }
  function fechaISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
  function herramientaIA(x) {
    x = x || {};
    return { id: typeof x.id === 'string' && x.id ? x.id : nuevoId(), nombre: limpiarTermino(x.nombre), uso: limpiarTermino(x.uso), responsable: limpiarTermino(x.responsable),
      plan: opcion(x.plan, PLANES, 'NOSE'), entrena: opcion(x.entrena, ENTRENA, 'NOSE'), datos: opcion(x.datos, DATOS_PERMITIDOS, 'LIMPIOS'),
      autorizada: x.autorizada !== false, revisada: fechaISO(x.revisada) };
  }
  function personaEquipo(x) { x = x || {}; return { id: typeof x.id === 'string' && x.id ? x.id : nuevoId(), nombre: limpiarTermino(x.nombre), rol: limpiarTermino(x.rol) }; }
  function formacion(x) {
    x = x || {};
    return { id: typeof x.id === 'string' && x.id ? x.id : nuevoId(), fecha: fechaISO(x.fecha), tema: limpiarTermino(x.tema), horas: Math.max(0, Math.round((Number(x.horas) || 0) * 10) / 10),
      asistentes: Array.isArray(x.asistentes) ? x.asistentes.filter(function (a) { return typeof a === 'string'; }) : [] };
  }
  function leerEquipo(e) {
    var r = equipoVacio(); e = e || {};
    (Array.isArray(e.herramientas) ? e.herramientas : []).forEach(function (x) { var h = herramientaIA(x); if (h.nombre) r.herramientas.push(h); });
    (Array.isArray(e.personas) ? e.personas : []).forEach(function (x) { var p = personaEquipo(x); if (p.nombre) r.personas.push(p); });
    var ids = {}; r.personas.forEach(function (p) { ids[p.id] = true; });
    (Array.isArray(e.formaciones) ? e.formaciones : []).forEach(function (x) { var f = formacion(x); f.asistentes = f.asistentes.filter(function (a) { return ids[a]; }); if (f.fecha && f.tema) r.formaciones.push(f); });
    return r;
  }
  function diasEntre(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  // Riesgo de una herramienta según su plan, si entrena con lo que se escribe y qué datos se permiten.
  function riesgoHerramienta(h) {
    var abierto = h.datos === 'TODO', personal = h.plan === 'GRATIS' || h.plan === 'NOSE', entrena = h.entrena !== 'NO';
    if (!h.autorizada) return { nivel: 'alto', motivo: 'No está autorizada: si alguien la usa, nadie revisa qué datos recibe.' };
    if (abierto && entrena) return { nivel: 'alto', motivo: 'Se permite pegar todo y ' + (h.entrena === 'SI' ? 'puede usar lo escrito para entrenar.' : 'no se sabe si usa lo escrito para entrenar.') };
    if (abierto) return { nivel: 'medio', motivo: 'Se permite pegar todo: conviene limitarlo a textos limpiados.' };
    if (personal && entrena) return { nivel: 'medio', motivo: 'Cuenta gratis o personal que ' + (h.entrena === 'SI' ? 'usa' : 'podría usar') + ' lo escrito para entrenar: revisa su configuración.' };
    return { nivel: 'bajo', motivo: 'Datos acotados y condiciones conocidas.' };
  }
  function ultimaFormacion(eq, idPersona) {
    var u = '';
    eq.formaciones.forEach(function (f) { if (f.asistentes.indexOf(idPersona) >= 0 && f.fecha > u) u = f.fecha; });
    return u;
  }
  // Lista de pendientes del equipo a una fecha (AAAA-MM-DD): lo que falta ordenar.
  function pendientesEquipo(eq, fecha) {
    var p = [];
    if (!eq.herramientas.length) p.push({ nivel: 'alto', texto: 'Anota qué herramientas de IA usa tu equipo, aunque sea en cuentas personales.' });
    eq.herramientas.forEach(function (h) {
      var r = riesgoHerramienta(h);
      if (r.nivel !== 'bajo') p.push({ nivel: r.nivel, texto: h.nombre + ': ' + r.motivo });
      if (!h.responsable) p.push({ nivel: 'medio', texto: h.nombre + ': no tiene responsable.' });
      if (!h.revisada) p.push({ nivel: 'medio', texto: h.nombre + ': nunca se revisaron sus condiciones de uso de datos.' });
      else if (diasEntre(h.revisada, fecha) > 365) p.push({ nivel: 'medio', texto: h.nombre + ': sus condiciones se revisaron hace más de un año.' });
    });
    if (!eq.personas.length) p.push({ nivel: 'medio', texto: 'Agrega a las personas del equipo que usan IA para llevar su formación.' });
    eq.personas.forEach(function (x) {
      var u = ultimaFormacion(eq, x.id);
      if (!u) p.push({ nivel: 'medio', texto: x.nombre + ': no tiene formación registrada sobre uso de IA.' });
      else if (diasEntre(u, fecha) > 365) p.push({ nivel: 'bajo', texto: x.nombre + ': su última formación fue hace más de un año (' + u + ').' });
    });
    var orden = { alto: 0, medio: 1, bajo: 2 };
    return p.sort(function (a, b) { return orden[a.nivel] - orden[b.nivel]; });
  }
  function exportarHerramientasCSV(eq) {
    return aCSV([['herramienta', 'para qué se usa', 'responsable', 'plan', 'usa lo escrito para entrenar', 'datos permitidos', 'autorizada', 'condiciones revisadas', 'riesgo']].concat(eq.herramientas.map(function (h) {
      return [h.nombre, h.uso, h.responsable, PLANES[h.plan], ENTRENA[h.entrena], DATOS_PERMITIDOS[h.datos], h.autorizada ? 'Sí' : 'No', h.revisada, riesgoHerramienta(h).nivel];
    })));
  }
  function exportarFormacionCSV(eq) {
    var nom = {}; eq.personas.forEach(function (p) { nom[p.id] = p.nombre; });
    var filas = [['fecha', 'tema', 'horas', 'persona', 'rol']];
    eq.formaciones.slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }).forEach(function (f) {
      f.asistentes.forEach(function (a) { var p = eq.personas.filter(function (x) { return x.id === a; })[0]; filas.push([f.fecha, f.tema, f.horas, nom[a], p ? p.rol : '']); });
    });
    return aCSV(filas);
  }
  // Carga herramientas desde un CSV (una por fila; columnas reconocidas: herramienta, uso, responsable).
  function importarHerramientas(txt, eq) {
    var filas = leerCSV(txt), r = { agregadas: 0, repetidas: 0 };
    if (!filas.length) return r;
    var enc = filas[0].map(function (x) { return plegar(limpiarTermino(x)); });
    var cH = colDe(enc, ['herramienta', 'nombre', 'tool', 'aplicacion', 'app']), cU = colDe(enc, ['para que se usa', 'uso', 'para que']), cR = colDe(enc, ['responsable', 'dueno', 'owner']);
    var datos = cH >= 0 ? filas.slice(1) : filas; if (cH < 0) cH = 0;
    datos.forEach(function (f) {
      var n = limpiarTermino(f[cH]); if (!n) return;
      if (eq.herramientas.some(function (h) { return plegar(h.nombre) === plegar(n); })) { r.repetidas++; return; }
      eq.herramientas.push(herramientaIA({ nombre: n, uso: cU >= 0 ? f[cU] : '', responsable: cR >= 0 ? f[cR] : '' })); r.agregadas++;
    });
    return r;
  }

  // ---------- Informe mensual (HTML imprimible, todo escapado) ----------
  function nombreMes(mes) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
    return m ? ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(m[2]) - 1] + ' de ' + m[1] : '';
  }
  function datosInforme(est, mes, fecha) {
    var eq = est.equipo || equipoVacio(), r = resumenRegistro(est.registro, mes);
    var enMes = eq.formaciones.filter(function (f) { return f.fecha.slice(0, 7) === mes; });
    var formadas = eq.personas.filter(function (p) { var u = ultimaFormacion(eq, p.id); return u && diasEntre(u, fecha) <= 365; }).length;
    var riesgos = { alto: 0, medio: 0, bajo: 0 }; eq.herramientas.forEach(function (h) { riesgos[riesgoHerramienta(h).nivel]++; });
    return { mes: mes, nombreMes: nombreMes(mes), fecha: fecha, negocio: limpiarTermino((est.politica || {}).negocio), uso: r, herramientas: eq.herramientas.length, riesgos: riesgos,
      personas: eq.personas.length, formadas: formadas, formacionesMes: enMes, horasMes: enMes.reduce(function (s, f) { return s + f.horas * f.asistentes.length; }, 0), pendientes: pendientesEquipo(eq, fecha) };
  }
  function informeHTML(est, mes, fecha) {
    var d = datosInforme(est, mes, fecha), h = htmlSeguro, eq = est.equipo || equipoVacio(), s = '';
    var nom = {}; eq.personas.forEach(function (p) { nom[p.id] = p.nombre; });
    s += '<h2>Informe de uso responsable de IA · ' + h(d.nombreMes) + '</h2>';
    s += '<p>' + (d.negocio ? h(d.negocio) + ' · ' : '') + 'Generado el ' + h(fechaLarga(fecha)) + ' con Antes de Pegar. No contiene textos ni datos personales de clientes: solo cuentas.</p>';
    s += '<h3>1. Datos personales protegidos</h3>';
    s += '<p><b>' + d.uso.limpiezas + '</b> ' + (d.uso.limpiezas === 1 ? 'texto limpiado' : 'textos limpiados') + ' antes de llevarlos a un chat de IA y <b>' + d.uso.datos + '</b> ' + (d.uso.datos === 1 ? 'dato personal ocultado' : 'datos personales ocultados') + '.</p>';
    var tipos = ORDEN_TIPOS.filter(function (t) { return d.uso.porTipo[t]; });
    if (tipos.length) s += '<table><thead><tr><th>Tipo de dato</th><th class="num">Veces ocultado</th></tr></thead><tbody>' + tipos.map(function (t) { return '<tr><td>' + h(TIPOS[t].nombre) + '</td><td class="num">' + d.uso.porTipo[t] + '</td></tr>'; }).join('') + '</tbody></table>';
    var dest = Object.keys(d.uso.porDestino);
    if (dest.length) s += '<p>Herramientas de destino: ' + dest.map(function (k) { return h(k) + ' (' + d.uso.porDestino[k] + ')'; }).join(', ') + '.</p>';
    s += '<h3>2. Herramientas de IA en uso</h3>';
    if (!eq.herramientas.length) s += '<p>No hay herramientas registradas.</p>';
    else s += '<table><thead><tr><th>Herramienta</th><th>Uso</th><th>Responsable</th><th>Plan</th><th>Datos permitidos</th><th>Riesgo</th></tr></thead><tbody>' + eq.herramientas.map(function (x) {
      return '<tr><td>' + h(x.nombre) + (x.autorizada ? '' : ' (no autorizada)') + '</td><td>' + h(x.uso || '—') + '</td><td>' + h(x.responsable || '—') + '</td><td>' + h(PLANES[x.plan]) + '</td><td>' + h(DATOS_PERMITIDOS[x.datos]) + '</td><td>' + h(riesgoHerramienta(x).nivel) + '</td></tr>';
    }).join('') + '</tbody></table>';
    s += '<h3>3. Formación del equipo</h3>';
    s += '<p><b>' + d.formadas + '</b> de <b>' + d.personas + '</b> ' + (d.personas === 1 ? 'persona tiene' : 'personas tienen') + ' formación sobre uso de IA en los últimos doce meses. ';
    s += 'Este mes: ' + d.formacionesMes.length + (d.formacionesMes.length === 1 ? ' sesión' : ' sesiones') + ' y ' + d.horasMes + ' horas por persona en total.</p>';
    if (d.formacionesMes.length) s += '<table><thead><tr><th>Fecha</th><th>Tema</th><th class="num">Horas</th><th>Asistentes</th></tr></thead><tbody>' + d.formacionesMes.map(function (f) {
      return '<tr><td>' + h(f.fecha) + '</td><td>' + h(f.tema) + '</td><td class="num">' + f.horas + '</td><td>' + h(f.asistentes.map(function (a) { return nom[a]; }).join(', ') || '—') + '</td></tr>';
    }).join('') + '</tbody></table>';
    s += '<h3>4. Pendientes</h3>';
    s += d.pendientes.length ? '<ul>' + d.pendientes.map(function (p) { return '<li><b>' + h(p.nivel) + ':</b> ' + h(p.texto) + '</li>'; }).join('') + '</ul>' : '<p>Sin pendientes.</p>';
    s += '<p class="pie-inf">Este informe ordena información interna. No certifica el cumplimiento de ninguna norma ni reemplaza asesoría legal.</p>';
    return s;
  }

  // ---------- Registro de uso (sin contenido: solo cuántos datos de cada tipo se ocultaron) ----------
  var DESTINOS = ['ChatGPT', 'Claude', 'Gemini', 'Copilot', 'Otra herramienta'];
  function entradaRegistro(fechaHora, destino, conteos, caracteres) {
    var c = {}, total = 0;
    ORDEN_TIPOS.forEach(function (t) { if (conteos && conteos[t]) { c[t] = conteos[t]; total += conteos[t]; } });
    return { fecha: fechaHora, destino: DESTINOS.indexOf(destino) >= 0 ? destino : 'Otra herramienta', conteos: c, total: total, caracteres: Number(caracteres) || 0 };
  }
  function resumenRegistro(reg, mes) {
    var r = { limpiezas: 0, datos: 0, porTipo: {}, porDestino: {}, sinDatos: 0 };
    (reg || []).forEach(function (e) {
      if (mes && String(e.fecha).slice(0, 7) !== mes) return;
      r.limpiezas++; r.datos += e.total; if (!e.total) r.sinDatos++;
      r.porDestino[e.destino] = (r.porDestino[e.destino] || 0) + 1;
      for (var t in e.conteos) r.porTipo[t] = (r.porTipo[t] || 0) + e.conteos[t];
    });
    return r;
  }
  function exportarRegistroCSV(reg) {
    var enc = ['fecha', 'destino', 'caracteres', 'datos ocultados'].concat(ORDEN_TIPOS.map(function (t) { return TIPOS[t].nombre; }));
    return aCSV([enc].concat((reg || []).map(function (e) {
      return [e.fecha, e.destino, e.caracteres, e.total].concat(ORDEN_TIPOS.map(function (t) { return e.conteos[t] || 0; }));
    })));
  }

  // ---------- Política de uso de IA (borrador) ----------
  function politicaVacia() { return { negocio: '', responsable: '', herramientas: '', revisa: true, cuentasEmpresa: false, fecha: '' }; }
  function fechaLarga(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!m) return '';
    return Number(m[3]) + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(m[2]) - 1] + ' de ' + m[1];
  }
  function politica(p) {
    var neg = limpiarTermino(p.negocio) || '[nombre del negocio]', resp = limpiarTermino(p.responsable) || '[persona responsable]';
    var herr = String(p.herramientas || '').split(/[,;\n]/).map(limpiarTermino).filter(Boolean);
    var L = [];
    L.push('USO DE HERRAMIENTAS DE INTELIGENCIA ARTIFICIAL EN ' + neg.toUpperCase());
    L.push('Vigente desde el ' + (fechaLarga(p.fecha) || '[fecha]') + '. Responsable: ' + resp + '.');
    L.push('');
    L.push('1. Para qué sirve este documento');
    L.push('En ' + neg + ' usamos asistentes de inteligencia artificial para redactar, resumir, traducir y ordenar información. Este documento dice con qué herramientas, con qué datos y con qué cuidados.');
    L.push('');
    L.push('2. Herramientas que se pueden usar');
    L.push(herr.length ? herr.map(function (h) { return '- ' + h; }).join('\n') : '- [lista de herramientas autorizadas]');
    L.push(p.cuentasEmpresa ? 'Se usan con la cuenta de la empresa, no con cuentas personales.' : 'Quien quiera usar otra herramienta lo consulta antes con ' + resp + '.');
    L.push('');
    L.push('3. Lo que nunca se pega en un chat de IA');
    L.push('- Nombres, RUT, DNI o NIE, correos, teléfonos y direcciones de clientes, proveedores o personas del equipo.');
    L.push('- Números de cuenta, tarjetas, claves y contraseñas.');
    L.push('- Datos de salud, sueldos, contratos y cualquier documento marcado como confidencial.');
    L.push('');
    L.push('4. Cómo se trabaja con textos que traen datos personales');
    L.push('Antes de pegar un texto se ocultan los datos personales con marcadores (por ejemplo [PERSONA_1] o [CORREO_1]). La respuesta se completa después, en el equipo de quien la pidió. La herramienta gratuita Antes de Pegar hace los dos pasos sin enviar el texto a ningún servidor.');
    L.push('');
    L.push('5. Revisión');
    L.push(p.revisa ? 'Todo texto generado con IA lo lee una persona antes de enviarlo a un cliente o publicarlo. La IA se equivoca: cifras, fechas, nombres y citas se comprueban.' : 'Quien usa la IA responde por lo que envía: cifras, fechas, nombres y citas se comprueban.');
    L.push('');
    L.push('6. Si algo sale mal');
    L.push('Si alguien pega por error datos personales en una herramienta de IA, avisa el mismo día a ' + resp + ' para evaluar qué hacer.');
    L.push('');
    L.push('Borrador generado con Antes de Pegar (Laboratorio Pymes de LAURA). Es un punto de partida: no reemplaza la revisión de un abogado.');
    return L.join('\n');
  }

  // ---------- Respaldo y llave ----------
  function respaldo(estado, fecha) {
    return JSON.stringify({ app: 'antes-de-pegar', version: 2, exportado: fecha, diccionario: estado.diccionario || [], registro: estado.registro || [], ajustes: estado.ajustes || ajustesVacios(), politica: estado.politica || politicaVacia(), equipo: estado.equipo || equipoVacio() }, null, 1);
  }
  function leerRespaldo(txt) {
    var d;
    try { d = JSON.parse(txt); } catch (e) { return { ok: false, motivo: 'El archivo no es un JSON válido.' }; }
    if (!d || d.app !== 'antes-de-pegar' || !Array.isArray(d.diccionario)) return { ok: false, motivo: 'El archivo no es un respaldo de Antes de Pegar.' };
    var aj = ajustesVacios(), a = d.ajustes || {};
    if (['CL', 'ES', 'AMBOS'].indexOf(a.pais) >= 0) aj.pais = a.pais;
    if (a.tipos) ORDEN_TIPOS.forEach(function (t) { if (typeof a.tipos[t] === 'boolean') aj.tipos[t] = a.tipos[t]; });
    if (Array.isArray(a.excepciones)) aj.excepciones = a.excepciones.map(limpiarTermino).filter(Boolean);
    aj.ner = a.ner === true;
    var dic = [];
    d.diccionario.forEach(function (t) { if (t && typeof t.termino === 'string') agregarTermino(dic, t.termino, t.tipo); });
    var reg = (Array.isArray(d.registro) ? d.registro : []).filter(function (e) { return e && typeof e.fecha === 'string'; }).map(function (e) { return entradaRegistro(e.fecha, e.destino, e.conteos, e.caracteres); });
    var pol = politicaVacia(), p = d.politica || {};
    ['negocio', 'responsable', 'herramientas', 'fecha'].forEach(function (k) { if (typeof p[k] === 'string') pol[k] = p[k]; });
    ['revisa', 'cuentasEmpresa'].forEach(function (k) { if (typeof p[k] === 'boolean') pol[k] = p[k]; });
    return { ok: true, estado: { diccionario: dic, registro: reg, ajustes: aj, politica: pol, equipo: leerEquipo(d.equipo) } };
  }
  function exportarLlave(mapa, fecha) { return JSON.stringify({ app: 'antes-de-pegar', llave: 1, exportado: fecha, entradas: mapa.entradas, cont: mapa.cont }, null, 1); }
  function leerLlave(txt) {
    var d;
    try { d = JSON.parse(txt); } catch (e) { return { ok: false, motivo: 'El archivo no es un JSON válido.' }; }
    if (!d || d.app !== 'antes-de-pegar' || !d.llave || !Array.isArray(d.entradas)) return { ok: false, motivo: 'El archivo no es una llave de Antes de Pegar.' };
    var m = mapaVacio();
    d.entradas.forEach(function (e) {
      var x = e && /^\[([A-Z]+)_(\d+)\]$/.exec(e.token || '');
      if (!x || !TIPOS[x[1]] || typeof e.original !== 'string') return;
      m.entradas.push({ token: e.token, tipo: x[1], original: e.original, clave: typeof e.clave === 'string' ? e.clave : x[1] + ':' + plegar(e.original) });
      m.cont[x[1]] = Math.max(m.cont[x[1]] || 0, Number(x[2]));
    });
    return { ok: true, mapa: m };
  }

  // ---------- Ejemplo (personas y datos inventados) ----------
  function ejemplo() {
    return {
      diccionario: [{ termino: 'Rosario Valdivieso Pinto', tipo: 'PERSONA' }, { termino: 'Ferretería El Roble', tipo: 'EMPRESA' }],
      texto: 'Redacta una respuesta amable y breve a este reclamo. Ofrece cambiar el producto o devolver el dinero.\n\n' +
        'De: rosario.valdivieso@correo-ejemplo.cl\nAsunto: Taladro con falla, pedido 48213\n\n' +
        'Hola, soy Rosario Valdivieso, RUT 12.345.678-5. El 24 de noviembre compré un taladro en Ferretería El Roble y llegó con el mandril suelto. ' +
        'Me atendió el Sr. Tomás Arriagada y quedó de llamarme al +56 9 8765 4321, pero nadie llamó. ' +
        'Mi dirección de despacho es Av. Los Aromos 1450, depto 32. Si corresponde devolución, mi cuenta es ES91 2100 0418 4502 0005 1332 ' +
        'y pagué con la tarjeta 4111 1111 1111 1111.\n\nRosario Valdivieso'
    };
  }

  function ejemploTabla() {
    return 'Nombre;Correo;Teléfono;Comuna;Pedido;Monto;Comentario\r\n' +
      'Rosario Valdivieso Pinto;rosario.valdivieso@correo-ejemplo.cl;+56 9 8765 4321;Ñuñoa;48213;45990;Llegó con el mandril suelto. Pide hablar con el Sr. Tomás Arriagada.\r\n' +
      'Martín Oyarzún;m.oyarzun@correo-ejemplo.cl;9 1234 5678;Maipú;48214;12990;Todo bien, muy rápido.\r\n' +
      'Lucía Fernández;lucia.f@correo-ejemplo.es;612 345 678;Valencia;48215;89900;Factura a nombre de su empresa, NIF B12345674.\r\n';
  }
  function ejemploEquipo() {
    var ana = personaEquipo({ nombre: 'Ana (ventas)', rol: 'Ventas' }), luis = personaEquipo({ nombre: 'Luis (bodega)', rol: 'Operaciones' }), eli = personaEquipo({ nombre: 'Elisa (administración)', rol: 'Administración' });
    return {
      herramientas: [
        herramientaIA({ nombre: 'ChatGPT', uso: 'Responder correos y reclamos', responsable: 'Ana (ventas)', plan: 'GRATIS', entrena: 'NOSE', datos: 'LIMPIOS', revisada: '' }),
        herramientaIA({ nombre: 'Gemini', uso: 'Resumir reuniones', responsable: 'Elisa (administración)', plan: 'EMPRESA', entrena: 'NO', datos: 'INTERNOS', revisada: '2026-09-15' }),
        herramientaIA({ nombre: 'Traductor con IA del navegador', uso: 'Traducir fichas de producto', responsable: '', plan: 'GRATIS', entrena: 'NOSE', datos: 'TODO', autorizada: false })
      ],
      personas: [ana, luis, eli],
      formaciones: [formacion({ fecha: '2026-11-20', tema: 'Qué no se pega en un chat de IA y cómo usar Antes de Pegar', horas: 1.5, asistentes: [ana.id, eli.id] })]
    };
  }

  var API = {
    plegar: plegar, htmlSeguro: htmlSeguro, soloDigitos: soloDigitos,
    dvRut: dvRut, rutValido: rutValido, letraDni: letraDni, dniValido: dniValido, nieValido: nieValido, ibanValido: ibanValido, luhnValido: luhnValido,
    TIPOS: TIPOS, ORDEN_TIPOS: ORDEN_TIPOS, DESTINOS: DESTINOS, ajustesVacios: ajustesVacios, tipoActivo: tipoActivo,
    detectar: detectar, detectarDiccionario: detectarDiccionario, sugerencias: sugerencias, resolver: resolver,
    terminoVacio: terminoVacio, agregarTermino: agregarTermino, variantes: variantes,
    mapaVacio: mapaVacio, limpiar: limpiar, restaurar: restaurar, resumenConteos: resumenConteos,
    leerCSV: leerCSV, aCSV: aCSV, importarDiccionario: importarDiccionario, exportarDiccionarioCSV: exportarDiccionarioCSV,
    entradaRegistro: entradaRegistro, resumenRegistro: resumenRegistro, exportarRegistroCSV: exportarRegistroCSV,
    politicaVacia: politicaVacia, politica: politica, fechaLarga: fechaLarga,
    respaldo: respaldo, leerRespaldo: leerRespaldo, exportarLlave: exportarLlave, leerLlave: leerLlave, ejemplo: ejemplo,
    tipoPorEncabezado: tipoPorEncabezado, analizarTabla: analizarTabla, limpiarTabla: limpiarTabla, restaurarTabla: restaurarTabla, ordenarTextoExtraido: ordenarTextoExtraido, unirFragmentosPdf: unirFragmentosPdf, MODOS_COL: MODOS_COL,
    PLANES: PLANES, ENTRENA: ENTRENA, DATOS_PERMITIDOS: DATOS_PERMITIDOS, equipoVacio: equipoVacio, herramientaIA: herramientaIA, personaEquipo: personaEquipo, formacion: formacion, leerEquipo: leerEquipo,
    riesgoHerramienta: riesgoHerramienta, ultimaFormacion: ultimaFormacion, pendientesEquipo: pendientesEquipo, exportarHerramientasCSV: exportarHerramientasCSV, exportarFormacionCSV: exportarFormacionCSV, importarHerramientas: importarHerramientas,
    palabrasNer: palabrasNer, ubicarNombres: ubicarNombres, sumarSugerenciasNer: sumarSugerenciasNer,
    nombreMes: nombreMes, datosInforme: datosInforme, informeHTML: informeHTML, ejemploTabla: ejemploTabla, ejemploEquipo: ejemploEquipo
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.AntesDePegar = API;
})(typeof self !== 'undefined' ? self : this);
