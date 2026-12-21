---
plugin: grill
version: 1.2.3
date: 2026-12-17
target: C:\Users\Gamer\Downloads\Chess-Engine2-main\engine (engine/src, engine/tests, engine/CMakeLists.txt; engine/wasm fora do escopo)
style: Paranoid Mode (Edge Case Gauntlet)
addons: Compactar e otimizar
agents: grill:recon, grill:architecture, grill:error-handling, grill:security, grill:testing, grill:edge-cases
---

# Relatório do grill:roast: motor Mapinguari (C++17, 1.818 linhas)

**Como ler.** Cada achado tem um código `F#`; o plano de correção no fim usa esses códigos. Números de linha vêm dos agentes, que leram o código e, na maioria dos casos, rodaram binários compilados em cópias fora do projeto. Dois achados eu mesmo reproduzi com o binário do projeto (marcados **VERIFICADO**). Onde dois agentes discordaram, está dito. Nenhum arquivo de `engine/` foi alterado pela revisão.

**Escala usada aqui.** CRITICAL = corrompe memória ou derruba o processo com entrada plausível. HIGH = o motor responde errado, trava a partida ou bloqueia o plano das próximas fases. MEDIUM = perda de força, falha com entrada rara ou lacuna de teste. LOW = higiene.

---

## CRITICAL

### F1. FEN aceita com mais de 256 lances legais corrompe a pilha  **VERIFICADO**
- **Evidência:** `movegen.h:10-13` declara `Move moves[256]` seguido de `count`, e `add()` não checa o limite. `position.cpp:106` só exige "um rei por cor". `search.cpp:201,265` repetem `int scores[256]`.
- **Reproduzido por mim:** `position fen kBQQQQQQ/BR5Q/Q6Q/Q6Q/Q6Q/Q6Q/Q6Q/QQQQQQQK w - - 0 1` + `go perft 1` imprimiu `Nodes: 271` e o processo terminou com código 139 (violação de acesso). Dois agentes acharam FENs próprias (257 e 271 lances); um terceiro, por busca heurística, só chegou a 253 e concluiu que não estourava. Esse resultado negativo estava errado.
- **Cenário:** qualquer editor de posição, site ou GUI que repasse um FEN livre. O `go perftkeys 2` na FEN de 257 lances ainda dá `KeyErrors: 645`, ou seja, o estouro sobrescreve o `count`.
- **Fix:** em `set_fen`, recusar mais de 16 peças por lado, mais de 8 peões por lado e mais promoções do que os peões que faltam. Defesa extra: `add()` descarta o 256º lance e, em build de depuração, `assert(count < 256)`.
- **Effort:** 2 a 3 h, com teste.
- **Confiança:** alta.

---

## HIGH

### F2. `go` sem limite válido nunca responde `bestmove`  (4 agentes concordam)
- **Evidência:** `uci.cpp:56` usa `-1` para "não informado", então relógio negativo enviado e relógio ausente são iguais. `parse_go` (`:64-81`) lê com `is >> x` sem checar falha. `is_unbounded` (`:85-88`) vira `true` sem depth, movetime nem relógio positivo. `:78` admite que `nodes`, `mate`, `searchmoves` e `ponder` não têm tratamento. `:288` e `:184` fazem `wait_for_stop`, então mesmo uma busca que terminasse sozinha espera o `stop`.
- **Reproduzido (2 agentes, independentes):** com o stdin aberto, não houve `bestmove` em 3 s para `go wtime -50 btime -50`, `go movetime 0`, `go movetime -5`, `go nodes 1000`, `go mate 3`, `go depth 0`, `go depth abc`. Também falha `go wtime 1000` quando é a vez das pretas.
- **Cenário:** relógio negativo aparece quando a GUI subtrai margem ou atrasa. `go nodes N` é comum em testes. O resultado é derrota por tempo sem uma linha de erro. É também o que vai atrapalhar o `bench` e o fastchess.
- **Fix:** `INT64_MIN` para "ausente"; relógio presente e negativo vira 0 (modo de emergência); `movetime <= 0` vira 1 ms; ler cada número com checagem e, se falhar, responder uma busca profundidade 1 com `info string`; implementar `nodes` (contador atômico checado em `check_abort`, `search.cpp:159`), `mate` e `searchmoves` (reaproveita o filtro do MultiPV, `search.cpp:141-145`).
- **Effort:** 0,5 a 1 dia (já é parte do "UCI completo" da Fase 0).
- **Confiança:** alta.

