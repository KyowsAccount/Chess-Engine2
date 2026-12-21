// Tabelas de histórico, que só servem para ordenar os lances quietos (ADR 0006). Só cabeçalho.
#pragma once

#include <algorithm>
#include <cstdint>
#include <cstdlib>

namespace chess {

constexpr int HISTORY_MAX = 7000;  // abaixo da nota dos killers na ordenação

// Atualização saturada: cada bônus puxa o valor de volta na proporção do que ele já acumulou, então |h| nunca passa de
// HISTORY_MAX (e cabe no int16).
inline void history_update(int16_t& h, int bonus) {
  bonus = std::clamp(bonus, -HISTORY_MAX, HISTORY_MAX);
  h = int16_t(h + bonus - h * std::abs(bonus) / HISTORY_MAX);
}

}  // namespace chess
