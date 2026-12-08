// Avaliação estática: material + valor das casas (tabelas geradas por fórmula).
#pragma once

#include "position.h"

namespace chess {

// Precisa ser chamada uma vez no início, junto com init_bitboards().
void init_eval();

// Pontuação em centipeões (100 = um peão) do ponto de vista de quem joga:
// positivo é bom para o lado a jogar.
int evaluate(const Position& pos);

}  // namespace chess
