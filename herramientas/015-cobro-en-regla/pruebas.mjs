// Pruebas de Cobro en Regla (Node, sin dependencias): node pruebas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const C = req('./logica.js');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };
const cerca = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);
const estado = (pais, tasasCL) => { const e = C.estadoVacio(); e.negocio.pais = pais; if (tasasCL) e.tasas.CL = tasasCL; return e; };
const fac = (o, pais = 'ES') => C.normalizarFactura(o, pais);

// ---------- Fechas ----------
t('fechas: formatos de Chile, España, ISO y Excel', () => {
  assert.equal(C.leerFecha('15-12-2026'), '2026-12-15');
  assert.equal(C.leerFecha('15/12/26'), '2026-12-15');
  assert.equal(C.leerFecha('2026-12-15'), '2026-12-15');
  assert.equal(C.leerFecha('15.12.2026'), '2026-12-15');
  assert.equal(C.leerFecha('46371'), '2026-12-15');
  assert.equal(C.leerFecha('31-02-2026'), '');
  assert.equal(C.leerFecha('mañana'), '');
});
t('fechas: días entre fechas y cruces de año bisiesto', () => {
  assert.equal(C.dias('2026-01-01', '2026-12-31'), 364);
  assert.equal(C.dias('2028-02-28', '2028-03-01'), 2);
  assert.equal(C.sumarDias('2026-12-20', 30), '2027-01-19');
  assert.equal(C.fechaLarga('2026-07-01'), '1 de julio de 2026');
  assert.equal(C.fechaCorta('2026-07-01'), '01-07-2026');
});

// ---------- Montos ----------
t('montos: pesos chilenos y euros', () => {
  assert.equal(C.leerMonto('$1.190.000', 'CL'), 1190000);
  assert.equal(C.leerMonto('1.299,50 €', 'ES'), 1299.5);
  assert.equal(C.leerMonto('1,299.50', 'ES'), 1299.5);
  assert.equal(C.leerMonto('', 'CL'), 0);
  assert.equal(C.dinero(1190000, 'CL'), '$1.190.000');
  assert.equal(C.dinero(1299.5, 'ES'), '1.299,50 €');
  assert.equal(C.leerTasa('10,40 %'), 10.4);
  assert.equal(C.leerTasa('x'), null);
});

// ---------- Plazos ----------
t('plazo legal: 30 días desde la recepción (o la emisión si no hay recepción)', () => {
  assert.equal(C.vencimiento(fac({ cliente: 'A', monto: 100, emision: '2026-10-01', recepcion: '2026-10-03' }), 'ES'), '2026-11-02');
  assert.equal(C.vencimiento(fac({ cliente: 'A', monto: 100, emision: '2026-10-01' }), 'CL'), '2026-10-31');
  assert.equal(C.vencimiento(fac({ cliente: 'A', monto: 100, emision: '2026-10-01', vence: '2026-10-20' }), 'CL'), '2026-10-20');
});
t('plazo pactado: avisa si pasa de 60 días en España o de 30 en Chile', () => {
  const f = fac({ cliente: 'A', monto: 100, emision: '2026-01-01', vence: '2026-04-01' });
  assert.match(C.avisosPlazo(f, 'ES')[0], /60 días/);
  assert.match(C.avisosPlazo(f, 'CL')[0], /30 días corridos/);
  assert.equal(C.avisosPlazo(fac({ cliente: 'A', monto: 100, emision: '2026-01-01', vence: '2026-02-15' }), 'ES').length, 0);
});

