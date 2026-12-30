#!/bin/sh
# Sonda temporal: una sola escena, vigilando si el emulador sigue vivo
adb install -r viaje-nativo/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb logcat > /tmp/l.txt &
timeout 60 adb shell am start -W -n es.javier.viaje/.MainActivity --ez prueba true --ei hora 1
for i in 1 2 3 4 5 6 7 8; do
  sleep 30
  if timeout 20 adb shell pidof es.javier.viaje; then echo "VIVO $i"; else echo "MUERTO $i"; break; fi
done
grep -E "Viaje|FATAL|AndroidRuntime|DEBUG  |lowmemorykiller|GLES|EGL|emuglGLES" /tmp/l.txt | tail -60
true
