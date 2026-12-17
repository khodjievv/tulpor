# usage: bash tools/split-all.sh car front '{"overrides":1}'
c=$1; f=$2; extra=${3:-'{}'}
cfg=$(node -e "console.log(JSON.stringify({front:$f, ...JSON.parse(process.argv[1])}))" "$extra")
node tools/split-parts.mjs ${SRC:-models-src/split/$c-joined.glb} models-src/split/$c-split.glb "$cfg" | tail -1
npx gltf-transform optimize models-src/split/$c-split.glb public/models/$c.glb --compress draco --texture-compress webp --texture-size 2048 --simplify false --flatten false --instance false 2>&1 | tail -1
