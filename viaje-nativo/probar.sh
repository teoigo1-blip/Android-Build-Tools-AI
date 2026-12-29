#!/bin/sh
# Instala y prueba varias escenas, guardando capturas y errores
mkdir -p capturas
P=es.javier.viaje
adb install -r viaje-nativo/app/build/outputs/apk/debug/app-debug.apk
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
foto() { adb exec-out screencap -p > capturas/$1.png; }
abrir() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez prueba true "$@"; }
abrir --ei hora 1
sleep 200; foto 1_centro
abrir --ei hora 0 --ef lat 36.705 --ef lon -4.442
sleep 130; foto 2_avenida
abrir --ei hora 0 --ei coche 8 --ef mira 1.4
sleep 60; foto 3_coche_lado
abrir --ei hora 0 --ei coche 6 --ef mira 0.55
sleep 45; foto 4_coche_detras
abrir --ei hora 0 --ez tunel true
sleep 75; foto 5_tunel
abrir --ez realista true
sleep 40; foto 6_realista
adb shell dumpsys meminfo $P | grep -E "TOTAL" | head -3 > capturas/memoria.txt
adb logcat -d | grep -E "AndroidRuntime: (FATAL|java|[[:space:]]+at )|E AndroidRuntime|Viaje|FATAL|OutOfMemory|chromium.*ERROR" | grep -v "am.Am\|commands" | tail -80 > capturas/log.txt
true
