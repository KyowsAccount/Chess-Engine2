// Testes da rede (ADR 0001 e 0005). Monta uma rede aleatória byte a byte, confere a carga e as recusas, o acumulador
// incremental contra o recálculo do zero e a avaliação contra uma conta escalar independente.
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <random>
#include <string>
#include <vector>

#include "../src/bitboard.h"
#include "../src/movegen.h"
#include "../src/nnue.h"
#include "../src/position.h"

using namespace chess;

namespace {

int failures = 0;

void check(bool ok, const std::string& what) {
  if (!ok) {
    ++failures;
    std::printf("FALHOU: %s\n", what.c_str());
  }
}

struct RawNet {
  uint32_t n = 32;
  int32_t qa = 255, qb = 64, scale = 179, bias = 1234;
  std::vector<int16_t> fw, fb, ow;

  explicit RawNet(uint32_t hidden, uint32_t seed) : n(hidden) {
    std::mt19937 rng(seed);
    auto pick = [&](int lo, int hi) { return int16_t(lo + int(rng() % uint32_t(hi - lo + 1))); };
    fw.resize(768 * size_t(n));
    fb.resize(n);
    ow.resize(2 * size_t(n));
    for (auto& w : fw) w = pick(-200, 200);
    for (auto& w : fb) w = pick(-200, 200);
    for (auto& w : ow) w = pick(-127, 127);
  }

  std::vector<uint8_t> bytes() const {
    std::vector<uint8_t> out = {'M', 'N', 'U', 'E'};
    auto put = [&](const void* p, size_t size) {
      const auto* b = static_cast<const uint8_t*>(p);
      out.insert(out.end(), b, b + size);
    };
    const uint32_t version = 1, inputs = 768;
    put(&version, 4);
    put(&inputs, 4);
    put(&n, 4);
    put(&qa, 4);
    put(&qb, 4);
    put(&scale, 4);
    put(fw.data(), fw.size() * 2);
    put(fb.data(), fb.size() * 2);
    put(ow.data(), ow.size() * 2);
    put(&bias, 4);
    uint64_t h = 0xcbf29ce484222325ULL;
    for (uint8_t b : out) h = (h ^ b) * 0x100000001b3ULL;
    put(&h, 8);
    return out;
  }

  // Referência: acumulador do zero e conta em int64, sem nada do código testado.
  int evaluate(const Position& pos) const {
    std::vector<int64_t> acc[2] = {std::vector<int64_t>(fb.begin(), fb.end()), std::vector<int64_t>(fb.begin(), fb.end())};
    for (int s = 0; s < 64; ++s) {
      const Piece pc = pos.piece_on(s);
      if (pc == NO_PIECE) continue;
      for (int persp = 0; persp < 2; ++persp) {
        const int rel = int(color_of(pc)) == persp ? 0 : 1;
        const int sq = persp == 0 ? s : s ^ 56;
        const size_t f = size_t(rel * 384 + (type_of(pc) - 1) * 64 + sq);
        for (uint32_t i = 0; i < n; ++i) acc[persp][i] += fw[f * n + i];
      }
    }
    const int stm = pos.side_to_move();
    int64_t sum = 0;
    for (uint32_t i = 0; i < n; ++i) {
      const int64_t us = std::min<int64_t>(std::max<int64_t>(acc[stm][i], 0), qa);
      const int64_t them = std::min<int64_t>(std::max<int64_t>(acc[stm ^ 1][i], 0), qa);
      sum += us * us * ow[i] + them * them * ow[n + i];
    }
    const int64_t out = (sum / qa + bias) * scale / (int64_t(qa) * qb);
    return int(std::min<int64_t>(std::max<int64_t>(out, -20000), 20000));
  }
};

bool same_accumulator(const nnue::Network& net, const Position& pos) {
  Position fresh = pos;
  fresh.attach(&net);
  return std::memcmp(fresh.accumulator().v, pos.accumulator().v, sizeof(fresh.accumulator().v)) == 0;
}

// Espelha a posição (troca as cores e inverte as fileiras): a avaliação de quem joga tem de ser a mesma.
std::string mirror(const std::string& fen) {
  const size_t sp = fen.find(' ');
  const std::string board = fen.substr(0, sp);
  std::vector<std::string> ranks(1);
  for (char c : board) {
    if (c == '/') ranks.emplace_back();
    else ranks.back() += std::isupper(static_cast<unsigned char>(c)) ? char(std::tolower(c)) : char(std::toupper(c));
  }
  std::string out;
  for (size_t i = ranks.size(); i-- > 0;) out += ranks[i] + (i ? "/" : "");
  const char side = fen[sp + 1] == 'w' ? 'b' : 'w';
  return out + ' ' + side + " - - 0 1";
}

const char* FENS[] = {
    START_FEN,
    "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
    "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
    "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
    "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",
};

}  // namespace

