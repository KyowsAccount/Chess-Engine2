// Limites da atualização de histórico (history.h): um estouro no int16 corromperia a ordenação sem nenhum outro aviso.
#include <cstdio>

#include "../src/history.h"

using namespace chess;

int main() {
  int failures = 0;
  auto check = [&](const char* what, int got, int want) {
    if (got != want) {
      std::printf("ERRO %s: obtido %d, esperado %d\n", what, got, want);
      ++failures;
    }
  };

  int16_t h = 0;
  history_update(h, 100);
  check("do zero, o valor é o próprio bônus", h, 100);
  for (int i = 0; i < 10000; ++i) history_update(h, HISTORY_MAX);
  check("bônus repetido satura no teto", h, HISTORY_MAX);
  history_update(h, 1200);
  check("no teto, outro bônus não passa dele", h, HISTORY_MAX);
  history_update(h, -700);
  check("no teto, a penalidade de um décimo tira um décimo do teto e soma a penalidade", h, HISTORY_MAX - 700 - 700);
  for (int i = 0; i < 10000; ++i) history_update(h, -HISTORY_MAX);
  check("penalidade repetida satura no piso", h, -HISTORY_MAX);
  history_update(h, 10 * HISTORY_MAX);
  check("bônus maior que o teto é cortado", h, HISTORY_MAX);

  std::printf("history_test: %d falha(s)\n", failures);
  return failures ? 1 : 0;
}
