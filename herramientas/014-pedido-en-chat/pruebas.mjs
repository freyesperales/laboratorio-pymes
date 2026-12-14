// Pruebas de Pedido en Chat (Node, sin dependencias): node pruebas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const req = createRequire(import.meta.url);
const P = req('./logica.js');
const C = req('./chat.js');
import { readFileSync } from 'node:fs';
const muestra = n => readFileSync(new URL('./muestras/' + n, import.meta.url), 'utf8');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };
const cat = P.catalogoDesdeTabla(P.leerCSV(P.ejemploCatalogoCSV()), 'CL');
const leer = txt => P.leerMensaje(txt, cat);
const resumen = r => r.lineas.map(l => [l.cantidad, l.productoId]);

// ---------- Precios y dinero ----------
t('precios: formatos de Chile y España', () => {
  assert.equal(P.leerPrecio('$12.990', 'CL'), 12990);
  assert.equal(P.leerPrecio('12.990', 'CL'), 12990);
  assert.equal(P.leerPrecio('1.299.990', 'CL'), 1299990);
  assert.equal(P.leerPrecio('12,90 €', 'ES'), 12.9);
  assert.equal(P.leerPrecio('1.299,50', 'ES'), 1299.5);
  assert.equal(P.leerPrecio('1,299.50', 'ES'), 1299.5);
  assert.equal(P.leerPrecio('12.90', 'ES'), 12.9);
  assert.equal(P.leerPrecio('', 'CL'), 0);
  assert.equal(P.leerPrecio('gratis', 'CL'), 0);
  assert.equal(P.leerPrecio(4500, 'CL'), 4500);
});
t('dinero: CLP sin decimales y EUR con dos', () => {
  assert.equal(P.dinero(36470, 'CL'), '$36.470');
  assert.equal(P.dinero(12.9, 'ES'), '12,90 €');
});

// ---------- CSV y catálogo ----------
t('CSV: punto y coma, comas, comillas y BOM', () => {
  assert.deepEqual(P.leerCSV('﻿a,b\n1,"x, y"\n'), [['a', 'b'], ['1', 'x, y']]);
  assert.deepEqual(P.leerCSV('a;b\r\n1;2'), [['a', 'b'], ['1', '2']]);
});
t('CSV de salida: BOM, punto y coma y sin fórmulas', () => {
  const s = P.aCSV([['a', '=SUMA(1)'], ['x;y', 'b']]);
  assert.ok(s.startsWith('﻿')); assert.ok(s.includes("'=SUMA(1)")); assert.ok(s.includes('"x;y"'));
});
t('catálogo propio: nombre, precio, sku, stock y alias', () => {
  assert.equal(cat.length, 7);
  const p = cat.find(x => x.id === 'POL-VER');
  assert.equal(p.precio, 12990); assert.equal(p.stock, 8); assert.deepEqual(p.alias, ['polera verde', 'remera verde']);
});
t('catálogo de Shopify: variantes con título vacío y «Default Title»', () => {
  const csv = 'Handle,Title,Option1 Value,Variant SKU,Variant Price,Variant Inventory Qty\n' +
    'polera,Polera básica,S,POL-S,9990,4\npolera,,M,POL-M,9990,0\ntaza,Taza blanca,Default Title,TAZ,4990,\n';
  const c = P.catalogoDesdeTabla(P.leerCSV(csv), 'CL');
  assert.deepEqual(c.map(x => [x.id, x.nombre, x.precio, x.stock]), [['POL-S', 'Polera básica S', 9990, 4], ['POL-M', 'Polera básica M', 9990, 0], ['TAZ', 'Taza blanca', 4990, null]]);
});
t('catálogo de WooCommerce con precios en euros', () => {
  const csv = 'ID;Name;SKU;Regular price;Stock\n1;Vela de cera;VC1;12,50;3\n';
  const c = P.catalogoDesdeTabla(P.leerCSV(csv), 'ES');
  assert.equal(c[0].nombre, 'Vela de cera'); assert.equal(c[0].precio, 12.5); assert.equal(c[0].id, 'VC1');
});
t('catálogo: errores claros', () => {
  assert.throws(() => P.catalogoDesdeTabla(P.leerCSV('precio\n100'), 'CL'), /nombre/);
  assert.throws(() => P.catalogoDesdeTabla(P.leerCSV('nombre\nTaza'), 'CL'), /precio/);
  assert.throws(() => P.catalogoDesdeTabla([['nombre', 'precio']], 'CL'), /filas/);
});
t('catálogo: ida y vuelta por CSV', () => {
  const c2 = P.catalogoDesdeTabla(P.leerCSV(P.catalogoACSV(cat)), 'CL');
  assert.deepEqual(c2, cat);
});

