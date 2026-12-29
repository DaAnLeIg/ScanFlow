#!/usr/bin/env bash
# Build reproducible, same-origin OCR assets; no document leaves the device.
set -euo pipefail
out="${1:?output directory}"
mkdir -p "$out/lang" "$out/licenses"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
npm install --prefix "$tmp" --no-save --ignore-scripts --no-fund --no-audit --fetch-retries=2 tesseract.js@7.0.0 tesseract.js-core@7.0.0
js="$tmp/node_modules/tesseract.js"
core="$tmp/node_modules/tesseract.js-core"
cp "$js/dist/tesseract.min.js" "$js/dist/worker.min.js" "$out/"
cp "$core/tesseract-core-lstm.js" "$core/tesseract-core-lstm.wasm" "$out/"
cp "$core/tesseract-core.js" "$core/tesseract-core.wasm" "$out/"
# Orientation-only (OSD), no full recognition needed for PDF.
curl -fsSL --retry 2 --max-time 100 "https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/osd.traineddata" -o "$tmp/osd.traineddata"
gzip -n -c "$tmp/osd.traineddata" > "$out/lang/osd.traineddata.gz"
gzip -t "$out/lang/osd.traineddata.gz"
cp "$js/LICENSE.md" "$out/licenses/Tesseract.js.txt"
cp "$core/LICENSE" "$out/licenses/Tesseract-core.txt"
cp "$js/dist/"*.LICENSE.txt "$out/licenses/"
# Include every language advertised in the UI, all from pinned public packages.
langs=(eng rus heb ara chi_sim ukr fra deu spa por jpn kor)
for lang in "${langs[@]}"; do
  (
    file="$out/lang/$lang.traineddata.gz"
    path="@tesseract.js-data/$lang@1.0.0/4.0.0_best_int/$lang.traineddata.gz"
    curl -fsSL --retry 2 --max-time 100 "https://cdn.jsdelivr.net/npm/$path" -o "$file" ||
      curl -fsSL --retry 2 --max-time 100 "https://unpkg.com/$path" -o "$file"
    gzip -t "$file"
  ) &
done
failed=0
for job in $(jobs -p); do wait "$job" || failed=1; done
test "$failed" = 0
for lang in "${langs[@]}"; do test -s "$out/lang/$lang.traineddata.gz"; done
printf '%s\n' 'Language models: https://github.com/tesseract-ocr/tessdata_best (Apache-2.0), distributed by @tesseract.js-data under version 1.0.0.' > "$out/licenses/language-models.txt"
printf '%s\n' 'Orientation model: https://github.com/tesseract-ocr/tessdata/tree/4.1.0 (Apache-2.0).' >> "$out/licenses/language-models.txt"
