# Pedido en Chat

WhatsApp Business ya no guarda tus pedidos: pega lo que te escribió el cliente y obtén el pedido armado, el mensaje de confirmación listo y un tablero de qué cobrar, preparar y despachar hoy.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/014-pedido-en-chat/

![Tablero «Hoy» con el ejemplo: un pedido por confirmar, $54.890 por cobrar, lista de preparación y aviso de pedido atrasado](captura.png)

## Ejemplo de entrada y salida

El cliente escribe:

> Hola! me mandas 3 jabones de avena, una vela lavanda y 2 poleras? gracias

Pedido en Chat lo cruza con tu catálogo y arma: 3 × Jabón artesanal avena, 1 × Vela de soya lavanda y 2 × Polera (marcada en amarillo porque tienes verde y negra: eliges cuál). Con el despacho, el total queda en $49.940 y el mensaje sale así:

![Mensaje de confirmación con productos, total, despacho, plazo y datos de transferencia](captura-mensaje.png)

## Qué tendencia resuelve

- Desde el **15-11-2026** la app WhatsApp Business retira sus herramientas de pedidos: la pestaña Pedidos, crear pedidos desde carritos o el catálogo y cambiar el estado o el seguimiento con botones. Los pedidos aceptados y activos se pueden terminar en la app **hasta el 28-12-2026**. El catálogo y los carritos siguen, y WhatsApp indica confirmar todo en el chat ([servicio de ayuda de WhatsApp](https://faq.whatsapp.com/945451233102323); [guía que resume el cambio](https://www.munavarsahad.pro/news/whatsapp-business-app-order-tools-removed-uae-sellers)).
- Hay demanda por ordenar la venta por WhatsApp (un CRM de código abierto sumó 1.372 estrellas en una semana: [wacrm](https://github.com/ArnasDon/wacrm)), pero lo que existe pide servidor, la API de pago de WhatsApp o una suscripción.
- Investigación completa, con 29 fuentes: [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Abre la demo y toca **Probar con un ejemplo** para ver cómo se ve con datos.
2. En **Tu negocio**, elige el país (Chile, España u otro), escribe tus datos de pago, la dirección de retiro y tu plazo habitual.
3. En **Catálogo**, sube tu planilla (CSV con `nombre` y `precio`; opcional `stock`, `sku` y `alias`) o la exportación de productos de Shopify, WooCommerce o Meta. Los **alias** son otras formas en que te piden un producto («remera», «tazón»).
4. Cuando llegue un pedido, ve a **Nuevo pedido**, pega el mensaje o el carrito del cliente y toca **Leer mensaje**. Revisa lo marcado en amarillo, completa cliente, entrega y pago, y guarda.
5. Copia la confirmación o tócala en **Abrir en WhatsApp** (se abre el chat con el texto; lo envías tú).
6. En **Hoy** ves lo que falta confirmar, cobrar, preparar y despachar, la **lista de preparación** sumada por producto y los pedidos atrasados. Cada botón avanza el pedido y te ofrece el mensaje que corresponde (pago recibido, en camino con seguimiento, listo para retiro, gracias).
7. Una vez por semana, **Exporta el respaldo** (JSON) o descarga los pedidos en CSV para tu planilla o tu contador.

## Cómo instalarla en tu web o tu equipo

- **En el teléfono o el computador:** abre la demo y usa «Agregar a la pantalla de inicio» o «Instalar». Funciona sin conexión después de la primera visita.
- **Descargada:** baja esta carpeta (`index.html`, `estilo.css`, `logica.js`, `app.js`, `sw.js`, `manifest.webmanifest`) y abre `index.html`. Sin internet, sin instalar nada.
- **En tu intranet o web interna:**
  ```html
  <iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/014-pedido-en-chat/" width="100%" height="900" style="border:0" title="Pedido en Chat"></iframe>
  ```
  Cada navegador guarda sus propios datos: si atienden varias personas, compartan el respaldo JSON.

## A quién le sirve

Emprendimientos y tiendas chicas que venden por WhatsApp e Instagram sin tienda en línea: ropa, regalos, comida casera, panaderías, cosmética, plantas. También a quien tiene tienda pero recibe parte de los pedidos por chat.

## En qué se diferencia

| | Pedido en Chat | CRM de WhatsApp con servidor | Apps de pedidos por suscripción | Planilla a mano |
|---|---|---|---|---|
| Costo | Gratis | Servidor y API de pago | Pago mensual | Gratis |
| Lee el mensaje del cliente | Sí, contra tu catálogo | Depende | Pocas | No |
| Datos de clientes | En tu navegador | En tu servidor | En el del proveedor | En tu archivo |
| Funciona en el teléfono | Sí, también sin conexión | Depende | Sí | Incómodo |
| Registro | No | Sí | Sí | No |

## Fases

- [x] **Fase 1 (11-12-2026):** catálogo (planilla, Shopify, WooCommerce, Meta), lector de mensajes en texto libre, pedido con descuento, despacho, abonos y saldo, mensajes de confirmación, cobro, pago, despacho, entrega y cancelación con enlace wa.me, tablero del día, lista de preparación, stock comprometido, pedidos atrasados, exportación e importación en CSV y JSON, funcionamiento sin conexión.
- [ ] **Fase 2:** importar el chat exportado de WhatsApp (.txt) para encontrar pedidos en conversaciones largas, resumen de ventas por semana y producto, clientes frecuentes, hoja de ruta de despachos por comuna o barrio y etiquetas imprimibles.

## Limitaciones honestas

- No se conecta a WhatsApp: no lee tus chats ni envía mensajes. Tú pegas el texto y tú envías la respuesta.
- El lector usa reglas, no inteligencia artificial: entiende plurales, números en palabras, «media docena», «x2» y errores de una letra, pero puede confundirse con mensajes largos o con productos de nombres muy parecidos. Siempre muestra qué leyó y marca lo dudoso para que lo revises.
- Los datos viven en un navegador. Si borras los datos del navegador o cambias de equipo sin respaldo, se pierden.
- La información del cambio de WhatsApp viene de su servicio de ayuda, consultado el 11-12-2026; si cambia, manda lo que diga WhatsApp.
- No emite boletas ni facturas.

## Pruebas

```
node pruebas.mjs              # 34 pruebas de la lógica (Node, sin dependencias)
python pruebas-navegador.py   # flujo completo en Chromium con Playwright
```

## Licencia

MIT.

---
Plataforma 014 del Laboratorio Pymes · [LAURA](https://laura.lat) · [farp.dev](https://farp.dev) · [¿Quieres ordenar tus ventas por WhatsApp e Instagram? Escríbenos](https://wa.me/56999968482)