// ---------- Lector de mensajes ----------
t('mensaje: cantidades en número, plural y saludo', () => {
  const r = leer('Hola! quiero 2 poleras verdes talla M y una taza azul porfa');
  assert.deepEqual(resumen(r), [[2, 'POL-VER'], [1, 'TAZ-AZU']]);
  assert.equal(r.lineas[0].confianza, 'alta');
});
t('mensaje: media docena, x2, «+» y alias', () => {
  assert.deepEqual(resumen(leer('me das media docena de jabones de avena y 2 mermeladas')), [[6, 'JAB-AVE'], [2, 'MER-FRA']]);
  assert.deepEqual(resumen(leer('polera negra x2 + tazón azul')), [[2, 'POL-NEG'], [1, 'TAZ-AZU']]);
  assert.deepEqual(resumen(leer('10 jaboncitos')), [[10, 'JAB-AVE']]);
});
t('mensaje: números en palabras y una línea por producto', () => {
  assert.deepEqual(resumen(leer('tres velas lavanda\ndos cajas de regalo')), [[3, 'VEL-LAV'], [2, 'CAJ-GDE']]);
  assert.deepEqual(resumen(leer('- 1 Polera negra\n- 4 Mermelada frambuesa 250 g')), [[1, 'POL-NEG'], [4, 'MER-FRA']]);
});
t('mensaje: plurales en -es («panes», «flores»)', () => {
  const c = P.catalogoDesdeTabla(P.leerCSV('nombre;precio\nPan amasado;300\nRamo de flor;5000\n'), 'CL');
  assert.deepEqual(P.leerMensaje('6 panes amasados y 2 ramos de flores', c).lineas.map(l => [l.cantidad, l.nombre]), [[6, 'Pan amasado'], [2, 'Ramo de flor']]);
});
t('mensaje: error de tipeo leve', () => {
  assert.deepEqual(resumen(leer('2 mermeladas de frambueza')), [[2, 'MER-FRA']]);
});
t('mensaje: ambiguo queda marcado para elegir', () => {
  const r = leer('2 poleras');
  assert.equal(r.lineas.length, 1);
  assert.equal(r.lineas[0].confianza, 'duda');
  assert.deepEqual(r.lineas[0].opciones.sort(), ['POL-NEG', 'POL-VER']);
});
t('mensaje: lo que no está en el catálogo va a dudas, el relleno se ignora', () => {
  const r = leer('Hola buenas tardes. Quiero 3 cuadernos rojos. Gracias!');
  assert.equal(r.lineas.length, 0);
  assert.deepEqual(r.dudas, ['Quiero 3 cuadernos rojos']);
  assert.deepEqual(leer('hola, ¿cómo estás?').dudas, []);
});
t('mensaje: el mismo producto dos veces se suma', () => {
  assert.deepEqual(resumen(leer('1 taza azul y otra taza azul más, 2 tazas azules')), [[4, 'TAZ-AZU']]);
});
t('mensaje: sin catálogo no inventa productos', () => {
  const r = P.leerMensaje('2 poleras verdes', []);
  assert.equal(r.lineas.length, 0); assert.deepEqual(r.dudas, ['2 poleras verdes']);
});

