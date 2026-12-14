# Prueba en Chromium real (Playwright para Python): sirve esta carpeta bajo https://lab.test/ con page.route, sin servidor local.
# Uso: python pruebas-navegador.py   (deja capturas en la carpeta temporal del sistema)
import os, mimetypes, tempfile, json
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

DIR = os.path.dirname(os.path.abspath(__file__))
SAL = os.path.join(tempfile.gettempdir(), 'pedido-en-chat-pruebas'); os.makedirs(SAL, exist_ok=True)
errores, fallas = [], []
def chequear(cond, nombre):
    print(('ok ' if cond else 'FALLA ') + nombre)
    if not cond: fallas.append(nombre)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(accept_downloads=True, viewport={'width': 1200, 'height': 900})
    def servir(route):
        ruta = unquote(route.request.url.split('https://lab.test/', 1)[1].split('?')[0]) or 'index.html'
        f = os.path.join(DIR, ruta.replace('/', os.sep))
        if not os.path.isfile(f): return route.fulfill(status=404, body='no')
        tipo = mimetypes.guess_type(f)[0] or 'application/octet-stream'
        if f.endswith('.js'): tipo = 'text/javascript'
        if f.endswith('.webmanifest'): tipo = 'application/manifest+json'
        route.fulfill(status=200, body=open(f, 'rb').read(), headers={'content-type': tipo})
    ctx.route('https://lab.test/**', servir)
    pg = ctx.new_page()
    pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('https://lab.test/index.html')
    chequear(pg.locator('#t-hoy').get_attribute('aria-selected') == 'true', 'arranca en Hoy')
    chequear('Quedan' in pg.inner_text('#cuenta') or 'chat' in pg.inner_text('#cuenta'), 'aviso de plazo visible')
    chequear('Todavía no tienes pedidos' in pg.inner_text('#v-hoy'), 'estado vacío con indicación')

    # Ejemplo
    pg.click('#ejemplo')
    pg.wait_for_selector('#v-hoy .kpi')
    kpis = pg.locator('#v-hoy .kpi b').all_inner_texts()
    print('   KPI:', kpis)
    chequear(kpis[0] == '1', '1 pedido por confirmar')
    chequear(kpis[1] == '$54.890', 'por cobrar $54.890')
    chequear(kpis[2] == '2', '2 por preparar')
    chequear('Lista de preparación' in pg.inner_text('#v-hoy'), 'lista de preparación')
    chequear('fecha de entrega vencida' in pg.inner_text('#v-hoy'), 'aviso de atrasados')
    pg.screenshot(path=os.path.join(SAL, 'hoy.png'), full_page=True)

    # Nuevo pedido desde un mensaje
    pg.click('#t-nuevo')
    pg.fill('#n-msg', 'Hola! me mandas 3 jabones de avena, una vela lavanda y 2 poleras? gracias')
    pg.click('#n-leer')
    filas = pg.locator('#v-nuevo table.lineas tbody tr')
    chequear(filas.count() == 3, '3 líneas leídas del mensaje')
    chequear(pg.locator('#v-nuevo tr.dudosa').count() >= 1, 'la polera ambigua queda marcada')
    # elegir la polera negra en la línea dudosa
    sel = pg.locator('#v-nuevo tr.dudosa select').first
    sel.select_option('POL-NEG')
    pg.fill('#n-cli', 'Lucía Prueba')
    pg.fill('#n-tel', '9 5555 5555')
    pg.select_option('#n-tipo', 'despacho')
    pg.fill('#n-dir', 'Calle Test 9')
    pg.fill('#n-envio', '3500'); pg.press('#n-envio', 'Tab')
    total = pg.inner_text('#v-nuevo .total-box b')
    print('   ', total)
    chequear('$49.940' in total, 'total con despacho correcto (3×3.990 + 8.490 + 2×12.990 + 3.500)')
    pg.screenshot(path=os.path.join(SAL, 'nuevo.png'), full_page=True)
    pg.click('#n-guardar')
    pg.wait_for_selector('#dlg[open]')
    txt = pg.input_value('#dlg-txt')
    chequear('P-0012' in txt and '$49.940' in txt and 'Calle Test 9' in txt, 'confirmación con número, total y dirección')
    href = pg.get_attribute('#dlg-wa', 'href')
    chequear(href.startswith('https://wa.me/56955555555?text='), 'enlace wa.me con el teléfono normalizado')
    pg.screenshot(path=os.path.join(SAL, 'mensaje.png'))
    pg.click('#dlg button[value=cerrar]')

    # Avanzar estado y registrar pago desde Pedidos
    pg.click('#t-pedidos')
    tarj = pg.locator('#v-pedidos article[data-id="P-0012"]')
    tarj.locator('button[data-acc=avanzar]').click()
    pg.wait_for_selector('#dlg[open]'); pg.click('#dlg button[value=cerrar]')
    chequear('Confirmado' in pg.locator('#v-pedidos article[data-id="P-0012"]').inner_text(), 'pedido pasa a confirmado')

    # Exportar CSV
    with pg.expect_download() as d:
        pg.click('#p-csv')
    ruta = d.value.path()
    contenido = open(ruta, encoding='utf-8-sig').read()
    chequear(contenido.startswith('pedido;fecha;estado') and 'P-0012' in contenido, 'CSV de pedidos descargado')

    # Persistencia
    pg.reload()
    chequear(pg.locator('#v-hoy .kpi b').first.inner_text() == '1', 'los datos siguen tras recargar')
    pg.click('#t-pedidos')
    chequear(pg.locator('#v-pedidos article').count() == 6, '6 pedidos abiertos tras recargar')

    # Respaldo JSON
    with pg.expect_download() as d:
        pg.click('#exp-json')
    j = json.load(open(d.value.path(), encoding='utf-8'))
    chequear(j['app'] == 'pedido-en-chat' and len(j['pedidos']) == 12, 'respaldo JSON con 12 pedidos')

    # Fase 2: despachos, resumen e importación del chat
    pg.click('#t-despachos')
    txt = pg.inner_text('#v-despachos')
    chequear('Maipú' in txt and 'Providencia' in txt and 'P-0011' in txt, 'hoja de ruta agrupada por zona')
    chequear(pg.locator('#v-despachos a[href^="https://www.google.com/maps/dir/?api=1"]').count() >= 2, 'enlaces de ruta en Google Maps')
    pg.evaluate('window.print = function () {}')
    pg.click('#r-etq')
    paradas = pg.locator('#v-despachos tbody tr').count()
    chequear(paradas >= 2 and pg.locator('#etiquetas .etq').count() == paradas, 'una etiqueta por parada (' + str(paradas) + ')')
    with pg.expect_download() as d:
        pg.click('#r-csv')
    chequear(open(d.value.path(), encoding='utf-8-sig').read().startswith('orden;zona;pedido'), 'hoja de ruta en CSV')
    pg.click('#t-resumen')
    pg.click('#v-resumen [data-per="todo"]')
    txt = pg.inner_text('#v-resumen')
    chequear('Jabón artesanal avena' in txt and 'Frecuente' in txt, 'resumen por producto y clientes frecuentes')
    chequear(pg.locator('#v-resumen a[href^="https://wa.me/56922222222"]').count() == 1, 'invitar a volver con wa.me del cliente')
    pg.screenshot(path=os.path.join(SAL, 'resumen.png'), full_page=True)
    pg.click('#t-chat')
    pg.click('#ch-ej')
    pg.wait_for_selector('#v-chat .cand')
    chequear(pg.locator('#ch-vend').input_value() == 'Tienda Ejemplo', 'adivina quién es el vendedor')
    chequear(pg.locator('#v-chat .cand').count() == 3, '3 posibles pedidos en el chat de ejemplo')
    antes = pg.evaluate("JSON.parse(localStorage.getItem('lab014')).pedidos.length")
    pg.locator('#v-chat [data-cand]').first.click()
    despues = pg.evaluate("JSON.parse(localStorage.getItem('lab014')).pedidos.length")
    chequear(despues == antes + 1 and 'Ya creado' in pg.inner_text('#v-chat'), 'crear pedido desde el chat y marcarlo')
    pg.click('#ch-todos')
    chequear(pg.locator('#v-chat .cand.hecho').count() == 3, 'crear todos los pedidos nuevos sin duplicar')
    pg.screenshot(path=os.path.join(SAL, 'chat.png'), full_page=True)
    pg.set_input_files('#ch-imp', os.path.join(DIR, 'muestras', 'android-es.txt'))
    pg.wait_for_function("document.querySelector('#v-chat .ok') && document.querySelector('#v-chat .ok').textContent.indexOf('android-es.txt') >= 0")
    chequear(pg.locator('#v-chat .cand').count() >= 1, 'subir un .txt exportado encuentra pedidos')

    # Teléfono angosto: sin desborde horizontal
    m = b.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True)
    m.route('https://lab.test/**', servir)
    pm = m.new_page(); pm.on('pageerror', lambda e: errores.append(str(e)))
    pm.goto('https://lab.test/index.html'); pm.click('#ejemplo'); pm.wait_for_selector('#v-hoy .kpi')
    ancho = pm.evaluate('document.documentElement.scrollWidth')
    chequear(ancho <= 376, 'sin desborde en teléfono (' + str(ancho) + ' px)')
    pm.click('#t-nuevo'); pm.fill('#n-msg', '2 tazas azules'); pm.click('#n-leer')
    ancho = pm.evaluate('document.documentElement.scrollWidth')
    chequear(ancho <= 376, 'nuevo pedido sin desborde en teléfono (' + str(ancho) + ' px)')
    pm.screenshot(path=os.path.join(SAL, 'telefono.png'), full_page=True)

    chequear(not errores, 'sin errores en la consola' + (': ' + '; '.join(errores) if errores else ''))
    b.close()

print('\nCapturas en', SAL)
print('FALLAS: ' + str(len(fallas)) if fallas else 'Todo pasó')
raise SystemExit(1 if fallas else 0)
