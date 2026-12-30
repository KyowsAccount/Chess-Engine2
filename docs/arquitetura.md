# Arquitetura do Mapinguari

Rascunho da Fase 5, escrito em 2026-12-20 e **revisado no mesmo dia** depois da revisão crítica (`grill:roast`, agentes de arquitetura e de testes). **Nenhuma linha de `engine/src` muda por causa deste documento.** Cada mudança de código listada é um passo futuro, com teste vermelho primeiro e `bench` intacto. As decisões estão em `docs/adr/`.

## Como é hoje (conferido no código)
- Um executável (`chess_engine`): 8 arquivos `.cpp` com 1.679 linhas, 2.196 com os `.h`. Dependências pelos `#include`: `types` ← `bitboard` ← `position` ← {`movegen`, `eval`, `search`}; `perft` → `movegen`; `search` → `eval`, `movegen`; `uci` usa todos. **Não há ciclos.** O `search` não conhece o `uci`: a saída vai por `InfoCallback`.
- **Estado global:** a tabela de transposição `g_tt` (`search.cpp:91`); as tabelas de ataque e o Zobrist (`bitboard.h`), preenchidas por `init_bitboards()`, que **precisa rodar antes de tudo** (quem esquecer, em um `datagen` novo, fica com todas as chaves zeradas e repetição "verdadeira" em tudo, sem erro); `g_move_overhead_ms`, `g_ponder`, `g_multipv` e `g_out_mutex` no `uci.cpp`; e os buffers estáticos do `wasm_api.cpp`.
- **Avaliação:** `evaluate(const Position&)` é uma função sem estado. Não há onde guardar um acumulador de rede neural.
- `Searcher` mora no namespace anônimo de `search.cpp`, um por chamada de `search()`. O histórico de chaves para repetição vem em `Limits::history`. Há **dois** pares `do_move`/`undo_move` na busca (quiescência e `negamax`); fora dela só `perft`, o montador de histórico do `uci`, o `wasm_api` e o `fuzz`, e nenhum avalia.
- Testes no ctest (14, atualizado em 2026-12-30): `datagen_rede`, `datagen_inicios`, `history`, `see`, `nnue`, `fuzz_curto`, `perft_quick`, `perft_keys`, `uci_tactics`, `search_baseline`, `search_baseline_rede`, `perft_full`, `uci_robust` e `matematica`.
- Lance nulo (`Position::do_null_move`) e `insufficient_material()` **já existem** (não existiam quando este rascunho foi escrito).

## Alvo: módulos e interfaces estreitas
| Módulo | É dono de | Interface mínima | Hoje |
|---|---|---|---|
| `board` (`types`, `bitboard`, `position`) | peças, vez, roque, en passant, chave Zobrist | `Position`: FEN, `do_move`/`undo_move`, `key()`, e `insufficient_material()` (novo) | existe, sem a função nova |
| `movegen` | nada (função pura) | `generate_legal(pos, lista)` | existe |
| `perft` | nada | `perft`, `perft_keys`, `perft_divide` | existe |
| `eval` | os pesos e, no futuro, a rede | `evaluate(pos, pilha)`; `make`/`unmake` do buscador atualizam a pilha | `evaluate(pos)` |
| `tt` | a tabela e a idade das entradas | `probe`, `store`, `new_search`, `clear`, `resize` | classe dentro de `search.cpp`, global `g_tt` |
| `search` | um `Searcher` por thread: pilha de chaves, pilha de avaliação | `search(pos, limites, stop, info)`, depois com um `SearchContext` | existe |
| `uci` | opções, thread de busca, entrada e saída, política de tempo (`make_limits`) e `bench` | `uci_loop` | existe, com cinco responsabilidades |
| `datagen` | partidas de autojogo, validador e escritor de rótulos | executável novo, escreve o formato do ADR 0003 | não existe |
| `trainer` | os pesos treinados | Python, fora do motor, lê o formato do ADR 0003 e escreve o arquivo do ADR 0005 | não existe |
| `tools` | medições | scripts (fastchess) e Python; o crate Rust não compila aqui | existe |

