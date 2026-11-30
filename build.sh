#!/bin/sh
# Збирає всі картки з src/ в один файл dist/ha-lite-cards.js — саме його підключає HACS.
set -e
cd "$(dirname "$0")"
VERSION=$(cat VERSION)
OUT=dist/ha-lite-cards.js
{
  printf '/*! ha-lite-cards v%s — https://github.com/Sergei2404/ha-lite-cards */\n' "$VERSION"
  printf "console.info('%%c HA-LITE-CARDS %%c v%s ', 'color:#fff;background:#34c759;font-weight:700', 'color:#34c759;background:#1c1c1e');\n" "$VERSION"
  for f in src/svitlo-lite-card.js src/battery-tile-card.js src/outage-tile-card.js; do
    printf '\n'
    cat "$f"
  done
} > "$OUT"
echo "built $OUT (v$VERSION)"
