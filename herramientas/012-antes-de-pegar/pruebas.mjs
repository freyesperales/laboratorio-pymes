import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const P = createRequire(import.meta.url)('./logica.js');
let n = 0; const t = (nom, f) => { f(); n++; console.log('ok', nom); };
const AJ = (c = {}) => Object.assign(P.ajustesVacios(), c);
const tipos = r => r.hallazgos.map(h => h.tipo);
const L = (txt, o = {}) => P.limpiar(txt, o);

// Dígitos de control
t('RUT: dígito verificador módulo 11', () => {
  assert.equal(P.dvRut('12345678'), '5'); assert.equal(P.dvRut('11111111'), '1'); assert.equal(P.dvRut('6'), 'K'); assert.equal(P.dvRut('44444444'), '4'); assert.equal(P.dvRut('28'), '0');
  assert.ok(P.rutValido('12.345.678-5')); assert.ok(P.rutValido('12345678-5')); assert.ok(P.rutValido('6-k') === false);
  assert.ok(!P.rutValido('12.345.678-9')); assert.ok(!P.rutValido('hola'));
});
t('DNI y NIE: letra por resto de 23', () => {
  assert.equal(P.letraDni('12345678'), 'Z'); assert.equal(P.letraDni('0'), 'T');
  assert.ok(P.dniValido('12345678Z')); assert.ok(P.dniValido('12345678-z')); assert.ok(!P.dniValido('12345678A'));
  assert.ok(P.nieValido('X1234567L')); assert.ok(P.nieValido('Y1234567X')); assert.ok(P.nieValido('Z1234567R')); assert.ok(!P.nieValido('X1234567A'));
});
t('IBAN: módulo 97', () => {
  assert.ok(P.ibanValido('ES91 2100 0418 4502 0005 1332')); assert.ok(P.ibanValido('GB82WEST12345698765432')); assert.ok(P.ibanValido('DE89370400440532013000'));
  assert.ok(!P.ibanValido('ES91 2100 0418 4502 0005 1333')); assert.ok(!P.ibanValido('ES91'));
});
t('tarjetas: Luhn', () => {
  assert.ok(P.luhnValido('4111 1111 1111 1111')); assert.ok(P.luhnValido('5500-0000-0000-0004')); assert.ok(!P.luhnValido('4111 1111 1111 1112')); assert.ok(!P.luhnValido('1234'));
});