### F3. `setoption name Hash` realoca a TT sem parar a busca
- **Evidência:** `uci.cpp:316-317` chama `cmd_setoption` sem `session.stop_and_join()`, ao contrário de `position`, `ucinewgame`, `d`, `eval` e `evalfeat`, e contra a regra escrita em `uci.cpp:141-148`. O caminho vai a `tt_resize` (`uci.cpp:259`) e `table_.assign(...)` (`search.cpp:40`) enquanto a thread de busca lê `table_[key & mask_]` (`:56`).
- **Cenário:** GUI de análise que muda o Hash durante `go infinite`.
- **Reproduzido?** Não. Três agentes fizeram de 3 a 6 rodadas de estresse sem crash; é comportamento indefinido, mas a janela de falha é minúscula com libstdc++. Nenhum sanitizer disponível no MinGW.
- **Fix:** uma linha, `session.stop_and_join();` no início do ramo `setoption`.
- **Effort:** 15 min, mais teste sob TSan em Linux.
- **Confiança:** alta de que existe; média de que cause crash.

### F4. `position` inválido deixa a posição antiga e o `go` seguinte joga nela
- **Evidência:** `uci.cpp:231-234` imprime `info string erro: lance ilegal ...` e dá `return`, mantendo `pos` e `history`. `:206` descarta em silêncio subcomando desconhecido. `:223` compara exatamente com `move_to_uci`, que só gera minúsculas, então `B8C6` e `a7a8Q` são recusados. `tests/uci_tactics.sh:47-48` trata esse comportamento como correto.
- **Reproduzido (2 agentes):** `position startpos moves e2e4 e7e5 g1f3 B8C6` e depois `go depth 1` respondeu `bestmove e7e6` (lance de preto com as brancas a jogar).
- **Fix:** `pos_valid=false` quando `position` falhar; o `go` seguinte responde `info string erro` e `bestmove 0000` até chegar um `position` bom. Aceitar a letra de promoção em maiúscula (`tolower`).
- **Effort:** 2 a 3 h.
- **Confiança:** alta.

### F5. Bugs de mate, afogamento, relógio de 50 lances e mate na TT passam por todos os testes
- **Evidência (mutação):** o agente de testes plantou 9 bugs em cópias. M2 (mate na TT sem ajuste de ply, `search.cpp:95-105`), M5 (afogamento vale mate, `:262`), M6 (lance de peão não zera o relógio, `position.cpp:223`) e M7 (mate no lance 100 vira empate, `:244`) **passaram em perft, perftkeys, search_baseline e uci_tactics**. M3 e M8 (TT ignora limite e profundidade) só caíram no `search_baseline`.
- **Contraponto:** o agente de casos-limite testou o código real do M2 em 900 posições com TT limpa e aquecida e achou **0 divergências**. O código está certo hoje, só que nada o protege.
- **Por que importa:** null move, LMR e futility mexem exatamente nessas regras.
- **Fix:** quatro casos novos em `uci_tactics.sh`, já medidos nos dois sentidos: `6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 99 60` (`go depth 3`, espera `a1a8`); `4k3/8/8/8/8/8/P7/3QK3 w - - 98 90` (espera `score cp` com 3 dígitos); `7k/7p/5K1P/8/8/8/8/8 w - - 0 1` (espera lance diferente de `f6f7`); `2R5/8/1K6/8/8/8/k7/8 w - - 0 1` (`go depth 10`, espera `cp`, não `mate`). O teste do M2 precisa de oráculo independente.
- **Effort:** 3 a 4 h.
- **Confiança:** alta.

### F6. A estrutura bloqueia Lazy SMP e os modos novos de `go`
- **Evidência (arquitetura):**
  - `g_tt` é global e mutável (`search.cpp:91`); `probe` copia 16 bytes de uma vez (`:58`) e `store` grava campo a campo (`:71-77`), então duas threads leriam entradas rasgadas. `ensure()` (`:81-83`) aloca de forma preguiçosa dentro de `clear()` e `new_search()`.
  - `stop_` tem dois significados: pedido do GUI e "pare a busca" interno (`uci.cpp:178-189`, `search.cpp:161,347`). Se a thread principal ligar a flag ao terminar, o portão do `go infinite` abre e o motor responde antes do `stop`. A espera é por `sleep_for(1ms)` (`:184`).
  - `Searcher` é variável local de `search()` (`search.cpp:332`), com PV de 32 KB, e o laço de iterações está embutido (`:346`). `nodes` é por `Searcher`. `SearchResult` não traz a PV, então não dá para montar `bestmove X ponder Y`.
  - A raiz é caso especial dentro de `negamax` (`ply == 0 && is_excluded(m)`, `:276`). `search()` lê `s.pv[0][0]` (`:361`): com aspiration e fail-low na raiz esse valor fica velho.
  - `Limits` é copiada por valor para a thread (`uci.cpp:158`), então `ponderhit` não consegue mudar o orçamento.
- **Fix:** entrada de TT em duas palavras atômicas (técnica XOR de chave); `std::unique_ptr<TTEntry[]>`; TT dentro de um objeto compartilhado; duas flags (`stop_requested` e `abort`) com `condition_variable`; `struct Worker` com `Position` própria, `Frame` por ply e `iterative_deepening(Worker&, bool is_main)`; `root_search()` separado; `SearchResult` com `std::vector<Move> pv`.
- **Effort:** 2 a 3 dias, melhor feito junto com a Fase 2 (Lazy SMP), não antes.
- **Confiança:** média a alta (leitura de código; nada disso falha hoje com 1 thread).

