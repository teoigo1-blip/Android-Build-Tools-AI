# Málaga Nocturna (Godot 4.7)

Conducción arcade nocturna por calles reales de Málaga: centro, litoral y circunvalación (unos 10 × 8 km).
Contratos, dueños de carpetas y parámetros: `docs/CONTRATOS.md`. APK: workflow **Viaje Godot (prueba)**.

- `herramientas/geo/generar.py` crea las celdas desde OpenStreetMap (workflow **Viaje Godot (datos de Málaga)**).
- `herramientas/modelos/hacer.sh` regenera coches y props con Sculta.
- `herramientas/texturas/texturas.py` pinta las texturas propias.

Límites conocidos: terreno llano salvo pasos elevados; alturas de edificio estimadas cuando OSM no las trae; túneles dibujados como calle a nivel; árboles y farolas sin colisión; sin sonido todavía (las señales ya están).

Datos del mapa © colaboradores de OpenStreetMap, licencia ODbL.
