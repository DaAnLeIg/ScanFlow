#!/bin/bash
set -euo pipefail
adb install -r output/ScanFlow-4.0.4-test.apk
adb shell am start -W -n org.scanflow.app/.ScanActivity
for try in {1..12};do
  adb shell uiautomator dump /sdcard/sf.xml >/dev/null || continue
  adb exec-out cat /sdcard/sf.xml > /tmp/sf.xml
  if grep -q 'Поиск документов' /tmp/sf.xml && grep -q 'Камера' /tmp/sf.xml && grep -q '4.0.4' /tmp/sf.xml;then
    echo "PASS: Android library, version and camera action"; exit 0
  fi
  sleep 2
done
head -c 2400 /tmp/sf.xml || true
adb logcat -d -s AndroidRuntime:E chromium:E | tail -50
exit 1
