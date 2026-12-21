#!/bin/sh
# The record-*.ts files of hooks/model/ and hooks/data/ are generated copies of the shared records package
# (packages/firstmate-records). This fails when a copy drifts from its source. It needs the repository: an installed copy of the
# plugin holds no package source to compare with, so there it fails and says so.
# `claude plugin test` runs only *.test.ts files in a sandbox that cannot read files, so this check has its own entry in `npm test`.
script="$(dirname "$0")/../../../packages/firstmate-records/scripts/sync.sh"
[ -f "$script" ] || { echo "(fail) no shared records package beside this plugin: run this test in the repository"; exit 1; }
sh "$script" --check
