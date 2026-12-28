# Kilómetro 0: registro de cambios

## v13 (28/12/2026)
- Relieve (normal maps) en fachadas, piedra, tejados, asfalto y aceras, y brillo suave en cristales.
- Tono de color cinematográfico (ACES) en perfiles Medio y Alto.
- Perfiles gráficos Bajo / Medio / Alto. Antes: sombras 2048 y píxel x2 siempre; ahora Medio por defecto.
- Resolución automática para mantener la fluidez, y contador de fps opcional.
- Ruedas que giran y dirigen en los coches incluidos (no en los .glb importados).
- Humo de neumáticos al frenar fuerte o girar rápido (no en modo realista).

## Pruebas
- Sintaxis comprobada con node --check.
- Simulación en Node (three.js, mapas y Google sustituidos por dobles): carga de zonas, conducción,
  cambio de ciudad, entrada y salida del modo realista, los tres perfiles y el humo.
- NO probado: aspecto visual, rendimiento real ni compilación de shaders en un móvil.

## Pendiente
- Túneles, descarga de zonas para jugar sin conexión, APK.
- Bloom, reflejos planos, niebla volumétrica, tráfico y peatones.

## Versión anterior
versiones/km0_v12.html
