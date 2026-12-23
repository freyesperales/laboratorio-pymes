// Pruebas de Conteo al Cierre (Node, sin dependencias): node pruebas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url);
const C = req('./logica.js');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };
const muestra = (f) => readFileSync(new URL('./muestras/' + f, import.meta.url), 'utf8');

// ---------- Números ----------
t('números: Chile, España e inglés', () => {
  assert.equal(C.leerNumero('1.234'), 1234);
  assert.equal(C.leerNumero('1.234,50'), 1234.5);
  assert.equal(C.leerNumero('1,234.50'), 1234.5);
  assert.equal(C.leerNumero('12,5'), 12.5);
  assert.equal(C.leerNumero('12.5'), 12.5);
  assert.equal(C.leerNumero('$ 2.390'), 2390);
  assert.equal(C.leerNumero('9,90 €'), 9.9);
  assert.equal(C.leerNumero('-3'), -3);
  assert.equal(C.leerNumero('1,234,567'), 1234567);
  assert.ok(Number.isNaN(C.leerNumero('')));
  assert.ok(Number.isNaN(C.leerNumero('abc')));
});
t('dinero y cantidades con separador de miles', () => {
  assert.equal(C.dinero(28370, 'CL'), '$28.370');
  assert.equal(C.dinero(-1234.567, 'ES'), '-1.234,57 €');
  assert.equal(C.cantidad(1500), '1.500');
  assert.equal(C.cantidad(2.5), '2,5');
});
t('fecha de cierre por defecto según el mes', () => {
  assert.equal(C.cierrePorDefecto('2026-12-21'), '2026-12-31');
  assert.equal(C.cierrePorDefecto('2027-01-04'), '2026-12-31');
  assert.equal(C.cierrePorDefecto('2027-06-30'), '2027-12-31');
});

// ---------- Códigos ----------
t('dígito verificador EAN-13, EAN-8, UPC-A y GTIN-14', () => {
  assert.equal(C.completarEAN13('400638133393'), '4006381333931');
  assert.deepEqual(C.tipoCodigo('4006381333931'), { tipo: 'EAN-13', valido: true });
  assert.deepEqual(C.tipoCodigo('4006381333932'), { tipo: 'EAN-13', valido: false });
  assert.equal(C.tipoCodigo('96385074').valido, true);      // EAN-8
  assert.equal(C.tipoCodigo('036000291452').valido, true);  // UPC-A
  assert.equal(C.tipoCodigo('10012345678902').valido, true); // GTIN-14
  assert.deepEqual(C.tipoCodigo('TOR-6X1'), { tipo: 'interno', valido: true });
  assert.deepEqual(C.tipoCodigo('12345'), { tipo: 'interno', valido: true });
});
t('normalizar código: apóstrofo de planilla, espacios y caracteres de control del lector', () => {
  assert.equal(C.normalizarCodigo("'0780123"), '0780123');
  assert.equal(C.normalizarCodigo(' 780 123 \r'), '780123');
  assert.equal(C.normalizarCodigo('780\u001d123'), '780123');
});
t('entrada rápida: multiplicadores sin romper SKU con X', () => {
  assert.deepEqual(C.leerEntrada('7801234567890'), { codigo: '7801234567890', cantidad: 1 });
  assert.deepEqual(C.leerEntrada('12*7801234567890'), { codigo: '7801234567890', cantidad: 12 });
  assert.deepEqual(C.leerEntrada('7801234567890*3'), { codigo: '7801234567890', cantidad: 3 });
  assert.deepEqual(C.leerEntrada('7801234567890 x3'), { codigo: '7801234567890', cantidad: 3 });
  assert.deepEqual(C.leerEntrada('3 x TOR-6X1'), { codigo: 'TOR-6X1', cantidad: 3 });
  assert.deepEqual(C.leerEntrada('TOR-6X1'), { codigo: 'TOR-6X1', cantidad: 1 });
  assert.deepEqual(C.leerEntrada('2,5*GRANEL'), { codigo: 'GRANEL', cantidad: 2.5 });
  assert.ok(C.leerEntrada('').error);
  assert.ok(C.leerEntrada('0*780').error);
});