// ---------- Interés en España ----------
t('España: tasas oficiales precargadas (BOE)', () => {
  assert.equal(C.tasaEn('2026-03-15', C.TASAS_ES).tasa, 10.15);
  assert.equal(C.tasaEn('2026-07-01', C.TASAS_ES).tasa, 10.40);
  assert.equal(C.tasaEn('2027-01-01', C.TASAS_ES), null);
});
t('España: 10.000 € vencida el 31-07, calculada al 30-09 → 61 días al 10,40 % + 40 €', () => {
  const e = estado('ES');
  const f = fac({ cliente: 'A', monto: 10000, emision: '2026-07-01', vence: '2026-07-31' });
  const m = C.calcularMora(f, e, '2026-09-30');
  assert.equal(m.diasMora, 61);
  cerca(m.interes, 10000 * 0.104 * 61 / 365); // 173,81
  assert.equal(m.interes, 173.81);
  assert.equal(m.compensacion, 40);
  assert.equal(m.total, 10213.81);
});
t('España: cruza de semestre y aplica cada tasa en su tramo', () => {
  const e = estado('ES');
  const f = fac({ cliente: 'A', monto: 5000, emision: '2026-05-01', vence: '2026-05-31' });
  const m = C.calcularMora(f, e, '2026-07-31');
  // 01-06 al 30-06: 30 días a 10,15 %; 01-07 al 31-07: 31 días a 10,40 %
  assert.equal(m.tramos.length, 2);
  assert.deepEqual(m.tramos.map(x => [x.desde, x.hasta, x.dias, x.tasa]), [['2026-06-01', '2026-06-30', 30, 10.15], ['2026-07-01', '2026-07-31', 31, 10.40]]);
  const esperado = 5000 * 0.1015 * 30 / 365 + 5000 * 0.104 * 31 / 365;
  cerca(m.interes, esperado);
  assert.equal(m.diasMora, 61);
});
t('España: avisa si falta la tasa de un período (2027 aún no publicada)', () => {
  const e = estado('ES');
  const m = C.calcularMora(fac({ cliente: 'A', monto: 1000, emision: '2026-11-01', vence: '2026-12-01' }), e, '2027-01-10');
  assert.equal(m.faltan.length, 1);
  assert.match(m.faltan[0], /^2027-01-01/);
  cerca(m.interes, 1000 * 0.104 * 30 / 365);
});
t('España: tasa pactada en el contrato manda sobre la legal', () => {
  const e = estado('ES');
  const m = C.calcularMora(fac({ cliente: 'A', monto: 1000, emision: '2026-05-01', vence: '2026-05-31', tasaPactada: '12' }), e, '2026-07-31');
  assert.equal(m.tramos.length, 1);
  cerca(m.interes, 1000 * 0.12 * 61 / 365);
});
t('España: abono parcial baja la base del interés desde el día siguiente', () => {
  const e = estado('ES');
  const f = fac({ cliente: 'A', monto: 1000, emision: '2026-07-01', vence: '2026-07-31', abonos: [{ fecha: '2026-08-10', monto: 600 }] });
  const m = C.calcularMora(f, e, '2026-08-30');
  // 10 días sobre 1000 y 20 días sobre 400
  cerca(m.interes, 1000 * 0.104 * 10 / 365 + 400 * 0.104 * 20 / 365);
  assert.equal(m.saldo, 400);
  assert.equal(m.saldoVence, 1000);
  assert.equal(m.total, C.redondear(400 + m.interes + 40, 'ES'));
});
t('España: pagada tarde → el interés se corta el día del pago total', () => {
  const e = estado('ES');
  const f = fac({ cliente: 'A', monto: 1000, emision: '2026-07-01', vence: '2026-07-31', abonos: [{ fecha: '2026-08-20', monto: 1000 }] });
  const m = C.calcularMora(f, e, '2026-12-01');
  assert.equal(m.diasMora, 20);
  assert.equal(m.saldo, 0);
  assert.equal(m.pagadaEl, '2026-08-20');
  assert.equal(C.etapa(f, e, '2026-12-01'), 'pagada');
});
t('sin mora: vence en el futuro o se pagó a tiempo', () => {
  const e = estado('ES');
  let m = C.calcularMora(fac({ cliente: 'A', monto: 1000, emision: '2026-12-01' }), e, '2026-12-16');
  assert.equal(m.diasMora, 0); assert.equal(m.interes, 0); assert.equal(m.compensacion, 0); assert.equal(m.total, 1000);
  m = C.calcularMora(fac({ cliente: 'A', monto: 1000, emision: '2026-07-01', vence: '2026-07-31', abonos: [{ fecha: '2026-07-30', monto: 1000 }] }), e, '2026-12-16');
  assert.equal(m.diasMora, 0); assert.equal(m.total, 0);
});

