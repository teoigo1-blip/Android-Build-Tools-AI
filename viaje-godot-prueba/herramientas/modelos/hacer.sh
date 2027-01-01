#!/bin/sh
# Regenera los coches y los props: sh hacer.sh  (necesita node, numpy y scipy)
set -e
cd "$(dirname "$0")"; S=../../../herramientas/sculta/bin/sculta.mjs; D=../../assets/3d; T=$(mktemp -d); mkdir -p $D
sc() { node $S eval --scene -o $T/$1.glb $2 | grep -E "^(ERR|OK)" | sed "s/^/$1 /"; }
C=../../assets/cars; mkdir -p $C
for n in jdm_cupe jdm_turbo jdm_berlina muscle euro_hatch euro_cupe super_cuna super_gt \
  ascua mamba carmin mercurio avispa cobre cobalto forja granate papel indigo grillo patrulla patrulla_todo; do
  python3 coche.py $n $T/$n.sculta; sc $n $T/$n.sculta; python3 contrato.py $T/$n.glb $C/$n.glb $(python3 coche.py ejes $n) | cut -c1-60; done
for n in compacto berlina taxi_cinco taxi_mono aparcado_compacto aparcado_berlina; do python3 coche.py $n $T/$n.sculta; sc $n $T/$n.sculta; python3 fundir.py $T/$n.glb $D/trafico_$n.glb $(python3 coche.py ejes $n); done
for f in props/*.sculta; do n=$(basename $f .sculta); sc $n $f; python3 fundir.py $T/$n.glb $D/$n.glb; done
for f in kits/*.sculta; do n=$(basename $f .sculta); sc $n $f; cp $T/$n.glb $C/$n.glb; done
for f in enseres/*.sculta; do n=$(basename $f .sculta); sc $n $f; python3 fundir.py $T/$n.glb ../../assets/enseres/$n.glb; done
python3 transporte.py $T
for n in tren_cabeza tren_cola tren_medio bus; do sc $n $T/$n.sculta; python3 fundir.py $T/$n.glb $D/vida_$n.glb; done
for f in vida/*.sculta; do n=$(basename $f .sculta); sc $n $f; python3 fundir.py $T/$n.glb $D/vida_$n.glb; done
for f in hitos/*.sculta; do n=$(basename $f .sculta); sc $n $f; python3 fundir.py $T/$n.glb $D/hito_$n.glb; done
