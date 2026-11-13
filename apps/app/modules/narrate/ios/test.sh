#!/bin/sh
# Compiles and runs the module's pure Swift tests on the Mac.
set -e
cd "$(dirname "$0")"
out="${TMPDIR:-/tmp}/narrate-tests-$$"
xcrun swiftc -parse-as-library -o "$out" Timings.swift Timeline.swift *Tests.swift
"$out"
rm -f "$out"
