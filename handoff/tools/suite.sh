#!/bin/bash
# suite.sh <root>: every test file, four at a time, longest first; prints the sum and every failure
PATH=SCRATCH/cf/nodes/n24.24.0/node_modules/.bin:$PATH; echo "Node $(node --version)" # what Cloudflare tests with
cd "$1" || exit 1; out=$(mktemp -d); ls tests/*.test.mjs | grep -v -e zz | sort -t/ -k2 > $out/list
printf '%s\n' tests/others.test.mjs tests/repairs.test.mjs tests/snow.test.mjs tests/ski.test.mjs > $out/first; grep -v -x -f $out/first $out/list > $out/rest
cat $out/first $out/rest | xargs -P 4 -I{} sh -c 'f={}; n=$(basename $f .test.mjs); s=$(date +%s); timeout 400 node --test --test-reporter=tap $f > '$out'/$n.tap 2>&1; echo "$? $(( $(date +%s) - s ))s $n" >> '$out'/done'
awk '{print}' $out/done | sort -k2 -t' ' -n -r | head -6 | tr '\n' ';'; echo
echo "passed $(cat $out/*.tap | grep -c '^ok\|^    ok')  failed $(cat $out/*.tap | grep -c '^not ok\|^    not ok')  files that ended badly: $(grep -v '^0 ' $out/done | cut -d' ' -f1,3 | tr '\n' ';')"
for f in $out/*.tap; do if grep -q "^not ok\|^    not ok" $f; then echo "--- $(basename $f .tap)"; grep -A14 "^not ok\|^    not ok" $f | grep "not ok\|error:\|location" | cut -c1-260 | head -12; fi; done