// Detección por forma
t('correo', () => {
  const r = L('Escribe a ana.perez+ventas@mi-tienda.com.es, gracias.');
  assert.equal(r.texto, 'Escribe a [CORREO_1], gracias.');
});
t('RUT con y sin puntos; el inválido se oculta igual y se marca', () => {
  const r = L('RUT 12.345.678-5 y también 9876543-2.');
  assert.deepEqual(tipos(r), ['RUT', 'RUT']); assert.equal(r.hallazgos[0].valido, true); assert.equal(r.hallazgos[1].valido, P.rutValido('9876543-2'));
  assert.equal(L('rut 12.345.678-9').sinValidar, 1);
});
t('DNI, NIE y NIF de empresa', () => {
  const r = L('DNI 12345678Z, NIE X1234567L y la sociedad B12345678.');
  assert.deepEqual(tipos(r), ['DNI', 'NIE', 'NIF']);
  assert.equal(r.texto, 'DNI [DNI_1], NIE [NIE_1] y la sociedad [NIF_1].');
});
t('el país limita los identificadores', () => {
  assert.deepEqual(tipos(L('12.345.678-5 y 12345678Z', { ajustes: AJ({ pais: 'CL' }) })), ['RUT']);
  assert.deepEqual(tipos(L('12.345.678-5 y 12345678Z', { ajustes: AJ({ pais: 'ES' }) })), ['DNI']);
});
t('IBAN y tarjeta no se confunden con teléfonos', () => {
  const r = L('Cuenta ES91 2100 0418 4502 0005 1332, tarjeta 4111 1111 1111 1111.');
  assert.deepEqual(tipos(r), ['IBAN', 'TARJETA']);
  assert.equal(r.texto, 'Cuenta [IBAN_1], tarjeta [TARJETA_1].');
});
t('un número de 16 cifras que no pasa Luhn no es tarjeta', () => {
  assert.ok(!tipos(L('Código 4111 1111 1111 1112')).includes('TARJETA'));
});
t('teléfonos de Chile y España, con y sin prefijo', () => {
  assert.equal(L('Llama al +56 9 8765 4321.').texto, 'Llama al [TELEFONO_1].');
  assert.equal(L('Llama al 987654321 o al 2 2345 6789').total, 2);
  assert.equal(L('Mi móvil es 612 34 56 78 y el fijo +34 912 345 678').total, 2);
  assert.equal(L('Tel: (+34) 612345678').total, 1);
});
t('el mismo teléfono con y sin prefijo usa un solo marcador', () => {
  const r = L('Tel +56 9 8765 4321. Repito: 9 8765 4321.');
  assert.equal(r.texto, 'Tel [TELEFONO_1]. Repito: [TELEFONO_1].'); assert.equal(r.mapa.entradas.length, 1);
});
t('montos, fechas y números de pedido no son teléfonos', () => {
  for (const s of ['Total $ 650.000.000', 'Pagó 912.345.678 pesos', 'Total 987654321,50', 'el 24-11-2026', 'pedido 48213', '1.250,90 €', 'año 2026', 'Son $987.654.321']) assert.equal(L(s).total, 0, s);
});
t('direcciones con número y complemento', () => {
  assert.equal(L('Vivo en Av. Los Aromos 1450, depto 32. Gracias').texto, 'Vivo en [DIRECCION_1]. Gracias');
  assert.equal(L('Calle de Alcalá 123, piso 4 en Madrid').texto, '[DIRECCION_1] en Madrid');
  assert.equal(L('Pasaje Las Rosas N° 45').total, 1);
  assert.equal(L('La calle estaba cerrada').total, 0);
});
t('nombres después de un tratamiento o un saludo', () => {
  assert.equal(L('Me atendió el Sr. Tomás Arriagada ayer').texto, 'Me atendió el Sr. [PERSONA_1] ayer');
  assert.equal(L('Estimada María José de la Fuente:').texto, 'Estimada [PERSONA_1]:');
  assert.equal(L('Hola Pedro, ¿cómo estás?').texto, 'Hola [PERSONA_1], ¿cómo estás?');
  assert.equal(L('Hola Buenas tardes').total, 0);
  assert.equal(L('Estimado cliente: gracias').total, 0);
  assert.equal(L('Atentamente,\nCarla Muñoz').texto, 'Atentamente,\n[PERSONA_1]');
});
t('número largo solo si se activa', () => {
  assert.equal(L('Cuenta corriente 00123456789').total, 0);
  const aj = AJ(); aj.tipos.NUMERO = true;
  assert.equal(L('Cuenta corriente 00123456789', { ajustes: aj }).texto, 'Cuenta corriente [NUMERO_1]');
});
t('se puede apagar un tipo', () => {
  const aj = AJ(); aj.tipos.CORREO = false;
  assert.equal(L('a@b.cl y 12.345.678-5', { ajustes: aj }).texto, 'a@b.cl y [RUT_1]');
});

