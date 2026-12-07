#!/usr/bin/env python3
"""Builds site/index.html (the Home Screen app) from src/."""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
app = (root / 'src/app.html').read_text()
app = app.replace('/*CORE*/', (root / 'src/core.js').read_text())
app = app.replace('/*LEVELS*/', (root / 'src/levels.js').read_text())
pwa = '''<meta name="theme-color" content="#f5c38c">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Curbside">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">'''
sw = "if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }"
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'site'
out.mkdir(exist_ok=True)
(out / 'index.html').write_text(app.replace('<!--PWA-->', pwa).replace('/*SW*/', sw))
print('built', len(app))
