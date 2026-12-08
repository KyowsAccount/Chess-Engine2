// Busca: aprofundamento iterativo + alpha-beta (negamax) + busca de quiescência.
//
// Esta é a base deliberadamente simples da meta 2. Ainda NÃO tem tabela de
// transposição, killers, poda por lance nulo, redução de lances tardios nem
// janelas de aspiração: cada uma dessas é uma melhoria da meta 5, a ser
// aceita só se ganhar nos testes entre versões.
#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <vector>

#include "position.h"

namespace chess {

constexpr int VALUE_INF = 32000;
constexpr int VALUE_MATE = 30000;  // xeque-mate dado no ply p vale VALUE_MATE - p
constexpr int MAX_PLY = 128;

struct Limits {
  int max_depth = 64;
  // Em microssegundos: com o relógio quase no fim, um lance precisa caber em
  // bem menos de 1 ms, e milissegundos inteiros não têm essa resolução.
  int64_t soft_us = 0;  // depois disso não começa outra iteração (0 = sem limite)
  int64_t hard_us = 0;  // depois disso interrompe a busca no meio (0 = sem limite)
};

struct SearchInfo {
  int depth;
  int score;  // centipeões, ou perto de ±VALUE_MATE se houver mate
  uint64_t nodes;
  int64_t time_ms;
  std::vector<Move> pv;
};

struct SearchResult {
  Move best;  // data == 0 quando não há lance legal
  int score = 0;
  int depth = 0;
  uint64_t nodes = 0;
};

using InfoCallback = std::function<void(const SearchInfo&)>;

// Devolve sempre um lance legal se existir algum. `stop` pode ser ligado por
// outra thread para interromper a busca (a meta 3 vai usar isso); o lance
// devolvido é o da última iteração completa.
SearchResult search(Position& pos, const Limits& limits, std::atomic<bool>& stop,
                    const InfoCallback& on_info);

}  // namespace chess
