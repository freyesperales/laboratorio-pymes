# Prueba en Chromium real (Playwright para Python): sirve esta carpeta bajo https://lab.test/ con page.route, sin servidor local.
# Uso: python pruebas-navegador.py [--ner]   (--ner descarga el modelo de 15 MB y prueba el detector)
import os, sys, zipfile, json, mimetypes, subprocess
from playwright.sync_api import sync_playwright

DIR = os.path.dirname(os.path.abspath(__file__))
import tempfile
FX = os.path.join(tempfile.gettempdir(), 'antes-de-pegar-pruebas')
os.makedirs(FX, exist_ok=True)
CON_NER = '--ner' in sys.argv

# Word mínimo
docx = os.path.join(FX, 'reclamo.docx')
with zipfile.ZipFile(docx, 'w') as z:
    z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Estimada Sra. Lucía Fernández:</w:t></w:r></w:p><w:p><w:r><w:t>Su DNI 12345678Z y su correo lucia.f@correo-ejemplo.es quedaron registrados.</w:t></w:r></w:p></w:body></w:document>')

errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(accept_downloads=True)
    # PDF de prueba generado por el propio Chromium
    pg0 = ctx.new_page(); pg0.set_content('<p>Contrato de arriendo</p><p>Arrendatario: Sr. Jorge Arancibia Soto, RUT 12.345.678-5, telefono +56 9 8765 4321.</p>')
    pdf = os.path.join(FX, 'contrato.pdf'); pg0.pdf(path=pdf); pg0.close()

    def servir(route):
        ruta = route.request.url.split('https://lab.test/', 1)[1].split('?')[0] or 'index.html'
        f = os.path.join(DIR, ruta.replace('/', os.sep))
        if not os.path.isfile(f): return route.fulfill(status=404, body='no')
        tipo = mimetypes.guess_type(f)[0] or 'application/octet-stream'
        if f.endswith('.js') or f.endswith('.mjs'): tipo = 'text/javascript'
        if f.endswith('.webmanifest'): tipo = 'application/manifest+json'
        route.fulfill(status=200, body=open(f, 'rb').read(), headers={'content-type': tipo})
    ctx.route('https://lab.test/**', servir)
    pg = ctx.new_page()
    pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto('https://lab.test/index.html')
    res = {}
    # 1) Excel: crear con SheetJS dentro de la página y subirlo
    pg.click('#t-archivos')
    xlsx = os.path.join(FX, 'clientes.xlsx')
    b64 = pg.evaluate("""async () => { await new Promise((ok,mal)=>{const s=document.createElement('script');s.src='vendor/xlsx-0.20.3.full.min.js';s.onload=ok;s.onerror=mal;document.head.appendChild(s);});
      const X=window.XLSX, wb=X.utils.book_new();
      X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['Nombre','Email','Monto'],['Martín Oyarzún','m.oyarzun@correo-ejemplo.cl',12990],['Rosario Valdivieso','r@correo-ejemplo.cl',45990]]),'Ventas');
      X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['otra']]),'Otra');
      return X.write(wb,{bookType:'xlsx',type:'base64'}); }""")
    import base64; open(xlsx, 'wb').write(base64.b64decode(b64))
    pg.set_input_files('#arch-in', xlsx)
    pg.wait_for_selector('text=Limpiar planilla', timeout=20000)
    res['xlsx_hojas'] = pg.locator('#arch-hoja option').count()
    pg.click('#arch-limpiar')
    prev = pg.inner_text('#v-archivos')
    res['xlsx_ok'] = '[PERSONA_1]' in prev and '[CORREO_1]' in prev and 'Oyarz' not in prev.split('Vista previa')[1] and '12990' in prev
    with pg.expect_download() as d: pg.click('#arch-xlsx')
    salida = d.value.path(); res['xlsx_descarga'] = os.path.getsize(salida) > 1000
    # Reponer la planilla descargada
    with pg.expect_download() as d2: pg.set_input_files('#arch-rep', salida)
    rep_b64 = pg.evaluate("async (b64) => { const X=window.XLSX; const wb=X.read(b64,{type:'base64'}); return JSON.stringify(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1})); }", base64.b64encode(open(d2.value.path(), 'rb').read()).decode())
    res['xlsx_repuesta'] = 'Martín Oyarzún' in rep_b64 and 'm.oyarzun@correo-ejemplo.cl' in rep_b64
    # 2) PDF
    pg.set_input_files('#arch-in', pdf)
    pg.wait_for_selector('#arch-a-limpiar', timeout=60000)
    res['pdf_texto'] = 'Arancibia' in pg.inner_text('#v-archivos')
    pg.click('#arch-a-limpiar')
    sal = pg.inner_text('#salida'); res['pdf_limpio'] = '[RUT_1]' in sal and '[TELEFONO_1]' in sal and 'Arancibia' not in sal
    # 3) Word
    pg.click('#t-archivos')
    pg.set_input_files('#arch-in', docx)
    pg.wait_for_selector('#arch-a-limpiar', timeout=60000)
    pg.click('#arch-a-limpiar')
    sal = pg.inner_text('#salida'); import re; res['docx_limpio'] = bool(re.search(r'\[DNI_\d+\]', sal)) and bool(re.search(r'\[CORREO_\d+\]', sal)) and 'Fernández' not in sal and '12345678Z' not in sal
    # 4) Equipo e informe
    pg.click('#t-equipo'); pg.click('#eq-ej'); res['equipo'] = 'Pendientes' in pg.inner_text('#v-equipo')
    pg.click('#t-registro'); res['informe'] = 'Informe de uso responsable de IA' in pg.inner_text('#informe')
    # 5) Detector opcional (descarga ~15 MB)
    if CON_NER:
        pg.click('#t-limpiar')
        pg.fill('#entrada', 'Necesito responder a Antonia, que pregunta por el cambio de talla. Lo vio Ignacio con Lucía Fernández.')
        pg.evaluate("document.getElementById('det-aj').open = true")
        pg.check('#ner')
        pg.wait_for_function("() => /agregó|no encontró|No se pudo/.test((document.getElementById('ner-estado')||{}).textContent||'')", timeout=280000)
        res['ner_estado'] = pg.inner_text('#ner-estado')
        res['ner_sugerencias'] = [x.strip() for x in pg.locator('.sug span').all_inner_texts()]
    b.close()
print(json.dumps(res, ensure_ascii=False, indent=1))
print('ERRORES DE CONSOLA:', errores)
fallas = [k for k, v in res.items() if v is False]
print('FALLAN:', fallas if fallas else 'ninguna')
sys.exit(1 if fallas or errores else 0)
