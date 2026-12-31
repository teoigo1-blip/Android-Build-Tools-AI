# Viaje por la Península (nativo)

Versión Android nativa (Java + OpenGL ES 3), sin WebView ni librerías externas.
La versión web sigue en `../viaje-por-la-peninsula/`.

- Compila GitHub Actions (workflow **Viaje nativo APK**), artefacto `viaje-nativo-apk`.
- El mismo workflow la arranca en un emulador y deja capturas en la rama `viaje-capturas`.
- Lo descargado (mapa, relieve, foto aérea) se guarda en el móvil y funciona sin conexión.

## 3.0

- Carreras contra la IA (1 a 7 rivales) marcando las calles en el mapa.
- Multijugador en la misma wifi: uno es anfitrión y los demás se unen (hasta 8). Puertos TCP 47800 y UDP 47801.
- Nitro, derrape, huellas de neumático.
- Garaje: color, acabado metalizado, neón, faldones, alerón, lunas, pegatinas, llantas y color del nitro.
- 11 coches genéricos (no son réplicas de marcas).
- El mapa carga 5x5 zonas y permite descargar una ciudad antes de correr.
- Tejados y campo con el color de la foto aérea; fachadas encaladas en el sur.

Sin probar en móviles reales: el multijugador entre dos teléfonos.

## 3.2

- Alturas de los edificios medidas con láser: modelo MDSn de edificación (2,5 m) del IGN, pedido por zonas a su servicio WCS y guardado en el móvil.
- Perfil de los puentes a partir del modelo de superficie de 5 m; si no lo ve, se estima.
- Datos de la primera cobertura LiDAR: lo construido después no aparece medido. Solo España.

## 3.3
- Seis coches nuevos: Muscle V8, Descapotable, Hot hatch RS, Berlina deportiva, Pick-up e Hiperdeportivo (17 en total) y más variedad en el tráfico.
- Pintura con barniz y reflejos; árboles con hojas recortadas; fachadas de oficina y de ladrillo; asfalto con grano.
- Desenfoque de velocidad, líneas, sacudida de cámara, humo al derrapar y chispas al chocar.
- Cuentarrevoluciones con marcha, puntos por derrapar y por pasar rozando.
- Sonido nuevo (motor de seis marchas, turbo, escape, ruedas, golpes, cuenta atrás) y música sintetizada en las carreras.

## 3.4
- Texturas de ruido Perlin generadas al arrancar y reutilizadas por los sombreadores.
- Brillos según la rugosidad del material (GGX) y oclusión ambiental en calidad alta.
- Tres capas de fondo con paralaje, sombras bajo los demás coches, polvo, hojas y pavesas, chispas que rebotan y estelas de los pilotos.
- Micropausa en los choques, botones con textura metálica y marcador animado.

## 3.8

**Sin verificar en marcha:** la prueba en emulador se apaga a los pocos segundos con 3.7/3.8 (3.6 sí la completó). Probar en un móvil antes de darla por buena.

- Juego siempre apaisado, con HUD nuevo: minimapa compacto, posición y calle a la izquierda; velocímetro con nitro en curva abajo a la derecha; botones al 60 %.
- Cámara: se eleva en cambios de rasante, baja bajo los puentes, se abre al derrapar; campo de visión según velocidad; desenfoque y líneas solo por encima de 160 km/h.
- Contra el tráfico el coche resbala por el costado en lugar de clavarse.
- Llamas de escape suaves, chispas como trazos finos y humo según el ángulo de derrape.
- Farolas cálidas (#FFB86C) con halo y más separadas de la calzada; cielo nocturno degradado; más niebla de noche; flechas luminosas en las curvas de carrera (sustituyen a las balizas azules).

## 3.7

Solo coches (jugador, rivales, tráfico e importados):

- Sombreador propio: pintura metálica con barniz, cristal tintado, goma, llantas, pilotos con lente y núcleo, faros.
- Cubemap de ciudad (según la hora) solo para sus reflejos.
- Sombra de contacto, neón difuminado, resplandor de freno, haces y destellos como calcos.
- `.glb`: materiales según los nombres de material, malla y nodo, y suavizado de normales a 42°.

## 3.6

- Fachadas modulares por kit: popular, centro histórico, ensanche, moderno e industrial, con variantes por edificio (tono, huecos, contraventanas, ladrillo, luces nocturnas).
- Zócalo, miradores, terrazas con peto de cristal, portones de nave y azoteas según el kit. Humedad y suciedad en la base.
- Todo procedural a partir de OSM/IGN; sin imágenes de Google. El kit se deduce de etiquetas, altura, huella y posición: es una aproximación, no la fachada real.

## 3.5
- Rendimiento: sin pasada de reflejos; entorno en cubemap; mapa troceado en bloques de 100 m con distancia de dibujo; sombras de 1024; sin oclusión ambiental; tope de 1280 líneas.
- Cámara que no se pega a paredes ni deja coches delante; el tráfico no aparece cerca.
- Roce tangencial en paredes, marcha atrás solo tras parar, marchas con histéresis y vuelta automática a la calle.
- Sin estelas de pilotos; neón recogido; horizontal; márgenes de la cámara frontal; minimapa nuevo; cornisas, toldos y marquesinas.
