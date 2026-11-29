# Proposed transition schema 2.0 — NOT executable yet
Retain all v1 fields. Each non-final track may specify transicion_siguiente with tipo, duracion_ms (overlap in output time), sincronizar_compas, fundido_salida_ms, fundido_entrada_ms, loops and scratch arrays.
Each loop: archivo (exact relative MP4 path), entrada_ms, salida_ms (exclusive original time), velocidad (positive), repeticiones (integer >=1), insercion_ms (output timeline), volumen_db, conservar_tono (true). Only verified instrumental intervals; duration round((salida_ms-entrada_ms)/velocidad)*repeticiones.
Each scratch: archivo, entrada_ms, salida_ms, insercion_ms, segmentos array of {desde_ms,hasta_ms,duracion_ms,volumen_db}. Source times are original; direction follows from endpoint order. Each segment has positive output duration; both endpoints must lie within the verified interval. Audio and video follow the same mapping. No excluded link word may be replayed.
Crossfade: overlap must be less than both adjusted fragment lengths. Fade envelopes must preserve vocal intelligibility. No overlap if the vocal boundary cannot be verified. Output timeline accounts for insertions and overlap exactly once. Reject ambiguous overlapping insertions.
Illustrative transition (not measured, not exportable):
```json
{"tipo":"crossfade","duracion_ms":100,"sincronizar_compas":true,"fundido_salida_ms":100,"fundido_entrada_ms":0,"loops":[{"archivo":"A.mp4","entrada_ms":8000,"salida_ms":8500,"velocidad":1,"repeticiones":2,"insercion_ms":90000,"volumen_db":-6,"conservar_tono":true}],"scratch":[{"archivo":"A.mp4","entrada_ms":8000,"salida_ms":8500,"insercion_ms":91000,"segmentos":[{"desde_ms":8000,"hasta_ms":8500,"duracion_ms":250,"volumen_db":-6},{"desde_ms":8500,"hasta_ms":8000,"duracion_ms":250,"volumen_db":-6}]}]}
```
This is a design proposal, not a supported schema. Keep master prompt output at v1 until implementation and tests pass.
