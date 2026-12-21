# Conteo al Cierre

Cuenta tu bodega con la cámara del teléfono o una pistola lectora, compara con lo que dice tu sistema y obtén las diferencias valorizadas, el acta del inventario al 31 de diciembre y el archivo para corregir el stock en Shopify.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/016-conteo-al-cierre/

Gratis, en español, sin registro. Tus productos y tus conteos se guardan en tu navegador: no se suben a ningún servidor.

![Diferencias del ejemplo: faltantes y sobrantes valorizados, avance y exactitud](captura.png)

## Qué resuelve

Entre el 26 de diciembre y la primera semana de enero, miles de pymes cuentan su mercadería con papel, lápiz y una planilla. Después nadie cuadra lo contado con lo que dice el sistema, los códigos mal anotados se pierden y el contador recibe un total sin respaldo.

- En **Chile**, el SII indica que, como regla general, las existencias se determinan **al 31 de diciembre de cada año** ([SII, preguntas frecuentes](https://www.sii.cl/preguntas_frecuentes/inf_general/001_023_1563.htm)).
- En **España**, las existencias de cierre se valoran a precio de adquisición o coste de producción y cambian el resultado del año ([resumen de un despacho, 14-11-2026](https://sorianomolina.es/inventario-cierre-existencias-sociedad-2026/)).
- Shopify acaba de agregar conteos de inventario por ubicación a su plataforma ([changelog, 18-12-2026](https://shopify.dev/changelog)) y su CSV de inventario permite corregir el stock en bloque ([ayuda de Shopify](https://help.shopify.com/en/manual/products/inventory/setup/inventory-csv)).

Toda la investigación, con 27 fuentes, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. **Importa tu stock** en «Importar stock»: la planilla CSV de tu sistema (código de barras, SKU, descripción, costo, stock y bodega), el **inventario exportado desde Shopify** o la **exportación de productos de Shopify**. Reconoce solo el formato. Si no tienes lista, puedes contar a ciegas.
2. **Cuenta por ubicación** en «Contar»: escribe la ubicación (Bodega, Sala, Estante 3) y tu nombre, y escanea.
   - Con una **pistola lectora** USB o Bluetooth: apunta y dispara, cada lectura suma una unidad.
   - Con la **cámara** (Chrome o Edge en Android): «Escanear con la cámara».
   - Con el **teclado**: escribe el código o el SKU y Enter. `12*7801234567890` suma doce de una vez.
   - Cada lectura muestra cuántos llevas en esa ubicación y cuántos dice el sistema. «Deshacer» quita la última y cada lectura se puede corregir.
3. **Revisa las diferencias**: faltantes y sobrantes valorizados al costo, exactitud, avance, lo que falta contar y los códigos que no reconoce.
4. **Asigna los códigos desconocidos** en «Productos» o créalos como productos nuevos. Si el dígito verificador de un EAN no cuadra, te avisa que probablemente fue una mala lectura.
5. **Cierra** en «Cierre y acta»: marca el conteo como terminado (lo que no se contó cuenta como faltante), imprime o guarda en PDF el acta para firmar, descarga la planilla para tu contador y, si vendes en Shopify, el archivo para dejar el stock igual a lo contado.

![Acta de toma de inventario con firmas](captura-acta.png)

## El archivo para Shopify

Usa el formato «todos los estados» del CSV de inventario de Shopify: una fila por variante y ubicación, con «On hand (current)» y «On hand (new)».

- Solo llena «On hand (new)» en las ubicaciones que contaste. En las demás queda vacío, que en Shopify significa «no cambiar».
- Si en una ubicación contada no apareció un producto, queda en 0. Por eso conviene marcar el conteo como terminado antes de exportar.
- Conserva «On hand (current)». Así, si alguien vendió desde que exportaste, Shopify rechaza esa fila en vez de pisar el stock.

## Cómo instalarla en tu web o tu equipo

- **Usarla en línea:** abre la demo. Funciona sin conexión después de la primera visita y se puede instalar como aplicación desde el menú del navegador.
- **Descargarla:** baja la carpeta `herramientas/016-conteo-al-cierre` del repositorio y abre `index.html`. Para la cámara hace falta servirla por HTTPS.
- **Incrustarla en tu web:**
  ```html
  <iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/016-conteo-al-cierre/" width="100%" height="900" style="border:0" allow="camera" title="Conteo al Cierre"></iframe>
  ```

## A quién le sirve

Comercios, ferreterías, minimarkets, librerías, tiendas de ropa, distribuidoras y talleres con repuestos: cualquier pyme con mercadería que cuenta a fin de año o hace conteos cíclicos durante el año.

## En qué se diferencia

- Los módulos de conteo de los programas de inventario son de pago y piden cuenta. Las apps de escaneo gratuitas exportan una lista, pero no la comparan con el stock ni la valorizan.
- Aquí todo ocurre en tu navegador: compara por ubicación, valoriza al costo, detecta malas lecturas con el dígito verificador, entrega un acta firmable y el CSV oficial de Shopify sin tocar lo que no contaste.

## Fases

- [x] **Fase 1 (21-12-2026):** importación (planilla, inventario y productos de Shopify, combinar costos), conteo por ubicación con teclado, pistola o cámara, multiplicadores, deshacer y corregir, códigos desconocidos y mal leídos, diferencias valorizadas, acta imprimible, CSV para el contador, CSV de Shopify, lecturas en CSV, respaldo JSON y funcionamiento sin conexión.
- [ ] **Fase 2:** conteo en equipo (fusionar los respaldos de varios teléfonos y detectar dobles conteos), segundo conteo ciego de las diferencias caras, reconstrucción del saldo al 31-12 cuando se cuenta en enero, mermas con motivo y valorización a menor valor entre costo y valor neto realizable.

## Pruebas

```
node pruebas.mjs              # 25 pruebas de la lógica (Node, sin dependencias)
python pruebas-navegador.py   # 33 comprobaciones en Chromium real con Playwright
```

## Limitaciones honestas

- La lectura con cámara usa `BarcodeDetector`, una API experimental: funciona en Chrome y Edge para Android y en algunos equipos de escritorio, no en Safari ni Firefox. La pistola lectora y el teclado funcionan en todos.
- Por ahora cada teléfono guarda su propio conteo. Si cuentan varias personas, la fusión llega en la fase 2.
- Valoriza con el costo que importes. Si tu sistema usa costo promedio, exporta ese costo.
- No reemplaza a tu contador ni a tu gestoría: calcula y ordena, no asesora.
- El archivo de Shopify sigue el formato publicado en su ayuda al 21-12-2026. Pruébalo primero con pocos productos.

## Licencia

MIT. Úsala, cópiala y adáptala.

---

Plataforma 016 del Laboratorio Pymes · [LAURA](https://laura.lat) · [farp.dev](https://farp.dev)
