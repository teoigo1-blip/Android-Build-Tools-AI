# Recursos externos para juegos — By Abolafio

Catálogo de candidatos para integración incremental; no equivale a instalar dependencias. Antes de importar, fijar versión/commit, verificar licencia de código y assets por separado, mantener avisos de autoría y probar rendimiento Android 16 ARM64 y WASM donde corresponda.

## Dungeons Alliance
- [Cinderwake](https://github.com/nearbycoder/Cinderwake) — MIT comprobada en LICENSE. Prioridad: estudiar física de plataformas, combate, animación y render; preservar la identidad del juego.
- [Rapier](https://github.com/dimforge/rapier) — Apache-2.0 comprobada. Evaluar colisiones en una rama de pruebas.
- [Macroquad](https://github.com/not-fl3/macroquad) — candidato a render y controles; validar licencias y Android/WASM.
- [RL Engine](https://github.com/rudehn/rl-engine) — MIT/Apache-2.0 comprobadas. Evaluar componentes de generación procedural; no sustituir combate de acción por turnos.

## Earth Evolution
- [Godot Voxel](https://github.com/Zylann/godot_voxel) — MIT; evaluar terreno por sectores y LOD.
- [Voxel Engine](https://github.com/IgorKonovalov/voxel-engine) — evaluar render GPU; licencia pendiente.
- [VoxelCraft](https://github.com/BrendanH18/VoxelCraft) — evaluar generación procedural; licencia pendiente.
- [Bevy](https://github.com/bevyengine/bevy) — MIT/Apache-2.0; evaluar solo si mejora métricas.

## Micro Geometry
- [Open Hexagon](https://github.com/vittorioromeo/SSVOpenHexagon) — AFL-3.0 comprobada para código. Estudiar efectos y rotaciones; no importar música ni assets sin permiso específico. Conservar generación dinámica sin patrones.
- [Macroquad](https://github.com/not-fl3/macroquad) — evaluar latencia y controles táctiles.

## Recursos comunes
- [Pixelorama](https://github.com/Orama-Interactive/Pixelorama) — herramienta de producción de sprites.
- [Free Game Dev Assets](https://github.com/TMHSDigital/Free-Game-Dev-Assets) y [GameAssets ES](https://github.com/LRGolden/GameAssets-Es-links) — catálogos: verificar licencia de cada recurso original.
- [KayKit Dungeon Remastered](https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0) — validar licencia y utilidad artística.

## Criterios de aceptación
1. Priorizar Dungeons Alliance: seleccionar un subsistema y crear prueba aislada.
2. Comparar FPS, tiempo de fotograma, memoria, tamaño APK y estabilidad contra la versión previa.
3. Integrar únicamente con mejora demostrada, licencias compatibles y compilación correcta; documentar procedencia y versión.
4. Localizar los repositorios reales de Earth Evolution y Micro Geometry antes de modificar sus código. No crear duplicados ni reemplazar motores sin evaluación.

## Segunda revisión — recursos adicionales

### Niveles y gráficos
- [LDtk](https://github.com/deepnight/ldtk) — MIT comprobada; editor visual para diseñar niveles, colisiones y entidades 2D.
- [Tiled](https://github.com/mapeditor/tiled) — editor alternativo de mapas; comprobar licencia de integración.
- [Level Generator](https://github.com/sogh/level-generator) — MIT comprobada; generación procedural de salas y laberintos en Rust. Adaptar a plataformas y verificar que siempre exista ruta transitable.
- [Universal LPC Spritesheet Generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) — personajes por capas, ropa, equipo y animaciones. Licencias variables por capa; conservar créditos y seleccionar recursos compatibles.
- [2D Assets](https://github.com/Tiddybub/2d-assets) — catálogo de sprites, tiles y UI por género; declaración CC0 del repositorio comprobada, verificar procedencia individual.
- [Effekseer](https://github.com/effekseer/Effekseer) — MIT comprobada; editor de partículas y efectos 2D/3D; validar coste en móvil.

### Earth Evolution: rendimiento
- [Voxelize](https://github.com/voxelize/voxelize) — MIT comprobada; revisar optimización de mallas y sectores, incluyendo WASM.
- [block-mesh-rs](https://github.com/bonsairobo/block-mesh-rs) — algoritmos de mallas voxel; comprobar licencia antes de importar.
- [FastNoiseLite](https://github.com/Auburn/FastNoiseLite) — MIT comprobada; generar biomas, elevación y variaciones naturales de terreno.

### Audio y multijugador
- [Kira](https://github.com/tesselode/kira) — audio en Rust; evaluar mezcla y temporización de efectos musicales, licencia y soporte objetivo.
- [Renet](https://github.com/lucaspoffo/renet) — red multijugador en Rust; evaluar sesiones LAN de Micro Geometry y Dungeons Alliance, no exponer servicios públicos sin necesidad. Validar licencia y soporte móvil.

Prioridad adicional: LDtk + Level Generator + Effekseer para Dungeons Alliance; FastNoiseLite + block-mesh-rs para Earth Evolution; Kira + Renet para Micro Geometry. Todos son candidatos, no dependencias instaladas.
