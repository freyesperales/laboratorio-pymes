# Foto a Medida

Sube el archivo de productos de tu tienda y te dice qué fotos dejará de mostrar Google desde el 31-01-2027 por medir menos de 500 × 500 px; después te las deja a la medida, con el producto bien encuadrado, sin subirlas a ningún lado.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/013-foto-a-medida/

Lee la exportación de productos de **Shopify** o **WooCommerce**, el feed de **Google Merchant Center** o tu propia planilla, mide cada foto principal, adicional y de variante, y te entrega un informe por producto: cuáles **se quedarían sin foto principal**, cuáles **pasan justo** y cuáles **no abren**. Revisa además la dirección de cada foto (espacios, tildes, http, formato) y si el producto ocupa **entre el 75 % y el 90 %** de la imagen, como pide Google.

Después arrastras tus fotos y las descargas **en un ZIP**, a 500, 1000, 1500 o 2000 px, con la opción de **encuadrar** el producto en un cuadrado completado con el color del fondo de tu foto.

Gratis, en español y sin registro ni instalación. Tu catálogo y tus fotos **no salen de tu navegador**.

![Informe de Foto a Medida: tres productos sin foto principal visible, con el motivo y qué hacer en cada uno](captura.png)

![Fotos arregladas: cada una con su medida, su encuadre, el producto al que pertenece y el archivo listo para descargar](captura-arreglar.png)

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

El ejemplo de la demo es una tienda inventada con 7 productos y 10 fotos alojadas junto a la herramienta.

## Qué tendencia resuelve

- **Exigencia oficial con fecha:** desde el 31-01-2027, la foto principal y las adicionales deben medir al menos 500 × 500 px en todas las categorías ([Google Merchant Center](https://support.google.com/merchants/answer/16989427?hl=es)). Las adicionales que no cumplan no se mostrarán ([ayuda de `additional_image_link`](https://support.google.com/merchants/answer/6324370?hl=es)).
- **Lo que pide Google además del tamaño:** 1500 × 1500 recomendado, producto entre el 75 % y el 90 % de la imagen, sin bordes ni cuadrados lisos, URL en ASCII ([especificación de `image_link`](https://support.google.com/merchants/answer/6324350?hl=es)).
- **Temporada alta:** un courier proyecta hasta 35 % más envíos en esta Navidad ([Radio Agricultura, 19-11-2026](https://www.radioagricultura.cl/noticias/nacional/envios-podrian-crecer-hasta-35-en-navidad-la-logistica-se-prepara-para-el-mayor-peak-de-fin-de-ano_20261119/)): es mal momento para perder fotos en Shopping.

Toda la investigación, con 53 fuentes, las tres propuestas y el jurado, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Exporta tus productos: en Shopify, **Productos → Exportar**; en WooCommerce, **Productos → Exportar**; en Merchant Center, descarga tu feed. Si tu planilla está en Excel, guárdala como CSV.
2. Abre la demo y, en **Catálogo**, elige el archivo. Revisa que las columnas detectadas sean las correctas (puedes cambiarlas).
3. Toca **Medir fotos**. Tu navegador abre cada foto desde tu tienda; con miles de fotos puede tardar unos minutos.
4. En **Informe**, filtra por «Principal se ocultará» y descarga el CSV para repartir el trabajo.
5. En **Arreglar fotos**, arrastra las fotos originales (o una carpeta). Elige el tamaño y si quieres **encuadrar**. Toca **Preparar** y descarga el **ZIP**.
6. Sube las fotos nuevas a tu tienda, vuelve a exportar y mide otra vez: el **Historial** muestra el avance.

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

## Fases

- [x] **Fase 1 (07-12-2026):** lectura de catálogos de Shopify (columnas nuevas y antiguas), WooCommerce, Merchant Center y planillas propias; medición de cada foto; revisión de direcciones; informe por producto con filtros, CSV e impresión; arreglo de fotos con escalado o encuadre, JPEG y ZIP; historial con comparación; respaldo JSON; funciona sin conexión.
- [ ] **Fase 2:** revisión del resto de la ficha (GTIN con dígito de control, largo de títulos y descripciones, precio y disponibilidad, campos de envío) y archivo complementario para Merchant Center con las direcciones de las fotos nuevas.

## Limitaciones honestas

- Las fotos de otros sitios no dejan leer sus píxeles por seguridad del navegador: el **encuadre** del catálogo se estima solo en fotos del mismo sitio; para las tuyas, arrástralas a «Arreglar fotos».
- El encuadre se estima en fotos con **fondo liso**. En fotos de ambiente no se puede medir y «Encuadrar» solo completa el cuadrado.
- **Agrandar no agrega detalle.** Una foto de 300 px llevada a 1500 se verá blanda; la herramienta lo advierte.
- No revisa texto promocional, marcas de agua ni logotipos dentro de la foto.
- No mide el peso de las fotos en línea (solo de las que arrastras). Si una dirección usa `http://`, el navegador puede bloquearla aunque Google sí la lea.
- Los requisitos de **Meta** no se pudieron verificar en su página oficial al 07-12-2026 y no se aplican.
- No es una herramienta de Google. Si Google cambia sus requisitos, manda lo que diga Google.

## Pruebas

```
node pruebas.mjs              # 37 pruebas de la lógica (CSV, columnas, clasificación, encuadre, ZIP, respaldo)
python pruebas-navegador.py   # 25 comprobaciones en Chromium sin interfaz (necesita Playwright para Python y Pillow)
```

## Licencia

MIT. Las fotos de `ejemplo/` son dibujos generados para la demo.

---
Plataforma 013 del Laboratorio Pymes · [LAURA](https://laura.lat) · [farp.dev](https://farp.dev) · [¿Quieres que revisemos tu catálogo y tus campañas de Shopping?](https://wa.me/56999968482)
