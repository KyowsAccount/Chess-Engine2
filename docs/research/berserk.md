# Berserk (C): o que vale para o Mapinguari

Commit estudado: `3e3c96b742df1376ae9366bf83dbf2fcd057731c` (2026-12-10), GPL-3.0. Reimplementar as ideias; não copiar código. Os Elo vêm de `docs/research/dados/ganhos-medidos.tsv` e das mensagens de commit. As ressalvas estão no fim.

## Busca (Fase 2)

- **RFP e razoring**: {src/search.c:646 | if (depth <= RFP_DEPTH && !ss->skip && eval < TB_WIN_BOUND && eval >= beta &&} e {src/search.c:654 | if (depth <= RAZOR_DEPTH && eval + RAZOR_MARGIN * depth <= alpha)}. Não encontrei medição isolada.
- **Null move com verificação**: {src/search.c:668 | if (depth >= NMP_DEPTH && (ss - 1)->move != NULL_MOVE && !ss->skip && !opponentHasEasyCapture && eval >= beta &&}. A verificação está em {src/search.c:691 | Score verify = Negamax(beta - 1, beta, depth - R, 0, thread, pv, ss);} (accb7d6, 2023-11).
- **IIR**: {src/search.c:629 | if ((isPV || cutnode) && depth >= IIR_DEPTH && !hashMove)}. Entrada 7ba082b (2021-05), +6.74 ±4.67 no TSV (8 s).
- **LMR**: tabela em 1/1024 de ply {src/search.c:759 | int R = LMR[IsCap(move) || PromoPT(move) == QUEEN]} e ajuste pelo histórico {src/search.c:760 | R -= LMR_HISTORY * history / 65536;}. Histórico contínuo em d7e1f05 (2026-11), +1.94 ±1.79 (10 s).
- **ProbCut**: {src/search.c:706 | Score probBeta = beta + PROBCUT_MARGIN;}. Foi removido em d4f70b7 e voltou em db15c77 (2023-09). Medições: 4dc442f +1.45 ±1.16 e 3e3c96b +1.85 ±1.42 (60 s).
- **Singular e extensões**: {src/search.c:804 | if (depth >= SE_DEPTH && move == hashMove && ttDepth >= depth - 3 && (ttBound & BOUND_LOWER) &&}. Extensão tripla em 0e42746 (2024-02): +1.43 ±1.58 (60 s).
- **Correção de avaliação** (peões, não-peões, contínua): {src/history.c:96 | const int16_t correction = Min(CORR_MAX, Max(-CORR_MAX, CORR_UPDATE * (real - raw) * depth));}. Leitura em {src/history.h:103 | return (CORR_PAWN * pawn}. Medições: 254e724 (não-peões) +3.56 ±2.18 (60 s) e 03cebd6 (compartilhada entre threads) +4.18 ±2.21 (8 threads).
- **Aspiração**: janela de 9 a partir da profundidade 5 e crescimento de 15/64 {src/search.c:395 | delta = ASP_DELTA;} {src/search.c:438 | delta += ASP_GROWTH * delta / 64;}. Entrada 5be570c (2021-12), +1.82 ±1.20.
- **Ordenação**: lances quietos somam histórico com bits de ameaça e contínuas (ch1, ch2, ch4, ch6) {src/movepick.c:63 | current->score = ((int) HH(thread}; bônus para sair de casa ameaçada {src/movepick.c:74 | current->score += MO_THREAT_FROM;}. Não encontrei medição isolada.
- **TT**: buckets de 3 entradas {src/transposition.h:25 | #define BUCKET_SIZE 3}, entrada de 10 bytes com lance e avaliação juntos {src/transposition.h:37 | uint32_t evalAndMove;}. O Mapinguari usa 16 bytes e um slot por índice. Os commits c0646c5 (2023-10, 12 bits de avaliação + 20 de lance) e ba9b551 (2023-01, entradas de 12 bytes) mostram a evolução.

## Lazy SMP e tempo (Fase 2)

- **Voto entre threads** no fim da busca: {src/search.c:280 | voteMap[FromTo(thread->rootMoves[0].move)] += ThreadValue(thread, worstScore);}. Entrada a9a2943 (2023-12), +3.53 ±3.17 (8 threads, 5 s).
- **Helpers**: no código lido não há variação explícita de profundidade entre threads. Só a thread 0 controla o tempo {src/search.c:540 | if (LoadRlx(Threads.stop) || (!thread->idx && CheckLimits(thread)))}. Não há o que copiar aqui.
- **Tempo**: alocação {src/uci.c:235 | Limits.alloc = Min(time * TM_ALLOC_TIME, total * TM_ALLOC_TOTAL);} e parada suave pela estabilidade, pela mudança de avaliação e pela fração de nós do melhor lance {src/search.c:496 | if (elapsed > Limits.alloc * stabilityFactor * scoreChangeFactor * nodeCountFactor)}. Entrada 1476b9d (2022-10), +3.26 ±4.13 (60 s).

## Rede NNUE (Fase 3)

- Entrou em 6bd54ef (2021-10). Hoje: 16 buckets de rei {src/nn/defs.h:23 | #define N_KING_BUCKETS 16}, 512 neurônios {src/nn/defs.h:29 | #define N_HIDDEN 512} e escala de avaliação 160 {src/nn/evaluate.c:38 | #define EVAL_SCALE 160}.
- Camada de saída escolhida pelo número de peças {src/nn/evaluate.c:405 | int OutputBucket(Board* board)}, 8 buckets. Depois da transformação vêm ativação em pares e 512 → 16 → 32 → 1. A ativação dupla (cortada e ao quadrado) fica em {src/nn/evaluate.c:274 | INLINE uint8_t SquareQ(const int32_t x)}.
- Entradas de ameaça {src/nn/defs.h:26 | #define N_PIECE_THREATS 59808} entraram em 90e053b (2026-10): +7.22 ±3.35 na última medição, com 10 mil partidas. As duas anteriores do mesmo commit deram 3.27 (26,7 mil partidas) e 4.03 (32,5 mil).
- SIMD: o caminho AVX2 é {src/nn/simd.h:84 | #elif defined(__AVX2__)}. O i3-9100 tem AVX2 e não tem AVX-512, então só esse caminho importa para nós.

## Avisos sobre os números

1. **Corrigido depois desta nota:** o minerador não lia o `SPRT | 60.0+0.60s` do Berserk, não filtrava Chess960 nem poucas partidas, e por isso 4f3f13b1d9 (+93.72, teste DFRC de 896 partidas) e c5c3f2e5c2 (+94.94, 360 partidas) apareciam como ganhos enormes. O TSV regerado marca esses casos na coluna `ressalva` (`960`, `poucos_jogos`, `margem_alta`); linhas com ressalva não entram em mediana nem em prioridade. As medições citadas nesta nota foram conferidas no corpo do commit.
2. "King Buckets" (44cba74, c4b1a3a) é NNUE; o minerador antigo o marcava como `tt`. Corrigido.
3. Todos os Elo são self-play do Berserk, com 1 thread, 8 a 64 MB e 10 s ou 60 s. Não transfira o número para um motor de 2018 Elo. Para técnicas básicas o ganho pode ser maior, mas isso é hipótese e precisa ser medido.

## Recomendação

1. Fase 2, nesta ordem: aspiração, IIR, RFP e razoring, NMP com verificação, LMR com histórico. Depois ProbCut e correção de avaliação. Cada uma com SPRT próprio.
2. Não copiar agora: as dezenas de constantes SPSA (exigem infraestrutura de ajuste), as entradas de ameaça, os 16 buckets de rei e o caminho AVX-512.
3. Fase 3: começar com uma rede pequena e sem ameaças (512 → 16 → 32 → 1, 8 buckets de saída), e só AVX2.
## Veja também
[obsidian](obsidian.md) e [koivisto](koivisto.md) (rede de tamanho parecido, com 16 buckets de rei e 512 neurônios, e testes no mesmo formato do OpenBench), [stockfish](stockfish.md) (histórico de correção), [síntese](sintese.md).
