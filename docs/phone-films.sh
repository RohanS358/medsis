#!/usr/bin/env bash
# Makes the README's phone films from the app's real screens, as its own tests draw them. From the project folder, after
# ./gradlew :app:testDebugUnitTest in phone/:  bash docs/phone-films.sh   (needs ffmpeg). The alert is filmed by docs/phone-alerts.ts.
set -euo pipefail
S=$PWD/phone/build/shots; list=$(mktemp); trap 'rm -f "$list"' EXIT
film() { # name, seconds for each screen, screens
  local out=$1 each=$2; shift 2
  for f in "$@"; do printf "file '%s'\nduration %s\n" "$S/$f.png" "$each"; done > "$list"; echo "file '$S/${*: -1}.png'" >> "$list"
  ffmpeg -v error -y -f concat -safe 0 -i "$list" -vf 'fps=5,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=none' "docs/gifs/$out.gif"; echo "made $out"
}
film phone-day 1.6 1-morning 24-day-open 7-organ 2-afternoon 3-done
film phone-voice 2 1-morning 72-transcribed 73-answer 78-ticked
film phone-pages 1.6 12-Meds 12-Health 12-Calendar 12-Family 30-widgets
film phone-help 1.6 8-unwell 8-pain 9-help 31-warning
film phone-nepali 1.6 33-today-nepali 33-list-nepali 20-month-nepali
# The web page shows the last one as a film.
ffmpeg -v error -y -i docs/gifs/phone-nepali.gif -vf 'scale=720:-2:flags=lanczos' -c:v libx264 -crf 26 -preset veryslow -pix_fmt yuv420p -movflags +faststart site/media/nepali.mp4