### F7. Três scripts de teste passam sem testar nada
- **Evidência (verificado pelo agente de testes):** `search_baseline.sh:51` sem o `search_baseline.txt` termina com exit 0 ("0 diferença(s)"). `perft.sh:18` compara `group` com "quick" e um `\r` de CRLF quebra a comparação: roda 0 casos e sai com 0 (`:42-43`). `search_baseline.sh --record` com motor quebrado grava `...;;`, e o `check` seguinte compara `;` com `;` e dá OK. Hoje os arquivos estão em LF, mas não há `.gitattributes`.
- **Fix:** `group="${group%$'\r'}"` e `[[ $total -gt 0 ]] || exit 1` no `perft.sh`; no baseline, falhar se o arquivo some, está vazio ou tem número de linhas diferente do esperado, e recusar campos vazios no `--record`; criar `.gitattributes` com `*.sh text eol=lf` e `engine/tests/*.txt text eol=lf`.
- **Effort:** 1 a 2 h.
- **Confiança:** alta.

### F8. Sem CI, sem sanitizers no CMake, sem timeout nos testes
- **Evidência:** não existe `.github/`. `.gitignore` tem `build-tsan/`, sinal de uso manual, mas o `CMakeLists.txt` não tem opção de sanitizer. Os `add_test` (`:32-41`) não têm `TIMEOUT` (padrão do CTest: 25 minutos se a busca travar) nem `RUN_SERIAL`. Nenhum `assert(` em `src`. O MinGW daqui não tem ASan, UBSan nem TSan.
- **Fix:** `option(CHESS_SANITIZE ...)` no CMake; `TIMEOUT 120`; `RUN_SERIAL` no `uci_tactics`; um workflow de CI com Ubuntu e sanitizers (**exige aval: cria `.github/` no repositório**).
- **Effort:** 3 a 4 h.
- **Confiança:** alta.

---

## MEDIUM

### F9. Material insuficiente não vira empate — **corrigido em `a83c2d5` (2026-12-21)**
- **Evidência:** `eval.cpp:123-128` só soma tabelas; `search.cpp:242-245` só trata repetição e 50 lances. Medido por dois agentes: K+B vs K = +372 (+353 em outra profundidade), K+N vs K = +399, K+N+N vs K = +785. Todos são empates teóricos.
- **Impacto:** perda de força e nós gastos em finais mortos. É a regra que o prompt cita ("empate por material").
- **Fix:** devolver 0 para K vs K, KN vs K, KB vs K e bispos da mesma cor, em `negamax` (ply > 0) e no stand-pat. Muda nós: regravar o `search_baseline.txt` e declarar no commit. Testes: `8/8/8/4k3/8/8/3K4/6B1 w - - 0 1` e a versão com cavalo, esperando `score cp 0`.
- **Effort:** 3 h. **Confiança:** alta.

### F10. Profundidade 1 nunca aborta e a quiescência não tem poda
- **Evidência:** `search.cpp:348` (`can_abort = depth > 1`), `:159-164`, `:191-228` (todas as capturas e promoções, sem delta pruning), `:205` (subpromoções entram). **Reproduzido:** com `hard_us = 10 ms` e 7 damas por lado a busca levou 160 ms; na posição `2Q1q3/q3q1Q1/1QQ2q2/Q2q4/1q2k3/6QK/1qq2Q2/q4QQ1 w - - 0 1`, **4.197 ms**.
- **Fix:** deixar abortar também na profundidade 1 (já existe o plano B `root.moves[0]`, `:329`); tirar subpromoções da quiescência; delta pruning (já previsto na Fase 2).
- **Effort:** 2 h. **Confiança:** alta.

### F11. `go perft` sem limite derruba o processo e bloqueia a thread principal
- **Evidência:** `uci.cpp:75-76,266-273`; `perft.cpp:13-46` sem teto de profundidade. O agente de segurança rotulou como CRITICAL, **reclassifiquei para MEDIUM** porque só atinge um comando de depuração. **Reproduzido por mim:** `go perft 1000000` terminou sem nenhuma saída (código 127 no Git Bash; o agente leu 0xC00000FD, estouro de pilha, no PowerShell). Também: `go perft 6` ocupou 1,4 a 2,1 s sem atender `isready` nem `stop`; `go perft abc` imprime `Nodes: 1`.
- **Fix:** teto (`min(g.perft, 20)`) com erro para valor inválido; idealmente rodar na thread da `SearchSession`.
- **Effort:** 1 h. **Confiança:** alta.

