# OpenGame — integración de desarrollo

Conservar Rust como fuente de verdad de físicas, combate y progresión. OpenGame es una herramienta externa de autoría, no una dependencia de ejecución de Android.

## Instalación en un entorno Codex con terminal
Seguir https://github.com/nexu-io/opengame/blob/main/docs/opengame-setup.md . Instalar Studio y MCP en un entorno separado con Node.js 22.18+, Git y Git LFS. No almacenar claves API en Git. No contratar servicios de pago sin autorización.

## Contrato de integración
- Exportar arte original PNG con transparencia, atlas y metadatos de animación; audio OGG/WAV con licencia documentada.
- Mantener recursos de cada bioma separados y validar dimensiones, fotogramas y licencias antes de incorporar.
- Usar las pruebas de OpenGame para prototipos web compatibles; mantener cargo test como autoridad del motor Rust.
- No reemplazar el motor por plantillas JavaScript ni Unity. No declarar Android/WASM compilados hasta verificar artefactos.
- Priorizar demo jugable con controles táctiles, combate, jefe y una ruta completa.

Estado: configuración documentada; instalación, conexión MCP y ejecución de agentes pendientes de un entorno compatible.
