// Pruebas de la fase 2 de Foto a Medida (Node, sin dependencias): node pruebas-fichas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const req = createRequire(import.meta.url);
const F = req('./logica.js'), X = req('./fichas.js');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };

// ---------- GTIN ----------
t('dígito de control GS1', () => {
  assert.equal(X.digitoControl('780123456789'), 4);
  assert.equal(X.digitoControl('01234567890'), 5);
  assert.equal(X.digitoControl('9638507'), 4); // EAN-8 96385074
});
t('GTIN válidos de 8, 12, 13 y 14 dígitos', () => {
  for (const g of ['96385074', '012345678905', '7801234567894', '17801234567891']) assert.equal(X.revisarGtin(g).estado, 'ok', g);
  assert.equal(X.revisarGtin('17801234567891').valor, '17801234567891');
});
t('GTIN con espacios, guiones o prefijo de Shopify se limpia', () => {
  const r = X.revisarGtin(' 780-1234-56789 4 ');
  assert.equal(r.estado, 'ok'); assert.equal(r.valor, '7801234567894'); assert.ok(r.distinto);
  assert.equal(X.revisarGtin('gtin:7801234567894;upc:012345678905').valor, '7801234567894');
});
t('GTIN con dígito de control malo, largo malo, letras o notación científica', () => {
  const m = X.revisarGtin('7801234567895'); assert.equal(m.estado, 'control'); assert.equal(m.esperado, 4);
  assert.equal(X.revisarGtin('78012345').estado, 'control');
  assert.equal(X.revisarGtin('780123456').estado, 'largo');
  assert.equal(X.revisarGtin('ABC1234567890').estado, 'caracteres');
  assert.equal(X.revisarGtin('7,80555E+12').estado, 'notacion');
  assert.equal(X.revisarGtin('7.80123E12').estado, 'notacion');
  assert.equal(X.revisarGtin('0000000000000').estado, 'control');
});
t('GTIN en rangos restringidos y de cupones', () => {
  assert.equal(X.revisarGtin('2001234567893').estado, 'restringido');
  const r02 = '021234567890'; assert.equal(X.revisarGtin(r02 + X.digitoControl(r02)).estado, 'restringido');
  const r04 = '041234567890'; assert.equal(X.revisarGtin(r04 + X.digitoControl(r04)).estado, 'restringido');
  const c98 = '981234567890'; assert.equal(X.revisarGtin(c98 + X.digitoControl(c98)).estado, 'cupon');
  const c05 = '051234567890'; assert.equal(X.revisarGtin(c05 + X.digitoControl(c05)).estado, 'cupon');
  // UPC-A que empieza con 2 queda como 02 en GTIN-13
  const u2 = '21234567890'; assert.equal(X.revisarGtin(u2 + X.digitoControl(u2)).estado, 'restringido');
  // ISBN-13 (978) no es un cupón
  assert.equal(X.revisarGtin('9789561234567').estado, 'ok');
});
t('conversiones: cero perdido, ISBN-10 y UPC-E', () => {
  const c = X.revisarGtin('12345678905'); assert.equal(c.estado, 'convertir'); assert.equal(c.valor, '012345678905'); assert.equal(c.motivo, 'cero');
  assert.equal(X.isbn10a13('0306406152'), '9780306406157');
  const i = X.revisarGtin('0-306-40615-2'); assert.equal(i.estado, 'convertir'); assert.equal(i.valor, '9780306406157');
  assert.equal(X.isbn10a13('0306406153'), null);
  assert.equal(X.upcEaUpcA('04252614'), '042100005264');
  const e = X.revisarGtin('04252614'); assert.equal(e.estado, 'convertir'); assert.equal(e.valor, '042100005264'); assert.equal(e.motivo, 'upce');
});

