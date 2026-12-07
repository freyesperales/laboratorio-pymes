// Pruebas de Foto a Medida (Node, sin dependencias): node pruebas.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
const F = createRequire(import.meta.url)('./logica.js');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };
const tabla = txt => F.leerCSV(txt);

// ---------- CSV ----------
t('CSV: comas, punto y coma, tabulación, comillas y BOM', () => {
  assert.deepEqual(tabla('﻿a,b\n1,"x, y"\n'), [['a', 'b'], ['1', 'x, y']]);
  assert.deepEqual(tabla('a;b\r\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(tabla('id\ttitle\timage_link\n1\tTaza\thttps://t.cl/a.jpg'), [['id', 'title', 'image_link'], ['1', 'Taza', 'https://t.cl/a.jpg']]);
  assert.deepEqual(tabla('a,b\n"di ""hola""",2\n\n'), [['a', 'b'], ['di "hola"', '2']]);
});
t('CSV de salida: punto y coma, BOM y sin fórmulas', () => {
  const s = F.aCSV([['a', '=SUMA(1)'], ['x;y', 'b']]);
  assert.ok(s.startsWith('﻿')); assert.ok(s.includes("'=SUMA(1)")); assert.ok(s.includes('"x;y"'));
});

// ---------- Columnas ----------
t('detecta Merchant Center / Meta', () => {
  const c = F.detectarColumnas(['id', 'title', 'description', 'image_link', 'additional_image_link', 'price']);
  assert.equal(c.plataforma, 'merchant'); assert.equal(c.id, 0); assert.equal(c.titulo, 1); assert.equal(c.imagen, 3); assert.equal(c.adicionales, 4);
});
t('detecta Shopify con nombres nuevos y antiguos', () => {
  const nuevo = F.detectarColumnas(['URL handle', 'Title', 'Product image URL', 'Image position', 'Variant image URL']);
  assert.equal(nuevo.plataforma, 'shopify'); assert.equal(nuevo.id, 0); assert.equal(nuevo.imagen, 2); assert.equal(nuevo.posicion, 3); assert.equal(nuevo.variante, 4);
  const viejo = F.detectarColumnas(['Handle', 'Title', 'Body (HTML)', 'Image Src', 'Image Position', 'Variant Image']);
  assert.equal(viejo.plataforma, 'shopify'); assert.equal(viejo.imagen, 3); assert.equal(viejo.posicion, 4); assert.equal(viejo.variante, 5);
});
t('detecta WooCommerce («Images» con varias URL)', () => {
  const c = F.detectarColumnas(['ID', 'Type', 'SKU', 'Name', 'Images']);
  assert.equal(c.plataforma, 'woocommerce'); assert.equal(c.id, 0); assert.equal(c.titulo, 3); assert.equal(c.adicionales, 4); assert.equal(c.imagen, -1);
});
t('planilla propia: cualquier columna con «foto» o «imagen»', () => {
  const c = F.detectarColumnas(['Código', 'Producto', 'Link de la foto']);
  assert.equal(c.plataforma, 'otro'); assert.equal(c.id, 0); assert.equal(c.titulo, 1); assert.equal(c.imagen, 2);
});
t('una columna no se asigna dos veces', () => {
  const c = F.detectarColumnas(['sku', 'imagen']);
  assert.equal(c.id, 0); assert.equal(c.imagen, 1); assert.equal(c.adicionales, -1);
});

// ---------- Productos ----------
t('partir URL por coma sin romper comas internas', () => {
  assert.deepEqual(F.partirUrls('https://a.cl/1.jpg, https://a.cl/2.jpg,https://a.cl/3.jpg'), ['https://a.cl/1.jpg', 'https://a.cl/2.jpg', 'https://a.cl/3.jpg']);
  assert.deepEqual(F.partirUrls('https://cdn.cl/w_500,h_500/foto.jpg'), ['https://cdn.cl/w_500,h_500/foto.jpg']);
  assert.deepEqual(F.partirUrls(''), []);
});
t('Shopify: agrupa filas por handle y la posición 1 es la principal', () => {
  const ps = F.productosDesdeTabla(tabla(F.ejemploCSV('https://lab.test/')));
  assert.equal(ps.length, 7);
  const taza = ps[0];
  assert.equal(taza.titulo, 'Taza de cerámica azul');
  assert.deepEqual(taza.imagenes.map(i => i.rol), ['principal', 'adicional']);
  const polera = ps[1];
  assert.deepEqual(polera.imagenes.map(i => i.rol), ['principal', 'variante', 'adicional']);
  assert.equal(ps[6].imagenes.length, 0);
});
t('WooCommerce: la primera de «Images» es la destacada', () => {
  const ps = F.productosDesdeTabla(tabla('ID,Name,Images\n10,Taza,"https://a.cl/1.jpg, https://a.cl/2.jpg"'));
  assert.deepEqual(ps[0].imagenes.map(i => i.rol), ['principal', 'adicional']);
  assert.equal(ps[0].id, '10');
});
t('Merchant: principal y adicionales; imagen repetida se marca', () => {
  const ps = F.productosDesdeTabla(tabla('id\ttitle\timage_link\tadditional_image_link\nA1\tVela\thttps://a.cl/v.jpg\thttps://a.cl/v.jpg,https://a.cl/v2.jpg'));
  assert.equal(ps[0].imagenes.length, 2); assert.equal(ps[0].imagenes[0].repetida, 1);
});
t('sin columna de id ni título: usa el número de fila', () => {
  const ps = F.productosDesdeTabla([['imagen'], ['https://a.cl/1.jpg'], ['https://a.cl/2.jpg']]);
  assert.equal(ps.length, 2); assert.equal(ps[0].id, 'fila-2');
});

// ---------- Direcciones ----------
t('revisa la dirección sin descargarla', () => {
  assert.deepEqual(F.revisarUrl('https://a.cl/x.jpg'), []);
  assert.deepEqual(F.revisarUrl(''), ['vacia']);
  assert.ok(F.revisarUrl('a.cl/x.jpg').includes('sin-protocolo'));
  assert.ok(F.revisarUrl('http://a.cl/x.jpg').includes('http'));
  assert.ok(F.revisarUrl('https://a.cl/jabón chico.jpg').includes('espacios'));
  assert.ok(F.revisarUrl('https://a.cl/jabón.jpg').includes('no-ascii'));
  assert.ok(F.revisarUrl('https://a.cl/x.svg').includes('formato'));
  assert.deepEqual(F.revisarUrl('https://a.cl/img.php?id=4'), []);
  assert.ok(F.revisarUrl('https://a.cl/' + 'x'.repeat(2000) + '.jpg').includes('larga'));
  assert.equal(F.extension('https://a.cl/F.JPEG?v=12#a'), 'jpeg');
});

// ---------- Clasificación ----------
t('clasifica por el lado menor: 500 y 1500 px', () => {
  assert.equal(F.clasificar(null), 'pendiente');
  assert.equal(F.clasificar({ error: 'x' }), 'error');
  assert.equal(F.clasificar({ ancho: 499, alto: 2000 }), 'oculta');
  assert.equal(F.clasificar({ ancho: 500, alto: 500 }), 'justa');
  assert.equal(F.clasificar({ ancho: 1499, alto: 1600 }), 'justa');
  assert.equal(F.clasificar({ ancho: 1500, alto: 1500 }), 'ok');
  assert.equal(F.clasificar({ ancho: 9000, alto: 8000 }), 'excede');
  assert.equal(F.clasificar({ ancho: 2000, alto: 2000, bytes: 17 * 1024 * 1024 }), 'excede');
  assert.equal(F.clasificar({ ancho: 0, alto: 0 }), 'error');
});
t('qué hacer: aviso de borrosa bajo 350 px', () => {
  assert.match(F.queHacer('oculta', { ancho: 300, alto: 400 }), /borrosa/);
  assert.doesNotMatch(F.queHacer('oculta', { ancho: 480, alto: 480 }), /borrosa/);
});

// ---------- Informe ----------
const BASE = 'https://lab.test/';
const MED = {
  [BASE + 'ejemplo/taza-azul.png']: { ancho: 1600, alto: 1600 },
  [BASE + 'ejemplo/taza-azul-detalle.png']: { ancho: 420, alto: 420 },
  [BASE + 'ejemplo/polera.png']: { ancho: 800, alto: 1000 },
  [BASE + 'ejemplo/polera-verde.png']: { ancho: 1500, alto: 1500 },
  [BASE + 'ejemplo/polera-espalda.png']: { ancho: 1500, alto: 1500 },
  [BASE + 'ejemplo/mermelada.png']: { ancho: 300, alto: 400 },
  [BASE + 'ejemplo/vela.png']: { ancho: 1000, alto: 1000 },
  [BASE + 'ejemplo/sin-foto.png']: { ancho: 600, alto: 600 },
  [BASE + 'ejemplo/tabla.png']: { ancho: 2000, alto: 1500 },
  [BASE + 'ejemplo/jabon chico.png']: { error: 'no cargó' }
};
const PS = F.productosDesdeTabla(tabla(F.ejemploCSV(BASE)));
t('informe del ejemplo: gravedad por producto y orden', () => {
  const inf = F.informe(PS, MED);
  const g = Object.fromEntries(inf.productos.map(p => [p.id, p.gravedad]));
  assert.equal(g['llavero-cuero'], 'sin-principal');
  assert.equal(g['mermelada-frambuesa'], 'principal');
  assert.equal(g['jabon-avena'], 'principal');
  assert.equal(g['taza-ceramica-azul'], 'adicional');
  assert.equal(g['polera-algodon'], 'aviso');
  assert.equal(g['tabla-madera'], 'ok');
  assert.equal(inf.productos[0].gravedad, 'sin-principal');
  const k = inf.kpis;
  assert.equal(k.productos, 7); assert.equal(k.imagenes, 10); assert.equal(k.enRiesgo, 3);
  assert.equal(k.porEstado.oculta, 2); assert.equal(k.porEstado.error, 1); assert.equal(k.porEstado.ok, 4);
  assert.equal(k.listos, 3); assert.equal(k.pctListos, 43);
});
t('informe sin medir: todo pendiente', () => {
  const inf = F.informe(PS, {});
  assert.equal(inf.kpis.medidas, 0); assert.equal(inf.kpis.porEstado.pendiente, 10);
});
t('más de 10 adicionales es un aviso', () => {
  const urls = Array.from({ length: 12 }, (_, i) => 'https://a.cl/' + i + '.jpg');
  const ps = F.productosDesdeTabla([['id', 'image_link', 'additional_image_link'], ['A', 'https://a.cl/p.jpg', urls.join(',')]]);
  const med = Object.fromEntries(['https://a.cl/p.jpg', ...urls].map(u => [u, { ancho: 2000, alto: 2000 }]));
  const r = F.informe(ps, med).productos[0];
  assert.equal(r.adicionales, 12); assert.deepEqual(r.avisos, ['demasiadas-adicionales']); assert.equal(r.gravedad, 'aviso');
});
t('días hasta la exigencia', () => {
  assert.equal(F.diasHasta('2027-01-31', '2026-12-07'), 55);
  assert.equal(F.diasHasta('2027-01-31', '2027-02-01'), -1);
});
t('CSV del informe: una fila por imagen y fila para el producto sin foto', () => {
  const csv = F.exportarInformeCSV(F.informe(PS, MED));
  const filas = F.leerCSV(csv);
  assert.equal(filas.length, 1 + 10 + 1);
  assert.equal(filas[0][7], 'Estado');
  const merm = filas.find(f => f[0] === 'mermelada-frambuesa');
  assert.equal(merm[5], '300'); assert.equal(merm[7], 'Se ocultará'); assert.match(merm[9], /borrosa/);
  assert.ok(filas.some(f => f[0] === 'llavero-cuero' && /foto principal/.test(f[9])));
  assert.ok(filas.find(f => f[0] === 'jabon-avena')[8].includes('espacios'));
});

// ---------- Tamaños y encuadre ----------
t('tamaño destino al escalar: lado menor al objetivo, proporción intacta', () => {
  assert.deepEqual(F.tamanoDestino(300, 400, 500, 'escalar').ancho, 500);
  const r = F.tamanoDestino(300, 400, 500, 'escalar'); assert.equal(r.alto, 667); assert.equal(r.ampliada, true);
  const g = F.tamanoDestino(4000, 3000, 1500, 'escalar'); assert.equal(g.alto, 1500); assert.equal(g.ancho, 2000); assert.equal(g.ampliada, false);
});
t('escalar nunca pasa de 64 megapíxeles', () => {
  const r = F.tamanoDestino(1000, 20000, 2000, 'escalar');
  assert.ok(r.ancho * r.alto <= 64e6);
});
t('modo cuadrado', () => {
  assert.deepEqual(F.tamanoDestino(800, 1000, 1500, 'cuadrado'), { ancho: 1500, alto: 1500, ampliada: true });
  assert.equal(F.tamanoDestino(2000, 1800, 1500, 'cuadrado').ampliada, false);
});
t('recorte cuadrado deja el producto al 85 %', () => {
  const r = F.recorteCuadrado({ x: 100, y: 200, ancho: 340, alto: 170 }, 1000, 1000);
  assert.equal(Math.round(r.lado), 400); assert.equal(Math.round(r.x), 70); assert.equal(Math.round(r.y), 85);
  const s = F.recorteCuadrado(null, 800, 1000); assert.equal(s.lado, 1000); assert.equal(s.x, -100);
});

// Píxeles sintéticos
function lienzo(w, h, fondo) { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d.set([...fondo, 255], i * 4); } return d; }
function rect(d, w, x0, y0, x1, y1, c) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([...c, 255], (y * w + x) * 4); }
t('píxeles: producto chico sobre fondo blanco', () => {
  const d = lienzo(200, 200, [255, 255, 255]); rect(d, 200, 60, 60, 140, 140, [20, 60, 200]);
  const a = F.analizarPixeles(d, 200, 200);
  assert.deepEqual(a.fondo, [255, 255, 255]); assert.equal(a.caja.x, 60); assert.equal(a.caja.ancho, 80);
  assert.equal(a.ocupacion, 0.4); assert.equal(a.encuadre, 'chico'); assert.equal(a.monocromo, false);
});
t('píxeles: producto bien encuadrado y fondo de color', () => {
  const d = lienzo(200, 100, [240, 235, 220]); rect(d, 200, 15, 10, 185, 90, [120, 60, 30]);
  const a = F.analizarPixeles(d, 200, 100);
  assert.equal(a.encuadre, 'bien'); assert.equal(a.ocupacion, 0.85);
});
t('píxeles: producto que toca los bordes', () => {
  const d = lienzo(100, 100, [255, 255, 255]); rect(d, 100, 1, 2, 99, 98, [0, 0, 0]);
  assert.equal(F.analizarPixeles(d, 100, 100).encuadre, 'justo');
});
t('píxeles: cuadrado liso y fondo transparente', () => {
  assert.equal(F.analizarPixeles(lienzo(100, 100, [200, 200, 200]), 100, 100).encuadre, 'monocromo');
  const d = new Uint8ClampedArray(100 * 100 * 4); rect(d, 100, 10, 10, 90, 90, [255, 0, 0]);
  const a = F.analizarPixeles(d, 100, 100); assert.equal(a.encuadre, 'bien'); assert.deepEqual(a.fondo, [255, 255, 255]);
});
t('píxeles: foto de ambiente no se estima', () => {
  const w = 100, d = new Uint8ClampedArray(w * w * 4);
  for (let i = 0; i < w * w; i++) d.set([(i * 37) % 256, (i * 91) % 256, (i * 13) % 256, 255], i * 4);
  const a = F.analizarPixeles(d, w, w); assert.equal(a.encuadre, 'sin-estimar'); assert.equal(a.ocupacion, null);
});