// ---------- Interés en Chile ----------
t('Chile: interés corriente (base 360) más comisión fija del 1 % del saldo insoluto', () => {
  const e = estado('CL', [{ desde: '2026-01-01', hasta: '2026-12-31', tasa: 20 }]);
  const f = fac({ cliente: 'A', monto: 1190000, emision: '2026-09-01', recepcion: '2026-09-01' }, 'CL');
  const m = C.calcularMora(f, e, '2026-11-30');
  assert.equal(m.vence, '2026-10-01');
  assert.equal(m.diasMora, 60);
  assert.equal(m.interes, Math.round(1190000 * 0.20 * 60 / 360)); // 39.667
  assert.equal(m.compensacion, 11900);
  assert.equal(m.total, 1190000 + 39667 + 11900);
});
t('Chile: sin tasa cargada → interés 0 y aviso de que falta', () => {
  const e = estado('CL');
  const m = C.calcularMora(fac({ cliente: 'A', monto: 100000, emision: '2026-09-01' }, 'CL'), e, '2026-11-30');
  assert.equal(m.interes, 0); assert.equal(m.faltan.length, 1); assert.equal(m.compensacion, 1000);
});
t('tabla de tasas: detecta superposiciones y fechas al revés', () => {
  assert.equal(C.validarTabla(C.TASAS_ES).length, 0);
  const e = C.validarTabla([{ desde: '2026-01-01', hasta: '2026-06-30', tasa: 10 }, { desde: '2026-06-01', hasta: '2026-05-01', tasa: 120 }]);
  assert.ok(e.some(x => /superponen/.test(x)));
  assert.ok(e.some(x => /anterior/.test(x)));
  assert.ok(e.some(x => /entre 0 y 100/.test(x)));
});

// ---------- Etapas y acciones ----------
t('etapas: al día, vence pronto, vencida, morosa, disputa', () => {
  const e = estado('ES');
  const H = '2026-12-16';
  assert.equal(C.etapa(fac({ cliente: 'A', monto: 1, emision: '2026-12-10' }), e, H), 'aldia');
  assert.equal(C.etapa(fac({ cliente: 'A', monto: 1, emision: '2026-11-20' }), e, H), 'pronto');
  assert.equal(C.etapa(fac({ cliente: 'A', monto: 1, emision: '2026-11-01' }), e, H), 'vencida');
  assert.equal(C.etapa(fac({ cliente: 'A', monto: 1, emision: '2026-10-01' }), e, H), 'seria');
  assert.equal(C.etapa(fac({ cliente: 'A', monto: 1, emision: '2026-10-01', disputa: true }), e, H), 'disputa');
});
t('escalera de cobro: recordatorio → vencida → intereses → negociación previa (España)', () => {
  const e = estado('ES'), H = '2026-12-16';
  const f = fac({ cliente: 'A', monto: 1000, emision: '2026-11-20' });
  assert.equal(C.proximaAccion(f, e, H).tipo, 'recordatorio');
  f.gestiones.push({ fecha: H, tipo: 'recordatorio', nota: '' });
  assert.equal(C.proximaAccion(f, e, H), null);
  const g = fac({ cliente: 'A', monto: 1000, emision: '2026-11-10' });
  assert.equal(C.proximaAccion(g, e, H).tipo, 'vencida');
  g.gestiones.push({ fecha: '2026-12-11', tipo: 'vencida', nota: '' });
  assert.equal(C.proximaAccion(g, e, H).tipo, 'intereses');
  g.gestiones.push({ fecha: '2026-12-12', tipo: 'intereses', nota: '' });
  assert.equal(C.proximaAccion(g, e, H).tipo, 'masc');
  g.masc = '2026-12-12';
  const a = C.proximaAccion(g, e, H);
  assert.equal(a.tipo, 'espera'); assert.match(a.txt, /11-01-2027/);
  assert.equal(C.proximaAccion(g, e, '2027-01-12').tipo, 'judicial');
});
t('escalera en Chile: tras el requerimiento propone plan de pago', () => {
  const e = estado('CL'), H = '2026-12-16';
  const g = fac({ cliente: 'A', monto: 1000, emision: '2026-10-01', gestiones: [{ fecha: '2026-11-10', tipo: 'vencida' }, { fecha: '2026-11-20', tipo: 'intereses' }] }, 'CL');
  assert.equal(C.proximaAccion(g, e, H).tipo, 'acuerdo');
});
t('gestión reciente: espera 4 días antes de insistir', () => {
  const e = estado('ES');
  const g = fac({ cliente: 'A', monto: 1000, emision: '2026-10-01', gestiones: [{ fecha: '2026-12-14', tipo: 'vencida' }] });
  assert.equal(C.proximaAccion(g, e, '2026-12-16').tipo, 'espera');
});

