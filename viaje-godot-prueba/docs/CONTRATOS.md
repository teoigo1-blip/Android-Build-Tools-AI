# Contratos y tabla de control · speed-15

## Tabla de control del Orquestador
| Tanda | Agente | Archivos creados o cambiados |
| --- | --- | --- |
| 1 | Shaders, luz y rendimiento (`rendering/`) | `comun.gdshaderinc`, `asfalto`, `suelo`, `fachada`, `props`, `pintura`, `coche_trafico`, `cielo`, `horizonte` (`.gdshader`), `calidad.gd`, `noche.gd`, `materiales.gd`, `texturas/cubo.png`, `texturas/fachadas.png` |
| 1 | Física y colisiones (`vehicle/physics/`) | `coche_arcade.gd`, `caja_cambios.gd` |
| 2 | Geo y streaming (`world/malaga/`) | `almacen.gd`, `descargas.gd`, `gestor_celdas.gd`, `constructor_celda.gd`, `lote.gd`, `grafo.gd`, `horizonte.gd`, `herramientas/geo/extraer.py`, `herramientas/geo/provincia.py` |
| 2 | Catálogo y garaje (`assets/cars/`, `gameplay/garage/`) | `catalogo.json`, 20 carrocerías y 3 alerones `.glb`, `catalogo_coches.gd`, `fabrica_coches.gd`, `garaje.gd`, `herramientas/modelos/{coche,tuning}.py`, `herramientas/texturas/vinilos.py` |
| 2 | QA (`tests/qa/`) | `prueba_fps.gd`, `auto/pruebas.gd`, `auto/captura.gd` |
| — | Orquestador | `main.gd`, `project.godot`, `export_presets.cfg`, `ui/camera/hud.gd`, `ui/camera/mapa_ui.gd`, `gameplay/trafico.gd`, workflows |

## Contrato del coche (.glb)
Metros, +Y arriba, morro a +Z, origen en el suelo; izquierda = +X.
Propios: `Body_Mesh Glass Trim_Mesh Headlight Taillight Wheel_FL Wheel_FR Wheel_RL Wheel_RR Exhaust_L Exhaust_R Neon_Anchor Spoiler_Socket`.
Importados: `fabrica_coches.gd` reconoce los papeles por el nombre del nodo o del material (body/paint, glass/window, wheel/tire/rim, exhaust, tail, head…), corrige escala y orientación y crea los anclajes que falten.

## Catálogo (`assets/cars/catalogo.json`)
```json
{"id": "raiko_z", "nombre": "Raiko Z-Tune", "arquetipo": "jdm", "modelo": "res://assets/cars/jdm_turbo.glb",
 "stats": {"motor": 1.22, "vmax": 245, "agarre": 1.1, "derrape": 0.95, "peso": 1.08},
 "aspecto": {"pintura": "#c9ccd2", "acabado": "metalizado", "llantas": "#17171a", "aleron": "alto", "vinilo": 1, "vinilo_color": "#a30a0a", "neon": "#ffffff"}}
```
Otra entrada = otro coche; no hay que tocar código. `aleron`: vacío, `labio`, `alto` o `gt` (carbono). `vinilo`: 0 ninguno, 1 franjas, 2 lateral, 3 dos tonos, 4 cuña, 5 garras, 6 llamas, 7 rayo, 8 esquirlas, 9 ola (5-9 salen de `vinilos.png`). `vinilo_color2`, `faros` y `pinzas` son opcionales (color HTML). Un material llamado `carbon` recibe el tejido de carbono. `escala` es opcional.

## Mapa
- Celdas de 200 m con malla de alturas de 10 m, afinada a 2,5 m junto a las calles (`afinar`, `nf` en la celda); se reparten en seis paquetes `.mlg` por zona. La capital va en el APK, el resto se descarga de la publicación `malaga-datos-12` y queda en `user://zonas`.
- Lectura y construcción en hilos; el hilo principal monta una etapa por fotograma.
- Detalle: cornisas hasta 190 m, vegetación 250 m, farolas 270 m, edificios y calles 470 m, relieve lejano hasta 14 km.
- Posición absoluta = local + `GestorCeldas.origen` (salta cada 1.000 m). `y` son metros sobre el mar.