### F12. Byte NUL na FEN cria "peça fantasma" e leitura fora do vetor
- **Evidência:** `position.cpp:97` usa `std::strchr(PIECE_CHARS, c)`; com `c == '\0'` o `strchr` acha o terminador e devolve a peça 15 (`type_of = 7`). O teste `c == ' '` do mesmo ponto é código morto. `search.cpp:108,174` fazem `ORDER_VALUE[type_of(...)]` com 7 posições: índice 7 sai do vetor. **Reproduzido por 3 agentes** (FEN aceita, `d` mostra a peça); a leitura fora do vetor é só leitura de código.
- **Fix:** `const char* found = c ? std::strchr(PIECE_CHARS, c) : nullptr;`.
- **Effort:** 15 min. **Confiança:** alta.

### F13. Overflow de inteiro no cálculo de tempo
- **Evidência:** `uci.cpp:108-112` (`(movetime - MOVE_OVERHEAD_MS) * 1000`, `my_time * 1000 / moves_left + inc * 750`) e `search.cpp:390` (`soft_us * 2`) com `int64_t` com sinal e entrada sem limite. **Reproduzido:** `go movetime 99999999999999999` parou na profundidade 1; `go wtime 99999999999999999 btime 99999999999999999` não respondeu em 8 s.
- **Fix:** `std::clamp` de wtime, btime, winc, binc e movetime a 10^9 ms antes das contas.
- **Effort:** 30 min. **Confiança:** alta.

### F14. Nenhum tratamento de exceção
- **Evidência:** `grep` por `try|catch|throw|noexcept` em `src` dá 0. `tt_resize` (`uci.cpp:259`) com Hash=1024 pode dar `std::bad_alloc` e `std::terminate`; `ensure()` aloca 16 MB dentro da thread de busca (`search.cpp:81-83`).
- **Fix:** `try/catch` no `setoption Hash` e em `SearchSession::run`, sempre imprimindo `bestmove` do plano B; criar a TT padrão no início de `uci_loop`.
- **Effort:** 1 h. **Confiança:** média (leitura de código, não testado).

### F15. `setoption` troca valor inválido por mínimo, sem aviso
- **Evidência:** `uci.cpp:256,259` usam `atoi`. **Medido:** `go depth 9` na posição inicial = 19.230.201 nós com Hash padrão e 26.532.920 com `Hash value 1`, `Hash value abc` ou `setoption name Hash` sem valor (+38% de nós). Opção desconhecida (`Threads`, `Clear Hash`) é ignorada sem mensagem; `Hash 1000` vira 512 MB.
- **Fix:** `std::from_chars` exigindo a string toda; erro por `info string` e manter o valor atual; ramo `else` para opção desconhecida.
- **Effort:** 1 h. **Confiança:** alta.

### F16. Repetição, 50 lances e mate só valem depois da quiescência — **corrigido em `a83c2d5` (2026-12-21)**
- **Evidência:** `if (depth <= 0) return quiescence(...)` (`search.cpp:233`) vem antes de gravar a chave (`:240`) e dos testes de repetição e 50 lances (`:242-245`). **Medido:** `K+T vs K` com `... - 100 80` dá `cp 0` em profundidade 6. A TT guarda notas que dependem do histórico (`:305`).
- **Fix:** mover as checagens para antes da linha 233 (para ply > 0). Obrigatório antes de LMR e null move.
- **Effort:** 2 h. **Confiança:** média a alta.

### F17. Quiescência em xeque e modo de emergência cego a mate
- **Evidência:** `search.cpp:195-196` faz stand-pat mesmo em xeque. **Medido:** com relógio ≤ 30 ms (profundidade 1, `uci.cpp:117`), em 2.311 posições KQ vs K a busca achou **0 de 48** mates em 1 e escolheu lance que afoga em 5 casos; com profundidade 2, 48 de 48.
- **Fix:** em xeque, gerar todos os lances (evasões) e não aceitar stand-pat; mínimo de profundidade 2 no modo de emergência.
- **Effort:** 3 h. **Confiança:** alta.

### F18. O `search_baseline` é detector de mudança regravável, não teste de força
- **Evidência:** 6 posições quietas sem mate, repetição nem 50 lances; guarda lance e nós, **não a nota** (`search_baseline.sh:23-30`). O roteiro manda regravar com `--record` a cada poda: um bug de TT ou de mate no mesmo commit vira o novo baseline. Com Lazy SMP os nós deixam de ser determinísticos. Pontos bons: build -O2 daqui reproduziu os 6 números (491392, 387528, 149274, 79937, 216274, 393400); consistência da TT com Hash 1/16/256 MB deu mesma nota e lance em 8 posições.
- **Fix:** gravar também `score`; fixar `Threads=1`; separar teste "pinned" (regravável) de teste de força (EPD WAC/STS com mínimo de acertos, fonte a conferir); virar o teste de consistência de TT em teste permanente.
- **Effort:** 4 h. **Confiança:** alta.