// ---------- Conteo ----------
const base = () => {
  const e = C.estadoVacio('2026-12-21');
  e.productos = [
    C.normalizarProducto({ sku: 'A1', codigo: '4006381333931', nombre: 'Producto A', costo: 1000, esperado: { Bodega: 10, Sala: 5 } }),
    C.normalizarProducto({ sku: 'B2', codigo: '036000291452', nombre: 'Producto B', costo: 500, esperado: { Bodega: 4 } }),
    C.normalizarProducto({ sku: 'C3', nombre: 'Producto C sin código', costo: 200, esperado: { Sala: 2 } })
  ];
  return e;
};
t('resolver: por código, por SKU, sin mayúsculas y con el cero del UPC', () => {
  const e = base();
  assert.equal(C.resolver(e, '4006381333931').sku, 'A1');
  assert.equal(C.resolver(e, 'c3').sku, 'C3');
  assert.equal(C.resolver(e, '0036000291452').sku, 'B2');
  assert.equal(C.resolver(e, '999'), null);
});
t('registrar exige ubicación y avisa códigos desconocidos o mal leídos', () => {
  const e = base();
  assert.throws(() => C.registrar(e, { entrada: '4006381333931', ubicacion: '' }), /ubicación/);
  const a = C.registrar(e, { entrada: '3*4006381333931', ubicacion: 'Bodega', persona: 'Ana' });
  assert.equal(a.producto.sku, 'A1'); assert.equal(a.enUbicacion, 3); assert.equal(a.aviso, '');
  const b = C.registrar(e, { entrada: '4006381333931', ubicacion: 'Bodega' });
  assert.equal(b.enUbicacion, 4);
  const c = C.registrar(e, { entrada: '4006381333932', ubicacion: 'Bodega' });
  assert.equal(c.producto, null); assert.match(c.aviso, /dígito verificador/);
  const d = C.registrar(e, { entrada: '2000009999990', ubicacion: 'Sala' });
  assert.match(d.aviso, /no está en tu lista/);
  assert.deepEqual(e.ubicaciones, ['Bodega', 'Sala']);
  assert.equal(e.conteo.length, 4); assert.equal(e.seq, 4);
});
t('editar, eliminar con cero y deshacer lecturas', () => {
  const e = base();
  C.registrar(e, { entrada: '4006381333931', ubicacion: 'Bodega' });
  const l2 = C.registrar(e, { entrada: 'B2', ubicacion: 'Bodega' }).linea;
  C.editarLinea(e, l2.id, '4'); assert.equal(e.conteo[1].cantidad, 4);
  assert.throws(() => C.editarLinea(e, l2.id, 'x'), /no es válida/);
  assert.equal(C.editarLinea(e, l2.id, 0), null); assert.equal(e.conteo.length, 1);
  assert.equal(C.deshacer(e).codigo, '4006381333931'); assert.equal(e.conteo.length, 0);
  assert.equal(C.deshacer(e), null);
});
t('diferencias: sin contar mientras está abierto, faltante al terminar', () => {
  const e = base();
  C.registrar(e, { entrada: '8*4006381333931', ubicacion: 'Bodega' });
  C.registrar(e, { entrada: '5*4006381333931', ubicacion: 'Sala' });
  C.registrar(e, { entrada: '6*B2', ubicacion: 'Bodega' });
  let d = C.diferencias(e);
  const fila = (s) => d.filas.find(f => f.sku === s);
  assert.equal(fila('A1').contado, 13); assert.equal(fila('A1').dif, -2); assert.equal(fila('A1').estado, 'falta'); assert.equal(fila('A1').valorDif, -2000);
  assert.equal(fila('B2').estado, 'sobra'); assert.equal(fila('B2').valorDif, 1000);
  assert.equal(fila('C3').estado, 'pendiente'); assert.equal(fila('C3').valorDif, 0);
  assert.equal(d.valorFaltante, 2000); assert.equal(d.valorSobrante, 1000); assert.equal(d.neto, -1000);
  assert.equal(d.exactitud, 0); assert.equal(d.avance, 66.7);
  assert.equal(fila('A1').porUbicacion.Sala, 5);
  e.terminado = true; d = C.diferencias(e);
  assert.equal(d.filas.find(f => f.sku === 'C3').estado, 'falta');
  assert.equal(d.valorFaltante, 2400);
  assert.equal(d.filas[0].estado, 'falta'); // ordenadas: primero faltantes
});
t('producto nuevo y códigos desconocidos agrupados', () => {
  const e = base();
  C.registrar(e, { entrada: '2*999111', ubicacion: 'Bodega' });
  C.registrar(e, { entrada: '999111', ubicacion: 'Sala' });
  let des = C.desconocidos(e);
  assert.equal(des.length, 1); assert.equal(des[0].cantidad, 3); assert.deepEqual(des[0].ubicaciones, { Bodega: 2, Sala: 1 });
  C.agregarProducto(e, { nombre: 'Encontrado en bodega', codigo: '999111', costo: 100 });
  assert.equal(C.reconciliar(e), 2);
  const d = C.diferencias(e);
  assert.equal(d.desconocidos.length, 0);
  const f = d.filas.find(x => x.codigo === '999111');
  assert.equal(f.estado, 'nuevo'); assert.equal(f.valorDif, 300);
  assert.throws(() => C.agregarProducto(e, { nombre: 'Otro', codigo: '999111' }), /Ya existe/);
});
t('asignar un código desconocido a un producto existente', () => {
  const e = base();
  C.registrar(e, { entrada: '2*7700000000002', ubicacion: 'Sala' });
  assert.equal(C.asignarCodigo(e, '7700000000002', C.claveProducto(e.productos[2])), 1);
  assert.equal(e.productos[2].codigo, '7700000000002');
  assert.equal(C.diferencias(e).filas.find(f => f.sku === 'C3').estado, 'ok');
  assert.throws(() => C.asignarCodigo(e, 'x', 'no-existe'), /No encontré/);
});
t('resumen por ubicación con personas', () => {
  const e = base();
  C.registrar(e, { entrada: '4006381333931', ubicacion: 'Bodega', persona: 'Ana', hora: '2026-12-31T18:00:00Z' });
  C.registrar(e, { entrada: '999', ubicacion: 'Bodega', persona: 'Luis', hora: '2026-12-31T18:05:00Z' });
  const u = C.porUbicacion(e).find(x => x.ubicacion === 'Bodega');
  assert.equal(u.lecturas, 2); assert.deepEqual(u.personas, ['Ana', 'Luis']); assert.equal(u.desconocidas, 1);
  assert.equal(u.primera, '2026-12-31T18:00:00Z'); assert.equal(u.ultima, '2026-12-31T18:05:00Z');
});