// ---------- Texto ----------
t('títulos: vacío, largo, mayúsculas, promoción y símbolos', () => {
  assert.equal(X.revisarTitulo('')[0].codigo, 'titulo-vacio');
  assert.ok(X.revisarTitulo('a'.repeat(151)).some(p => p.codigo === 'titulo-largo' && p.nivel === 'error'));
  assert.ok(X.revisarTitulo('Taza de cerámica esmaltada a mano color azul profundo, 350 ml, apta para lavavajillas').some(p => p.codigo === 'titulo-visible'));
  assert.ok(X.revisarTitulo('POLERA ALGODÓN ORGÁNICO').some(p => p.codigo === 'titulo-mayusculas'));
  const pr = X.revisarTitulo('Polera algodón oferta 2x1 envío gratis').find(p => p.codigo === 'titulo-promo');
  assert.ok(pr && /oferta/.test(pr.texto) && /2x1/.test(pr.texto) && /envío gratis/.test(pr.texto));
  assert.ok(X.revisarTitulo('Vela de soja ★ lavanda').some(p => p.codigo === 'titulo-simbolos'));
  assert.deepEqual(X.revisarTitulo('Taza de cerámica azul 350 ml'), []);
  assert.deepEqual(X.revisarTitulo('Taza de cerámica azul, modelo USB-C'), [], 'una sigla no es mayúsculas sostenidas');
});
t('promoción: precio y porcentaje dentro del texto', () => {
  assert.ok(X.promocional('Polera -20% solo hoy').includes('% de descuento'));
  assert.ok(X.promocional('Ahora a $9.990').includes('precio en el texto'));
  assert.deepEqual(X.promocional('Mermelada con 60 % de fruta'), []);
});
t('descripción: HTML, largo, enlaces y promoción', () => {
  const st = X.estadisticaDescripcion('<p>Hola&nbsp;<b>mundo</b></p><script>x()</script>');
  assert.equal(st.largo, 'Hola mundo'.length); assert.ok(st.html);
  assert.equal(X.revisarDescripcion(X.estadisticaDescripcion(''))[0].codigo, 'desc-vacia');
  assert.ok(X.revisarDescripcion(X.estadisticaDescripcion('x'.repeat(5001))).some(p => p.codigo === 'desc-larga'));
  const j = X.revisarDescripcion(X.estadisticaDescripcion('Jabón de avena y miel. Más productos en https://ejemplo.cl/jabones'));
  assert.ok(j.some(p => p.codigo === 'desc-enlaces'));
  assert.ok(X.revisarDescripcion(X.estadisticaDescripcion('Polera suave. ¡Envío gratis en todo Chile!')).some(p => p.codigo === 'desc-promo'));
});

// ---------- Precio ----------
t('precios en pesos chilenos, euros y dólares', () => {
  assert.equal(X.formatoPrecio(X.leerPrecio('12.990', 'CLP')), '12990 CLP');
  assert.equal(X.formatoPrecio(X.leerPrecio('$ 1.234.567', 'CLP')), '1234567 CLP');
  assert.equal(X.formatoPrecio(X.leerPrecio('19,99 €', 'CLP')), '19.99 EUR');
  assert.equal(X.formatoPrecio(X.leerPrecio('1.234,50', 'EUR')), '1234.50 EUR');
  assert.equal(X.formatoPrecio(X.leerPrecio('1,234.50 USD', 'CLP')), '1234.50 USD');
  assert.equal(X.formatoPrecio(X.leerPrecio('15.00', 'USD')), '15.00 USD');
  assert.equal(X.formatoPrecio(X.leerPrecio('8990', 'CLP')), '8990 CLP');
  assert.equal(X.leerPrecio('', 'CLP'), null);
  assert.ok(X.leerPrecio('consultar', 'CLP').error);
});

// ---------- Disponibilidad y condición ----------
t('disponibilidad desde columna, cantidad y política de Shopify o WooCommerce', () => {
  assert.equal(X.leerDisponibilidad({ disponibilidad: 'in stock' }).valor, 'in_stock');
  assert.equal(X.leerDisponibilidad({ disponibilidad: 'Agotado' }).valor, 'out_of_stock');
  assert.equal(X.leerDisponibilidad({ disponibilidad: 'Preventa' }).valor, 'preorder');
  assert.equal(X.leerDisponibilidad({ disponibilidad: 'quizás' }).origen, 'desconocido');
  assert.equal(X.leerDisponibilidad({ cantidad: '5' }).valor, 'in_stock');
  assert.equal(X.leerDisponibilidad({ cantidad: '0', seguirVendiendo: 'deny' }).valor, 'out_of_stock');
  const s = X.leerDisponibilidad({ cantidad: '0', seguirVendiendo: 'continue' }); assert.equal(s.valor, 'in_stock'); assert.equal(s.nota, 'sigue-vendiendo');
  assert.equal(X.leerDisponibilidad({ disponibilidad: '1' }).valor, 'in_stock'); // WooCommerce «In stock?»
  assert.equal(X.leerDisponibilidad({}).origen, 'sin-dato');
});
t('condición en español e inglés', () => {
  assert.equal(X.leerCondicion('Nuevo'), 'new'); assert.equal(X.leerCondicion('reacondicionado'), 'refurbished'); assert.equal(X.leerCondicion('used'), 'used');
  assert.equal(X.leerCondicion('como nuevo'), null); assert.equal(X.leerCondicion(''), '');
});

