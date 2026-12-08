# Ruta de Ceniza 0.2.0

Prototipo jugable independiente inspirado en la premisa de la supervivencia en carretera.
Cuatro sectores de 1.250 metros, seis vehículos, niebla, bandidos, drones y un miniboss.
La chatarra, aleación y células sirven para evolucionar el vehículo durante el viaje.
En los puestos se puede comprar, vender, intercambiar, mejorar la torreta o el motor y aceptar encargos.
El último puesto visitado se guarda en el dispositivo.

Aplicación Android sin permisos de red. El motor de juego e inventario está en Rust.
La actividad Android recibe una instantánea del motor, dibuja con Canvas y traduce los controles táctiles.

## Compilación en Linux

Instala JDK 17, Rust 1.91.1, Android SDK Platform 35, Build Tools 35.0.0 y NDK 28.2.13676358.
Añade los objetivos con `rustup target add aarch64-linux-android x86_64-linux-android`.
Define `ANDROID_SDK_ROOT` y `JAVA_HOME` y ejecuta `bash build-android.sh`.
El comando `cargo test --locked --manifest-path engine/Cargo.toml` ejecuta las pruebas del motor.

Guarda la clave generada en dist si vas a instalar futuras versiones como actualización.
GitHub Actions usa una clave de pruebas separada. Una instalación con otra firma requiere
reemplazar la aplicación, por lo que corresponde exportar o conservar la clave de la build usada.

## 0.2.0

- Seis vehículos originales modelados con Blender, proyectados en 3D en Android.
- Atlas de sprites generado a partir de las mallas, con iconos de botín y drones.
- Suspensión visual, dirección con inercia, dos niveles de adherencia y colisiones por barrido.
- Botín por enemigo y ofertas distintas de Ema, Nilo e Iria.
- Migración automática de puntos de control 0.1.0 al formato nuevo.

El APK incluye todo el arte. Para regenerarlo desde Linux, ejecuta desde esta carpeta
`blender -b -t 2 --python tools/crear_vehiculos.py` y luego
`python3 tools/crear_sprites.py` con Pillow instalado.
