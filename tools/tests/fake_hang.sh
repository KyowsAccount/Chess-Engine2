#!/usr/bin/env bash
# Motor UCI FALSO para testar o juiz: recebe o go e nunca responde
while read -r line; do
  case "$line" in
    uci) echo "id name fake_hang.sh"; echo "uciok" ;;
    isready) echo "readyok" ;;
    go*) sleep 5 ;;
    quit) exit 0 ;;
  esac
done
