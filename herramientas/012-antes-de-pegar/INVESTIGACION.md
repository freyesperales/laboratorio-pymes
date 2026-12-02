# Investigación · Plataforma 012 · Antes de Pegar

Corrida del miércoles 02-12-2026. Cuatro exploradores en paralelo (necesidades y normas, IA aplicada, comercio, tendencias de la semana) y un quinto pase de verificación de algoritmos, competidores y políticas de los proveedores de IA. Todas las fuentes de las tablas se abrieron hoy; lo que no cargó está al final, en «Sin verificar».

## Fuentes

### IA en la empresa chica (base de la plataforma)
| # | URL | Fecha de la fuente | Qué aporta |
|---|---|---|---|
| 1 | https://www.rrhhdigital.com/secciones/tecnologia-e-innovacion/796997/la-ia-impulsa-a-las-pymes-el-90-ya-registra-mejoras-en-productividad/ | 03-06-2026 | Estudio de la Cátedra Adecco-CEU con 611 directivos de pymes españolas: la barrera más citada para usar IA es **privacidad y seguridad (39,1 %)**; falta de conocimiento, 37,8 %. |
| 2 | https://www.eldiariodemadrid.es/economia/empresas/inteligencia-artificial-pymes-productividad-estudio-ceim-madrid/20261201114528148458.html | 01-12-2026 | El mismo informe se presentó ayer ante la patronal madrileña: 86,6 % percibe mejora de productividad y solo una de cada cinco pymes tiene una adopción avanzada. Es percepción, no medición. |
| 3 | https://www.bde.es/wbe/es/noticias-eventos/blog/asi-adoptan-la-ia-las-empresas-espanolas-como-ven-el-impacto-actual-y-a-futuro.html | 28-10-2026 | Banco de España: entre 30 % y 35 % de las pymes españolas usaba IA a inicios de 2026. |
| 4 | https://www.pagerduty.com/blog/ai/shadow-ai-workplace-survey-2026/ | 11-06-2026 | Encuesta a 1.250 oficinistas: 34 % introdujo datos de clientes en herramientas de IA. Son empresas grandes y el autor vende producto: se usa como señal, no como cifra de pymes. |
| 5 | https://www.cuatrecasas.com/es/spain/propiedad-intelectual/art/se-publica-reglamento-omnibus-digital-ia | 24-07-2026 | Resumen de un despacho sobre el Reglamento (UE) 2026/1744: el art. 4 del Reglamento de IA pasa a pedir medidas para promover la alfabetización en IA. Sin verificar en EUR-Lex (no cargó): no se usa como regla dentro de la herramienta. |
| 6 | https://www.legaltoday.com/opinion/blogs/nuevas-tecnologias-blogs/blog-prodat/alfabetizacion-en-ia-la-obligacion-del-articulo-4-del-ria-que-ya-afecta-al-uso-diario-de-la-ia-generativa-en-tu-empresa-2026-07-10/ | 10-07-2026 | Opinión jurídica: recomienda política de uso y registro interno como evidencia. Inspira las vistas «Registro» y «Política de uso». |
| 7 | https://www.eldinamo.cl/opinion/2026/11/03/ley-de-ia-en-chile-el-riesgo-de-llegar-tarde-a-regular-el-futuro/ | 03-11-2026 | Columna: el proyecto de ley de IA de Chile avanzó en comisión del Senado. Sin verificar en fuente oficial; solo contexto. |

### Qué hacen los chats con lo que se les pega (páginas oficiales)
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 8 | https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance | sin fecha absoluta | OpenAI: en los planes para personas (Free, Plus, Pro) el contenido puede usarse para entrenar modelos. |
| 9 | https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training | 16-03-2026 | Anthropic: usa las conversaciones para mejorar los modelos si el usuario lo permite. No se confirmó cómo viene el ajuste por defecto. |
| 10 | https://support.google.com/gemini/answer/13594961?hl=en | 02-12-2026 | Google: con el historial activado, usa el contenido de los chats para entrenar modelos. |

Las tres citas las extrajo un resumidor automático: conviene releerlas antes de citarlas en público. La plataforma no las reproduce.

