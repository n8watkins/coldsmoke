#!/bin/bash
# slot.sh <command> [args]: run the command as soon as one of the two places is free. SLOTS=first uses a place of its own (release checks).
D=SCRATCH/slots; places="1 2"; [ "$SLOTS" = first ] && places="0"; [ "$SLOTS" = ui ] && places="u"
while :; do
  for i in $places; do exec 9>"$D/$i"; if flock -n 9; then "$@" 9>&-; exit $?; fi; done
  sleep 0.7
done
