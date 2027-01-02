# Málaga Speed (Godot 4.7)

Conducción arcade, de noche y de día, por la provincia de Málaga, con calles y edificios de OpenStreetMap y relieve del IGN.
Tabla de control, contratos y parámetros: `docs/CONTRATOS.md`. APK: workflow **Viaje Godot (prueba)**.

- `herramientas/geo/` genera los paquetes por zona (workflow **Viaje Godot (datos de Málaga)**).
- `herramientas/modelos/hacer.sh` regenera coches y props con Sculta. `tuning.py` define los 12 coches de tuning (diseño propio, sin marcas); `herramientas/texturas/vinilos.py` dibuja sus vinilos.
- `herramientas/texturas/texturas.py` pinta las texturas propias.
- `herramientas/texturas/senales.py` dibuja señales, marcas viales y rótulos de comercio (palabras genéricas, sin marcas).
- `herramientas/sonido/sonido.py` sintetiza motores, efectos y música (sin muestras ajenas).

Límites conocidos: altura de edificio estimada donde no consta ni en OSM ni en el catastro; relieve de 25 m suavizado; los talleres, concesionarios y semáforos son los que figuran en OpenStreetMap.

Horarios: EMT Málaga y Renfe (CC BY 4.0). Mapa © colaboradores de OpenStreetMap (ODbL). Relieve: MDT25 © Instituto Geográfico Nacional de España (CC BY 4.0). Tejados y arbolado: ortofoto PNOA © IGN (CC BY 4.0). Plantas de edificios: EUBUCCO v0.1 (ODbL). Detalle en `docs/LICENCIAS.md`.
