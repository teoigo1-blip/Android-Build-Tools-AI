extends Node
# Contrato de señales entre agentes. Solo lo cambia el orquestador.
signal origen_movido(desplazamiento: Vector3)      # emite: mundo
signal celda_cargada(id: Vector2i)                 # emite: mundo
signal celda_descargada(id: Vector2i)              # emite: mundo
signal marcha_cambiada(marcha: int)                # emite: física (gancho de audio)
signal derrape(activo: bool)                       # emite: física (gancho de audio)
signal nitro(activo: bool)                         # emite: física (gancho de audio)
signal impacto(punto: Vector3, normal: Vector3, fuerza: float) # emite: física
signal reaparecido(motivo: String)                 # emite: física
signal tuning_cambiado(datos: Dictionary)          # emite: garaje
