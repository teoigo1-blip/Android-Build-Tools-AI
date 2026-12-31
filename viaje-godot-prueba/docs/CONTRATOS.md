# Contratos e informe de entrega · nocturna-1

## Carpetas y dueños
| Agente | Carpeta |
| --- | --- |
| Orquestador | `core/`, `main.*`, `project.godot`, `export_presets.cfg`, workflows, `docs/` |
| 1 Geo y mundo | `world/malaga/`, `datos/celdas/`, `herramientas/geo/` |
| 2 Física | `vehicle/physics/` |
| 3 Modelado | `assets/3d/`, `herramientas/modelos/` |
| 4 Render | `rendering/`, `herramientas/texturas/` |
| 5 Cámara y HUD | `ui/camera/` |
| 6 Tráfico y garaje | `gameplay/` |
| 7 QA | `tests/qa/` |

## Coche (.glb)
Metros, +Y arriba, morro a +Z, origen en el suelo. Izquierda del coche = +X. Nodos obligatorios:
`Body_Mesh Glass_Mesh Trim_Mesh Lights_Mesh Wheel_FL Wheel_FR Wheel_RL Wheel_RR Exhaust_L Exhaust_R Headlight_L Headlight_R Taillight_L Taillight_R Neon_Anchor Spoiler_Socket`.
Opcionales: `Spoiler_Mesh`, `Caliper_*`. Materiales: `paint glass lens trim chrome rim tail head tyre disc caliper plate`.

## Señales y capas
Señales: `core/eventos.gd`. Colisión: 1 suelo, 2 muros, 3 jugador, 4 tráfico.
Posición absoluta = posición local + `GestorCeldas.origen`.

## Parámetros
| Sistema | Valores |
| --- | --- |
| Celdas | 200 m; carga a 470 m, descarga a 640 m, 2 hilos, una etapa de montaje por fotograma |
| Origen flotante | salta al pasar de 1.000 m |
| Despeje de calzada | farolas 0,7 m; árboles 1,0 m; edificios 1,2 m |
| Marchas (corte) | 13, 22, 32, 43, 54, 70 m/s; sube al 97 %, baja al 72 % del tope anterior |
| Empuje / freno | 12,5 / 21 m/s²; máxima 61 m/s, con nitro 72 m/s |
| Derrape | desde 11 m/s con freno y giro > 0,35; agarre 9,5 → 1,9 |
| Muros | conserva la velocidad tangencial; pérdida = 30 % × (componente frontal)² |
| Rescate | 2,5 s pidiendo avanzar sin moverse 1,5 m |
| Cámara | 5,3 m atrás, 1,72 m de alto, esfera de 0,38 m; FOV 62° → 77° (+9° con nitro) |
| Niebla / exposición | exponencial 0,0052; 1,35 |
| VFX | 72 humos, 64 chispas, 420 tramos de huella, sin crear nodos en marcha |
| Tráfico | 14 coches; aparecen a 95 m o más (210 m si quedan delante); burbuja de 25 m |

## Prueba
`godot --headless --path . --fixed-fps 60 res://tests/qa/auto/pruebas.tscn`: física, cámara, suelo, reaparición y garaje. GitHub Actions no genera el APK si falla.
FPS en Android: **sin medir**. Se mide en el teléfono con Garaje → Prueba de FPS (60 s).
