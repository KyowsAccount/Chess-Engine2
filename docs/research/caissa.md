# Caissa

Commit estudado: f5b4b272b842 (2026-11-21). Licença: MIT. Força aproximada: não verificado. Avaliação: NNUE multicamadas (pairwise CReLU), treinador CUDA próprio.

## Resumo do TSV (200 linhas de Caissa)

- 148 `ganho`, 47 `simplificacao`, 5 `estimativa` (TSV final; só 93 dos 148 ganhos ficaram sem ressalva).
- Ganhos por área: NNUE 41, histórico 13, outros 11, busca geral 8, TT 8, LMR 8, singular 8, correção de eval 7, qsearch 6, tempo 6, avaliação clássica 5, RFP 5, NMP 4, futilidade 4, paralelismo 3, SEE 2, extensões 2, IIR 2, ProbCut 2, LMP 1, ordenação 1, aspiração 1.
- Cada ganho típico fica entre 1 e 4 Elo. Não some: não são aditivos.

## Vantagens a incorporar

Hash curto entre colchetes = commit. "Sem medição" = o commit que introduziu a técnica não tem número.

- **ProbCut** (poda). Código: {src/backend/Search.cpp:1485 | if (node->depth < ProbcutStartDepth}. Elo: +4.37 ±3.32 [ac9c2e3df5]. Nível A. No Mapinguari: não. Custo M.
- **Null move com redução por profundidade e margem** (poda). Código: {src/backend/Search.cpp:1827 | NmpNullMoveDepthReduction +}. Elo: "~60 Elo" em 1+0.1, sem margem [204da1c359]. Nível A (sem SPRT). No Mapinguari: não. Custo P.
- **LMR com tabela log×log** (redução). Código: {src/backend/Search.cpp:244 | const uint32_t reduction = static_cast<uint32_t>(LmrScale * (bias + scale * Log(float(depth))}. Elo: ajuste +2.35 ±2.08 [9a11bf6142]; a introdução (2021) não tem medição. Nível B. No Mapinguari: não. Custo M.
- **Extensão singular com multicut** (extensão). Código: {src/backend/Search.cpp:2033 | node->depth >= SingularExtMinDepth &&}. Elo: ajuste +3.81 ±3.00 [fd723a2d4b]; a introdução (2021) não tem medição. Nível B. No Mapinguari: não. Custo M.
- **Reverse futility com margem que depende de melhora e ameaça** (poda). Código: {src/backend/Search.cpp:1786 | - RfpImprovingScale * (isImproving && !OppCanWinMaterial(position, node->threats))}. Elo: ajuste +3.52 ±3.31 [c44b34fc1c]. Nível B. No Mapinguari: não. Custo P.
- **Janela de aspiração** (busca). Código: {src/backend/Search.cpp:1023 | int32_t window = AspirationWindow;}. Elo: ebe60f8 mostra só placar 4673-4254-7252, sem margem; ajuste +2.22 ±2.22 [f042a6fc84]. Nível B. No Mapinguari: não. Custo P.
- **Votação entre threads para o lance da raiz** (paralelismo). Código: {src/backend/Search.cpp:517 | return int64_t(threadData->pvLines.Front().score - minScore + ThreadVoteScoreOffset)}. Elo: +4.89 ±2.83 [62618e524a]. Nível A. No Mapinguari: não (sem SMP). Custo M.
- **Finais exatos (KPK em bitbase na inicialização; avaliadores por material)**. Código: {src/backend/Endgame.cpp:580 | static bool EvaluateEndgame_KPvKP(const Position& pos, int32_t& outScore)}. Elo: sem medição isolada. Nível C. No Mapinguari: não. Custo G.
- **Cluster de 3 entradas de TT** (TT). Código: {src/backend/TranspositionTable.hpp:56 | static constexpr uint32_t NumEntriesPerCluster = 3;}. Elo: "~30 Elo" sem margem [9cf3cbdf20]; ajuste +8.98 ±4.44 [1efc879bc0]. Nível B. No Mapinguari: parcial (TT existe em engine/src/search.cpp:258). Custo P.
- **Rede com 32 buckets de rei e 60144 entradas de ameaça** (NNUE). Código: {src/backend/PackedNeuralNetwork.hpp:12 | static constexpr uint32_t NumKingBuckets = 32;} e {src/backend/PackedNeuralNetwork.hpp:15 | static constexpr uint32_t NumThreatInputs = 60144;}. Elo: commit 7d820a9 mostra LTC +20.58 ±6.13 e STC +18.21 ±4.88. Nível A. No Mapinguari: não (avaliação clássica). Custo G.
- **Pairwise com shift 9 mantendo int8 sem saturar** (NNUE). Código: {src/backend/PackedNeuralNetwork.hpp:40 | so the whole int8 weight range is usable without saturating.}. Elo: sem medição (comentário de projeto). Nível C. No Mapinguari: não. Custo M.
- **Alvo do treino = mistura de resultado e avaliação, com peso do resultado caindo com as jogadas** (treino). Código: {src/utils/CudaNetworkTrainer.cpp:572 | const float wdlLambda = lambda * expf(-(float)pos.GetMoveCount() / 120.0f);}. Resultado de tablebase substitui o alvo ({src/utils/CudaNetworkTrainer.cpp:585 | if (tbScore != Game::Score::Unknown)}). Elo: sem medição. Nível C. No Mapinguari: não. Custo M.
- **Reserva de MoveOverhead só no limite duro** (tempo). Código: {src/backend/TimeManager.cpp:49 | The hard limit must leave the communication latency on the clock}. Elo: ver desvantagens. Nível B. No Mapinguari: não verificado. Custo P.

## Desvantagens a evitar

- O TSV não é Elo geral. **Corrigido depois desta nota:** o minerador passou a marcar `varios_testes` todo commit com mais de um teste (fora do Stockfish), e essas linhas não entram em estatística. Os valores abaixo são os que o TSV tinha na versão anterior do minerador (hoje: d0fdf16653 +22.52, d8e94e1b37 +2.62, 7d820a9af7 +29.93, b6d0343152 +27.92, os três primeiros com a ressalva). A lição continua: leia o commit. d0fdf16653 registra +22.52, que é o conjunto de finais; o STC geral do commit é +7.17 ±3.01. 7d820a9af7 registra +29.93, que é teste de 10k nós fixos; LTC geral +20.58 e STC +18.21. d8e94e1b37 registra +47.77 no conjunto de finais; o geral é +2.62 STC. b6d0343152 registra +62.74 em 0.1+0.001s; o STC do commit dá +0.58 ±1.60. Em 64 commits com dois ou mais testes (análise própria), o valor do TSV bate com o maior Elo em 22 e com o primeiro em nenhum. Leia o commit antes de usar o número.
- Remoção do avaliador KBNvK (ee73607176): TSV +11.02 ±3.49; a mensagem do commit mede +95.95 só no conjunto KBNvK_dtz60. Avaliador especial não é garantia de ganho: teste.
- Treinador só com CUDA: {src/utils/cudaTrainer/README.md:3 | GPU trainer for Caissa's multilayer NNUE}. Em um i3-9100 sem GPU útil, não roda como está.
- Build: 7ed119c7b9 corrigiu pext/pdep e MulHi64 que caíam para software fora do Windows. Teste só no Windows esconde esse tipo de regressão.

## Lições de build e testes no Windows

- MSVC usa /arch:AVX2 {CMakeLists.txt:96 | set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} /arch:AVX2")}; g++ usa -mavx2 {CMakeLists.txt:98 | -mavx -mfma -mavx2}. Teste os dois compiladores.
- O makefile detecta a ISA com `echo. | $(CC) -march=native -dM -E` e `2>nul` (sintaxe de Windows). Mantenha os dois caminhos.
- Memória: Memory.cpp usa VirtualAlloc com MEM_LARGE_PAGES. Efeito no Windows: não testado.
- LTCG só na configuração Final (6a1c9a2): relink de 1.4 s contra 6.3 s. Exceções C++ desligadas no backend (9c57810).

## Licença e reuso

MIT: pode copiar com aviso de copyright. Prefira reimplementar a ideia com código próprio.

## Não verificado

- Força aproximada (CCRL) e Chess Programming Wiki não consultadas.
- Não compilei nem rodei o Caissa.
- Valores "~60 Elo" (NMP) e "~30 Elo" (TT) vêm do texto do commit, sem margem.
- Se Caissa usa Lazy SMP: não verificado (há votação entre threads, não confirmei o resto).
- "No Mapinguari?" de TimeManager: não conferido.
## Veja também
[viridithas](viridithas.md) (alvo do treino e filtro de dados), [obsidian](obsidian.md) e [stockfish](stockfish.md) (mesmas podas), [síntese](sintese.md).
