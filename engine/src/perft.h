// Perft: conta as folhas da árvore de lances legais até uma profundidade.
// É o teste padrão para provar que o gerador de lances está certo.
#pragma once

#include <cstdint>
#include <ostream>

#include "position.h"

namespace chess {

uint64_t perft(Position& pos, int depth);

// Imprime "lance: contagem" para cada lance da raiz (em ordem alfabética),
// depois uma linha "Nodes: total" e uma "Time: x ms". Devolve o total.
uint64_t perft_divide(Position& pos, int depth, std::ostream& out);

}  // namespace chess