### Reglas de los identificadores
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 11 | https://www.interior.gob.es/opencms/es/servicios-al-ciudadano/tramites-y-gestiones/dni/calculo-del-digito-de-control-del-nif-nie/ | sin fecha | **Fuente oficial.** Letra del DNI: resto de dividir por 23 según la tabla TRWAGMYFPDXBNJZSQVHLCKE; NIE: X=0, Y=1, Z=2 y el mismo cálculo. Ejemplo oficial 12345678Z. |
| 12 | https://www.sii.cl/ccp/formato_envio_cp_electronico.pdf | 04-10-2021 | SII: el dígito verificador del RUT es «Módulo 11», con K mayúscula. No detalla el cálculo. |
| 13 | https://www.t13.cl/noticia/tendencias/como-calcular-numero-verificador-tu-rut-por-fiu-esta-incorrecto-26-11-2023 | 26-11-2023 | Prensa: pasos del módulo 11 (serie 2 a 7, 11 menos el resto, 11 → 0, 10 → K) con el ejemplo 12.345.678-5. Fuente secundaria. |
| 14 | https://clientebancario.bde.es/pcb/es/blog/que-se-esconde-tras-los-numeros-de-tu-cuenta-corriente-.html | 09-08-2022 | Banco de España: el IBAN español tiene 24 caracteres. |
| 15 | https://en.wikipedia.org/wiki/International_Bank_Account_Number | sin fecha | Validación módulo 97 del IBAN. Fuente secundaria: no se encontró una oficial abierta. |

### Lo que ya existe
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 16 | https://chromewebstore.google.com/detail/rescriber/oglddlncokahjddccgjnnpdlgdbijcbl | act. 28-04-2026, 17 usuarios | Extensión de Chrome solo para chatgpt.com, en inglés, descarga un modelo de 30 a 50 MB. |
| 17 | https://privacyscrubber.com/ | ficha act. 27-11-2026, 160 usuarios | Web y extensión en inglés; gratis hasta 15.000 caracteres, plan de 15 USD al mes. Sin RUT, DNI ni NIE. |
| 18 | https://addons.mozilla.org/es-ES/firefox/addon/privatiser/ | 29-11-2026, 14 usuarios | Extensión de Firefox en inglés; teléfonos de EE. UU. y Reino Unido. |
| 19 | https://codeshack.io/text-anonymizer/ | sin fecha | Web en inglés; no menciona restaurar los datos. |
| 20 | https://github.com/BrunnoML/OctoMask | sin fecha | HTML local con identificadores de Brasil (CPF, CNPJ). |
| 21 | https://addons.mozilla.org/es-ES/firefox/addon/anonimizador-normalizado/ | 28-10-2024, 2 usuarios | Extensión en español para anonimizar documentos; sin relación con chats de IA ni restauración. |

De las seis, ninguna combina español, RUT/DNI/NIE, restauración de los datos y uso sin instalar. Solo se leyeron sus fichas: no se probó ninguna.

### IA en el navegador (para la fase 2)
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 22 | https://developer.chrome.com/docs/ai/prompt-api | act. 21-10-2026 | La IA integrada de Chrome pide 22 GB libres y más de 4 GB de VRAM, o 16 GB de RAM: no sirve como base para una pyme. |
| 23 | https://github.com/huggingface/transformers.js/releases | 4.3.2 | Última versión de Transformers.js; la 4.3.0 añade WebGPU en Safari 26. |
| 24 | https://huggingface.co/Xenova/bert-base-multilingual-cased-ner-hrl/tree/main/onnx | sin fecha | Modelo multilingüe de reconocimiento de nombres, 178 MB cuantizado. Candidato a detector opcional en la fase 2; su calidad en español está sin medir. |
| 25 | https://huggingface.co/openai/privacy-filter | sin fecha | Filtro de privacidad de OpenAI: 917 MB e inglés primero. Descartado. |

