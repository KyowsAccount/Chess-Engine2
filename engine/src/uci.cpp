#include "uci.h"

#include <algorithm>
#include <atomic>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <string>

#include "movegen.h"
#include "perft.h"
#include "position.h"
#include "search.h"

namespace chess {

namespace {

constexpr const char* ENGINE_NAME = "Chess-Engine2 0.2";

// Folga para o atraso de pipe e de processo entre o motor e quem o chama.
constexpr int64_t MOVE_OVERHEAD_MS = 30;

// Relógio (ms) abaixo do qual a busca é limitada a profundidade 1 ou 3.
constexpr int64_t EMERGENCY_DEPTH1_MS = 30;
constexpr int64_t EMERGENCY_DEPTH3_MS = 100;

// Como a busca é feita na mesma thread que lê os comandos, "stop" ainda não
// é lido durante uma busca: a meta 3 move a busca para outra thread.
// A flag já existe para a busca consultar.
std::atomic<bool> g_stop{false};

struct GoParams {
  int64_t wtime = -1, btime = -1, winc = 0, binc = 0, movetime = -1;
  int movestogo = 0;
  int depth = -1;
  int perft = -1;
};

GoParams parse_go(std::istringstream& is) {
  GoParams g;
  std::string token;
  while (is >> token) {
    if (token == "wtime") is >> g.wtime;
    else if (token == "btime") is >> g.btime;
    else if (token == "winc") is >> g.winc;
    else if (token == "binc") is >> g.binc;
    else if (token == "movetime") is >> g.movetime;
    else if (token == "movestogo") is >> g.movestogo;
    else if (token == "depth") is >> g.depth;
    else if (token == "perft") is >> g.perft;
    // "infinite", "ponder", "nodes", "mate" etc.: sem tratamento por enquanto.
  }
  return g;
}

// Decide quanto tempo gastar. Duas fronteiras (em microssegundos):
//  - soft: depois dela não começa outra iteração (a busca termina no fim do que está fazendo);
//  - hard: depois dela a busca é cortada no meio. Nunca passa de metade do relógio útil.
// Com o relógio quase no fim entra o "modo de emergência": busca rasa, só para
// garantir um lance legal sem estourar. Sem isso, o custo fixo de cada lance
// (leitura e escrita nos pipes) engole os últimos milissegundos em partidas longas.
Limits make_limits(const GoParams& g, Color us) {
  Limits lim;
  if (g.depth > 0) lim.max_depth = std::min(g.depth, 64);

  const int64_t my_time = us == WHITE ? g.wtime : g.btime;  // relógio de quem joga, em ms
  const int64_t inc = us == WHITE ? g.winc : g.binc;

  if (g.movetime > 0) {
    lim.soft_us = lim.hard_us = std::max<int64_t>(1, g.movetime - MOVE_OVERHEAD_MS) * 1000;
  } else if (my_time >= 0) {
    const int64_t usable_us = std::max<int64_t>(500, (my_time - MOVE_OVERHEAD_MS) * 1000);
    const int64_t moves_left = g.movestogo > 0 ? std::min(g.movestogo, 50) : 30;
    int64_t soft = my_time * 1000 / moves_left + inc * 750;
    soft = std::max<int64_t>(100, std::min(soft, usable_us / 2));
    lim.soft_us = soft;
    lim.hard_us = std::min(soft * 3, usable_us / 2);

    if (my_time <= EMERGENCY_DEPTH1_MS) lim.max_depth = std::min(lim.max_depth, 1);
    else if (my_time <= EMERGENCY_DEPTH3_MS) lim.max_depth = std::min(lim.max_depth, 3);
  } else if (g.depth <= 0) {
    // "go infinite" ou "go" sem nada: a meta 3 vai rodar até receber "stop".
    // Até lá fica limitado a 2 s para o motor nunca travar quem o chama.
    lim.soft_us = lim.hard_us = 2'000'000;
  }
  return lim;
}

void cmd_position(Position& pos, std::istringstream& is) {
  std::string token, fen;
  is >> token;
  if (token == "startpos") {
    fen = START_FEN;
    is >> token;  // pode ser "moves" ou nada
  } else if (token == "fen") {
    while (is >> token && token != "moves") fen += token + ' ';
  } else {
    return;
  }

  Position next;
  if (!next.set_fen(fen)) {
    std::cout << "info string erro: FEN invalido\n";
    return;
  }

  if (token == "moves") {
    std::string text;
    while (is >> text) {
      MoveList list;
      generate_legal(next, list);
      bool found = false;
      for (const Move m : list) {
        if (move_to_uci(m) == text) {
          StateInfo st;
          next.do_move(m, st);
          found = true;
          break;
        }
      }
      if (!found) {
        std::cout << "info string erro: lance ilegal " << text << '\n';
        return;  // a posição anterior fica intacta
      }
    }
  }
  pos = next;
}

void print_info(const SearchInfo& info) {
  std::cout << "info depth " << info.depth << " score ";
  if (std::abs(info.score) >= VALUE_MATE - MAX_PLY) {
    const int plies = VALUE_MATE - std::abs(info.score);
    const int moves = (plies + 1) / 2;
    std::cout << "mate " << (info.score > 0 ? moves : -moves);
  } else {
    std::cout << "cp " << info.score;
  }
  std::cout << " nodes " << info.nodes;
  if (info.time_ms > 0) std::cout << " nps " << info.nodes * 1000 / uint64_t(info.time_ms);
  std::cout << " time " << info.time_ms << " pv";
  for (const Move m : info.pv) std::cout << ' ' << move_to_uci(m);
  std::cout << '\n';
}

void cmd_go(Position& pos, std::istringstream& is) {
  const GoParams g = parse_go(is);

  if (g.perft >= 0) {
    perft_divide(pos, g.perft, std::cout);
    return;
  }

  g_stop = false;
  const SearchResult result = search(pos, make_limits(g, pos.side_to_move()), g_stop, print_info);

  // Sem lance legal (mate ou afogamento) o UCI manda responder 0000.
  const bool has_move = result.best.data != 0;
  std::cout << "bestmove " << (has_move ? move_to_uci(result.best) : "0000") << '\n';
}

}  // namespace

void uci_loop() {
  Position pos;
  pos.set_fen(START_FEN);

  std::string line;
  while (std::getline(std::cin, line)) {
    std::istringstream is(line);
    std::string cmd;
    is >> cmd;

    if (cmd == "quit") break;
    else if (cmd == "uci")
      std::cout << "id name " << ENGINE_NAME << "\nid author Chess-Engine2 project\nuciok\n";
    else if (cmd == "isready") std::cout << "readyok\n";
    else if (cmd == "ucinewgame") pos.set_fen(START_FEN);
    else if (cmd == "position") cmd_position(pos, is);
    else if (cmd == "go") cmd_go(pos, is);
    else if (cmd == "d") std::cout << pos.to_string();
    // "setoption", "stop" e comandos desconhecidos: ignorados, como manda o UCI.
    std::cout.flush();
  }
}

}  // namespace chess
