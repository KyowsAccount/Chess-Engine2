#!/usr/bin/env bash
# Motor UCI FALSO que anuncia algumas opções e registra em $FAKE_LOG tudo que recebe.
log="${FAKE_LOG:-/dev/null}"
while read -r line; do
  echo "$line" >> "$log"
  case "$line" in
    uci)
      echo "id name fake-options"
      echo "option name Threads type spin default 1 min 1 max 64"
      echo "option name UCI_LimitStrength type check default false"
      echo "option name UCI_Elo type spin default 1320 min 1320 max 3190"
      echo "uciok" ;;
    isready) echo "readyok" ;;
    quit) exit 0 ;;
  esac
done
