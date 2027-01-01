#!/bin/bash
set -Eeuo pipefail
# Disposable emulator. Both builds use this runner's debug certificate.
# WebView's accessibility tree can be empty on the first cold start. Check
# the rendered DOM in ScanSmoke and check-scan.js, not a one-shot XML dump.
trap 'adb logcat -d -s ScanSmoke:I ScanCheck:I ScanUpdate:I chromium:E AndroidRuntime:E | tail -50' ERR
install_and_open(){
  adb logcat -c
  adb install -r "$1"
  adb shell am start -W -n org.scanflow.app/.ScanActivity --ez verifyScan true
  for i in {1..25}; do
    adb logcat -d -s ScanSmoke:I > /tmp/scan.log
    if grep -q ScanSmoke /tmp/scan.log; then break; fi
    sleep 1
  done
  cat /tmp/scan.log
  grep -F 'true,' /tmp/scan.log | grep -F "$2" | grep -F 'object' | grep -v false
  echo "PASS $2: Android library, version, export bridge, layout and camera action"
}
wait_for_scan(){
  local sent_home=no
  for i in {1..100}; do
    adb logcat -d -s ScanCheck:I > /tmp/sf-check.log
    if [[ "$sent_home" == no && "$1" == upgrade ]] && grep -q 'READY' /tmp/sf-check.log; then
      sent_home=yes
      adb shell input keyevent KEYCODE_HOME
      sleep 3
      adb shell am start -W --activity-single-top -n org.scanflow.app/.ScanActivity --ez verifyScan true
    fi
    if grep -qE 'PASS|FAIL' /tmp/sf-check.log; then break; fi
    sleep 2
  done
  cat /tmp/sf-check.log
  adb exec-out screencap -p > viewer.png
  grep -q 'PASS OSD' /tmp/sf-check.log
  if [[ "$1" == upgrade ]]; then test "$sent_home" = yes; fi
}
install_and_open previous/output/ScanFlow-4.0.8-test.apk 4.0.8
wait_for_scan original
adb shell am force-stop org.scanflow.app
install_and_open output/ScanFlow-4.0.10-test.apk 4.0.10
adb exec-out screencap -p > home.png
wait_for_scan upgrade
adb logcat -d -s ScanUpdate:I | grep 'PASS current'
