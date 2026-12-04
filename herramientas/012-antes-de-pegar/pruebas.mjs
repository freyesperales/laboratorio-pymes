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
// Fase 2 · Tablas por columna
t('tabla: encabezados reconocidos (con o sin tildes, en inglés y de tiendas)', () => {
  assert.equal(P.tipoPorEncabezado('Teléfono'), 'TELEFONO'); assert.equal(P.tipoPorEncabezado('E-mail'), 'CORREO'); assert.equal(P.tipoPorEncabezado('RUT'), 'RUT');
  assert.equal(P.tipoPorEncabezado('Billing First Name'), 'PERSONA'); assert.equal(P.tipoPorEncabezado('Razón social'), 'EMPRESA'); assert.equal(P.tipoPorEncabezado('Dirección de despacho'), 'DIRECCION');
  assert.equal(P.tipoPorEncabezado('Monto'), null); assert.equal(P.tipoPorEncabezado(''), null);
});
t('tabla: sugiere el modo de cada columna', () => {
  const a = P.analizarTabla(P.leerCSV(P.ejemploTabla()));
  const m = Object.fromEntries(a.columnas.map(c => [c.nombre, c.modo]));
  assert.deepEqual(m, { Nombre: 'PERSONA', Correo: 'CORREO', 'Teléfono': 'TELEFONO', Comuna: 'DEJAR', Pedido: 'DEJAR', Monto: 'DEJAR', Comentario: 'BUSCAR' });
  assert.equal(a.filas, 3);
});
t('tabla: sin encabezado reconocible decide por el contenido', () => {
  const f = [['x1', 'a@b.cl', '12.345.678-5'], ['x2', 'c@d.cl', '11.111.111-1'], ['x3', 'e@f.es', '6-K']];
  const a = P.analizarTabla(f, { encabezado: false });
  assert.deepEqual(a.columnas.map(c => c.modo), ['DEJAR', 'CORREO', 'RUT']);
  const libre = P.analizarTabla([['nota'], ['Una nota muy larga que no trae datos pero podría nombrar a alguien más adelante']]);
  assert.equal(libre.columnas[0].modo, 'BUSCAR');
});
t('tabla: limpia por columna con una sola llave y repone', () => {
  const f = P.leerCSV(P.ejemploTabla()), a = P.analizarTabla(f);
  const modos = a.columnas.map(c => c.modo); modos[4] = 'QUITAR';
  const r = P.limpiarTabla(f, modos);
  assert.equal(r.filas[0].length, 6); assert.ok(!r.filas[0].includes('Pedido'));
  assert.equal(r.filas[1][0], '[PERSONA_1]'); assert.equal(r.filas[1][1], '[CORREO_1]'); assert.equal(r.filas[1][3], 'Ñuñoa');
  assert.ok(r.filas[1][5].includes('Sr. [PERSONA_2]')); assert.ok(r.filas[3][5].includes('[NIF_1]'));
  const csv = P.aCSV(r.filas);
  assert.ok(!/Rosario|oyarzun|612 345|B12345674|Arriagada/.test(csv));
  assert.equal(r.total, 11); assert.deepEqual(r.conteos, { PERSONA: 4, CORREO: 3, TELEFONO: 3, NIF: 1 });
  const back = P.restaurar(csv, r.mapa);
  assert.ok(back.texto.includes('Rosario Valdivieso Pinto;rosario.valdivieso@correo-ejemplo.cl;+56 9 8765 4321'));
  assert.equal(back.desconocidos.length, 0);
});
t('tabla: el mismo dato repetido usa el mismo marcador y los de tu lista conservan su marcador', () => {
  const dic = []; P.agregarTermino(dic, 'Ana Rojas', 'PERSONA');
  const f = [['Cliente', 'Nota'], ['Ana Rojas', 'Llamar a Ana Rojas'], ['ana rojas', 'ok'], ['Pedro Soto', '']];
  const r = P.limpiarTabla(f, ['PERSONA', 'BUSCAR'], { diccionario: dic });
  assert.equal(r.filas[1][0], '[PERSONA_1]'); assert.equal(r.filas[1][1], 'Llamar a [PERSONA_1]'); assert.equal(r.filas[2][0], '[PERSONA_1]');
  assert.equal(r.filas[3][0], '[PERSONA_2]'); assert.equal(r.filas[3][1], '');
});
t('tabla: modos inválidos se tratan como DEJAR y filas cortas no fallan', () => {
  const r = P.limpiarTabla([['a', 'b'], ['1'], ['2', 'x@y.cl', 'extra']], ['HACKEO', 'CORREO']);
  assert.deepEqual(r.filas[1], ['1', '', '']); assert.deepEqual(r.filas[2], ['2', '[CORREO_1]', 'extra']);
});
t('tabla: continúa la llave de la sesión', () => {
  const prev = L('Escribir a a@b.cl').mapa;
  const r = P.limpiarTabla([['correo'], ['z@z.cl'], ['a@b.cl']], ['CORREO'], { mapa: prev });
  assert.equal(r.filas[1][0], '[CORREO_2]'); assert.equal(r.filas[2][0], '[CORREO_1]');
});
t('texto de PDF y Word: orden y fragmentos', () => {
  assert.equal(P.ordenarTextoExtraido('Hola  \r\n\r\n\r\n\r\nmun-\ndo final \n'), 'Hola\n\nmundo final');
  const items = [{ str: 'Estimada', transform: [1, 0, 0, 1, 0, 700] }, { str: 'Sra. Rojas', transform: [1, 0, 0, 1, 60, 700] }, { str: 'RUT 12.345.678-5', transform: [1, 0, 0, 1, 0, 680] }, { foo: 1 }];
  assert.equal(P.unirFragmentosPdf(items), 'Estimada Sra. Rojas\nRUT 12.345.678-5');
  assert.equal(P.unirFragmentosPdf([{ str: 'a', hasEOL: true }, { str: 'b' }]), 'a\nb');
});

