#!/bin/sh
# Instala, arranca, conduce un poco y guarda capturas y errores
mkdir -p capturas
adb install -r viaje-nativo/app/build/outputs/apk/debug/app-debug.apk
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n es.javier.viaje/.MainActivity --ez prueba true
sleep 150
adb exec-out screencap -p > capturas/1_inicio.png
# acelerar: pulsación larga sobre el botón de avanzar (abajo a la derecha)
adb shell input swipe 970 2160 970 2160 5000
adb exec-out screencap -p > capturas/2_conduciendo.png
# mirar a un lado
adb shell input swipe 300 1100 800 1100 400
adb exec-out screencap -p > capturas/3_lado.png
adb shell dumpsys meminfo es.javier.viaje | grep -E "TOTAL" | head -3 > capturas/memoria.txt
adb logcat -d | grep -E "AndroidRuntime|Viaje|FATAL|OutOfMemory" | tail -80 > capturas/log.txt
true
