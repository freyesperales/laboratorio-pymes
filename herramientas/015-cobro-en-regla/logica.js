/* Cobro en Regla · lógica (sin interfaz). Plataforma 015 del Laboratorio Pymes.
   Facturas impagas entre empresas en Chile y España: cuándo vence cada una, cuánto te deben con el
   interés y la compensación que fija la ley, qué hacer hoy y qué mensaje enviar en cada etapa.
   Chile: Ley 19.983, arts. 2, 2 bis y 2 ter (texto de la Ley 21.131).
   España: Ley 3/2004 de morosidad, arts. 4, 5, 7 y 8, y la negociación previa de la LO 1/2025.
   Funciona en el navegador (window.CobroEnRegla) y en Node (module.exports). */
(function (raiz) {
  'use strict';

  var FUENTES = {
    es_ley: 'https://www.boe.es/buscar/act.php?id=BOE-A-2004-21830',
    es_2026s1: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-27201',
    es_2026s2: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-14327',
    cl_ley: 'https://www.bcn.cl/leychile/navegar?idNorma=1127890',
    cl_tasas: 'https://www.cmfchile.cl/portal/estadisticas/617/w3-channel.html',
    masc: 'https://www.boe.es/buscar/act.php?id=BOE-A-2025-76'
  };

  // Tasas verificadas en el BOE (consultadas el 16-12-2026). Ley 3/2004, art. 7.2: tipo del BCE + 8 puntos.
  var TASAS_ES = [
    { desde: '2026-01-01', hasta: '2026-06-30', tasa: 10.15, nota: 'BOE-A-2025-27201 (BCE 2,15 % + 8)' },
    { desde: '2026-07-01', hasta: '2026-12-31', tasa: 10.40, nota: 'BOE-A-2026-14327 (BCE 2,40 % + 8)' }
  ];

  var PAISES = {
    CL: {
      nombre: 'Chile', moneda: 'CLP', locale: 'es-CL', decimales: 0, plazo: 30, base: 360,
      comisionPct: 1, fijo: 0,
      ley: 'Ley 19.983 (pago a 30 días)',
      reglaInteres: 'interés corriente para operaciones no reajustables en moneda nacional de más de 90 días, de más de 200 UF y hasta 5.000 UF (lo publica la CMF cada mes)',
      reglaExtra: 'comisión fija por recuperación de pagos del 1 % del saldo insoluto (art. 2 ter)'
    },
    ES: {
      nombre: 'España', moneda: 'EUR', locale: 'es-ES', decimales: 2, plazo: 30, base: 365,
      comisionPct: 0, fijo: 40,
      ley: 'Ley 3/2004 de lucha contra la morosidad',
      reglaInteres: 'tipo del BCE más 8 puntos, que el Tesoro publica en el BOE cada semestre (art. 7)',
      reglaExtra: '40 euros fijos por costes de cobro, sin necesidad de pedirlos (art. 8)'
    }
  };

  // ---------- Texto y dinero ----------
  function plegar(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function htmlSeguro(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pais(cod) { return PAISES[cod] || PAISES.CL; }
  function redondear(n, cod) { var f = Math.pow(10, pais(cod).decimales); return Math.round(Number(n || 0) * f) / f; }
  function dinero(n, cod) {
    // formato propio: el separador de miles siempre (es-ES no agrupa los números de 4 cifras)
    var p = pais(cod), v = redondear(n, cod), neg = v < 0;
    var partes = Math.abs(v).toFixed(p.decimales).split('.');
    var s = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (partes[1] ? ',' + partes[1] : '');
    if (neg) s = '-' + s;
    return p.moneda === 'EUR' ? s + ' €' : '$' + s;
  }
  function pct(n) { return String(Math.round(Number(n) * 100) / 100).replace('.', ',') + ' %'; }
  // «$12.990», «12.990», «12,90 €», «1.299,50», «1,299.50»
  function leerMonto(s, cod) {
    if (typeof s === 'number') return isFinite(s) ? s : 0;
    var t = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
    if (!t) return 0;
    var coma = t.lastIndexOf(','), punto = t.lastIndexOf('.');
    if (coma >= 0 && punto >= 0) t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (coma >= 0) t = /,\d{3}$/.test(t) && pais(cod).decimales === 0 ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.');
    else if (punto >= 0) { if (t.split('.').length > 2 || (/\.\d{3}$/.test(t) && pais(cod).decimales === 0)) t = t.replace(/\./g, ''); }
    var v = parseFloat(t);
    return isFinite(v) ? v : 0;
  }
  function leerTasa(s) { var v = parseFloat(String(s == null ? '' : s).replace('%', '').replace(',', '.').trim()); return isFinite(v) ? v : null; }

  // ---------- Fechas (ISO AAAA-MM-DD, en UTC para no depender de la zona horaria) ----------
  function aUTC(iso) { var p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function deUTC(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function esISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(aUTC(s)) && deUTC(aUTC(s)) === s; }
  function dias(a, b) { return Math.round((aUTC(b) - aUTC(a)) / 86400000); }
  function sumarDias(iso, n) { return deUTC(aUTC(iso) + n * 86400000); }
  function hoyISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fechaLarga(iso) {
    if (!esISO(iso)) return '';
    var M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var p = iso.split('-'); return (+p[2]) + ' de ' + M[+p[1] - 1] + ' de ' + p[0];
  }
  function fechaCorta(iso) { if (!esISO(iso)) return ''; var p = iso.split('-'); return p[2] + '-' + p[1] + '-' + p[0]; }
  // «15-12-2026», «15/12/2026», «2026-12-15», «15.12.26», número de serie de Excel
  function leerFecha(s) {
    var t = String(s == null ? '' : s).trim();
    if (!t) return '';
    var m;
    if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return valida(+m[1], +m[2], +m[3]);
    if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { var a = +m[3]; if (a < 100) a += 2000; return valida(a, +m[2], +m[1]); }
    if (/^\d{5}(\.\d+)?$/.test(t)) { var n = Math.floor(+t); if (n > 20000 && n < 80000) return deUTC(Date.UTC(1899, 11, 30) + n * 86400000); }
    return '';
  }
  function valida(a, m, d) { var iso = a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return esISO(iso) ? iso : ''; }

  // ---------- Estado ----------
  function estadoVacio() {
    return {
      version: 1,
      negocio: { pais: 'CL', nombre: '', firma: '', pago: '', avisoDias: 5 },
      tasas: { ES: TASAS_ES.map(function (t) { return Object.assign({}, t); }), CL: [] },
      facturas: []
    };
  }
  var cont = 0;
  function nuevoId() { cont++; return 'f' + Date.now().toString(36) + cont.toString(36) + Math.random().toString(36).slice(2, 5); }
  function normalizarFactura(f, cod) {
    f = f || {};
    var o = {
      id: f.id || nuevoId(),
      cliente: String(f.cliente || '').trim(),
      contacto: String(f.contacto || '').trim(),
      numero: String(f.numero || '').trim(),
      emision: leerFecha(f.emision) || '',
      recepcion: leerFecha(f.recepcion) || '',
      vence: leerFecha(f.vence) || '',
      monto: Math.max(0, leerMonto(f.monto, cod)),
      abonos: (f.abonos || []).map(function (a) { return { fecha: leerFecha(a.fecha), monto: Math.max(0, leerMonto(a.monto, cod)), nota: String(a.nota || '') }; })
        .filter(function (a) { return a.fecha && a.monto > 0; })
        .sort(function (a, b) { return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0; }),
      gestiones: (f.gestiones || []).map(function (g) { return { fecha: leerFecha(g.fecha), tipo: String(g.tipo || 'nota'), nota: String(g.nota || '') }; }).filter(function (g) { return g.fecha; }),
      disputa: !!f.disputa,
      reclamada: !!f.reclamada,
      tasaPactada: f.tasaPactada === '' || f.tasaPactada == null ? null : leerTasa(f.tasaPactada),
      masc: leerFecha(f.masc) || '',
      notas: String(f.notas || '')
    };
    return o;
  }
  function validarFactura(f) {
    var e = [];
    if (!f.cliente) e.push('Falta el cliente.');
    if (!(f.monto > 0)) e.push('El monto tiene que ser mayor que cero.');
    if (!f.emision && !f.recepcion && !f.vence) e.push('Falta al menos una fecha: emisión, recepción o vencimiento.');
    if (f.vence && (f.recepcion || f.emision) && f.vence < (f.recepcion || f.emision)) e.push('El vencimiento es anterior a la fecha de la factura.');
    return e;
  }

  // ---------- Plazo ----------
  // Chile (art. 2): 30 días corridos desde la recepción de la factura. España (art. 4.1): sin plazo pactado, 30 días
  // naturales desde la recepción de la mercancía o el servicio. Un plazo pactado se respeta, pero se avisa si pasa de 60
  // (máximo en España, art. 4.3) o de 30 en Chile (solo vale por escrito y en casos excepcionales).
  function inicioPlazo(f) { return f.recepcion || f.emision || ''; }
  function venceLegal(f, cod) { var i = inicioPlazo(f); return i ? sumarDias(i, pais(cod).plazo) : ''; }
  function vencimiento(f, cod) { return f.vence || venceLegal(f, cod); }
  function avisosPlazo(f, cod) {
    var r = [], i = inicioPlazo(f);
    if (!f.vence || !i) return r;
    var d = dias(i, f.vence);
    if (cod === 'ES' && d > 60) r.push('El plazo pactado es de ' + d + ' días: en España el máximo entre empresas es 60 días naturales (Ley 3/2004, art. 4.3). Un pacto mayor puede ser nulo.');
    if (cod === 'CL' && d > 30) r.push('El plazo pactado es de ' + d + ' días: en Chile la regla es 30 días corridos; un plazo mayor solo vale en casos excepcionales, por escrito y registrado (Ley 19.983, art. 2).');
    return r;
  }

  // ---------- Saldos ----------
  function pagadoHasta(f, fecha) { return f.abonos.reduce(function (s, a) { return a.fecha <= fecha ? s + a.monto : s; }, 0); }
  function saldoEn(f, fecha) { return Math.max(0, f.monto - pagadoHasta(f, fecha)); }
  function fechaPagoTotal(f) {
    var s = 0;
    for (var i = 0; i < f.abonos.length; i++) { s += f.abonos[i].monto; if (s >= f.monto - 0.005) return f.abonos[i].fecha; }
    return '';
  }

  // ---------- Tasas ----------
  function tasaEn(fecha, tabla) {
    for (var i = 0; i < (tabla || []).length; i++) { var t = tabla[i]; if (fecha >= t.desde && fecha <= t.hasta && t.tasa != null) return t; }
    return null;
  }
  function validarTabla(tabla) {
    var e = [], ord = (tabla || []).slice().sort(function (a, b) { return a.desde < b.desde ? -1 : 1; });
    ord.forEach(function (t, i) {
      if (!esISO(t.desde) || !esISO(t.hasta)) e.push('Fila ' + (i + 1) + ': fechas no válidas.');
      else if (t.hasta < t.desde) e.push('Fila ' + (i + 1) + ': «hasta» es anterior a «desde».');
      if (!(t.tasa >= 0 && t.tasa < 100)) e.push('Fila ' + (i + 1) + ': la tasa tiene que estar entre 0 y 100.');
      if (i > 0 && t.desde <= ord[i - 1].hasta) e.push('Las filas ' + i + ' y ' + (i + 1) + ' se superponen.');
    });
    return e;
  }

  // ---------- Mora ----------
  // Interés simple día a día sobre el saldo, en tramos que cambian con cada abono y con cada período de tasa.
  // Corre desde el día siguiente al vencimiento hasta el pago total o hasta la fecha de cálculo.
  function calcularMora(f, est, hoy) {
    var cod = est.negocio.pais, p = pais(cod), vence = vencimiento(f, cod);
    var r = { vence: vence, diasMora: 0, saldo: saldoEn(f, hoy), saldoVence: 0, interes: 0, compensacion: 0, total: 0, tramos: [], faltan: [], pactada: f.tasaPactada != null, pagadaEl: fechaPagoTotal(f), avisos: avisosPlazo(f, cod) };
    if (!vence) { r.total = r.saldo; return r; }
    r.saldoVence = saldoEn(f, vence);
    var fin = r.pagadaEl && r.pagadaEl <= hoy ? r.pagadaEl : hoy;
    if (fin <= vence || r.saldoVence <= 0) { r.total = r.saldo; return r; }
    r.diasMora = dias(vence, fin);
    // cortes: abonos y cambios de tasa entre vence y fin
    var cortes = [vence, fin];
    f.abonos.forEach(function (a) { if (a.fecha > vence && a.fecha < fin) cortes.push(a.fecha); });
    if (r.pactada === false) (est.tasas[cod] || []).forEach(function (t) {
      var c1 = sumarDias(t.desde, -1); if (c1 > vence && c1 < fin) cortes.push(c1);
      if (t.hasta > vence && t.hasta < fin) cortes.push(t.hasta);
    });
    cortes = cortes.filter(function (c, i, a) { return a.indexOf(c) === i; }).sort();
    for (var i = 0; i < cortes.length - 1; i++) {
      var a = cortes[i], b = cortes[i + 1], d = dias(a, b), saldo = saldoEn(f, a);
      if (d <= 0 || saldo <= 0) continue;
      var diaInteres = sumarDias(a, 1), t = r.pactada ? { tasa: f.tasaPactada, nota: 'tasa pactada' } : tasaEn(diaInteres, est.tasas[cod]);
      if (!t) { r.faltan.push(diaInteres + ' a ' + b); r.tramos.push({ desde: diaInteres, hasta: b, dias: d, saldo: saldo, tasa: null, interes: 0 }); continue; }
      var int = saldo * t.tasa / 100 * d / p.base;
      r.tramos.push({ desde: diaInteres, hasta: b, dias: d, saldo: saldo, tasa: t.tasa, nota: t.nota || '', interes: int });
      r.interes += int;
    }
    r.interes = redondear(r.interes, cod);
    if (p.fijo) r.compensacion = p.fijo;
    if (p.comisionPct) r.compensacion = redondear(r.saldoVence * p.comisionPct / 100, cod);
    r.total = redondear(r.saldo + r.interes + r.compensacion, cod);
    return r;
  }

  // ---------- Etapas y próxima acción ----------
  var ETAPAS = {
    pagada: { orden: 9, txt: 'Pagada', clase: 'ok' },
    disputa: { orden: 7, txt: 'En disputa', clase: 'info' },
    aldia: { orden: 6, txt: 'Al día', clase: 'ok' },
    pronto: { orden: 5, txt: 'Vence pronto', clase: 'aviso' },
    vencida: { orden: 1, txt: 'Vencida', clase: 'aviso' },
    seria: { orden: 0, txt: 'Morosa', clase: 'error' }
  };
  function etapa(f, est, hoy) {
    var cod = est.negocio.pais, v = vencimiento(f, cod), s = saldoEn(f, hoy);
    if (s <= 0) return 'pagada';
    if (f.disputa) return 'disputa';
    if (!v) return 'aldia';
    var d = dias(hoy, v);
    if (d > (est.negocio.avisoDias || 5)) return 'aldia';
    if (d >= 0) return 'pronto';
    return -d > 30 ? 'seria' : 'vencida';
  }
  function ultimaGestion(f, tipo) {
    var g = f.gestiones.filter(function (x) { return !tipo || x.tipo === tipo; }).sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    return g[0] || null;
  }
  // Escalera: recordatorio antes de vencer → aviso de vencida → requerimiento con intereses → (España) negociación previa.
  function proximaAccion(f, est, hoy) {
    var e = etapa(f, est, hoy), cod = est.negocio.pais, v = vencimiento(f, cod), ult = ultimaGestion(f);
    var hace = ult ? dias(ult.fecha, hoy) : null, mora = v ? Math.max(0, dias(v, hoy)) : 0;
    if (e === 'pagada') return null;
    if (e === 'disputa') return { tipo: 'nota', txt: 'Resuelve la disputa con el cliente antes de cobrar intereses.', urgente: false };
    if (hace !== null && hace < 4 && e !== 'pronto') return { tipo: 'espera', txt: 'Gestionada hace ' + hace + (hace === 1 ? ' día' : ' días') + ': espera respuesta hasta el ' + fechaCorta(sumarDias(ult.fecha, 4)) + '.', urgente: false };
    if (e === 'aldia') return null;
    if (e === 'pronto') return ultimaGestion(f, 'recordatorio') ? null : { tipo: 'recordatorio', txt: 'Vence el ' + fechaCorta(v) + ': envía un recordatorio amable.', urgente: false };
    if (cod === 'ES' && f.masc) {
      var fin = sumarDias(f.masc, 30);
      if (hoy < fin) return { tipo: 'espera', txt: 'Propuesta de negociación enviada el ' + fechaCorta(f.masc) + '. Si no responde, el 30.º día (' + fechaCorta(fin) + ') ya puedes ir a un monitorio con tu abogado o procurador.', urgente: false };
      return { tipo: 'judicial', txt: 'Pasaron 30 días desde tu propuesta de negociación sin acuerdo: lleva el expediente a tu abogado o procurador para el monitorio.', urgente: true };
    }
    if (mora <= 7 && !ultimaGestion(f, 'vencida')) return { tipo: 'vencida', txt: 'Venció hace ' + mora + (mora === 1 ? ' día' : ' días') + ': avisa con tono cordial y pide fecha de pago.', urgente: true };
    if (!ultimaGestion(f, 'intereses')) return { tipo: 'intereses', txt: mora + ' días de mora: envía el requerimiento con el interés y la compensación de la ley.', urgente: true };
    if (cod === 'ES') return { tipo: 'masc', txt: 'Sin pago tras el requerimiento: envía la propuesta formal de negociación (paso previo obligatorio antes de demandar) y guarda la prueba de envío.', urgente: true };
    return { tipo: 'acuerdo', txt: 'Sin pago tras el requerimiento: ofrece un plan de pago en cuotas o lleva el caso a cobranza judicial.', urgente: true };
  }

  // ---------- Plan de cuotas ----------
  function planCuotas(total, n, inicio, cadaDias, cod) {
    n = Math.max(1, Math.min(24, Math.floor(n || 1))); cadaDias = Math.max(1, Math.floor(cadaDias || 30));
    var base = redondear(total / n, cod), r = [], acum = 0;
    for (var i = 0; i < n; i++) {
      var m = i === n - 1 ? redondear(total - acum, cod) : base;
      acum = redondear(acum + m, cod);
      r.push({ n: i + 1, fecha: sumarDias(inicio, i * cadaDias), monto: m });
    }
    return r;
  }

  // ---------- Mensajes ----------
  var TIPOS_MSG = {
    recordatorio: 'Recordatorio antes del vencimiento',
    vencida: 'Aviso de factura vencida',
    intereses: 'Requerimiento con intereses',
    masc: 'Propuesta formal de negociación (España)',
    acuerdo: 'Propuesta de plan de pago',
    gracias: 'Pago recibido'
  };
  function mensaje(tipo, f, est, hoy, extra) {
    var cod = est.negocio.pais, p = pais(cod), n = est.negocio, m = calcularMora(f, est, hoy), D = function (x) { return dinero(x, cod); };
    var quien = n.firma || n.nombre || '[tu nombre]', emp = n.nombre ? ' de ' + n.nombre : '';
    var fac = 'la factura' + (f.numero ? ' N.º ' + f.numero : '') + ' por ' + D(f.monto) + (f.emision ? ' (emitida el ' + fechaCorta(f.emision) + ')' : '');
    var pago = n.pago ? '\n\nDatos para el pago:\n' + n.pago : '';
    var hola = 'Hola' + (f.contacto ? ' ' + f.contacto : '') + ', ';
    var saldoTxt = m.saldo < f.monto ? ' El saldo pendiente es de ' + D(m.saldo) + '.' : '';
    if (tipo === 'recordatorio') return hola + 'te escribe ' + firmaPunto(quien + emp) + ' Te recuerdo que ' + fac + ' vence el ' + fechaLarga(m.vence) + '.' + saldoTxt + ' Si ya está programado el pago, no hace falta que respondas. ¡Gracias!' + pago;
    if (tipo === 'vencida') return hola + 'te escribe ' + firmaPunto(quien + emp) + ' ' + cap(fac) + ' venció el ' + fechaLarga(m.vence) + ' y todavía no registramos el pago.' + saldoTxt + ' ¿Me confirmas en qué fecha lo harán? Si ya lo pagaron, envíame el comprobante y lo reviso.' + pago;
    if (tipo === 'intereses') {
      var det = '\n\nDetalle al ' + fechaLarga(hoy) + ':\n· Saldo pendiente: ' + D(m.saldo) + '\n· Días de atraso: ' + m.diasMora +
        '\n· Interés por mora: ' + D(m.interes) + '\n· ' + (cod === 'ES' ? 'Compensación por costes de cobro (art. 8): ' : 'Comisión fija por recuperación, 1 % (art. 2 ter): ') + D(m.compensacion) +
        '\n· Total a la fecha: ' + D(m.total);
      var base = cod === 'ES'
        ? 'De acuerdo con la Ley 3/2004 de lucha contra la morosidad, el retraso genera de forma automática el interés de demora ' + (m.pactada ? 'pactado' : 'legal (tipo del BCE más 8 puntos)') + ' y una compensación fija de 40 euros por costes de cobro.'
        : 'De acuerdo con la Ley 19.983, desde el primer día de atraso la factura devenga el interés corriente' + (m.pactada ? ' (o el pactado)' : '') + ' y una comisión fija por recuperación del 1 % del saldo insoluto.';
      return 'Estimado/a' + (f.contacto ? ' ' + f.contacto : '') + ':\n\n' + cap(fac) + ' venció el ' + fechaLarga(m.vence) + ' y sigue impaga. ' + base + det +
        '\n\nTe pido regularizar el pago a más tardar el ' + fechaLarga(sumarDias(hoy, 7)) + '. Si prefieres conversar un plan de pago, respóndeme y lo vemos. Si el pago ya se hizo, ignora este mensaje y envíame el comprobante.' + pago + '\n\nSaludos,\n' + quien;
    }
    if (tipo === 'masc') {
      return 'PROPUESTA DE NEGOCIACIÓN PREVIA\n\nDe: ' + (n.nombre || '[tu empresa]') + '\nPara: ' + (f.cliente || '[cliente]') + '\nFecha: ' + fechaLarga(hoy) +
        '\n\nObjeto: ' + fac + ', vencida el ' + fechaLarga(m.vence) + '.\n\nImporte reclamado al ' + fechaLarga(hoy) + ': ' + D(m.total) + ' (principal pendiente ' + D(m.saldo) + ', intereses de demora ' + D(m.interes) + ' y 40 € de costes de cobro, Ley 3/2004, arts. 7 y 8).' +
        '\n\nCon el fin de resolver esta cuestión sin acudir a los tribunales, te invito formalmente a negociar. Propongo, a tu elección:\n1. El pago íntegro del importe antes del ' + fechaLarga(sumarDias(hoy, 15)) + ', con renuncia a los intereses si se paga en ese plazo' + (extra && extra.cuotas ? ', o\n2. Un plan de pago en ' + extra.cuotas + ' cuotas que podemos acordar por escrito.' : '.') +
        '\n\nPuedes responder a este mismo correo o por el medio que prefieras. Si en un plazo de 30 días naturales desde la recepción no recibo respuesta, entenderé que no aceptas negociar y quedaré en libertad de ejercer las acciones que correspondan.' + pago + '\n\nAtentamente,\n' + quien;
    }
    if (tipo === 'acuerdo') {
      var c = (extra && extra.plan) || planCuotas(m.total, (extra && extra.cuotas) || 3, sumarDias(hoy, 7), 30, cod);
      return hola + 'para cerrar el saldo de ' + fac + ' te propongo este plan de pago, por un total de ' + D(c.reduce(function (s, x) { return s + x.monto; }, 0)) + ':\n' +
        c.map(function (x) { return '· Cuota ' + x.n + ': ' + D(x.monto) + ' el ' + fechaCorta(x.fecha); }).join('\n') +
        '\n\nSi te parece bien, respóndeme «acepto» y lo dejamos por escrito. Si se atrasa una cuota, el saldo vuelve a quedar exigible completo con sus intereses.' + pago + '\n\nSaludos,\n' + quien;
    }
    if (tipo === 'gracias') return hola + 'recibimos el pago de ' + fac + '. ¡Muchas gracias! Quedamos al día.\n\n' + quien;
    return '';
  }
  function firmaPunto(x) { return /\.$/.test(x) ? x : x + '.'; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function enlaceWA(texto, telefono) { var t = String(telefono || '').replace(/\D/g, ''); return 'https://wa.me/' + t + '?text=' + encodeURIComponent(texto); }

  // ---------- Resumen y antigüedad ----------
  var TRAMOS_ANT = [['0-30', 1, 30], ['31-60', 31, 60], ['61-90', 61, 90], ['+90', 91, 1e9]];
  function resumen(est, hoy) {
    var cod = est.negocio.pais, r = { abiertas: 0, porCobrar: 0, vencido: 0, interes: 0, compensacion: 0, totalLey: 0, pronto: 0, antiguedad: {}, clientes: {}, acciones: [] };
    TRAMOS_ANT.forEach(function (t) { r.antiguedad[t[0]] = { n: 0, monto: 0 }; });
    est.facturas.forEach(function (f) {
      var m = calcularMora(f, est, hoy), e = etapa(f, est, hoy);
      var c = r.clientes[f.cliente] || (r.clientes[f.cliente] = { cliente: f.cliente, facturas: 0, saldo: 0, vencido: 0, interes: 0, diasPago: [], maxMora: 0 });
      c.facturas++;
      if (m.pagadaEl && m.vence) c.diasPago.push(dias(inicioPlazo(f) || m.vence, m.pagadaEl));
      if (e === 'pagada') return;
      r.abiertas++; r.porCobrar += m.saldo; c.saldo += m.saldo;
      if (e === 'pronto') r.pronto++;
      if (m.diasMora > 0 && e !== 'disputa') {
        r.vencido += m.saldo; r.interes += m.interes; r.compensacion += m.compensacion; c.vencido += m.saldo; c.interes += m.interes;
        c.maxMora = Math.max(c.maxMora, m.diasMora);
        TRAMOS_ANT.forEach(function (t) { if (m.diasMora >= t[1] && m.diasMora <= t[2]) { r.antiguedad[t[0]].n++; r.antiguedad[t[0]].monto += m.saldo; } });
      }
      var a = proximaAccion(f, est, hoy);
      if (a && a.tipo !== 'espera') r.acciones.push({ id: f.id, cliente: f.cliente, numero: f.numero, accion: a, saldo: m.saldo, diasMora: m.diasMora });
    });
    r.totalLey = r.vencido + r.interes + r.compensacion;
    r.acciones.sort(function (a, b) { return (b.accion.urgente - a.accion.urgente) || (b.diasMora - a.diasMora) || (b.saldo - a.saldo); });
    r.listaClientes = Object.keys(r.clientes).map(function (k) {
      var c = r.clientes[k]; c.promedioPago = c.diasPago.length ? Math.round(c.diasPago.reduce(function (s, x) { return s + x; }, 0) / c.diasPago.length) : null; return c;
    }).sort(function (a, b) { return b.vencido - a.vencido || b.saldo - a.saldo; });
    return r;
  }

  // ---------- CSV ----------
  function leerCSV(txt) {
    txt = String(txt == null ? '' : txt).replace(/^﻿/, '');
    var primera = txt.split(/\r?\n/)[0] || '', sep = ',', max = -1;
    [';', '\t', ','].forEach(function (s) { var n = primera.split(s).length; if (n > max) { max = n; sep = s; } });
    var filas = [], fila = [], campo = '', comillas = false;
    for (var i = 0; i < txt.length; i++) {
      var c = txt.charAt(i);
      if (comillas) { if (c === '"') { if (txt.charAt(i + 1) === '"') { campo += '"'; i++; } else comillas = false; } else campo += c; }
      else if (c === '"') comillas = true;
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
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function aCSV(filas) { return '﻿' + filas.map(function (f) { return f.map(celdaCSV).join(';'); }).join('\r\n') + '\r\n'; }

  // Planilla propia o exportaciones de programas de facturación (Holded, Quipu, Bsale, Defontana, el registro de ventas del SII…)
  var COLS = {
    cliente: ['cliente', 'razon social', 'razon social receptor', 'receptor', 'nombre cliente', 'contacto', 'customer', 'empresa', 'deudor'],
    numero: ['numero', 'n factura', 'numero factura', 'nro factura', 'no factura', 'nro', 'folio', 'factura', 'num', 'documento', 'invoice'],
    emision: ['fecha', 'fecha emision', 'emision', 'fecha docto', 'fecha documento', 'fecha factura', 'date'],
    recepcion: ['fecha recepcion', 'recepcion', 'fecha entrega', 'entrega'],
    vence: ['vencimiento', 'vence', 'fecha vencimiento', 'fecha de vencimiento', 'due date'],
    monto: ['total', 'monto total', 'monto', 'importe', 'importe total', 'total factura', 'amount'],
    pagado: ['pagado', 'cobrado', 'abonado', 'monto pagado', 'importe cobrado'],
    fechaPago: ['fecha pago', 'fecha de pago', 'fecha cobro', 'pagada el'],
    contacto: ['email', 'correo', 'telefono', 'contacto cobranza']
  };
  function columna(cab, clave) {
    var c = cab.map(function (x) { return plegar(x).replace(/[º°.#]/g, '').replace(/\s+/g, ' ').trim(); }), lista = COLS[clave];
    for (var i = 0; i < lista.length; i++) { var j = c.indexOf(lista[i]); if (j >= 0) return j; }
    for (i = 0; i < lista.length; i++) for (j = 0; j < c.length; j++) if (lista[i].length > 4 && c[j].indexOf(lista[i]) === 0) return j;
    return -1;
  }
  function facturasDesdeTabla(filas, cod) {
    if (!filas || filas.length < 2) throw new Error('El archivo no tiene filas de facturas (se necesita una fila de encabezados y al menos una factura).');
    var cab = filas[0], idx = {};
    Object.keys(COLS).forEach(function (k) { idx[k] = columna(cab, k); });
    // «fecha» genérica no debe tragarse la de vencimiento ni la de pago
    if (idx.emision === idx.vence) idx.emision = -1;
    if (idx.cliente < 0) throw new Error('No encontré la columna del cliente (por ejemplo «Cliente» o «Razón social»).');
    if (idx.monto < 0) throw new Error('No encontré la columna del monto (por ejemplo «Total» o «Importe»).');
    var r = [], omitidas = [];
    filas.slice(1).forEach(function (f, i) {
      var g = function (k) { return idx[k] >= 0 ? String(f[idx[k]] || '').trim() : ''; };
      var fac = normalizarFactura({ cliente: g('cliente'), numero: g('numero'), emision: g('emision'), recepcion: g('recepcion'), vence: g('vence'), monto: g('monto'), contacto: g('contacto') }, cod);
      var pagado = leerMonto(g('pagado'), cod), fp = leerFecha(g('fechaPago'));
      if (pagado > 0) fac.abonos.push({ fecha: fp || fac.vence || fac.emision || hoyISO(), monto: Math.min(pagado, fac.monto), nota: 'importado' });
      var e = validarFactura(fac);
      if (e.length) omitidas.push('Fila ' + (i + 2) + ': ' + e.join(' ')); else r.push(fac);
    });
    return { facturas: r, omitidas: omitidas };
  }
  function exportarCSV(est, hoy) {
    var cod = est.negocio.pais, filas = [['Cliente', 'Número', 'Emisión', 'Recepción', 'Vencimiento', 'Monto', 'Pagado', 'Saldo', 'Días de mora', 'Interés', cod === 'ES' ? 'Costes de cobro' : 'Comisión 1 %', 'Total con ley', 'Estado', 'Próxima acción']];
    est.facturas.forEach(function (f) {
      var m = calcularMora(f, est, hoy), a = proximaAccion(f, est, hoy);
      filas.push([f.cliente, f.numero, f.emision, f.recepcion, m.vence, f.monto, pagadoHasta(f, '9999-12-31'), m.saldo, m.diasMora, m.interes, m.compensacion, m.total, ETAPAS[etapa(f, est, hoy)].txt, a ? a.txt : '']);
    });
    return aCSV(filas);
  }

  // ---------- Calendario (.ics) ----------
  function calendario(est, hoy) {
    var cod = est.negocio.pais, l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Laboratorio Pymes//Cobro en Regla//ES', 'CALSCALE:GREGORIAN'];
    est.facturas.forEach(function (f) {
      var v = vencimiento(f, cod); if (!v || saldoEn(f, hoy) <= 0) return;
      var d = v.replace(/-/g, ''), d2 = sumarDias(v, 1).replace(/-/g, '');
      l.push('BEGIN:VEVENT', 'UID:' + f.id + '@cobro-en-regla', 'DTSTAMP:' + hoy.replace(/-/g, '') + 'T000000Z', 'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + d2,
        'SUMMARY:' + icsTxt('Vence factura ' + (f.numero || '') + ' · ' + f.cliente + ' · ' + dinero(saldoEn(f, hoy), cod)), 'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio de cobro', 'END:VALARM', 'END:VEVENT');
    });
    l.push('END:VCALENDAR');
    return l.join('\r\n') + '\r\n';
  }
  function icsTxt(s) { return String(s).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\n/g, '\\n'); }

  // ---------- Respaldo ----------
  function respaldo(est, hoy) { return JSON.stringify({ app: 'cobro-en-regla', exportado: hoy, datos: est }, null, 1); }
  function leerRespaldo(txt) {
    var o; try { o = JSON.parse(txt); } catch (e) { throw new Error('El archivo no es un respaldo válido (JSON dañado).'); }
    var d = o && o.app === 'cobro-en-regla' ? o.datos : o;
    if (!d || !Array.isArray(d.facturas)) throw new Error('El archivo no es un respaldo de Cobro en Regla.');
    var e = estadoVacio(); e.negocio = Object.assign(e.negocio, d.negocio || {});
    if (!PAISES[e.negocio.pais]) e.negocio.pais = 'CL';
    if (d.tasas) { ['CL', 'ES'].forEach(function (k) { if (Array.isArray(d.tasas[k])) e.tasas[k] = d.tasas[k].map(function (t) { return { desde: leerFecha(t.desde), hasta: leerFecha(t.hasta), tasa: leerTasa(t.tasa), nota: String(t.nota || '') }; }).filter(function (t) { return t.desde && t.hasta && t.tasa != null; }); }); }
    e.facturas = d.facturas.map(function (f) { return normalizarFactura(f, e.negocio.pais); });
    return e;
  }

  // ---------- Ejemplo ----------
  function ejemplo(cod, hoy) {
    var e = estadoVacio(), H = function (n) { return sumarDias(hoy, n); };
    e.negocio = { pais: cod, nombre: cod === 'ES' ? 'Talleres Ejemplo S.L.' : 'Imprenta Ejemplo SpA', firma: 'Ana Pérez', pago: cod === 'ES' ? 'Transferencia a ES00 0000 0000 0000 0000 0000 (cuenta de ejemplo)' : 'Transferencia a Banco Ejemplo, cuenta corriente 000000 (cuenta de ejemplo), RUT 76.000.000-0', avisoDias: 5 };
    if (cod === 'CL') e.tasas.CL = [{ desde: H(-400), hasta: H(60), tasa: 20, nota: 'tasa de EJEMPLO: reemplázala por la de la CMF' }];
    var k = cod === 'ES' ? 1 : 1000;
    var F = [
      { cliente: 'Distribuidora Norte', contacto: 'Carla', numero: '1041', emision: H(-95), recepcion: H(-94), monto: 1850 * k, gestiones: [{ fecha: H(-60), tipo: 'vencida' }, { fecha: H(-40), tipo: 'intereses' }] },
      { cliente: 'Distribuidora Norte', contacto: 'Carla', numero: '1063', emision: H(-50), recepcion: H(-49), monto: 920 * k, abonos: [{ fecha: H(-10), monto: 400 * k }] },
      { cliente: 'Hotel Costa Azul', contacto: 'Marcos', numero: '1072', emision: H(-38), recepcion: H(-36), monto: 640 * k },
      { cliente: 'Clínica Los Pinos', numero: '1080', emision: H(-27), recepcion: H(-27), monto: 1200 * k },
      { cliente: 'Café La Esquina', contacto: 'Luis', numero: '1085', emision: H(-20), vence: H(10), monto: 310 * k },
      { cliente: 'Hotel Costa Azul', contacto: 'Marcos', numero: '1051', emision: H(-80), recepcion: H(-80), monto: 540 * k, abonos: [{ fecha: H(-41), monto: 540 * k }] },
      { cliente: 'Constructora Sur', numero: '1077', emision: H(-33), recepcion: H(-33), monto: 2300 * k, disputa: true, notas: 'Reclaman una diferencia en las cantidades.' }
    ];
    // En Chile, una factura recién recibida para mostrar el plazo de 8 días para reclamar
    if (cod === 'CL') F.push({ cliente: 'Ferretería Central', contacto: 'Jorge', numero: '1090', emision: H(-3), recepcion: H(-2), monto: 480 * k });
    e.facturas = F.map(function (f) { return normalizarFactura(f, cod); });
    return e;
  }
  function ejemploCSV() {
    return 'Cliente;Folio;Fecha emisión;Fecha vencimiento;Total;Pagado\n' +
      'Ferretería Central;5501;02-10-2026;01-11-2026;$1.190.000;0\n' +
      'Panadería San José;5507;15-10-2026;;$357.000;$100.000\n' +
      'Almacén Doña Rosa;5512;20-11-2026;20-12-2026;$238.000;\n';
  }

  // =====================================================================================
  // FASE 2
  // =====================================================================================

  // ---------- Chile: plazo de 8 días para reclamar la factura (Ley 19.983, art. 3) ----------
  // El comprador puede reclamar el contenido de la factura dentro de los 8 días corridos siguientes a su recepción.
  // Si no la reclama, se tiene por irrevocablemente aceptada (lo que le da, cumpliendo los requisitos, mérito ejecutivo).
  function plazoReclamo(f, cod, hoy) {
    if (cod !== 'CL') return null;
    var base = f.recepcion || f.emision;
    if (!base) return null;
    var limite = sumarDias(base, 8), r = { base: base, desdeEmision: !f.recepcion, limite: limite, reclamada: !!f.reclamada };
    if (f.reclamada) { r.estado = 'reclamada'; r.txt = 'El cliente reclamó la factura en el SII: no queda aceptada y no tiene mérito ejecutivo. Revisa el reclamo antes de cobrar.'; return r; }
    var d = dias(hoy, limite);
    if (d >= 0) { r.estado = 'abierto'; r.diasRestantes = d; r.txt = 'El cliente puede reclamarla hasta el ' + fechaCorta(limite) + (d === 0 ? ' (hoy es el último día)' : ' (quedan ' + d + (d === 1 ? ' día' : ' días') + ')') + '.'; }
    else { r.estado = 'aceptada'; r.txt = 'Sin reclamo en 8 días: aceptada desde el ' + fechaCorta(sumarDias(limite, 1)) + '. Con la recepción acreditada puede cobrarse por vía ejecutiva.'; }
    if (r.desdeEmision) r.txt += ' (Calculado desde la emisión porque falta la fecha de recepción.)';
    return r;
  }
  // Facturas de Chile cuyo plazo de reclamo sigue abierto: conviene revisarlas en el SII antes de que venza.
  function reclamosAbiertos(est, hoy) {
    if (est.negocio.pais !== 'CL') return [];
    return est.facturas.map(function (f) { return { f: f, p: plazoReclamo(f, 'CL', hoy) }; })
      .filter(function (x) { return x.p && x.p.estado === 'abierto' && saldoEn(x.f, hoy) > 0; })
      .sort(function (a, b) { return a.p.limite < b.p.limite ? -1 : 1; });
  }

  // ---------- Estado de cuenta por cliente ----------
  function estadoCuenta(est, cliente, hoy, opciones) {
    opciones = opciones || {};
    var cod = est.negocio.pais, clave = plegar(cliente);
    var propias = est.facturas.filter(function (f) { return plegar(f.cliente) === clave; });
    var lineas = propias.map(function (f) {
      var m = calcularMora(f, est, hoy), e = etapa(f, est, hoy);
      return { id: f.id, numero: f.numero, emision: f.emision, vence: m.vence, monto: f.monto, pagado: redondear(pagadoHasta(f, hoy), cod), saldo: m.saldo,
        diasMora: e === 'disputa' ? 0 : m.diasMora, interes: e === 'disputa' ? 0 : m.interes, compensacion: e === 'disputa' ? 0 : m.compensacion,
        total: e === 'disputa' ? m.saldo : m.total, etapa: e, faltaTasa: m.faltan.length > 0 };
    }).filter(function (l) { return opciones.incluirPagadas || l.etapa !== 'pagada'; })
      .sort(function (a, b) { return (a.vence || '') < (b.vence || '') ? -1 : 1; });
    var tot = { monto: 0, pagado: 0, saldo: 0, vencido: 0, interes: 0, compensacion: 0, total: 0 };
    lineas.forEach(function (l) {
      tot.monto += l.monto; tot.pagado += l.pagado; tot.saldo += l.saldo; tot.interes += l.interes; tot.compensacion += l.compensacion; tot.total += l.total;
      if (l.diasMora > 0) tot.vencido += l.saldo;
    });
    Object.keys(tot).forEach(function (k) { tot[k] = redondear(tot[k], cod); });
    var abonos = [];
    propias.forEach(function (f) { f.abonos.forEach(function (a) { if (a.fecha <= hoy) abonos.push({ fecha: a.fecha, numero: f.numero, monto: a.monto, nota: a.nota }); }); });
    abonos.sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
    return { cliente: propias.length ? propias[0].cliente : cliente, fecha: hoy, pais: cod, lineas: lineas, totales: tot, abonos: abonos.slice(0, 12), faltaTasa: lineas.some(function (l) { return l.faltaTasa; }) };
  }

  // ---------- Documentos imprimibles (HTML; la interfaz los muestra y llama a window.print) ----------
  function cabeceraDoc(est, titulo, hoy) {
    var n = est.negocio;
    return '<div class="doc-cab"><div><b>' + htmlSeguro(n.nombre || 'Tu empresa') + '</b>' + (n.firma ? '<br>' + htmlSeguro(n.firma) : '') + '</div>' +
      '<div class="doc-der"><b>' + htmlSeguro(titulo) + '</b><br>' + fechaLarga(hoy) + '</div></div>';
  }
  function pieDoc(est) {
    var cod = est.negocio.pais, p = pais(cod), n = est.negocio;
    return (n.pago ? '<p class="doc-pago"><b>Datos para el pago:</b><br>' + htmlSeguro(n.pago).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p class="doc-nota">Cálculo según la ' + p.ley + ': ' + p.reglaInteres + ' (interés simple, base ' + p.base + ' días) y ' + p.reglaExtra + '. ' +
      'Las facturas en disputa no suman interés mientras se resuelven. Documento informativo; no reemplaza la factura ni constituye asesoría legal.</p>';
  }
  function htmlEstadoCuenta(ec, est) {
    var cod = ec.pais, D = function (x) { return dinero(x, cod); };
    var filas = ec.lineas.map(function (l) {
      return '<tr><td>' + htmlSeguro(l.numero || 's/n') + '</td><td>' + fechaCorta(l.emision) + '</td><td>' + fechaCorta(l.vence) + '</td><td class="num">' + D(l.monto) + '</td><td class="num">' + D(l.pagado) + '</td><td class="num">' + D(l.saldo) + '</td>' +
        '<td class="num">' + (l.diasMora || '') + '</td><td class="num">' + D(l.interes + l.compensacion) + '</td><td class="num"><b>' + D(l.total) + '</b></td><td>' + ETAPAS[l.etapa].txt + '</td></tr>';
    }).join('');
    var t = ec.totales;
    return '<article class="doc" aria-label="Estado de cuenta">' + cabeceraDoc(est, 'Estado de cuenta', ec.fecha) +
      '<p>Cliente: <b>' + htmlSeguro(ec.cliente) + '</b></p>' +
      (ec.lineas.length ? '<div class="tabla"><table><thead><tr><th>Factura</th><th>Emisión</th><th>Vence</th><th class="num">Monto</th><th class="num">Pagado</th><th class="num">Saldo</th><th class="num">Días de atraso</th><th class="num">Interés y ' + (cod === 'ES' ? 'costes' : 'comisión') + '</th><th class="num">Total a la fecha</th><th>Estado</th></tr></thead><tbody>' + filas +
        '</tbody><tfoot><tr><th colspan="3">Totales</th><td class="num">' + D(t.monto) + '</td><td class="num">' + D(t.pagado) + '</td><td class="num">' + D(t.saldo) + '</td><td></td><td class="num">' + D(t.interes + t.compensacion) + '</td><td class="num"><b>' + D(t.total) + '</b></td><td></td></tr></tfoot></table></div>' : '<p>Sin facturas pendientes: la cuenta está al día.</p>') +
      '<p class="doc-total">Saldo pendiente: <b>' + D(t.saldo) + '</b>' + (t.interes + t.compensacion > 0 ? ' · Con interés y ' + (cod === 'ES' ? 'costes de cobro' : 'comisión') + ' de la ley: <b>' + D(t.total) + '</b>' : '') + '</p>' +
      (ec.faltaTasa ? '<p class="doc-nota"><b>Aviso:</b> falta la tasa de interés de algún período; el interés está incompleto.</p>' : '') +
      (ec.abonos.length ? '<p class="doc-nota">Últimos pagos recibidos: ' + ec.abonos.map(function (a) { return D(a.monto) + ' el ' + fechaCorta(a.fecha) + (a.numero ? ' (factura ' + htmlSeguro(a.numero) + ')' : ''); }).join(' · ') + '.</p>' : '') +
      pieDoc(est) + '</article>';
  }
  // Liquidación de intereses de una factura: tramo por tramo, para adjuntar al requerimiento o a la demanda.
  function htmlLiquidacion(f, est, hoy) {
    var cod = est.negocio.pais, p = pais(cod), m = calcularMora(f, est, hoy), D = function (x) { return dinero(x, cod); };
    var tramos = m.tramos.map(function (t) {
      return '<tr><td>' + fechaCorta(t.desde) + ' a ' + fechaCorta(t.hasta) + '</td><td class="num">' + t.dias + '</td><td class="num">' + D(t.saldo) + '</td><td class="num">' + (t.tasa == null ? 'falta' : pct(t.tasa)) + '</td><td class="num">' + D(t.interes) + '</td><td>' + htmlSeguro(t.nota || '') + '</td></tr>';
    }).join('');
    return '<article class="doc" aria-label="Liquidación de intereses">' + cabeceraDoc(est, 'Liquidación de intereses de mora', hoy) +
      '<p>Deudor: <b>' + htmlSeguro(f.cliente) + '</b><br>Factura ' + htmlSeguro(f.numero || 's/n') + ' por ' + D(f.monto) + (f.emision ? ', emitida el ' + fechaCorta(f.emision) : '') + (f.recepcion ? ', recibida el ' + fechaCorta(f.recepcion) : '') +
      '.<br>Vencimiento: ' + fechaLarga(m.vence) + (f.vence ? ' (pactado)' : ' (30 días legales)') + '. Liquidación al ' + fechaLarga(hoy) + (m.pagadaEl && m.pagadaEl <= hoy ? ' (pago total el ' + fechaCorta(m.pagadaEl) + ')' : '') + '.</p>' +
      (f.abonos.length ? '<p>Pagos parciales: ' + f.abonos.map(function (a) { return D(a.monto) + ' el ' + fechaCorta(a.fecha); }).join(' · ') + '.</p>' : '') +
      (m.diasMora ? '<div class="tabla"><table><thead><tr><th>Período</th><th class="num">Días</th><th class="num">Saldo</th><th class="num">Tasa anual</th><th class="num">Interés</th><th>Fuente de la tasa</th></tr></thead><tbody>' + tramos + '</tbody>' +
        '<tfoot><tr><th colspan="4">Saldo pendiente</th><td class="num">' + D(m.saldo) + '</td><td></td></tr>' +
        '<tr><th colspan="4">Interés de mora (' + m.diasMora + ' días, ' + (m.pactada ? 'tasa pactada' : 'tasa legal') + ', base ' + p.base + ')</th><td class="num">' + D(m.interes) + '</td><td></td></tr>' +
        '<tr><th colspan="4">' + (cod === 'ES' ? 'Compensación por costes de cobro (Ley 3/2004, art. 8)' : 'Comisión fija por recuperación, 1 % del saldo al vencer (Ley 19.983, art. 2 ter)') + '</th><td class="num">' + D(m.compensacion) + '</td><td></td></tr>' +
        '<tr><th colspan="4">Total adeudado a la fecha</th><td class="num"><b>' + D(m.total) + '</b></td><td></td></tr></tfoot></table></div>' : '<p>La factura no está en mora a la fecha: no corresponden intereses.</p>') +
      (m.faltan.length ? '<p class="doc-nota"><b>Aviso:</b> falta la tasa de los períodos ' + htmlSeguro(m.faltan.join(', ')) + '; el interés está incompleto.</p>' : '') +
      '<p class="doc-nota">Fórmula por tramo: saldo × tasa anual ÷ 100 × días ÷ ' + p.base + '. El interés corre desde el día siguiente al vencimiento y cambia con cada pago parcial y con cada período de tasa.</p>' +
      pieDoc(est) + '</article>';
  }

  // ---------- Cobro por lote ----------
  // Junta las acciones de hoy que llevan mensaje. Si un cliente tiene varias facturas en la misma etapa,
  // arma un solo mensaje con todas (nadie quiere recibir cinco correos de cobro el mismo día).
  var EN_LOTE = { recordatorio: 1, vencida: 1, intereses: 1 };
  function lote(est, hoy) {
    var r = resumen(est, hoy), grupos = {}, orden = [], fuera = [];
    r.acciones.forEach(function (a) {
      if (!EN_LOTE[a.accion.tipo]) { if (TIPOS_MSG[a.accion.tipo]) fuera.push(a); return; }
      var k = plegar(a.cliente) + '|' + a.accion.tipo;
      if (!grupos[k]) { grupos[k] = { clave: k, cliente: a.cliente, tipo: a.accion.tipo, ids: [], saldo: 0, urgente: a.accion.urgente }; orden.push(k); }
      grupos[k].ids.push(a.id); grupos[k].saldo += a.saldo;
    });
    var items = orden.map(function (k) {
      var g = grupos[k], fs = g.ids.map(function (id) { return est.facturas.filter(function (f) { return f.id === id; })[0]; });
      g.saldo = redondear(g.saldo, est.negocio.pais);
      g.contacto = fs[0].contacto || '';
      g.texto = fs.length === 1 ? mensaje(g.tipo, fs[0], est, hoy) : mensajeVarias(g.tipo, fs, est, hoy);
      return g;
    });
    return { items: items, fuera: fuera.map(function (a) { return { id: a.id, cliente: a.cliente, numero: a.numero, tipo: a.accion.tipo, txt: a.accion.txt }; }) };
  }
  function mensajeVarias(tipo, fs, est, hoy) {
    var cod = est.negocio.pais, n = est.negocio, D = function (x) { return dinero(x, cod); };
    var quien = n.firma || n.nombre || '[tu nombre]', emp = n.nombre ? ' de ' + n.nombre : '', c = fs[0].contacto;
    var pago = n.pago ? '\n\nDatos para el pago:\n' + n.pago : '';
    var ms = fs.map(function (f) { return { f: f, m: calcularMora(f, est, hoy) }; });
    var suma = function (k) { return redondear(ms.reduce(function (s, x) { return s + x.m[k]; }, 0), cod); };
    var lista = ms.map(function (x) { return '· Factura ' + (x.f.numero || 's/n') + ': saldo ' + D(x.m.saldo) + ', ' + (x.m.vence < hoy ? 'venció' : 'vence') + ' el ' + fechaCorta(x.m.vence) + (tipo === 'intereses' ? ' · ' + x.m.diasMora + ' días · interés ' + D(x.m.interes) + ' · ' + (cod === 'ES' ? 'costes ' : 'comisión ') + D(x.m.compensacion) : ''); }).join('\n');
    var hola = 'Hola' + (c ? ' ' + c : '') + ', ';
    if (tipo === 'recordatorio') return hola + 'te escribe ' + firmaPunto(quien + emp) + ' Te recuerdo que estas ' + fs.length + ' facturas vencen pronto:\n' + lista + '\n\nTotal: ' + D(suma('saldo')) + '. Si ya está programado el pago, no hace falta que respondas. ¡Gracias!' + pago;
    if (tipo === 'vencida') return hola + 'te escribe ' + firmaPunto(quien + emp) + ' Estas ' + fs.length + ' facturas ya vencieron y todavía no registramos su pago:\n' + lista + '\n\nTotal pendiente: ' + D(suma('saldo')) + '. ¿Me confirmas en qué fecha lo harán? Si ya las pagaron, envíame los comprobantes y lo reviso.' + pago;
    if (tipo === 'intereses') {
      var base = cod === 'ES' ? 'De acuerdo con la Ley 3/2004 de lucha contra la morosidad, el retraso genera de forma automática el interés de demora y 40 euros por factura por costes de cobro.'
        : 'De acuerdo con la Ley 19.983, desde el primer día de atraso cada factura devenga el interés corriente y una comisión fija por recuperación del 1 % del saldo insoluto.';
      return 'Estimado/a' + (c ? ' ' + c : '') + ':\n\nEstas ' + fs.length + ' facturas siguen impagas después de su vencimiento. ' + base + '\n\nDetalle al ' + fechaLarga(hoy) + ':\n' + lista +
        '\n\nSaldo: ' + D(suma('saldo')) + ' · Interés: ' + D(suma('interes')) + ' · ' + (cod === 'ES' ? 'Costes de cobro: ' : 'Comisión: ') + D(suma('compensacion')) + '\nTotal a la fecha: ' + D(suma('total')) +
        '\n\nTe pido regularizar el pago a más tardar el ' + fechaLarga(sumarDias(hoy, 7)) + '. Si prefieres conversar un plan de pago, respóndeme y lo vemos. Si ya pagaste, ignora este mensaje y envíame los comprobantes.' + pago + '\n\nSaludos,\n' + quien;
    }
    return fs.map(function (f) { return mensaje(tipo, f, est, hoy); }).join('\n\n---\n\n');
  }
  // Anota como enviada la gestión en cada factura del grupo (una sola vez por día y tipo).
  function marcarEnviado(est, ids, tipo, hoy) {
    var n = 0;
    est.facturas.forEach(function (f) {
      if (ids.indexOf(f.id) < 0) return;
      if (f.gestiones.some(function (g) { return g.fecha === hoy && g.tipo === tipo; })) return;
      f.gestiones.push({ fecha: hoy, tipo: tipo, nota: 'enviado en lote' }); n++;
      if (tipo === 'masc' && !f.masc) f.masc = hoy;
    });
    return n;
  }
  function loteCSV(l) {
    return aCSV([['Cliente', 'Contacto', 'Tipo de mensaje', 'Facturas', 'Saldo', 'Mensaje']].concat(l.items.map(function (g) {
      return [g.cliente, g.contacto, TIPOS_MSG[g.tipo], g.ids.length, g.saldo, g.texto];
    })));
  }

  // ---------- Importadores: registro de ventas del SII (Chile) y libro de facturas expedidas de la AEAT (España) ----------
  // RCV del SII: CSV separado por punto y coma, fechas dd/mm/aaaa (recepción, acuse y reclamo con hora). Columnas según
  // descargas reales recogidas en la librería abierta lib-cl-sii-python (el SII no publica el diseño de este CSV).
  // Libro de expedidas de la AEAT: diseño normalizado LSI.xlsx, encabezado en dos filas; una línea por tipo de IVA.
  var TIPOS_DTE = { 33: 'Factura electrónica', 34: 'Factura exenta electrónica', 56: 'Nota de débito electrónica', 61: 'Nota de crédito electrónica' };
  function cabeceraPlana(c) { return plegar(c).replace(/[º°#]/g, '').replace(/\s+/g, ' ').trim(); }
  function detectarFormato(filas) {
    var c0 = (filas[0] || []).map(cabeceraPlana), c1 = (filas[1] || []).map(cabeceraPlana);
    var tiene = function (c, x) { return c.indexOf(x) >= 0; };
    if (tiene(c0, 'tipo doc') && tiene(c0, 'folio') && tiene(c0, 'monto total') && (tiene(c0, 'rut cliente') || tiene(c0, 'razon social'))) return 'rcv-sii';
    var juntas = c0.concat(c1).join('|');
    if (/fecha expedicion/.test(juntas) && /destinatario/.test(juntas) && /total factura/.test(juntas)) return 'aeat-expedidas';
    return 'generico';
  }
  function indice(cab, nombres) { for (var i = 0; i < nombres.length; i++) { var j = cab.indexOf(nombres[i]); if (j >= 0) return j; } return -1; }
  function desdeRCV(filas) {
    var cab = filas[0].map(cabeceraPlana), I = {
      tipo: indice(cab, ['tipo doc']), cliente: indice(cab, ['razon social']), rut: indice(cab, ['rut cliente']), folio: indice(cab, ['folio']),
      emision: indice(cab, ['fecha docto']), recepcion: indice(cab, ['fecha recepcion']), reclamo: indice(cab, ['fecha reclamo']),
      total: indice(cab, ['monto total']), refTipo: indice(cab, ['tipo docto. referencia', 'tipo docto referencia']), refFolio: indice(cab, ['folio docto. referencia', 'folio docto referencia'])
    };
    var g = function (f, k) { return I[k] >= 0 ? String(f[I[k]] == null ? '' : f[I[k]]).trim() : ''; };
    var facturas = [], omitidas = [], notas = [], porFolio = {}, creditos = [], otros = {};
    filas.slice(1).forEach(function (f, i) {
      var tipo = parseInt((g(f, 'tipo').match(/\d+/) || ['0'])[0], 10), fila = 'Fila ' + (i + 2);
      if (tipo === 61) { creditos.push({ fila: fila, folio: g(f, 'folio'), fecha: leerFecha(g(f, 'emision')), monto: Math.abs(leerMonto(g(f, 'total'), 'CL')), refFolio: g(f, 'refFolio'), refTipo: g(f, 'refTipo') }); return; }
      if (tipo !== 33 && tipo !== 34 && tipo !== 56) { otros[tipo] = (otros[tipo] || 0) + 1; return; }
      var reclamo = leerFecha(g(f, 'reclamo'));
      var fac = normalizarFactura({
        cliente: g(f, 'cliente') || g(f, 'rut'), numero: (tipo === 56 ? 'ND ' : tipo === 34 ? 'FE ' : '') + g(f, 'folio'), emision: g(f, 'emision'), recepcion: g(f, 'recepcion'),
        monto: g(f, 'total'), reclamada: !!reclamo, disputa: !!reclamo, notas: (g(f, 'rut') ? 'RUT ' + g(f, 'rut') + '. ' : '') + (TIPOS_DTE[tipo] || '') + (reclamo ? '. Reclamada en el SII el ' + fechaCorta(reclamo) + '.' : '')
      }, 'CL');
      var e = validarFactura(fac);
      if (e.length) { omitidas.push(fila + ': ' + e.join(' ')); return; }
      facturas.push(fac);
      if (tipo !== 56) porFolio[g(f, 'folio')] = fac;
    });
    // Notas de crédito: se descuentan de la factura que citan como referencia
    creditos.forEach(function (nc) {
      var fac = nc.refFolio && (nc.refTipo === '' || /33|34/.test(nc.refTipo)) ? porFolio[nc.refFolio] : null;
      if (!fac) { notas.push(nc.fila + ': la nota de crédito ' + nc.folio + ' cita la factura ' + (nc.refFolio || '(sin referencia)') + ', que no está en el archivo; descuéntala a mano.'); return; }
      fac.abonos.push({ fecha: nc.fecha || fac.emision, monto: Math.min(nc.monto, Math.max(0, fac.monto - pagadoHasta(fac, '9999-12-31'))), nota: 'nota de crédito ' + nc.folio });
      fac.abonos.sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
      notas.push('Nota de crédito ' + nc.folio + ' descontada de la factura ' + nc.refFolio + '.');
    });
    Object.keys(otros).forEach(function (t) { notas.push(otros[t] + (otros[t] === 1 ? ' documento' : ' documentos') + ' de tipo ' + t + ' no se importaron (solo facturas 33 y 34, notas de débito 56 y notas de crédito 61).'); });
    var rec = facturas.filter(function (f) { return f.reclamada; }).length;
    if (rec) notas.push(rec + (rec === 1 ? ' factura viene reclamada' : ' facturas vienen reclamadas') + ' en el SII: quedan en disputa.');
    notas.push('El registro del SII no trae los pagos: después de importar, marca como pagadas las facturas que ya cobraste.');
    return { facturas: facturas, omitidas: omitidas, notas: notas };
  }
  function desdeLibroES(filas) {
    // Encabezado en dos filas (grupo y subcolumna). Si la segunda fila trae datos, se usa solo la primera.
    var c0 = filas[0].map(cabeceraPlana), c1 = (filas[1] || []).map(cabeceraPlana), dos = c1.some(function (x) { return /^(numero|serie|fecha|importe|identificacion)$/.test(x); });
    var cab = [], grupo = '';
    for (var i = 0; i < Math.max(c0.length, dos ? c1.length : 0); i++) { if (c0[i]) grupo = c0[i]; cab.push(dos && c1[i] ? grupo + ' > ' + c1[i] : (c0[i] || grupo)); }
    var busca = function (re) { for (var j = 0; j < cab.length; j++) if (re.test(cab[j])) return j; return -1; };
    var I = { fecha: busca(/^fecha expedicion/), operacion: busca(/^fecha operacion/), serie: busca(/identificacion de la factura > serie/), numero: busca(/identificacion de la factura > numero$/),
      nombre: busca(/^nombre destinatario/), nif: busca(/nif destinatario > identificacion|^nif destinatario$/), total: busca(/^total factura/), cobroFecha: busca(/^cobro > fecha/), cobroImporte: busca(/^cobro > importe/) };
    if (I.numero < 0) I.numero = busca(/numero/);
    if (I.nombre < 0 || I.total < 0) throw new Error('No encontré «Nombre Destinatario» o «Total Factura» en el libro de facturas expedidas.');
    var g = function (f, k) { return I[k] >= 0 ? String(f[I[k]] == null ? '' : f[I[k]]).trim() : ''; };
    var facturas = [], omitidas = [], notas = [], vistas = {}, repetidas = 0;
    filas.slice(dos ? 2 : 1).forEach(function (f, i) {
      var num = (g(f, 'serie') ? g(f, 'serie') + '-' : '') + g(f, 'numero'), fila = 'Fila ' + (i + (dos ? 3 : 2));
      var clave = plegar(g(f, 'nombre') + '|' + num);
      if (num && vistas[clave]) { repetidas++; var v = vistas[clave], imp = leerMonto(g(f, 'cobroImporte'), 'ES'), fc = leerFecha(g(f, 'cobroFecha')); if (imp > 0 && fc && !v.abonos.some(function (a) { return a.fecha === fc && a.monto === imp; })) v.abonos.push({ fecha: fc, monto: imp, nota: 'cobro del libro' }); return; }
      var fac = normalizarFactura({ cliente: g(f, 'nombre'), numero: num, emision: g(f, 'fecha'), recepcion: g(f, 'operacion') > '' && leerFecha(g(f, 'operacion')) > leerFecha(g(f, 'fecha')) ? g(f, 'operacion') : '', monto: g(f, 'total'), notas: g(f, 'nif') ? 'NIF ' + g(f, 'nif') : '' }, 'ES');
      var imp = leerMonto(g(f, 'cobroImporte'), 'ES'), fc = leerFecha(g(f, 'cobroFecha'));
      if (imp > 0) fac.abonos.push({ fecha: fc || fac.emision, monto: Math.min(imp, fac.monto), nota: 'cobro del libro' });
      var e = validarFactura(fac);
      if (e.length) { omitidas.push(fila + ': ' + e.join(' ')); return; }
      facturas.push(fac); vistas[clave] = fac;
    });
    if (repetidas) notas.push(repetidas + (repetidas === 1 ? ' línea repetida' : ' líneas repetidas') + ' de una misma factura (una por tipo de IVA) se unieron en una sola.');
    notas.push('Libro de facturas expedidas (formato de la AEAT). Guárdalo como CSV desde Excel antes de subirlo.');
    return { facturas: facturas, omitidas: omitidas, notas: notas };
  }
  function importarTabla(filas, cod) {
    if (!filas || filas.length < 2) throw new Error('El archivo no tiene filas de facturas (se necesita una fila de encabezados y al menos una factura).');
    var formato = detectarFormato(filas), r;
    if (formato === 'rcv-sii') r = desdeRCV(filas);
    else if (formato === 'aeat-expedidas') r = desdeLibroES(filas);
    else { r = facturasDesdeTabla(filas, cod); r.notas = []; }
    r.formato = formato;
    r.nombreFormato = { 'rcv-sii': 'Registro de Compras y Ventas del SII (ventas)', 'aeat-expedidas': 'Libro registro de facturas expedidas (AEAT)', generico: 'Planilla de facturas' }[formato];
    if (formato === 'rcv-sii' && cod !== 'CL') r.notas.unshift('Este archivo es del SII de Chile, pero tu país está en España: cámbialo en «Tu negocio y tasas» para que se apliquen las reglas chilenas.');
    if (formato === 'aeat-expedidas' && cod !== 'ES') r.notas.unshift('Este archivo es de la AEAT de España, pero tu país está en Chile: cámbialo en «Tu negocio y tasas» para que se apliquen las reglas españolas.');
    return r;
  }
  var CAB_RCV = 'Nro;Tipo Doc;Tipo Venta;Rut cliente;Razon Social;Folio;Fecha Docto;Fecha Recepcion;Fecha Acuse Recibo;Fecha Reclamo;Monto Exento;Monto Neto;Monto IVA;Monto total;IVA Retenido Total;IVA Retenido Parcial;IVA no retenido;IVA propio;IVA Terceros;RUT Emisor Liquid. Factura;Neto Comision Liquid. Factura;Exento Comision Liquid. Factura;IVA Comision Liquid. Factura;IVA fuera de plazo;Tipo Docto. Referencia;Folio Docto. Referencia;Num. Ident. Receptor Extranjero;Nacionalidad Receptor Extranjero;Credito empresa constructora;Impto. Zona Franca (Ley 18211);Garantia Dep. Envases;Indicador Venta sin Costo;Indicador Servicio Periodico;Monto No facturable;Total Monto Periodo;Venta Pasajes Transporte Nacional;Venta Pasajes Transporte Internacional;Numero Interno;Codigo Sucursal;NCE o NDE sobre Fact. de Compra;Codigo Otro Imp.;Valor Otro Imp.;Tasa Otro Imp.';
  function filaRCV(o) {
    var c = new Array(43).join(';').split(';');
    c[0] = o.nro; c[1] = o.tipo; c[2] = 'Del Giro'; c[3] = o.rut; c[4] = o.nombre; c[5] = o.folio; c[6] = o.fecha; c[7] = o.recep || ''; c[8] = ''; c[9] = o.reclamo || '';
    c[10] = '0'; c[11] = String(Math.round(o.total / 1.19)); c[12] = String(o.total - Math.round(o.total / 1.19)); c[13] = String(o.total); c[24] = o.refTipo || ''; c[25] = o.refFolio || '';
    return c.join(';');
  }
  // Ejemplo con datos ficticios, con las fechas relativas a hoy para que siempre muestre todos los casos
  function ejemploRCV(hoy) {
    var F = function (n) { var d = sumarDias(hoy || hoyISO(), n).split('-'); return d[2] + '/' + d[1] + '/' + d[0]; };
    return CAB_RCV + '\n' + [
      filaRCV({ nro: 1, tipo: 33, rut: '76111111-1', nombre: 'Ferreteria Central Ltda', folio: 2201, fecha: F(-70), recep: F(-69) + ' 10:12:44', total: 1190000 }),
      filaRCV({ nro: 2, tipo: 33, rut: '76222222-2', nombre: 'Panaderia San Jose SpA', folio: 2205, fecha: F(-40), recep: F(-40) + ' 18:03:10', total: 357000 }),
      filaRCV({ nro: 3, tipo: 61, rut: '76222222-2', nombre: 'Panaderia San Jose SpA', folio: 310, fecha: F(-35), total: 59500, refTipo: 33, refFolio: 2205 }),
      filaRCV({ nro: 4, tipo: 33, rut: '76333333-3', nombre: 'Almacen Dona Rosa', folio: 2211, fecha: F(-12), recep: F(-11) + ' 09:30:00', reclamo: F(-6) + ' 11:00:00', total: 238000 }),
      filaRCV({ nro: 5, tipo: 33, rut: '76444444-4', nombre: 'Clinica Los Pinos SpA', folio: 2214, fecha: F(-4), recep: F(-3) + ' 12:00:00', total: 892500 }),
      filaRCV({ nro: 6, tipo: 39, rut: '66666666-6', nombre: 'Boletas del dia', folio: 99, fecha: F(-2), total: 15000 })
    ].join('\n') + '\n';
  }
  function ejemploLibroES(hoy) {
    var F = function (n) { var d = sumarDias(hoy || hoyISO(), n).split('-'); return d[2] + '/' + d[1] + '/' + d[0]; };
    return 'Fecha Expedición;Fecha Operación;Identificación de la Factura;;;NIF Destinatario;;;Nombre Destinatario;Total Factura;Base Imponible;Tipo de IVA;Cuota IVA Repercutida;Cobro;;;\n' +
      ';;Serie;Número;Número-Final;Tipo;Código País;Identificación;;;;;;Fecha;Importe;Medio Utilizado;Identificación Medio Utilizado\n' +
      F(-75) + ';' + F(-76) + ';A;2026-118;;;;B00000001;Reformas Levante SL;2420,00;2000,00;21;420,00;;;;\n' +
      F(-50) + ';' + F(-50) + ';A;2026-131;;;;B00000002;Hostal Mirador SL;1331,00;1000,00;21;210,00;' + F(-20) + ';500,00;Transferencia;\n' +
      F(-50) + ';' + F(-50) + ';A;2026-131;;;;B00000002;Hostal Mirador SL;1331,00;100,00;10;10,00;;;;\n' +
      F(-20) + ';' + F(-20) + ';A;2026-140;;;;B00000003;Academia Norte SL;605,00;500,00;21;105,00;;;;\n';
  }

  var API = {
    FUENTES: FUENTES, TASAS_ES: TASAS_ES, PAISES: PAISES, ETAPAS: ETAPAS, TIPOS_MSG: TIPOS_MSG, TRAMOS_ANT: TRAMOS_ANT,
    plegar: plegar, htmlSeguro: htmlSeguro, pais: pais, redondear: redondear, dinero: dinero, pct: pct, leerMonto: leerMonto, leerTasa: leerTasa,
    esISO: esISO, dias: dias, sumarDias: sumarDias, hoyISO: hoyISO, fechaLarga: fechaLarga, fechaCorta: fechaCorta, leerFecha: leerFecha,
    estadoVacio: estadoVacio, normalizarFactura: normalizarFactura, validarFactura: validarFactura,
    inicioPlazo: inicioPlazo, venceLegal: venceLegal, vencimiento: vencimiento, avisosPlazo: avisosPlazo,
    pagadoHasta: pagadoHasta, saldoEn: saldoEn, fechaPagoTotal: fechaPagoTotal, tasaEn: tasaEn, validarTabla: validarTabla,
    calcularMora: calcularMora, etapa: etapa, ultimaGestion: ultimaGestion, proximaAccion: proximaAccion, planCuotas: planCuotas,
    mensaje: mensaje, enlaceWA: enlaceWA, resumen: resumen,
    leerCSV: leerCSV, aCSV: aCSV, facturasDesdeTabla: facturasDesdeTabla, exportarCSV: exportarCSV, calendario: calendario,
    respaldo: respaldo, leerRespaldo: leerRespaldo, ejemplo: ejemplo, ejemploCSV: ejemploCSV,
    plazoReclamo: plazoReclamo, reclamosAbiertos: reclamosAbiertos, estadoCuenta: estadoCuenta, htmlEstadoCuenta: htmlEstadoCuenta, htmlLiquidacion: htmlLiquidacion,
    lote: lote, mensajeVarias: mensajeVarias, marcarEnviado: marcarEnviado, loteCSV: loteCSV,
    detectarFormato: detectarFormato, importarTabla: importarTabla, ejemploRCV: ejemploRCV, ejemploLibroES: ejemploLibroES
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  raiz.CobroEnRegla = API;
})(typeof self !== 'undefined' ? self : this);
