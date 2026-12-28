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
sleep 200; foto 1_atardecer
adb shell input swipe 970 2160 970 2160 6000; foto 2_conduciendo
abrir --ei hora 2
sleep 60; foto 3_noche
abrir --ei hora 0 --ez lluvia true
sleep 60; foto 4_dia_lluvia
abrir --ei hora 0 --ez tunel true
sleep 75; foto 5_tunel
abrir --ei hora 1 --ez mapa true
sleep 45; foto 6_mapa
adb push viaje-nativo/pruebas/coche.glb /data/local/tmp/coche.glb
adb shell run-as $P mkdir -p files
adb shell run-as $P cp /data/local/tmp/coche.glb files/coche.glb
abrir --ei hora 0 --ez modelo true
sleep 60; foto 7_coche_importado
abrir --ez realista true
sleep 40; foto 8_realista
adb shell dumpsys meminfo $P | grep -E "TOTAL" | head -3 > capturas/memoria.txt
adb logcat -d | grep -E "AndroidRuntime: (FATAL|java|[[:space:]]+at )|E AndroidRuntime|Viaje|FATAL|OutOfMemory|chromium.*ERROR" | grep -v "am.Am\|commands" | tail -80 > capturas/log.txt
true
