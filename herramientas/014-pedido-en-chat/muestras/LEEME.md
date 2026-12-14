# Muestras de chats exportados

Archivos de prueba para el lector de «Importar chat». **Las personas, los teléfonos y los textos son inventados**; el **formato** (fechas, horas, separadores, avisos del sistema, adjuntos y caracteres invisibles U+200E, U+202F, U+00A0, U+202A/U+202C, y los saltos de línea CRLF de iPhone) reproduce exportaciones reales publicadas en repositorios abiertos y en las pruebas de [whatsapp-chat-parser](https://github.com/Pustur/whatsapp-chat-parser). Las fuentes están en [INVESTIGACION.md](../INVESTIGACION.md), sección «Formato del chat exportado».

| Archivo | Formato que reproduce |
|---|---|
| `android-es.txt` | Android en España: `d/m/aa, HH:MM - Autor: texto`, mensaje de varias líneas, «(archivo adjunto)», «<Se editó este mensaje.>» |
| `android-cl.txt` | Android en Chile: `dd-mm-aa HH:MM - `, avisos del grupo con U+200E, sticker adjunto, autor que es un teléfono |
| `android-mx.txt` | Android en México: `dd/mm/aaaa, h:mm p. m. - ` con U+202F, y la variante sin coma con `a. m.` y U+00A0 |
| `iphone.txt` | iPhone: `[dd/mm/aa, h:mm:ss p. m.] `, CRLF, U+200E al inicio, `~ ` delante de contactos no guardados, teléfono entre U+202A y U+202C, «imagen omitida», «<adjunto: …>», «Se eliminó este mensaje.» |