// ---------- Plan de cuotas ----------
t('plan de cuotas: suma exacta y fechas', () => {
  const p = C.planCuotas(1000, 3, '2026-12-20', 30, 'ES');
  assert.deepEqual(p.map(x => x.monto), [333.33, 333.33, 333.34]);
  assert.deepEqual(p.map(x => x.fecha), ['2026-12-20', '2027-01-19', '2027-02-18']);
  const q = C.planCuotas(100000, 3, '2026-12-20', 30, 'CL');
  assert.equal(q.reduce((s, x) => s + x.monto, 0), 100000);
});

// ---------- Mensajes ----------
t('mensajes: requerimiento con desglose y ley de cada país', () => {
  const e = estado('ES'); e.negocio.nombre = 'Mi Taller'; e.negocio.firma = 'Ana';
  const f = fac({ cliente: 'Cliente', contacto: 'Luis', numero: '77', monto: 10000, emision: '2026-07-01', vence: '2026-07-31' });
  const m = C.mensaje('intereses', f, e, '2026-09-30');
  assert.match(m, /Ley 3\/2004/); assert.match(m, /173,81 €/); assert.match(m, /40,00 €/); assert.match(m, /10\.213,81 €/); assert.match(m, /N\.º 77/);
  const cl = estado('CL', [{ desde: '2026-01-01', hasta: '2026-12-31', tasa: 20 }]);
  const g = fac({ cliente: 'C', numero: '5', monto: 1190000, emision: '2026-09-01' }, 'CL');
  const mc = C.mensaje('intereses', g, cl, '2026-11-30');
  assert.match(mc, /Ley 19\.983/); assert.match(mc, /\$11\.900/); assert.match(mc, /2 ter/);
});
t('mensajes: negociación previa con plazo de 30 días naturales y recordatorio amable', () => {
  const e = estado('ES');
  const f = fac({ cliente: 'Cliente', monto: 1000, emision: '2026-07-01', vence: '2026-07-31' });
  const m = C.mensaje('masc', f, e, '2026-09-30', { cuotas: 3 });
  assert.match(m, /30 días naturales/); assert.match(m, /PROPUESTA DE NEGOCIACIÓN/); assert.match(m, /3 cuotas/);
  const r = C.mensaje('recordatorio', fac({ cliente: 'X', contacto: 'Eva', monto: 50, emision: '2026-12-01' }), e, '2026-12-16');
  assert.match(r, /^Hola Eva/); assert.match(r, /31 de diciembre de 2026/);
  for (const k of Object.keys(C.TIPOS_MSG)) assert.ok(C.mensaje(k, f, e, '2026-09-30').length > 40, k);
});
t('mensajes: enlace de WhatsApp con el texto codificado', () => {
  assert.equal(C.enlaceWA('Hola & chao', '+56 9 1234 5678'), 'https://wa.me/56912345678?text=Hola%20%26%20chao');
});

// ---------- Resumen ----------
t('resumen del ejemplo: antigüedad, clientes y acciones ordenadas', () => {
  const H = '2026-12-16', e = C.ejemplo('ES', H), r = C.resumen(e, H);
  assert.equal(e.facturas.length, 7);
  assert.equal(r.abiertas, 6);
  assert.ok(r.vencido > 0 && r.interes > 0);
  assert.equal(r.compensacion, 40 * 3); // tres facturas en mora (la de disputa no cuenta)
  assert.equal(r.antiguedad['61-90'].n + r.antiguedad['31-60'].n + r.antiguedad['0-30'].n + r.antiguedad['+90'].n, 3);
  assert.equal(r.listaClientes[0].cliente, 'Distribuidora Norte');
  assert.ok(r.acciones[0].accion.urgente);
  const hotel = r.listaClientes.find(c => c.cliente === 'Hotel Costa Azul');
  assert.equal(hotel.promedioPago, 39);
});
t('ejemplo de Chile: trae tasa marcada como ejemplo', () => {
  const e = C.ejemplo('CL', '2026-12-16');
  assert.match(e.tasas.CL[0].nota, /EJEMPLO/);
  assert.ok(C.resumen(e, '2026-12-16').interes > 0);
});

