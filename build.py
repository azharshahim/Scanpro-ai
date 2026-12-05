#!/usr/bin/env python3
"""Assemble ScanPro AI en un index.html autonome (CSS/JS inlinés, libs vendor locales)."""
import pathlib, re, datetime, json, hashlib, base64

R = pathlib.Path(__file__).parent

def b64(algo, data):
    return base64.b64encode(hashlib.new(algo, data).digest()).decode()

# Source unique de la version : package.json (injectée dans index.html, sw.js et window.ScanPro.version).
VERSION = json.loads((R/'package.json').read_text(encoding='utf-8'))['version']
# Empreintes SRI des bibliothèques JS de vendor/ (utilisées par le repli CDN).
SRI = {f: 'sha384-' + b64('sha384', (R/'vendor'/f).read_bytes())
       for f in ['tesseract.min.js', 'jspdf.umd.min.js', 'pdf-lib.min.js', 'pdf.min.js', 'jszip.min.js']}
css = (R/'src/style.css').read_text(encoding='utf-8')
core = (R/'src/core.js').read_text(encoding='utf-8').replace('/*__VENDOR_SRI__*/{}', json.dumps(SRI, indent=2))
vision = (R/'src/vision.js').read_text(encoding='utf-8')
app = (R/'src/app.js').read_text(encoding='utf-8').replace('__APP_VERSION__', VERSION)
views = (R/'src/views.js').read_text(encoding='utf-8')
ui = (R/'src/ui.js').read_text(encoding='utf-8')
sw = (R/'src/sw.js').read_text(encoding='utf-8').replace('__APP_VERSION__', VERSION)
shell = (R/'src/shell.html').read_text(encoding='utf-8')

import re
def _no_preload(js):
    # Le préchargeur d'images de Chromium analyse parfois le texte d'un script inline comme du HTML
    # (selon la découpe réseau) et requête « /${src} ». On écrit « src » en \x73rc dans les gabarits <img> :
    # la valeur JS est identique, mais le balayeur ne voit plus d'attribut src.
    return re.sub(r'(<img\b[^>`]*?)\bsrc=(["\']?\$\{)', lambda m: m.group(1) + '\\x73rc=' + m.group(2), js)
core, vision, app, views, ui = (_no_preload(s) for s in (core, vision, app, views, ui))

def inline_hash(src):
    # Le navigateur hache exactement le texte entre <script> et </script>.
    return "'sha256-" + b64('sha256', ('\n' + src + '\n').encode('utf-8')) + "'"

REG = """if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}"""
hashes = ' '.join(inline_hash(s) for s in (core, vision, app, views, ui, REG))
# Politique de sécurité : aucun script externe hors repli CDN, pas d'objet/embed, pas de formulaire sortant.
CSP = ("default-src 'self'; "
       f"script-src 'self' 'wasm-unsafe-eval' {hashes} https://cdn.jsdelivr.net blob:; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
       "connect-src 'self' https://cdn.jsdelivr.net data: blob:; worker-src 'self' blob:; media-src 'self' blob:; "
       "object-src 'none'; base-uri 'self'; form-action 'none'")

html = f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5">
<meta http-equiv="Content-Security-Policy" content="{CSP}">
<meta name="theme-color" content="#0B1B34">
<meta name="description" content="ScanPro AI — scanner de documents Android : caméra, OCR français/anglais, PDF, 100 % local.">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>ScanPro AI — Scanner &amp; OCR</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon-192.png">
<style>
{css}
</style>
</head>
<body>
{shell}
<script src="vendor/tesseract.min.js"></script>
<script src="vendor/jspdf.umd.min.js"></script>
<script src="vendor/pdf-lib.min.js"></script>
<script src="vendor/pdf.min.js"></script>
<script src="vendor/jszip.min.js"></script>
<script>
{core}
</script>
<script>
{vision}
</script>
<script>
{app}
</script>
<script>
{views}
</script>
<script>
{ui}
</script>
<script>
{REG}
</script>
</body>
</html>
"""
(R/'index.html').write_text(html, encoding='utf-8')
(R/'sw.js').write_text(sw, encoding='utf-8')
print('version', VERSION, '— index.html', len(html), 'octets —', datetime.datetime.now().strftime('%H:%M:%S'))