int main() {
  init_bitboards();
  const RawNet raw(32, 7);
  const std::vector<uint8_t> good = raw.bytes();

  nnue::Network net;
  check(net.load_bytes(good.data(), good.size()).empty(), "carrega a rede valida");
  check(net.hidden() == 32, "le N");

  auto refused = [&](std::vector<uint8_t> bytes, const char* name) {
    nnue::Network other;
    check(!other.load_bytes(bytes.data(), bytes.size()).empty(), std::string("recusa ") + name);
  };
  auto broken = good;
  broken[0] = 'X';
  refused(broken, "magico errado");
  broken = good;
  broken[100] ^= 1;
  refused(broken, "soma de verificacao errada");
  refused(std::vector<uint8_t>(good.begin(), good.end() - 1), "arquivo truncado");
  refused(RawNet(24, 1).bytes(), "N que nao e multiplo de 16");
  RawNet big = raw;
  big.ow[0] = 128;
  refused(big.bytes(), "peso de saida acima de 127");
  check(!net.load("nao-existe.mnue").empty() && net.hidden() == 32, "arquivo ausente nao muda a rede");

  // N = 256 com pesos de saída no limite: o caminho SIMD tem de bater com a conta em int64.
  RawNet extreme(256, 3);
  for (auto& w : extreme.ow) w = 127;
  for (auto& w : extreme.fb) w = 990;
  nnue::Network net_extreme;
  const auto extreme_bytes = extreme.bytes();
  check(net_extreme.load_bytes(extreme_bytes.data(), extreme_bytes.size()).empty(), "carrega a rede extrema");

  std::mt19937 rng(2026);
  int evaluated = 0;
  for (const char* fen : FENS) {
    Position pos;
    pos.attach(&net);
    check(pos.set_fen(fen), std::string("FEN ") + fen);
    check(same_accumulator(net, pos), "set_fen mantem o acumulador");
    for (int game = 0; game < 40; ++game) {
      std::vector<Move> made;
      std::vector<StateInfo> states(200);
      for (int ply = 0; ply < 160; ++ply) {
        MoveList list;
        generate_legal(pos, list);
        if (list.count == 0) break;
        const Move m = list.moves[rng() % uint32_t(list.count)];
        pos.do_move(m, states[made.size()]);
        made.push_back(m);
        if (!same_accumulator(net, pos)) {
          check(false, "acumulador depois de do_move: " + pos.fen());
          return 1;
        }
        check(net.evaluate(pos.accumulator(), pos.side_to_move()) == raw.evaluate(pos), "avaliacao: " + pos.fen());
        ++evaluated;
        if (game == 0 && ply % 8 == 0) {
          Position extreme_pos = pos;
          extreme_pos.attach(&net_extreme);
          check(net_extreme.evaluate(extreme_pos.accumulator(), extreme_pos.side_to_move()) == extreme.evaluate(extreme_pos),
                "avaliacao extrema: " + pos.fen());
        }
        if (game < 4 && !pos.in_check()) {
          StateInfo null_state;
          pos.do_null_move(null_state);
          check(same_accumulator(net, pos), "acumulador no lance nulo");
          pos.undo_null_move(null_state);
        }
        if (game < 4) {
          Position mirrored;
          mirrored.attach(&net);
          check(mirrored.set_fen(mirror(pos.fen())) &&
                    net.evaluate(mirrored.accumulator(), mirrored.side_to_move()) ==
                        net.evaluate(pos.accumulator(), pos.side_to_move()),
                "simetria de cores: " + pos.fen());
        }
      }
      while (!made.empty()) {
        pos.undo_move(made.back(), states[made.size() - 1]);
        made.pop_back();
        if (!same_accumulator(net, pos)) {
          check(false, "acumulador depois de undo_move: " + pos.fen());
          return 1;
        }
      }
      check(pos.fen().substr(0, pos.fen().find(' ')) == std::string(fen).substr(0, std::string(fen).find(' ')),
            "undo volta a posicao inicial");
    }
  }

  std::printf("%s: %d falhas, %d avaliacoes conferidas\n", failures ? "FALHOU" : "OK", failures, evaluated);
  return failures ? 1 : 0;
}
