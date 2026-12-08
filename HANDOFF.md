# HANDOFF — Chess-Engine2

Passagem de bastão entre sessões. Leia este arquivo antes de continuar; não refaça a escolha de skills nem as decisões abaixo.

## Objetivo
Criar do zero uma chess engine própria que jogue partidas e analise posições, via UCI.
- **Motor:** C++17 (pasta `engine/`).
- **Ferramentas** (rodar partidas, testes, análise): Rust (pasta `tools/`).
- Os dois conversam como programas separados, por UCI, **sem FFI**.

## Metas (só avançar quando a anterior passar)
| # | Meta | Estado |
|---|---|---|
| 1 | Tabuleiro e geração de lances; perft: início d5 = 4.865.609, d6 = 119.060.324; Kiwipete d4 = 4.085.603 | **FEITA e verificada** (2026-12-08) |
| 2 | UCI, busca alpha-beta, avaliação simples. Pronto quando joga partidas inteiras sem lance ilegal nem estouro de tempo | **FEITA e verificada** (2026-12-08), ver abaixo |
| 3 | Análise: busca contínua, `stop`, MultiPV | próxima |
| 4 | Ferramenta Rust: partidas entre versões e contra o Stockfish com força limitada | semente pronta (`tools/`, subcomando `play`) |
| 5 | Melhorias de força, uma por vez, mantidas só se ganharem nos testes entre versões | — |

## Regras do usuário
- Stockfish **só como programa externo**, para comparar. Não copiar nem incorporar código dele. (Nada de tabelas de terceiros, magics publicados etc.: tudo escrito do zero.)
- O usuário é iniciante no Claude Code: explicar decisões importantes em poucas linhas.
- Commit a cada etapa verificada. **Não fazer push sem perguntar.** O usuário autorizou o push na sessão de 2026-12-08, **mas ele falhou com 403**: o Claude não tem acesso de escrita a `KyowsAccount/Chess-Engine2` (a tentativa de `add_repo` só respondeu "already_present"). O usuário precisa reconectar o GitHub em https://claude.ai/connect-github e instalar o app Claude no repositório. Enquanto isso **todos os commits estão só no container**, que é temporário. Branch de trabalho: `claude/fervent-hawking-q60ryq`. Depois que o acesso for liberado, tentar `git push -u origin claude/fervent-hawking-q60ryq` uma vez.
- Autor dos commits: `Claude <noreply@anthropic.com>` (config do container, não é a identidade do usuário). Perguntar se quer a identidade dele antes do push.
- Responder em português.

## Skills aprovadas
- `superpowers:verification-before-completion`: antes de qualquer "passou/pronto", rodar o comando e mostrar a saída nova.
- `superpowers:systematic-debugging`: só se um perft divergir (usar o `divide`).
- Descartadas: `brainstorming`, `writing-plans`, TDD (as duas), `ponytail`. `scientific-coding` pode valer na meta 5 (testes A/B com estatística): pedir aval de novo lá.
- Plugins: nenhum. Sem subagentes, a menos que o usuário peça.
- Advisor (Opus): consultar quando um perft resistir ao `divide`, antes de declarar cada meta pronta, e se uma abordagem não convergir.