// Lista propia
t('lista propia: sin tildes, sin mayúsculas y sin el último apellido', () => {
  const dic = []; P.agregarTermino(dic, 'Rosario Valdivieso Pinto', 'PERSONA'); P.agregarTermino(dic, 'Ferretería El Roble', 'EMPRESA');
  const r = L('rosario valdivieso compró en FERRETERIA EL ROBLE. Firma: Rosario  Valdivieso Pinto', { diccionario: dic });
  assert.equal(r.texto, '[PERSONA_1] compró en [EMPRESA_1]. Firma: [PERSONA_1]');
  assert.equal(r.mapa.entradas.length, 2);
});
t('lista propia: respeta el límite de palabra', () => {
  const dic = []; P.agregarTermino(dic, 'Ana', 'PERSONA');
  assert.equal(L('Ana vive en Guayana y es anarquista', { diccionario: dic }).texto, '[PERSONA_1] vive en Guayana y es anarquista');
});
t('lista propia: repetidos, cortos y tipos raros', () => {
  const dic = [];
  assert.ok(P.agregarTermino(dic, '  Juan   Pérez ', 'PERSONA').ok); assert.equal(dic[0].termino, 'Juan Pérez');
  assert.ok(!P.agregarTermino(dic, 'JUAN PEREZ', 'PERSONA').ok); assert.ok(!P.agregarTermino(dic, 'ab', 'PERSONA').ok);
  assert.equal(P.agregarTermino(dic, 'Proyecto Cóndor', 'CORREO').termino.tipo, 'DATO');
});
t('la lista gana cuando se cruza con otra detección', () => {
  const dic = []; P.agregarTermino(dic, 'Tomás Arriagada Soto', 'PERSONA');
  const r = L('el Sr. Tomás Arriagada Soto llamó', { diccionario: dic });
  assert.equal(r.total, 1); assert.equal(r.hallazgos[0].origen, 'lista');
});
t('excepciones: lo que el usuario decidió no ocultar', () => {
  const aj = AJ({ excepciones: ['ventas@mitienda.cl'] });
  assert.equal(L('Escribe a ventas@mitienda.cl o a ana@correo.cl', { ajustes: aj }).texto, 'Escribe a ventas@mitienda.cl o a [CORREO_1]');
});
t('importar lista de clientes: encabezados, nombre + apellido y empresa', () => {
  const dic = [];
  const r = P.importarDiccionario('Nombre;Apellidos;Empresa;Email\nAna;Rojas Díaz;Panadería Sol;ana@x.cl\nLuis;Mora;;luis@x.cl\nAna;Rojas Díaz;Panadería Sol;otra@x.cl\n', dic);
  assert.equal(r.agregados, 3); assert.equal(r.repetidos, 2);
  assert.deepEqual(dic.map(d => d.termino + '|' + d.tipo), ['Ana Rojas Díaz|PERSONA', 'Panadería Sol|EMPRESA', 'Luis Mora|PERSONA']);
});
t('importar lista sin encabezado conocido: primera columna, descarta números y correos', () => {
  const dic = [];
  const r = P.importarDiccionario('Carla Muñoz\n12345\ncarla@x.cl\n"Soto, Hnos. Ltda."\n', dic);
  assert.equal(r.agregados, 2); assert.equal(r.descartados, 2); assert.equal(dic[1].termino, 'Soto, Hnos. Ltda.');
});
t('importar exportación de tienda (Shopify: First Name, Last Name, Company)', () => {
  const dic = [];
  P.importarDiccionario('First Name,Last Name,Email,Company\nMarta,Gil,marta@x.es,Gil Asesores SL\n', dic);
  assert.deepEqual(dic.map(d => d.termino), ['Marta Gil', 'Gil Asesores SL']);
});

// Sugerencias
t('sugerencias: posibles nombres que no se ocultaron', () => {
  const r = L('Ayer hablé con Camila Reyes sobre el pedido. Camila Reyes pidió factura. El Banco Central subió la tasa.');
  const s = r.sugerencias.map(x => x.texto);
  assert.ok(s.includes('Camila Reyes')); assert.equal(r.sugerencias.find(x => x.texto === 'Camila Reyes').veces, 2);
  assert.ok(s.includes('Banco Central'));
  assert.equal(r.total, 0);
});
t('sugerencias: no repite lo ya oculto ni lo exceptuado', () => {
  const dic = []; P.agregarTermino(dic, 'Camila Reyes', 'PERSONA');
  assert.deepEqual(L('Hablé con Camila Reyes y con Banco Central', { diccionario: dic, ajustes: AJ({ excepciones: ['Banco Central'] }) }).sugerencias, []);
});

// Marcadores y restauración
t('el mismo dato recibe siempre el mismo marcador; datos distintos, marcadores distintos', () => {
  const r = L('ana@x.cl, luis@x.cl y de nuevo ANA@X.CL');
  assert.equal(r.texto, '[CORREO_1], [CORREO_2] y de nuevo [CORREO_1]');
});
t('la llave se conserva entre limpiezas de la misma sesión', () => {
  const a = L('ana@x.cl'); const b = L('luis@x.cl y ana@x.cl', { mapa: a.mapa });
  assert.equal(b.texto, '[CORREO_2] y [CORREO_1]'); assert.equal(a.mapa.entradas.length, 1);
});
t('ida y vuelta: limpiar y restaurar devuelve el texto original', () => {
  const e = P.ejemplo(); const dic = []; e.diccionario.forEach(d => P.agregarTermino(dic, d.termino, d.tipo));
  const r = L(e.texto, { diccionario: dic });
  for (const dato of ['Rosario', '12.345.678-5', '8765 4321', 'Aromos', 'ES91', '4111', 'Arriagada', 'El Roble', '@']) assert.ok(!r.texto.includes(dato), 'quedó ' + dato);
  assert.ok(r.total >= 9);
  assert.equal(P.restaurar(r.texto, r.mapa).texto, e.texto);
});
t('restaurar tolera lo que cambian los chats', () => {
  const r = L('Sr. Tomás Arriagada, ana@x.cl');
  const resp = 'Estimado [persona_1]: escribimos a \\[CORREO\\_1\\] y a [ Correo 1 ]. Saludos, [PERSONA-1]';
  const x = P.restaurar(resp, r.mapa);
  assert.equal(x.texto, 'Estimado Tomás Arriagada: escribimos a ana@x.cl y a ana@x.cl. Saludos, Tomás Arriagada');
  assert.equal(x.repuestos, 4); assert.deepEqual(x.faltantes, []);
});
t('restaurar avisa de marcadores inventados y de los que no volvieron', () => {
  const r = L('ana@x.cl y luis@x.cl');
  const x = P.restaurar('Escribe a [CORREO_1] y a [PERSONA_7]. Ver nota [1] y [ver anexo].', r.mapa);
  assert.deepEqual(x.desconocidos, ['[PERSONA_7]']); assert.deepEqual(x.faltantes, ['[CORREO_2]']);
  assert.ok(x.texto.includes('[1]') && x.texto.includes('[ver anexo]') && x.texto.includes('[PERSONA_7]'));
});
t('un texto ya limpio no cambia al limpiarlo otra vez', () => {
  const r = L('Sr. Tomás Arriagada, ana@x.cl, 12.345.678-5');
  assert.equal(L(r.texto, { mapa: r.mapa }).texto, r.texto);
});
t('texto vacío o nulo', () => { assert.equal(L('').total, 0); assert.equal(L(null).texto, ''); assert.equal(P.restaurar(null, null).texto, ''); });

