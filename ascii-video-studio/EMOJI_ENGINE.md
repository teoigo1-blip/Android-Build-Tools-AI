# Motor de emojis

Fuente: assets/emoji-catalog.txt (3867 entradas extraídas, 12 categorías). No sustituir secuencias compuestas ni tonos de piel. La categoría temática no determina el color.

Medir los glifos reales de Android con alfa ponderado; excluir glifos no disponibles. Guardar RGB y cobertura en la paleta local vinculada a la versión del sistema. Luminosidad = (54R+183G+19B)/256; cromaticidad = max(R,G,B)-min(R,G,B). Seleccionar por distancia RGB ponderada, luminosidad, cromaticidad y cobertura. Priorizar coincidencia cromática frente a variedad; usar posición estable para evitar parpadeo. Mantener tamaños adaptativos 1–3 celdas y no fusionar regiones con colores distintos. No aplicar IA ni requerir red.

La clasificación cromática exacta depende de la fuente emoji instalada. No confundir el catálogo Unicode con imágenes originales de WhatsApp. La paleta se calcula en el dispositivo una vez y se reutiliza; no existe aún una tabla RGB precalculada fuera del dispositivo.
