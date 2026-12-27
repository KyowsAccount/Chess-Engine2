// Dados de treino da rede (ADR 0003): uma posição por linha, "FEN | centipeões | resultado", sempre do ponto de vista
// das brancas. Só posições quietas entram (sem xeque e com o melhor lance sem captura nem promoção).
//
//   datagen play  <saida> <posicoes> <nos> <semente> [cabecalho] [inicios]   autojogo com aberturas aleatórias
//                 com "inicios" (um FEN por linha), cada partida parte de um deles, mais 1 ou 2 lances sorteados
//   datagen label <entrada> <saida> <nos> [cabecalho]              rotula "FEN | resultado" (partidas humanas)
//   datagen check <arquivo>                                        valida um arquivo gerado
//   datagen sample <partidas> <saida> <por_partida> <semente>      sorteia "FEN | resultado" de partidas humanas
//   datagen explore <partidas> <saida> <meios_lances> <minimo>     lances e resultados por posição e faixa de rating
//
// <partidas> é o que tools/lichess/baixar.mjs grava: "rating_medio resultado lance lance ..." (notação SAN).
//
// Cada processo usa uma thread (a tabela de transposição é global): para paralelizar, rode vários com sementes diferentes.
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

#include "../src/bitboard.h"
#include "../src/movegen.h"
#include "../src/nnue.h"
#include "../src/position.h"
#include "../src/search.h"
#include "rede_embutida.h"  // a mesma rede que vai dentro do motor (gerada pelo CMake)

using namespace chess;

namespace {

constexpr int RANDOM_PLIES = 8;      // mais 0 ou 1, para os dois lados começarem a buscar
constexpr int OPENING_LIMIT = 300;   // abertura com nota acima disso é jogada fora
constexpr int SCORE_LIMIT = 3000;    // notas maiores não entram (inclui mates)
constexpr int WIN_SCORE = 1500, WIN_PLIES = 4;        // vitória adjudicada
constexpr int DRAW_SCORE = 10, DRAW_PLIES = 8, DRAW_FROM = 80;  // empate adjudicado
constexpr int MAX_GAME_PLIES = 400;

nnue::Network g_net;  // os rótulos saem da mesma avaliação do motor

bool quiet_record(const Position& pos, const SearchResult& r) {
  return !pos.in_check() && !r.best.is_capture() && !r.best.is_promotion() && std::abs(r.score) < SCORE_LIMIT;
}

SearchResult analyse(Position& pos, uint64_t nodes, const std::vector<uint64_t>& history) {
  Limits limits;
  limits.max_nodes = nodes;
  limits.history = history;
  std::atomic<bool> stop{false};
  return search(pos, limits, stop, {});
}

bool threefold(const Position& pos, const std::vector<uint64_t>& history) {
  int seen = 0;
  const int limit = std::max(0, int(history.size()) - pos.halfmove());
  for (int i = int(history.size()) - 2; i >= limit; i -= 2)
    if (history[i] == pos.key()) ++seen;
  return seen >= 2;
}

// Joga uma partida. Devolve false se a abertura foi descartada. `records` recebe "FEN | nota" sem o resultado.
// Sem `starts`, parte da posição inicial com 8 ou 9 lances sorteados; com `starts`, de uma delas com 1 ou 2
// (com 0, o mesmo FEN daria sempre a mesma partida: os nós são fixos e a tabela começa limpa).
bool play_game(std::mt19937_64& rng, uint64_t nodes, const std::vector<std::string>& starts,
               std::vector<std::string>& records, const char*& result) {
  Position pos;
  pos.set_fen(starts.empty() ? std::string(START_FEN) : starts[rng() % starts.size()]);
  pos.attach(&g_net);
  std::vector<uint64_t> history;
  StateInfo st;
  const int opening = starts.empty() ? RANDOM_PLIES + int(rng() % 2) : 1 + int(rng() % 2);
  for (int i = 0; i < opening; ++i) {
    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0) return false;
    history.push_back(pos.key());
    pos.do_move(list.moves[rng() % uint64_t(list.count)], st);
  }

