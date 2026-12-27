#!/usr/bin/env bash
# Builds the app with Vite (when installed) or falls back to esbuild, then runs the browser test.
set -e
cd "$(dirname "$0")/.."
OUT=${E2E_DIST:-/tmp/planora-e2e-dist}
rm -rf "$OUT"; mkdir -p "$OUT"
if [ -x node_modules/.bin/vite ]; then
  npx vite build --outDir "$OUT" --emptyOutDir
else
  ESB=${ESBUILD:-esbuild}
  $ESB src/main.jsx --bundle --splitting --format=esm --outdir="$OUT/assets" --jsx=automatic --loader:.js=jsx --loader:.webp=file --asset-names='[name]-[hash]' --public-path=/assets --define:process.env.NODE_ENV='"production"' --minify --log-level=warning
  sed -e 's#<script type="module" src="/src/main.jsx"></script>#<link rel="stylesheet" href="/assets/main.css" /><script type="module" src="/assets/main.js"></script>#' index.html > "$OUT/index.html"
fi
node e2e/run.mjs "$OUT"

# Admin dashboard (the Vite build above already contains admin.html).
if [ ! -f "$OUT/admin.html" ]; then
  ESB=${ESBUILD:-esbuild}
  $ESB src/admin/main.jsx --bundle --format=esm --outfile="$OUT/assets/admin.js" --jsx=automatic --loader:.js=jsx --define:process.env.NODE_ENV='"production"' --minify --log-level=warning
  sed -e 's#<script type="module" src="/src/admin/main.jsx"></script>#<link rel="stylesheet" href="/assets/admin.css" /><script type="module" src="/assets/admin.js"></script>#' admin.html > "$OUT/admin.html"
fi
node e2e/admin.mjs "$OUT"