### F19. Testes frágeis, só em bash e sem unidade
- **Evidência:** `uci_tactics.sh:57-66` mede 300 ms de relógio de parede incluindo criar o processo (174 a 426 ms só para iniciar e dar `quit`); **falhou na primeira execução** do agente ("levou 450 ms"). `date +%s%N` e `timeout` só existem em coreutils GNU; o `timeout` do Git Bash não é confiável com .exe nativo (um caso ficou em `time 2706` sob `timeout 2`). `CMakeLists.txt:18-27` gera um executável só; não há teste C++ de `Position`, TT ou `set_fen`; o perft quick leva ~16 s para 30 casos por criar um processo por caso. Nada exige que a busca escolha en passant, roque ou subpromoção.
- **Fix:** `add_library(chess_core)` + `chess_unit_tests`; medir o `time` do `info`, não o relógio de parede; `RUN_SERIAL`; três posições de lance único (en passant, roque, `a7a8n`).
- **Effort:** 1 dia. **Confiança:** alta.

### F20. Não há ponto de encaixe para a NNUE
- **Evidência:** `evaluate(const Position&)` (`eval.h:11`, `eval.cpp:123`) é sem estado e recalcula tudo a cada chamada (`search.cpp:195,232`); `StateInfo` (`position.h:14-20`) não guarda peças alteradas; `TTEntry` (`search.cpp:23-31`) não tem campo para a avaliação; `EvalTerm`/`evalfeat` (`uci.cpp:337`) ligam a UCI aos detalhes da avaliação clássica.
- **Fix:** `DirtyPiece dp[3]` no `StateInfo`; `Accumulator acc[MAX_PLY+1]` por `Worker`; `evaluate(const Position&, const Accumulator&)`; comando `go perftacc` no modelo do `perftkeys`.
- **Effort:** 2 a 3 dias, **na Fase 3**, não agora. **Confiança:** média (projeto de futuro).

---

## LOW

- **F21. Casa de en passant na chave Zobrist após todo avanço duplo** — **corrigido em `b6cdffe` (2026-12-21)** (`position.cpp:145,234,243`). **Confirmado e medido:** `e2e4 g8f6 d2d3` e `d2d3 g8f6 e2e4` dão chaves diferentes (`2c5806015eca2829` e `fbf83818874c3d76`) para a mesma posição. Com o patch, nós caem 2 a 4% (startpos d7: 491.392 para 473.475). A repetição logo depois do avanço duplo chega um ply atrasada. Fix: gravar `ep` só com peão capaz de capturar, em `do_move` e `set_fen`; regravar o baseline. Effort 1 h.
- **F22. `bestmove` espúrio:** `position` ou `ucinewgame` durante `go infinite` sem `stop` imprime `bestmove e2e3` que a GUI pode tomar como resposta ao próximo `go` (`uci.cpp:164-167,188,319,324`). Fix: só imprimir `bestmove` em `stop`/`quit`/fim natural. Effort 1 h.
- **F23. Linha de entrada e histórico sem teto** (`uci.cpp:301,215-236`). O agente de segurança viu risco de DoS; o de erros testou uma linha de 30 MB e o motor só respondeu `FEN invalido` em 4 s, sem cair. Rebaixado para LOW. Fix: teto de tokens de lance por `position`. Effort 30 min.
- **F24. Entrada:** BOM UTF-8 antes de `uci` faz o motor nunca responder `uciok` (reproduzido, afeta quem alimenta o motor por arquivo no Windows); `halfmove` estourado vira `INT_MAX` e `++halfmove_` (`position.cpp:212`) é UB; `setoption name Clear Hash` é ignorado. Effort 1 h.
- **F25. Observabilidade:** só 2 mensagens de erro no motor inteiro; `finish()` (`uci.cpp:172-175`) deixa busca longa (limitada) rodando após o EOF; faltam `hashfull`, `seldepth`, `Move Overhead` (fixo em 30 ms, `uci.cpp:29`) e log de depuração. Effort 3 h.
- **F26. Portabilidade:** `bitboard.h:14-16` usa `__builtin_popcountll`, `__builtin_ctzll`, `__builtin_clzll`, e `CMakeLists.txt:14,16` flags GNU; MSVC não compila. Aceitável (decisão já registrada no HANDOFF). Documentar.
- **F27. Opções e comandos espalhados:** nome, faixa e padrão de `MultiPV` e `Hash` em 3 lugares (`uci.cpp:35,37,255-260,313-314`); `eval`/`evalfeat` inline com `std::string line` sombreando o `line` do `getline` (`:329-341`); `init_bitboards()` implícito (`bitboard.h:44`). Fix: tabela de opções. Effort 2 h.

---

## GOOD (resistiu ao ataque)