  tt_clear();
  records.clear();
  int win_streak = 0, draw_streak = 0, win_sign = 0;
  for (int ply = 0;; ++ply) {
    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0) {
      if (ply == 0) return false;
      result = !pos.in_check() ? "0.5" : (pos.side_to_move() == WHITE ? "0.0" : "1.0");
      return true;
    }
    if (pos.insufficient_material() || pos.halfmove() >= 100 || threefold(pos, history) || ply >= MAX_GAME_PLIES) {
      result = "0.5";
      return true;
    }
    const SearchResult r = analyse(pos, nodes, history);
    const int white = pos.side_to_move() == WHITE ? r.score : -r.score;
    if (ply == 0 && std::abs(white) > OPENING_LIMIT) return false;
    if (quiet_record(pos, r)) records.push_back(pos.fen() + " | " + std::to_string(white));

    const int sign = white >= WIN_SCORE ? 1 : (white <= -WIN_SCORE ? -1 : 0);
    win_streak = sign != 0 && sign == win_sign ? win_streak + 1 : (sign != 0 ? 1 : 0);
    win_sign = sign;
    draw_streak = ply >= DRAW_FROM && std::abs(white) <= DRAW_SCORE ? draw_streak + 1 : 0;
    if (win_streak >= WIN_PLIES) {
      result = win_sign > 0 ? "1.0" : "0.0";
      return true;
    }
    if (draw_streak >= DRAW_PLIES) {
      result = "0.5";
      return true;
    }
    history.push_back(pos.key());
    pos.do_move(r.best, st);
  }
}

// Só vale "pronto" se tudo chegou ao disco.
int finished(std::ofstream& out, const std::string& path) {
  out.flush();
  if (out) return 0;
  std::fprintf(stderr, "erro ao gravar %s (disco cheio?)\n", path.c_str());
  return 1;
}

int cmd_play(const std::string& out_path, uint64_t target, uint64_t nodes, uint64_t seed, const std::string& header,
             const std::string& starts_path) {
  std::vector<std::string> starts;  // lida antes de abrir a saída: lista errada não pode zerar o que já existe
  if (!starts_path.empty()) {
    std::ifstream in(starts_path);
    std::string line;
    uint64_t invalid = 0;
    while (std::getline(in, line)) {
      if (line.empty() || line[0] == '#') continue;
      const std::string fen = line.substr(0, line.find(" | "));
      Position pos;
      if (pos.set_fen(fen))
        starts.push_back(fen);
      else
        ++invalid;
    }
    if (starts.empty()) {
      std::fprintf(stderr, "nenhuma posicao inicial valida em %s\n", starts_path.c_str());
      return 1;
    }
    if (invalid)
      std::fprintf(stderr, "aviso: %llu linha(s) invalida(s) em %s\n", (unsigned long long)invalid, starts_path.c_str());
  }
  if (std::ifstream(out_path).good()) {  // horas de geração: nunca gravar por cima
    std::fprintf(stderr, "%s ja existe: nao gravo por cima\n", out_path.c_str());
    return 1;
  }
  std::FILE* out = std::fopen(out_path.c_str(), "wb");
  if (!out) {
    std::fprintf(stderr, "nao consegui criar %s\n", out_path.c_str());
    return 1;
  }
  const std::string origin = starts.empty() ? "" : " inicios=" + starts_path.substr(starts_path.find_last_of("/\\") + 1);
  std::fprintf(out, "# %s | nos=%llu semente=%llu%s\n", header.c_str(), (unsigned long long)nodes, (unsigned long long)seed,
               origin.c_str());
  std::mt19937_64 rng(seed);
  // Descartadas: abertura desequilibrada (ou sem lances) e partida que não deixou nenhuma posição.
  uint64_t positions = 0, games = 0, rejected = 0, silent = 0, streak = 0;
  std::vector<std::string> records;
  const auto start = std::chrono::steady_clock::now();
  while (positions < target) {
    const char* result = "0.5";
    const bool played = play_game(rng, nodes, starts, records, result);
    if (!played || records.empty()) {
      ++(played ? silent : rejected);
      if (!starts.empty() && ++streak > 1000) {
        std::fprintf(stderr, "as posicoes de %s sao todas descartadas (desequilibradas ou ja empatadas?)\n",
                     starts_path.c_str());
        std::fclose(out);
        if (positions == 0) std::remove(out_path.c_str());
        return 1;
      }
      continue;
    }
    streak = 0;
    std::string block;
    for (const auto& r : records) block += r + " | " + result + "\n";
    // cada partida inteira no disco: dá para parar o processo a qualquer momento
    if (std::fwrite(block.data(), 1, block.size(), out) != block.size() || std::fflush(out) != 0) {
      std::fprintf(stderr, "erro ao gravar %s (disco cheio?)\n", out_path.c_str());
      return 1;
    }
    positions += records.size();
    if (++games % 200 == 0) {
      const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
      std::fprintf(stderr, "partidas=%llu posicoes=%llu pos/s=%.0f\n", (unsigned long long)games,
                   (unsigned long long)positions, positions / secs);
    }
  }
  if (std::fclose(out) != 0) {
    std::fprintf(stderr, "erro ao fechar %s\n", out_path.c_str());
    return 1;
  }
  std::fprintf(stderr, "pronto: partidas=%llu posicoes=%llu descartadas=%llu (abertura=%llu sem_registro=%llu)\n",
               (unsigned long long)games, (unsigned long long)positions, (unsigned long long)(rejected + silent),
               (unsigned long long)rejected, (unsigned long long)silent);
  return 0;
}

