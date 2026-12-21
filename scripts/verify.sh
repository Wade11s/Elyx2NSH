#!/usr/bin/env bash
# Everything that has to be true for the design contract to hold.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== design check (drift, policy, references) =="
node scripts/elyx2nsh.mjs check

echo "== node tests (middleware, fixtures, exit codes) =="
node --test tests/*.test.mjs

echo "== nsh check (TSX app types the generated theme) =="
(cd app && nsh check)

echo "== nsh build (the app bundles with the generated theme) =="
(cd app && nsh build)

echo "== nsh test (headless: tokens reach the runtime) =="
(cd app && nsh test)

if [[ "$(uname)" == "Darwin" ]]; then
  echo "== nsh test --target macos (the same parity on a real platform) =="
  (cd app && nsh test --target macos)
fi

echo "== cargo test (Rust constants match the IR) =="
(cd app-rs && cargo test --quiet)

echo "== baselines (Elyx renders are reproducible) =="
node scripts/elyx2nsh.mjs baseline --verify

echo "all green"
