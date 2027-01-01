#!/bin/bash
set -euo pipefail
out=android/mobile/src/main/assets
mkdir -p "$out" android/mobile/src/main/res/drawable-nodpi
cp icons/icon-512.png android/mobile/src/main/res/drawable-nodpi/scanflow.png
cp -r icons index.html style.css studio.js app.js export.js geometry.js geometry-worker.js manifest.webmanifest release.json PRIVACY.md android/mobile/native.js "$out/"
python3 - "$out" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
p=root/'index.html'
s=p.read_text()
s=s[:s.index("<script>if ('serviceWorker'")]+'<script src="native.js"></script></body></html>'
s=s.replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; media-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'">""")
p.write_text(s)
p=root/'studio.js'
s=p.read_text().replace("['Камера устройства',()=>$('nativeCamera').click()],","")
s=s.replace("['Облачное хранение',"+s.split("['Облачное хранение',")[-1].split("\n")[0],"['Облачное хранение','Отправь документ через меню «Поделиться» в установленное приложение облачного хранилища.'],") if "['Облачное хранение'," in s else s
p.write_text(s)
PY
for f in "$out"/*.js; do node --check "$f"; done
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm install --prefix "$tmp" --ignore-scripts --omit=optional --no-save pdfjs-dist@5.4.296
src="$tmp/node_modules/pdfjs-dist"
mkdir -p "$out/pdfjs/build"
cp "$src"/build/{pdf,pdf.worker}.mjs "$out/pdfjs/build/"
cp -R "$src"/{cmaps,standard_fonts,wasm,LICENSE} "$out/pdfjs/"
bash stage-ocr.sh "$out/ocr"
