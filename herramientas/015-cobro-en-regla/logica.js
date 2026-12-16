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
    if (tipo === 'recordatorio') return hola + 'te escribe ' + quien + emp + '. Te recuerdo que ' + fac + ' vence el ' + fechaLarga(m.vence) + '.' + saldoTxt + ' Si ya está programado el pago, no hace falta que respondas. ¡Gracias!' + pago;
    if (tipo === 'vencida') return hola + 'te escribe ' + quien + emp + '. ' + cap(fac) + ' venció el ' + fechaLarga(m.vence) + ' y todavía no registramos el pago.' + saldoTxt + ' ¿Me confirmas en qué fecha lo harán? Si ya lo pagaron, envíame el comprobante y lo reviso.' + pago;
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
    e.facturas = F.map(function (f) { return normalizarFactura(f, cod); });
    return e;
  }
  function ejemploCSV() {
    return 'Cliente;Folio;Fecha emisión;Fecha vencimiento;Total;Pagado\n' +
      'Ferretería Central;5501;02-10-2026;01-11-2026;$1.190.000;0\n' +
      'Panadería San José;5507;15-10-2026;;$357.000;$100.000\n' +
      'Almacén Doña Rosa;5512;20-11-2026;20-12-2026;$238.000;\n';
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
    respaldo: respaldo, leerRespaldo: leerRespaldo, ejemplo: ejemplo, ejemploCSV: ejemploCSV
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  raiz.CobroEnRegla = API;
})(typeof self !== 'undefined' ? self : this);
