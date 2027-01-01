#include "uci.h"

#include <algorithm>
#include <atomic>
#include <cctype>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#include "eval.h"
#include "movegen.h"
#include "nnue.h"
#include "perft.h"
#include "position.h"
#include "rede_embutida.h"  // gerado pelo CMake a partir de engine/nets/
#include "search.h"

namespace chess {

namespace {

#ifdef CHESS_BMI2
constexpr const char* ENGINE_NAME = "Mapinguari 0.5 BMI2";
#else
constexpr const char* ENGINE_NAME = "Mapinguari 0.5";
#endif

// Folga para o atraso de pipe e de processo entre o motor e quem o chama (opção "Move Overhead").
constexpr int64_t DEFAULT_MOVE_OVERHEAD_MS = 30;
int64_t g_move_overhead_ms = DEFAULT_MOVE_OVERHEAD_MS;  // só a thread principal lê e escreve
bool g_ponder = false;  // opção Ponder: ligada, o "bestmove" leva o lance a ponderar

// Teto para os tempos do "go" (ms, uns 11 dias): sem ele, o produto por 1000 das contas em microssegundos estoura.
constexpr int64_t MAX_TIME_MS = 1'000'000'000;
// "go perft" é recursivo na pilha e roda na thread principal: uma profundidade absurda derrubaria o processo.
constexpr int64_t MAX_PERFT_DEPTH = 15;

// Relógio (ms) abaixo do qual a busca é limitada a profundidade 1 ou 3.
constexpr int64_t EMERGENCY_DEPTH1_MS = 30;
constexpr int64_t EMERGENCY_DEPTH3_MS = 100;

constexpr int MAX_MULTIPV = 256;
int g_multipv = 1;  // opção MultiPV; só a thread principal lê e escreve
std::unique_ptr<nnue::Network> g_net;  // opção EvalFile; nullptr = avaliação clássica. Trocada só com a busca parada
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

// -1 = argumento não informado. Os informados são limitados a uma faixa válida ao ler (relógio negativo vira 0,
// "movetime 0" vira 1 ms), então "-1" nunca se confunde com um valor enviado.
struct GoParams {
  int64_t wtime = -1, btime = -1, winc = 0, binc = 0, movetime = -1;
  int64_t movestogo = 0;
  int64_t depth = -1;
  int64_t nodes = -1;
  int64_t mate = -1;
  int64_t perft = -1;
  int64_t perftkeys = -1;  // como perft, conferindo a chave Zobrist em cada nó
  bool infinite = false;
  bool ponder = false;
  bool bad = false;  // algum número do "go" não pôde ser lido
  std::vector<std::string> searchmoves;  // texto; quem usa confere se são lances legais
};

GoParams parse_go(std::istringstream& is) {
  GoParams g;
  std::string token;
  bool in_moves = false;
  auto num = [&](int64_t& value, int64_t lo, int64_t hi) {
    int64_t x;
    if (is >> x) {
      value = std::clamp(x, lo, hi);
    } else {
      g.bad = true;
      is.clear();  // o texto que não era número continua no fluxo e é lido como a próxima palavra
    }
  };
  while (is >> token) {
    bool keyword = true;
    if (token == "wtime") num(g.wtime, 0, MAX_TIME_MS);
    else if (token == "btime") num(g.btime, 0, MAX_TIME_MS);
    else if (token == "winc") num(g.winc, 0, MAX_TIME_MS);
    else if (token == "binc") num(g.binc, 0, MAX_TIME_MS);
    else if (token == "movetime") num(g.movetime, 1, MAX_TIME_MS);
    else if (token == "movestogo") num(g.movestogo, 0, 1000);
    else if (token == "depth") num(g.depth, 1, 1000);
    else if (token == "nodes") num(g.nodes, 1, INT64_MAX);
    else if (token == "mate") num(g.mate, 1, 1000);
    else if (token == "perft") num(g.perft, 0, INT64_MAX);
    else if (token == "perftkeys") num(g.perftkeys, 0, INT64_MAX);
    else if (token == "infinite") g.infinite = true;
    else if (token == "ponder") g.ponder = true;
    else if (token == "searchmoves") in_moves = true;
    else keyword = false;
    if (token != "searchmoves" && keyword) in_moves = false;
    else if (!keyword && in_moves) g.searchmoves.push_back(token);
  }
  return g;
}

// Sem profundidade, nós, mate, tempo de lance nem relógio para quem joga, a busca não tem
// limite: roda até receber "stop" (é o que "go infinite" e um "go" puro pedem).
bool is_unbounded(const GoParams& g, Color us) {
  const int64_t my_time = us == WHITE ? g.wtime : g.btime;
  return g.infinite || (g.depth <= 0 && g.movetime <= 0 && g.nodes <= 0 && g.mate <= 0 && my_time < 0);
}

// "go searchmoves": só vale o que for lance legal na posição (o resto é ignorado). Se nada valer, a busca fica livre.
std::vector<Move> legal_searchmoves(const Position& pos, const std::vector<std::string>& texts) {
  std::vector<Move> moves;
  if (texts.empty()) return moves;
  MoveList list;
  generate_legal(pos, list);
  for (std::string text : texts) {
    std::transform(text.begin(), text.end(), text.begin(), [](unsigned char c) { return std::tolower(c); });
    for (const Move m : list)
      if (move_to_uci(m) == text) moves.push_back(m);
  }
  return moves;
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
  if (g.depth > 0) lim.max_depth = int(std::min<int64_t>(g.depth, 64));
  // Mate em N lances = 2N meios-lances (um a mais que o mate em si, para a busca ver o xeque-mate).
  if (g.mate > 0) lim.max_depth = int(std::min<int64_t>(lim.max_depth, 2 * g.mate));
  if (g.nodes > 0) lim.max_nodes = uint64_t(g.nodes);
  if (is_unbounded(g, us)) return lim;

  const int64_t my_time = us == WHITE ? g.wtime : g.btime;  // relógio de quem joga, em ms
  const int64_t inc = us == WHITE ? g.winc : g.binc;

  if (g.movetime > 0) {
    lim.soft_us = lim.hard_us = std::max<int64_t>(1, g.movetime - g_move_overhead_ms) * 1000;
  } else if (my_time >= 0) {
    const int64_t usable_us = std::max<int64_t>(500, (my_time - g_move_overhead_ms) * 1000);
    const int64_t moves_left = g.movestogo > 0 ? std::min<int64_t>(g.movestogo, 50) : 30;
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

  // `ponder`: "go ponder". Busca sem relógio, sem responder, até o "ponderhit" (que reinicia a busca com o relógio
  // de verdade, já com a tabela de transposição aquecida) ou até o "stop".
  void start(Position pos, const Limits& limits, bool wait_for_stop, bool ponder = false) {
    stop_and_join();
    stop_ = false;
    quiet_ = false;
    pondering_ = ponder;
    Limits run_limits = limits;
    if (ponder) {
      ponder_pos_ = pos;
      ponder_limits_ = limits;
      ponder_wait_ = wait_for_stop;
      run_limits.soft_us = run_limits.hard_us = 0;
      wait_for_stop = true;
    }
    infinite_ = wait_for_stop;
    const bool with_ponder_move = g_ponder;  // lido aqui, na thread principal, e não dentro da busca
    thread_ = std::thread([this, pos, run_limits, wait_for_stop, with_ponder_move]() mutable {
      run(pos, run_limits, wait_for_stop, with_ponder_move);
    });
  }

  // Sem busca em andamento não faz nada (e não imprime nada).
  void stop_and_join() {
    stop_ = true;
    pondering_ = false;
    if (thread_.joinable()) thread_.join();
  }

  // O lance esperado veio: a busca de ponder termina em silêncio e recomeça com o relógio de verdade, que só
  // passa a contar agora.
  void ponderhit() {
    if (!pondering_) return;
    quiet_ = true;
    stop_and_join();
    Limits real = ponder_limits_;
    real.start = std::chrono::steady_clock::now();
    start(ponder_pos_, real, ponder_wait_);
  }

  // Fim da entrada (sem "quit"): uma busca com limite termina sozinha e imprime o
  // "bestmove", o que permite `printf '...go depth 6\n' | motor` em scripts. Uma
  // busca infinita nunca terminaria, então essa é parada.
  void finish() {
    if (infinite_) stop_ = true;
    if (thread_.joinable()) thread_.join();
  }

 private:
  void run(Position& pos, const Limits& limits, bool wait_for_stop, bool with_ponder_move) {
    const SearchResult result =
        search(pos, limits, stop_, [](const SearchInfo& info) { out(format_info(info)); });

    // Em "go infinite" o UCI proíbe responder antes do "stop", mesmo que a busca
    // tenha acabado sozinha (mate provado, profundidade máxima).
    while (wait_for_stop && !stop_.load()) std::this_thread::sleep_for(std::chrono::milliseconds(1));

    if (quiet_.load()) return;  // busca de ponder trocada pelo "ponderhit": quem responde é a nova busca

    // Sem lance legal (mate ou afogamento) o UCI manda responder 0000.
    const bool has_move = result.best.data != 0;
    std::string line = std::string("bestmove ") + (has_move ? move_to_uci(result.best) : "0000");
    if (has_move && with_ponder_move && result.pv.size() >= 2) line += " ponder " + move_to_uci(result.pv[1]);
    out(line);
  }

  std::thread thread_;
  std::atomic<bool> stop_{false};
  std::atomic<bool> quiet_{false};  // ligado antes do stop: a busca termina sem imprimir "bestmove"
  bool infinite_ = false;  // só a thread principal lê e escreve (e os três campos abaixo)
  bool pondering_ = false;
  bool ponder_wait_ = false;
  Position ponder_pos_;
  Limits ponder_limits_;
};

// `history` recebe as chaves das posições anteriores à nova posição, na ordem da partida (para a busca ver repetições).
// Devolve false se a posição não pôde ser montada. `pos` e `history` ficam como estavam, mas quem chama marca a posição
// como inválida: um "go" depois de um "position" recusado não pode jogar na posição velha, a interface já saiu de sincronia.
bool cmd_position(Position& pos, std::vector<uint64_t>& history, std::istringstream& is) {
  std::string token, fen;
  is >> token;
  if (token == "startpos") {
    fen = START_FEN;
    is >> token;  // pode ser "moves" ou nada
  } else if (token == "fen") {
    while (is >> token && token != "moves") fen += token + ' ';
  } else {
    out("info string erro: position espera startpos ou fen");
    return false;
  }

  Position next;
  next.attach(pos.net());  // a posição nova usa a mesma rede
  if (!next.set_fen(fen)) {
    out("info string erro: FEN invalido");
    return false;
  }

  std::vector<uint64_t> keys;
  if (token == "moves") {
    std::string text;
    while (is >> text) {
      std::transform(text.begin(), text.end(), text.begin(), [](unsigned char c) { return std::tolower(c); });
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
        return false;
      }
    }
  }
  pos = next;
  history = keys;
  return true;
}

// A rede que vai dentro do executável: é a avaliação padrão.
void use_embedded_net() {
#if defined(CHESS_REDE_AVX2) && defined(__GNUC__)
  // nnue.cpp foi compilado com AVX2: numa CPU sem ele o programa cairia aqui, então fica a avaliação clássica.
  if (!__builtin_cpu_supports("avx2")) {
    out("info string CPU sem AVX2: rede embutida desligada");
    return;
  }
#endif
  auto net = std::make_unique<nnue::Network>();
  const std::string error = net->load_bytes(REDE_EMBUTIDA, sizeof(REDE_EMBUTIDA));
  if (error.empty()) g_net = std::move(net);
  else out("info string erro: rede embutida: " + error);
}

// "setoption name EvalFile value <arquivo>": troca a avaliação pela rede do arquivo (ADR 0005). Vazio volta à clássica,
// "<embutida>" à rede padrão. Arquivo recusado não muda nada. As notas guardadas na tabela de transposição são da
// avaliação antiga, então ela é limpa.
void set_eval_file(const std::string& path) {
  if (path.empty() || path == "<empty>") {
    g_net.reset();
  } else if (path == "<embutida>") {
    use_embedded_net();
  } else {
    auto net = std::make_unique<nnue::Network>();
    const std::string error = net->load(path);
    if (!error.empty()) {
      out("info string erro: EvalFile: " + error);
      return;
    }
    g_net = std::move(net);
  }
  tt_clear();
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
  const std::string shown_name = name;
  std::transform(name.begin(), name.end(), name.begin(), [](unsigned char c) { return std::tolower(c); });

  // Valor inteiro dentro de [lo, hi]. Texto que não é número é erro avisado: antes virava 0 e depois o mínimo, sem aviso
  // (um "Hash value abc" deixava a tabela em 1 MB e a busca 38% mais lenta).
  int64_t n = 0;
  auto number = [&](int64_t lo, int64_t hi) {
    std::istringstream ss(value);
    if (!(ss >> n) || !(ss >> std::ws).eof()) {
      out("info string erro: " + shown_name + " espera um numero inteiro (recebido '" + value + "')");
      return false;
    }
    n = std::clamp(n, lo, hi);
    return true;
  };

  if (name == "multipv") {
    if (number(1, MAX_MULTIPV)) g_multipv = int(n);
  } else if (name == "hash") {
    if (number(1, MAX_HASH_MB)) tt_resize(int(n));
  } else if (name == "move overhead") {
    if (number(0, 5000)) g_move_overhead_ms = n;
  } else if (name == "clear hash") {
    tt_clear();
  } else if (name == "ponder") {
    g_ponder = (value == "true");
  } else if (name == "evalfile") {
    set_eval_file(value);
  } else {
    out("info string erro: opcao desconhecida: " + shown_name);
  }
}

// "bench [profundidade]": busca de profundidade fixa em posições fixas, com a tabela limpa antes de cada uma. O total
// de nós é a assinatura da busca: só muda quando a busca muda (convenção do Stockfish e do OpenBench). Depende do tamanho
// da tabela (opção Hash).
void cmd_bench(std::istringstream& is) {
  static const char* const FENS[] = {
      START_FEN,
      "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",  // Kiwipete
      "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",                              // posição 3 da CPW
      "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",       // posição 4
      "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",              // posição 5
      "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",  // posição 6
      "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7",  // meio-jogo
      "8/5pk1/6p1/8/3R4/6P1/5PK1/8 w - - 0 1",                                  // final de torre
  };
  int64_t depth = 7;
  if (int64_t d; is >> d) depth = std::clamp<int64_t>(d, 1, 20);

  uint64_t total = 0;
  int i = 0;
  const auto t0 = std::chrono::steady_clock::now();
  for (const char* fen : FENS) {
    Position p;
    p.attach(g_net.get());
    p.set_fen(fen);
    tt_clear();
    Limits lim;
    lim.max_depth = int(depth);
    std::atomic<bool> stop{false};
    const SearchResult r = search(p, lim, stop, nullptr);
    total += r.nodes;
    out("bench " + std::to_string(++i) + "/" + std::to_string(std::size(FENS)) + ": " + std::to_string(r.nodes) +
        " nos, lance " + move_to_uci(r.best));
  }
  const int64_t ms = std::max<int64_t>(
      1, std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count());
  const uint64_t nps = total * 1000 / uint64_t(ms);
  out("===========================");
  out("Total time (ms) : " + std::to_string(ms));
  out("Nodes searched  : " + std::to_string(total));
  out("Nodes/second    : " + std::to_string(nps));
  out(std::to_string(total) + " nodes " + std::to_string(nps) + " nps");
}

void cmd_go(const Position& pos, const std::vector<uint64_t>& history, bool pos_valid, SearchSession& session,
            std::istringstream& is) {
  if (!pos_valid) {  // o último "position" foi recusado: não há posição confiável para buscar
    out("info string erro: posicao invalida, envie um position valido antes do go");
    out("bestmove 0000");
    return;
  }
  GoParams g = parse_go(is);
  const Color us = pos.side_to_move();
  if (g.bad) {
    out("info string erro: argumento invalido em go");
    // Sem isto, um "go depth abc" viraria busca infinita e nunca responderia.
    if (!g.infinite && !g.ponder && is_unbounded(g, us)) g.depth = 1;
  }

  if (g.perft > MAX_PERFT_DEPTH || g.perftkeys > MAX_PERFT_DEPTH) {
    out("info string erro: perft aceita profundidade ate " + std::to_string(MAX_PERFT_DEPTH));
    return;
  }

  if (g.perft >= 0) {
    session.stop_and_join();
    Position copy = pos;
    std::ostringstream os;
    perft_divide(copy, int(g.perft), os);
    out_raw(os.str());
    return;
  }

  if (g.perftkeys >= 0) {
    session.stop_and_join();
    Position copy = pos;
    uint64_t errors = 0;
    const uint64_t nodes = perft_keys(copy, int(g.perftkeys), errors);
    out("Nodes: " + std::to_string(nodes));
    out("KeyErrors: " + std::to_string(errors));
    return;
  }

  Limits lim = make_limits(g, us);
  lim.history = history;
  lim.searchmoves = legal_searchmoves(pos, g.searchmoves);
  session.start(pos, lim, is_unbounded(g, us), g.ponder);
}

}  // namespace

void uci_bench(const std::string& args) {
  std::istringstream is(args);
  use_embedded_net();
  cmd_bench(is);
}

void uci_loop() {
  use_embedded_net();
  Position pos;
  pos.attach(g_net.get());
  pos.set_fen(START_FEN);
  std::vector<uint64_t> history;  // chaves das posições anteriores à atual, na partida em curso
  bool pos_valid = true;          // false depois de um "position" recusado, até chegar um válido
  SearchSession session;

  std::string line;
  bool quit = false;
  while (!quit && std::getline(std::cin, line)) {
    if (line.compare(0, 3, "\xEF\xBB\xBF") == 0) line.erase(0, 3);  // F24: BOM UTF-8 de quem manda os comandos por arquivo
    std::istringstream is(line);
    std::string cmd;
    is >> cmd;

    if (cmd == "quit") quit = true;
    else if (cmd == "isready") out("readyok");  // responde na hora, mesmo durante a busca
    else if (cmd == "stop") session.stop_and_join();
    else if (cmd == "ponderhit") session.ponderhit();
    else if (cmd == "go") cmd_go(pos, history, pos_valid, session, is);
    else if (cmd == "bench") {
      session.stop_and_join();
      cmd_bench(is);
    } else if (cmd == "uci") {
      out(std::string("id name ") + ENGINE_NAME);
      out("id author Chess-Engine2 project");
      out("option name MultiPV type spin default 1 min 1 max " + std::to_string(MAX_MULTIPV));
      out("option name Hash type spin default " + std::to_string(TT_DEFAULT_MB) + " min 1 max " + std::to_string(MAX_HASH_MB));
      out("option name Clear Hash type button");
      out("option name Ponder type check default false");
      out("option name Move Overhead type spin default " + std::to_string(DEFAULT_MOVE_OVERHEAD_MS) + " min 0 max 5000");
      out("option name EvalFile type string default <embutida>");
      out("uciok");
    } else if (cmd == "setoption") {
      // A tabela de transposição (e as outras opções) não podem mudar com a busca lendo: para e espera antes.
      session.stop_and_join();
      cmd_setoption(is);
      pos.attach(g_net.get());
    } else if (cmd == "ucinewgame") {
      session.stop_and_join();
      pos.set_fen(START_FEN);
      history.clear();
      pos_valid = true;
      tt_clear();  // partida nova: nada do que a tabela sabe vale mais
    } else if (cmd == "position") {
      session.stop_and_join();
      pos_valid = cmd_position(pos, history, is);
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
