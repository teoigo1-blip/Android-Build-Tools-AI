# Profundidad visual en Málaga Nocturna

Notas propias de este proyecto, hechas tras leer la guía «visual-depth». No es una copia: el original no trae licencia.

| Idea | Dónde está en el juego |
|---|---|
| Luz que rebota entre cielo y suelo | `ambiente()` en `rendering/comun.gdshaderinc` |
| Sombra de contacto | mancha bajo cada coche (`coche_visual.gd`) |
| Texturas por ruido, distintas en cada pieza | asfalto, fachadas, tejas y césped (`rendering/*.gdshader`) |
| Mezcla de materiales con borde irregular | terreno (`suelo.gdshader`) y desgaste del césped (`campo.gdshader`) |
| Reflejos en suelo mojado | `asfalto.gdshader` |
| Bruma que cambia de tono con la distancia | `noche.gd` |
| Partículas con tope | lluvia, humo y chispas |
| Muelles en lo que cuelga del movimiento | suspensión del coche y cámara |
| Curva de tono filmada | `noche.gd` |

Descartadas por coste en móvil: oclusión ambiental en pantalla, niebla volumétrica, reflejos planos reales y dispersión bajo la superficie.
