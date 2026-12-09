#!/usr/bin/env bash
# O Stockfish lite do site (docs/stockfish/), rodando em Node como um motor UCI qualquer.
# É exatamente o arquivo que o site publica; serve para medir a força dele com o chess-tools.
exec node --no-warnings "$(dirname "$0")/../../docs/stockfish/stockfish-19-lite-single.js"