// ---------- Pedidos y totales ----------
function pedido() {
  const p = P.pedidoVacio([], '2026-12-11');
  p.lineas = [{ productoId: 'POL-VER', nombre: 'Polera algodón verde', cantidad: 2, precio: 12990 }, { productoId: 'TAZ-AZU', nombre: 'Taza cerámica azul', cantidad: 1, precio: 6990 }];
  return p;
}
t('totales: subtotal, descuento, despacho, abono y saldo', () => {
  const p = pedido();
  let r = P.totales(p, 'CL');
  assert.equal(r.subtotal, 32970); assert.equal(r.envio, 0); assert.equal(r.total, 32970); assert.equal(r.estadoPago, 'pendiente');
  p.entrega = { tipo: 'despacho', direccion: 'X', costo: 3500, fecha: '' }; p.descuento = 2970; p.pago.pagado = 10000;
  r = P.totales(p, 'CL');
  assert.equal(r.total, 33500); assert.equal(r.saldo, 23500); assert.equal(r.estadoPago, 'parcial'); assert.equal(r.unidades, 3);
  p.pago.pagado = 40000; assert.equal(P.totales(p, 'CL').saldo, 0); assert.equal(P.totales(p, 'CL').estadoPago, 'pagado');
});
t('totales: el despacho no suma si es retiro; el descuento no deja negativo', () => {
  const p = pedido(); p.entrega.costo = 3500; p.descuento = 999999;
  const r = P.totales(p, 'CL'); assert.equal(r.envio, 0); assert.equal(r.total, 0);
});
t('totales: euros con decimales', () => {
  const p = P.pedidoVacio([], '2026-12-11');
  p.lineas = [{ nombre: 'Vela', cantidad: 3, precio: 12.35 }];
  assert.equal(P.totales(p, 'ES').total, 37.05);
});
t('numeración correlativa y estados', () => {
  assert.equal(P.siguienteNumero([]), 'P-0001');
  assert.equal(P.siguienteNumero([{ id: 'P-0009' }, { id: 'P-0002' }, { id: 'otro' }]), 'P-0010');
  const p = pedido();
  P.cambiarEstado(p, 'confirmado', '2026-12-11');
  assert.equal(p.estado, 'confirmado'); assert.equal(p.historial.length, 2);
  P.cambiarEstado(p, 'confirmado', '2026-12-11'); assert.equal(p.historial.length, 2);
  assert.equal(P.siguienteEstado('confirmado'), 'preparado'); assert.equal(P.siguienteEstado('entregado'), null);
  assert.throws(() => P.cambiarEstado(p, 'inventado'), /desconocido/);
  P.cambiarEstado(p, 'cancelado'); assert.equal(P.totales(p, 'CL').saldo, 0); assert.equal(P.abierto(p), false);
});

// ---------- Teléfono y mensajes ----------
t('teléfono: Chile y España con o sin prefijo', () => {
  assert.equal(P.normalizarTelefono('+56 9 1234 5678', 'CL'), '56912345678');
  assert.equal(P.normalizarTelefono('9 1234 5678', 'CL'), '56912345678');
  assert.equal(P.normalizarTelefono('612 345 678', 'ES'), '34612345678');
  assert.equal(P.normalizarTelefono('0034 612 345 678', 'ES'), '34612345678');
  assert.equal(P.normalizarTelefono('', 'CL'), '');
});
t('enlace wa.me con el texto codificado', () => {
  assert.equal(P.enlaceWhatsApp('+56 9 1234 5678', 'Hola & chao', 'CL'), 'https://wa.me/56912345678?text=Hola%20%26%20chao');
  assert.equal(P.enlaceWhatsApp('', 'Hola', 'CL'), 'https://wa.me/?text=Hola');
});
t('confirmación: productos, total, datos de pago y fecha', () => {
  const p = pedido(); p.cliente.nombre = 'Camila Rojas';
  p.entrega = { tipo: 'despacho', direccion: 'Av. Ejemplo 123', costo: 3500, fecha: '2026-12-12' }; p.pago.medio = 'Transferencia';
  const neg = Object.assign(P.negocioVacio(), { nombre: 'Tienda Ejemplo', datosPago: 'Cuenta 000', firma: 'Tienda Ejemplo' });
  const m = P.mensaje('confirmacion', p, neg);
  assert.match(m, /^Hola, Camila\./);
  assert.match(m, /2 × Polera algodón verde — \$25\.980/);
  assert.match(m, /Despacho a Av\. Ejemplo 123: \$3\.500/);
  assert.match(m, /\*Total: \$36\.470\*/);
  assert.match(m, /sábado 12-12/);
  assert.match(m, /Cuenta 000/);
  assert.match(m, /— Tienda Ejemplo$/);
});
t('mensajes: pago, cobro, despacho con seguimiento, retiro y cancelación', () => {
  const p = pedido(); p.pago.pagado = 10000; p.seguimiento = 'ABC123';
  const neg = Object.assign(P.negocioVacio(), { retiro: 'Calle 1' });
  assert.match(P.mensaje('pago', p, neg), /Recibimos tu pago de \$10\.000.*\n.*saldo de \$22\.970/);
  assert.match(P.mensaje('cobro', p, neg), /pendiente el pago de \$22\.970/);
  assert.match(P.mensaje('despachado', p, neg), /listo para retiro en Calle 1/);
  p.entrega.tipo = 'despacho';
  assert.match(P.mensaje('despachado', p, neg), /Seguimiento: ABC123/);
  assert.match(P.mensaje('cancelado', p, neg), /devolveremos \$10\.000/);
  assert.throws(() => P.mensaje('otro', p, neg), /desconocido/);
});
t('mensaje sin pago pendiente no pide comprobante', () => {
  const p = pedido(); p.pago.pagado = 32970;
  assert.doesNotMatch(P.mensaje('confirmacion', p, P.negocioVacio()), /comprobante/);
});

