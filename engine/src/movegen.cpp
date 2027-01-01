#include "movegen.h"

namespace chess {

// Como a legalidade é decidida (sem fazer e desfazer cada lance):
//  - Peças "presas" (pinned) só podem andar ao longo da linha que as liga ao rei.
//  - Em xeque simples, só vale capturar o atacante ou bloquear a linha (`target`).
//    Em xeque duplo, só o rei se move (`target` vazio).
//  - O rei só vai para casas não atacadas, calculando os ataques sem o próprio rei
//    (senão ele "esconderia" a casa atrás de si de uma torre que dá xeque).
//  - En passant é o único lance que tira duas peças da mesma fileira de uma vez,
//    então é verificado simulando o tabuleiro resultante.
// CAPTURES: só capturas e promoções, para a quiescência fora de xeque.
template <bool CAPTURES>
static void generate(const Position& pos, MoveList& list) {
  list.count = 0;

  const Color us = pos.side_to_move();
  const Color them = ~us;
  const Square ksq = pos.king_square(us);
  const Bitboard occ = pos.occupied();
  const Bitboard ours = pos.pieces(us);
  const Bitboard theirs = pos.pieces(them);

  const Bitboard checkers = pos.attackers_to(ksq, occ) & theirs;

  // Peças nossas presas: única peça entre o rei e uma torre/bispo/dama adversária alinhada.
  Bitboard pinned = 0;
  Bitboard snipers =
      (rook_attacks(ksq, 0) & (pos.pieces(them, ROOK) | pos.pieces(them, QUEEN))) |
      (bishop_attacks(ksq, 0) & (pos.pieces(them, BISHOP) | pos.pieces(them, QUEEN)));
  while (snipers) {
    const Bitboard between = Between[ksq][pop_lsb(snipers)] & occ;
    if (between && !more_than_one(between)) pinned |= between & ours;
  }

  // Casas de destino aceitáveis para peças que não são o rei.
  Bitboard target = CAPTURES ? theirs : ~0ULL;
  if (checkers) {
    target = more_than_one(checkers) ? 0 : (Between[ksq][lsb(checkers)] | checkers);
  }

  // Cavalo, bispo, torre e dama.
  for (PieceType pt : {KNIGHT, BISHOP, ROOK, QUEEN}) {
    Bitboard pcs = pos.pieces(us, pt);
    while (pcs) {
      const Square from = pop_lsb(pcs);
      Bitboard attacks = pt == KNIGHT   ? KnightAttacks[from]
                         : pt == BISHOP ? bishop_attacks(from, occ)
                         : pt == ROOK   ? rook_attacks(from, occ)
                                        : queen_attacks(from, occ);
      attacks &= ~ours & target;
      if (pinned & bit(from)) attacks &= Line[from][ksq];
      while (attacks) {
        const Square to = pop_lsb(attacks);
        list.add(Move(from, to, (theirs & bit(to)) ? CAPTURE : QUIET));
      }
    }
  }

  // Peões.
  const int up = us == WHITE ? 8 : -8;
  const int start_rank = us == WHITE ? 1 : 6;
  const int promo_rank = us == WHITE ? 7 : 0;
  const Square ep = pos.ep_square();

  auto add_pawn_move = [&](Square from, Square to, bool capture) {
    if (rank_of(to) == promo_rank) {
      for (int k = 0; k < 4; ++k) list.add(Move(from, to, PROMOTION + k + (capture ? CAPTURE : 0)));
    } else {
      list.add(Move(from, to, capture ? CAPTURE : QUIET));
    }
  };

  Bitboard pawns = pos.pieces(us, PAWN);
  while (pawns) {
    const Square from = pop_lsb(pawns);
    const Bitboard pin_mask = (pinned & bit(from)) ? Line[from][ksq] : ~0ULL;
    const Bitboard allowed = (CAPTURES ? ~0ULL : target) & pin_mask;
    if (CAPTURES && rank_of(from + up) != promo_rank && !(PawnAttacks[us][from] & (theirs | (ep != NO_SQUARE ? bit(ep) : 0)))) continue;

    const Square one = from + up;
    if (!(occ & bit(one))) {
      if ((allowed & bit(one)) && (!CAPTURES || rank_of(one) == promo_rank)) add_pawn_move(from, one, false);
      if (!CAPTURES && rank_of(from) == start_rank) {
        const Square two = one + up;
        if (!(occ & bit(two)) && (allowed & bit(two))) list.add(Move(from, two, DOUBLE_PUSH));
      }
    }

    Bitboard captures = PawnAttacks[us][from] & theirs & allowed;
    while (captures) add_pawn_move(from, pop_lsb(captures), true);

    if (ep != NO_SQUARE && (PawnAttacks[us][from] & bit(ep))) {
      const Square capsq = ep + (us == WHITE ? -8 : 8);
      const Bitboard occ_after = (occ ^ bit(from) ^ bit(capsq)) | bit(ep);
      if (!(pos.attackers_to(ksq, occ_after) & theirs & ~bit(capsq)))
        list.add(Move(from, ep, EP_CAPTURE));
    }
  }

  // Rei (lances normais).
  const Bitboard occ_without_king = occ ^ bit(ksq);
  Bitboard king_moves = KingAttacks[ksq] & (CAPTURES ? theirs : ~ours);
  while (king_moves) {
    const Square to = pop_lsb(king_moves);
    if (!(pos.attackers_to(to, occ_without_king) & theirs))
      list.add(Move(ksq, to, (theirs & bit(to)) ? CAPTURE : QUIET));
  }

  // Roque: sem xeque, casas entre rei e torre vazias, e o rei não passa nem
  // chega a casa atacada. (set_fen e do_move garantem rei e torre no lugar
  // sempre que o direito existe.)
  if (!CAPTURES && !checkers) {
    auto attacked = [&](Square s) { return (pos.attackers_to(s, occ) & theirs) != 0; };
    const int rights = pos.castling_rights();
    const Square base = us == WHITE ? 0 : 56;  // a1 ou a8
    const bool can_oo = rights & (us == WHITE ? WHITE_OO : BLACK_OO);
    const bool can_ooo = rights & (us == WHITE ? WHITE_OOO : BLACK_OOO);
    if (can_oo && !(occ & (bit(base + 5) | bit(base + 6))) && !attacked(base + 5) &&
        !attacked(base + 6))
      list.add(Move(base + 4, base + 6, KING_CASTLE));
    if (can_ooo && !(occ & (bit(base + 1) | bit(base + 2) | bit(base + 3))) &&
        !attacked(base + 3) && !attacked(base + 2))
      list.add(Move(base + 4, base + 2, QUEEN_CASTLE));
  }
}

void generate_legal(const Position& pos, MoveList& list) { generate<false>(pos, list); }
void generate_captures(const Position& pos, MoveList& list) { generate<true>(pos, list); }

}  // namespace chess
