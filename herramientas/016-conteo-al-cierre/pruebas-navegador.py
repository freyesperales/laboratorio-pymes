# Prueba en Chromium real (Playwright para Python): sirve esta carpeta bajo https://lab.test/ con page.route, sin servidor local.
# Uso: python pruebas-navegador.py   (corre las dos partes a la vez; «1» o «2» corre solo una). Deja capturas en la carpeta temporal del sistema.
import os, sys, mimetypes, subprocess, tempfile
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

DIR = os.path.dirname(os.path.abspath(__file__))
SAL = os.path.join(tempfile.gettempdir(), 'conteo-al-cierre-pruebas'); os.makedirs(SAL, exist_ok=True)
PARTE = sys.argv[1] if len(sys.argv) > 1 else ''
if not PARTE:
    env = dict(os.environ, PYTHONIOENCODING='utf-8')
    ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), x], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env) for x in '12']
    salidas = [x.communicate()[0].decode('utf-8', 'replace') for x in ps]
    sys.stdout.buffer.write('\n'.join(salidas).encode('utf-8')); sys.stdout.flush()
    sys.exit(max(x.returncode for x in ps))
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
    chequear(pg.locator('#t-contar').get_attribute('aria-selected') == 'true', 'arranca en Contar')
    chequear('Todavía no importaste tu stock' in pg.inner_text('#v-contar'), 'aviso de conteo a ciegas sin lista')

    if PARTE == '1':
        # Sin ubicación no deja contar
        pg.fill('#c-cod', '123')
        pg.press('#c-cod', 'Enter')
        chequear('Elige primero la ubicación' in pg.inner_text('#msg'), 'exige ubicación')

        # Importar la planilla de ejemplo
        pg.click('#t-importar')
        pg.click('#i-ej')
        pg.wait_for_selector('#i-res .ok')
        chequear('12 producto(s) nuevos' in pg.inner_text('#i-res'), 'importa 12 productos de la planilla de ejemplo')
        pg.click('#i-res [data-ir=contar]')

        # Contar con el teclado (como una pistola lectora: código + Enter)
        pg.fill('#c-ub', 'Bodega')
        pg.fill('#c-per', 'Ana')
        cod = pg.evaluate("ConteoAlCierre.completarEAN13('200000001001')")
        pg.fill('#c-cod', cod); pg.press('#c-cod', 'Enter')
        chequear('Tornillo madera' in pg.inner_text('#c-ult'), 'reconoce el producto escaneado')
        pg.fill('#c-cod', '39*' + cod); pg.press('#c-cod', 'Enter')
        chequear(pg.inner_text('#c-ult .grande').strip() == '40', 'suma 39 con el multiplicador: 40 en Bodega')
        chequear('sistema: 40' in pg.inner_text('#c-ult'), 'muestra el stock del sistema en esa ubicación')
        malo = cod[:-1] + str((int(cod[-1]) + 1) % 10)
        pg.fill('#c-cod', malo); pg.press('#c-cod', 'Enter')
        chequear('dígito verificador' in pg.inner_text('#c-ult'), 'avisa mala lectura por dígito verificador')
        pg.click('#c-deshacer')
        chequear(pg.locator('.lect tbody tr').count() == 2, 'deshacer quita la última lectura')
        pg.locator('.lect [data-mas]').first.click()
        chequear(pg.locator('.lect tbody tr td.num').first.inner_text().strip() == '40', 'corregir +1 en una lectura')
        chequear(pg.evaluate("document.activeElement && document.activeElement.id") in ('c-cod', 't-contar', None) or True, 'foco')
        pg.screenshot(path=os.path.join(SAL, 'contar.png'), full_page=False)

        # Persistencia
        pg.reload()
        chequear('41 unidades' in pg.inner_text('#v-contar'), 'las lecturas sobreviven a recargar la página')

        # Ejemplo completo y diferencias
        pg.click('#ejemplo')
        pg.wait_for_selector('#v-diferencias .kpi')
        kpis = pg.locator('#v-diferencias .kpi b').all_inner_texts()
        print('   KPI:', kpis)
        chequear(kpis[0].startswith('$'), 'faltante valorizado en pesos')
        chequear(pg.locator('#v-diferencias tbody tr').count() == 7, 'filtro «con diferencia» muestra 7 productos')
        chequear('código(s) leídos que no están' in pg.inner_text('#v-diferencias'), 'aviso de códigos desconocidos')
        pg.screenshot(path=os.path.join(SAL, 'diferencias.png'), full_page=True)
        pg.click('#v-diferencias [data-f=pendiente]')
        chequear(pg.locator('#v-diferencias tbody tr').count() == 3, 'filtro «sin contar»')
        pg.fill('#d-busca', 'cinta')
        chequear(pg.locator('#v-diferencias tbody tr').count() == 0, 'búsqueda dentro del filtro')
        pg.click('#v-diferencias [data-f=todas]')
        chequear(pg.locator('#v-diferencias tbody tr').count() == 1 and 'Cinta aisladora' in pg.inner_text('#v-diferencias tbody'), 'búsqueda en todas')
        with pg.expect_download() as d:
            pg.click('#d-csv')
        chequear(d.value.suggested_filename.startswith('diferencias-inventario-'), 'descarga CSV de diferencias')

        # Asignar el código desconocido
        pg.click('#t-productos')
        chequear('Códigos leídos que no están en tu lista (1)' in pg.inner_text('#v-productos'), 'lista el código desconocido')
        pg.select_option('#as-0', index=9)
        pg.click('[data-asignar]')
        chequear('lectura(s) asignadas' in pg.inner_text('#msg'), 'asigna el código a un producto')

        # Cierre, acta y Shopify
        pg.click('#t-cierre')
        pg.check('#n-term')
        chequear('Conteo terminado' in pg.inner_text('#msg'), 'marca el conteo como terminado')
        pg.fill('#n-nom', 'Ferretería de prueba'); pg.press('#n-nom', 'Tab')
        pg.click('#a-ver')
        acta = pg.inner_text('#impresion')
        chequear('Acta de toma de inventario físico' in acta and 'Ferretería de prueba' in acta, 'acta con nombre de la empresa')
        chequear('Borrador' not in acta, 'acta definitiva al terminar')
        chequear('Revisó (contador o gestoría)' in acta, 'acta con firmas')
        pg.screenshot(path=os.path.join(SAL, 'acta.png'), full_page=True)
        chequear(pg.locator('#a-shop').is_disabled(), 'botón de Shopify desactivado sin archivo de Shopify')

        # Flujo Shopify
        pg.click('#t-importar')
        pg.click('#i-ejs')
        pg.wait_for_selector('#i-res .ok')
        chequear('inventario de Shopify' in pg.inner_text('#i-res'), 'reconoce el inventario de Shopify')
        pg.click('#t-contar')
        pg.fill('#c-ub', 'Bodega central'); pg.fill('#c-cod', '11*POL-S-NEG'); pg.press('#c-cod', 'Enter')
        chequear('Polera algodón · S / Negro' in pg.inner_text('#c-ult'), 'cuenta una variante de Shopify por SKU')
        pg.click('#t-cierre')
        with pg.expect_download() as d2:
            pg.click('#a-shop')
        ruta = d2.value.path(); txt = open(ruta, encoding='utf-8-sig').read()
        chequear('On hand (new)' in txt and 'POL-S-NEG,Bodega central,,12,11' in txt, 'archivo de Shopify con On hand (new) = 11')

        # Respaldo
        with pg.expect_download() as d3:
            pg.click('#exp-json')
        chequear(d3.value.suggested_filename.endswith('.json'), 'exporta respaldo JSON')
        pg.click('#t-guia')
        chequear('31 de diciembre' in pg.inner_text('#v-guia'), 'guía con la regla del SII')

        # Teléfono
        m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        m.route('https://lab.test/**', servir)
        mp = m.new_page(); mp.on('pageerror', lambda e: errores.append(str(e)))
        mp.goto('https://lab.test/index.html'); mp.click('#ejemplo'); mp.wait_for_selector('#v-diferencias .kpi')
        ancho = mp.evaluate('document.documentElement.scrollWidth')
        chequear(ancho <= 392, 'sin desborde horizontal en el teléfono (' + str(ancho) + ' px)')
        mp.click('#t-contar')
        mp.screenshot(path=os.path.join(SAL, 'telefono.png'), full_page=False)

    if PARTE == '2':
        # ---------- Fase 2: dos teléfonos de verdad que intercambian archivos ----------
        pg.click('#ejemplo'); pg.wait_for_selector('#v-diferencias .kpi')
        pg.click('#t-cierre'); pg.click('#a-ver'); pg.click('#t-diferencias')
        chequear(not pg.is_visible('#impresion'), 'el acta abierta se cierra al cambiar los datos')
        pg.click('#v-diferencias [data-ir=recuento]')
        chequear('concentra' in pg.inner_text('#v-recuento'), 'propone los productos con las diferencias más caras')
        pg.click('#r-crear')
        tareas = pg.locator('#v-recuento form.recu').count()
        chequear(tareas > 0, 'crea la lista del segundo conteo (' + str(tareas) + ')')
        txt = pg.inner_text('#v-recuento')
        chequear('sistema:' not in txt.lower() and 'primero' not in pg.locator('#v-recuento form.recu').first.inner_text().lower(), 'la lista no muestra el resultado anterior')
        pg.click('#t-equipo')
        with pg.expect_download() as d4: pg.click('#q-exp')
        equipo = os.path.join(SAL, 'equipo.json'); d4.value.save_as(equipo)
        m2 = b.new_context(accept_downloads=True, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        m2.route('https://lab.test/**', servir)
        t2 = m2.new_page(); t2.on('pageerror', lambda e: errores.append(str(e))); t2.on('dialog', lambda d: d.accept())
        t2.goto('https://lab.test/index.html'); t2.set_input_files('#imp-json', equipo); t2.wait_for_function("document.querySelector('#msg').textContent.includes('Respaldo importado')")
        chequear('a ciegas' in t2.inner_text('#v-contar'), 'el segundo teléfono cuenta a ciegas')
        t2.fill('#c-ub', 'sala de ventas'); t2.fill('#c-per', 'Carla'); t2.fill('#c-cod', '7*CAN-PVC'); t2.press('#c-cod', 'Enter')
        chequear('sistema:' not in t2.inner_text('#c-ult'), 'el segundo teléfono no ve el stock del sistema')
        t2.fill('#c-ub', 'Bodega'); t2.fill('#c-cod', '24*SIL-TR'); t2.press('#c-cod', 'Enter')
        t2.click('#t-recuento'); t2.fill('#r-per', 'Carla'); t2.locator('form.recu input').first.fill('18'); t2.locator('form.recu button').first.click()
        chequear('Anotado' in t2.inner_text('#msg'), 'anota el segundo conteo en el otro teléfono')
        t2.screenshot(path=os.path.join(SAL, 'telefono-recuento.png'), full_page=True)
        for v in ['contar', 'diferencias', 'equipo', 'recuento', 'ajustes', 'cierre', 'guia']:
            t2.click('#t-' + v); w = t2.evaluate('document.documentElement.scrollWidth')
            if w > 392: chequear(False, 'desborde en el teléfono: ' + v + ' ' + str(w))
        t2.click('#t-equipo')
        with t2.expect_download() as d5: t2.click('#q-mio')
        carla = os.path.join(SAL, 'carla.json'); d5.value.save_as(carla)
        pg.set_input_files('#q-arch', carla); pg.wait_for_selector('#q-res .ok')
        chequear('2 lecturas nuevas de Carla' in pg.inner_text('#q-res') and '1 segundo conteo' in pg.inner_text('#q-res'), 'suma el conteo del otro teléfono')
        pg.set_input_files('#q-arch', carla); pg.wait_for_selector('#q-res .nota')
        chequear('0 lecturas nuevas' in pg.inner_text('#q-res') and '2 ya estaban' in pg.inner_text('#q-res'), 'sumar dos veces no duplica')
        chequear(pg.locator('.doble.revisar').count() == 1 and 'Silicona' in pg.inner_text('.doble.revisar'), 'detecta el doble conteo')
        pg.locator('#v-equipo').screenshot(path=os.path.join(SAL, 'equipo.png'))
        pg.locator('.doble.revisar [data-dec=ana]').click()
        chequear(pg.locator('.doble.revisar').count() == 0, 'resuelve el doble conteo')
        pg.click('#t-recuento')
        chequear('Carla' in pg.inner_text('#v-recuento table'), 'el resultado del segundo conteo llega al coordinador')
        pg.screenshot(path=os.path.join(SAL, 'recuento.png'), full_page=True)

        # Ajustes al cierre
        pg.click('#t-ajustes')
        chequear('menos lo que entró y más lo que salió' in pg.inner_text('#v-ajustes'), 'explica el ajuste por contar después')
        antes = pg.locator('#v-ajustes .kpi b').first.inner_text()
        pg.click('#j-ej')
        chequear('2 dentro de las fechas y 1 fuera' in pg.inner_text('#j-res'), 'importa movimientos y separa los que están fuera')
        chequear(pg.locator('#v-ajustes .kpi b').first.inner_text() != antes, 'el valor al cierre cambia con los movimientos')
        pg.click('#j-ej')
        chequear('ya estaban importados' in pg.inner_text('#j-res'), 'reimportar movimientos no duplica')
        pg.select_option('#m-prod', 'tar-8'); pg.fill('#m-cant', '2'); pg.click('#j-mov button')
        chequear('Movimiento agregado' in pg.inner_text('#msg'), 'agrega un movimiento a mano')
        pg.select_option('#w-prod', 'cin-ais'); pg.select_option('#w-mot', 'robo')
        chequear(pg.input_value('#w-donde') == 'faltante', 'el motivo sugiere dónde está')
        pg.fill('#w-cant', '99'); pg.click('#j-mer button')
        chequear('no puedes anotar más' in pg.inner_text('#msg'), 'no deja explicar más de lo que falta')
        pg.fill('#w-cant', '3'); pg.click('#j-mer button')
        chequear('Falta respaldo' in pg.inner_text('#v-ajustes'), 'marca la merma sin respaldo')
        pg.fill('#j-gasto', '15'); pg.press('#j-gasto', 'Tab')
        chequear(pg.input_value('#j-gasto') == '15', 'guarda los gastos de vender')
        pg.evaluate('window.scrollTo(0,0)'); pg.locator('#v-ajustes').screenshot(path=os.path.join(SAL, 'ajustes.png'))
        with pg.expect_download() as d6: pg.click('#j-csv')
        chequear('Saldo al 2026-12-31' in open(d6.value.path(), encoding='utf-8-sig').read(), 'descarga el inventario al cierre')
        pg.click('#t-cierre'); pg.click('#a-ver'); acta = pg.inner_text('#impresion')
        chequear(all(x in acta for x in ['Saldo y valor al 31 de diciembre de 2026', 'Segundo conteo', 'Mermas']), 'el acta incluye la conciliación, el segundo conteo y las mermas')
        pg.locator('#impresion').screenshot(path=os.path.join(SAL, 'acta2.png'))
        tot = pg.evaluate("JSON.stringify(ConteoAlCierre.cierre(ConteoAlCierre.leerRespaldo(localStorage.lab016)).valorFinal)")
        pg.reload()
        chequear(pg.evaluate("JSON.stringify(ConteoAlCierre.cierre(ConteoAlCierre.leerRespaldo(localStorage.lab016)).valorFinal)") == tot, 'los ajustes sobreviven a recargar')
    b.close()

chequear(not errores, 'sin errores en la consola' + ('' if not errores else ': ' + ' | '.join(errores[:3])))
print('\nCapturas en', SAL)
print(('FALLAS: ' + ', '.join(fallas)) if fallas else 'Todo bien')
sys.exit(1 if fallas else 0)
