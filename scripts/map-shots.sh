#!/bin/bash
# Phase 15: the same four emulator views of the map, for before/after.
# Usage: scripts/map-shots.sh <name>   -> devlog/Phase_15_MapPolish/shots/<name>-<view>.png
# Reloads the managed page, enters XR, presses Play, then frames each view.

cd "$(dirname "$0")/.."
source ~/.nvm/nvm.sh >/dev/null
OUT=devlog/Phase_15_MapPolish/shots; mkdir -p "$OUT"
x() { command npx iwsdk "$@" >/dev/null 2>&1; }
x browser reload
for i in $(seq 1 40); do
  if command npx iwsdk xr enter 2>/dev/null | grep -q '"success": true'; then break; fi; sleep 3
done
sleep 2
x xr look-at --input-json '{"device":"controller-right","target":{"x":-0.18,"y":1.5,"z":-1.9}}'
x xr select --input-json '{"device":"controller-right"}'
sleep 1
GAME=$(command npx iwsdk ecs find --input-json '{"withComponents":["GameState"]}' 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['data']['result']['entities'][0]['entityIndex'])")
x ecs set-component --input-json "{\"entityIndex\":$GAME,\"componentId\":\"GameState\",\"field\":\"godMode\",\"value\":true}"
for c in controller-left controller-right; do x xr set-transform --input-json "{\"device\":\"$c\",\"position\":{\"x\":0,\"y\":-4,\"z\":0}}"; done
shot() { # name x y z pitch yaw
  x xr set-transform --input-json "{\"device\":\"headset\",\"position\":{\"x\":$2,\"y\":$3,\"z\":$4},\"orientation\":{\"pitch\":$5,\"yaw\":$6,\"roll\":0}}"
  sleep 0.6
  command npx iwsdk browser screenshot --output-file "$OUT/$1-$7.png" >/dev/null 2>&1 && echo "$OUT/$1-$7.png"
}
shot "$1" 0 1.6 0 8 -20 spawn
shot "$1" 0 1.6 20 3 0 north
shot "$1" 0 14 26 -32 0 above
shot "$1" 0 1.6 0 0 135 southeast
shot "$1" 10.5 1.7 -1.5 -8 -61 brazier
shot "$1" 6.5 2.2 -1.5 -12 -59 ruin
