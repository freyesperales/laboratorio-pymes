// Pruebas de Pedido en Chat (Node, sin dependencias): node pruebas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const P = createRequire(import.meta.url)('./logica.js');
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
  assert.deepEqual(tb.porConfirmar.map(p => p.id), ['P-0001']);
  assert.deepEqual(tb.porCobrar.map(p => p.id), ['P-0002', 'P-0003', 'P-0004']);
  assert.equal(tb.montoPorCobrar, 33920 + 3000 + 17970);
  assert.deepEqual(tb.aPreparar.map(p => p.id), ['P-0002', 'P-0004']);
  assert.deepEqual(tb.aDespachar.map(p => p.id), ['P-0003']);
  assert.deepEqual(tb.atrasados.map(p => p.id), ['P-0003']);
  assert.deepEqual(tb.hoy.map(p => p.id), ['P-0002']);
  assert.deepEqual(tb.preparacion.map(r => [r.nombre, r.cantidad]), [['Jabón artesanal avena', 6], ['Mermelada frambuesa 250 g', 2], ['Polera algodón negra', 2], ['Taza cerámica azul', 1]]);
  const vela = tb.stock.find(s => s.id === 'VEL-LAV');
  assert.deepEqual([vela.stock, vela.reservado, vela.libre], [3, 3, 0]);
  const taza = tb.stock.find(s => s.id === 'TAZ-AZU');
  assert.equal(taza.reservado, 2);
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
  assert.equal(vuelta.length, 4);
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

console.log('\n' + n + ' pruebas pasaron');