- **G1.** O ajuste de placar de mate na TT (`search.cpp:95-105`) está correto nos dois sentidos: 900 posições KQ vs K, TT de 1 MB limpa e aquecida, **0 divergências**; valores cabem em `int16_t`/`int8_t`.
- **G2.** `stop` colado ao `go`: 40 execuções, exatamente um `bestmove` cada. `go infinite` espera o `stop` mesmo com mate provado. `ucinewgame` durante a busca é seguro; 300 ciclos `ucinewgame` + busca deram 8.398 nós em todos, inclusive depois da volta do `epoch` de 8 bits.
- **G3.** A busca roda numa **cópia** da `Position` (`uci.cpp:154-160`): sem corrida de dados nela. Recursão da busca limitada (`MAX_PLY = 128`, profundidade ≤ 64).
- **G4.** Sempre sai um lance legal (plano B `root.moves[0]`, `search.cpp:329`); posição sem lances responde `bestmove 0000`; `position` é transacional; o lance da TT só serve para ordenar e é comparado com a lista legal (`search.cpp:266`), então uma colisão não injeta lance ilegal. MultiPV maior que os lances legais e mate no lance 100 estão corretos.
- **G5.** `set_fen` rejeitou corretamente FEN vazia, de 1 campo, com 2 reis, sem rei, peão na 8ª fileira, reis adjacentes, lado oposto em xeque e en passant na fileira errada. CRLF funciona.
- **G6.** Perft com 36 casos da CPW; `perftkeys` pegou o mutante de en passant na chave (M9); busca determinística entre builds.
- **G7.** Sem dependências externas, rede, segredos nem dados pessoais. Dependências entre módulos sem ciclos; `search` não depende de `uci`.

---

## Edge Case Risk Matrix

| # | Cenário | Probabilidade | Impacto | Risco | Componente | Arquivo |
|---|---|---|---|---|---|---|
| F1 | FEN com 257 a 271 lances legais: segfault, `count` sobrescrito | Baixa | Alta | **CRITICAL** | Movegen / FEN | `movegen.h:10-13`, `position.cpp:106` |
| F2 | `go wtime -50`, `movetime 0`, `nodes N`, `mate N`: sem `bestmove` | Média | Alta | **HIGH** | UCI / tempo | `uci.cpp:56,85-88,288` |
| F4 | `position` inválido: `go` joga para a posição antiga | Baixa | Alta | **HIGH** | UCI | `uci.cpp:231-234` |
| F3 | `setoption Hash` durante `go infinite` | Baixa | Alta | **HIGH** | UCI / TT | `uci.cpp:316-317` |
| F5 | Regressão de mate, afogamento, 50 lances ou mate na TT sem teste vermelho | Média | Alta | **HIGH** | Testes | `uci_tactics.sh` |
| F10 | Relógio de 10 ms estoura para 4,2 s com muitas damas | Baixa | Alta | MED | Busca | `search.cpp:159-164,348` |
| F9 | KB vs K = +372 cp, KNN vs K = +785 cp | Alta | Média | MED | Avaliação | `eval.cpp:123-128` |
| F13 | `wtime` ou `movetime` enorme: overflow, sem limite de tempo | Baixa | Alta | MED | Tempo | `uci.cpp:108-112` |
| F12 | NUL na FEN: peça tipo 7, `ORDER_VALUE[7]` fora do vetor | Baixa | Média | MED | FEN | `position.cpp:97`, `search.cpp:108` |
| F11 | `go perft 1000000` mata o processo; `go perft 6` bloqueia 1,4 s | Baixa | Média | MED | UCI / perft | `uci.cpp:266-273` |
| F17 | Emergência (≤ 30 ms) não vê mate em 1 (0 de 48) | Baixa | Média | MED | Busca | `uci.cpp:117`, `search.cpp:195-196` |
| F15 | `Hash value abc` vira 1 MB sem aviso (+38% de nós) | Média | Baixa | MED | UCI | `uci.cpp:256,259` |
| F21 | `ep` na chave: TT perde 2 a 4% e a repetição atrasa 1 ply | Alta | Baixa | LOW | Zobrist | `position.cpp:145,234,243` |
| F22 | `bestmove` espúrio após `position` sem `stop` | Baixa | Média | LOW | UCI | `uci.cpp:164-167,188` |
| F24 | BOM antes de `uci`: motor nunca responde | Baixa | Baixa | LOW | Entrada | `uci.cpp:304-309` |

---

## Compactar e otimizar (extra escolhido)

Evidência dos agentes de arquitetura; nenhum item muda comportamento, exceto onde dito.

