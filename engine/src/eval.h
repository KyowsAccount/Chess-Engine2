// Avaliação estática: valor de cada peça em cada casa, no meio-jogo e no final (tabelas em eval_params.h), mais alguns termos de estrutura
// (EvalTerm), misturados pela fase do jogo.
#pragma once

#include "position.h"

namespace chess {

// Pontuação em centipeões (100 = um peão) do ponto de vista de quem joga:
// positivo é bom para o lado a jogar.
int evaluate(const Position& pos);

// Termos além das tabelas de casas (Fase 7). Cada um tem um peso de meio-jogo e outro de final em eval_params.h (EVAL_EXTRA_MG/EG).
enum EvalTerm : int {
  BISHOP_PAIR,                                  // dois ou mais bispos
  ROOK_OPEN, ROOK_SEMI,                         // torre em coluna sem peões / só sem peões próprios
  DOUBLED_PAWN, ISOLATED_PAWN,                  // peões extras na mesma coluna / sem peão amigo nas colunas vizinhas
  PASSED_2, PASSED_3, PASSED_4, PASSED_5, PASSED_6, PASSED_7,  // peão passado, pela fileira (vista da própria cor)
  MOB_KNIGHT, MOB_BISHOP, MOB_ROOK, MOB_QUEEN,  // casas atacadas, sem peça própria e sem ataque de peão adversário
  KING_SHIELD,                                  // peões próprios nas duas fileiras à frente do rei, nas colunas dele e vizinhas
  EVAL_TERMS
};

// Contagem de cada termo na posição (brancas menos pretas). Só para o comando de depuração `evalfeat`, usado pelo ajuste da avaliação.
void eval_term_counts(const Position& pos, int counts[EVAL_TERMS]);

}  // namespace chess