## Juego
- `core/partida.gd` (autoload `Partida`): dinero, reputación, coches comprados, marcas, carreras creadas y ajustes en `user://partida.json`. Nada más escribe ahí.
- `gameplay/carreras/recorrido.gd`: de los puntos elegidos a un trazado por calles reales sin sentidos únicos, con velocidad de paso y vallas en todas las bocacalles. `carrera.gd` lleva parrilla, vueltas, puestos y premio. `rival.gd` hereda de `CocheArcade`; a más de 330 m avanza sin física.
- Una carrera es `{"id", "nombre", "circuito": bool, "km", "puntos": [[x, y, z], ...]}`; el primer punto es la salida y el último la meta.
- `gameplay/{lugares,policia,ayuda,guia,sonido}.gd`, `world/{clima,semaforos,hitos}.gd`, `net/red.gd` (ENet, puerto 29777; búsqueda UDP 29778), `ui/pantallas/menu.gd`, `ui/mapa_calles.gd`.
- `datos/zonas/extras.json`: talleres, concesionarios, gasolineras, semáforos y monumentos de toda la provincia. En las celdas, `q` = borde de la calzada (x, z, cota o -9999); `bb` = edificios (formato en `edificios.gd`).
- Solo el coche con `propio = true` emite por `Eventos` y escribe los parámetros globales del shader.

## Capas de colisión
1 suelo · 2 muros · 3 jugador · 4 tráfico · 5 postes y troncos (se esquivan, no frenan en seco) · 6 bordillo: borde de la calzada, solo lo notan el jugador, los rivales y la policía.

## Rendimiento
- El mundo no usa luces del motor: farolas horneadas, cielo en forma cerrada y faros como un cono en el shader.
- `calidad.gd` mueve la resolución 3D entre 480 y 1440 líneas, el resplandor y el antialias: baja por debajo de 53 fps y prueba a subir tras 9 s por encima de 58,5.
- **Los fps en Android solo los da el teléfono**: Garaje → Prueba de FPS (60 s).