### Normas y necesidades (alimentan las otras propuestas)
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 26 | https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-24701 | 25-11-2026 | Real Decreto-ley 43/2026: IVA anual voluntario hasta 85.000 €, exención del pago fraccionado, renuncia a módulos hasta el 31-12-2026. Pendiente de convalidación. |
| 27 | https://sede.agenciatributaria.gob.es/Sede/iva/novedades-iva/novedades-normativa-2026/orden-hac-1028-2026-2-electronica.html | BOE 05-10-2026 | Calendario de la factura electrónica. |
| 28 | https://www.sii.cl/normativa_legislacion/resoluciones/2026/reso144.pdf | 23-10-2026 | Resolución Ex. 144 (guías de despacho): el resolutivo 18° la da por vigente desde el 01-11-2026 con transición hasta el 01-05-2027. |
| 29 | https://www.sii.cl/noticias/2026/291026noti01aav.htm | 29-10-2026 | Nota del SII que habla del 01-05-2027: hay que revisar cómo lo explica la plataforma 010. |
| 30 | https://www.sii.cl/normativa_legislacion/resoluciones/2026/reso169.pdf | 30-11-2026 | Sello de Sostenibilidad Tributaria Pyme, voluntario, desde mayo de 2027. |

### Comercio y tendencias de la semana
| # | URL | Fecha | Qué aporta |
|---|---|---|---|
| 31 | https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md | cambios al 01-10-2026 y 01-01-2027 | WhatsApp (API) cobra los mensajes de servicio desde el 1.001 por número y mes. |
| 32 | https://support.google.com/merchants/answer/16989427?hl=es | 14-04-2026 | Google exigirá imágenes de producto de 500 × 500 px desde el 31-01-2027. |
| 33 | https://changelog.shopify.com/posts/create-manage-and-review-stock-counts-in-shopify-admin | 20-10-2026 | Shopify lleva el conteo de inventario con diferencias a su producto base. Base de «Recuento». |
| 34 | https://news.ycombinator.com/item?id=50688015 | 29-11-2026, 31 puntos | PDF en el navegador: los comentarios piden código abierto y cero llamadas externas. |
| 35 | https://github.com/clockoli/clockoli | 24-11-2026, unas 303 estrellas | Horas trabajadas a factura PDF sin servidor. |
| 36 | https://hermitcrm.io/ | 23-11-2026, 49 puntos | CRM en archivos propios: el formato «tus archivos son la base de datos» está de moda. |

## Sin verificar y no usado como base
- EUR-Lex no cargó: el texto literal del art. 4 del Reglamento de IA se conoce solo por resúmenes de despachos. La plataforma no afirma ninguna obligación legal.
- El cálculo completo del dígito verificador del RUT no se encontró en SII, Registro Civil ni BCN. Se usa el módulo 11 de uso público y se comprueba con el ejemplo 12.345.678-5 que publica la prensa.
- El módulo 97 del IBAN no se pudo leer en una fuente oficial (swift.com devolvió 403).
- Reddit, Indie Hackers, la página de costos de Mercado Libre, camara.cl y senado.cl bloquearon la consulta.
- No se probó ninguna herramienta competidora ni se midió el modelo de nombres en español.

## Qué revela la investigación
1. La privacidad es la primera razón por la que una pyme no usa IA, y a la vez la gente pega datos de clientes en chats públicos. Los tres grandes proveedores declaran que, en sus planes para personas, las conversaciones pueden usarse para entrenar modelos según la configuración.
2. Lo que existe para ocultar datos antes de pegar está en inglés, pide instalar una extensión y no reconoce RUT, DNI ni NIE.
3. El problema difícil no son los identificadores (tienen forma y dígito de control): son los **nombres**. Una pyme ya tiene la solución en su planilla de clientes; basta con cargarla.
4. Un modelo local de nombres pesa 178 MB y no está medido en español: queda como mejora opcional, no como base.

## Tres propuestas