// ---------- CSV ----------
t('CSV: importa planilla con encabezados en español, pagos y fechas chilenas', () => {
  const r = C.facturasDesdeTabla(C.leerCSV(C.ejemploCSV()), 'CL');
  assert.equal(r.facturas.length, 3); assert.equal(r.omitidas.length, 0);
  const [a, b] = r.facturas;
  assert.equal(a.cliente, 'Ferretería Central'); assert.equal(a.numero, '5501'); assert.equal(a.emision, '2026-10-02'); assert.equal(a.vence, '2026-11-01'); assert.equal(a.monto, 1190000);
  assert.equal(b.abonos[0].monto, 100000);
});
t('CSV: muestra de programa de facturación español con «Importe» y «Fecha de vencimiento»', () => {
  const txt = readFileSync(new URL('./muestras/facturas-espana.csv', import.meta.url), 'utf8');
  const r = C.facturasDesdeTabla(C.leerCSV(txt), 'ES');
  assert.equal(r.facturas.length, 4); assert.equal(r.omitidas.length, 1);
  assert.match(r.omitidas[0], /Fila 6/);
  assert.equal(r.facturas[1].monto, 1452);
  assert.equal(r.facturas[0].vence, '2026-11-14');
  assert.equal(r.facturas[0].numero, '2026/118');
  assert.equal(r.facturas[1].abonos[0].monto, 500);
});
t('CSV: errores claros si faltan columnas', () => {
  assert.throws(() => C.facturasDesdeTabla(C.leerCSV('Total\n100'), 'CL'), /cliente/);
  assert.throws(() => C.facturasDesdeTabla(C.leerCSV('Cliente\nA'), 'CL'), /monto/);
  assert.throws(() => C.facturasDesdeTabla([['Cliente', 'Total']], 'CL'), /filas/);
});
t('CSV de salida: punto y coma, BOM, sin fórmulas y con total con ley', () => {
  const H = '2026-12-16', e = C.ejemplo('ES', H);
  e.facturas[0].cliente = '=HYPERLINK("x")';
  const s = C.exportarCSV(e, H);
  assert.ok(s.startsWith('﻿'));
  assert.ok(s.includes("'=HYPERLINK"));
  assert.ok(s.split('\r\n')[0].includes('Total con ley'));
  assert.equal(C.leerCSV(s).length, 8);
});

// ---------- Calendario y respaldo ----------
t('calendario .ics: un evento por factura abierta con alarma', () => {
  const H = '2026-12-16', e = C.ejemplo('ES', H), s = C.calendario(e, H);
  assert.equal((s.match(/BEGIN:VEVENT/g) || []).length, 6);
  assert.ok(s.includes('TRIGGER:-P2D'));
  assert.ok(s.includes('\\,') || !s.includes('SUMMARY:,'));
});
t('respaldo: ida y vuelta sin perder datos, y rechaza archivos ajenos', () => {
  const H = '2026-12-16', e = C.ejemplo('CL', H);
  const v = C.leerRespaldo(C.respaldo(e, H));
  assert.equal(v.facturas.length, 7); assert.equal(v.negocio.pais, 'CL'); assert.equal(v.tasas.CL[0].tasa, 20);
  assert.deepEqual(v.facturas[1].abonos, e.facturas[1].abonos);
  assert.throws(() => C.leerRespaldo('{"x":1}'), /Cobro en Regla/);
  assert.throws(() => C.leerRespaldo('no es json'), /JSON/);
});
t('validación de factura', () => {
  assert.equal(C.validarFactura(fac({ cliente: 'A', monto: 10, emision: '2026-01-01' })).length, 0);
  const e = C.validarFactura(fac({ cliente: '', monto: 0 }));
  assert.equal(e.length, 3);
  assert.match(C.validarFactura(fac({ cliente: 'A', monto: 1, emision: '2026-05-01', vence: '2026-04-01' }))[0], /anterior/);
});

console.log(`\n${n} pruebas pasaron`);