// ---------- Importación ----------
t('CSV: separadores, comillas y BOM', () => {
  assert.deepEqual(C.leerCSV('\ufeffa;b\r\n"x;y";"di ""hola"""\n'), [['a', 'b'], ['x;y', 'di "hola"']]);
  assert.deepEqual(C.leerCSV('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(C.leerCSV('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});
t('planilla propia con stock por bodega en filas separadas', () => {
  const r = C.productosDesdeTabla(C.leerCSV(C.ejemploCSV()));
  assert.equal(r.formato, 'planilla');
  assert.equal(r.productos.length, 12);
  const tor = r.productos.find(p => p.sku === 'TOR-6X1');
  assert.deepEqual(tor.esperado, { Bodega: 40, 'Sala de ventas': 12 });
  assert.equal(tor.costo, 2390);
  assert.equal(C.tipoCodigo(tor.codigo).valido, true);
  assert.equal(r.avisos.length, 0);
});
t('planilla de un programa con otros nombres de columna', () => {
  const txt = 'Cod. Barras;Código;Glosa;Costo Promedio;Existencia\n7802820005455;BEB-001;Bebida 1,5 L;850;48\n7802820005456;BEB-002;Agua 600 ml;"1.020,5";12';
  const r = C.productosDesdeTabla(C.leerCSV(txt));
  assert.equal(r.productos[0].codigo, '7802820005455'); assert.equal(r.productos[0].sku, 'BEB-001');
  assert.equal(r.productos[1].costo, 1020.5); assert.equal(C.esperadoTotal(r.productos[0]), 48);
  assert.ok(r.avisos.some(a => /dígito verificador/.test(a)), 'avisa el código con dígito malo');
});
t('planilla sin stock ni costo: conteo a ciegas con avisos', () => {
  const r = C.productosDesdeTabla(C.leerCSV('Producto;Código\nClavo 2";CL2\nClavo 3";CL3'));
  assert.equal(r.productos.length, 2);
  assert.equal(r.avisos.length, 2);
  assert.throws(() => C.productosDesdeTabla(C.leerCSV('Fecha;Monto\n1;2')), /código, SKU o nombre/);
  assert.throws(() => C.productosDesdeTabla([['a']]), /no tiene filas/);
});
t('inventario de Shopify: variantes, ubicaciones y «Not stocked»', () => {
  const r = C.productosDesdeTabla(C.leerCSV(C.ejemploShopify()));
  assert.equal(r.formato, 'shopify-inventario');
  assert.equal(r.productos.length, 3);
  const m = r.productos.find(p => p.sku === 'POL-M-NEG');
  assert.deepEqual(m.esperado, { 'Bodega central': 20, Tienda: 5 });
  assert.equal(m.nombre, 'Polera algodón · M / Negro');
  assert.equal(m.shopify.handle, 'polera-algodon');
  const taza = r.productos.find(p => p.sku === 'TAZA-01');
  assert.deepEqual(taza.esperado, { 'Bodega central': 30 });
  assert.equal(taza.nombre, 'Taza cerámica');
  assert.ok(r.avisos.some(a => /no trae costos/.test(a)));
});
t('muestra real de formato: exportación de productos de Shopify', () => {
  const r = C.productosDesdeTabla(C.leerCSV(muestra('shopify-productos.csv')));
  assert.equal(r.formato, 'shopify-productos');
  assert.equal(r.productos.length, 3);
  const g = r.productos.find(p => p.sku === 'GOR-AZ-L');
  assert.equal(g.nombre, 'Gorro de lana · L / Azul'); assert.equal(g.costo, 4500); assert.equal(g.codigo, '7801234500013'); assert.deepEqual(g.esperado, { '': 7 });
});
t('importar: reemplazar y combinar costos después de Shopify, y reenlazar lecturas', () => {
  const e = C.estadoVacio('2026-12-21');
  C.registrar(e, { entrada: '2*POL-S-NEG', ubicacion: 'Tienda' });
  assert.equal(e.conteo[0].clave, '');
  const r1 = C.importar(e, C.ejemploShopify(), 'reemplazar');
  assert.equal(r1.total, 3); assert.equal(r1.relecturas, 1);
  assert.equal(e.conteo[0].clave, 'pol-s-neg');
  assert.ok(e.ubicaciones.includes('Bodega central'));
  const r2 = C.importar(e, 'SKU;Costo;Código de barras\nPOL-S-NEG;3200;7801234500020\nTAZA-01;1800;\nNUEVO-1;100;', 'combinar');
  assert.equal(r2.actualizados, 2); assert.equal(r2.agregados, 1);
  const p = e.productos.find(x => x.sku === 'POL-S-NEG');
  assert.equal(p.costo, 3200); assert.equal(p.codigo, '7801234500020'); assert.deepEqual(p.esperado, { 'Bodega central': 12 });
  assert.ok(p.shopify, 'conserva los datos de Shopify');
});

// ---------- Exportación ----------
t('CSV de Shopify: solo ubicaciones contadas, vacío = no cambiar', () => {
  const e = C.estadoVacio('2026-12-21');
  C.importar(e, C.ejemploShopify(), 'reemplazar');
  C.registrar(e, { entrada: '10*POL-S-NEG', ubicacion: 'Bodega central' });
  C.registrar(e, { entrada: '19*POL-M-NEG', ubicacion: 'Bodega central' });
  C.registrar(e, { entrada: 'TAZA-01', ubicacion: 'Vitrina' });
  e.terminado = true;
  const r = C.exportarShopify(e);
  const filas = C.leerCSV(r.csv);
  assert.deepEqual(filas[0].slice(-2), ['On hand (current)', 'On hand (new)']);
  assert.equal(r.filas, 4);
  const busca = (sku, ub) => filas.find(f => f[8] === sku && f[9] === ub);
  assert.equal(busca('POL-S-NEG', 'Bodega central')[12], '10');
  assert.equal(busca('POL-M-NEG', 'Bodega central')[12], '19');
  assert.equal(busca('POL-M-NEG', 'Tienda')[12], '', 'Tienda no se contó: no cambiar');
  assert.equal(busca('TAZA-01', 'Bodega central')[12], '0', 'se contó la bodega y no apareció la taza');
  assert.equal(busca('POL-S-NEG', 'Bodega central')[3], 'S');
  assert.ok(r.avisos.some(a => /Vitrina/.test(a)));
  e.terminado = false;
  assert.ok(C.exportarShopify(e).avisos.some(a => /no está marcado como terminado/.test(a)));
  assert.throws(() => C.exportarShopify(C.estadoVacio()), /inventario de Shopify/);
});
t('CSV de diferencias para el contador, protegido contra fórmulas', () => {
  const e = C.ejemplo('2026-12-21');
  const filas = C.leerCSV(C.exportarDiferencias(e));
  assert.equal(filas[0][0], 'SKU');
  assert.equal(filas.length, 1 + 12 + 1);
  assert.ok(filas.some(f => f[2] === '(código sin producto)'));
  assert.ok(filas[1][1].startsWith("'"), 'el código conserva sus ceros en Excel');
  assert.equal(C.aCSV([['=HIPERVINCULO("x")']]).replace(/^\ufeff/, '').trim(), `"'=HIPERVINCULO(""x"")"`);
  assert.equal(C.aCSV([['=1+1']]).replace(/^\ufeff/, '').trim(), "'=1+1");
  assert.equal(C.aCSV([['-5']]).replace(/^\ufeff/, '').trim(), '-5');
  const l = C.leerCSV(C.exportarLecturas(e));
  assert.equal(l.length, 17); assert.equal(l[1][2], 'Bodega');
});
t('respaldo JSON: ida y vuelta, y rechazo de archivos ajenos', () => {
  const e = C.ejemplo('2026-12-21'); e.terminado = true;
  const v = C.leerRespaldo(C.respaldo(e, '2026-12-21'));
  assert.equal(v.productos.length, 12); assert.equal(v.conteo.length, 16); assert.equal(v.terminado, true);
  assert.deepEqual(C.diferencias(v).neto, C.diferencias(e).neto);
  assert.equal(v.seq, 16);
  assert.throws(() => C.leerRespaldo('{'), /JSON dañado/);
  assert.throws(() => C.leerRespaldo('{"a":1}'), /no es un respaldo/);
});
t('acta: totales, borrador, nota por país y texto escapado', () => {
  const e = C.ejemplo('2026-12-21');
  e.negocio.nombre = '<b>Ferre</b>';
  let a = C.htmlActa(e, '2026-12-31');
  assert.match(a, /Borrador/);
  assert.match(a, /&lt;b&gt;Ferre/);
  assert.match(a, /31 de diciembre de 2026/);
  assert.match(a, /SII/);
  e.terminado = true; e.negocio.pais = 'ES';
  a = C.htmlActa(e, '2026-12-31');
  assert.doesNotMatch(a, /Borrador/);
  assert.match(a, /precio de adquisición/);
  assert.match(a, /€/);
});
t('ejemplo: ferretería con faltantes, sobrante, pendientes y un código desconocido', () => {
  const e = C.ejemplo('2026-12-21');
  const d = C.diferencias(e);
  assert.equal(e.productos.length, 12);
  assert.deepEqual(d.n, { ok: 2, falta: 6, sobra: 1, pendiente: 3, nuevo: 0 });
  assert.equal(d.desconocidos.length, 1);
  assert.equal(d.desconocidos[0].tipo.valido, true);
  assert.ok(d.valorFaltante > 0 && d.valorSobrante > 0);
  e.productos.forEach(p => assert.equal(C.tipoCodigo(p.codigo).valido, true));
});

// ---------- Fase 2 · equipo ----------
const base2 = () => { const e = C.estadoVacio('2027-01-04'); C.importar(e, 'Codigo;SKU;Nombre;Costo;Precio venta;Stock;Bodega\n;A1;Alfa;1000;2380;10;Bodega\n;B1;Beta;500;595;20;Bodega\n;C1;Gama;100;;5;Sala\n'); return e; };
const contar = (e, persona, sku, cant, ub = 'Bodega', hora = '2026-12-31T15:00:00Z') => C.registrar(e, { codigo: sku, cantidad: cant, ubicacion: ub, persona, hora });
const telefono = (e, persona, op) => { const x = C.leerRespaldo(C.respaldoEquipo(e, op, '2026-12-31')); x._p = persona; return x; };
t('archivo para el equipo: sin costos, precios, stock ni primer conteo', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 7); C.crearRecuento(e, ['a1']);
  const o = JSON.parse(C.respaldoEquipo(e, { ciego: true }, '2026-12-31')).datos;
  assert.equal(o.productos.length, 3); assert.equal(o.conteo.length, 0); assert.equal(o.ciego, true);
  o.productos.forEach(p => { assert.equal(p.costo, 0); assert.equal(p.precio, 0); assert.deepEqual(p.esperado, {}); });
  assert.equal(o.recuento.length, 1); assert.equal(o.recuento[0].primera, null);
  const abierto = JSON.parse(C.respaldoEquipo(e, { ciego: false })).datos;
  assert.equal(abierto.productos[0].esperado.Bodega, 10); assert.equal(abierto.productos[0].costo, 0);
});
t('fusionar: suma lecturas, no duplica al repetir y conserva stock y costos propios', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 10);
  const l = telefono(e); contar(l, 'Luis', 'B1', 18); contar(l, 'Luis', 'C1', 5, 'sala ');
  const f = C.respaldo(l);
  let r = C.fusionar(e, f);
  assert.equal(r.nuevas, 2); assert.deepEqual(r.personas, ['Luis']); assert.equal(e.conteo.length, 3);
  assert.ok(!e.ubicaciones.includes('sala'), '«sala » es la misma ubicación que «Sala»');
  assert.equal(e.productos[0].costo, 1000); assert.equal(e.productos[0].esperado.Bodega, 10);
  r = C.fusionar(e, f);
  assert.equal(r.nuevas, 0); assert.equal(r.repetidas, 2); assert.equal(e.conteo.length, 3);
  assert.equal(new Set(e.conteo.map(x => x.id)).size, 3);
  assert.deepEqual(C.diferencias(e).n, { ok: 2, falta: 1, sobra: 0, pendiente: 0, nuevo: 0 });
});
t('fusionar: una corrección o un borrado posterior en el otro teléfono se respeta', () => {
  const e = base2(), l = telefono(e); contar(l, 'Luis', 'B1', 18); contar(l, 'Luis', 'A1', 3);
  C.fusionar(e, C.respaldo(l));
  C.editarLinea(l, 1, 20); C.editarLinea(l, 2, 0);
  const r = C.fusionar(e, C.respaldo(l));
  assert.equal(r.actualizadas, 1); assert.equal(r.quitadas, 1);
  assert.equal(e.conteo.length, 1); assert.equal(e.conteo[0].cantidad, 20);
});
t('fusionar: lo que borré aquí no vuelve al sumar el archivo otra vez', () => {
  const e = base2(), l = telefono(e); contar(l, 'Luis', 'B1', 18); const f = C.respaldo(l);
  C.fusionar(e, f); C.editarLinea(e, e.conteo[0].id, 0);
  const r = C.fusionar(e, f); assert.equal(r.omitidas, 1); assert.equal(e.conteo.length, 0);
});
t('fusionar: producto nuevo creado en el otro teléfono y archivo sin lecturas', () => {
  const e = base2(), l = telefono(e);
  assert.throws(() => C.fusionar(e, C.respaldo(l)), /no trae lecturas/);
  C.agregarProducto(l, { nombre: 'Delta', sku: 'D1' }); C.agregarProducto(l, { nombre: 'Sin contar', sku: 'Z9' }); contar(l, 'Luis', 'D1', 2);
  const r = C.fusionar(e, C.respaldo(l));
  assert.equal(r.productosNuevos, 1); assert.equal(e.productos.length, 4);
  assert.equal(C.diferencias(e).n.nuevo, 1);
});
t('respaldos de la fase 1 (sin identificador): se leen y no se duplican', () => {
  const v1 = JSON.stringify({ app: 'conteo-al-cierre', datos: { version: 1, negocio: { nombre: 'X', pais: 'ES', cierre: '2026-12-31', responsable: '' }, productos: [{ sku: 'A1', nombre: 'Alfa', costo: 1, esperado: { Bodega: 3 } }], ubicaciones: ['Bodega'], terminado: false, seq: 2,
    conteo: [{ id: 1, codigo: 'A1', clave: 'a1', cantidad: 1, ubicacion: 'Bodega', persona: 'Ana', hora: 'h' }, { id: 2, codigo: 'A1', clave: 'a1', cantidad: 1, ubicacion: 'Bodega', persona: 'Ana', hora: 'h' }] } });
  const e = C.leerRespaldo(v1); assert.equal(e.negocio.iva, 21); assert.equal(e.conteo.length, 2);
  assert.notEqual(e.conteo[0].uid, e.conteo[1].uid);
  assert.equal(C.fusionar(e, v1).repetidas, 2); assert.equal(e.conteo.length, 2);
});
t('dobles conteos: probable, reparto que cuadra, y las dos formas de resolverlo', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 10); contar(e, 'Luis', 'A1', 10); contar(e, 'Ana', 'B1', 12); contar(e, 'Luis', 'B1', 8);
  let d = C.dobles(e); assert.deepEqual(d.map(x => x.nivel), ['probable', 'cuadra']);
  C.resolverDoble(e, d[0].llave, 'ana');
  assert.equal(C.dobles(e).length, 1); assert.equal(C.cantidades(e).a1.total, 10); assert.equal(e.borradas.length, 1);
  const f = base2(); contar(f, 'Ana', 'A1', 4); contar(f, 'ANA', 'A1', 1); assert.equal(C.dobles(f).length, 0, 'la misma persona no es doble conteo');
  contar(f, 'Luis', 'A1', 4); C.resolverDoble(f, C.dobles(f)[0].llave, 'sumar'); assert.equal(C.dobles(f)[0].aceptado, true);
  contar(f, 'Luis', 'A1', 1); assert.equal(C.dobles(f)[0].aceptado, false, 'si cambia, se vuelve a preguntar');
  assert.throws(() => C.resolverDoble(f, 'x|y', 'sumar'), /ya no existe/);
});
t('deshacer quita la última lectura de este teléfono', () => {
  const e = base2(); C.registrar(e, { codigo: 'A1', ubicacion: 'Bodega', disp: 'AAAA' }); C.registrar(e, { codigo: 'B1', ubicacion: 'Bodega', disp: 'BBBB' });
  assert.equal(C.deshacer(e, 'AAAA').codigo, 'A1'); assert.equal(C.deshacer(e, 'AAAA'), null); assert.equal(e.borradas.length, 1);
});