t('resumen en singular y plural, con siglas en mayúscula', () => {
  assert.equal(P.resumenConteos({ PERSONA: 3, CORREO: 1, RUT: 1, IBAN: 2, DIRECCION: 2, TELEFONO: 1 }), '3 personas, 1 correo, 2 cuentas (IBAN), 1 RUT, 2 direcciones, 1 teléfono');
  assert.equal(P.resumenConteos({}), '');
});

// Llave
t('llave: exportar e importar', () => {
  const r = L('Sr. Tomás Arriagada, ana@x.cl');
  const x = P.leerLlave(P.exportarLlave(r.mapa, '2026-12-02'));
  assert.ok(x.ok); assert.equal(P.restaurar('[PERSONA_1] / [CORREO_1]', x.mapa).texto, 'Tomás Arriagada / ana@x.cl');
  assert.equal(L('otro@x.cl', { mapa: x.mapa }).texto, '[CORREO_2]');
});
t('llave: archivos ajenos o dañados', () => {
  assert.ok(!P.leerLlave('no es json').ok); assert.ok(!P.leerLlave('{"app":"otra"}').ok);
  const x = P.leerLlave(JSON.stringify({ app: 'antes-de-pegar', llave: 1, entradas: [{ token: '<script>', original: 'x' }, { token: '[RARO_1]', original: 'x' }, { token: '[RUT_3]', original: '1-9' }] }));
  assert.equal(x.mapa.entradas.length, 1); assert.equal(x.mapa.cont.RUT, 3);
});

// Registro
t('registro: guarda cuentas, nunca el contenido', () => {
  const r = L('Sr. Tomás Arriagada, ana@x.cl, luis@x.cl');
  const e = P.entradaRegistro('2026-12-02T16:10', 'ChatGPT', r.conteos, 41);
  assert.deepEqual(e, { fecha: '2026-12-02T16:10', destino: 'ChatGPT', conteos: { PERSONA: 1, CORREO: 2 }, total: 3, caracteres: 41 });
  assert.ok(!JSON.stringify(e).includes('Arriagada'));
  assert.equal(P.entradaRegistro('x', 'Desconocida', {}, 'a').destino, 'Otra herramienta');
});
t('registro: resumen por mes, tipo y destino', () => {
  const reg = [P.entradaRegistro('2026-12-01T10:00', 'ChatGPT', { CORREO: 2 }, 10), P.entradaRegistro('2026-12-02T10:00', 'Claude', { RUT: 1, CORREO: 1 }, 10), P.entradaRegistro('2026-12-02T11:00', 'Claude', {}, 10), P.entradaRegistro('2026-11-30T10:00', 'Gemini', { RUT: 5 }, 10)];
  const s = P.resumenRegistro(reg, '2026-12');
  assert.equal(s.limpiezas, 3); assert.equal(s.datos, 4); assert.equal(s.sinDatos, 1); assert.deepEqual(s.porTipo, { CORREO: 3, RUT: 1 }); assert.deepEqual(s.porDestino, { ChatGPT: 1, Claude: 2 });
  assert.equal(P.resumenRegistro(reg).limpiezas, 4);
});
t('registro: CSV con una columna por tipo', () => {
  const csv = P.exportarRegistroCSV([P.entradaRegistro('2026-12-02T10:00', 'Claude', { RUT: 1, CORREO: 2 }, 80)]);
  const f = P.leerCSV(csv);
  assert.equal(f[0][0], 'fecha'); assert.equal(f[0].length, 4 + P.ORDEN_TIPOS.length);
  assert.equal(f[1][3], '3'); assert.equal(f[1][f[0].indexOf('RUT')], '1'); assert.equal(f[1][f[0].indexOf('Correo')], '2');
});

