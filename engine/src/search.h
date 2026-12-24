// Busca: aprofundamento iterativo + alpha-beta com busca de variação principal (PVS) + busca de quiescência, com tabela
// de transposição e detecção de repetição.
//
// Meta 5: cada melhoria da busca só entra se ganhar nos testes entre versões (protocolo em tools/medicoes/fase5.md).
// Tem lance nulo, futility e reverse futility, SEE para as capturas, ordena os quietos com killers, countermove e histórico (ADR 0006), reduz os lances tardios (LMR) e, perto das folhas, pula os quietos do fim da fila (LMP).
// Ainda NÃO tem janelas de aspiração.
#pragma once

#include <atomic>
#include <chrono>
#include <cstdint>
#include <functional>
#include <vector>

#include "position.h"

namespace chess {

constexpr int VALUE_INF = 32000;
constexpr int VALUE_MATE = 30000;  // xeque-mate dado no ply p vale VALUE_MATE - p
constexpr int MAX_PLY = 128;

struct Limits {
  int max_depth = 64;
  // Quando o orçamento de tempo começa a contar. É preenchido ao criar o Limits,
  // na thread que recebeu o "go", então o custo de iniciar a thread já entra na conta.
  std::chrono::steady_clock::time_point start = std::chrono::steady_clock::now();
  // Em microssegundos: com o relógio quase no fim, um lance precisa caber em
  // bem menos de 1 ms, e milissegundos inteiros não têm essa resolução.
  int multipv = 1;      // quantas linhas (melhores lances distintos) analisar
  int64_t soft_us = 0;  // depois disso não começa outra iteração (0 = sem limite)
  int64_t hard_us = 0;  // depois disso interrompe a busca no meio (0 = sem limite)
  uint64_t max_nodes = 0;  // "go nodes": para perto desse total de nós (0 = sem limite; a profundidade 1 sempre termina)
  // "go searchmoves": só estes lances da raiz são buscados. Vazio = todos. Quem monta confere que são legais.
  std::vector<Move> searchmoves;
  // Chaves Zobrist das posições ANTERIORES à da raiz, na ordem da partida (as da última linha "position ... moves" do UCI).
  // Servem para ver repetições com lances já jogados. Vazio quando só se tem um FEN.
  std::vector<uint64_t> history;
  // Se o tempo cortar uma iteração no meio, usa o melhor lance que ela já achou (só com MultiPV 1). Ligado no WebAssembly;
  // o motor nativo fica como estava (mudar lá pede SPRT).
  bool keep_partial = false;
  // A busca continua a anterior (mesma posição): a tabela não envelhece, e o que já é fundo não é trocado por raso.
  bool same_root = false;
};

struct SearchInfo {
  int depth = 0;
  int multipv = 1;  // posição desta linha, de 1 (a melhor) até N
  int score = 0;    // centipeões, ou perto de ±VALUE_MATE se houver mate
  uint64_t nodes = 0;
  int64_t time_ms = 0;
  std::vector<Move> pv;
};

struct SearchResult {
  Move best;  // data == 0 quando não há lance legal
  int score = 0;
  int depth = 0;
  uint64_t nodes = 0;
  std::vector<Move> pv;  // linha principal da última iteração completa (o segundo lance é o "ponder")
};

using InfoCallback = std::function<void(const SearchInfo&)>;

// Tabela de transposição: um bloco de memória que vale para todas as buscas do processo. Tamanho em megabytes (arredonda
// para baixo até uma potência de dois de entradas de 16 bytes). Padrão: 16 MB, igual no motor nativo e no WebAssembly,
// porque o número de nós de uma busca depende do tamanho da tabela.
constexpr int TT_DEFAULT_MB = 16;
void tt_resize(int megabytes);
// Esquece tudo o que a tabela sabe, em tempo constante. O WebAssembly chama isto antes de cada análise: assim o resultado
// de analisar uma posição não depende do que foi analisado antes (o rótulo de um lance é sempre o mesmo).
void tt_clear();

// Devolve sempre um lance legal se existir algum. `stop` pode ser ligado por
// outra thread para interromper a busca (a meta 3 vai usar isso); o lance
// devolvido é o da última iteração completa.
// Valor da busca de capturas (janela cheia, ply 0) a partir da posição, do ponto de vista de quem joga. Só para o comando `eval`.
int quiescence_score(Position& pos);

SearchResult search(Position& pos, const Limits& limits, std::atomic<bool>& stop,
                    const InfoCallback& on_info);

}  // namespace chess
