# Antes de Pegar

Pega el correo de tu cliente, copia la versión sin sus datos, pregúntale a la IA y repón los datos en la respuesta.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/012-antes-de-pegar/

Cambia nombres, RUT, DNI, NIE, correos, teléfonos, direcciones, cuentas y tarjetas por marcadores como `[PERSONA_1]` antes de que lleves un texto a ChatGPT, Claude, Gemini o Copilot. Cuando vuelves con la respuesta, pone cada dato en su lugar.

También limpia **planillas columna por columna** (CSV, Excel, OpenDocument), saca el texto de **PDF y Word**, tiene un **detector opcional de nombres** con un modelo que corre en tu navegador, y lleva el **inventario de herramientas de IA** de tu equipo, el **registro de formación** y un **informe mensual** para imprimir.

Gratis, en español y sin registro ni instalación. Para **Chile** y **España**. El texto **no sale de tu navegador**.

![Antes de Pegar: a la izquierda el texto original, a la derecha el texto con marcadores](captura.png)

![Planilla limpiada por columna: nombres, correos y teléfonos cambiados por marcadores, comuna y montos intactos](captura-archivos.png)

## Ejemplo

Entrada:

```
Hola, soy Rosario Valdivieso, RUT 12.345.678-5. Me atendió el Sr. Tomás Arriagada
y quedó de llamarme al +56 9 8765 4321. Mi dirección es Av. Los Aromos 1450, depto 32.
```

Texto limpio, listo para pegar en el chat:

```
Hola, soy [PERSONA_1], RUT [RUT_1]. Me atendió el Sr. [PERSONA_2]
y quedó de llamarme al [TELEFONO_1]. Mi dirección es [DIRECCION_1].
```

La IA responde «Estimada [PERSONA_1]: te llamaremos al [TELEFONO_1]…» y Antes de Pegar devuelve «Estimada Rosario Valdivieso: te llamaremos al +56 9 8765 4321…». Los datos del ejemplo son inventados.

## Qué tendencia resuelve

