// Rede neural de avaliação (NNUE), (768 -> N)x2 -> 1 com SCReLU, toda em inteiros. Formato e fórmula: ADR 0005.
// A Position guarda o acumulador e o atualiza a cada peça que entra ou sai do tabuleiro (ADR 0001).
#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

#include "types.h"

namespace chess::nnue {

constexpr int INPUTS = 768;
constexpr int MAX_HIDDEN = 256;  // múltiplo de 16; limita a soma de cada perspectiva a menos de 2^31

// Soma das colunas das características ativas, uma por perspectiva. Só as primeiras N posições são usadas.
struct Accumulator {
  alignas(32) int16_t v[2][MAX_HIDDEN];
};

class Network {
 public:
  // Lê um arquivo .mnue. Devolve "" se deu certo ou o motivo da recusa; em caso de erro a rede não muda.
  std::string load(const std::string& path);
  std::string load_bytes(const uint8_t* data, size_t size);

  int hidden() const { return hidden_; }

  void reset(Accumulator& acc) const;  // tabuleiro vazio: só o viés
  void add(Accumulator& acc, Piece pc, Square s) const;
  void sub(Accumulator& acc, Piece pc, Square s) const;
  void move(Accumulator& acc, Piece pc, Square from, Square to) const;  // sub + add numa passada só
  void copy(Accumulator& dst, const Accumulator& src) const;            // só as N posições em uso

  // Centipeões do ponto de vista de quem joga.
  int evaluate(const Accumulator& acc, Color stm) const;

 private:
  int hidden_ = 0;
  int qa_ = 0, qb_ = 0, scale_ = 0;
  std::vector<int16_t> feature_weights_;  // INPUTS colunas de N
  std::vector<int16_t> feature_bias_;     // N
  std::vector<int16_t> output_weights_;   // 2N: primeiro a perspectiva de quem joga
  int32_t output_bias_ = 0;
};

}  // namespace chess::nnue
