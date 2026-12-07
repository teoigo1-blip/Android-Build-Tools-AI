# Abolafio Dev Tools — v0.1

Base reutilizable para diagnosticar compilaciones Android y administrar el catálogo común de recursos. Python 3.10+; sin dependencias externas.

Desde la raíz del repositorio:

```sh
python3 abolafio-dev-tools/abolafio.py doctor
python3 abolafio-dev-tools/abolafio.py catalog
python3 abolafio-dev-tools/abolafio.py apk path/to/app.apk --strict
python3 -m unittest discover -s abolafio-dev-tools -v
```

`doctor` informa qué herramientas están en PATH. `catalog` enumera enlaces únicos. `apk` inspecciona el ZIP y sus bibliotecas nativas, ABI y alineación ELF/ZIP de 16 KB. No firma, compila ni instala APK; tampoco reemplaza apksigner, zipalign ni las pruebas en dispositivos. Una APK solo Java puede carecer de bibliotecas nativas.

## Siguientes etapas

- Integrar comprobaciones en la CI Android existente, con SDK y NDK fijados.
- Validar una APK real de cada proyecto y registrar los fallos.
- Incorporar componentes comunes únicamente cuando superen tests, revisión de licencia y métricas de rendimiento.
- Mantener compatibilidad Android 10–16 y ARM64, sin romper las versiones actuales.

## CI Android

El workflow manual [Abolafio Android Build Check](../.github/workflows/abolafio-android-check.yml) compila Megamix y ASCII Video Studio con JDK 17, Gradle 8.9, SDK 35. Comprueba tests, APK, firma y alineación de 16 KB; publica APK debug e informe durante 7 días si las comprobaciones pasan. También se ejecuta al cambiar el propio workflow. No sustituye una prueba de instalación en Android 16 ARM64.