- La **privacidad y la seguridad** son la barrera más citada por las pymes españolas para usar IA: 39,1 % en un estudio con 611 directivos ([RRHH Digital, 03-06-2026](https://www.rrhhdigital.com/secciones/tecnologia-e-innovacion/796997/la-ia-impulsa-a-las-pymes-el-90-ya-registra-mejoras-en-productividad/)).
- Los proveedores declaran que, en sus planes para personas, las conversaciones pueden usarse para mejorar sus modelos según cómo esté configurada la cuenta ([OpenAI](https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance), [Google](https://support.google.com/gemini/answer/13594961?hl=en)).
- Lo que existe para ocultar datos antes de pegar está en inglés, suele pedir una extensión y no reconoce RUT, DNI ni NIE ([seis herramientas revisadas](INVESTIGACION.md#lo-que-ya-existe)). Presidio, de Microsoft, reconoce NIF y NIE pero no el RUT, y corre en Python, no en el navegador ([entidades de Presidio](https://presidio.dataprivacystack.org/supported_entities/)).
- En la Unión Europea, el artículo 4 del Reglamento de IA, con la redacción del [Reglamento (UE) 2026/1744](https://www.boe.es/doue/2026/1744/L00001-00041.pdf) (DOUE del 24-07-2026), pide a quienes usan sistemas de IA «adoptar medidas para apoyar la promoción de la alfabetización en materia de IA» de su personal, sin exigir un nivel específico. La vista **Equipo e IA** sirve para registrar esas medidas.

Toda la investigación, con fuentes y fechas, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Abre la demo. En **Limpiar**, pega tu texto junto con la instrucción para la IA y toca **Limpiar texto**.
2. Lee el texto limpio. Si quedó un nombre, la sección de sugerencias lo muestra: un clic lo oculta y lo recuerda para siempre.
3. Elige la herramienta de destino y toca **Copiar texto limpio**. Pégalo en el chat de IA.
4. Copia la respuesta del chat, ve a **Reponer**, pégala y toca **Reponer datos**. Si la IA inventó un marcador, te avisa.
5. En **Mis nombres**, carga tu lista de clientes (CSV de tu planilla, tu tienda o tu sistema): esos nombres se ocultarán siempre, con o sin tildes y aunque falte el segundo apellido.
6. En **Archivos**, sube una planilla: Antes de Pegar propone qué hacer con cada columna (ocultarla entera, buscar datos dentro, dejarla o quitarla). Ajusta, toca **Limpiar planilla** y copia o descarga el CSV o el Excel limpio. Si la IA te devuelve una planilla con marcadores, súbela abajo y descarga la versión con los datos reales.
7. También en **Archivos**, sube un PDF o un Word: se extrae el texto y lo llevas a **Limpiar** con un clic.
8. En **Equipo e IA**, anota las herramientas de IA que usa tu equipo, qué datos se les pueden dar y quién recibió formación. La lista de pendientes te dice qué falta ordenar.
9. En **Registro e informe** ves cuántos datos personales no llegaron a un chat este mes y obtienes el **informe mensual** para imprimir o guardar en PDF. En **Política de uso** obtienes una hoja para tu equipo, con las herramientas autorizadas del inventario.
10. Si quieres, activa el **detector de nombres con IA local** en «Qué datos se ocultan»: descarga una vez un modelo de 15 MB y sugiere nombres sueltos que las reglas no ven.

## Qué reconoce

| Dato | Cómo |
|---|---|
| RUT (Chile) | Forma y dígito verificador (módulo 11) |
| DNI y NIE (España) | Forma y letra de control ([regla del Ministerio del Interior](https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/tramites-y-gestiones/dni/calculo-del-digito-de-control-del-nif-nie/)) |
| NIF de empresa (España) | Forma |
| IBAN | Forma y módulo 97 |
| Tarjetas | 13 a 19 cifras que pasan el algoritmo de Luhn |
| Correos, teléfonos de Chile y España, direcciones con número | Forma |
| Nombres | Después de «Sr.», «Sra.», «Estimada», «Hola», «Atentamente»… y todos los de tu lista |
| Número largo (opcional) | 7 cifras o más; sirve para cuentas bancarias chilenas |
| Columnas de una planilla | Por el nombre de la columna (Nombre, Email, Teléfono, RUT, Dirección, Billing First Name…) y por una muestra de hasta 300 filas |
| Nombres sueltos (opcional) | Modelo [rampart](https://huggingface.co/nationaldesignstudio/rampart) en el navegador; solo sugiere |

## Cómo instalarla en tu web o tu equipo

- **Usarla tal cual:** abre la demo. Después de la primera visita funciona sin conexión.
- **Descargarla:** baja la carpeta `herramientas/012-antes-de-pegar/` y abre `index.html`. No necesita servidor ni compilación.
- **Incrustarla en una intranet:** `<iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/012-antes-de-pegar/" width="100%" height="1400" title="Antes de Pegar"></iframe>`

## A quién le sirve

A quien atiende clientes, cobra, vende o administra en una empresa chica y usa un chat de IA para redactar respuestas, resumir conversaciones o revisar contratos.

## En qué se diferencia

- Está en español y conoce los identificadores de Chile y España, con su dígito de control.
- Resuelve los nombres con tu propia lista de clientes, sin descargar un modelo. El modelo es opcional y solo sugiere.
- Limpia planillas por columna y las repone al volver, con la misma llave que los textos.
- Une en una sola herramienta lo que suele estar separado: limpiar datos, inventario de herramientas de IA, registro de formación e informe mensual.
- Repone los datos aunque el chat cambie el marcador (`[persona_1]`, `[PERSONA 1]`, `\[PERSONA\_1\]`).
- No se instala, no pide cuenta y no envía nada: no hay servidor.

## Fases

- [x] **Fase 1 (02-12-2026):** limpiar, reponer, lista de nombres con carga de CSV, sugerencias, registro de uso, política, respaldo y uso sin conexión.
- [x] **Fase 2 (04-12-2026):** limpiar planillas por columna (CSV, Excel y OpenDocument) y reponerlas, texto de PDF y Word, detector opcional de nombres con un modelo local, inventario de herramientas de IA con riesgo y pendientes, registro de formación e informe mensual imprimible.

## Limitaciones honestas

- **Reduce el riesgo, no lo elimina.** Un nombre que no está en tu lista ni sigue a un saludo no se oculta solo: aparece como sugerencia y decides tú. Lee siempre el texto limpio.
- No entiende el contexto: «la dueña de la panadería de la esquina» identifica a alguien y no se detecta.
- Las cuentas bancarias chilenas no tienen una forma fija: se ocultan solo con «Número largo» activado.
- La comprobación del NIF de empresa es solo de forma.
- La llave se borra al cerrar la pestaña. Si quieres reponer más tarde, descárgala y cuídala como los datos originales.
- No es asesoría legal ni garantiza el cumplimiento de ninguna norma de protección de datos.
- **PDF escaneados:** si el PDF es una imagen, no hay texto que leer. Antes de Pegar no hace reconocimiento de texto (OCR).
- Del PDF y del Word se toma solo el texto: no se devuelve un PDF o un Word limpio, sino el texto limpio.
- Las fórmulas de una planilla se leen como su valor, y el Excel limpio sale sin formato.
- La primera vez que lees un PDF o un Word se descarga el lector desde jsDelivr (con su huella comprobada). El lector de Excel viene incluido. Tu archivo nunca se sube.
- **El detector de nombres es experimental.** En nuestra prueba con 12 frases de pymes (nombres inventados) encontró completos 8 de 11 nombres, 2 a medias y 1 no, sin falsos positivos. La primera carga tardó unos dos minutos en un navegador sin aceleración; después queda guardado. Solo sugiere: nunca oculta por su cuenta.
- El riesgo de cada herramienta de IA es un criterio propio y simple (plan, si entrena con lo escrito, qué datos se permiten). Revisa las condiciones de cada proveedor.
- El informe mensual ordena información interna: no certifica el cumplimiento de ninguna norma.
- Probada con 67 pruebas de lógica, 31 de interfaz y 9 comprobaciones en Chromium con archivos Excel, PDF y Word reales (`node pruebas.mjs`, `node pruebas-interfaz.cjs` y `python pruebas-navegador.py`, que pide Playwright para Python).

## Créditos

- Lector de Excel: [SheetJS](https://sheetjs.com) 0.20.3 (Apache 2.0), copiado en `vendor/` desde su CDN oficial, porque jsDelivr y cdnjs solo tienen la 0.18.5, con fallas de seguridad conocidas.
- Lector de PDF: [pdf.js](https://github.com/mozilla/pdf.js) 6.5.438 (Apache 2.0). Lector de Word: [mammoth](https://github.com/mwilliamson/mammoth.js) 1.13.0 (BSD-2). Ambos desde jsDelivr con huella SRI.
- Detector de nombres: [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 (Apache 2.0) con el modelo [rampart](https://huggingface.co/nationaldesignstudio/rampart) de National Design Studio (CC BY 4.0).

## Licencia

MIT. Úsala, cópiala y adáptala.

---

Plataforma 012 del [Laboratorio Pymes](https://freyesperales.github.io/laboratorio-pymes/) de [LAURA](https://laura.lat) · [farp.dev](https://farp.dev) · ¿Quieres ordenar el uso de IA en tu empresa? [Escríbenos](https://wa.me/56999968482).
