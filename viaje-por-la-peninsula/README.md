# Viaje por la Península

Juego de conducción por España y Portugal (datos de OpenStreetMap, IGN y relieve abierto).

- El juego está en `app/src/main/assets/index.html`.
- La APK la compila GitHub Actions (workflow **Viaje por la Península APK**): descarga el artefacto `viaje-por-la-peninsula-apk`.
- `preparar.sh` mete las librerías dentro de la APK durante la compilación.
- Los mapas necesitan internet. El modo realista usa la clave de Cesium ion de cada jugador (no se guarda en el repositorio).
- Cada compilación usa una firma de depuración nueva: para instalar una versión nueva puede hacer falta desinstalar la anterior.
