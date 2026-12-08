#!/usr/bin/env bash
# Motor UCI FALSO de análise, para provar que o verificador reprova defeitos.
# Uso (via fake_a_<modo>.sh): fake_analysis.sh <modo>
#   instant     responde bestmove na hora, mesmo em "go infinite"
#   nostop      ignora o "stop" (nunca manda bestmove)
#   slowstop    leva 0,5 s para responder ao "stop"
#   illegalpv   manda uma PV com lance ilegal
#   doublebest  manda dois bestmove depois do "stop"
#   blocking    trava 1 s depois do "go" (não responde "isready" a tempo)
#   multipv_dup MultiPV com todas as linhas começando pelo mesmo lance
mode="$1"; mpv=1
info() {  # profundidade, número da linha, PV
  echo "info depth $1 multipv $2 score cp 0 nodes $((100 * $1)) time 1 pv $3"
}
infos() { for d in 1 2 3 4; do info "$d" 1 "${1:-e2e4 e7e5}"; done; }

while read -r line; do
  case "${line}" in
    uci) echo "id name fake-${mode}"; echo "uciok" ;;
    isready) echo "readyok" ;;
    setoption*) mpv="${line##* }" ;;
    "go infinite")
      case "${mode}" in
        instant) info 1 1 "e2e4"; echo "bestmove e2e4" ;;
        illegalpv) infos "e2e4 e7e5 e2e5" ;;
        blocking) infos; sleep 1 ;;
        *) infos ;;
      esac ;;
    "go depth"*)
      depth="${line##* }"
      for ((d = 1; d <= depth; d++)); do
        for ((k = 1; k <= mpv; k++)); do info "$d" "$k" "e2e4 e7e5"; done
      done
      echo "bestmove e2e4" ;;
    go*) info 1 1 "e2e4"; sleep 0.1; echo "bestmove e2e4" ;;
    stop)
      case "${mode}" in
        nostop) ;;
        slowstop) sleep 0.5; echo "bestmove e2e4" ;;
        doublebest) echo "bestmove e2e4"; echo "bestmove e2e4" ;;
        instant) ;;
        *) echo "bestmove e2e4" ;;
      esac ;;
    quit) exit 0 ;;
  esac
done
