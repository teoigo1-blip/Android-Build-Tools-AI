class_name CajaCambios
extends RefCounted
# Seis marchas con histéresis: sube al 97 % del tope y no baja hasta perder un 28 % del tope anterior.
const BASE := [13.0, 22.0, 32.0, 43.0, 54.0, 70.0]     # m/s al corte de cada marcha con máxima de 61 m/s
const RALENTI := 900.0
const CORTE := 7600.0
const SUBIR := 0.97
const BAJAR := 0.72
const PAUSA := 0.40        # mínimo entre cambios
const HUECO := 0.13        # segundos sin empuje al cambiar

var TOPES := BASE.duplicate()
var marcha := 1            # -1 = R
var rpm := RALENTI
var _espera := 0.0
var _corte := 0.0

# Desarrollo más largo para coches más rápidos.
func escalar(vmax: float) -> void:
	TOPES = BASE.map(func(t): return t * lerpf(1.0, vmax / 61.0, 0.8))

func paso(vel: float, acelera: bool, marcha_atras: bool, dt: float) -> bool:
	var antes := marcha
	_espera -= dt
	_corte -= dt
	var v := absf(vel)
	if marcha_atras:
		marcha = -1
	elif marcha < 0:
		marcha = 1
	elif _espera <= 0.0:
		if marcha < TOPES.size() and v > TOPES[marcha - 1] * SUBIR and acelera:
			marcha += 1
			_corte = HUECO
		elif marcha > 1 and v < TOPES[marcha - 2] * BAJAR:
			# tras una frenada fuerte puede bajar varias de golpe
			while marcha > 1 and v < TOPES[marcha - 2] * BAJAR:
				marcha -= 1
	var tope: float = 9.0 if marcha < 0 else TOPES[marcha - 1]
	var quiero := clampf(RALENTI + v / tope * (CORTE - RALENTI), RALENTI, CORTE)
	if acelera and v < 3.0:
		quiero = maxf(quiero, 3400.0)
	rpm = lerpf(rpm, quiero, 1.0 - exp(-14.0 * dt))
	if marcha != antes:
		_espera = PAUSA if marcha > antes else 0.1      # al frenar reduce sin demora
		return true
	return false

# Reparto de par: más empuje en marchas cortas y zona buena entre 4500 y 6800 rpm.
func empuje() -> float:
	if _corte > 0.0:
		return 0.25
	if marcha < 0:
		return 0.7
	var par := 0.78 + 0.22 * smoothstep(2000.0, 5200.0, rpm) - 0.12 * smoothstep(6900.0, CORTE, rpm)
	return par * [1.0, 0.86, 0.70, 0.55, 0.43, 0.34][marcha - 1]

func reiniciar() -> void:
	marcha = 1
	rpm = RALENTI
	_espera = 0.0
	_corte = 0.0
