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
| 3 | Análise: busca contínua, `stop`, MultiPV | **FEITA e verificada** (2026-12-08), ver abaixo |
| 4 | Ferramenta Rust: partidas entre versões e contra o Stockfish com força limitada | **próxima**; já existem `play` (partidas com juiz) e `check-analysis` em `tools/` |
| 5 | Melhorias de força, uma por vez, mantidas só se ganharem nos testes entre versões | — |

## Regras do usuário
- Stockfish **só como programa externo**, para comparar. Não copiar nem incorporar código dele. (Nada de tabelas de terceiros, magics publicados etc.: tudo escrito do zero.)
- O usuário é iniciante no Claude Code: explicar decisões importantes em poucas linhas.
- Commit a cada etapa verificada. **Não fazer push sem perguntar** (a autorização vale para o push pedido, não para os seguintes). O push deu 403 nas primeiras tentativas de 2026-12-08 e funcionou na tentativa seguinte, depois de o usuário ser avisado (causa não confirmada). Branch de trabalho: `claude/fervent-hawking-q60ryq`. Não abrir pull request sem pedido. Commits não enviados só existem no container, que é temporário.
- **Identidade dos commits:** `KyowsAccount <lucasminefort123@gmail.com>`, a mesma do commit inicial do repositório, gravada na config **local** do repo (`git config user.name/user.email`). Os commits das metas 1 e 2 foram reautorados para ela antes do push. Mantém o trailer `Co-Authored-By: Claude` nas mensagens.
- Licença do juiz: o usuário respondeu "tanto faz" (não sabe a diferença); ficou a `cozy-chess` (MIT, igual ao repositório). Explicação simples: MIT = qualquer um usa e modifica se mantiver o aviso; GPL = tudo que distribuir junto também tem que ser GPL.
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
- **Busca em thread própria** (`SearchSession` em `uci.cpp`), para `stop`/`isready` serem lidos durante a busca. Regras que mantêm isso correto (não quebrar):
  1. a flag de parada é zerada pela thread **principal** antes de criar a thread da busca, nunca dentro dela (senão um `stop` colado no `go` se perde);
  2. antes de `go`, `position`, `ucinewgame`, `d` e perft, a busca anterior é parada e esperada (`join`); `isready` responde na hora sem esperar; `stop` sem busca não imprime nada;
  3. a busca trabalha numa **cópia** da posição;
  4. `go infinite` e `go` sem limites **nunca** imprimem `bestmove` antes do `stop`, mesmo que achem mate ou cheguem à profundidade máxima;
  5. `quit` interrompe a busca; **fim da entrada sem `quit`** deixa uma busca com limite terminar e imprime o `bestmove` (uma infinita é parada). Por isso os scripts de teste **não mandam `quit` logo após `go`**;
  6. o relógio da busca (`Limits::start`) começa quando o `go` chega, então criar a thread conta no orçamento;
  7. toda saída passa por `out()`/`out_raw()` (mutex + flush a cada escrita). Não usar `std::cout` direto no motor.
- **MultiPV**: opção `MultiPV` (1 a 256, nome sem diferenciar maiúsculas). Para a linha k, a raiz é buscada sem os primeiros lances das linhas 1..k-1; o número de linhas é limitado aos lances legais; ao fim de cada iteração as linhas são ordenadas por pontuação e impressas como `info depth d multipv k ...`; `bestmove` = linha 1; iteração interrompida é descartada inteira. Com 1 linha a busca é idêntica à anterior (conferido pelo teste de baseline). Achar mate só encerra a busca com 1 linha.
- Relógio de tempo: monotônico (`steady_clock`).
- **Cuidado para a meta 5/hash:** `do_move` marca a casa de en passant depois de TODO avanço duplo, mesmo sem peão para capturar. Inofensivo no perft, mas ao entrar hash Zobrist/repetição só contar o en passant quando a captura for legal.