| Onde | O quê | Ganho |
|---|---|---|
| `search.h:64-69` | O comentário de `search()` ("Devolve sempre um lance legal...") está colado em `quiescence_score`; mover para `search()` (`:70`). `search.h:5-6` ("Ainda NÃO tem killers...") vai ficar errado | Clareza |
| `main.cpp:2` | `#include "eval.h"` sem uso | 1 linha |
| `uci.cpp:102` e `:288` | `is_unbounded` calculado duas vezes: guardar em `Limits.infinite` | 3 linhas, e F2 usa o mesmo campo |
| `search.cpp:339-344` e `:375-385` | `struct Line` repete `SearchInfo` (`search.h:37-44`) com cópia campo a campo | ~12 linhas |
| `search.cpp:201,265` + `pick_best` (`:181-187`) | `MoveList` e `int scores[256]` em paralelo em dois lugares; um `ScoredMove`/`MovePicker` elimina isso, e `generate_captures` apaga o filtro de `:203-210` | ~25 linhas, e prepara killers/history |
| `search.cpp:47,53,81-83` | `ensure()` some se a TT nascer no construtor | 8 linhas (parte de F6) |
| `uci.cpp:35,37,255-260,313-314` | Tabela única de opções | Parte de F27 |
| `uci.cpp:184` | Espera ocupada de 1 ms: `condition_variable` | Parte de F6 |
| `uci.cpp:329-341` | `eval`/`evalfeat` inline, com `line` sombreando | Mover para função de depuração |
| `perft.cpp:13-46` | `perft` e `perft_keys` duplicam a recursão; `template <bool CheckKeys>` junta | ~15 linhas (opcional) |
| `CMakeLists.txt:32-41` | Cinco `add_test` quase iguais: `foreach` | 6 linhas, e é onde entra `TIMEOUT` (F8) |
| `search.cpp:326-329` e `:260-262` | A raiz é gerada duas vezes | Parte de F6 (`root_search`) |

---

## Resumo executivo

**Veredito.** O motor é pequeno, legível e correto no que o perft e as partidas já exercitam: geração de lances, Zobrist incremental, mate e TT passaram por tudo o que os agentes tentaram. O risco está nas bordas. A entrada que o motor não entende (FEN com excesso de peças, `go` com argumento estranho, `position` com lance mal escrito) ou vira corrupção de memória ou vira silêncio, e a rede de testes não cobre as regras que as próximas podas vão tocar (mate, afogamento, 50 lances, material insuficiente). Nada disso invalida os Elos já medidos.

**As 3 ações, se só der para fazer três:**
1. **Fechar a entrada (F1, F2, F4, F3, F12, F13, F11).** Limitar peças no `set_fen`, tornar `parse_go` robusto, marcar posição inválida e parar a busca antes do `setoption`. É o mesmo trabalho do "UCI completo" da Fase 0, custa cerca de um dia e tira todo achado CRITICAL e quatro dos cinco HIGH.
2. **Escrever os testes que faltam antes de qualquer poda (F5, F7, F9, F18).** Os quatro casos de mutação, a correção dos scripts que passam em branco e o teste de consistência de TT. Sem isso, um bug de null move ou LMR vira o próximo baseline.
3. **Preparar a estrutura só quando a Fase 2 chegar a Lazy SMP (F6, F20).** Refatorar `g_tt`, as flags de parada e o `Worker` antes é custo sem ganho; fazer junto das threads evita retrabalho.

**Confiança.**
- F1: **alta** (reproduzi o crash). F2, F4, F9, F11, F12, F13, F17: **alta** (reproduzidos por pelo menos um agente, e F2 por dois). F5: **alta** (mutação).
- F3: **média**: a corrida existe no código e quatro agentes concordam, mas ninguém provou crash. Subiria com um teste sob TSan em Linux.
- F6 e F20: **média**: são projeto para o futuro, lidos no código, não falhas de hoje.
- Limite da revisão: sanitizers (ASan, UBSan, TSan) não existem no MinGW daqui; `engine/wasm` ficou de fora, e não sei se o WebAssembly depende de `tt_clear` e `tt_resize` como estão.

**Veredito paranoico.** O pior caso é o **F1**: um FEN aceito com mais de 256 lances legais escreve fora do `MoveList` na pilha e sobrescreve o próprio `count`; confirmado, o processo morre com violação de acesso. É o único achado que corrompe memória, vem de uma entrada que editores de posição e sites geram, e com mais peças a escrita pode ir além. O caso **mais provável** de aparecer em uso real é o F2: um relógio negativo ou um `go nodes N` e o motor nunca responde, sem uma linha de erro.

---

## Fixing Plan

Cada item cita o achado de origem. Estimativas de esforço são dos agentes, arredondadas por mim. Itens marcados **[Fase 0]** entram no trabalho de "UCI completo" já pedido pelo prompt.

### Phase 1: Critical fixes (do immediately)
- **F1** FEN com excesso de peças corrompe a pilha.
  - **Fix:** limites de peças e peões em `set_fen` (`position.cpp:106`); `MoveList::add` com guarda no 256º lance e `assert` em depuração (`movegen.h:10-13`).
  - **Effort:** 2 a 3 h. **Files:** `engine/src/position.cpp`, `engine/src/movegen.h`, `engine/tests/uci_tactics.sh` (teste de regressão com a FEN de 271 lances).

