#!/usr/bin/env bash
# Motor UCI FALSO para testar o juiz: sempre joga e2e5 (ilegal)
while read -r line; do
  case "$line" in
    uci) echo "id name fake_illegal.sh"; echo "uciok" ;;
    isready) echo "readyok" ;;
    go*) echo "bestmove e2e5" ;;
    quit) exit 0 ;;
  esac
done
