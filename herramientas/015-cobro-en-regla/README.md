# Cobro en Regla

Anota tus facturas impagas: te dice cuánto te deben de verdad, con el interés y la compensación que fija la ley en Chile o España, a quién cobrar hoy y qué mensaje enviar en cada etapa.

**Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/015-cobro-en-regla/

![Tablero de Cobro en Regla con el ejemplo de España](captura.png)

## Ejemplo

Una factura de **10.000 €** que venció el 31 de julio de 2026 y sigue impaga al 30 de septiembre:

| Concepto | Monto |
|---|---|
| Saldo pendiente | 10.000,00 € |
| Interés de demora: 61 días al 10,40 % (BOE, segundo semestre de 2026) | 173,81 € |
| Costes de cobro (Ley 3/2004, art. 8) | 40,00 € |
| **Total que te reconoce la ley** | **10.213,81 €** |

En Chile, una factura de **$1.190.000** con 60 días de atraso y una tasa de interés corriente del 20 % anual suma $39.667 de interés y $11.900 de comisión fija (1 %).

![Detalle de una factura con la propuesta de negociación previa](captura-detalle.png)

**Fase 2:** el estado de cuenta de un cliente listo para imprimir o guardar en PDF, y todos los mensajes de cobro del día agrupados por cliente.

![Estado de cuenta imprimible](captura-estado-de-cuenta.png)

## Qué tendencia resuelve

- **El plazo legal es de 30 días y la mora es automática.** En España, la Ley 3/2004 manda pagar el interés «automáticamente por el mero incumplimiento» y suma 40 € fijos por costes de cobro ([texto consolidado en el BOE](https://www.boe.es/buscar/pdf/2004/BOE-A-2004-21830-consolidado.pdf)). En Chile, la Ley 19.983 (texto de la Ley 21.131) agrega el interés corriente desde el primer día de mora y una comisión fija del 1 % ([texto citado por la CNC](https://cnc.cl/wp-content/uploads/2019/06/Novedades-Tributarias-09.pdf)).
- **La tasa cambia cada semestre:** 10,15 % y 10,40 % en 2026 ([BOE-A-2025-27201](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-27201), [BOE-A-2026-14327](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-14327)). Calcularla a mano con abonos y cambios de semestre es lo que hace que casi nadie la cobre.
- **En Chile, el cliente tiene 8 días corridos desde que recibe la factura para reclamarla**; si no lo hace, queda irrevocablemente aceptada ([Ley 19.983, art. 3, texto en el SII](https://www.sii.cl/factura_electronica/ley19983.pdf)). Cobro en Regla avisa qué facturas siguen en ese plazo.
- **En España, antes de demandar hay que intentar negociar** y guardar la prueba; si el deudor no responde en 30 días naturales, el intento termina sin acuerdo ([Ley Orgánica 1/2025](https://www.boe.es/buscar/act.php?id=BOE-A-2025-76)).

La investigación completa, con 32 fuentes en la fase 1 y 12 más en la fase 2, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Abre la demo y, en **Tu negocio y tasas**, elige tu país y escribe tu nombre y tus datos de pago.
2. Agrega tus facturas en **Nueva factura** o súbelas en **Importar**: el **Registro de Compras y Ventas del SII** (Chile), el **libro de facturas expedidas** con el diseño de la AEAT (España) o cualquier planilla CSV.
3. Mira **Hoy**: lo que tienes por cobrar, lo vencido por antigüedad, el interés que la ley te reconoce y la lista de qué hacer hoy.
4. Abre una factura: ve el desglose del interés tramo por tramo, elige el mensaje (recordatorio, aviso, requerimiento con intereses, propuesta de negociación, plan de pago), cópialo o ábrelo en WhatsApp. Queda anotado en el historial.
5. Anota los pagos parciales: el interés se recalcula desde el día siguiente a cada abono.
6. En **Cobrar en lote**, revisa todos los mensajes del día de una vez: si un cliente tiene varias facturas en la misma etapa, van en un solo mensaje.
7. En **Clientes**, abre el **estado de cuenta** de cada uno; en la ficha de una factura, la **liquidación de intereses** tramo por tramo. Los dos se imprimen o se guardan en PDF.
8. Descarga los vencimientos a tu calendario (.ics), la planilla (CSV) o un respaldo (JSON).

¿Quieres verla funcionando sin cargar nada? Presiona **Probar con un ejemplo**.

## Cómo instalarla en tu web o tu equipo

- **En el equipo:** descarga la carpeta `herramientas/015-cobro-en-regla/` del repositorio y abre `index.html`. Funciona sin conexión.
- **Como app:** en Chrome o Edge, abre la demo y elige «Instalar». Queda disponible sin internet.
- **En tu web:** `<iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/015-cobro-en-regla/" style="width:100%;height:900px;border:0" title="Cobro en Regla"></iframe>`

## A quién le sirve

Pymes, autónomos y profesionales que venden a otras empresas en Chile o España y tienen facturas que se pagan tarde: imprentas, talleres, agencias, distribuidoras, consultoras, proveedores de servicios.

## En qué se diferencia

- Calcula con **las reglas de cada país** y las **tasas oficiales con su fuente**, en tramos por semestre y por abono.
- No es solo una calculadora: lleva el **historial de gestiones**, propone **el siguiente paso** y escribe el mensaje de cada etapa.
- Incluye la **propuesta de negociación previa** que exige España antes de demandar, con el plazo de 30 días.
- **Gratis, en español, sin registro** y **sin subir tus facturas ni los datos de tus clientes** a ningún servidor.

## Fases

- [x] **Fase 1 (16-12-2026):** facturas, plazos legales, interés y compensación por país, tablero, escalera de cobro con mensajes, pagos parciales, clientes, importación CSV, exportación CSV, calendario y respaldo, funcionamiento sin conexión.
- [x] **Fase 2 (18-12-2026):** estado de cuenta imprimible por cliente, liquidación de intereses imprimible, importación del Registro de Compras y Ventas del SII (con recepción, reclamos y notas de crédito) y del libro de facturas expedidas de la AEAT, cobro en lote con mensajes agrupados por cliente y aviso del plazo de 8 días para reclamar en Chile.

## Limitaciones honestas

- **No es asesoría legal.** Antes de una demanda, revisa tu caso con un abogado o tu gestoría.
- En Chile no se precarga la tasa de interés corriente: hay que copiarla del sitio de la CMF con su período (no se pudo verificar la vigente en una fuente oficial).
- Base de cálculo: 360 días en Chile (convención elegida, la ley no la fija en el texto citado) y 365 en España.
- La tasa española del primer semestre de 2027 se publica a fines de diciembre: hay que agregarla cuando salga.
- Las columnas del registro del SII se tomaron de una librería abierta que procesa descargas reales, porque el SII no publica el diseño del CSV. Si el SII lo cambia, el archivo caerá en el lector genérico. El registro no trae los pagos: hay que marcar como pagadas las facturas ya cobradas.
- No se encontró un formato público de exportación de Holded, Quipu o Sage: para España se usa el diseño normalizado de la AEAT y la planilla genérica.
- Las ventas a consumidores finales no se rigen por estas leyes.
- Los datos viven en el navegador: si borras sus datos, se pierden. Descarga respaldos.

## Licencia

MIT. Úsala, cópiala y adáptala.

---
Plataforma 015 del Laboratorio Pymes · [LAURA](https://laura.lat) · [farp.dev](https://farp.dev)
