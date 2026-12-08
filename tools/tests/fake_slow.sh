#!/usr/bin/env bash
# Motor UCI FALSO para testar o juiz: responde um lance legal, mas depois de 0,6 s (estoura o relógio de 300 ms)
while read -r line; do
  case "$line" in
    uci) echo "id name fake_slow.sh"; echo "uciok" ;;
    isready) echo "readyok" ;;
    go*) sleep 0.6; echo "bestmove e2e4" ;;
    quit) exit 0 ;;
  esac
done
