#!/bin/sh
# Layer rule of hooks/: model imports only model and types; data imports model, data and types; view imports model, view and types;
# types.ts imports nothing; only register.ts and the files of app/ import app. A file in app/ may import anything.
# `claude plugin test` runs only *.test.ts files in a sandbox that cannot read files, so this check has its own entry in `npm test`.
cd "$(dirname "$0")/../hooks" || exit 1
fails=0 n=0
for f in model/*.ts data/*.ts view/*.ts types.ts register.ts app/*.ts; do
  [ -f "$f" ] || continue
  layer=${f%%/*}
  case "$f" in types.ts | register.ts) layer=${f%.ts} ;; esac
  # the specifier of `from '..'`, a side-effect `import '..'` and a dynamic `import('..')`, in single or double quotes
  for spec in $(sed -n -E "s/.*(from|import)[ (]*['\"]([^'\" ]+)['\"].*/\2/p" "$f"); do
    n=$((n + 1))
    case "$spec" in
      ./*/*) target=$(echo "$spec" | cut -d/ -f2) ;; # types.ts and register.ts sit above the folders
      ./*) target=$layer ;;
      ../types.js) target=types ;;
      ../*/*) target=$(echo "$spec" | cut -d/ -f2) ;;
      *) target=external ;;
    esac
    case "$layer:$target" in
      model:model | model:types | data:data | data:model | data:types | view:view | view:model | view:types) ;;
      app:* | register:*) ;;
      *) echo "(fail) $f imports $spec: $layer must not import $target"; fails=$((fails + 1)) ;;
    esac
    [ "$layer" != app ] && [ "$f" != register.ts ] && [ "$target" = app ] && { echo "(fail) $f imports app"; fails=$((fails + 1)); }
  done
done
# a .ts file the loop above did not scan (a nested folder, a new folder) is in no layer
stray=$(find . -name '*.ts' | grep -vE '^\./(model|data|view|app)/[^/]+\.ts$|^\./(types|register)\.ts$')
[ -z "$stray" ] || { echo "(fail) not in a layer: $stray"; fails=$((fails + 1)); }
echo "$n imports checked, $fails failed"
[ "$n" -gt 0 ] && [ $fails -eq 0 ]