**Regra:** `board` ← `movegen` e `eval` ← `search` ← `uci`, mais `perft` sobre `movegen`. O `datagen` usa `board`, `search` e o validador; **nada depende do `uci`**, o que custa ao `datagen` repetir as 3 linhas que montam o histórico de chaves (`uci.cpp:311`). Uma rede precisa limitar sua saída a `VALUE_MATE − MAX_PLY`, constantes que hoje moram em `search.h`: para a flecha não inverter (`eval` → `search`), elas vão para `types.h`.

## Ordem de migração (cada passo mantém `bench` e perft)
O `bench` de referência é o **valor do último commit da Fase 2**, não o literal 7.620.255: F9, F16 e F21 mudam a saída da busca por desenho.
1. `Position::insufficient_material()` com os 10 FENs de `docs/research/fase-5/fide-empates.md`, teste vermelho primeiro. **Feito na Fase 2 (2026-12-21):** o método está em `position.cpp` e os 10 FENs são conferidos em `engine/tests/fuzz.cpp`. Serve ao F9 e ao validador de rótulos.
2. Fuzzing em processo: **feito** (`engine/tests/fuzz.cpp`).
3. Mover `VALUE_*` e `MAX_PLY` para `types.h`; mover `TTEntry`, `Bound` e a classe `TranspositionTable` para `tt.h` sem mudar semântica (ADR 0002, etapa a). Mecânico, `bench` idêntico.
4. Fase 2: `Position::do_null_move` (a Fase 2 é dona) e o lance nulo; coordenar com o passo 1, que mexe nos mesmos arquivos.
5. Fase 3: `Searcher::make`/`unmake` e a pilha de avaliação nula (ADR 0001); `bench` igual.
6. Fase 3: **resolver o F21** (texto do en passant no `fen()`) **antes de gerar dados**, depois `datagen` e o validador (ADR 0003).
7. Fase 3: o contrato do arquivo de pesos (ADR 0005) e a rede.

## Onde cada coisa roda
| Tarefa | Este PC (i3-9100, 4 núcleos, GT 1030 de 2 GB) | PC com GPU |
|---|---|---|
| Compilar, testes, perft, fuzzing, matemática | sim | sim |
| SPRT | sim, e custa horas a dias (`docs/matematica.md`, seção 3) | sim |
| `datagen` em volume | disputa CPU com os SPRT | sim, com CPU livre |
| Treino da rede | **não verificado** neste PC: a compatibilidade da GT 1030 com o CUDA atual não foi medida | sim |
| Rótulos do Lichess | leitura em fluxo, nunca descomprimir (15 GB livres) | sim |

## Riscos
- **Acumulador fora de sincronia:** a mitigação não é o fuzzing da `Position`, que não enxerga o `Searcher`; é o `make`/`unmake` único (impossível esquecer) mais a verificação `EVAL_VERIFY` do ADR 0001.
- **Refatorar durante a Fase 2** gera conflito nas linhas 218 a 292 de `search.cpp` e invalida baselines: os passos 4 em diante esperam.
- **WebAssembly:** assume `tt_clear()` em tempo constante, a assinatura de `search()` com 4 argumentos e **nenhuma thread**; qualquer `std::thread` novo precisa de guarda `#ifndef __wasm__`.
- **Licença:** Stockfish e nnue-pytorch são GPL; formato e código são próprios (`docs/research/fase-5/wdl-perda.md`).
- **Perspectiva e duplicatas dos rótulos:** o validador por linha não vê sinal trocado; ver teste de espelho no ADR 0003.
- **Dois espelhos Python:** `tools/avaliacao/modelo.py` já espelha a avaliação clássica; o treinador criará outro, o da inferência da rede, que precisa bater bit a bit com o C++.

## Decisões em ADR
- [0001](adr/0001-acumulador-do-nnue-pertence-ao-buscador.md): o acumulador do NNUE e como a busca o mantém.
- [0002](adr/0002-tabela-de-transposicao-vira-objeto.md): a tabela de transposição, em etapas.
- [0003](adr/0003-formato-de-dados-do-datagen.md): formato de texto dos dados de treino e seu validador.
- [0004](adr/0004-onde-roda-o-treino-e-escolha-do-treinador.md): onde roda o treino e qual treinador (**aguarda decisão do usuário**).
- [0005](adr/0005-contrato-do-arquivo-de-pesos.md): o contrato do arquivo de pesos da rede (**aberto**).
