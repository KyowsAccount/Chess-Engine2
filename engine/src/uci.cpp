#include "uci.h"

#include <algorithm>
#include <atomic>
#include <cctype>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#include "eval.h"
#include "movegen.h"
#include "perft.h"
#include "position.h"
#include "search.h"

namespace chess {

namespace {

constexpr const char* ENGINE_NAME = "Mapinguari 0.5";

// Folga para o atraso de pipe e de processo entre o motor e quem o chama.
constexpr int64_t MOVE_OVERHEAD_MS = 30;

// Relógio (ms) abaixo do qual a busca é limitada a profundidade 1 ou 3.
constexpr int64_t EMERGENCY_DEPTH1_MS = 30;
constexpr int64_t EMERGENCY_DEPTH3_MS = 100;

constexpr int MAX_MULTIPV = 256;
int g_multipv = 1;  // opção MultiPV; só a thread principal lê e escreve
constexpr int MAX_HASH_MB = 1024;

// ---------------------------------------------------------------------------
// Saída. A busca roda em outra thread e escreve "info" enquanto a thread
// principal pode responder "readyok". Todo texto sai por aqui: um mutex evita
// linhas misturadas e o flush a cada escrita garante que quem lê o pipe nunca
// fique esperando um "bestmove" preso no buffer.
// ---------------------------------------------------------------------------
std::mutex g_out_mutex;

void out_raw(const std::string& text) {
  std::lock_guard<std::mutex> lock(g_out_mutex);
  std::cout << text;
  std::cout.flush();
}

void out(const std::string& line) { out_raw(line + '\n'); }

struct GoParams {
  int64_t wtime = -1, btime = -1, winc = 0, binc = 0, movetime = -1;
  int movestogo = 0;
  int depth = -1;
  int perft = -1;
  int perftkeys = -1;  // como perft, conferindo a chave Zobrist em cada nó
  bool infinite = false;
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
    else if (token == "perftkeys") is >> g.perftkeys;
    else if (token == "infinite") g.infinite = true;
    // "ponder", "nodes", "mate", "searchmoves": sem tratamento por enquanto.
  }
  return g;
}

// Sem profundidade, tempo de lance nem relógio para quem joga, a busca não tem
// limite: roda até receber "stop" (é o que "go infinite" e um "go" puro pedem).
bool is_unbounded(const GoParams& g, Color us) {
  const int64_t my_time = us == WHITE ? g.wtime : g.btime;
  return g.infinite || (g.depth <= 0 && g.movetime <= 0 && my_time < 0);
}

// Decide quanto tempo gastar. Duas fronteiras (em microssegundos):
//  - soft: depois dela não começa outra iteração (a busca termina no fim do que está fazendo);
//  - hard: depois dela a busca é cortada no meio. Nunca passa de metade do relógio útil.
// Com o relógio quase no fim entra o "modo de emergência": busca rasa, só para
// garantir um lance legal sem estourar. Sem isso, o custo fixo de cada lance
// (leitura e escrita nos pipes) engole os últimos milissegundos em partidas longas.
// O relógio da busca (Limits::start) começa aqui, quando o "go" chega, então o
// tempo de criar a thread também conta.
Limits make_limits(const GoParams& g, Color us) {
  Limits lim;
  lim.multipv = g_multipv;
  if (g.depth > 0) lim.max_depth = std::min(g.depth, 64);
  if (is_unbounded(g, us)) return lim;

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
  }
  return lim;
}

std::string format_info(const SearchInfo& info) {
  std::ostringstream os;
  os << "info depth " << info.depth << " multipv " << info.multipv << " score ";
  if (std::abs(info.score) >= VALUE_MATE - MAX_PLY) {
    const int plies = VALUE_MATE - std::abs(info.score);
    const int moves = (plies + 1) / 2;
    os << "mate " << (info.score > 0 ? moves : -moves);
  } else {
    os << "cp " << info.score;
  }
  os << " nodes " << info.nodes;
  if (info.time_ms > 0) os << " nps " << info.nodes * 1000 / uint64_t(info.time_ms);
  os << " time " << info.time_ms << " pv";
  for (const Move m : info.pv) os << ' ' << move_to_uci(m);
  return os.str();
}

