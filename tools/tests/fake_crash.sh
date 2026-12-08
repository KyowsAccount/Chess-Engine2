#!/usr/bin/env bash
# Motor UCI FALSO para testar o juiz: cai assim que recebe o go
while read -r line; do
  case "$line" in
    uci) echo "id name fake_crash.sh"; echo "uciok" ;;
    isready) echo "readyok" ;;
    go*) exit 3 ;;
    quit) exit 0 ;;
  esac
done
