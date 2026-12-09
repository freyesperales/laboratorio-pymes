# Foto a Medida

Sube el archivo de productos de tu tienda y te dice qué fotos dejará de mostrar Google desde el 31-01-2027 por medir menos de 500 × 500 px, qué fichas tienen el código de barras, el título o el precio mal, y te entrega las fotos a la medida y el archivo complementario para corregir todo en Merchant Center, sin subir nada a ningún lado.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/013-foto-a-medida/

Lee la exportación de productos de **Shopify** o **WooCommerce**, el feed de **Google Merchant Center** o tu propia planilla, mide cada foto principal, adicional y de variante, y te entrega un informe por producto: cuáles **se quedarían sin foto principal**, cuáles **pasan justo** y cuáles **no abren**. Revisa además la dirección de cada foto (espacios, tildes, http, formato) y si el producto ocupa **entre el 75 % y el 90 %** de la imagen, como pide Google.

Después arrastras tus fotos y las descargas **en un ZIP**, a 500, 1000, 1500 o 2000 px, con la opción de **encuadrar** el producto en un cuadrado completado con el color del fondo de tu foto.

Además revisa **el resto de cada ficha**, una por variante como las cuenta Merchant Center: el **GTIN** (largo, dígito de control, rangos de uso interno y de cupones, notación científica de Excel, ISBN-10, UPC-E y ceros perdidos), el **título** (150 caracteres, mayúsculas, texto promocional, símbolos), la **descripción** (5.000 caracteres, enlaces, promociones), el **precio** y el precio de oferta, la **disponibilidad**, la **condición**, la **marca** y el **MPN**. Al final arma el **archivo complementario** (.tsv) para Merchant Center con las direcciones de las fotos nuevas y los datos corregidos.

Gratis, en español y sin registro ni instalación. Tu catálogo y tus fotos **no salen de tu navegador**.

![Informe de Foto a Medida: tres productos sin foto principal visible, con el motivo y qué hacer en cada uno](captura.png)

![Fotos arregladas: cada una con su medida, su encuadre, el producto al que pertenece y el archivo listo para descargar](captura-arreglar.png)

![Fichas: cinco que Google puede rechazar por el código de barras, el precio o texto promocional, cada problema con el enlace a la regla de Google](captura-fichas.png)

## Ejemplo

Entrada (exportación de Shopify):

```
URL handle,Title,Product image URL,Image position
mermelada-frambuesa,Mermelada de frambuesa 250 g,https://mitienda.cl/fotos/mermelada.png,1
jabon-avena,Jabón de avena y miel,https://mitienda.cl/fotos/jabon chico.png,1
llavero-cuero,Llavero de cuero,,
```

Salida:

| Producto | Situación | Por qué | Qué hacer |
|---|---|---|---|
| Llavero de cuero | Sin foto principal | No tiene foto en el archivo | Agregar una foto principal |
| Mermelada de frambuesa 250 g | Foto principal se ocultará | 300 × 400 px | Es muy chica: agrandarla se notará borrosa; mejor volver a sacarla |
| Jabón de avena y miel | Foto principal se ocultará | 480 × 480 px, y la dirección tiene espacios | Subir una de al menos 500 × 500 o agrandarla con Foto a Medida |

Y en las fichas (fase 2), con columnas de venta de la misma exportación:

```
URL handle,Title,SKU,Barcodes,Price,Compare-at price,Inventory quantity,Continue selling when out of stock
taza-ceramica-azul,Taza de cerámica azul,TAZ-AZ,7801234567895,8990,,12,deny
polera-algodon,POLERA ALGODÓN ORGÁNICO OFERTA 2X1,POL-M,gtin:7809876543214,12990,15990,4,deny
vela-soja,Vela de soja con lavanda,VEL-LAV,2001234567893,6490,,0,continue
```

| Ficha | Qué encuentra |
|---|---|
| Taza (TAZ-AZ) | ✕ El dígito de control del GTIN no cuadra: el código está mal copiado |
| Polera (POL-M) | ⚠ Título en mayúsculas y con texto promocional; va con `price` 15990 CLP y `sale_price` 12990 CLP, porque el precio de comparación es el normal |
| Vela (VEL-LAV) | ✕ El GTIN empieza con 2: es de uso interno y Google no lo acepta. Sin stock pero sigue vendiéndose: queda `in_stock` |

Archivo complementario que descarga (separado por tabuladores):