t('saludo seguido de tratamiento: oculta el nombre, no el tratamiento (error hallado en la prueba con Word, 04-12)', () => {
  assert.equal(L('Estimada Sra. Lucía Fernández: hola').texto, 'Estimada Sra. [PERSONA_1]: hola');
  assert.equal(L('Estimado Señor Juan Pérez').texto, 'Estimado Señor [PERSONA_1]');
  assert.equal(L('Estimada Dra. Ana Díaz y Hola Paula Rojas').texto, 'Estimada Dra. [PERSONA_1] y Hola [PERSONA_2]');
  assert.equal(L('Hola Señora, gracias').total, 0);
});

// Fase 2 · Detector opcional de nombres
t('detector: une las piezas del modelo en palabras', () => {
  const tk = [['B-GIVEN_NAME', 'cam'], ['B-GIVEN_NAME', '##ila'], ['O', 'de'], ['B-SURNAME', 'mu'], ['B-SURNAME', '##no'], ['B-SURNAME', '##z'], ['B-EMAIL', 'x'], ['B-GIVEN_NAME', 'a']].map(([entity, word]) => ({ entity, word }));
  assert.deepEqual(P.palabrasNer(tk), ['camila', 'munoz']);
  assert.deepEqual(P.palabrasNer(null), []);
});
t('detector: ubica los nombres en el texto con tildes y mayúsculas', () => {
  const t = 'Quedamos con Rodrigo en Ñuñoa. Juan Carlos Muñoz pidió la devolución; rodrigo no vino.';
  const u = P.ubicarNombres(t, ['rodrigo', 'juan', 'carlos', 'munoz', 'rodrigo']);
  assert.deepEqual(u.map(x => x.texto), ['Rodrigo', 'Juan Carlos Muñoz']);
  assert.equal(t.slice(u[1].ini, u[1].fin), 'Juan Carlos Muñoz');
  assert.deepEqual(P.ubicarNombres('María de la Fuente llamó', ['maria', 'fuente']).map(x => x.texto), ['María de la Fuente']);
});
t('detector: solo suma sugerencias nuevas', () => {
  const dic = []; P.agregarTermino(dic, 'Ana Rojas', 'PERSONA');
  const t = 'Necesito responder a Antonia y a Ana Rojas. Escribe Estimado Sr. Pedro Soto.';
  const r = L(t, { diccionario: dic, ajustes: AJ({ excepciones: ['Paula'] }) });
  const n = P.sumarSugerenciasNer(r, t, P.ubicarNombres(t, ['antonia', 'ana', 'rojas', 'pedro', 'soto']), dic, AJ({ excepciones: ['Paula'] }));
  assert.equal(n, 1); assert.equal(r.sugerencias.at(-1).texto, 'Antonia'); assert.equal(r.sugerencias.at(-1).origen, 'modelo');
  assert.equal(P.sumarSugerenciasNer(r, t, P.ubicarNombres(t, ['antonia']), dic, AJ()), 0);
});
t('detector: viene apagado y su ajuste va en el respaldo', () => {
  assert.equal(P.ajustesVacios().ner, false);
  const aj = AJ(); aj.ner = true;
  assert.equal(P.leerRespaldo(P.respaldo({ diccionario: [], registro: [], ajustes: aj }, '2026-12-04')).estado.ajustes.ner, true);
  assert.equal(P.leerRespaldo(JSON.stringify({ app: 'antes-de-pegar', diccionario: [], ajustes: { ner: 'si' } })).estado.ajustes.ner, false);
});