int cmd_label(const std::string& in_path, const std::string& out_path, uint64_t nodes, const std::string& header) {
  std::ifstream in(in_path);
  std::ofstream out;
  if (in) out.open(out_path, std::ios::binary);  // entrada errada não pode zerar a saída que já existe
  if (!in || !out) {
    std::fprintf(stderr, "nao consegui abrir os arquivos\n");
    return 1;
  }
  out << "# " << header << " | rotulos nos=" << nodes << "\n";
  std::string line;
  uint64_t read = 0, written = 0, games_tt = 0;
  while (std::getline(in, line)) {
    const size_t bar = line.find(" | ");
    if (line.empty() || line[0] == '#' || bar == std::string::npos) continue;
    ++read;
    Position pos;
    if (!pos.set_fen(line.substr(0, bar))) continue;
    pos.attach(&g_net);
    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0 || pos.insufficient_material()) continue;
    if (++games_tt % 64 == 0) tt_clear();
    const SearchResult r = analyse(pos, nodes, {});
    if (!quiet_record(pos, r)) continue;
    const int white = pos.side_to_move() == WHITE ? r.score : -r.score;
    out << pos.fen() << " | " << white << " | " << line.substr(bar + 3) << "\n";
    ++written;
  }
  std::fprintf(stderr, "lidas=%llu escritas=%llu\n", (unsigned long long)read, (unsigned long long)written);
  return finished(out, out_path);
}

