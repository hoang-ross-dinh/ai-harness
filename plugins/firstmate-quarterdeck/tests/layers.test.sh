#!/bin/sh
# Layer rule of hooks/: model imports only model and types; data imports model, data and types; view imports model, view and types;
# types.ts imports nothing; only register.ts imports app. A file in app/ may import anything.
# `claude plugin test` runs only *.test.ts files in a sandbox that cannot read files, so this check has its own entry in `npm test`.
cd "$(dirname "$0")/../hooks" || exit 1
fails=0 n=0
for f in model/*.ts data/*.ts view/*.ts types.ts register.ts app/*.ts; do
  [ -f "$f" ] || continue
  layer=${f%%/*}
  case "$f" in types.ts | register.ts) layer=${f%.ts} ;; esac
  for spec in $(sed -n "s/.*from '\([^']*\)'.*/\1/p" "$f"); do
    n=$((n + 1))
    case "$spec" in
      ./*) target=$layer ;;
      ../types.js) target=types ;;
      ../*/*) target=$(echo "$spec" | cut -d/ -f2) ;;
      *) target=external ;;
    esac
    case "$layer:$target" in
      model:model | model:types | data:data | data:model | data:types | view:view | view:model | view:types) ;;
      app:* | register:*) ;;
      *) echo "(fail) $f imports $spec ($layer must not import $target)"; fails=$((fails + 1)) ;;
    esac
    [ "$layer" != app ] && [ "$f" != register.ts ] && [ "$target" = app ] && { echo "(fail) $f imports app"; fails=$((fails + 1)); }
  done
done
echo "$n imports checked, $fails failed"
[ $fails -eq 0 ]
