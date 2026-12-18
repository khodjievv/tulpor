# compress a finished model into public/models: bash tools/ship.sh <id> [texture size]
npx gltf-transform optimize models-src/dl/parts/$1.glb public/models/$1.glb --compress draco --texture-compress webp --texture-size ${2:-1024} --simplify false --join false --flatten false --instance false --palette false > /dev/null && ls -la public/models/$1.glb | awk '{print $5,$9}'
