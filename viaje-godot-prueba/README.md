# Viaje Godot (prueba de motor)

Alameda Principal de Málaga de noche con el mismo coche del juego nativo (modelo 9), hecho en Godot 4.7.2 para comparar aspecto y FPS. No sustituye a `viaje-nativo`.

- Sin tocar la pantalla el coche circula solo; al tocar pasa a control manual.
- Luz de farolas precalculada al arrancar; reflejos del suelo mojado simulados.
- Mapa © colaboradores de OpenStreetMap (ODbL). `herramientas/mapa.py` lo regenera.

## prueba-2
- Coche deportivo, palmeras y farolas propios, hechos con `herramientas/sculta` (fuentes en `modelos/`).
- Cámara más cercana y dos luces que solo iluminan el coche.
- Una de cada tres posiciones de árbol de OSM se dibuja como palmera (aproximado: OSM no da la especie).
- Revisado con capturas en ordenador; sin probar en teléfono.