// CSV
t('CSV: comillas, saltos de línea, separador y fórmulas', () => {
  assert.deepEqual(P.leerCSV('a,b\n"x, y","dice ""hola"""\n\n'), [['a', 'b'], ['x, y', 'dice "hola"']]);
  assert.deepEqual(P.leerCSV('a\tb\r\n1\t2'), [['a', 'b'], ['1', '2']]);
  const csv = P.aCSV([['=1+1', 'a;b']]);
  assert.ok(csv.includes("'=1+1")); assert.ok(csv.includes('"a;b"'));
});
t('lista propia: exportar e importar de vuelta', () => {
  const dic = []; P.agregarTermino(dic, 'Ana Rojas', 'PERSONA'); P.agregarTermino(dic, 'Soto; Hnos.', 'EMPRESA');
  const otro = []; P.importarDiccionario(P.exportarDiccionarioCSV(dic).replace('termino', 'nombre'), otro);
  assert.deepEqual(otro.map(d => d.termino), ['Ana Rojas', 'Soto; Hnos.']);
});

// Política
t('política: usa los datos y deja marcas claras donde faltan', () => {
  const p = Object.assign(P.politicaVacia(), { negocio: 'Taller Norte', responsable: 'Paula', herramientas: 'ChatGPT, Claude', fecha: '2026-12-02', cuentasEmpresa: true });
  const txt = P.politica(p);
  assert.ok(txt.includes('TALLER NORTE')); assert.ok(txt.includes('2 de diciembre de 2026')); assert.ok(txt.includes('- ChatGPT\n- Claude')); assert.ok(txt.includes('cuenta de la empresa'));
  const vacio = P.politica(P.politicaVacia());
  assert.ok(vacio.includes('[nombre del negocio]')); assert.ok(vacio.includes('[fecha]')); assert.ok(vacio.includes('no reemplaza la revisión de un abogado'));
});
t('fecha larga', () => { assert.equal(P.fechaLarga('2027-01-05'), '5 de enero de 2027'); assert.equal(P.fechaLarga('x'), ''); });

// Respaldo
t('respaldo: ida y vuelta', () => {
  const dic = []; P.agregarTermino(dic, 'Ana Rojas', 'PERSONA');
  const aj = AJ({ pais: 'CL', excepciones: ['ventas@x.cl'] }); aj.tipos.NUMERO = true;
  const est = { diccionario: dic, registro: [P.entradaRegistro('2026-12-02T10:00', 'Claude', { RUT: 1 }, 9)], ajustes: aj, politica: Object.assign(P.politicaVacia(), { negocio: 'X' }) };
  const r = P.leerRespaldo(P.respaldo(est, '2026-12-02'));
  assert.ok(r.ok); assert.equal(r.estado.diccionario[0].termino, 'Ana Rojas'); assert.equal(r.estado.ajustes.pais, 'CL'); assert.equal(r.estado.ajustes.tipos.NUMERO, true);
  assert.deepEqual(r.estado.ajustes.excepciones, ['ventas@x.cl']); assert.equal(r.estado.registro[0].total, 1); assert.equal(r.estado.politica.negocio, 'X');
});
t('respaldo: archivos ajenos, dañados o con valores raros', () => {
  assert.ok(!P.leerRespaldo('{').ok); assert.ok(!P.leerRespaldo('{"app":"plazo-abierto","diccionario":[]}').ok);
  const r = P.leerRespaldo(JSON.stringify({ app: 'antes-de-pegar', diccionario: [{ termino: 5 }, { termino: 'Ana Rojas', tipo: 'INVENTADO' }], ajustes: { pais: 'FR', tipos: { CORREO: 'no' } }, registro: [null, { fecha: 1 }] }));
  assert.ok(r.ok); assert.equal(r.estado.diccionario.length, 1); assert.equal(r.estado.diccionario[0].tipo, 'DATO'); assert.equal(r.estado.ajustes.pais, 'AMBOS'); assert.equal(r.estado.ajustes.tipos.CORREO, true); assert.equal(r.estado.registro.length, 0);
});
t('htmlSeguro', () => { assert.equal(P.htmlSeguro('<b a="1">&\'</b>'), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;&lt;/b&gt;'); });

console.log('\n' + n + ' pruebas pasan');