// ---------- Nombres y emparejamiento ----------
t('nombre base y normalización con sufijos de Shopify', () => {
  assert.equal(F.nombreBase('https://cdn.shopify.com/s/files/1/products/taza%20azul.jpg?v=169'), 'taza azul');
  assert.equal(F.normalizarNombre('https://cdn.cl/Taza-Azul_1024x1024.JPG'), 'taza-azul');
  assert.equal(F.normalizarNombre('taza azul.png'), 'taza-azul');
});
t('empareja archivos locales con el catálogo', () => {
  const m = F.emparejar(PS, ['Mermelada.PNG', 'jabon chico.jpg', 'otra.jpg']);
  assert.equal(m['Mermelada.PNG'][0].id, 'mermelada-frambuesa'); assert.equal(m['Mermelada.PNG'][0].rol, 'principal');
  assert.equal(m['jabon chico.jpg'][0].id, 'jabon-avena'); assert.deepEqual(m['otra.jpg'], []);
});
t('nombre de salida sin repetir', () => {
  const u = {};
  assert.equal(F.nombreSalida('taza azul.png', u), 'taza-azul.jpg');
  assert.equal(F.nombreSalida('taza azul.webp', u), 'taza-azul-2.jpg');
  assert.equal(F.nombreSalida('', u), 'foto.jpg');
});

