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
      excepciones: [] // textos que nunca se ocultan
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
  var NO_NOMBRE = ['buenas', 'buenos', 'buen', 'equipo', 'todos', 'todas', 'gracias', 'estimado', 'estimada', 'hola', 'saludos', 'atentamente', 'muchas', 'muy', 'señor', 'señora', 'cliente', 'clienta', 'equipo', 'para', 'por', 'como', 'aquí', 'junto', 'adjunto', 'favor', 'cordiales', 'cordialmente', 'quedo', 'nuestro', 'nuestra', 'les', 'te', 'le'];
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
    buscar(new RegExp('(?:(?<![' + MAY + MIN + '])(?:Sr|Sra|Srta|Dr|Dra|Dña)\\.|(?<![' + MAY + MIN + '])(?:[Dd]on|[Dd]oña|[Ss]eñor|[Ss]eñora|[Ss]eñorita|[Ee]stimad[oa]|[Hh]ola|[Cc]lient[ea]|[Pp]aciente|[Aa]tentamente,?|[Ss]aludos,?|[Ff]irmado:?|[Nn]ombre:?|[Tt]itular:?|[Cc]ontacto:?))\\s+(' + NOMBRE + ')', 'g'), texto, function (m) {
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
    return JSON.stringify({ app: 'antes-de-pegar', version: 1, exportado: fecha, diccionario: estado.diccionario || [], registro: estado.registro || [], ajustes: estado.ajustes || ajustesVacios(), politica: estado.politica || politicaVacia() }, null, 1);
  }
  function leerRespaldo(txt) {
    var d;
    try { d = JSON.parse(txt); } catch (e) { return { ok: false, motivo: 'El archivo no es un JSON válido.' }; }
    if (!d || d.app !== 'antes-de-pegar' || !Array.isArray(d.diccionario)) return { ok: false, motivo: 'El archivo no es un respaldo de Antes de Pegar.' };
    var aj = ajustesVacios(), a = d.ajustes || {};
    if (['CL', 'ES', 'AMBOS'].indexOf(a.pais) >= 0) aj.pais = a.pais;
    if (a.tipos) ORDEN_TIPOS.forEach(function (t) { if (typeof a.tipos[t] === 'boolean') aj.tipos[t] = a.tipos[t]; });
    if (Array.isArray(a.excepciones)) aj.excepciones = a.excepciones.map(limpiarTermino).filter(Boolean);
    var dic = [];
    d.diccionario.forEach(function (t) { if (t && typeof t.termino === 'string') agregarTermino(dic, t.termino, t.tipo); });
    var reg = (Array.isArray(d.registro) ? d.registro : []).filter(function (e) { return e && typeof e.fecha === 'string'; }).map(function (e) { return entradaRegistro(e.fecha, e.destino, e.conteos, e.caracteres); });
    var pol = politicaVacia(), p = d.politica || {};
    ['negocio', 'responsable', 'herramientas', 'fecha'].forEach(function (k) { if (typeof p[k] === 'string') pol[k] = p[k]; });
    ['revisa', 'cuentasEmpresa'].forEach(function (k) { if (typeof p[k] === 'boolean') pol[k] = p[k]; });
    return { ok: true, estado: { diccionario: dic, registro: reg, ajustes: aj, politica: pol } };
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
    respaldo: respaldo, leerRespaldo: leerRespaldo, exportarLlave: exportarLlave, leerLlave: leerLlave, ejemplo: ejemplo
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else raiz.AntesDePegar = API;
})(typeof self !== 'undefined' ? self : this);
