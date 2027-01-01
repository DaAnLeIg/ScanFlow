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
lines=s.splitlines()
for i,line in enumerate(lines):
 if line.startswith(" ['Восстановление',"):
  lines[i]=" ['Восстановление','Сверни ScanFlow, чтобы сохранить новый PDF с датой и временем в имени. При совпадении добавится номер. При продолжении страницы добавятся в выбранный файл. Если запись прервётся, снова открой приложение. Проверь библиотеку и черновик. При принудительной остановке незавершённые кадры могут потеряться.'],"
 if line.startswith(" ['Решение проблем',"):
  lines[i]=" ['Решение проблем','Проверь доступ к камере и свободное место. Для обновления дождись обработки страниц, открой настройки и нажми «Обновить». Если есть новая версия, подтверди установку в Google Play. Если проверка не удалась, открой Google Play с помощью кнопки под сообщением. Не удаляй приложение и не очищай его данные.'],"
 if line.startswith(" ['Облако',"):
  lines[i]=" ['Облако','Открой меню документа → «Поделиться». Выбери приложение хранилища. В этой версии для Android нет автоматической синхронизации.'],"
 if line.startswith(" ['Конфиденциальность',"):
  lines[i]=" ['Конфиденциальность','Приложение хранит документы, параметры и черновики. Кадры камеры остаются в оперативной памяти. В PDF записываются обработанные страницы. Распознавание работает локально. При экспорте выбранный файл передаётся в указанное место или приложение. Удаление ScanFlow очистит локальную библиотеку.'],"
s='\n'.join(lines).replace('в памяти этого браузера','в памяти приложения')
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
# Android's packager strips .gz from assets. Match the URL requested by the
# offline worker explicitly, independent of Android Gradle Plugin behavior.
rm -f "$out"/ocr/lang/*.traineddata
bash stage-ocr.sh "$out/ocr"
gzip -df "$out"/ocr/lang/*.traineddata.gz
test -s "$out/ocr/lang/osd.traineddata"