```
id        image_link                                additional_image_link  gtin           condition
MER-250   https://mitienda.cl/fotos/mermelada.jpg                          7805550001117
POL-M     https://mitienda.cl/fotos/polera.jpg      https://mitienda.cl/fotos/polera-espalda.jpg  7809876543214  new
```

El ejemplo de la demo es una tienda inventada con 7 productos, 8 variantes y 10 fotos alojadas junto a la herramienta.

## Qué tendencia resuelve

- **Exigencia oficial con fecha:** desde el 31-01-2027, la foto principal y las adicionales deben medir al menos 500 × 500 px en todas las categorías ([Google Merchant Center](https://support.google.com/merchants/answer/16989427?hl=es)). Las adicionales que no cumplan no se mostrarán ([ayuda de `additional_image_link`](https://support.google.com/merchants/answer/6324370?hl=es)).
- **Lo que pide Google además del tamaño:** 1500 × 1500 recomendado, producto entre el 75 % y el 90 % de la imagen, sin bordes ni cuadrados lisos, URL en ASCII ([especificación de `image_link`](https://support.google.com/merchants/answer/6324350?hl=es)).
- **Temporada alta:** un courier proyecta hasta 35 % más envíos en esta Navidad ([Radio Agricultura, 19-11-2026](https://www.radioagricultura.cl/noticias/nacional/envios-podrian-crecer-hasta-35-en-navidad-la-logistica-se-prepara-para-el-mayor-peak-de-fin-de-ano_20261119/)): es mal momento para perder fotos en Shopping.

- **Fichas que Google rechaza:** el GTIN tiene que traer el dígito de control correcto y no puede estar en los rangos de uso interno (2, 02, 04) ni de cupones (05, 98, 99) ([ayuda de `gtin`](https://support.google.com/merchants/answer/6324461?hl=es)); un archivo complementario corrige atributos sin tocar la fuente principal ([fuentes de datos complementarias](https://support.google.com/merchants/answer/14990942?hl=es)).

Toda la investigación, con 53 fuentes en la fase 1 y 22 en la fase 2, las tres propuestas y el jurado, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Exporta tus productos: en Shopify, **Productos → Exportar**; en WooCommerce, **Productos → Exportar**; en Merchant Center, descarga tu feed. Si tu planilla está en Excel, guárdala como CSV.
2. Abre la demo y, en **Catálogo**, elige el archivo. Revisa que las columnas detectadas sean las correctas (puedes cambiarlas).
3. Toca **Medir fotos**. Tu navegador abre cada foto desde tu tienda; con miles de fotos puede tardar unos minutos.
4. En **Fotos**, filtra por «Principal se ocultará» y descarga el CSV para repartir el trabajo.
5. En **Fichas**, elige la moneda de tus precios y revisa qué fichas Google puede rechazar: cada problema trae el enlace a la regla de Google. Descarga la lista en CSV.
6. En **Arreglar fotos**, arrastra las fotos originales (o una carpeta). Elige el tamaño y si quieres **encuadrar**. Toca **Preparar** y descarga el **ZIP**.
7. En **Archivo para Merchant**, elige qué columna es el id en Merchant Center (el id del catálogo o el SKU), las columnas a corregir y la dirección donde subirás las fotos nuevas. Descarga el `.tsv` y súbelo como **fuente complementaria** (los pasos están en la misma vista).
8. Vuelve a exportar y mide otra vez: el **Historial** muestra el avance.

## Cómo instalarla en tu web o tu equipo

- **Usarla en línea:** abre la demo; funciona en computador y teléfono, y queda disponible sin conexión después de la primera visita.
- **Descargarla:** baja esta carpeta del repositorio y abre `index.html` desde un servidor local (por ejemplo `python -m http.server`).
- **Incrustarla en tu web:**

```html
<iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/013-foto-a-medida/" width="100%" height="900" style="border:0" title="Foto a Medida"></iframe>
```

## A quién le sirve

Tiendas en línea que aparecen en Google Shopping o en las fichas gratuitas de Google, en Chile, España y Latinoamérica; quienes manejan el catálogo de varias marcas en una agencia; y cualquiera que reciba fotos de proveedores en tamaños dispares.

## En qué se diferencia

- Merchant Center avisa producto por producto, dentro de su panel y solo cuando el feed ya está cargado. Foto a Medida lee tu archivo antes, te da la lista completa y te deja arreglar en lote.
- Los redimensionadores en línea suben tus fotos a un servidor y van de una en una. Aquí nada sale de tu equipo y cada foto se une con su producto por el nombre del archivo.
- Estima el encuadre que pide Google y lo corrige usando el color del fondo de tu foto, sin franjas de otro color.
- Valida el GTIN como lo hace Google (dígito de control y rangos prohibidos) y reconoce los errores típicos de planilla: notación científica, cero de la izquierda perdido, ISBN-10 y UPC-E.
- Entrega el archivo complementario listo para subir, con la lista completa de fotos adicionales (no solo las cambiadas, porque el atributo se reemplaza entero).

## Fases

- [x] **Fase 1 (07-12-2026):** lectura de catálogos de Shopify (columnas nuevas y antiguas), WooCommerce, Merchant Center y planillas propias; medición de cada foto; revisión de direcciones; informe por producto con filtros, CSV e impresión; arreglo de fotos con escalado o encuadre, JPEG y ZIP; historial con comparación; respaldo JSON; funciona sin conexión.
- [x] **Fase 2 (09-12-2026):** revisión de fichas por variante (GTIN con dígito de control, rangos restringidos y conversiones; título; descripción; precio y precio de oferta, con el precio de comparación de Shopify; disponibilidad desde la columna o desde el inventario de Shopify y WooCommerce; condición; marca; MPN; `identifier_exists`), informe con filtros y CSV, y archivo complementario `.tsv` para Merchant Center con las fotos nuevas, el id elegible (catálogo o SKU) y sin borradores ni archivados.

La plataforma queda completa en 2 fases.

## Limitaciones honestas

- Las fotos de otros sitios no dejan leer sus píxeles por seguridad del navegador: el **encuadre** del catálogo se estima solo en fotos del mismo sitio; para las tuyas, arrástralas a «Arreglar fotos».
- El encuadre se estima en fotos con **fondo liso**. En fotos de ambiente no se puede medir y «Encuadrar» solo completa el cuadrado.
- **Agrandar no agrega detalle.** Una foto de 300 px llevada a 1500 se verá blanda; la herramienta lo advierte.
- No revisa texto promocional, marcas de agua ni logotipos dentro de la foto.
- No mide el peso de las fotos en línea (solo de las que arrastras). Si una dirección usa `http://`, el navegador puede bloquearla aunque Google sí la lea.
- Los requisitos de **Meta** no se pudieron verificar en su página oficial al 07-12-2026 ni al 09-12-2026 (solo devolvió el título) y no se aplican.
- **El id de Merchant Center:** si tu tienda está conectada a Google con una aplicación, el id de cada producto lo pone esa aplicación y puede no coincidir con el SKU ni con el identificador de tu exportación. Revísalo en Merchant Center antes de subir el archivo; si no coincide, el archivo no corrige nada y sirve como lista de cambios para tu tienda.
- **Precio y disponibilidad** quedan fuera del archivo complementario por defecto: un archivo que subes una vez deja esos valores fijos y puede tapar los que tu tienda manda al día.
- No revisa la configuración de envíos (`shipping`), obligatoria en España entre otros países: se hace en Merchant Center. Tampoco reescribe títulos ni descripciones: te dice qué corregir.
- La lista de palabras promocionales es criterio propio basado en la regla de Google («sin texto promocional»), no una lista oficial. Una sigla corta (USB-C) no cuenta como mayúsculas.
- La ayuda de Google no dice si el archivo complementario puede venir con los nombres de columna en español: va en inglés, como todos sus ejemplos.
- No es una herramienta de Google. Si Google cambia sus requisitos, manda lo que diga Google.

## Pruebas

```
node pruebas.mjs              # 37 pruebas de la lógica de fotos (CSV, columnas, clasificación, encuadre, ZIP, respaldo)
node pruebas-fichas.mjs       # 26 pruebas de las fichas (GTIN, títulos, precios, disponibilidad, archivo complementario)
python pruebas-navegador.py   # 40 comprobaciones en Chromium sin interfaz (necesita Playwright para Python y Pillow)
```

## Licencia

MIT. Las fotos de `ejemplo/` son dibujos generados para la demo.

---
Plataforma 013 del Laboratorio Pymes · [LAURA](https://laura.lat) · [farp.dev](https://farp.dev) · [¿Quieres que revisemos tu catálogo y tus campañas de Shopping?](https://wa.me/56999968482)
