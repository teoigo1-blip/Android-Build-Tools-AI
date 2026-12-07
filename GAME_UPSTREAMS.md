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

## Tercera revisión — compilación Android nativa y APK

### Rust / Android NDK
- [cargo-ndk](https://github.com/bbqsrc/cargo-ndk) — compilar bibliotecas Rust para arm64-v8a e integrar con Gradle/JNI.
- [cargo-apk](https://github.com/rust-mobile/cargo-apk) — empaquetar aplicaciones Rust NativeActivity.
- [cargo-apk2](https://github.com/slint-ui/cargo-apk2) — alternativa de empaquetado Rust; evaluar compatibilidad.
- [android-activity](https://github.com/rust-mobile/android-activity) — ciclo de vida Android y eventos nativos.
- [ndk](https://github.com/rust-mobile/ndk) — bindings Rust del NDK.
- [cargo-quad-apk](https://github.com/not-fl3/cargo-quad-apk) — APK para Macroquad/Miniquad.
- [cargo-quad-apk fork](https://github.com/hoklims/cargo-quad-apk) — candidato para Rust moderno, revisar cambios antes de ejecutar.

### Compilación automatizada en GitHub Actions
- [setup-android](https://github.com/android-actions/setup-android) — SDK y herramientas Android.
- [setup-ndk](https://github.com/nttld/setup-ndk) — fijar NDK reproducible.
- [gradle/actions](https://github.com/gradle/actions) — configuración y caché Gradle.
- [setup-java](https://github.com/actions/setup-java) — JDK reproducible.
- [rust-toolchain](https://github.com/dtolnay/rust-toolchain) — Rust y targets de compilación.

### Compilar directamente desde teléfono ARM64
- [Termux packages](https://github.com/termux/termux-packages) — entorno de compilación local con herramientas nativas.
- [Termux NDK](https://github.com/Lzhiyong/termux-ndk) — toolchain NDK nativa aarch64; verificar versión y compatibilidad.
- [termux-android-build](https://github.com/Xtratter/termux-android-build) — referencia GPL-3.0 para Gradle/aapt2 ARM64; revisar manualmente scripts y no activar publicación o manejo de credenciales por defecto.
- [android-build-tools](https://github.com/lonelykonny/android-build-tools) — alternativa de compilación local ARM; preferir cadena nativa, no emulación.
- [termux-apkbuild](https://github.com/MBanucu/termux-apkbuild) — empaquetado APK/AAR sin Gradle; opción para proyectos simples.
- [Star2D](https://github.com/star4droid/Star2D) — editor Android de juegos basado en LibGDX/Box2D, con exportación APK; candidato para prototipos.

### Motores y ejemplos Android
- [SDL](https://github.com/libsdl-org/SDL) — C/C++, audio, controles y empaquetado Android.
- [raylib](https://github.com/raysan5/raylib) — motor ligero multiplataforma para juegos 2D/3D.
- [libGDX](https://github.com/libgdx/libgdx) — motor Java multiplataforma Android.
- [Godot](https://github.com/godotengine/godot) — motor y exportación Android.
- [Android NDK samples](https://github.com/android/ndk-samples) — referencias oficiales de compilación nativa.
- [Android games samples](https://github.com/android/games-samples) — ejemplos oficiales de juegos Android.
- [Oboe](https://github.com/google/oboe) — audio nativo de baja latencia. Incluye ejemplos RhythmGame y OboeDJ; aprovechar también en DJ si procede.

### Criterios de compilación
- Android 10–16, ABI arm64-v8a, target API según requisitos del proyecto, minSdk 29 si procede. Mantener compatibilidad de páginas de 16 KB con NDK r28+ y verificar APK y bibliotecas nativas. Referencia: https://developer.android.com/guide/practices/page-sizes .
- Preferir CI de GitHub con SDK, NDK, JDK y Rust fijados; evitar reinstalar tooling innecesario. Verificar los scripts y licencias antes de ejecutar; fijar acciones externas por SHA.
- Para compilación local en Realme ARM64, evaluar Termux y aapt2 ARM64 sin prometer compatibilidad hasta completar una prueba real.
- La incorporación efectiva requiere prueba build, firma debug, comprobación ABI y prueba en dispositivo. No registrar éxitos ni APK inexistentes.
