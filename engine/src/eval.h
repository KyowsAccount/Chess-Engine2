// Avaliação estática: valor de cada peça em cada casa, no meio-jogo e no final (tabelas em eval_params.h), misturadas pela fase do jogo.
#pragma once

#include "position.h"

namespace chess {

// Pontuação em centipeões (100 = um peão) do ponto de vista de quem joga:
// positivo é bom para o lado a jogar.
int evaluate(const Position& pos);

}  // namespace chess
