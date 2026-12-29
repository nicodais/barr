#!/bin/sh
set -eu
# Encode each glTF surface into a single WebP, retaining the cutout alpha.
root=$1
encode() {
  folder="$root/$1/textures"
  file="assets/field/$2.webp"
  if test -e "$folder/opacity.jpg"; then
     convert "$folder"/*_diff_1k.jpg "$folder/opacity.jpg" -compose CopyOpacity -composite -resize "$3"x"$3" -quality 84 -strip "$file"
  else
     convert "$folder"/*_diff_1k.jpg -resize "$3"x"$3" -quality 92 -strip "$file"
  fi
}
encode namaqualand_boulder_03 crag 1024
convert "$root"/namaqualand_boulder_03/textures/*_nor_gl_1k.jpg -quality 92 -strip assets/field/crag-normal.webp
encode namaqualand_boulder_02 bluff 1024
encode namaqualand_rocks_01 shale 768
encode grass_bermuda_01 grass 512
encode wild_rooibos_bush thorn 512
encode shrub_02 brush 768