**Ferramenta Rust** (`tools/`, crate `chess-tools`)
- Juiz independente: a crate **`cozy-chess` 0.3.4 (licença MIT)**. A primeira escolha, `shakmaty`, é **GPL-3.0** e o repositório é MIT, então foi trocada. Se o usuário aceitar GPL na ferramenta, `shakmaty` é uma opção; não decidir sozinho.
- O juiz **recusa "rei sobre a própria torre"** (`e1h1`): é a notação interna de roque do Chess960, não UCI padrão. O roque válido é `e1g1`/`e1c1`.
- Saída do motor lida por thread própria + canal com prazo (`recv_timeout`): motor travado ou caído vira falha detectável. Prazo = relógio + 1 s de folga.
- **`check-analysis`** (`analysis_check.rs`): 12 cenários contra um motor, com o juiz conferindo cada PV e `bestmove`: `go infinite`+`stop` (limite 150 ms), `isready` com a busca rodando (100 ms), sem `bestmove` antes do `stop`, mate achado, `go movetime`, buscas seguidas, 100 ciclos de corrida (um quarto com `stop` colado no `go`), `quit` durante a busca, e 5 cenários de MultiPV. Aceita `--cycles N` e `--only TEXTO`.
- Cada par de jogos usa a mesma abertura aleatória (semente) com as cores trocadas.
- Encerramentos: mate, afogamento, 50 lances, tripla repetição, material insuficiente (só K×K, K+cavalo×K, K+bispo×K), limite de lances.

## Como compilar e testar
```bash
scripts/verify.sh        # tudo, ~45 s: compila, ctest, cargo test, juiz e verificador de análise (e as provas de que reprovam motores falsos)
```
Partes:
```bash
cmake -S engine -B build -G Ninja && cmake --build build           # Release por padrão
ctest --test-dir build --output-on-failure                         # perft_quick, uci_tactics, search_baseline, perft_full
(cd tools && cargo build --release && cargo test --release)
bash tools/tests/negative.sh tools/target/release/chess-tools build/chess_engine            # juiz de partidas reprova motores falsos
tools/target/release/chess-tools check-analysis --engine build/chess_engine                  # go infinite, stop, MultiPV
bash tools/tests/negative_analysis.sh tools/target/release/chess-tools build/chess_engine    # o verificador reprova motores falsos
```
Partidas (exit 0 = nenhuma falha; 1 = lance ilegal, estouro de tempo ou motor travado/caído):
```bash
tools/target/release/chess-tools play --engine1 build/chess_engine --games 100 --tc 1000+20 --seed 200 --concurrency 3
```
`--tc BASE+INC` em ms por lado. Rode no máximo ~3 partidas ao mesmo tempo em 4 núcleos, senão o tempo medido fica ruidoso.

**Teste de baseline da busca** (`engine/tests/search_baseline.sh`): com profundidade fixa a busca é determinística, então lance e nós de 6 posições estão gravados em `search_baseline.txt`. Qualquer mudança **acidental** na busca (refatoração) o reprova. Numa mudança **proposital** (meta 5), regrave com `bash engine/tests/search_baseline.sh build/chess_engine --record` e diga isso no commit.

**ThreadSanitizer** (detecta corridas entre threads; faça ao mexer em threads ou na saída):
```bash
cmake -S engine -B build-tsan -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo -DCMAKE_CXX_FLAGS="-fsanitize=thread -g" -DCMAKE_EXE_LINKER_FLAGS="-fsanitize=thread" && cmake --build build-tsan
TSAN_OPTIONS="halt_on_error=1 log_path=/tmp/tsan" tools/target/release/chess-tools check-analysis --engine build-tsan/chess_engine
ls /tmp/tsan.*    # nenhum arquivo = nenhuma corrida (a ferramenta descarta o stderr do motor, por isso o log vai para arquivo)
```

