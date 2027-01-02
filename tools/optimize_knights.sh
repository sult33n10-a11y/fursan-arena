#!/bin/sh
# Compress retargeted vinish knights for phones. Keeps material names so armour tint still matches.
# Meshopt + quantization. LOD files drop triangles for the light quality tier.
set -eu
SRC=${1:-/tmp/vinish/anim}
OUT=${2:-assets/knights/vinish}
GT=${GLTF_TRANSFORM:-/tmp/gltf-tools/node_modules/.bin/gltf-transform}
mkdir -p "$OUT" /tmp/vinish/lod
for name in plate-armour-knight black-knight great-helm-knight brigandine-knight chain-mail-knight; do
  "$GT" optimize "$SRC/$name.glb" "$OUT/$name.glb" \
    --compress meshopt \
    --palette false \
    --texture-compress false \
    --texture-size 1024 \
    --simplify true \
    --simplify-error 0.0004
  "$GT" simplify "$SRC/$name.glb" "/tmp/vinish/lod/$name.glb" --ratio 0.42 --error 0.01
  "$GT" optimize "/tmp/vinish/lod/$name.glb" "$OUT/$name-lod.glb" \
    --compress meshopt \
    --palette false \
    --texture-compress false \
    --texture-size 512 \
    --simplify false
done
