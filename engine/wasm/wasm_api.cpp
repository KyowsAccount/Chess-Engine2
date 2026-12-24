// Interface do motor para o navegador (WebAssembly). Compilada só por build.sh;
// o motor nativo e o CMake não mudam. Sem threads: cada chamada roda do início ao fim.
//
// As strings entram e saem por buffers fixos na memória do módulo (w_in_ptr, w_in2_ptr,
// w_out_ptr), porque passar ponteiros entre JavaScript e WebAssembly é o jeito mais simples
// de não depender de nada além do módulo.
#include <atomic>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

#include "../src/bitboard.h"
#include "../src/eval.h"
#include "../src/movegen.h"
#include "../src/nnue.h"
#include "../src/position.h"
#include "../src/search.h"
#include "rede_embutida.h"  // gerado pelo build.sh a partir de engine/nets/

using namespace chess;

// O libc++ para wasm32-wasi chama estas ao falhar uma alocação; sem exceções, só aborta.
extern "C" void* __cxa_allocate_exception(unsigned long) { __builtin_trap(); }
extern "C" void __cxa_throw(void*, void*, void (*)(void*)) { __builtin_trap(); }

#define EXPORT(name) extern "C" __attribute__((used, export_name(#name)))

namespace {

char g_in[4096];
char g_in2[256];
char g_lances[4096];      // lances desde o FEN de g_in ("e2e4 e7e5 ..."): a busca precisa deles para ver repetições
char g_out[1 << 16];

nnue::Network g_rede;   // a mesma rede do motor nativo (ADR 0005)
bool g_com_rede = false;

int out_text(const std::string& s) {
  const size_t n = s.size() < sizeof(g_out) - 1 ? s.size() : sizeof(g_out) - 1;
  std::memcpy(g_out, s.data(), n);
  g_out[n] = '\0';
  return int(n);
}

bool load(Position& pos) { return pos.set_fen(g_in); }

// Como o "position ... moves" do UCI: joga os lances de g_lances sobre `pos` e guarda as chaves das posições anteriores.
// Consome o texto, para uma análise seguinte sem histórico não herdar o desta. Devolve false se um lance for ilegal.
bool replay(Position& pos, std::vector<uint64_t>& keys) {
  const std::string text(g_lances);
  g_lances[0] = '\0';
  size_t i = 0;
  while (i < text.size()) {
    size_t j = text.find(' ', i);
    if (j == std::string::npos) j = text.size();
    const std::string lance = text.substr(i, j - i);
    i = j + 1;
    if (lance.empty()) continue;
    MoveList list;
    generate_legal(pos, list);
    bool found = false;
    for (const Move m : list) {
      if (move_to_uci(m) == lance) {
        StateInfo st;
        keys.push_back(pos.key());
        pos.do_move(m, st);
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

uint32_t perft(Position& pos, int depth) {
  if (depth <= 0) return 1;
  MoveList list;
  generate_legal(pos, list);
  if (depth == 1) return uint32_t(list.count);
  uint32_t nodes = 0;
  StateInfo st;
  for (const Move m : list) {
    pos.do_move(m, st);
    nodes += perft(pos, depth - 1);
    pos.undo_move(m, st);
  }
  return nodes;
}

}  // namespace

EXPORT(w_init) int w_init() {
  init_bitboards();
  g_com_rede = g_rede.load_bytes(REDE_EMBUTIDA, sizeof(REDE_EMBUTIDA)).empty();
  return g_com_rede;
}

EXPORT(w_in_ptr) char* w_in_ptr() { return g_in; }
EXPORT(w_in_size) int w_in_size() { return int(sizeof(g_in)); }
EXPORT(w_in2_ptr) char* w_in2_ptr() { return g_in2; }
EXPORT(w_in2_size) int w_in2_size() { return int(sizeof(g_in2)); }
EXPORT(w_moves_ptr) char* w_moves_ptr() { return g_lances; }
EXPORT(w_moves_size) int w_moves_size() { return int(sizeof(g_lances)); }
EXPORT(w_out_ptr) const char* w_out_ptr() { return g_out; }

EXPORT(w_version) int w_version() { return out_text("Mapinguari 0.5 (WebAssembly)"); }

// FEN em g_in. Escreve os lances legais em UCI separados por espaço. Devolve a quantidade (-1 = FEN inválido).
EXPORT(w_legal_moves) int w_legal_moves() {
  Position pos;
  if (!load(pos)) return -1;
  MoveList list;
  generate_legal(pos, list);
  std::string s;
  for (const Move m : list) s += (s.empty() ? "" : " ") + move_to_uci(m);
  out_text(s);
  return list.count;
}

// 0 normal, 1 xeque, 2 xeque-mate, 3 afogamento, -1 FEN inválido.
EXPORT(w_status) int w_status() {
  Position pos;
  if (!load(pos)) return -1;
  MoveList list;
  generate_legal(pos, list);
  if (list.count == 0) return pos.in_check() ? 2 : 3;
  return pos.in_check() ? 1 : 0;
}

// FEN em g_in e lance em g_in2. Escreve o FEN novo. 0 = ok, -1 = lance ilegal, -2 = FEN inválido.
EXPORT(w_apply) int w_apply() {
  Position pos;
  if (!load(pos)) return -2;
  MoveList list;
  generate_legal(pos, list);
  for (const Move m : list) {
    if (move_to_uci(m) == g_in2) {
      StateInfo st;
      pos.do_move(m, st);
      out_text(pos.fen());
      return 0;
    }
  }
  return -1;
}

// Material das brancas menos o das pretas, em unidades de peão (P1 N3 B3 R5 Q9).
EXPORT(w_material) int w_material() {
  Position pos;
  if (!load(pos)) return -100000;
  static const int value[7] = {0, 1, 3, 3, 5, 9, 0};
  int total = 0;
  for (int pt = PAWN; pt <= QUEEN; ++pt)
    total += value[pt] * (popcount(pos.pieces(WHITE, PieceType(pt))) - popcount(pos.pieces(BLACK, PieceType(pt))));
  return total;
}

EXPORT(w_perft) uint32_t w_perft(int depth) {
  Position pos;
  if (!load(pos)) return 0;
  return perft(pos, depth);
}

// Analisa o FEN de g_in. depth = profundidade máxima; movetime_ms > 0 limita também o tempo.
// Escreve uma linha por variante da ÚLTIMA profundidade completa:
//   "<multipv> <profundidade> <cp|mate> <valor> <nós> <ms> <lance1 lance2 ...>"
// com a pontuação do ponto de vista de quem joga. Devolve o número de linhas
// (0 = sem lance legal, -1 = FEN inválido).
EXPORT(w_analyze) int w_analyze(int depth, int movetime_ms, int multipv, int keep_tt) {
  Position pos;
  if (g_com_rede) pos.attach(&g_rede);  // ligada antes do FEN, que mantém a rede
  if (!load(pos)) return -1;

  // Tabela de transposição zerada a cada análise: o resultado de uma posição não depende do que foi analisado antes
  // (o rótulo de um lance tem de ser o mesmo em qualquer ordem). Limpar custa tempo constante.
  // keep_tt: 1 = aprofundamento em segundo plano, que mantém a tabela e só devolve profundidade completa; 2 = lance de quem
  // pensou na vez do adversário, que mantém a tabela e aproveita a iteração cortada como num lance normal.
  if (!keep_tt) tt_clear();

  Limits limits;
  limits.max_depth = depth > 0 ? depth : 1;
  limits.multipv = multipv > 0 ? multipv : 1;
  // Por tempo, só o limite duro: o lance usa o tempo todo, e o que a última iteração (cortada) já achou é aproveitado.
  if (movetime_ms > 0) limits.hard_us = int64_t(movetime_ms) * 1000;
  limits.keep_partial = keep_tt != 1;  // no aprofundamento só vale profundidade completa
  if (!replay(pos, limits.history)) return -1;
  static uint64_t last_root = 0;
  limits.same_root = keep_tt && pos.key() == last_root;
  last_root = pos.key();

  std::vector<SearchInfo> all;
  std::atomic<bool> stop{false};
  const SearchResult result = search(pos, limits, stop, [&](const SearchInfo& info) { all.push_back(info); });
  if (result.best.data == 0 || all.empty()) return result.best.data == 0 ? 0 : -1;

  const int last = all.back().depth;
  std::string text;
  int lines = 0;
  for (const SearchInfo& info : all) {
    if (info.depth != last) continue;
    const bool mate = info.score >= VALUE_MATE - MAX_PLY || info.score <= -VALUE_MATE + MAX_PLY;
    int value = info.score;
    if (mate) {
      const int plies = VALUE_MATE - (info.score > 0 ? info.score : -info.score);
      value = (info.score > 0 ? 1 : -1) * ((plies + 1) / 2);
    }
    char head[128];
    std::snprintf(head, sizeof(head), "%d %d %s %d %llu %lld", info.multipv, info.depth, mate ? "mate" : "cp", value,
                  (unsigned long long)info.nodes, (long long)info.time_ms);
    text += head;
    for (const Move m : info.pv) text += " " + move_to_uci(m);
    text += '\n';
    ++lines;
  }
  out_text(text);
  return lines;
}
