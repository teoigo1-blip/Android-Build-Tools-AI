# Parámetros ajustables (versión 3.8, app nativa OpenGL ES 3)

No hay Inspector: cada valor se cambia en el archivo indicado y se recompila. Todo en `app/src/main/java/es/javier/viaje/`.

## 1. Horizontal y HUD
| Qué | Valor | Archivo |
|---|---|---|
| Orientación | sensorLandscape | AndroidManifest.xml |
| Radio de botones | min(34 dp, alto/11,5) | Panel.radio() |
| Opacidad de botones | 153/255 (60 %), 220 al pulsar | Panel.boton() |
| Minimapa (x, y, radio) | 64, 64, 50 dp | Panel.mapaCentro() |
| Velocímetro / arco de nitro | 42 / 54 dp, 180° | Panel.onDraw() |

## 2. Cámara y contactos
| Qué | Valor | Archivo |
|---|---|---|
| Distancia | 6,8 m + hasta 1,2 por velocidad + hasta 1,1 al derrapar | Dibujo |
| Altura | 2,9 m | Dibujo |
| Margen sobre el terreno | 0,9 m | Dibujo.despejar() |
| Margen bajo puentes | 1,4 m | Dibujo.despejar() |
| FOV base | 59° + min(16, m/s × 0,28) + 9 nitro + 3 derrape (×0,75 en apaisado) | Dibujo |
| Líneas y desenfoque | desde 160 km/h (44,4 m/s), pleno a 203 | Dibujo |
| Resbalón contra tráfico | 5 m/s lateral; conserva 85 % de la velocidad del otro + 3 | Juego |

## 3. Coches
| Qué | Valor | Archivo |
|---|---|---|
| Metalizado normal / intenso | 0,62 / 0,8 | SombreadoresCoche |
| Exponente del barniz | 600 | SombreadoresCoche |
| Fresnel | (1 − n·v)^5, F0 0,05 | SombreadoresCoche |
| Luz de posición / freno | 0,55–0,8 / 2,7 | SombreadoresCoche |

## 4. Efectos
| Qué | Valor | Archivo |
|---|---|---|
| Partículas máximas (reutilizadas) | 320 | Efectos.MAX |
| Humo | 18–60 por segundo y rueda según ángulo, opacidad 0,55 | Efectos |
| Llama de escape | 4 destellos por salida, 0,30→0,13 m | Dibujo.llamas() |
| Neón bajo el chasis | coche + 1 m a los lados; noche 0,75 | Dibujo.calcos() |

## 5. Entorno nocturno
| Qué | Valor | Archivo |
|---|---|---|
| Color de farola | #FFB86C, halo 1,5 m, máx. 16 | Constructor, Dibujo |
| Separación de la farola | arcén + 1,7 m, brazo 1,5 m | Constructor |
| Niebla nocturna | densidad 0,0034 | Sombreadores, SombreadoresCoche |
| Horizonte / cénit | (.13,.10,.13) / (.008,.014,.045) | Sombreadores (CIELO) |
| Flechas de curva | giro > 0,5 rad en 30 m, cada 9 m, a 6 m del eje | Pista |
