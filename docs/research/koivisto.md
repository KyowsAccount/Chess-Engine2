# Koivisto

Commit estudado: 6de225ad856d (2023-02-08, "illegal moves hotfix"). Licença: GPL-3.0 (`LICENSE.md`). Força: não verificado (o README não traz lista de força; CCRL não consultado). Avaliação: rede NNUE em `src_files/nn/`; a avaliação clássica não foi verificada.

## Vantagens a incorporar

| Área | Ideia | Onde no código | Elo medido | Nível | No Mapinguari? | Custo |
|---|---|---|---|---|---|---|
| busca | Janela de aspiração a partir da profundidade 6, janela inicial 10 | {src_files/search.cpp:333 \| Score window = 10;} | sem medição (c529d73) | D | não | P |
| poda | Null move com redução (depth/4+3); não roda com ameaças nem sem material não-peão | {src_files/search.cpp:651 \| Depth nmpDepthAdjustment = (depth / 4 + 3) * ONE_PLY;} e {src_files/search.cpp:645 \| has threats or the position or we don't have non-pawn material.} | sem medição (02d5867, 52ceacc) | D | não | M |
| poda | Razoring em profundidade até 3 (RAZOR_MARGIN 190 por profundidade) | {src_files/search.cpp:622 \| if (depth <= 3 && staticEval + RAZOR_MARGIN * depth < beta)} | sem medição (ec7d9b9) | D | não | P |
| poda | Futility com margem 68 por profundidade, relaxada quando melhorando | {src_files/search.cpp:634 \| beta + (depth - (isImproving && !enemyThreats)) * FUTILITY_MARGIN} | +3.08 ±3.29 [1fbce268cd] (merge PR #12) | B | não | P |
| busca | LMR por tabela 1.25 + ln(d)·ln(m)·100/LMR_DIV; reduz mais atrás de null move | {src_files/search.cpp:242 \| lmrReductions[d][m] = 1.25 + log(d) * log(m) * 100 / LMR_DIV;} e {src_files/search.cpp:180 \| increase reduction if we are behind a null move} | +3.85 ±3.08 [beba3c0b07] (lmr_tn); +5.53 ±4.15 [565f8090c7] (nmp_lmr) | B | não | M |
| busca | LMR menor para killers | {src_files/search.cpp:205 \| if (sd->isKiller(m, ply, activePlayer))} | sem medição para o commit de killer (9bd6bd5) | D | não | P |
| busca | Extensão singular com multi-cut; variante de profundidade baixa | {src_files/search.cpp:869 \| node turns out to be singular. Also standard multi-cut.} | +8.29 ±4.22 [b1483887b2] (2º teste; o 1º deu +2.77 ±2.10); introdução 62fdc98 sem medição | B | não | M |
| busca | ProbCut só com ameaças, confirmado com busca reduzida | {src_files/search.cpp:678 \| apart from only doing probcut when we have threats} | +4.46 ±3.52 [1fbf760] (ajuste; o código já existia antes) | B | não | M |
| poda | Poda SEE de quietas: -40·profundidade (capturas: -100·profundidade) | {src_files/search.cpp:846 \| (quiet ? -40 * moveDepth : -100 * moveDepth)} | +6.19 ±4.58 [3537fbea49] (ajuste; introdução 7271add sem medição) | B | não | P |
| ordenação | Histórico com bônus e penalidade | {src_files/search.cpp:1000 \| mGen->updateHistory(depth + (staticEval < alpha));} | +3.50 ±2.48 [bd26c8f60b] (ajuste) | B | não | M |
| TT | Prefetch da entrada antes do uso; avaliação guardada na TT; idade nos 8 bits altos do campo do lance | {src_files/transpositiontable.h:40 \| 32-bit move stored in the entry, using the 8 most significant bits for age} | +7.04 ±3.86 [a635eb2fc0] (prefetch); +6.14 ±3.76 [0176835b4e] (eval na TT) | B | parcial | P |
| paralelismo | Lazy SMP: threads auxiliares rodam bestMove com TD próprio e TT compartilhada | {src_files/search.cpp:299 \| this->runningThreads.emplace_back(&Search::bestMove, this, b, timeman, n);} | sem medição (7e697c8) | D | não | G |
| tempo | timeToUse = 2·inc + 2·tempo/movestogo; parada escalada por fração de nós no melhor lance e pelo score | {src_files/timemanager.cpp:123 \| timeToUse = 2 * inc + 2 * time / moves_to_go;} e {src_files/timemanager.cpp:275 \| match_time_limit.time_to_use * nodeScore / 100 * evalScore / 65 < elapsed} | +13.12 ±7.12 [690719e6c4] (v4.26, cyclic tc) | B | parcial | P |
| NNUE | Entrada: peça × casa × cor × 16 buckets de rei (INPUT_SIZE); 512 neurônios ocultos; saída 1 | {src_files/nn/defs.h:35 \| #define INPUT_SIZE     (bb::N_PIECE_TYPES * bb::N_SQUARES * 2 * 16)} e {src_files/nn/defs.h:36 \| #define HIDDEN_SIZE    (512)} | rede nova +20.02 ±6.80 [2809ac58bb] (com dados do berserk); features de ameaça +10.43 ±6.04 [7eacf5a0ef] (merge) | B | não | G |
| NNUE | Quantização: pesos int16; saída dividida por 32 e por 128 | {src_files/nn/eval.cpp:109 \| return outp / INPUT_WEIGHT_MULTIPLIER / HIDDEN_WEIGHT_MULTIPLIER;} | sem medição (148b0a7, rede SSE) | D | não | P |

Notas sobre o formato da rede (o que o código mostra):
- A rede é um blob binário sem cabeçalho de versão: `inputWeights` int16 [INPUT][HIDDEN], `inputBias` int16 [HIDDEN], `hiddenWeights` int16 [1][2·HIDDEN], `hiddenBias` int32 ({src_files/nn/weights.cpp:38 | std::memcpy(hiddenWeights, &gEvalData[memoryIndex], HIDDEN_DSIZE * OUTPUT_SIZE * sizeof(int16_t));} e {src_files/nn/weights.h:26 | extern int16_t inputWeights [INPUT_SIZE ][HIDDEN_SIZE];}).
- A saída soma as duas perspectivas, com ReLU feita só como max(x, 0), sem teto ({src_files/nn/eval.cpp:101 | avx_max_epi16(acc_act[i], reluBias)}).
- O índice usa buckets de rei ({src_files/nn/index.h:60 | + ksIndex * 64 * 6 * 2;}).
- O arquivo é embutido por INCBIN de `EVALFILE` ({src_files/nn/weights.cpp:22 | INCBIN(Eval, EVALFILE);}; caminho em {CMakeLists.txt:9 | add_definitions(-DEVALFILE=}). A pasta `networks/` do clone está vazia: a rede não está no repositório.
- O código não mostra o treinador. O commit 2809ac58bb cita "um framework de treino" compartilhado com o autor do berserk; o treinador em GPU não foi baixado.

## Desvantagens a evitar
- Estimativas de Elo no histórico, não SPRT: o commit bf40b1b791 (corpo) lista "(~20 Elo)", "(~8 Elo)", "(~7 Elo)", "(~5 Elo)". Valem Nível C no máximo. No TSV aparece só uma linha `estimativa`.
- Muitos blocos `ganho` do TSV são merges de branches; a medição é do merge, não do commit que criou a técnica.
- Várias técnicas entraram sem medição (null move, aspiração, razoring, Lazy SMP, NNUE inicial). Não preencher com o Elo de ajustes posteriores.
- Acumulador int16 com ReLU sem teto: risco de estouro não verificado.

## Licença e reuso
GPL-3.0: pode-se estudar e reimplementar a ideia com código próprio. Copiar trechos é incompatível com a licença MIT do Mapinguari.

## Estado da engine
Último commit 2023-02-08. O último commit de versão é bf40b1b791 (2023-02-04, "kick to 9.2"). Isso indica que a engine está parada há cerca de 3 anos e 10 meses em relação a 2026-12-18. Os ganhos medidos são de 2020 a 2023, contra oponentes da época. A engine não mostra técnicas de desenvolvimento recente.

## Não verificado
- Força aproximada (CCRL ou lista oficial).
- Se as features de ameaça entram na rede: não encontrei nas entradas de `nn/index.h`.
- Número de buckets de rei (16 é inferido de INPUT_SIZE).
- Diversificação entre threads do Lazy SMP: não encontrei.
- Fórmula de tempo do Mapinguari (só confirmei que existe alocação em `engine/src/uci.cpp`).
- Avaliação clássica do commit estudado.
## Veja também
[berserk](berserk.md) (o commit 2809ac58bb cita um treinador compartilhado com o autor do Berserk), [ethereal](ethereal.md), [síntese](sintese.md).
