# Contratos y tabla de control · nocturna-4

## Tabla de control del Orquestador
| Tanda | Agente | Archivos creados o cambiados |
| --- | --- | --- |
| 1 | Shaders, luz y rendimiento (`rendering/`) | `comun.gdshaderinc`, `asfalto`, `suelo`, `fachada`, `props`, `pintura`, `coche_trafico`, `cielo`, `horizonte` (`.gdshader`), `calidad.gd`, `noche.gd`, `materiales.gd`, `texturas/cubo.png`, `texturas/fachadas.png` |
| 1 | Física y colisiones (`vehicle/physics/`) | `coche_arcade.gd`, `caja_cambios.gd` |
| 2 | Geo y streaming (`world/malaga/`) | `almacen.gd`, `descargas.gd`, `gestor_celdas.gd`, `constructor_celda.gd`, `lote.gd`, `grafo.gd`, `horizonte.gd`, `herramientas/geo/extraer.py`, `herramientas/geo/provincia.py` |
| 2 | Catálogo y garaje (`assets/cars/`, `gameplay/garage/`) | `catalogo.json`, 20 carrocerías y 3 alerones `.glb`, `catalogo_coches.gd`, `fabrica_coches.gd`, `garaje.gd`, `herramientas/modelos/{coche,tuning}.py`, `herramientas/texturas/vinilos.py` |
| 2 | QA (`tests/qa/`) | `prueba_fps.gd`, `auto/pruebas.gd`, `auto/captura.gd` |
| — | Orquestador | `main.gd`, `project.godot`, `export_presets.cfg`, `ui/camera/hud.gd`, `ui/camera/mapa_ui.gd`, `gameplay/trafico.gd`, workflows |

## Contrato del coche (.glb)
Metros, +Y arriba, morro a +Z, origen en el suelo; izquierda = +X.
Propios: `Body_Mesh Glass Trim_Mesh Headlight Taillight Wheel_FL Wheel_FR Wheel_RL Wheel_RR Exhaust_L Exhaust_R Neon_Anchor Spoiler_Socket`.
Importados: `fabrica_coches.gd` reconoce los papeles por el nombre del nodo o del material (body/paint, glass/window, wheel/tire/rim, exhaust, tail, head…), corrige escala y orientación y crea los anclajes que falten.

## Catálogo (`assets/cars/catalogo.json`)
```json
{"id": "raiko_z", "nombre": "Raiko Z-Tune", "arquetipo": "jdm", "modelo": "res://assets/cars/jdm_turbo.glb",
 "stats": {"motor": 1.22, "vmax": 245, "agarre": 1.1, "derrape": 0.95, "peso": 1.08},
 "aspecto": {"pintura": "#c9ccd2", "acabado": "metalizado", "llantas": "#17171a", "aleron": "alto", "vinilo": 1, "vinilo_color": "#a30a0a", "neon": "#ffffff"}}
```
Otra entrada = otro coche; no hay que tocar código. `aleron`: vacío, `labio`, `alto` o `gt` (carbono). `vinilo`: 0 ninguno, 1 franjas, 2 lateral, 3 dos tonos, 4 cuña, 5 garras, 6 llamas, 7 rayo, 8 esquirlas, 9 ola (5-9 salen de `vinilos.png`). `vinilo_color2`, `faros` y `pinzas` son opcionales (color HTML). Un material llamado `carbon` recibe el tejido de carbono. `escala` es opcional.

## Mapa
- Celdas de 200 m con malla de alturas de 10 m; se reparten en seis paquetes `.mlg` por zona. La capital va en el APK, el resto se descarga de la publicación `malaga-datos-2` y queda en `user://zonas`.
- Lectura y construcción en hilos; el hilo principal monta una etapa por fotograma.
- Detalle: cornisas hasta 190 m, vegetación 250 m, farolas 270 m, edificios y calles 470 m, relieve lejano hasta 14 km.
- Posición absoluta = local + `GestorCeldas.origen` (salta cada 1.000 m). `y` son metros sobre el mar.

## Capas de colisión
1 suelo · 2 muros · 3 jugador · 4 tráfico · 5 postes y troncos (se esquivan, no frenan en seco).

## Rendimiento
- El mundo no usa luces del motor: farolas horneadas, cielo en forma cerrada y faros como un cono en el shader.
- `calidad.gd` mueve la resolución 3D entre 480 y 1440 líneas, el resplandor y el antialias: baja por debajo de 53 fps y prueba a subir tras 9 s por encima de 58,5.
- **Los fps en Android solo los da el teléfono**: Garaje → Prueba de FPS (60 s).

## Puerta de QA
`godot --headless --path . --fixed-fps 60 res://tests/qa/auto/pruebas.tscn`. GitHub Actions no genera el APK si falla.