// Fase 2 · Equipo
t('equipo: valores sanos por defecto y saneo', () => {
  const h = P.herramientaIA({ nombre: '  ChatGPT ', plan: 'RARO', entrena: 5, datos: 'x', revisada: '2026-13' });
  assert.equal(h.nombre, 'ChatGPT'); assert.equal(h.plan, 'NOSE'); assert.equal(h.entrena, 'NOSE'); assert.equal(h.datos, 'LIMPIOS'); assert.equal(h.revisada, ''); assert.equal(h.autorizada, true);
  const f = P.formacion({ fecha: '2026-11-20', tema: 'IA', horas: '1.25', asistentes: ['a', 3] });
  assert.equal(f.horas, 1.3); assert.deepEqual(f.asistentes, ['a']);
});
t('equipo: riesgo por herramienta', () => {
  const R = x => P.riesgoHerramienta(P.herramientaIA(Object.assign({ nombre: 'X' }, x))).nivel;
  assert.equal(R({ autorizada: false, plan: 'EMPRESA', entrena: 'NO', datos: 'NINGUNO' }), 'alto');
  assert.equal(R({ datos: 'TODO', entrena: 'SI' }), 'alto'); assert.equal(R({ datos: 'TODO', entrena: 'NOSE' }), 'alto');
  assert.equal(R({ datos: 'TODO', entrena: 'NO' }), 'medio'); assert.equal(R({ plan: 'GRATIS', entrena: 'NOSE', datos: 'LIMPIOS' }), 'medio');
  assert.equal(R({ plan: 'EMPRESA', entrena: 'NO', datos: 'INTERNOS' }), 'bajo'); assert.equal(R({ plan: 'PAGO', entrena: 'NO', datos: 'LIMPIOS' }), 'bajo');
});
t('equipo: pendientes ordenados por nivel y por antigüedad', () => {
  const e = P.ejemploEquipo(), p = P.pendientesEquipo(e, '2026-12-04');
  assert.equal(p[0].nivel, 'alto'); assert.ok(p.some(x => /Luis.*no tiene formación/.test(x.texto)));
  assert.ok(!p.some(x => /Ana.*formación/.test(x.texto)));
  assert.ok(P.pendientesEquipo(e, '2028-01-01').some(x => /Ana.*más de un año/.test(x.texto)));
  assert.ok(P.pendientesEquipo(e, '2028-01-01').some(x => /Gemini.*más de un año/.test(x.texto)));
  assert.equal(P.pendientesEquipo(P.equipoVacio(), '2026-12-04').length, 2);
});
t('equipo: CSV de herramientas y de formación', () => {
  const e = P.ejemploEquipo();
  const h = P.exportarHerramientasCSV(e); assert.ok(h.includes('ChatGPT;Responder correos y reclamos;Ana (ventas);Gratis o personal;No sé;Solo textos limpiados (con marcadores);Sí;;medio'));
  const f = P.exportarFormacionCSV(e); assert.equal(f.trim().split('\r\n').length, 3); assert.ok(f.includes('2026-11-20;Qué no se pega'));
});
t('equipo: importar herramientas desde CSV sin duplicar', () => {
  const e = P.equipoVacio();
  let r = P.importarHerramientas('Herramienta;Uso;Responsable\nChatGPT;Correos;Ana\nCopilot;Planillas;\n', e);
  assert.equal(r.agregadas, 2); assert.equal(e.herramientas[0].uso, 'Correos');
  r = P.importarHerramientas('chatgpt\nNotion AI\n', e); assert.equal(r.agregadas, 1); assert.equal(r.repetidas, 1);
});
t('equipo: va en el respaldo y descarta asistentes que no existen', () => {
  const e = P.ejemploEquipo(); e.formaciones[0].asistentes.push('fantasma');
  const r = P.leerRespaldo(P.respaldo({ diccionario: [], registro: [], equipo: e }, '2026-12-04'));
  assert.ok(r.ok); assert.equal(r.estado.equipo.herramientas.length, 3); assert.equal(r.estado.equipo.personas.length, 3); assert.equal(r.estado.equipo.formaciones[0].asistentes.length, 2);
  const viejo = P.leerRespaldo(JSON.stringify({ app: 'antes-de-pegar', version: 1, diccionario: [] }));
  assert.ok(viejo.ok); assert.deepEqual(viejo.estado.equipo, P.equipoVacio());
});
t('informe mensual: cuentas del mes, sin datos de clientes y escapado', () => {
  const e = P.ejemploEquipo(); e.herramientas[0].nombre = 'Chat <script>';
  const reg = [P.entradaRegistro('2026-11-03T10:00', 'Claude', { RUT: 2, PERSONA: 1 }, 100), P.entradaRegistro('2026-11-09T10:00', 'ChatGPT', { CORREO: 1 }, 50), P.entradaRegistro('2026-10-30T10:00', 'Claude', { RUT: 9 }, 50)];
  const est = { registro: reg, equipo: e, politica: { negocio: 'Taller Norte' } };
  const d = P.datosInforme(est, '2026-11', '2026-12-04');
  assert.equal(d.uso.limpiezas, 2); assert.equal(d.uso.datos, 4); assert.equal(d.formadas, 2); assert.equal(d.personas, 3); assert.equal(d.horasMes, 3); assert.equal(d.riesgos.alto, 1);
  const html = P.informeHTML(est, '2026-11', '2026-12-04');
  assert.ok(html.includes('noviembre de 2026')); assert.ok(html.includes('Taller Norte')); assert.ok(html.includes('<b>2</b> textos limpiados'));
  assert.ok(!html.includes('<script>')); assert.ok(html.includes('Chat &lt;script&gt;'));
  assert.ok(html.includes('No certifica el cumplimiento'));
  assert.ok(P.informeHTML({ registro: [], politica: {} }, '2026-12', '2026-12-04').includes('<b>0</b> textos limpiados'));
});
t('htmlSeguro', () => { assert.equal(P.htmlSeguro('<b a="1">&\'</b>'), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;&lt;/b&gt;'); });

console.log('\n' + n + ' pruebas pasan');