// ---------------------------------------------------------------------------
// Uma busca por vez, em thread própria, para o "stop" poder ser lido enquanto
// ela roda. Regras que mantêm isto correto:
//  - a flag `stop_` é zerada pela thread principal ANTES de criar a thread da
//    busca, nunca dentro dela: assim um "stop" que chega logo depois do "go"
//    não se perde;
//  - antes de uma nova busca, e antes de qualquer comando que mude o estado,
//    a busca anterior é parada e esperada (join);
//  - a busca trabalha numa CÓPIA da posição.
// ---------------------------------------------------------------------------
class SearchSession {
 public:
  ~SearchSession() { stop_and_join(); }

  void start(Position pos, const Limits& limits, bool wait_for_stop) {
    stop_and_join();
    stop_ = false;
    infinite_ = wait_for_stop;
    thread_ = std::thread([this, pos, limits, wait_for_stop]() mutable {
      run(pos, limits, wait_for_stop);
    });
  }

  // Sem busca em andamento não faz nada (e não imprime nada).
  void stop_and_join() {
    stop_ = true;
    if (thread_.joinable()) thread_.join();
  }

  // Fim da entrada (sem "quit"): uma busca com limite termina sozinha e imprime o
  // "bestmove", o que permite `printf '...go depth 6\n' | motor` em scripts. Uma
  // busca infinita nunca terminaria, então essa é parada.
  void finish() {
    if (infinite_) stop_ = true;
    if (thread_.joinable()) thread_.join();
  }

 private:
  void run(Position& pos, const Limits& limits, bool wait_for_stop) {
    const SearchResult result =
        search(pos, limits, stop_, [](const SearchInfo& info) { out(format_info(info)); });

    // Em "go infinite" o UCI proíbe responder antes do "stop", mesmo que a busca
    // tenha acabado sozinha (mate provado, profundidade máxima).
    while (wait_for_stop && !stop_.load()) std::this_thread::sleep_for(std::chrono::milliseconds(1));

    // Sem lance legal (mate ou afogamento) o UCI manda responder 0000.
    const bool has_move = result.best.data != 0;
    out(std::string("bestmove ") + (has_move ? move_to_uci(result.best) : "0000"));
  }

  std::thread thread_;
  std::atomic<bool> stop_{false};
  bool infinite_ = false;  // só a thread principal lê e escreve
};

// `history` recebe as chaves das posições anteriores à nova posição, na ordem da partida (para a busca ver repetições).
void cmd_position(Position& pos, std::vector<uint64_t>& history, std::istringstream& is) {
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
    out("info string erro: FEN invalido");
    return;
  }

  std::vector<uint64_t> keys;
  if (token == "moves") {
    std::string text;
    while (is >> text) {
      MoveList list;
      generate_legal(next, list);
      bool found = false;
      for (const Move m : list) {
        if (move_to_uci(m) == text) {
          StateInfo st;
          keys.push_back(next.key());
          next.do_move(m, st);
          found = true;
          break;
        }
      }
      if (!found) {
        out("info string erro: lance ilegal " + text);
        return;  // a posição anterior fica intacta
      }
    }
  }
  pos = next;
  history = keys;
}

// "setoption name <nome> [value <valor>]". O nome não diferencia maiúsculas.
void cmd_setoption(std::istringstream& is) {
  std::string token, name, value;
  bool in_value = false;
  is >> token;  // "name"
  while (is >> token) {
    if (!in_value && token == "value") {
      in_value = true;
    } else {
      std::string& target = in_value ? value : name;
      target += (target.empty() ? "" : " ") + token;
    }
  }
  std::transform(name.begin(), name.end(), name.begin(), [](unsigned char c) { return std::tolower(c); });
  if (name == "multipv") {
    const int n = std::atoi(value.c_str());
    g_multipv = std::clamp(n, 1, MAX_MULTIPV);
  } else if (name == "hash") {
    tt_resize(std::clamp(std::atoi(value.c_str()), 1, MAX_HASH_MB));
  }
}

