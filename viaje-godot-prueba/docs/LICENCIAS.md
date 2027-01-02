# Licencias y créditos

## Datos del mapa
- Calles, edificios, partes de edificio y lugares: © colaboradores de OpenStreetMap, licencia ODbL 1.0 (openstreetmap.org/copyright).
- Plantas de los edificios: EUBUCCO v0.1, ODbL 1.0 (eubucco.com). En España procede de la Dirección General del Catastro.
- Año de construcción y uso de los edificios, cuando constan: EUBUCCO v0.1, que en España los toma de la Dirección General del Catastro. Sirven para elegir el tipo de fachada.
- Relieve: MDT25 © Instituto Geográfico Nacional de España, CC BY 4.0.
- Color y tipo de las fachadas, toldos, bajos, señales, farolas y mobiliario: obtenidos de imágenes © colaboradores de Mapillary (https://www.mapillary.com), CC BY-SA 4.0. Las fotos no van en el juego; los datos derivados se publican con la misma licencia en la entrega `malaga-calle` del repositorio.
- Color medio de los tejados, arbolado y zonas verdes: medidos sobre la ortofoto PNOA máxima actualidad © Instituto Geográfico Nacional de España, CC BY 4.0. La foto no va en el juego.
- Comercios, señales, farolas, bancos, papeleras, destinos de las salidas y kilómetros de las carreteras: OpenStreetMap. No se usa ningún dato ni imagen de Google Maps.
- Los paquetes `malaga_*.mlg` son una base de datos derivada de OpenStreetMap y EUBUCCO, publicada también bajo ODbL 1.0.

## Código
- Tejados, medianeras, castillos y la forma de leer EUBUCCO (`world/malaga/edificios.gd`, `herramientas/geo/`) parten de **city-3d**, de Dani Marín:

```
MIT License

Copyright (c) 2026 Dani Marín

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- Las líneas de baloncesto, tenis y pádel (`rendering/campo.gdshader`) siguen las medidas de `pitches.ts` de city-3d.
- El Puente Nuevo de Ronda y el estadio de La Rosaleda están modelados con las piezas de city-3d (`herramientas/city-3d/tools/landmarks`); su planta y sus alturas son de OpenStreetMap (ODbL).
- Sculta (`herramientas/sculta/`): licencia MIT, incluida en su carpeta.

## Modelos, texturas y sonido
Hechos para este juego con las herramientas del repositorio. Los coches de policía llevan rotulación propia inspirada en las reales, sin escudos oficiales ni marcas de fabricante.
Las señales de tráfico siguen la forma y el color reglamentarios, dibujadas en `herramientas/texturas/senales.py`. Los rótulos de comercio son palabras genéricas: no corresponden al negocio real de cada local.

Autobús, tren, avión y barcos son modelos propios sin operador, compañía ni logotipo.

## Monumentos
Los modelos de Atarazanas, Ayuntamiento, el cubo del puerto, Teatro Romano y Colomares son interpretaciones propias y simplificadas. Los jefes y vecinos de la historia son personajes inventados.
Nombres y posiciones de OpenStreetMap (ODbL), completados con la lista de lugares de España de city-3d (OpenStreetMap y Wikidata, CC0).

## Líneas y horarios
- Autobuses: «Líneas y horarios bus (Google Transit)», Ayuntamiento de Málaga / EMT, CC BY 4.0. https://datosabiertos.malaga.eu
- Trenes: «Horarios de Cercanías» y «Horarios de alta velocidad, larga distancia y media distancia», Renfe Operadora, CC BY 4.0. https://data.renfe.com
Transformados: trazados ajustados a las calles y vías del juego, y solo un laborable, un sábado y un domingo. Ni la EMT ni Renfe participan en el juego ni lo avalan; los vehículos son modelos propios sin sus colores ni logotipos.
