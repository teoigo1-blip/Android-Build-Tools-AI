# Herramientas

## sculta
Modelado 3D por texto (tipo Blender sin ventana), de wrong-nebula, licencia MIT (ver `sculta/LICENSE`).
Copia de la versión 0.6.0 sin sus carpetas de pruebas, imágenes e investigación. Solo necesita Node.

    node herramientas/sculta/bin/sculta.mjs eval --scene -o modelo.glb --render vista.png --view quad modelo.sculta

Los modelos del proyecto están en `viaje-godot-prueba/modelos/` (`.sculta` es la fuente, `.glb` el resultado).

## city-3d
Mapa a modelo 3D, de Dani Marín, licencia MIT (ver `city-3d/LICENSE`); los datos de `data/extracts` son de OpenStreetMap (ODbL).
Copia completa salvo los extractos del resto del mundo: solo queda `data/extracts/spain`, que incluye decenas de edificios y monumentos de Málaga.
Añadido aquí: `tools/landmarks/models/estadio-la-rosaleda.ts`, el modelo de La Rosaleda. Para pasarlo al juego:

    cd herramientas/city-3d && bun install
    cd ../../viaje-godot-prueba/herramientas/modelos/estadio && bun exportar.ts estadio-la-rosaleda ../../../assets/3d/hito_rosaleda.glb

## visual-depth
Guía de técnicas de profundidad visual. El archivo recibido no trae licencia, así que aquí no se copia su texto: `visual-depth/README.md`
recoge, con palabras propias, qué técnicas se usan en el juego y dónde.
