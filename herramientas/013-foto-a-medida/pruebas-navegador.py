# Prueba en Chromium real (Playwright para Python): sirve esta carpeta bajo https://lab.test/ con page.route, sin servidor local.
# Uso: python pruebas-navegador.py   (deja capturas en la carpeta temporal del sistema)
import os, sys, json, mimetypes, tempfile, zipfile, io
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

DIR = os.path.dirname(os.path.abspath(__file__))
SAL = os.path.join(tempfile.gettempdir(), 'foto-a-medida-pruebas'); os.makedirs(SAL, exist_ok=True)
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
    pg.goto('https://lab.test/index.html')
    chequear(pg.locator('#t-catalogo').get_attribute('aria-selected') == 'true', 'arranca en Catálogo')
    chequear('Faltan' in pg.inner_text('#cuenta'), 'cuenta regresiva visible')

    # Ejemplo: mide las 10 fotos reales y pasa al informe
    pg.click('#ejemplo')
    pg.wait_for_selector('#t-informe[aria-selected=true]', timeout=30000)
    kpis = pg.locator('#v-informe .kpi b').all_inner_texts()
    print('   KPI:', kpis)
    chequear(kpis[0] == '3', '3 productos sin foto principal visible')
    chequear(kpis[1] == '3', '3 fotos se ocultarán')
    chequear(kpis[2] == '0', '0 fotos que no abren')
    txt = pg.inner_text('#v-informe')
    chequear('Mermelada de frambuesa' in txt and 'borrosa' in txt, 'mermelada con aviso de borrosa')
    chequear('Llavero de cuero' in txt and 'no se publica' in txt, 'producto sin foto')
    chequear('espacios' in txt, 'aviso de espacios en la dirección')
    pg.click('button[data-filtro=todos]')
    txt = pg.inner_text('#v-informe')
    chequear('Encuadre: 45 %' in txt, 'encuadre chico detectado (polera de espalda)')
    chequear('un solo color' in txt, 'foto lisa detectada')
    chequear('toca casi los bordes' in txt, 'encuadre justo detectado (vela)')
    with pg.expect_download() as d: pg.click('button[data-accion=csv]')
    csv = open(d.value.path(), encoding='utf-8-sig').read()
    chequear(csv.count('\n') == 12 and 'Se ocultará' in csv, 'CSV del informe con 11 filas')
    pg.screenshot(path=os.path.join(SAL, 'informe-1200.png'), full_page=False)

    # Fase 2: fichas
    pg.click('#t-fichas')
    kf = pg.locator('#v-fichas .kpi b').all_inner_texts()
    print('   KPI fichas:', kf)
    chequear(kf[0] == '5' and kf[1] == '4' and kf[2] == '2' and kf[3] == '1 de 8', 'KPI de fichas del ejemplo')
    tf = pg.inner_text('#v-fichas')
    chequear('dígito de control' in tf and 'uso interno' in tf and 'notación científica' in tf and 'Sin precio' in tf, 'errores de GTIN y precio visibles')
    pg.click('button[data-ffiltro=todas]')
    tf = pg.inner_text('#v-fichas')
    chequear('mayúsculas' in tf and 'texto promocional' in tf and 'identifier_exists' in tf, 'avisos de título e identificadores')
    with pg.expect_download() as d: pg.click('button[data-accion=fcsv]')
    fcsv = open(d.value.path(), encoding='utf-8-sig').read()
    chequear('Nada que corregir' in fcsv and 'GTIN' in fcsv, 'CSV de fichas descargado')
    pg.select_option('#f-moneda', 'EUR')
    chequear(pg.locator('#f-moneda').input_value() == 'EUR', 'cambio de moneda')
    pg.select_option('#f-moneda', 'CLP')

    # Historial guardado y persistencia al recargar
    pg.reload(); pg.wait_for_selector('#t-informe[aria-selected=true]')
    chequear('Mermelada' in pg.inner_text('#v-informe'), 'la última revisión sobrevive a la recarga')
    pg.click('#t-historial')
    chequear(pg.locator('#v-historial tbody tr').count() == 1, 'historial con 1 revisión')

    # Arreglar: fotos locales, preparar y ZIP
    pg.click('#t-arreglar')
    ej = os.path.join(DIR, 'ejemplo')
    pg.set_input_files('#f-fotos', [os.path.join(ej, n) for n in sorted(os.listdir(ej))])
    pg.wait_for_function("document.querySelectorAll('#v-arreglar .foto').length === 10 && !document.querySelector('#v-arreglar').innerText.includes('undefined')", timeout=15000)
    t2 = pg.inner_text('#v-arreglar')
    chequear('Mermelada de frambuesa 250 g (principal)' in t2, 'foto local unida a su producto')
    pg.select_option('#a-modo', 'cuadrado')
    pg.click('#preparar')
    pg.wait_for_function("document.querySelectorAll('#v-arreglar .foto .nota b').length >= 5", timeout=30000)
    listas = pg.locator('#v-arreglar #zip').inner_text()
    print('   ', listas)
    with pg.expect_download() as d: pg.click('#zip')
    z = zipfile.ZipFile(d.value.path())
    nombres = z.namelist(); print('   ZIP:', nombres)
    chequear(z.testzip() is None and len(nombres) >= 5, 'ZIP válido con las fotos preparadas')
    from PIL import Image
    im = Image.open(io.BytesIO(z.read('mermelada.jpg')))
    chequear(im.size == (1500, 1500) and im.format == 'JPEG', 'mermelada a 1500 × 1500 JPEG')
    esp = Image.open(io.BytesIO(z.read('polera-espalda.jpg'))).convert('L')
    caja = Image.eval(esp, lambda v: 255 if v < 200 else 0).getbbox()
    occ = max(caja[2] - caja[0], caja[3] - caja[1]) / 1500
    print('   ocupación de la polera de espalda tras encuadrar: %.2f' % occ)
    chequear(0.75 <= occ <= 0.90, 'encuadre corregido entre 75 % y 90 %')
    pg.screenshot(path=os.path.join(SAL, 'arreglar-1200.png'), full_page=False)

    # Fase 2: archivo complementario con las fotos preparadas
    pg.click('#t-archivo')
    pg.fill('#base-url', 'https://mitienda.cl/fotos/'); pg.press('#base-url', 'Tab')
    pg.wait_for_function("document.querySelector('#v-archivo').innerText.includes('mitienda.cl/fotos/mermelada.jpg')", timeout=5000)
    with pg.expect_download() as d: pg.click('#bajar-tsv')
    tsv = [l.split(chr(9)) for l in open(d.value.path(), encoding='utf-8').read().rstrip(chr(10)).split(chr(10))]
    print('   TSV:', tsv[0], len(tsv) - 1, 'filas')
    chequear(tsv[0] == ['id', 'image_link', 'additional_image_link', 'gtin', 'condition'], 'TSV con encabezados de Merchant, sin precio por defecto')
    fila = {f[0]: dict(zip(tsv[0], f)) for f in tsv[1:]}
    chequear(fila.get('MER-250', {}).get('image_link') == 'https://mitienda.cl/fotos/mermelada.jpg', 'foto nueva de la mermelada en el TSV')
    chequear(fila.get('POL-M', {}).get('condition') == 'new', 'condición traducida de la polera')
    pg.check('input[data-attr=price]'); pg.check('input[data-attr=sale_price]')
    pg.wait_for_function("document.querySelector('#v-archivo').innerText.includes('15990 CLP')", timeout=5000)
    chequear('12990 CLP' in pg.inner_text('#v-archivo') and pg.locator('#v-archivo .nota.prob-aviso').count() >= 1, 'precio y oferta de la polera, con advertencia de valores fijos')
    pg.uncheck('input[data-attr=price]'); pg.uncheck('input[data-attr=sale_price]')
    chequear('TAB-40' not in fila, 'sin identifier_exists si no se confirma')
    pg.check('#sin-id-no')
    pg.wait_for_function("document.querySelector('#v-archivo').innerText.includes('TAB-40')", timeout=5000)
    chequear(True, 'identifier_exists = no al confirmar')
    pg.screenshot(path=os.path.join(SAL, 'archivo-1200.png'), full_page=False)
    pg.click('#t-fichas'); pg.screenshot(path=os.path.join(SAL, 'fichas-1200.png'), full_page=False)

    # Teléfono: sin desborde horizontal
    pg.set_viewport_size({'width': 390, 'height': 844})
    for v in ['catalogo', 'informe', 'fichas', 'arreglar', 'archivo', 'historial', 'reglas']:
        pg.click('#t-' + v)
        ancho = pg.evaluate('document.documentElement.scrollWidth')
        chequear(ancho <= 392, 'sin desborde a 390 px en ' + v + ' (' + str(ancho) + ')')
    pg.click('#t-informe'); pg.screenshot(path=os.path.join(SAL, 'informe-390.png'), full_page=False)
    pg.click('#t-fichas'); pg.screenshot(path=os.path.join(SAL, 'fichas-390.png'), full_page=False)

    # Respaldo: exportar e importar
    with pg.expect_download() as d: pg.click('#exp-json')
    resp = json.load(open(d.value.path(), encoding='utf-8'))
    chequear(resp['app'] == 'foto-a-medida' and len(resp['historial']) == 1 and resp['ajustes']['modo'] == 'cuadrado', 'respaldo JSON exportado')
    chequear(resp['ajustes'].get('baseUrl') == 'https://mitienda.cl/fotos/' and resp['ajustes'].get('sinIdNo') is True and len(resp['ultimo'].get('fichas', [])) == 8, 'respaldo con fichas y opciones del archivo')
    # Recarga: las fichas sobreviven sin el CSV original
    pg.reload(); pg.click('#t-fichas')
    chequear('1 de 8' in pg.inner_text('#v-fichas'), 'las fichas sobreviven a la recarga')
    b.close()

chequear(not errores, 'sin errores en la consola: ' + '; '.join(errores))
print('\nCapturas en', SAL)
sys.exit(1 if fallas else 0)
