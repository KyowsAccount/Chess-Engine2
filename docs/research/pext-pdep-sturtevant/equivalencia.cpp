#include <cstdio>
#include <fstream>
#include <string>
#include "bitboard.h"
#include "movegen.h"
#include "position.h"
using namespace chess;
static long long pos_n, caps, quiets, checks, bad;
static void visit(Position& p, int d) {
  MoveList all, cap; generate_legal(p, all); ++pos_n;
  if (!p.in_check()) {
    generate_captures(p, cap); int k = 0;
    for (int i = 0; i < all.count; ++i) { const Move m = all.moves[i];
      if (m.is_capture() || m.is_promotion()) { ++caps; if (k >= cap.count || !(cap.moves[k] == m)) ++bad; ++k; } }
    if (k != cap.count) ++bad;
  }
  for (int i = 0; i < all.count; ++i) { const Move m = all.moves[i]; StateInfo st;
    const bool q = !m.is_capture() && !m.is_promotion(); const bool g = q && p.quiet_gives_check(m);
    p.do_move(m, st);
    if (q) { ++quiets; checks += p.in_check(); if (g != p.in_check()) ++bad; }
    if (d > 1) visit(p, d - 1);
    p.undo_move(m, st); }
}
int main(int c, char** v) { init_bitboards(); std::ifstream f(v[1]); std::string l; const int d = std::stoi(v[2]);
  while (std::getline(f, l)) { if (!l.empty() && l.back() == '\r') l.pop_back(); if (l.empty()) continue; Position p; if (p.set_fen(l)) visit(p, d); }
  std::printf("posicoes %lld capturas/promocoes %lld quietos %lld (com xeque %lld) divergencias %lld\n", pos_n, caps, quiets, checks, bad); return bad != 0; }
