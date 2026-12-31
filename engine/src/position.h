// Posição do tabuleiro: peças, vez, roque, en passant, FEN e fazer/desfazer lance.
#pragma once

#include <string>

#include "bitboard.h"
#include "nnue.h"
#include "types.h"

namespace chess {

constexpr const char* START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// O que do_move precisa guardar para undo_move conseguir desfazer.
struct StateInfo {
  uint64_t key = 0;
  Piece captured = NO_PIECE;
  int castling = 0;
  Square ep = NO_SQUARE;
  int halfmove = 0;
  nnue::Accumulator acc;  // a conta da rede antes do lance; sem rede fica sem valor (não zerar: é 1 KB por nó)
};

class Position {
 public:
  // Devolve false (e deixa a posição como estava) se o FEN for inválido.
  bool set_fen(const std::string& fen);
  std::string fen() const;
  std::string to_string() const;  // tabuleiro em texto + FEN, para depuração

  Color side_to_move() const { return side_; }
  Piece piece_on(Square s) const { return board_[s]; }
  int castling_rights() const { return castling_; }
  Square ep_square() const { return ep_; }
  int halfmove() const { return halfmove_; }  // meios-lances desde a última captura ou lance de peão

  // Hash da posição (Zobrist), atualizado a cada lance. compute_key() recalcula do zero: serve para conferir a chave
  // incremental (go perftkeys).
  uint64_t key() const { return key_; }
  uint64_t compute_key() const;

  Bitboard occupied() const { return by_color_[WHITE] | by_color_[BLACK]; }
  Bitboard pieces(Color c) const { return by_color_[c]; }
  Bitboard pieces(PieceType t) const { return by_type_[t]; }
  Bitboard pieces(Color c, PieceType t) const { return by_type_[t] & by_color_[c]; }
  Square king_square(Color c) const { return lsb(pieces(c, KING)); }

  // Todas as peças (das duas cores) que atacam a casa s, dado o conjunto de casas ocupadas.
  Bitboard attackers_to(Square s, Bitboard occ) const;

  // O lance m dá xeque? Perguntado antes de jogar. m tem que ser legal e quieto (nem captura, nem en passant, nem promoção);
  // xeque descoberto e roque contam.
  bool quiet_gives_check(Move m) const;

  // O rei de quem joga está em xeque?
  bool in_check() const { return (attackers_to(king_square(side_), occupied()) & pieces(~side_)) != 0; }

  // O lance precisa ser legal na posição atual.
  void do_move(Move m, StateInfo& st);
  void undo_move(Move m, const StateInfo& st);

  // Posição morta (FIDE 5.2.2): nenhum mate é possível por sequência alguma de lances legais. Só reis; um cavalo ou um
  // bispo; ou só bispos, todos em casas da mesma cor.
  bool insufficient_material() const;

  // SEE: quanto material quem joga ganha (negativo: perde) se os dois lados trocarem na casa de destino até onde valer a
  // pena, cada um recapturando com a peça mais barata. Ignora cravadas. O lance precisa ser legal na posição.
  int see(Move m) const;

  // Lance nulo: passa a vez sem mexer em peça, só para a busca. Quem chama garante que a vez não está em xeque.
  void do_null_move(StateInfo& st);
  void undo_null_move(const StateInfo& st);

  // Liga (ou desliga, com nullptr) a rede de avaliação: o acumulador passa a acompanhar cada lance, como a chave Zobrist
  // (ADR 0001). A rede tem de viver mais que a posição e suas cópias.
  void attach(const nnue::Network* net);
  const nnue::Network* net() const { return net_; }
  const nnue::Accumulator& accumulator() const { return acc_; }

 private:
  void put_piece(Piece pc, Square s);
  void remove_piece(Square s);
  void move_piece(Square from, Square to);

  nnue::Accumulator acc_{};
  const nnue::Network* net_ = nullptr;
  uint64_t key_ = 0;
  Piece board_[64] = {};
  Bitboard by_type_[8] = {};
  Bitboard by_color_[2] = {};
  Color side_ = WHITE;
  int castling_ = 0;
  Square ep_ = NO_SQUARE;
  int halfmove_ = 0;
  int fullmove_ = 1;
};

}  // namespace chess