// Juiz do arquivo (ADR 0003): o que um FEN sozinho determina, duplicatas e o sinal da nota contra o resultado.
int cmd_check(const std::string& path) {
  std::ifstream in(path);
  if (!in) {
    std::fprintf(stderr, "nao consegui abrir %s\n", path.c_str());
    return 1;
  }
  std::string line;
  uint64_t lines = 0, bad_format = 0, bad_fen = 0, not_canonical = 0, illegal = 0, terminal = 0, insufficient = 0,
           mate_score = 0, duplicate = 0;
  std::unordered_set<std::string> seen;
  double n = 0, sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
  while (std::getline(in, line)) {
    if (line.empty() || line[0] == '#') continue;
    ++lines;
    const size_t a = line.find(" | "), b = a == std::string::npos ? a : line.find(" | ", a + 3);
    if (b == std::string::npos) {
      ++bad_format;
      continue;
    }
    const std::string fen = line.substr(0, a), score_text = line.substr(a + 3, b - a - 3), result = line.substr(b + 3);
    Position pos;
    if (!pos.set_fen(fen)) {
      ++bad_fen;
      continue;
    }
    if (pos.fen() != fen) ++not_canonical;
    const Color other = ~pos.side_to_move();
    if (pos.attackers_to(pos.king_square(other), pos.occupied()) & pos.pieces(pos.side_to_move())) ++illegal;
    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0) ++terminal;
    if (pos.insufficient_material()) ++insufficient;
    const int score = std::atoi(score_text.c_str());
    if (std::abs(score) >= VALUE_MATE - MAX_PLY) ++mate_score;
    std::istringstream ss(fen);
    std::string p, s, c, e;
    ss >> p >> s >> c >> e;
    if (!seen.insert(p + s + c + e).second) ++duplicate;
    if (result != "1.0" && result != "0.5" && result != "0.0" && result != "?") ++bad_format;
    if (result != "?") {
      const double x = 1.0 / (1.0 + std::pow(10.0, -0.972 * score / 400.0)), y = std::atof(result.c_str());
      n += 1;
      sx += x;
      sy += y;
      sxy += x * y;
      sxx += x * x;
      syy += y * y;
    }
  }
  const double cov = n ? sxy / n - (sx / n) * (sy / n) : 0;
  const double vx = n ? sxx / n - (sx / n) * (sx / n) : 0, vy = n ? syy / n - (sy / n) * (sy / n) : 0;
  const double corr = vx > 0 && vy > 0 ? cov / std::sqrt(vx * vy) : 0;
  std::printf("linhas=%llu formato=%llu fen=%llu nao_canonico=%llu ilegal=%llu sem_lance=%llu material=%llu mate=%llu "
              "duplicadas=%llu correlacao=%.3f\n",
              (unsigned long long)lines, (unsigned long long)bad_format, (unsigned long long)bad_fen,
              (unsigned long long)not_canonical, (unsigned long long)illegal, (unsigned long long)terminal,
              (unsigned long long)insufficient, (unsigned long long)mate_score, (unsigned long long)duplicate, corr);
  const bool ok = !(bad_format + bad_fen + not_canonical + illegal + terminal + insufficient + mate_score) && corr > 0.2;
  std::printf("%s\n", ok ? "OK" : "FALHOU");
  return ok ? 0 : 1;
}

// Lance legal escrito em SAN ("Nbd7", "exd8=Q+", "O-O"). Devolve Move{} se não houver exatamente um.
Move parse_san(Position& pos, std::string san) {
  while (!san.empty() && std::string("+#!?").find(san.back()) != std::string::npos) san.pop_back();
  int promo = 0, piece = PAWN, file_hint = -1, rank_hint = -1, to = -1, castle = 0;
  if (san == "O-O" || san == "O-O-O") {
    castle = san == "O-O" ? KING_CASTLE : QUEEN_CASTLE;
  } else {
    const size_t eq = san.find('=');
    if (eq != std::string::npos && eq + 1 < san.size()) {
      const size_t k = std::string("NBRQ").find(san[eq + 1]);
      if (k == std::string::npos) return Move{};
      promo = KNIGHT + int(k);
      san.resize(eq);
    }
    const size_t k = san.empty() ? std::string::npos : std::string("NBRQK").find(san[0]);
    if (k != std::string::npos) {
      piece = KNIGHT + int(k);
      san.erase(0, 1);
    }
    if (san.size() < 2) return Move{};
    const char file = san[san.size() - 2], rank = san.back();
    if (file < 'a' || file > 'h' || rank < '1' || rank > '8') return Move{};
    to = make_square(file - 'a', rank - '1');
    for (size_t i = 0; i + 2 < san.size(); ++i) {
      if (san[i] >= 'a' && san[i] <= 'h') file_hint = san[i] - 'a';
      else if (san[i] >= '1' && san[i] <= '8') rank_hint = san[i] - '1';
    }
  }
  MoveList list;
  generate_legal(pos, list);
  Move found{};
  int matches = 0;
  for (const Move m : list) {
    if (castle) {
      if (m.flags() != castle) continue;
    } else {
      if (m.to() != to || type_of(pos.piece_on(m.from())) != piece) continue;
      if (m.flags() == KING_CASTLE || m.flags() == QUEEN_CASTLE) continue;
      if (file_hint >= 0 && file_of(m.from()) != file_hint) continue;
      if (rank_hint >= 0 && m.from() / 8 != rank_hint) continue;
      if (promo != (m.is_promotion() ? int(m.promotion_type()) : 0)) continue;
    }
    found = m;
    ++matches;
  }
  return matches == 1 ? found : Move{};
}