void cmd_go(const Position& pos, const std::vector<uint64_t>& history, SearchSession& session, std::istringstream& is) {
  const GoParams g = parse_go(is);

  if (g.perft >= 0) {
    session.stop_and_join();
    Position copy = pos;
    std::ostringstream os;
    perft_divide(copy, g.perft, os);
    out_raw(os.str());
    return;
  }

  if (g.perftkeys >= 0) {
    session.stop_and_join();
    Position copy = pos;
    uint64_t errors = 0;
    const uint64_t nodes = perft_keys(copy, g.perftkeys, errors);
    out("Nodes: " + std::to_string(nodes));
    out("KeyErrors: " + std::to_string(errors));
    return;
  }

  const Color us = pos.side_to_move();
  Limits lim = make_limits(g, us);
  lim.history = history;
  session.start(pos, lim, is_unbounded(g, us));
}

}  // namespace

void uci_loop() {
  Position pos;
  pos.set_fen(START_FEN);
  std::vector<uint64_t> history;  // chaves das posições anteriores à atual, na partida em curso
  SearchSession session;

  std::string line;
  bool quit = false;
  while (!quit && std::getline(std::cin, line)) {
    std::istringstream is(line);
    std::string cmd;
    is >> cmd;

    if (cmd == "quit") quit = true;
    else if (cmd == "isready") out("readyok");  // responde na hora, mesmo durante a busca
    else if (cmd == "stop") session.stop_and_join();
    else if (cmd == "go") cmd_go(pos, history, session, is);
    else if (cmd == "uci") {
      out(std::string("id name ") + ENGINE_NAME);
      out("id author Chess-Engine2 project");
      out("option name MultiPV type spin default 1 min 1 max " + std::to_string(MAX_MULTIPV));
      out("option name Hash type spin default " + std::to_string(TT_DEFAULT_MB) + " min 1 max " + std::to_string(MAX_HASH_MB));
      out("uciok");
    } else if (cmd == "setoption") {
      cmd_setoption(is);
    } else if (cmd == "ucinewgame") {
      session.stop_and_join();
      pos.set_fen(START_FEN);
      history.clear();
      tt_clear();  // partida nova: nada do que a tabela sabe vale mais
    } else if (cmd == "position") {
      session.stop_and_join();
      cmd_position(pos, history, is);
    } else if (cmd == "d") {
      session.stop_and_join();
      out_raw(pos.to_string());
    } else if (cmd == "eval") {
      // Depuração: avaliação estática e a da busca de capturas (iguais quando a posição está "tranquila"), de quem joga.
      session.stop_and_join();
      Position copy = pos;
      out("eval static " + std::to_string(evaluate(copy)) + " qs " + std::to_string(quiescence_score(copy)));
    } else if (cmd == "evalfeat") {
      // Depuração: contagem de cada termo de EvalTerm (brancas menos pretas), usada pelo ajuste da avaliação (tools/avaliacao).
      session.stop_and_join();
      int counts[EVAL_TERMS];
      eval_term_counts(pos, counts);
      std::string line = "evalfeat";
      for (int i = 0; i < EVAL_TERMS; ++i) line += " " + std::to_string(counts[i]);
      out(line);
    }
    // Comandos desconhecidos: ignorados, como manda o UCI.
  }

  // Sempre espera a thread antes de sair (destruir uma std::thread ainda ativa
  // derruba o programa). "quit" interrompe a busca; o fim da entrada deixa uma
  // busca com limite terminar.
  if (quit) session.stop_and_join();
  else session.finish();
}

}  // namespace chess
