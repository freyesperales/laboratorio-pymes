# Antes de Pegar

Pega el correo de tu cliente, copia la versión sin sus datos, pregúntale a la IA y repón los datos en la respuesta.

👉 **Demo en vivo:** https://freyesperales.github.io/laboratorio-pymes/herramientas/012-antes-de-pegar/

Cambia nombres, RUT, DNI, NIE, correos, teléfonos, direcciones, cuentas y tarjetas por marcadores como `[PERSONA_1]` antes de que lleves un texto a ChatGPT, Claude, Gemini o Copilot. Cuando vuelves con la respuesta, pone cada dato en su lugar.

Gratis, en español y sin registro ni instalación. Para **Chile** y **España**. El texto **no sale de tu navegador**.

![Antes de Pegar: a la izquierda el texto original, a la derecha el texto con marcadores](captura.png)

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
- Lo que existe para ocultar datos antes de pegar está en inglés, suele pedir una extensión y no reconoce RUT, DNI ni NIE ([seis herramientas revisadas](INVESTIGACION.md#lo-que-ya-existe)).

Toda la investigación, con fuentes y fechas, está en [INVESTIGACION.md](INVESTIGACION.md).

## Cómo se usa

1. Abre la demo. En **Limpiar**, pega tu texto junto con la instrucción para la IA y toca **Limpiar texto**.
2. Lee el texto limpio. Si quedó un nombre, la sección de sugerencias lo muestra: un clic lo oculta y lo recuerda para siempre.
3. Elige la herramienta de destino y toca **Copiar texto limpio**. Pégalo en el chat de IA.
4. Copia la respuesta del chat, ve a **Reponer**, pégala y toca **Reponer datos**. Si la IA inventó un marcador, te avisa.
5. En **Mis nombres**, carga tu lista de clientes (CSV de tu planilla, tu tienda o tu sistema): esos nombres se ocultarán siempre, con o sin tildes y aunque falte el segundo apellido.
6. En **Registro** ves cuántos datos personales no llegaron a un chat este mes. En **Política de uso** obtienes una hoja para tu equipo.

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

## Cómo instalarla en tu web o tu equipo

- **Usarla tal cual:** abre la demo. Después de la primera visita funciona sin conexión.
- **Descargarla:** baja la carpeta `herramientas/012-antes-de-pegar/` y abre `index.html`. No necesita servidor ni compilación.
- **Incrustarla en una intranet:** `<iframe src="https://freyesperales.github.io/laboratorio-pymes/herramientas/012-antes-de-pegar/" width="100%" height="1400" title="Antes de Pegar"></iframe>`

## A quién le sirve

A quien atiende clientes, cobra, vende o administra en una empresa chica y usa un chat de IA para redactar respuestas, resumir conversaciones o revisar contratos.

## En qué se diferencia

- Está en español y conoce los identificadores de Chile y España, con su dígito de control.
- Resuelve los nombres con tu propia lista de clientes, sin descargar un modelo.
- Repone los datos aunque el chat cambie el marcador (`[persona_1]`, `[PERSONA 1]`, `\[PERSONA\_1\]`).
- No se instala, no pide cuenta y no envía nada: no hay servidor.

## Fases

- [x] **Fase 1 (02-12-2026):** limpiar, reponer, lista de nombres con carga de CSV, sugerencias, registro de uso, política, respaldo y uso sin conexión.
- [ ] **Fase 2:** limpiar archivos (planillas por columna, texto de PDF y Word), detector opcional de nombres con un modelo local, inventario de herramientas de IA del equipo y registro de formación, informe mensual.

## Limitaciones honestas

- **Reduce el riesgo, no lo elimina.** Un nombre que no está en tu lista ni sigue a un saludo no se oculta solo: aparece como sugerencia y decides tú. Lee siempre el texto limpio.
- No entiende el contexto: «la dueña de la panadería de la esquina» identifica a alguien y no se detecta.
- Las cuentas bancarias chilenas no tienen una forma fija: se ocultan solo con «Número largo» activado.
- La comprobación del NIF de empresa es solo de forma.
- La llave se borra al cerrar la pestaña. Si quieres reponer más tarde, descárgala y cuídala como los datos originales.
- No es asesoría legal ni garantiza el cumplimiento de ninguna norma de protección de datos.
- Probada con 47 pruebas de lógica y 19 de interfaz (`node pruebas.mjs` y `node pruebas-interfaz.cjs`).

## Licencia

MIT. Úsala, cópiala y adáptala.

---

Plataforma 012 del [Laboratorio Pymes](https://freyesperales.github.io/laboratorio-pymes/) de [LAURA](https://laura.lat) · [farp.dev](https://farp.dev) · ¿Quieres ordenar el uso de IA en tu empresa? [Escríbenos](https://wa.me/56999968482).