struct Game {
  int rating = 0;
  std::string result;  // "1.0", "0.5" ou "0.0", do ponto de vista das brancas
  std::vector<std::string> sans;
};

bool next_game(std::ifstream& in, Game& g) {
  std::string line;
  while (std::getline(in, line)) {
    std::istringstream ss(line);
    std::string result, san;
    if (!(ss >> g.rating >> result)) continue;
    g.result = result == "1-0" ? "1.0" : (result == "0-1" ? "0.0" : "0.5");
    g.sans.clear();
    while (ss >> san) g.sans.push_back(san);
    return true;
  }
  return false;
}

// Refaz a partida e chama visit(posição, lance, número do meio-lance) até `plies`. Para no primeiro lance que não entender.
template <class Visit>
bool replay(const Game& g, int plies, Visit visit) {
  Position pos;
  pos.set_fen(START_FEN);
  StateInfo st;
  for (int i = 0; i < int(g.sans.size()) && i < plies; ++i) {
    const Move m = parse_san(pos, g.sans[i]);
    if (m == Move{}) return false;
    visit(pos, m, i);
    pos.do_move(m, st);
  }
  return true;
}

int cmd_sample(const std::string& in_path, const std::string& out_path, int per_game, uint64_t seed) {
  std::ifstream in(in_path);
  std::ofstream out;
  if (in) out.open(out_path, std::ios::binary);  // entrada errada não pode zerar a saída que já existe
  if (!in || !out) {
    std::fprintf(stderr, "nao consegui abrir os arquivos\n");
    return 1;
  }
  std::mt19937_64 rng(seed);
  std::unordered_set<uint64_t> seen;
  Game g;
  uint64_t games = 0, broken = 0, written = 0;
  while (next_game(in, g)) {
    ++games;
    const int plies = int(g.sans.size());
    if (plies < 20) continue;
    std::unordered_set<int> chosen;  // depois da abertura e antes dos dois últimos lances
    for (int i = 0; i < per_game; ++i) chosen.insert(12 + int(rng() % uint64_t(plies - 14)));
    const bool ok = replay(g, plies, [&](const Position& pos, Move m, int ply) {
      if (!chosen.count(ply) || pos.in_check() || m.is_capture() || pos.insufficient_material()) return;
      if (!seen.insert(pos.key()).second) return;
      out << pos.fen() << " | " << g.result << "\n";
      ++written;
    });
    if (!ok) ++broken;
  }
  std::fprintf(stderr, "partidas=%llu com_lance_nao_entendido=%llu posicoes=%llu\n", (unsigned long long)games,
               (unsigned long long)broken, (unsigned long long)written);
  return finished(out, out_path);
}

constexpr int BANDS = 4;  // até 1399, 1400-1799, 1800-2199, 2200 ou mais
int band_of(int rating) { return rating < 1400 ? 0 : (rating < 1800 ? 1 : (rating < 2200 ? 2 : 3)); }