## Decisões de projeto
**Motor**
- **Bitboards + geração de lances legais** (peças presas, xeque simples/duplo e en passant sem fazer/desfazer cada lance). Contagem em bloco na última camada do perft.
- **Ataques deslizantes por raios** (técnica clássica), em `bitboard.h`. Candidata da meta 5: magic bitboards gerados por nós.
- **Avaliação** (`eval.cpp`): material + valor das casas gerado por fórmula (centralidade, avanço do peão; rei em casa no meio-jogo e ativo no final, ponderado pela fase). Não copia tabelas publicadas.
- **Busca** (`search.cpp`): aprofundamento iterativo, negamax alpha-beta, quiescência só com capturas/promoções, ordenação PV > MVV-LVA. Mate pontuado como `VALUE_MATE - ply`.
- **Base deliberadamente simples**, para a meta 5 ter o que melhorar e medir. **Candidatos da meta 5, um por vez:** tabela de transposição (+ hash Zobrist), killers/história, poda por lance nulo, redução de lances tardios, janelas de aspiração, extensão de xeque, quiescência em xeque, detecção de repetição/50 lances **dentro da busca**, magic bitboards, bônus de par de bispos, estruturas de peões, mop-up em finais.
- **Tempo** (`uci.cpp`, `make_limits`): orçamento em **microssegundos**. `soft = relógio/30 + 0,75·incremento` (limitado a metade do relógio útil); `hard = min(3·soft, metade do útil)`; folga de 30 ms por lance. Soft = não começa outra iteração; hard = corta no meio e devolve a última iteração completa. **Modo de emergência:** relógio ≤ 100 ms limita a profundidade 3 e ≤ 30 ms a profundidade 1. A profundidade 1 nunca é interrompida (sempre há um lance legal).
- **`go infinite`/`go` puro estão limitados a 2 s** (não há thread para ouvir `stop` ainda). **Meta 3:** mover a busca para outra thread, ler `stop` durante a busca e só então liberar `infinite`. A flag `std::atomic<bool> stop` já é consultada pela busca.
- **Saída com `flush` a cada comando**, para quem lê o pipe nunca ficar esperando um `bestmove` preso no buffer.
- Relógio de tempo: monotônico (`steady_clock`).
- **Cuidado para a meta 5/hash:** `do_move` marca a casa de en passant depois de TODO avanço duplo, mesmo sem peão para capturar. Inofensivo no perft, mas ao entrar hash Zobrist/repetição só contar o en passant quando a captura for legal.

**Ferramenta Rust** (`tools/`, crate `chess-tools`)
- Juiz independente: a crate **`cozy-chess` 0.3.4 (licença MIT)**. A primeira escolha, `shakmaty`, é **GPL-3.0** e o repositório é MIT, então foi trocada. Se o usuário aceitar GPL na ferramenta, `shakmaty` é uma opção; não decidir sozinho.
- O juiz **recusa "rei sobre a própria torre"** (`e1h1`): é a notação interna de roque do Chess960, não UCI padrão. O roque válido é `e1g1`/`e1c1`.
- Saída do motor lida por thread própria + canal com prazo (`recv_timeout`): motor travado ou caído vira falha detectável. Prazo = relógio + 1 s de folga.
- Cada par de jogos usa a mesma abertura aleatória (semente) com as cores trocadas.
- Encerramentos: mate, afogamento, 50 lances, tripla repetição, material insuficiente (só K×K, K+cavalo×K, K+bispo×K), limite de lances.

## Como compilar e testar
```bash
scripts/verify.sh        # tudo, ~10 s: compila motor e ferramenta, ctest, cargo test, juiz reprovando motores falsos
```
Partes:
```bash
cmake -S engine -B build -G Ninja && cmake --build build           # Release por padrão
ctest --test-dir build --output-on-failure                         # perft_quick, uci_tactics, perft_full
(cd tools && cargo build --release && cargo test --release)
bash tools/tests/negative.sh tools/target/release/chess-tools build/chess_engine
```
Partidas (exit 0 = nenhuma falha; 1 = lance ilegal, estouro de tempo ou motor travado/caído):
```bash
tools/target/release/chess-tools play --engine1 build/chess_engine --games 100 --tc 1000+20 --seed 200 --concurrency 3
```
`--tc BASE+INC` em ms por lado. Rode no máximo ~3 partidas ao mesmo tempo em 4 núcleos, senão o tempo medido fica ruidoso.

## Estrutura
```
engine/CMakeLists.txt
engine/src/{types.h, bitboard.{h,cpp}, position.{h,cpp}, movegen.{h,cpp}, perft.{h,cpp},
            eval.{h,cpp}, search.{h,cpp}, uci.{h,cpp}, main.cpp}
engine/tests/{perft.sh, perft_suite.txt, uci_tactics.sh}
tools/Cargo.toml, tools/src/{main.rs, game.rs, uci_engine.rs}
tools/tests/{negative.sh, fake_illegal.sh, fake_slow.sh, fake_hang.sh, fake_crash.sh}
scripts/verify.sh
```

## Resultado da meta 1 (saída real, Release, uma thread só)
| Posição | Prof. | Nós | Tempo |
|---|---|---|---|
| Início | 5 | 4.865.609 | ~30 ms |
| Início | 6 | 119.060.324 | ~0,7 s |
| Kiwipete | 4 | 4.085.603 | ~20 ms |

