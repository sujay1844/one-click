#!/bin/sh
# scripts/sheet.sh out.png a.png b.png [c.png d.png]: two-column contact sheet for reviewing screenshots
out=$1; shift
n=$#; args=""; for f in "$@"; do args="$args -i $f"; done
rows=$(( (n + 1) / 2 ))
ffmpeg -v error -y $args -filter_complex "$(i=0; while [ $i -lt $n ]; do printf '[%d:v]scale=960:-1[s%d];' $i $i; i=$((i+1)); done; i=0; while [ $i -lt $n ]; do printf '[s%d]' $i; i=$((i+1)); done; printf 'concat=n=%d:v=1,tile=2x%d' $n $rows)" -frames:v 1 "$out"