## Estrutura
```
engine/CMakeLists.txt
engine/src/{types.h, bitboard.{h,cpp}, position.{h,cpp}, movegen.{h,cpp}, perft.{h,cpp},
            eval.{h,cpp}, search.{h,cpp}, uci.{h,cpp}, main.cpp}
engine/tests/{perft.sh, perft_suite.txt, uci_tactics.sh, search_baseline.sh, search_baseline.txt}
tools/Cargo.toml, tools/src/{main.rs, game.rs, uci_engine.rs, analysis_check.rs}
tools/tests/{negative.sh, fake_illegal.sh, fake_slow.sh, fake_hang.sh, fake_crash.sh,
             negative_analysis.sh, fake_analysis.sh, fake_a_*.sh}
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

## Resultado da meta 3 (2026-12-08)
- **Busca idêntica depois da refatoração:** com MultiPV=1 o lance e o número de nós nas 6 posições do baseline são exatamente os de antes de mexer (ex.: posição inicial d7 = 2.644.798 nós).
- **`check-analysis`: 12/12 cenários** (motor real, juiz independente): `stop` respondeu em ~0,5 ms, `isready` em ~0,5 ms com a busca rodando, 100 ciclos de corrida com 1 `bestmove` legal por `go`, MultiPV com linhas distintas, legais, em ordem de pontuação e `bestmove` = linha 1.
- **O verificador reprova 7 defeitos** em motores falsos (responde antes do `stop`, ignora o `stop`, `stop` lento, PV ilegal, `bestmove` duplicado, `isready` bloqueado, MultiPV com linhas repetidas). Ao testar isso foi achada e corrigida uma **lacuna do próprio verificador**: ele parava de ler no primeiro `bestmove` e não via um segundo.
- **ThreadSanitizer: nenhuma corrida**, nem no `check-analysis` (150 ciclos) nem em 6 partidas completas. Confirmado que o TSan grava relatório neste ambiente (um programa com corrida de propósito gerou o arquivo).
- **Regressão em partidas** (300 partidas distintas, 0 ilegais, 0 estouros, 0 travadas): 300+0 semente 100: menor sobra 40,8 ms (mate 47, repetição 52, material 1); 300+0 semente 5000: 29,7 ms (mate 46, afogamento 2, repetição 51, material 1); 1000+20 semente 200: 67,8 ms (mate 55, repetição 45). **Sobre a sobra mínima em 300+0:** nesta rodada deu 40,8 e 29,7 ms, contra 49,0 e 48,1 ms na meta 2. Medido de novo no mesmo dia com o motor antigo (commit `b7bcfb2`, sem thread) e o novo: antigo 37,0 e 47,0 ms, novo 39,8 e 34,6 ms. As faixas se sobrepõem, então **a diferença não se distingue do ruído entre rodadas** (varia ~10–15 ms); não há causa identificada nem custo comprovado da thread. Se um dia estourar nesse controle extremo, meça antes de culpar algo (por exemplo, cronometrar muitos `go depth 1` no motor antigo e no novo).
- **Pontos não cobertos:** `go ponder`, `searchmoves`, `go nodes`, `go mate` e `UCI_AnalyseMode` não existem; `info` só sai ao fim de cada iteração (sem `currmove`/`nps` periódico); sem opção `Hash` (não há tabela de transposição).

## Ambiente
g++ 13.3, clang 18, CMake 3.28, Ninja, cargo/rustc 1.97, Python 3.13. **Stockfish e cutechess-cli não instalados.** Na meta 4: ver se dá para baixar ou compilar o Stockfish no container (rede pode bloquear o host; pode ser preciso liberar o host em Configurações do ambiente); só então afirmar qual versão existe. O usuário chamou de "Stockfish 19": **confirmar que existe antes de afirmar**. Não há `CLAUDE.md`.

## Próximo passo (meta 4)
Estender a ferramenta Rust (`play`) para comparar **versões entre si** e **contra o Stockfish com força limitada** (`UCI_LimitStrength`/`UCI_Elo` ou `Skill Level`, conferir o que a versão instalada aceita; o `play` hoje não manda `setoption` nem entende `--engine1-option`). Falta: opções por motor (`setoption`), PGN ou lista de lances para reprodução, placar com intervalo de confiança (e depois SPRT para a meta 5), abertura compartilhada entre cores já existe para motores diferentes, tratar Stockfish rodando com 1 thread e relógio justo. **Antes de tudo:** conseguir o binário do Stockfish (verificar rede/allowlist; `read_documentation` do ambiente, tópico `environment.network`). Consultar o advisor antes de começar. Pronto quando: roda N partidas entre duas versões do motor e N contra o Stockfish limitado, imprime placar e Elo estimado com margem de erro, sem falha de juiz. Para a meta 5, `scientific-coding` pode valer: pedir aval.