// Saída: uma linha por (posição, lance, faixa): "FEN\tlance\tfaixa\tbrancas\tempates\tpretas".
int cmd_explore(const std::string& in_path, const std::string& out_path, int plies, uint32_t minimum) {
  std::unordered_map<uint64_t, uint32_t> count;  // primeira passada: quais posições aparecem o bastante
  Game g;
  {
    std::ifstream in(in_path);
    if (!in) {
      std::fprintf(stderr, "nao consegui abrir %s\n", in_path.c_str());
      return 1;
    }
    while (next_game(in, g)) replay(g, plies, [&](const Position& pos, Move, int) { ++count[pos.key()]; });
  }
  struct Node {
    std::string fen;
    std::map<std::string, std::array<std::array<uint32_t, 3>, BANDS>> moves;
  };
  std::unordered_map<uint64_t, Node> nodes;
  std::ifstream in(in_path);
  uint64_t games = 0, broken = 0;
  while (next_game(in, g)) {
    ++games;
    const int result = g.result == "1.0" ? 0 : (g.result == "0.5" ? 1 : 2);
    const bool ok = replay(g, plies, [&](const Position& pos, Move m, int) {
      if (count[pos.key()] < minimum) return;
      Node& node = nodes[pos.key()];
      if (node.fen.empty()) node.fen = pos.fen();
      ++node.moves[move_to_uci(m)][band_of(g.rating)][result];
    });
    if (!ok) ++broken;
  }
  std::ofstream out(out_path, std::ios::binary);
  if (!out) return 1;
  for (const auto& entry : nodes)
    for (const auto& move : entry.second.moves)
      for (int b = 0; b < BANDS; ++b) {
        const auto& r = move.second[b];
        if (r[0] + r[1] + r[2] == 0) continue;
        out << entry.second.fen << '\t' << move.first << '\t' << b << '\t' << r[0] << '\t' << r[1] << '\t' << r[2] << '\n';
      }
  std::fprintf(stderr, "partidas=%llu com_lance_nao_entendido=%llu posicoes=%llu\n", (unsigned long long)games,
               (unsigned long long)broken, (unsigned long long)nodes.size());
  return finished(out, out_path);
}

// Número inteiro de verdade: "5e3" não pode virar 5, e 0 nós significaria busca sem limite.
uint64_t number(const char* text, uint64_t minimum = 1) {
  char* end = nullptr;
  const uint64_t value = std::strtoull(text, &end, 10);
  if (text[0] < '0' || text[0] > '9' || *end != '\0' || value < minimum) {
    std::fprintf(stderr, "numero invalido: %s\n", text);
    std::exit(2);
  }
  return value;
}

}  // namespace

int main(int argc, char** argv) {
  init_bitboards();
  const std::string erro = g_net.load_bytes(REDE_EMBUTIDA, sizeof(REDE_EMBUTIDA));
  if (!erro.empty()) {
    std::fprintf(stderr, "rede embutida: %s\n", erro.c_str());
    return 1;
  }
  const std::string mode = argc > 1 ? argv[1] : "";
  if (mode == "play" && argc >= 6)
    return cmd_play(argv[2], number(argv[3]), number(argv[4]), number(argv[5], 0), argc > 6 ? argv[6] : "sem cabecalho",
                    argc > 7 ? argv[7] : "");
  if (mode == "label" && argc >= 5)
    return cmd_label(argv[2], argv[3], number(argv[4]), argc > 5 ? argv[5] : "sem cabecalho");
  if (mode == "check" && argc >= 3) return cmd_check(argv[2]);
  if (mode == "sample" && argc >= 6) return cmd_sample(argv[2], argv[3], int(number(argv[4])), number(argv[5], 0));
  if (mode == "explore" && argc >= 6)
    return cmd_explore(argv[2], argv[3], int(number(argv[4])), uint32_t(number(argv[5])));
  std::fprintf(stderr, "uso: datagen play|label|check|sample|explore (ver o topo de engine/datagen/datagen.cpp)\n");
  return 2;
}
