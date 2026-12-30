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
abrir --ei hora 0 --ei coche 16 --ef mira 1.4
sleep 60; foto 3_coche_lado
abrir --ei hora 0 --ei coche 11 --ef mira 0.55
sleep 45; foto 4_coche_detras
abrir --ei hora 0 --ez tunel true
sleep 75; foto 5_tunel
abrir --ez realista true
sleep 40; foto 6_realista
abrir --ei hora 1 --ei coche 9 --es tuning 1,1,2,1,2,2,3,1,1,0 --ef mira 0.55 --ez carrera true
sleep 75; foto 7_carrera
abrir --ei hora 2 --ei coche 10 --es tuning 4,1,3,1,3,1,2,2,2,1 --ef mira 0.3 --ez nitro true
sleep 70; foto 8_nitro_noche
abrir --ei hora 0 --ei coche 12 --ez garaje true
sleep 60; foto 9_garaje
abrir --ei hora 0 --ef lat 36.7170 --ef lon -4.4245 --ef mira 1.2
sleep 120; foto 10_puente
abrir --ei hora 0 --ef lat 37.2650 --ef lon -4.4106
sleep 120; foto 11_pueblo
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
abrir --ei hora 1 --ei coche 9 --es tuning 1,1,2,1,2,2,3,1,1,0
sleep 90; foto 12_horizontal
adb shell settings put system user_rotation 0
adb shell dumpsys meminfo $P | grep -E "TOTAL" | head -3 > capturas/memoria.txt
adb logcat -d | grep -E "AndroidRuntime: (FATAL|java|[[:space:]]+at )|E AndroidRuntime|Viaje|FATAL|OutOfMemory|chromium.*ERROR" | grep -v "am.Am\|commands" | tail -80 > capturas/log.txt
true
