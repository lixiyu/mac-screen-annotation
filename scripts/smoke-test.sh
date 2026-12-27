#!/bin/bash
# No screen annotations are displayed by these checks.
set -euo pipefail
cli="$(cd "$(dirname "$0")" && pwd)/mac-screen-annotation"
"$cli" --help >/dev/null
screens="$("$cli" --list-screens)"
grep -q '"widthPoints"' <<< "$screens"
grep -q '"primary" : true' <<< "$screens"
"$cli" --validate --duration 300 --json '{"annotations":[{"type":"arrow","x1":10,"y1":10,"x2":20,"y2":20,"color":"#123456"},{"type":"rect","x":30,"y":30,"width":40,"height":50},{"type":"ellipse","x":20,"y":20,"width":25,"height":25,"durationSeconds":600},{"type":"text","x":20,"y":20,"text":"Test"}]}'
reject() {
  if "$cli" --validate --json "$1" >/dev/null 2>&1; then
    echo "Unexpected validation success: $1" >&2; exit 1
  fi
}
reject '{"annotations":[{"type":"rect","x":-1,"y":30,"width":40,"height":50}]}'
reject '{"annotations":[{"type":"text","x":20,"y":20,"text":"Test","color":"invalid"}]}'
reject '{"durationSeconds":0,"annotations":[{"type":"text","x":20,"y":20,"text":"Test"}]}'
if "$cli" --clear invalid >/dev/null 2>&1; then echo 'Unexpected clear success' >&2; exit 1; fi
echo 'All non-UI smoke tests passed.'