// ---------- Fase 2 · segundo conteo ----------
t('propone recontar solo las diferencias que concentran el valor', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 2); contar(e, 'Ana', 'B1', 19); contar(e, 'Ana', 'C1', 5, 'Sala');
  const p = C.proponerRecuento(e); assert.deepEqual(p.claves, ['a1']); assert.equal(p.diferencias, 2); assert.equal(p.cubierto, 94);
  assert.equal(C.crearRecuento(e, p.claves), 1); assert.equal(C.crearRecuento(e, p.claves), 0);
});
t('segundo conteo: confirma, coincide con el sistema, discrepa y se decide', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 7); C.crearRecuento(e, ['a1']);
  assert.equal(C.anotarRecuento(e, 'a1', 'Bodega', '7', 'Luis').estado, 'confirma'); assert.equal(C.cantidades(e).a1.total, 7);
  assert.equal(C.anotarRecuento(e, 'a1', 'Bodega', '10', 'Luis').estado, 'sistema'); assert.equal(C.diferencias(e).filas.find(f => f.clave === 'a1').estado, 'ok');
  assert.equal(C.anotarRecuento(e, 'a1', 'Bodega', '8', 'ana').mismaPersona, true);
  assert.equal(C.cantidades(e).a1.total, 7, 'mientras discrepa vale el primero'); assert.equal(C.resumenRecuento(e).abiertos, 1);
  C.decidirRecuento(e, 'a1', 'Bodega', 9); assert.equal(C.cantidades(e).a1.total, 9); assert.equal(C.resumenRecuento(e).abiertos, 0);
  contar(e, 'Ana', 'A1', 1); assert.equal(C.evaluarRecuento(e, e.recuento[0]).estado, 'cambio'); assert.equal(C.cantidades(e).a1.total, 8);
  assert.throws(() => C.anotarRecuento(e, 'a1', 'Bodega', '', 'x'), /cuántas unidades/);
});
t('segundo conteo de cero unidades: deja de estar «Sin contar»', () => {
  const e = base2(); e.recuento = []; C.crearRecuento(e, ['b1']);
  assert.equal(C.anotarRecuento(e, 'b1', 'Bodega', 0, 'Luis').estado, 'confirma');
  assert.equal(C.diferencias(e).filas.find(f => f.clave === 'b1').estado, 'falta');
});
t('segundo conteo hecho en otro teléfono, sin ver el primero', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 7); C.crearRecuento(e, ['a1']);
  const l = telefono(e); assert.equal(C.anotarRecuento(l, 'a1', 'Bodega', 10, 'Luis').estado, 'anotado');
  const r = C.fusionar(e, C.respaldo(l)); assert.equal(r.recuentos, 1);
  assert.equal(C.evaluarRecuento(e, e.recuento[0]).estado, 'sistema'); assert.equal(C.cantidades(e).a1.total, 10);
});
t('el archivo de Shopify usa la cantidad corregida por el segundo conteo', () => {
  const e = C.estadoVacio('2026-12-21'); C.importar(e, C.ejemploShopify());
  C.registrar(e, { codigo: 'POL-S-NEG', cantidad: 9, ubicacion: 'Bodega central', persona: 'Ana' });
  C.crearRecuento(e, ['pol-s-neg']); C.anotarRecuento(e, 'pol-s-neg', 'Bodega central', 12, 'Luis');
  assert.match(C.exportarShopify(e).csv, /POL-S-NEG,Bodega central,,12,12/);
});

