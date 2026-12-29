# Viaje por la Península (nativo)

Versión Android nativa (Java + OpenGL ES 3), sin WebView ni librerías externas.
La versión web sigue en `../viaje-por-la-peninsula/`.

- Compila GitHub Actions (workflow **Viaje nativo APK**), artefacto `viaje-nativo-apk`.
- El mismo workflow la arranca en un emulador y deja capturas en la rama `viaje-capturas`.
- Lo descargado (mapa, relieve, foto aérea) se guarda en el móvil y funciona sin conexión.

Pendiente respecto a la versión web: modo realista 3D (Cesium), importar coches .glb, mapa para tocar el destino,
túneles (tampoco están en la web).