// ---------- Columnas ----------
t('detecta columnas de Shopify, WooCommerce y Merchant Center', () => {
  const sh = ['URL handle', 'Title', 'Description', 'Vendor', 'SKU', 'Barcodes', 'Price', 'Compare-at price', 'Inventory quantity', 'Continue selling when out of stock', 'Google Shopping / Condition', 'Google Shopping / MPN', 'Product image URL', 'Status'];
  const c = X.detectarCamposFicha(sh, F.detectarColumnas(sh));
  assert.equal(c.gtin, 5); assert.equal(c.precio, 6); assert.equal(c.comparacion, 7); assert.equal(c.cantidad, 8); assert.equal(c.seguirVendiendo, 9);
  assert.equal(c.condicion, 10); assert.equal(c.mpn, 11); assert.equal(c.marca, 3); assert.equal(c.estadoTienda, 13); assert.equal(c.sku, 4);
  const wo = ['ID', 'Type', 'SKU', 'GTIN, UPC, EAN, or ISBN', 'Name', 'Published', 'Short description', 'Description', 'In stock?', 'Stock', 'Backorders allowed?', 'Weight (kg)', 'Sale price', 'Regular price', 'Images'];
  const w = X.detectarCamposFicha(wo, F.detectarColumnas(wo));
  assert.equal(w.gtin, 3); assert.equal(w.descripcion, 7); assert.equal(w.disponibilidad, 8); assert.equal(w.cantidad, 9); assert.equal(w.seguirVendiendo, 10);
  assert.equal(w.peso, 11); assert.equal(w.oferta, 12); assert.equal(w.precio, 13); assert.equal(w.estadoTienda, 5);
  const mc = ['id', 'title', 'description', 'link', 'image_link', 'price', 'sale_price', 'availability', 'availability_date', 'brand', 'gtin', 'mpn', 'condition'];
  const m = X.detectarCamposFicha(mc, F.detectarColumnas(mc));
  assert.equal(m.precio, 5); assert.equal(m.oferta, 6); assert.equal(m.disponibilidad, 7); assert.equal(m.fechaDisp, 8); assert.equal(m.marca, 9); assert.equal(m.gtin, 10); assert.equal(m.condicion, 12);
});

// ---------- Ejemplo completo ----------
const BASE = 'https://lab.test/';
const FILAS = F.leerCSV(X.ejemploFichasCSV(BASE));
const COLS = F.detectarColumnas(FILAS[0]);
const CF = X.detectarCamposFicha(FILAS[0], COLS);
const FICHAS = X.fichasDesdeTabla(FILAS, COLS, CF);
const INF = X.informeFichas(FICHAS, CF, { moneda: 'CLP' });
const porSku = s => INF.fichas.find(r => r.ficha.sku === s);
const codigos = s => porSku(s).problemas.map(p => p.codigo);

