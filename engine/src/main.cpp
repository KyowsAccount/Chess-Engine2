#include <string>

#include "bitboard.h"
#include "eval.h"
#include "uci.h"

int main(int argc, char** argv) {
  chess::init_bitboards();
  if (argc > 1 && std::string(argv[1]) == "bench") {  // `motor bench [profundidade]`: roda e sai
    std::string args;
    for (int i = 2; i < argc; ++i) args += std::string(argv[i]) + ' ';
    chess::uci_bench(args);
    return 0;
  }
  chess::uci_loop();
  return 0;
}
