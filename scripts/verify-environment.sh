#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node --version
npm --version
npm ls --depth=0
test -s .agents/skills/playwright-interactive/SKILL.md
if command -v ffmpeg >/dev/null; then ffmpeg -version | head -n 1; else echo "重新合成音乐需要 FFmpeg"; fi
node scripts/verify.mjs
npm test
npm run build