// ---------- Fase 2 · ajustes al cierre ----------
t('fechas: formatos chilenos, ISO, Shopify e inválidas', () => {
  assert.equal(C.leerFecha('02-01-2027'), '2027-01-02'); assert.equal(C.leerFecha('2/1/27'), '2027-01-02');
  assert.equal(C.leerFecha('2027-01-02 11:20:33 +0100'), '2027-01-02'); assert.equal(C.leerFecha('31-02-2027'), ''); assert.equal(C.leerFecha('hola'), '');
});
t('saldo al cierre contando después: menos entradas, más salidas, solo dentro de las fechas', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 8); e.negocio.fechaConteo = '2027-01-03';
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '31-12-2026', tipo: 'salida', cantidad: 50 });
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '01-01-2027', tipo: 'salida', cantidad: 3 });
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '03-01-2027', tipo: 'entrada', cantidad: 1 });
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '04-01-2027', tipo: 'entrada', cantidad: 50 });
  assert.equal(C.cierre(e).filas[0].saldo, 10);
  e.negocio.momento = 'inicio'; assert.equal(C.ventana(e).hasta, '2027-01-02'); assert.equal(C.cierre(e).filas[0].saldo, 11, 'antes de abrir: lo del mismo día no cuenta');
});
t('saldo al cierre contando antes, y el mismo día', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 8); e.negocio.fechaConteo = '2026-12-29';
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '29-12-2026', tipo: 'entrada', cantidad: 50 });
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '30-12-2026', tipo: 'entrada', cantidad: 5 });
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '31-12-2026', tipo: 'salida', cantidad: 2 });
  assert.equal(C.cierre(e).filas[0].saldo, 11);
  e.negocio.fechaConteo = '2026-12-31'; assert.equal(C.ventana(e).sentido, 'mismo'); assert.equal(C.cierre(e).filas[0].saldo, 8);
});
t('sin fecha de conteo se usa la de la última lectura; saldo negativo se avisa y vale cero', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 2, 'Bodega', '2027-01-02T12:00:00Z'); assert.equal(C.ventana(e).conteo, '2027-01-02');
  C.agregarMovimiento(e, { codigo: 'A1', fecha: '2027-01-02', tipo: 'entrada', cantidad: 6 });
  const c = C.cierre(e); assert.equal(c.filas[0].saldo, -4); assert.deepEqual(c.negativos, ['Alfa']); assert.equal(c.valorCosto, 0);
});
t('importar movimientos: tipo, dos columnas, signo, tipo elegido y repetidos', () => {
  const e = base2(); e.negocio.fechaConteo = '2027-01-03';
  const f = 'Fecha;SKU;Tipo;Cantidad;Documento\n02-01-2027;A1;Venta;2;B1\n02-01-2027;ZZ;Compra;1;F1\n09-01-2027;B1;Compra;1;F2\n02-01-2027;B1;Devolución;1;N1\n';
  let r = C.importarMovimientos(e, f); assert.equal(r.agregados, 3); assert.equal(r.dentro, 2); assert.equal(r.fuera, 1); assert.deepEqual(r.sinProducto, ['ZZ']); assert.match(r.avisos.join(' '), /1 fila\(s\) con problemas/);
  r = C.importarMovimientos(e, f); assert.equal(r.agregados, 0); assert.equal(r.repetidos, 3); assert.equal(C.cierre(e).sinProducto, 1);
  C.agregarProducto(e, { sku: 'ZZ', nombre: 'Zeta' }); C.reconciliar(e); assert.equal(C.cierre(e).sinProducto, 0);
  const g = base2(); g.negocio.fechaConteo = '2027-01-03';
  C.importarMovimientos(g, 'Fecha;SKU;Entradas;Salidas\n02-01-2027;A1;5;2\n'); assert.deepEqual(g.movimientos.map(m => m.tipo + m.cantidad), ['entrada5', 'salida2']);
  C.importarMovimientos(g, 'Fecha;SKU;Cantidad\n01-01-2027;A1;-3\n01-01-2027;A1;4\n'); assert.deepEqual(g.movimientos.slice(2).map(m => m.tipo + m.cantidad), ['salida3', 'entrada4']);
  assert.throws(() => C.importarMovimientos(g, 'Fecha;SKU;Cantidad\n01-01-2027;A1;3\n'), /entradas o salidas/);
  assert.equal(C.importarMovimientos(g, 'Fecha;SKU;Cantidad\n01-01-2027;A1;3\n', 'entrada').agregados, 1);
});
t('importar pedidos de Shopify: solo despachados, sin anulados, con fecha de despacho', () => {
  const e = base2(); e.negocio.fechaConteo = '2027-01-04';
  const r = C.importarMovimientos(e, 'Name,Fulfilled at,Created at,Lineitem quantity,Lineitem name,Lineitem sku,Lineitem fulfillment status,Cancelled at,Refunded Amount\n' +
    '#1,2027-01-02 10:00:00 +0100,2026-12-30 09:00:00 +0100,2,Alfa,A1,fulfilled,,0\n#1,,,1,Beta,B1,fulfilled,,\n#2,,2027-01-02 09:00:00 +0100,4,Alfa,A1,pending,,0\n#3,2027-01-02 10:00:00 +0100,2027-01-02 09:00:00 +0100,9,Alfa,A1,fulfilled,2027-01-02 12:00:00 +0100,0\n#4,2027-01-03 10:00:00 +0100,2027-01-02 09:00:00 +0100,1,Gama,C1,fulfilled,,100\n');
  assert.equal(r.formato, 'shopify-pedidos'); assert.deepEqual(e.movimientos.map(m => [m.fecha, m.clave, m.cantidad, m.doc].join(' ')), ['2027-01-02 a1 2 #1', '2027-01-02 b1 1 #1', '2027-01-03 c1 1 #4']);
  assert.match(r.avisos.join(' '), /sin despachar/); assert.match(r.avisos.join(' '), /#3/); assert.match(r.avisos.join(' '), /reembolso: #4/);
});
t('valor neto realizable: descuenta IVA y gastos, y solo rebaja si baja del costo', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 10); contar(e, 'Ana', 'B1', 20); contar(e, 'Ana', 'C1', 5, 'Sala'); e.negocio.fechaConteo = '2026-12-31';
  let c = C.cierre(e), por = k => c.filas.find(f => f.clave === k);
  assert.equal(por('a1').vnr, 2000); assert.equal(por('b1').vnr, 500); assert.equal(c.bajaPrecio, 0); assert.equal(por('c1').vnr, null); assert.equal(c.sinPrecio, 1);
  e.negocio.gastoVenta = 10; c = C.cierre(e); assert.equal(por('b1').vnr, 450); assert.equal(c.bajaPrecio, 1000); assert.equal(c.valorCosto, 20500); assert.equal(c.valorFinal, 19500);
  e.negocio.precioConIva = false; assert.equal(C.cierre(e).bajaPrecio, 0);
});
t('mermas: topes, faltante explicado y unidades sin venta posible', () => {
  const e = base2(); contar(e, 'Ana', 'A1', 7); e.negocio.fechaConteo = '2026-12-31';
  assert.throws(() => C.agregarMerma(e, { clave: 'a1', cantidad: 4, motivo: 'robo' }), /faltan 3/);
  C.agregarMerma(e, { clave: 'a1', cantidad: 2, motivo: 'robo', respaldo: 'Denuncia' });
  assert.throws(() => C.agregarMerma(e, { clave: 'a1', cantidad: 2, motivo: 'uso' }), /faltan 1/);
  C.agregarMerma(e, { clave: 'a1', cantidad: 3, motivo: 'vencido' });
  assert.throws(() => C.agregarMerma(e, { clave: 'a1', cantidad: 5, motivo: 'danado' }), /Solo hay 4/);
  const c = C.cierre(e); assert.equal(c.faltanteExplicado, 2000); assert.equal(c.faltanteSinExplicar, 1000); assert.equal(c.bajaMerma, 3000); assert.equal(c.valorFinal, 4000);
  contar(e, 'Ana', 'A1', 3); assert.deepEqual(C.cierre(e).exceso, ['Alfa'], 'si el conteo cambia, avisa');
  assert.equal(C.leerCSV(C.exportarMermas(e)).length, 3);
});
t('el inventario al cierre en CSV cuadra con el total', () => {
  const e = C.ejemplo('2026-12-23'), c = C.cierre(e), f = C.leerCSV(C.exportarCierre(e));
  assert.equal(f.length, c.filas.length + 2);
  assert.equal(f.slice(1, -1).reduce((s, x) => s + C.leerNumero(x[14]), 0), c.valorFinal);
  assert.equal(C.leerNumero(f.at(-1)[14]), c.valorFinal); assert.equal(c.valorCosto - c.bajaMerma - c.bajaPrecio, c.valorFinal);
});
t('acta con anexo: conciliación, segundo conteo, mermas y texto escapado; respaldo completo', () => {
  const e = C.ejemplo('2026-12-23'); C.fusionar(e, C.ejemploTelefono(e, '2027-01-02')); C.crearRecuento(e, ['pin-lat-g']); C.anotarRecuento(e, 'pin-lat-g', 'Bodega', 18, 'Carla');
  e.negocio.corteSalida = '<i>B-1</i>'; e.mermas[0].respaldo = '<script>';
  const a = C.htmlActa(e, '2027-01-03');
  ['Saldo y valor al 31 de diciembre de 2026', 'Segundo conteo', 'Coincide con el sistema', 'Mermas', '&lt;script&gt;', '&lt;i&gt;B-1'].forEach(x => assert.ok(a.includes(x), x));
  assert.ok(!a.includes('<script>'));
  const v = C.leerRespaldo(C.respaldo(e)); assert.deepEqual(C.cierre(v), C.cierre(e)); assert.deepEqual(v.recuento, e.recuento);
});

console.log('\n' + n + ' pruebas pasaron');
