// Protocolo UCI (Universal Chess Interface): o jeito padrão de uma interface
// ou de uma ferramenta de partidas conversar com o motor, por texto.
#pragma once

namespace chess {

// Lê comandos da entrada padrão até "quit" ou fim da entrada.
void uci_loop();

}  // namespace chess