// ---------- Tablero ----------
t('tablero del ejemplo: confirmar, cobrar, preparar, atrasos y stock', () => {
  const e = P.ejemplo('2026-12-11');
  const tb = P.tablero(e.pedidos, e.catalogo, '2026-12-11', 'CL');
  assert.deepEqual(tb.porConfirmar.map(p => p.id), ['P-0007']);
  assert.deepEqual(tb.porCobrar.map(p => p.id), ['P-0008', 'P-0009', 'P-0010']);
  assert.equal(tb.montoPorCobrar, 33920 + 3000 + 17970);
  assert.deepEqual(tb.aPreparar.map(p => p.id), ['P-0008', 'P-0010']);
  assert.deepEqual(tb.aDespachar.map(p => p.id), ['P-0009', 'P-0011']);
  assert.deepEqual(tb.atrasados.map(p => p.id), ['P-0009']);
  assert.deepEqual(tb.hoy.map(p => p.id), ['P-0008', 'P-0011']);
  assert.deepEqual(tb.preparacion.map(r => [r.nombre, r.cantidad]), [['Jabón artesanal avena', 6], ['Mermelada frambuesa 250 g', 2], ['Polera algodón negra', 2], ['Taza cerámica azul', 1]]);
  const vela = tb.stock.find(s => s.id === 'VEL-LAV');
  assert.deepEqual([vela.stock, vela.reservado, vela.libre], [3, 3, 0]);
  const taza = tb.stock.find(s => s.id === 'TAZ-AZU');
  assert.equal(taza.reservado, 4);
});
t('tablero: cancelados y entregados no cuentan', () => {
  const e = P.ejemplo('2026-12-11');
  P.cambiarEstado(e.pedidos[1], 'cancelado'); P.cambiarEstado(e.pedidos[2], 'entregado');
  const tb = P.tablero(e.pedidos, e.catalogo, '2026-12-11', 'CL');
  assert.equal(tb.montoPorCobrar, 17970); assert.equal(tb.atrasados.length, 0);
});