## Puerta de QA
`godot --headless --path . --fixed-fps 60 res://tests/qa/auto/pruebas.tscn` y `.../juego.tscn` (bordillos, siete carreras, editor, taller, concesionario, policía, portones, peatonales y carriles, logros, historia, retos, encargos, piques y trenes). `red.tscn` prueba el multijugador con dos copias (ROL=anfitrion / ROL=invitado). GitHub Actions no genera el APK si falla.
- Acera (`gameplay/acera.gd`): por debajo de 18 km/h el bordillo se puede subir; arriba el tope es 13 km/h y, a los 13 m recorridos o 14 s, el coche vuelve a la calzada. En carrera no se puede subir.
- Patrullas: Policía Nacional en calles urbanas de la capital y la costa, Guardia Civil en el resto (`Policia.cuerpo_en`). Rotulación en `herramientas/texturas/patrullas.py`.
- Campos de fútbol: `cp` = [cx, cz, eje x, eje z, largo, ancho, superficie (0 césped, 1 artificial, 2 tierra, 3 pista), focos, vértices, índices]; `po` porterías y `fo` focos = [x, z, cota, giro, escala]. Salen de `leisure=pitch` con `sport` de fútbol.
- La Rosaleda (`hitos`, id `rosaleda`): `herramientas/city-3d/tools/landmarks/models/estadio-la-rosaleda.ts` y `herramientas/modelos/estadio/exportar.ts`.
- Giro asistido (`gameplay/giro_calle.gd`): al pulsar hacia una bocacalle a menos de 70 m, el coche frena lo que pide la curva (7,5 m/s² laterales) y la traza hasta el carril de salida. Se cancela al soltar antes de entrar, al contravolantear, con nitro o derrapando. No actúa en carrera ni con la ayuda en «No».
- Edificios del catastro: las piezas de EUBUCCO que OpenStreetMap no tiene se agrupan por altura y se añaden como edificios normales (`provincia.py`, «faltaban del catastro»).
- Superficies `fi` = [firme, vértices, índices]; firme: 0 losa, 1 asfalto, 2 tierra, 3 carril bici, 4 balasto, 6 goma, 7 hormigón, 8 césped de golf, 9 arena. Solo se ven; las que se conducen van en `fr`.
- `pi` piscinas [cota, contorno, índices]; `mu` líneas [tipo (0 muro, 1 valla, 2 seto, 3 vía de tren, 4 muralla), alto, x, z...]; `ob` objetos [tipo, x, z, giro, escala] en el orden de `ConstructorCelda.ENSERES`.
- Los objetos se copian dentro de la malla `detalle` de la celda (o de `suelo` los grandes): no añaden dibujos. Modelos en `herramientas/modelos/enseres`, máximo recomendado 350 triángulos.
- Coches aparcados y barcos amarrados: la plaza y el pantalán son los del mapa; qué coche o barco hay en cada uno, no.
- Policía (`gameplay/policia.gd`): hasta dos patrullas aparcadas cerca del jugador. Solo sale la que ve pasar el coche a menos de 24 m (`VE`) y a más de 10 km/h (`MARGEN`) sobre el límite de la calle. Los choques no la llaman.
- Clases de vía del grafo: 0 autovía … 5 residencial, 6 servicio, 7 peatonal, 8 carril del campo. 7 y 8 se conducen, pero no llevan tráfico, ni carreras, y el GPS las evita (`Grafo.PESO`). Carriles: los que salen de una carretera, hasta 450 m de ella.
- Superficies `fr` = [firme, vértices, índices]: como `fi`, pero se conducen (0 losa de peatonal, 2 tierra, 7 entrada de un local).
- Marcas `m`: además de 0–3, 4 línea de detención y 5 línea de ceda el paso. `de` = [dibujo de `marcas.png`, x, z, rumbo] flechas, triángulo y STOP. `se` = [tipo, x, z, giro, valor] señales: 0 stop, 1 ceda, 2 límite, 3 prohibido, 4 paso de peatones, 5 rotonda, 6 zona peatonal, 7 cartel de población, 8 obligatorio, 9 camino.
- De dónde salen las señales: límites, sentidos únicos, rotondas, pasos y semáforos son los del mapa. El stop o el ceda de cada bocacalle es el de OpenStreetMap si consta; si no, se pone un ceda donde una calle menor llega a otra mayor.
- Talleres y concesionarios (`world/porton.gd`): en `extras.json`, [x, z, umbral x, umbral z, rumbo hacia dentro]; con solo [x, z] no hay hueco para la nave y queda la marca en la calzada. `provincia.py` (`portal`) corta acera y edificios donde va la nave de 8,6 × 9,6 m.
- Logros (`gameplay/logros.gd`): cada fila es [id, nombre, qué hay que hacer, cuenta, meta, premio]. Las cuentas viven en `Partida.cuentas`; `@texto` mira los monumentos vistos.
- Monumentos (`world/monumentos.gd`): `extras.json` → `monumentos` = [nombre, tipo, x, z, población]. Los que son edificio en el mapa se iluminan; los que son un punto llevan el modelo de su tipo (`hitos`, id `m_*`), que es genérico, no una copia del real.
- Celdas `MLG3`: cabecera de 5 enteros (json crudo y comprimido, binario crudo y comprimido, textura) y las mallas como diferencias de 16 bits por byte alto y bajo. Escribe `provincia.py` (`empaquetar`), lee `constructor_celda.gd` (`leer`). Pesan alrededor de un 30 % menos que las de `malaga-datos-7`.
- Hora (`rendering/noche.gd`): `hora` 0–24; en automático, un día dura 32 minutos. Escribe los parámetros globales `dia`, `luces`, `sol_dir` y `sol_color`; los sombreadores los usan a través de `comun.gdshaderinc` (`ambiente`, `SODIO`, `reflejo`). Sombras de día: ver `rendering/sombras.gd`.
- Cámara (`ui/camera/camara_persecucion.gd`): vistas 0 cerca, 1 lejos, 2 capó, 3 interior. `mirar(d)` solo actúa por debajo de 1,2 m/s o en modo foto. Cada coche tiene su interior (`rendering/interior.gd`, tabla `COCHES`); el retrovisor es un `SubViewport` que se dibuja uno de cada tres fotogramas.
- Mando (`ui/mando.gd` y `hud.gd`): gatillos gas y freno, palanca izquierda o cruceta dirección, A nitro, derecha mirar, Y cámara, X entrar, Select volver a la calle, Start menú, B atrás.
- Historia (`gameplay/historia.gd`): cada capítulo de `CAPS` son tres pruebas y un jefe; el recorrido se busca en el mapa con semilla fija. Lo ganado vive en `Partida.historia`.
- Tableros `e`, tipo 3: paso inferior con otra calle encima (sus paredes no asoman). `xr` = suelo recortado hasta la pared de la trinchera, en lugar de los triángulos `x`. Bajo una autovía no hay trinchera: la autovía pasa en puente.
- Retos (`gameplay/retos.gd`): por cada cuadro de 1 km, como mucho un radar, un derrape y una rampa, siempre en el mismo sitio. Marcas en `Partida.retos`. Encargos y piques: `encargos.gd` y `piques.gd`.
- Aspecto del coche: además, `lunas` ("", espejo, azul, ambar, violeta), `altura` 0–3, `escape` 0–3 y `matricula` (8 caracteres; vacía = una inventada).
- Vida (`world/vida.gd`): aviones sobre el eje de la pista 13/31 y barcos en rutas inventadas.
- Transporte (`world/lineas.gd`, `world/transporte.gd`): `horarios.bin` trae los recorridos y viajes reales de la EMT y de Renfe (`herramientas/geo/horarios.py`): un laborable, un sábado y un domingo. El reloj es el del teléfono. Solo existen los vehículos que pasan cerca; el autobús persigue su sitio en el horario y respeta semáforos y coches. Fuera de la capital los autobuses del tráfico son genéricos (`Trafico.BUSES`).
- Aspecto del transporte (fondo-12): `herramientas/modelos/transporte.py` escribe el cercanías (cabeza, intermedio, cola) y el autobús; los taxis salen de `coche.py` (`taxi_cinco`, `taxi_mono`) y van en `Trafico.TAXIS`; la marquesina es `enseres/marquesina.sculta`. Son diseños propios con los colores locales: sin logotipos, escudos ni modelos comerciales. En `fundir.py` el alfa 0.42 (`led`) es letrero luminoso. `tests/qa/auto/vitrina.gd` retrata modelos sueltos.
- Modo paseo (`gameplay/paseo.gd`): conduce con `Piloto` sobre `Grafo.ruta_carril` (esquinas en arco), a la velocidad de la vía, con semáforos, cedas y distancia con lo que lleva delante. Cualquier mando devuelve el control. Sigue el GPS o va de monumento en monumento.
- Tráfico: cada `Movil` lleva su calle siguiente (`sig`) y gira en arco de carril a carril (`_traza`); `ritmo` mantiene la rapidez en la curva.
- Aparcados: tipo 9 de `ob`, con `aparcado_*.glb` (misma carrocería que el tráfico, unos 2.500 triángulos) en MultiMesh y pared de choque.
- Mapa (speed-13): el terreno se ajusta a la rasante de las calles; `tests/qa/auto/repaso.tscn -- x z radio` busca huecos, escalones, muros y bordillos en los carriles. Semáforos: los del mapa, los pasos con semáforo y, en cruces grandes sin dato, deducidos.
- Nombre, icono y logo: `herramientas/logo/logo.py` genera `assets/ui/`. Créditos en el menú.
- Puentes (`provincia.py`): se parten las calles que cruzan un río o pasan sobre otra sin puente en el mapa; las pasadas de gálibo se repiten hasta que todos los cruces lo tienen; `revisar()` escribe en el registro los que queden mal. Los cauces se excavan. Claves de celda nuevas: `pp` [tipo 0 talud de tren, 1 puente de tren, 2 pasarela; cotas; cuatro esquinas] y `es` escaleras o torre de una pasarela.
- Sombras (`rendering/sombras.gd`): lo que proyecta sombra lleva una copia en la capa 11; una cámara ortogonal la dibuja en un mapa de 1024 px solo cuando el jugador avanza 26 m o el sol se mueve. Las demás cámaras excluyen esa capa. Los coches usan `sombra_coche.gdshader`, su malla aplastada sobre el suelo.
- Edificios con modelo propio (`hitos`, id `x_*`): Atarazanas, Ayuntamiento, el cubo del Pompidou, Teatro Romano y Colomares, versiones simplificadas en `herramientas/modelos/hitos`, estiradas a la planta del mapa.
- Mapa (speed-14): calzada y acera llanas de lado a lado (`afinar`). Señales `se` = [tipo, x, z, giro, valor, escala]; del 10 en adelante la ficha del atlas es tipo + 9. Paneles de dirección `pn` = [clase, x, z, giro, medio ancho, líneas…]: 0 lateral, 1 salida, 2 pórtico, 3 kilómetro, 4 carretera. Comercios `ti` = [edificio, pared, hueco, rótulo] (`herramientas/geo/rotulos.txt`).
- Final del mapa: la cabecera de cada `.mlg` lleva `fr`, por dónde salen sus calles y a qué zona; `gameplay/limite.gd` pone una valla con cartel si esa zona no está descargada.
- Policía: papeles `corta`, `detras`, `lado` y `control` (`_repartir`, `_cercar`, `_montar_control`). No buscan el choque y empujan la cuarta parte.
- Cruces: por debajo de 60 km/h y girando, el bordillo de la esquina no es pared (`acera.gd`, `_hay_cruce`).
- Fotos de calle (speed-15): `herramientas/calle/fotos.py` mira Mapillary en el flujo «fotos de calle» (secreto `MAPILLARY_TOKEN`) y publica `calle.pkl` en `malaga-calle`; `herramientas/geo/calle_datos.py` lo traduce. En `bb`, marcas: bits 10-13 estilo visto + 1, bits 14-17 lona (1-12, 15 sin toldos). `ti` admite rótulo 96 persiana, 97 garaje, 98 portal, 99 ventana, 100 pared.
- Carrera: la acera es pista (`Acera.libre`). Paseo: con los mandos conduce el jugador, con el límite y los semáforos puestos (`Paseo.con_mando`), y la policía no persigue (`Policia.calma`).
