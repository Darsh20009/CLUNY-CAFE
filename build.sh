#!/bin/sh
set -eu

if [ ! -x "node_modules/.bin/vite" ]; then
  echo "ERROR: Vite is missing. Run 'npm ci --include=dev' before 'npm run build'." >&2
  exit 1
fi

if [ ! -x "node_modules/.bin/esbuild" ]; then
  echo "ERROR: esbuild is missing. Run 'npm ci --include=dev' before 'npm run build'." >&2
  exit 1
fi

echo ">>> Running vite build..."
BUILD_ID="${VERCEL_GIT_COMMIT_SHA:-${REPLIT_GIT_COMMIT:-$(date -u +%Y%m%d%H%M%S)}}"
export VITE_BUILD_ID="$BUILD_ID"
node scripts/optimize-images.mjs
./node_modules/.bin/vite build
printf '{"version":"%s"}\n' "$BUILD_ID" > dist/public/version.json

echo ">>> Copying optimized assets into the Vercel bundle..."
find attached_assets -type f \( -iname '*.webp' -o -iname '*.optimized.webp' -o -iname '*.svg' \) -exec cp --parents {} dist/public/ \;
if [ -d "public" ]; then
  cp -rn public/. dist/public/
fi

echo ">>> Bundling server with esbuild..."
./node_modules/.bin/esbuild server/index.ts \
  --platform=node \
  --packages=external \
  --bundle \
  --format=esm \
  --minify \
  --define:process.env.NODE_ENV='"production"' \
  --outfile=dist/index.js

echo ">>> Build complete."
