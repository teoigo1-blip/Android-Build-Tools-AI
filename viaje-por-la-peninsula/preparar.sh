#!/bin/sh
# Mete las librerías dentro de la APK para que arranque sin depender de ellas en internet
set -e
cd app/src/main/assets
bajar() { curl -fsSL "$1" -o "$2"; sed -i "s#$1#$2#g" index.html; }
bajar https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js three.min.js
bajar https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js GLTFLoader.js
bajar https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js leaflet.min.js
bajar https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css leaflet.min.css
