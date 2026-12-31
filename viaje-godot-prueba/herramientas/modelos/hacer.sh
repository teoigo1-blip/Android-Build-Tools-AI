#!/bin/sh
# Regenera los coches y los props: sh hacer.sh  (necesita node, numpy y scipy)
set -e
cd "$(dirname "$0")"; S=../../../herramientas/sculta/bin/sculta.mjs; D=../../assets/3d; T=$(mktemp -d); mkdir -p $D
sc() { node $S eval --scene -o $T/$1.glb $2 | grep -E "^(ERR|OK)" | sed "s/^/$1 /"; }
python3 coche.py deportivo deportivo.sculta; sc deportivo deportivo.sculta
python3 contrato.py $T/deportivo.glb $D/deportivo.glb 1.38 -1.36 0.335 0.835
python3 coche.py compacto compacto.sculta; sc compacto compacto.sculta; python3 fundir.py $T/compacto.glb $D/trafico_compacto.glb 1.22 -1.22 0.305 0.765
python3 coche.py berlina berlina.sculta; sc berlina berlina.sculta; python3 fundir.py $T/berlina.glb $D/trafico_berlina.glb 1.40 -1.38 0.32 0.79
for f in props/*.sculta; do n=$(basename $f .sculta); sc $n $f; python3 fundir.py $T/$n.glb $D/$n.glb; done