### Phase 2: High-priority fixes (this sprint)
- **F2** `go` sem limite válido. **[Fase 0]** Sentinela `INT64_MIN`, relógio negativo = 0, `movetime <= 0` = 1 ms, leitura checada, `nodes`/`mate`/`searchmoves`. **Effort:** 0,5 a 1 dia. **Files:** `uci.cpp`, `search.h`, `search.cpp`.
- **F3** `setoption` sem parar a busca. `session.stop_and_join()` no ramo `setoption`. **Effort:** 15 min. **Files:** `uci.cpp:316-317`.
- **F4** `position` inválido. `pos_valid`, `bestmove 0000`, promoção em maiúscula. **Effort:** 2 a 3 h. **Files:** `uci.cpp:197-239`, `tests/uci_tactics.sh:47-48` (o teste atual protege o comportamento errado e muda).
- **F5** Casos de mate, afogamento, 50 lances e mate na TT. **Effort:** 3 a 4 h. **Files:** `tests/uci_tactics.sh`.
- **F7** Scripts que passam em branco. `.gitattributes`, contagem mínima de casos, validação do baseline. **Effort:** 1 a 2 h. **Files:** `tests/perft.sh`, `tests/search_baseline.sh`, `.gitattributes` (novo).
- **F8** CI e sanitizers. Opção `CHESS_SANITIZE`, `TIMEOUT`, `RUN_SERIAL`; o workflow de CI **exige aval do usuário**. **Effort:** 3 a 4 h. **Files:** `CMakeLists.txt`, `.github/workflows/` (novo, só com aval).
- **F6** Estrutura para Lazy SMP. **Não fazer agora**; é a Fase 2 do prompt. **Effort:** 2 a 3 dias. **Files:** `search.cpp`, `search.h`, `uci.cpp`.

### Phase 3: Medium-priority improvements (next sprint)
- **F9** Material insuficiente (**regrava o baseline**). 3 h. `search.cpp`, `eval.cpp`.
- **F10** Abortar na profundidade 1 e quiescência sem subpromoção. 2 h. `search.cpp:191-228,348`.
- **F11** Teto no `go perft`. **[Fase 0]** 1 h. `uci.cpp`, `perft.cpp`.
- **F12** NUL na FEN. **[Fase 0]** 15 min. `position.cpp:97`.
- **F13** `clamp` do tempo. **[Fase 0]** 30 min. `uci.cpp:104-115`.
- **F14** `try/catch` e TT criada no início. 1 h. `uci.cpp`, `search.cpp`.
- **F15** `from_chars` e erro para opção inválida. **[Fase 0]** 1 h. `uci.cpp:255-260`.
- **F16** Repetição e 50 lances antes da quiescência (**regrava o baseline**). 2 h. `search.cpp:233-245`.
- **F17** Quiescência em xeque e emergência com profundidade mínima 2. 3 h. `search.cpp`, `uci.cpp:117`.
- **F18** Baseline com `score`, teste de força e teste de TT. 4 h. `tests/search_baseline.*`.
- **F19** Biblioteca `chess_core` e testes de unidade. 1 dia. `CMakeLists.txt`, `tests/`.
- **F20** Ponto de encaixe NNUE. **Só na Fase 3 do prompt.** 2 a 3 dias.

### Phase 4: Low-priority cleanup (when touching these files)
- **`uci.cpp`:** F22 (`bestmove` espúrio), F23 (teto de tokens), F24 (BOM, `Clear Hash`), F25 (observabilidade, `Move Overhead`), F27 (tabela de opções), e os itens de "Compactar e otimizar" `:102/:288`, `:329-341`.
- **`position.cpp`:** F21 (en passant na chave, regrava o baseline), F24 (`halfmove`).
- **`search.cpp` e `search.h`:** itens de "Compactar e otimizar" (`Line`/`SearchInfo`, comentários, `ScoredMove`).
- **`CMakeLists.txt`:** F26 (documentar GCC), `foreach` nos testes.
- **`main.cpp`:** `#include "eval.h"` sem uso.

### Dependency graph
- **F5 antes de F9, F16 e F17:** os testes precisam existir e falhar antes de mexer nas regras (TDD).
- **F7 antes de qualquer regravação do baseline** (F9, F16, F21): senão a regravação passa em branco.
- **F2 antes do `bench` e do fastchess:** ambos mandam `go` com limites e dependem de resposta garantida.
- **F1 antes de F11 e do fuzz de FEN:** o fuzz só é útil depois que a FEN deixa de corromper memória.
- **F8 (sanitizer) antes de fechar F3:** só um TSan em Linux prova o conserto.
- **F6 depois de F2 e F3**, e **F20 depois de F6** (o `Worker` é onde mora o acumulador).
- **F9, F16, F17 e F21 mudam os nós:** cada um exige `search_baseline.sh --record` e declaração no commit; o SPRT valida a força.

### Estimated total effort
- Phase 1: 0,3 dia
- Phase 2: 2 a 3 dias (sem F6) + 2 a 3 dias do F6, que pertence à Fase 2 do prompt
- Phase 3: 3 a 4 dias (sem F20)
- Phase 4: 1 dia (oportunista)
- **Total:** cerca de 7 a 9 dias de trabalho, dos quais 2 a 3 (F6) e 2 a 3 (F20) já estão previstos nas Fases 2 e 3 do prompt.
