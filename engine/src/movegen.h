// Geração de lances legais.
#pragma once

#include "position.h"
#include "types.h"

namespace chess {

struct MoveList {
  Move moves[256];  // o máximo conhecido numa posição legal é 218
  int count = 0;

  void add(Move m) { moves[count++] = m; }
  const Move* begin() const { return moves; }
  const Move* end() const { return moves + count; }
};

// Preenche list com todos os lances legais do lado a jogar (promoção gera 4 lances).
void generate_legal(const Position& pos, MoveList& list);

// Só capturas (com en passant) e promoções legais, na mesma ordem relativa de generate_legal.
// Quem joga não pode estar em xeque: as fugas quietas ficariam de fora.
void generate_captures(const Position& pos, MoveList& list);

}  // namespace chess