Além disso passam 36 casos de referência (Kiwipete d5, posições 3–6, posição espelhada): en passant, roque, promoções.

## Resultado da meta 2 (2026-12-08)
Testes do motor: 3/3 no `ctest` (perft sem regressão), 11 verificações táticas/UCI (mate em 1, mate do pastor, dama pendurada, `bestmove 0000` em mate e afogamento, recusa de lance ilegal, `go wtime` rápido). Juiz Rust: 7 testes unitários e prova de que reprova 4 tipos de motor defeituoso.

Partidas reais do motor contra si mesmo (aberturas aleatórias de 6 meios-lances, **uma abertura diferente por partida**), **300 partidas, todas distintas, 0 lances ilegais, 0 estouros de tempo, 0 travadas/quedas**, com o juiz cobrando o relógio em microssegundos:
| Controle | Partidas | Terminaram em | Menor sobra de relógio |
|---|---|---|---|
| 300+0 ms (sem incremento, relógio quase zero), semente 100 | 100 | mate 49, tripla repetição 51 | 49,0 ms |
| 300+0 ms, semente 5000 | 100 | mate 50, tripla repetição 50 | 48,1 ms |
| 1000+20 ms (com incremento), semente 200 | 100 | mate 65, tripla repetição 35 | 65,6 ms |

Nenhuma partida chegou ao limite de 500 meios-lances. As menores partidas (9 a 25 meios-lances) são mates logo depois da abertura aleatória.

**Duas falhas achadas e corrigidas durante a verificação (leia antes de mexer em tempo ou no juiz):**
1. O controle de tempo do motor (milissegundos inteiros, piso de 1 ms por lance) deu 1 estouro em 100 partidas a 300+0: o relógio chegou a 0 ms numa partida de 164 meios-lances. Correção: limites em microssegundos + modo de emergência.
2. Ao revisar, o juiz Rust truncava o tempo de cada lance para milissegundos inteiros, cobrando do motor menos do que ele levou (dezenas de ms em partida longa; a "sobra" parecia 58 ms e a real é ~49 ms). Correção: relógio em microssegundos; o motor só recebe `wtime`/`btime` arredondados para baixo.
3. No auto-jogo, o par "mesma abertura, cores trocadas" repetia a mesma partida espelhada (o motor é determinístico), então 300 partidas eram ~150 distintas. Correção: se `--engine1` e `--engine2` são o mesmo programa, cada partida usa abertura própria; o pareamento continua para motores diferentes (necessário na meta 4). O resumo agora imprime quantas partidas são distintas.

Limitações conhecidas: em 300+0 mais da metade das partidas acaba em tripla repetição (o motor joga raso quando o relógio quase acaba e ainda **não vê repetições na busca**); a força é baixa por projeto (base simples); "partidas contra si" não medem força.

## Ambiente
g++ 13.3, clang 18, CMake 3.28, Ninja, cargo/rustc 1.97, Python 3.13. **Stockfish e cutechess-cli não instalados.** Na meta 4: ver se dá para baixar ou compilar o Stockfish no container (rede pode bloquear o host); só então afirmar qual versão existe. Não há `CLAUDE.md`.

## Próximo passo (meta 3)
Busca contínua: mover a busca para uma thread; `go infinite` roda até `stop`; `stop` interrompe e devolve `bestmove` da última iteração completa; `info` periódico; `setoption name MultiPV value N` com várias linhas ordenadas (`info multipv k ...`). Pronto quando: `go infinite` + `stop` responde em tempo curto sem lance ilegal, e MultiPV devolve N linhas distintas e legais. Verificar com testes automáticos em `engine/tests` e, se possível, pelo runner Rust (que já fala UCI). Consultar o advisor antes de começar.

**Atenção na meta 3:** hoje as linhas `info` só saem de fato no fim do `go` (há `flush` por comando, não por linha). Com a busca em outra thread, cada `info` e o `bestmove` precisam de `flush` na própria linha, senão os testes de `stop`/MultiPV vão parecer travados. Garantir também que só uma thread escreve em `stdout` de cada vez.