### A. Antes de Pegar (ganadora)
- **Gancho:** pega el correo de tu cliente, copia la versión sin sus datos, pregúntale a la IA y repón los datos en la respuesta.
- **A quién le sirve:** cualquier persona de una pyme que usa ChatGPT, Claude, Gemini o Copilot con textos de clientes: atención, ventas, cobranza, administración.
- **Tendencia:** fuentes 1 a 4 y 8 a 10.
- **Qué existe y en qué se diferencia:** fuentes 16 a 21. En español, con RUT, DNI, NIE, NIF, IBAN y tarjetas comprobados por dígito de control, lista propia de nombres cargada desde un CSV, restauración tolerante y sin instalar nada.
- **Alcance:** 2 fases.

### B. Recuento
- **Gancho:** cuenta tu bodega con el teléfono, entre varias personas, y obtén las diferencias contra tu planilla y el acta de ajuste.
- **A quién le sirve:** tiendas y bodegas chicas que hacen inventario de fin de año.
- **Tendencia:** fuente 33; diciembre es mes de inventario.
- **Qué existe:** aplicaciones de pago y módulos de plataformas; no se encontró una opción gratuita en navegador y sin registro (búsqueda breve).
- **Alcance:** 2 fases (conteo y diferencias; lector de códigos y unión de conteos).

### C. Régimen 2027 (España)
- **Gancho:** responde seis preguntas y ve si te conviene el IVA anual y si sigues presentando el modelo 130, con el calendario de pagos.
- **A quién le sirve:** autónomos con menos de 85.000 € de facturación.
- **Tendencia:** fuente 26, publicada hace una semana.
- **Qué existe:** nada todavía; la norma es nueva.
- **Alcance:** 1 fase, pero depende de órdenes que no se han publicado.

## Jurado

| Propuesta | Utilidad | Originalidad | Factibilidad | Diferenciación | Total |
|---|---|---|---|---|---|
| A. Antes de Pegar | 4 · se usa cada vez que alguien lleva un texto de cliente a un chat | 4 · la lista de clientes como detector de nombres no aparece en lo revisado | 5 · reglas y dígitos de control, sin modelo ni servidor | 4 · única en español, con identificadores locales y sin instalar | **17** |
| B. Recuento | 4 · ahorra horas, pero una o dos veces al año | 3 · es un flujo conocido | 4 · la fase 1 cabe; la cámara queda para la 2 | 4 · gratis y sin registro frente a aplicaciones de pago | 15 |
| C. Régimen 2027 | 4 · decisión con dinero y plazo | 4 · nadie la tiene aún | 2 · el decreto no está convalidado y faltan los modelos | 3 · las asesorías la cubrirán pronto | 13 |

**Por qué ganó A.** Tiene el puntaje más alto y la tendencia mejor respaldada, se usa a diario y no a fin de año, y no depende de ninguna norma que pueda cambiar. Además toca dos de las áreas de LAURA (IA y ciberseguridad), así que la invitación final es natural.

**Por qué no B.** Es útil y factible, pero su mejor parte (contar con la cámara entre varias personas) exige probar en teléfonos reales. Queda en `PROPUESTAS.md` con buen puntaje.

**Por qué no C.** Publicar un simulador sobre un decreto-ley sin convalidar y sin los modelos oficiales sería construir sobre una regla que puede caer en semanas.

## Plan de fases
1. **Fase 1 (02-12-2026, hecha):** limpiar con marcadores, reponer, lista propia con carga de CSV, sugerencias de nombres, registro de uso sin contenido, política de uso, respaldo, llave de sesión y uso sin conexión.
2. **Fase 2 (pendiente):** limpiar archivos (CSV y planillas por columna, texto de PDF y Word), detector opcional de nombres con un modelo local, inventario de herramientas de IA del equipo con registro de formación, e informe mensual imprimible.

## Decisiones
- Un identificador con forma correcta y dígito de control incorrecto **se oculta igual** y se avisa: es más probable un error de tipeo que un número cualquiera.
- Los nombres sueltos no se ocultan solos: se muestran como sugerencia. Ocultar de más rompe el texto; ocultar de menos se resuelve con un clic.
- La llave (qué marcador es qué dato) vive en la pestaña y se borra al cerrarla. La lista de nombres sí se guarda en el navegador.
- «Número largo» viene apagado: ocultaría números de pedido.
- El registro guarda cuentas por tipo, nunca el texto.
