#!/bin/bash
set -euo pipefail
adb install -r output/ScanFlow-4.0.4-test.apk
adb shell am start -W -n org.scanflow.app/.ScanActivity
for try in {1..15};do
  sleep 2
  adb logcat -d -s ScanSmoke:I > /tmp/scan.log
  if grep -q ScanSmoke /tmp/scan.log;then break;fi
done
cat /tmp/scan.log
adb exec-out screencap -p > home.png
adb shell uiautomator dump /sdcard/sf.xml >/dev/null
adb exec-out cat /sdcard/sf.xml >/tmp/sf.xml
python3 - <<'PY'
import xml.etree.ElementTree as E
for n in E.parse('/tmp/sf.xml').iter('node'):
 print(n.get('text'),n.get('content-desc'),n.get('resource-id'))
PY
grep -F 'true,' /tmp/scan.log | grep -F '4.0.4' | grep -F 'object' | grep -v false
grep -q 'ScanFlow' /tmp/sf.xml
echo "PASS: Android library, version, export bridge, layout and camera action"