// ---------- Exportar e importar ----------
t('pedidos: CSV de ida y vuelta conserva líneas, pagos y entrega', () => {
  const e = P.ejemplo('2026-12-11');
  const csv = P.pedidosACSV(e.pedidos, 'CL');
  assert.ok(csv.startsWith('﻿pedido;fecha;estado'));
  const vuelta = P.pedidosDesdeCSV(csv, 'CL');
  assert.equal(vuelta.length, 11);
  vuelta.forEach((p, i) => {
    const o = e.pedidos[i];
    assert.equal(p.id, o.id); assert.equal(p.estado, o.estado);
    assert.deepEqual(p.lineas, o.lineas); assert.deepEqual(p.entrega, o.entrega);
    assert.equal(p.pago.pagado, o.pago.pagado);
    assert.equal(P.totales(p, 'CL').total, P.totales(o, 'CL').total);
  });
});
t('pedidos: CSV ajeno se rechaza', () => {
  assert.throws(() => P.pedidosDesdeCSV('a;b\n1;2', 'CL'), /no es una exportación/);
});
t('respaldo JSON: ida y vuelta y limpieza de datos raros', () => {
  const e = P.ejemplo('2026-12-11');
  const r = P.leerRespaldo(P.respaldo(e, '2026-12-11'));
  assert.deepEqual(r.catalogo, e.catalogo); assert.deepEqual(r.pedidos, e.pedidos); assert.deepEqual(r.negocio, e.negocio);
  const raro = P.leerRespaldo(JSON.stringify({ app: 'pedido-en-chat', negocio: { pais: 'XX', nombre: 5 }, catalogo: [{ nombre: 'A', precio: '-3' }, null], pedidos: [{ id: 'P-1', estado: 'hackeado', lineas: [{ nombre: 'A', cantidad: -2, precio: 'x' }, { cantidad: 1 }], entrega: { tipo: 'nave', fecha: 'mañana' } }, { sinId: 1 }] }));
  assert.equal(raro.negocio.pais, 'CL'); assert.equal(raro.negocio.nombre, '');
  assert.equal(raro.catalogo[0].precio, 0);
  assert.equal(raro.pedidos.length, 1);
  assert.equal(raro.pedidos[0].estado, 'nuevo'); assert.equal(raro.pedidos[0].lineas.length, 1); assert.equal(raro.pedidos[0].lineas[0].cantidad, 0);
  assert.equal(raro.pedidos[0].entrega.tipo, 'retiro'); assert.equal(raro.pedidos[0].entrega.fecha, '');
});
t('respaldo: errores claros', () => {
  assert.throws(() => P.leerRespaldo('{no'), /dañado/);
  assert.throws(() => P.leerRespaldo('{"app":"otra"}'), /no es un respaldo de Pedido en Chat/);
});
t('htmlSeguro escapa lo que pega el cliente', () => {
  assert.equal(P.htmlSeguro('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
});

// ---------- Fase 2: resumen, clientes y despachos ----------
t('semana ISO: lunes a domingo y semanas que cruzan el año', () => {
  assert.deepEqual(P.semanaISO('2026-12-14'), { clave: '2026-W51', lunes: '2026-12-14', domingo: '2026-12-20' });
  assert.equal(P.semanaISO('2026-12-20').clave, '2026-W51');
  assert.equal(P.semanaISO('2021-01-03').clave, '2020-W53');
  assert.equal(P.semanaISO('2027-01-01').clave, '2026-W53');
  assert.equal(P.semanaISO('2027-01-04').clave, '2027-W01');
});
t('resumen: solo cuenta pedidos confirmados o más avanzados', () => {
  const e = P.ejemplo('2026-12-11');
  const r = P.resumenVentas(e.pedidos, 'CL');
  assert.equal(r.totales.pedidos, 10); assert.equal(r.totales.porConfirmar, 1);
  assert.equal(r.totales.total, 276110 + 21980);
  assert.equal(r.semanas.length, 5);
  assert.deepEqual(r.semanas[0], { semana: '2026-W46', lunes: '2026-11-09', domingo: '2026-11-15', pedidos: 1, unidades: 3, total: 24980, cobrado: 24980, ticket: 24980 });
  assert.equal(r.productos[0].nombre, 'Jabón artesanal avena'); assert.equal(r.productos[0].unidades, 20);
  const suma = r.productos.reduce((a, x) => a + x.participacion, 0);
  assert.ok(Math.abs(suma - 100) < 0.5);
  P.cambiarEstado(e.pedidos[1], 'cancelado');
  const r2 = P.resumenVentas(e.pedidos, 'CL');
  assert.equal(r2.totales.cancelados, 1); assert.equal(r2.totales.total, 276110 + 21980 - 33920);
});
t('resumen: filtro por fechas', () => {
  const e = P.ejemplo('2026-12-11');
  const r = P.resumenVentas(e.pedidos, 'CL', { desde: '2026-12-01' });
  assert.equal(r.totales.pedidos, 6);
  assert.equal(P.resumenVentas(e.pedidos, 'CL', { hasta: '2026-11-20' }).totales.pedidos, 2);
});
t('clientes: agrupa por teléfono aunque cambie cómo se escribe', () => {
  const e = P.ejemplo('2026-12-11');
  e.pedidos.find(p => p.id === 'P-0004').cliente = { nombre: 'Cami', telefono: '911111111' };
  const cl = P.clientes(e.pedidos, 'CL', '2026-12-11');
  const cami = cl.find(c => c.clave === 'tel:56911111111');
  assert.equal(cami.pedidos, 2); assert.equal(cami.total, 24980 + 24470);
  assert.equal(cami.nombre, 'Cami'); assert.equal(cami.diasSinComprar, 12); assert.ok(cami.frecuente);
  assert.equal(cl[0].nombre, 'Diego Muñoz'); assert.equal(cl[0].favorito, 'Jabón artesanal avena');
  assert.equal(cl.filter(c => c.frecuente).length, 4);
});
t('clientes: sin teléfono se agrupa por nombre; el pedido por confirmar no cuenta', () => {
  const ps = [P.pedidoVacio([], '2026-12-01'), P.pedidoVacio([], '2026-12-05'), P.pedidoVacio([], '2026-12-06')];
  ps.forEach((p, i) => { p.id = 'P-' + i; p.cliente = { nombre: i === 1 ? 'josé  ' : 'José', telefono: '' }; p.lineas = [{ productoId: 'x', nombre: 'Pan', cantidad: 1, precio: 1000 }]; });
  P.cambiarEstado(ps[0], 'confirmado'); P.cambiarEstado(ps[1], 'entregado');
  const cl = P.clientes(ps, 'CL', '2026-12-10');
  assert.equal(cl.length, 1); assert.equal(cl[0].pedidos, 2); assert.equal(cl[0].ultima, '2026-12-05');
  const csv = P.clientesACSV(cl);
  assert.ok(csv.includes('cliente;telefono;pedidos;total'));
});
t('mensaje para volver a comprar', () => {
  const m = P.mensajeVolver({ nombre: 'Paula Soto', favorito: 'Vela de soya lavanda' }, { nombre: 'Tienda Ejemplo', firma: '' });
  assert.ok(m.startsWith('Hola, Paula.')); assert.ok(m.includes('vela de soya lavanda')); assert.ok(m.endsWith('— Tienda Ejemplo'));
});
t('zona: la escrita manda; si no, el último tramo de la dirección', () => {
  assert.equal(P.zonaDe({ entrega: { zona: ' Maipú ', direccion: 'x, Ñuñoa' } }), 'Maipú');
  assert.equal(P.zonaDe({ entrega: { direccion: 'Av. Ejemplo 123, depto 45, ñuñoa' } }), 'Ñuñoa');
  assert.equal(P.zonaDe({ entrega: { direccion: 'Av. Ejemplo 123, depto 45' } }), P.SIN_ZONA);
  assert.equal(P.zonaDe({ entrega: { direccion: 'Calle 5, 3B' } }), P.SIN_ZONA);
  assert.equal(P.zonaDe({ entrega: { direccion: 'Calle Mayor 3' } }), P.SIN_ZONA);
});
t('hoja de ruta: solo despachos confirmados o preparados hasta la fecha, por zona', () => {
  const e = P.ejemplo('2026-12-11');
  let hr = P.hojaRuta(e.pedidos, '2026-12-11', 'CL');
  assert.deepEqual(hr.zonas.map(z => [z.zona, z.paradas.map(s => s.id)]), [['Maipú', ['P-0011']], ['Providencia', ['P-0009']]]);
  assert.equal(hr.total.cobrar, 3000); assert.equal(hr.zonas[1].paradas[0].atrasado, true);
  // el pedido por confirmar no entra; al confirmarlo entra el día de su entrega
  const cami = e.pedidos.find(p => p.id === 'P-0007'); P.cambiarEstado(cami, 'confirmado');
  assert.equal(P.hojaRuta(e.pedidos, '2026-12-11', 'CL').total.paradas, 2);
  hr = P.hojaRuta(e.pedidos, '2026-12-12', 'CL');
  assert.equal(hr.total.paradas, 3); assert.equal(hr.total.cobrar, 3000 + 36470);
  const csv = P.hojaRutaACSV(hr);
  assert.ok(csv.includes('orden;zona;pedido')); assert.equal(csv.trim().split('\r\n').length, 4);
});
t('enlaces de mapa: tramos de 3 paradas intermedias y direcciones codificadas', () => {
  const u = P.enlacesMapa([1, 2, 3, 4, 5].map(i => ({ direccion: 'Calle ' + i + ', Ñuñoa' })));
  assert.equal(u.length, 2);
  assert.ok(u[0].startsWith('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=Calle%204%2C%20%C3%91u%C3%B1oa&waypoints='));
  assert.ok(u[0].includes('%7C')); assert.equal(P.enlacesMapa([{ direccion: '' }]).length, 0);
});
t('zona viaja en el CSV y en el respaldo', () => {
  const e = P.ejemplo('2026-12-11');
  const v = P.pedidosDesdeCSV(P.pedidosACSV(e.pedidos, 'CL'), 'CL');
  assert.equal(v.find(p => p.id === 'P-0011').entrega.zona, 'Maipú');
  const r = P.leerRespaldo(P.respaldo(e));
  assert.equal(r.pedidos.find(p => p.id === 'P-0009').entrega.zona, 'Providencia');
});

// ---------- Fase 2: chat exportado de WhatsApp ----------
const U = { LRM: String.fromCharCode(0x200E), NNB: String.fromCharCode(0x202F), NB: String.fromCharCode(0xA0) };
t('chat: variantes de cabecera de whatsapp-chat-parser y de exportaciones reales', () => {
  const casos = [
    '3/6/18, 1:55 p.m. - a: m',
    '[3/6/18 1:55:00 p. m.] a: m',
    U.LRM + '[3/6/18 1:55:00 p. m.] a: m',
    '3/6/2018 1:55 p.' + U.NB + 'm. - a: m',
    '3/6/18, 1:55' + U.NNB + 'PM - a: m',
    '3/6/18, 1:55' + U.NNB + 'p.' + U.NNB + 'm. - a: m',
    '[3/6/18, 1:55:00' + U.NNB + 'p.m.] a: m',
    '03-06-18 13:55 - a: m'
  ];
  casos.forEach(c => {
    const ch = C.leerChat(c);
    assert.equal(ch.mensajes.length, 1, c);
    assert.deepEqual([ch.mensajes[0].fecha, ch.mensajes[0].hora, ch.mensajes[0].autor, ch.mensajes[0].texto], ['2018-06-03', '13:55', 'a', 'm'], c);
  });
});
t('chat: 12 a. m. es medianoche y 12 p. m. mediodía', () => {
  assert.equal(C.leerChat('1/2/26, 12:05 a. m. - a: x').mensajes[0].hora, '00:05');
  assert.equal(C.leerChat('1/2/26, 12:05 p. m. - a: x').mensajes[0].hora, '12:05');
});
t('chat: orden día/mes con todas las fechas del archivo', () => {
  assert.equal(C.leerChat('7/21/26, 16:27 - a: x').orden, 'mdy');
  assert.equal(C.leerChat('21/7/26, 16:27 - a: x').orden, 'dmy');
  assert.equal(C.leerChat('2026/07/21 16:27 - a: x').orden, 'ymd');
  assert.equal(C.leerChat('4/5/22, 20:33 - a: x\n7/5/23, 19:30 - a: y').orden, 'dmy');
  // sin números mayores que 12: gana la posición que no retrocede (los meses solo avanzan)
  assert.equal(C.leerChat('1/3/26, 10:00 - a: x\n2/3/26, 10:00 - a: x\n1/4/26, 10:00 - a: x').orden, 'dmy');
  assert.equal(C.leerChat('3/1/26, 10:00 - a: x\n3/2/26, 10:00 - a: x\n4/1/26, 10:00 - a: x').orden, 'mdy');
  assert.equal(C.leerChat('1/12/26, 10:00 - a: x\n3/1/27, 10:00 - a: y').mensajes[1].fecha, '2027-01-03');
});
t('chat: varias líneas, avisos del sistema, adjuntos y borrados', () => {
  const ch = C.leerChat(muestra('android-es.txt'));
  assert.equal(ch.sistema, 2);
  const m = ch.mensajes.find(x => x.hora === '10:22');
  assert.equal(m.texto, 'Vale, pues quiero 3 velas lavanda\ny 2 jabones de avena');
  assert.equal(ch.mensajes.filter(x => x.adjunto).length, 2);
  assert.ok(!ch.mensajes.some(x => /Se editó/.test(x.texto)));
  const ip = C.leerChat(muestra('iphone.txt'));
  assert.equal(ip.sistema, 3, 'creaste el grupo, cifrado con autor y autor sin texto');
  assert.deepEqual(C.autores(ip).map(a => a.autor).sort(), ['+56 9 0000 0003', 'Sofía Ejemplo', 'Tienda Ejemplo']);
  const sofia = ip.mensajes[0];
  assert.equal(sofia.texto, 'Hola! quiero una polera verde\ny 2 tazas azules'); assert.ok(sofia.adjunto);
  assert.ok(ip.mensajes.find(x => x.borrado));
});
t('chat: el archivo fuera de orden se ordena por fecha y hora', () => {
  const ch = C.leerChat(muestra('android-cl.txt'));
  assert.equal(ch.sistema, 3);
  const horas = ch.mensajes.map(m => m.hora);
  assert.deepEqual(horas, horas.slice().sort());
});
t('chat: adivina al vendedor por quién escribe montos', () => {
  ['android-es.txt', 'android-cl.txt', 'android-mx.txt', 'iphone.txt'].forEach(n => {
    assert.equal(C.adivinarVendedor(C.autores(C.leerChat(muestra(n)))), 'Tienda Ejemplo', n);
  });
  assert.equal(C.adivinarVendedor(C.autores(C.leerChat('1/2/26, 10:00 - a: hola'))), '');
});
t('chat: consultas sin cantidad no suman al pedido', () => {
  assert.ok(C.esConsulta('Hola, tienen jabón de avena?')); assert.ok(C.esConsulta('¿tienen poleras negras talla M?'));
  assert.ok(!C.esConsulta('me mandas una caja regalo grande y media docena de mermeladas?'));
  assert.ok(!C.esConsulta('quiero 2 tazas'));
});
t('chat: candidatos de cada muestra con cantidades correctas', () => {
  const esperado = {
    'android-es.txt': [['2026-12-09', [[1, 'CAJ-GDE'], [6, 'MER-FRA']]], ['2026-12-02', [[3, 'VEL-LAV'], [2, 'JAB-AVE']]]],
    'android-cl.txt': [['2026-12-14', [[4, 'TAZ-AZU']]], ['2026-12-14', [[2, 'POL-NEG']]]],
    'android-mx.txt': [['2026-12-11', [[5, 'JAB-AVE']]]],
    'iphone.txt': [['2026-12-04', [[3, 'JAB-AVE']]], ['2026-12-03', [[1, 'POL-VER'], [2, 'TAZ-AZU']]]]
  };
  Object.keys(esperado).forEach(n => {
    const cs = C.candidatos(C.leerChat(muestra(n)), 'Tienda Ejemplo', cat, 'CL', []);
    assert.deepEqual(cs.map(c => [c.fecha, c.lineas.map(l => [l.cantidad, l.productoId])]), esperado[n], n);
  });
});
t('chat: del candidato al pedido, con teléfono, fecha del chat y sin duplicar', () => {
  const ch = C.leerChat(muestra('android-cl.txt'));
  let cs = C.candidatos(ch, 'Tienda Ejemplo', cat, 'CL', []);
  const c = cs[0];
  assert.equal(c.telefono, '+56 9 0000 0001'); assert.equal(c.conRespuesta, true); assert.equal(c.total, 27960);
  const p = C.pedidoDesdeCandidato(c, [], { pais: 'CL' });
  assert.equal(p.estado, 'nuevo'); assert.equal(p.creado, '2026-12-14');
  assert.equal(p.cliente.telefono, '+56 9 0000 0001'); assert.equal(p.cliente.nombre, '');
  assert.equal(P.totales(p, 'CL').total, 27960); assert.ok(p.notas.startsWith('Del chat del 14-12 (09:20)'));
  cs = C.candidatos(ch, 'Tienda Ejemplo', cat, 'CL', [p]);
  assert.equal(cs[0].yaCreado, p.id); assert.equal(cs[1].yaCreado, '');
  // el origen sobrevive al respaldo
  const r = P.leerRespaldo(P.respaldo({ negocio: P.negocioVacio(), catalogo: cat, pedidos: [p] }));
  assert.equal(r.pedidos[0].origen, c.origen);
});
t('chat: una mención sin cantidad no suma si el producto ya viene con cantidad', () => {
  const ch = C.leerChat('11/12/26, 10:02 - R: Hola!! vi las velas en el catálogo\n11/12/26, 10:03 - R: quiero 2 velas lavanda y 3 jabones de avena\n11/12/26, 10:04 - R: y 1 vela más\n11/12/26, 10:05 - R: una taza azul');
  const c = C.candidatos(ch, '', cat, 'CL', [])[0];
  assert.deepEqual(c.lineas.map(l => [l.cantidad, l.productoId]), [[3, 'VEL-LAV'], [3, 'JAB-AVE'], [1, 'TAZ-AZU']]);
});
t('chat: archivo vacío o ajeno no rompe', () => {
  assert.equal(C.leerChat('').mensajes.length, 0);
  assert.equal(C.leerChat('nombre;precio\nPolera;12990').mensajes.length, 0);
  assert.equal(C.leerChat('99/99/99, 10:00 - a: x').mensajes.length, 0);
  assert.equal(C.leerChat('1/2/26, 25:61 - a: x').mensajes.length, 0);
});

console.log('\n' + n + ' pruebas pasaron');
