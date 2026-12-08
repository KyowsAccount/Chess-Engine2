# HANDOFF — Chess-Engine2

Passagem de bastão entre sessões. Leia este arquivo antes de continuar; não refaça a escolha de skills nem as decisões abaixo.

## Objetivo
Criar do zero uma chess engine própria que jogue partidas e analise posições, via UCI.
- **Motor:** C++17 (pasta `engine/`).
- **Ferramentas** (rodar partidas, testes, análise): Rust (pasta `tools/`, ainda não criada).
- Os dois conversam como programas separados, por UCI, **sem FFI**.

## Metas (só avançar quando a anterior passar)
| # | Meta | Estado |
|---|---|---|
| 1 | Tabuleiro e geração de lances; perft: início d5 = 4.865.609, d6 = 119.060.324; Kiwipete d4 = 4.085.603 | **FEITA e verificada** (2026-12-08) |
| 2 | UCI, busca alpha-beta, avaliação simples. Pronto quando joga partidas inteiras sem lance ilegal nem estouro de tempo | próxima |
| 3 | Análise: busca contínua, `stop`, MultiPV | — |
| 4 | Ferramenta Rust: partidas entre versões e contra o Stockfish com força limitada | — |
| 5 | Melhorias de força, uma por vez, mantidas só se ganharem nos testes entre versões | — |

## Regras do usuário
- Stockfish **só como programa externo**, para comparar. Não copiar nem incorporar código dele. (Nada de tabelas de terceiros, magics publicados etc.: tudo escrito do zero.)
- O usuário é iniciante no Claude Code: explicar decisões importantes em poucas linhas.
- Commit a cada etapa verificada. **Não fazer push sem perguntar.** O usuário ainda não autorizou push; a branch de trabalho é `claude/fervent-hawking-q60ryq`. O container é temporário: commits sem push se perdem se ele for reciclado. Perguntar de novo.
- Responder em português.

## Skills aprovadas
- `superpowers:verification-before-completion`: antes de qualquer "passou/pronto", rodar o comando e mostrar a saída nova.
- `superpowers:systematic-debugging`: só se um perft divergir (usar o `divide`).
- Descartadas: `brainstorming`, `writing-plans`, TDD (as duas), `ponytail`. `scientific-coding` pode valer na meta 5 (testes A/B com estatística): pedir aval de novo lá.
- Plugins: nenhum. Sem subagentes, a menos que o usuário peça.
- Advisor (Opus): consultar quando um perft resistir ao `divide`, antes de declarar cada meta pronta, e se uma abordagem não convergir.

## Decisões de projeto
- **Bitboards + geração de lances legais** (peças presas, xeque simples/duplo e en passant tratados sem fazer/desfazer cada lance). Permite contagem em bloco na última camada do perft.
- **Ataques deslizantes por raios** (técnica clássica), em `bitboard.h`. Melhoria futura candidata (meta 5): magic bitboards gerados por nós mesmos.
- **Perft por comando de texto**: `position fen ...` / `position startpos [moves ...]` + `go perft N` imprime o `divide` (ordem alfabética), depois `Nodes: X`, `Time: Y ms`, `NPS: Z`. A ferramenta Rust (meta 4) vai usar o mesmo comando.
- **Verificação da meta 1 por script** (`engine/tests/perft.sh` + `perft_suite.txt`), ligado ao `ctest`. Valores de referência de chessprogramming.org/Perft_Results (início, Kiwipete e posições 3–6, conferidos em 2026-12-08).
- Relógio de medição de tempo: monotônico (`steady_clock`). Lembrar disso na meta 2 (gerência de tempo).

## Como compilar e testar
```bash
cmake -S engine -B build -G Ninja      # Release por padrão
cmake --build build
ctest --test-dir build --output-on-failure   # perft_quick (~0,4 s) e perft_full (~3,3 s)
printf 'position startpos\ngo perft 6\nquit\n' | ./build/chess_engine
```

## Estrutura
```
engine/CMakeLists.txt
engine/src/{types.h, bitboard.{h,cpp}, position.{h,cpp}, movegen.{h,cpp}, perft.{h,cpp}, main.cpp}
engine/tests/{perft.sh, perft_suite.txt}
```

## Resultado da meta 1 (saída real, Release, uma thread só)
| Posição | Prof. | Nós | Tempo |
|---|---|---|---|
| Início | 5 | 4.865.609 | ~30 ms |
| Início | 6 | 119.060.324 | ~0,7 s |
| Kiwipete | 4 | 4.085.603 | ~20 ms |

Além disso passam: Kiwipete d5, posições 3–6 até d5/d6 (36 casos no `perft_full`), incluindo en passant, roque, promoções e posição espelhada.

## Ambiente
g++ 13.3, clang 18, CMake 3.28, Ninja, cargo/rustc 1.97, Python 3.13. **Stockfish e cutechess-cli não instalados.** Na meta 4: ver se dá para baixar ou compilar o Stockfish no container (rede pode bloquear o host); só então afirmar qual versão existe. Não há `CLAUDE.md`.

## Cuidado para a meta 2
`do_move` marca a casa de en passant depois de TODO avanço duplo de peão, mesmo sem peão adversário para capturar. É inofensivo para o perft, mas ao entrar hash Zobrist e detecção de repetição, só incluir o en passant no hash quando a captura for de fato legal.

## Próximo passo (meta 2)
Implementar o protocolo UCI completo (`uci`, `isready`, `ucinewgame`, `position`, `go` com `depth/movetime/wtime/btime/winc/binc/movestogo`, `stop`, `quit`), busca alpha-beta (com busca de quiescência) e avaliação simples (material + tabelas de casas). Pronto quando jogar partidas inteiras sem lance ilegal nem estouro de tempo: isso precisa de um jogador de partidas, então vale um runner mínimo (pode ser o embrião da ferramenta Rust da meta 4) antes de declarar a meta pronta.
