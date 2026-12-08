// Interface de texto do motor. Por enquanto só entende o necessário para a meta 1:
//   position startpos [moves e2e4 e7e5 ...]
//   position fen <6 campos> [moves ...]
//   go perft N      (imprime o divide e "Nodes: total")
//   d               (mostra o tabuleiro)
//   quit
// O protocolo UCI completo (uci, isready, go depth/movetime, stop...) entra na meta 2.
#include <iostream>
#include <sstream>
#include <string>

#include "movegen.h"
#include "perft.h"
#include "position.h"

using namespace chess;

namespace {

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
    std::cout << "info string erro: FEN invalido\n" << std::flush;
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
        std::cout << "info string erro: lance ilegal " << text << '\n' << std::flush;
        return;  // posição anterior fica intacta
      }
    }
  }
  pos = next;
}

void cmd_go(Position& pos, std::istringstream& is) {
  std::string token;
  while (is >> token) {
    if (token == "perft") {
      int depth = 0;
      if (is >> depth) perft_divide(pos, depth, std::cout);
      return;
    }
  }
}

}  // namespace

int main() {
  init_bitboards();

  Position pos;
  pos.set_fen(START_FEN);

  std::string line;
  while (std::getline(std::cin, line)) {
    std::istringstream is(line);
    std::string cmd;
    is >> cmd;
    if (cmd == "quit") break;
    if (cmd == "position") cmd_position(pos, is);
    else if (cmd == "go") cmd_go(pos, is);
    else if (cmd == "d") std::cout << pos.to_string() << std::flush;
    // Comando desconhecido: ignorado, como manda o UCI.
  }
  return 0;
}
