#include "bitboard.h"
#include "eval.h"
#include "uci.h"

int main() {
  chess::init_bitboards();
  chess::uci_loop();
  return 0;
}