t('el ejemplo con datos de venta da las mismas fotos que la fase 1', () => {
  const ps = F.productosDesdeTabla(FILAS, COLS);
  assert.equal(ps.length, 7);
  const viejo = F.productosDesdeTabla(F.leerCSV(F.ejemploCSV(BASE)));
  assert.deepEqual(ps.map(p => p.imagenes.length), viejo.map(p => p.imagenes.length));
});
t('una ficha por fila con datos de venta; las variantes heredan título y marca', () => {
  assert.equal(FICHAS.length, 8);
  const l = FICHAS.find(x => x.sku === 'POL-L');
  assert.equal(l.titulo, 'POLERA ALGODÓN ORGÁNICO OFERTA 2X1'); assert.equal(l.marca, 'Hilo Sur'); assert.equal(l.variante, 2); assert.equal(l.producto, 'polera-algodon');
});
t('ejemplo: cada error donde corresponde', () => {
  assert.ok(codigos('TAZ-AZ').includes('gtin-control'));
  assert.ok(codigos('POL-M').includes('titulo-mayusculas') && codigos('POL-M').includes('titulo-promo') && codigos('POL-M').includes('desc-promo') && codigos('POL-M').includes('condicion-traducida'));
  assert.equal(porSku('POL-M').norm.precio, '15990 CLP'); assert.equal(porSku('POL-M').norm.oferta, '12990 CLP');
  assert.equal(porSku('POL-L').norm.disponibilidad, 'out_of_stock');
  assert.equal(porSku('MER-250').nivel, 'ok'); assert.equal(porSku('MER-250').norm.precio, '3990 CLP');
  assert.ok(codigos('VEL-LAV').includes('gtin-restringido') && codigos('VEL-LAV').includes('disp-sin-stock-vende'));
  assert.ok(codigos('TAB-40').includes('sin-identificadores')); assert.ok(porSku('TAB-40').norm.sinIdentificadores);
  assert.ok(codigos('JAB-AV').includes('gtin-notacion') && codigos('JAB-AV').includes('marca-vacia') && codigos('JAB-AV').includes('desc-enlaces'));
  assert.ok(codigos('LLA-01').includes('precio-vacio'));
});
t('KPI del ejemplo', () => {
  const k = INF.kpis;
  assert.equal(k.fichas, 8); assert.equal(k.ok, 1); assert.equal(k.error + k.aviso + k.ok, 8);
  assert.equal(k.gtinMal, 4); assert.equal(k.sinIdentificadores, 2);
  assert.equal(INF.fichas[0].nivel, 'error'); assert.equal(INF.fichas[INF.fichas.length - 1].nivel, 'ok');
});
t('preventa sin fecha es error; con fecha no', () => {
  const cf = { precio: 0, disponibilidad: 1, fechaDisp: 2 };
  assert.ok(X.revisarFicha({ titulo: 'Libro', precio: '10', disponibilidad: 'preorder' }, cf).problemas.some(p => p.codigo === 'disp-sin-fecha'));
  assert.ok(!X.revisarFicha({ titulo: 'Libro', precio: '10', disponibilidad: 'preorder', fechaDisp: '2027-01-10' }, cf).problemas.some(p => p.codigo === 'disp-sin-fecha'));
});
t('oferta mayor que el precio es error', () => {
  const r = X.revisarFicha({ titulo: 'Taza', precio: '10', oferta: '12' }, { precio: 0, oferta: 1 }, { moneda: 'EUR' });
  assert.ok(r.problemas.some(p => p.codigo === 'oferta-mayor'));
});
t('CSV de fichas: una fila por problema, sin fórmulas', () => {
  const csv = F.leerCSV(X.exportarFichasCSV(INF));
  assert.equal(csv[0][0], 'Fila');
  const total = INF.fichas.reduce((s, r) => s + Math.max(1, r.problemas.length), 0);
  assert.equal(csv.length, total + 1);
  assert.ok(csv.some(f => f[3] === 'Mermelada de frambuesa 250 g' && f[7] === 'Nada que corregir'));
});

