#!/bin/bash
# same.sh [times]: is what the website serves the same as main? Asks every 30 s until it is.
R=/home/user/coldsmoke; T=$(mktemp -d SCRATCH/live/XXXX)
for n in $(seq 1 ${1:-1}); do
  bad=""; for f in js/game.js js/course.js js/hud.js js/input.js js/camera.js; do curl -sS -m 20 -H 'cache-control: no-cache' "https://coldsmoke.n8builds.dev/$f?x=$n$RANDOM" -o $T/one 2>>$T/err || bad="$bad $f(no answer)"; cmp -s $T/one <(git -C $R show origin/main:$f) || bad="$bad $f"; done
  if [ -z "$bad" ]; then break; fi; [ $n -lt ${1:-1} ] && sleep 30
done
date -u +%H:%M:%S; if [ -n "$bad" ]; then echo "not yet:$bad"; tail -2 $T/err 2>/dev/null; exit 1; fi
all=0; off=""; for f in $(git -C $R ls-tree -r --name-only origin/main index.html js); do all=$((all+1)); u=$f; [ $f = index.html ] && u=""; curl -sS -m 20 "https://coldsmoke.n8builds.dev/$u?x=$RANDOM" -o $T/one; cmp -s $T/one <(git -C $R show origin/main:$f) || off="$off $f"; done
echo "$all files compared, different:${off:- none}"
