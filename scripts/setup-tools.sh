#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
npm ci --registry=https://registry.npmjs.org --no-audit --no-fund
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/playwright-browsers"
./node_modules/.bin/playwright install webkit
if [ ! -d '/Applications/Google Chrome.app' ]; then
  ./node_modules/.bin/playwright install chromium
fi
sh scripts/verify-environment.sh
