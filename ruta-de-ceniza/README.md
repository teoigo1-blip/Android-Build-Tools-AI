# Ruta de Ceniza 0.1.0

Prototipo jugable independiente inspirado en la premisa de la supervivencia en carretera.
Cuatro sectores de 1.250 metros, cinco vehículos, niebla, bandidos, drones y un miniboss.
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