// ---------- Archivo complementario ----------
const PS = F.productosDesdeTabla(FILAS, COLS);
t('archivo complementario: GTIN, precio y disponibilidad solo donde algo cambia', () => {
  const r = X.feedComplementario(INF, { atributos: ['gtin', 'price', 'sale_price', 'availability'], idDesde: 'sku', productos: PS });
  const tsv = X.leerTSV(r.tsv);
  assert.deepEqual(tsv[0], ['id', 'gtin', 'price', 'sale_price', 'availability']);
  assert.ok(!r.tsv.startsWith('﻿'), 'sin BOM: el primer encabezado tiene que ser «id»');
  const pm = tsv.find(f => f[0] === 'POL-M'); assert.deepEqual(pm, ['POL-M', '7809876543214', '15990 CLP', '12990 CLP', 'in_stock']);
  assert.ok(!tsv.some(f => f[0] === 'LLA-01' && f[2]), 'sin precio no se inventa uno');
  assert.ok(tsv.every(f => f.length === 5));
});
t('archivo complementario: identifier_exists = no solo si se pide', () => {
  const a = X.leerTSV(X.feedComplementario(INF, { atributos: ['identifier_exists'], idDesde: 'sku', productos: PS }).tsv);
  assert.equal(a.length, 1);
  const b = X.leerTSV(X.feedComplementario(INF, { atributos: ['identifier_exists'], idDesde: 'sku', productos: PS, sinIdentificadoresNo: true }).tsv);
  assert.deepEqual(b.slice(1), [['LLA-01', 'no'], ['TAB-40', 'no']]);
});
t('archivo complementario: fotos nuevas con su dirección y las adicionales completas', () => {
  const nuevas = { [BASE + 'ejemplo/polera-espalda.png']: 'polera-espalda.jpg', [BASE + 'ejemplo/mermelada.png']: 'mermelada.jpg' };
  const r = X.feedComplementario(INF, { atributos: ['image_link', 'additional_image_link'], idDesde: 'sku', productos: PS, fotosNuevas: nuevas, baseUrl: 'https://mitienda.cl/fotos' });
  const tsv = X.leerTSV(r.tsv);
  const m = tsv.find(f => f[0] === 'MER-250'); assert.equal(m[1], 'https://mitienda.cl/fotos/mermelada.jpg');
  const p = tsv.find(f => f[0] === 'POL-M'); assert.equal(p[1], BASE + 'ejemplo/polera.png'); assert.equal(p[2], 'https://mitienda.cl/fotos/polera-espalda.jpg');
  assert.ok(!tsv.some(f => f[0] === 'TAZ-AZ'), 'la taza no cambió de fotos');
  assert.equal(r.filas, 3); // POL-M, POL-L y MER-250
  const sinBase = X.feedComplementario(INF, { atributos: ['image_link'], idDesde: 'sku', productos: PS, fotosNuevas: nuevas, baseUrl: '' });
  assert.equal(sinBase.filas, 0, 'sin dirección base no hay fotos nuevas que informar');
});
t('archivo complementario: id repetido se omite y las comas de una URL van como %2C', () => {
  const r = X.feedComplementario(INF, { atributos: ['price'], idDesde: 'id', productos: PS });
  assert.ok(r.omitidas.repetidas >= 1);
  assert.equal(X.unirUrl('https://t.cl/f/', 'jabón chico.jpg'), 'https://t.cl/f/jab%C3%B3n%20chico.jpg');
  const p = { id: 'x', imagenes: [{ url: 'https://t.cl/a,b.jpg', rol: 'principal' }, { url: 'https://t.cl/c,d.jpg', rol: 'adicional' }] };
  const fic = { fichas: [{ ficha: { id: 'x', producto: 'x', sku: '', gtin: '' }, norm: {}, problemas: [] }] };
  const tsv = X.leerTSV(X.feedComplementario(fic, { atributos: ['image_link', 'additional_image_link'], productos: [p], fotosNuevas: { 'https://t.cl/a,b.jpg': 'a.jpg' }, baseUrl: 'https://t.cl/n' }).tsv);
  assert.deepEqual(tsv[1], ['x', 'https://t.cl/n/a.jpg', 'https://t.cl/c%2Cd.jpg']);
});
t('archivo complementario: borradores y archivados no van', () => {
  const fic = X.fichasDesdeTabla(F.leerCSV('URL handle,Title,SKU,Price,Status\na,Taza,A1,1000,active\nb,Plato,B1,2000,draft'));
  const cf = X.detectarCamposFicha(['URL handle', 'Title', 'SKU', 'Price', 'Status'], F.detectarColumnas(['URL handle', 'Title', 'SKU', 'Price', 'Status']));
  const r = X.feedComplementario(X.informeFichas(fic, cf, { moneda: 'CLP' }), { atributos: ['price'], idDesde: 'sku' });
  assert.equal(r.filas, 1); assert.equal(r.omitidas.inactivas, 1);
});
t('planilla sin columnas de venta: una ficha por producto', () => {
  const fil = F.leerCSV('id,title,image_link\nA,Taza,https://t.cl/a.jpg\nB,Plato,https://t.cl/b.jpg');
  assert.equal(X.fichasDesdeTabla(fil).length, 2);
});

console.log(`\n${n} pruebas de fichas pasan`);