// ---------- ZIP ----------
t('CRC-32 conocido', () => {
  assert.equal(F.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  assert.equal(F.crc32(new Uint8Array(0)), 0);
  const b = new Uint8Array(5000).map((_, i) => (i * 31) % 256);
  assert.equal(F.crc32(b), zlib.crc32(b));
});
t('ZIP: se vuelve a leer con nombres, datos y CRC', () => {
  const a = new Uint8Array([1, 2, 3, 4]), b = new TextEncoder().encode('hola ñandú');
  const zip = F.crearZip([{ nombre: 'taza.jpg', datos: a }, { nombre: 'jabón.jpg', datos: b }], new Date(2026, 11, 7, 16, 30, 10));
  const dv = new DataView(zip.buffer);
  assert.equal(dv.getUint32(zip.length - 22, true), 0x06054b50); assert.equal(dv.getUint16(zip.length - 12, true), 2);
  const r = F.leerZip(zip);
  assert.deepEqual(r.map(x => x.nombre), ['taza.jpg', 'jabón.jpg']);
  assert.deepEqual([...r[0].datos], [1, 2, 3, 4]); assert.ok(r.every(x => x.crcOk));
  // El directorio central apunta al inicio de cada archivo
  const cd = dv.getUint32(zip.length - 6, true);
  assert.equal(dv.getUint32(cd, true), 0x02014b50); assert.equal(dv.getUint32(cd + 46 + 8 + 42, true), 30 + 8 + 4);
});

// ---------- Historial y respaldo ----------
t('historial: entrada, comparación y CSV', () => {
  const e1 = F.entradaHistorial('catalogo.csv', 'shopify', F.informe(PS, MED), '2026-12-07');
  assert.equal(e1.enRiesgo, 3); assert.equal(e1.pctListos, 43);
  const med2 = { ...MED, [BASE + 'ejemplo/mermelada.png']: { ancho: 1500, alto: 2000 } };
  const e2 = F.entradaHistorial('catalogo.csv', 'shopify', F.informe(PS, med2), '2026-12-10');
  assert.deepEqual(F.comparar(e1, e2), { enRiesgo: -1, ocultas: -1, pctListos: 14 });
  assert.equal(F.comparar(null, e2), null);
  const csv = F.leerCSV(F.exportarHistorialCSV([e1, e2]));
  assert.equal(csv.length, 3); assert.equal(csv[1][2], 'Shopify (exportación de productos)');
});
t('respaldo: ida y vuelta, y valida lo que entra', () => {
  const est = F.estadoVacio(); est.ajustes.objetivo = 1000; est.historial.push(F.entradaHistorial('x', 'otro', F.informe(PS, MED), '2026-12-07'));
  est.ultimo = { nombre: 'x', plataforma: 'otro', productos: PS, medidas: MED };
  const r = F.leerRespaldo(F.respaldo(est, '2026-12-07'));
  assert.equal(r.ajustes.objetivo, 1000); assert.equal(r.historial.length, 1); assert.equal(r.ultimo.productos.length, 7);
  const malo = F.leerRespaldo(JSON.stringify({ app: 'foto-a-medida', ajustes: { objetivo: 7, modo: 'raro', calidad: 9 }, historial: [{ fecha: 1 }], ultimo: { productos: 'x' } }));
  assert.equal(malo.ajustes.objetivo, 1500); assert.equal(malo.ajustes.modo, 'escalar'); assert.equal(malo.ajustes.calidad, 1);
  assert.equal(malo.historial.length, 0); assert.equal(malo.ultimo, null);
  assert.throws(() => F.leerRespaldo('{'), /JSON/); assert.throws(() => F.leerRespaldo('{"app":"otra"}'), /no es un respaldo/);
});
t('HTML seguro', () => { assert.equal(F.htmlSeguro('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;'); });

console.log(`\n${n} pruebas pasan`);
