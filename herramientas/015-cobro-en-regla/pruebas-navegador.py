# Prueba en Chromium real (Playwright para Python): sirve esta carpeta bajo https://lab.test/ con page.route, sin servidor local.
# Uso: python pruebas-navegador.py   (deja capturas en la carpeta temporal del sistema)
import os, mimetypes, tempfile
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

DIR = os.path.dirname(os.path.abspath(__file__))
SAL = os.path.join(tempfile.gettempdir(), 'cobro-en-regla-pruebas'); os.makedirs(SAL, exist_ok=True)
errores, fallas = [], []
def chequear(cond, nombre):
    print(('ok ' if cond else 'FALLA ') + nombre)
    if not cond: fallas.append(nombre)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(accept_downloads=True, viewport={'width': 1200, 'height': 900})
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin='https://lab.test')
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
    chequear('Todavía no tienes facturas' in pg.inner_text('#v-hoy'), 'estado vacío con indicación')

    # Ejemplo de Chile
    pg.click('#ejemplo')
    pg.wait_for_selector('#v-hoy .kpi')
    kpis = pg.locator('#v-hoy .kpi b').all_inner_texts()
    print('   KPI Chile:', kpis)
    chequear(kpis[0].startswith('$'), 'montos en pesos')
    chequear(pg.locator('#v-hoy .item').count() >= 3, 'lista de acciones de hoy')
    pg.screenshot(path=os.path.join(SAL, 'hoy-chile.png'), full_page=True)
    chequear('Plazo de reclamo abierto' in pg.inner_text('#v-hoy'), 'fase 2: aviso de los 8 días para reclamar (Chile)')

    # Abrir la factura más atrasada y revisar el desglose
    pg.locator('#v-hoy [data-abrir]').first.click()
    pg.wait_for_selector('#dlg[open]')
    txt = pg.inner_text('#dlg')
    chequear('Comisión fija 1 %' in txt, 'desglose con comisión del 1 % (Chile)')
    chequear('Ley 19.983' in pg.input_value('#d-txt') or 'Hola' in pg.input_value('#d-txt'), 'mensaje preparado')
    pg.select_option('#d-tipo', 'intereses')
    chequear('2 ter' in pg.input_value('#d-txt'), 'requerimiento chileno cita el art. 2 ter')
    chequear(pg.get_attribute('#d-wa', 'href').startswith('https://wa.me/'), 'enlace de WhatsApp')
    pg.click('#d-copiar')
    pg.wait_for_timeout(300)
    chequear('mensaje copiado' in pg.inner_text('#dlg') or 'Requerimiento con intereses' in pg.inner_text('#dlg'), 'gestión anotada al copiar')
    pg.screenshot(path=os.path.join(SAL, 'detalle-chile.png'))
    pg.click('#d-total')
    pg.wait_for_timeout(200)
    chequear('Pagada' in pg.inner_text('#dlg'), 'marcar pagada')
    pg.click('#dlg-cerrar')

    # Cambiar a España y cargar el ejemplo español
    pg.click('#t-reglas')
    pg.select_option('#n-pais', 'ES')
    pg.click('#f-neg button[type=submit]')
    chequear('10,15 %' in pg.inner_text('#v-reglas') and '10,40 %' in pg.inner_text('#v-reglas'), 'tasas del BOE precargadas')
    pg.click('#ejemplo')
    pg.wait_for_selector('#v-hoy .kpi')
    kpis = pg.locator('#v-hoy .kpi b').all_inner_texts()
    print('   KPI España:', kpis)
    chequear(kpis[0].endswith('€'), 'montos en euros')
    chequear('120,00 €' not in kpis[2] and kpis[2].endswith('€'), 'interés y costes de cobro sumados')
    pg.screenshot(path=os.path.join(SAL, 'hoy-espana.png'), full_page=True)
    # la que tiene requerimiento enviado debe proponer la negociación previa
    chequear('negociación' in pg.inner_text('#v-hoy'), 'propone la negociación previa en España')
    btn = pg.locator('#v-hoy [data-tipo=masc]')
    chequear(btn.count() == 1, 'botón de propuesta de negociación')
    btn.first.click()
    pg.wait_for_selector('#dlg[open]')
    chequear('30 días naturales' in pg.input_value('#d-txt'), 'propuesta con plazo de 30 días naturales')
    chequear('Costes de cobro (art. 8)' in pg.inner_text('#dlg'), 'desglose con 40 € (España)')
    pg.screenshot(path=os.path.join(SAL, 'detalle-espana.png'))
    pg.click('#dlg-cerrar')

    # Nueva factura con validación
    pg.click('#t-nueva')
    pg.click('#f-fac button[type=submit]')
    chequear('Falta el cliente' in pg.inner_text('#f-err'), 'validación visible')
    pg.fill('#fi-cliente', 'Cliente Prueba'); pg.fill('#fi-numero', '9001'); pg.fill('#fi-emision', '2026-01-02'); pg.fill('#fi-vence', '2026-04-15'); pg.fill('#fi-monto', '1.000,00')
    pg.click('#f-fac button[type=submit]')
    chequear('60 días' in pg.inner_text('#msg'), 'aviso de plazo pactado mayor a 60 días')
    chequear('Cliente Prueba' in pg.inner_text('#v-facturas'), 'factura nueva en la lista')

    # Filtros y búsqueda
    pg.fill('#busca', 'prueba')
    chequear(pg.locator('#v-facturas tbody tr').count() == 1, 'búsqueda filtra')

    # Importar CSV
    pg.click('#t-importar')
    pg.set_input_files('#imp-csv', os.path.join(DIR, 'muestras', 'facturas-espana.csv'))
    pg.wait_for_selector('#imp-ok')
    chequear('4 facturas listas' in pg.inner_text('#imp-res') and 'Fila 6' in pg.inner_text('#imp-res'), 'revisión previa del CSV')
    pg.click('#imp-ok')
    chequear('4 facturas importadas' in pg.inner_text('#msg'), 'importación')

    # Clientes y ley
    pg.click('#t-clientes'); chequear('Distribuidora Norte' in pg.inner_text('#v-clientes'), 'tabla de clientes')
    pg.click('#t-ley'); chequear('Ley Orgánica 1/2025' in pg.inner_text('#v-ley'), 'página de la ley')

    # Exportaciones
    with pg.expect_download() as d: pg.click('#exp-csv')
    chequear(d.value.suggested_filename.endswith('.csv'), 'exporta CSV')
    with pg.expect_download() as d: pg.click('#exp-ics')
    chequear(d.value.suggested_filename.endswith('.ics'), 'exporta calendario')
    with pg.expect_download() as d: pg.click('#exp-json')
    ruta = os.path.join(SAL, 'respaldo.json'); d.value.save_as(ruta)

    # Persistencia y restauración
    pg.reload(); pg.wait_for_selector('#v-hoy .kpi')
    chequear(pg.locator('#v-hoy .kpi').count() == 4, 'los datos siguen tras recargar')
    pg.click('#borrar'); chequear('Todavía no tienes facturas' in pg.inner_text('#v-hoy'), 'borrar todo')
    pg.set_input_files('#imp-json', ruta); pg.wait_for_timeout(300)
    chequear('Respaldo importado' in pg.inner_text('#msg'), 'importa el respaldo')

    # ---------- Fase 2 ----------
    # Estado de cuenta imprimible
    pg.click('#t-clientes')
    pg.locator('#v-clientes [data-ec]').first.click()
    pg.wait_for_selector('#impresion .doc')
    chequear('Estado de cuenta' in pg.inner_text('#impresion') and 'Totales' in pg.inner_text('#impresion'), 'fase 2: estado de cuenta por cliente')
    pg.evaluate("document.body.classList.add('imprimiendo-doc')"); pg.emulate_media(media='print')
    vis = pg.evaluate("[getComputedStyle(document.querySelector('main')).display, getComputedStyle(document.querySelector('#impresion')).display, getComputedStyle(document.querySelector('#imp-print').parentElement).display]")
    chequear(vis == ['none', 'block', 'none'], 'fase 2: al imprimir solo sale el documento ' + str(vis))
    pg.pdf(path=os.path.join(SAL, 'estado-de-cuenta.pdf'), format='A4')
    pg.emulate_media(media='screen'); pg.evaluate("document.body.classList.remove('imprimiendo-doc')")
    pg.screenshot(path=os.path.join(SAL, 'estado-de-cuenta.png'), full_page=True)
    # Liquidación de intereses desde la ficha
    pg.click('#t-facturas'); pg.fill('#busca', 'Distribuidora')
    pg.locator('#v-facturas [data-abrir]').first.click(); pg.wait_for_selector('#dlg[open]')
    pg.click('#d-liq')
    pg.wait_for_selector('#impresion .doc')
    chequear('Liquidación de intereses' in pg.inner_text('#impresion') and 'Fórmula por tramo' in pg.inner_text('#impresion'), 'fase 2: liquidación de intereses imprimible')
    pg.click('#imp-cerrar'); chequear(pg.locator('#impresion').is_hidden(), 'fase 2: cerrar el documento')
    # Cobro en lote
    pg.click('#t-lote')
    n = pg.locator('#v-lote .lote-item').count()
    chequear(n >= 1, 'fase 2: mensajes del lote (' + str(n) + ')')
    pg.screenshot(path=os.path.join(SAL, 'lote.png'), full_page=True)
    pg.locator('#v-lote [data-l-marcar]').first.click()
    chequear('Anotado' in pg.inner_text('#msg') and pg.locator('#v-lote .lote-item').count() == n - 1, 'fase 2: anotar un mensaje del lote')
    # Importadores
    pg.click('#t-importar'); pg.click('#imp-ej-sii'); pg.wait_for_selector('#imp-ok')
    t2 = pg.inner_text('#imp-res')
    chequear('Registro de Compras y Ventas' in t2 and '4 facturas listas' in t2 and 'nota de crédito' in t2.lower() and 'Chile' in t2, 'fase 2: importa el registro del SII')
    pg.click('#imp-ej-aeat'); pg.wait_for_selector('#imp-ok')
    t3 = pg.inner_text('#imp-res')
    chequear('Libro registro de facturas expedidas' in t3 and '3 facturas listas' in t3, 'fase 2: importa el libro de la AEAT')

    # Teléfono
    m = ctx.new_page(); m.set_viewport_size({'width': 390, 'height': 844}); m.goto('https://lab.test/index.html')
    m.wait_for_selector('#v-hoy .kpi')
    ancho = m.evaluate('document.documentElement.scrollWidth')
    chequear(ancho <= 392, 'sin desborde horizontal en teléfono (' + str(ancho) + ' px)')
    m.screenshot(path=os.path.join(SAL, 'telefono.png'), full_page=True)
    b.close()

chequear(not errores, 'sin errores en la consola' + ('' if not errores else ': ' + ' | '.join(errores[:3])))
print('\nCapturas en', SAL)
print('FALLAS:' if fallas else 'Todo bien.', fallas if fallas else '')
raise SystemExit(1 if fallas else 0)
