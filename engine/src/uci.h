// Protocolo UCI (Universal Chess Interface): o jeito padrão de uma interface
// ou de uma ferramenta de partidas conversar com o motor, por texto.
#pragma once

#include <string>

namespace chess {

// Lê comandos da entrada padrão até "quit" ou fim da entrada.
void uci_loop();

// `motor bench [profundidade]` na linha de comando (convenção do Stockfish e do OpenBench): roda o bench e sai.
void uci_bench(const std::string& args);

}  // namespace chess
