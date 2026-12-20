# Obsidian

Commit estudado: `720614a61ed6` (último commit, 2025-09-27). Licença: GPL-3.0 (arquivo LICENSE). Força: não verificado. A única fonte encontrada é um post do TalkChess (fonte secundária): Obsidian 10.0 com 3559 Elo na CCRL 40/15, 4 CPUs, lista de 2024-02-24. Não achei a versão atual. Avaliação: só NNUE ({src/evaluate.cpp:10 | Score score = NNUE::evaluate(pos, accumulator);}).

## Vantagens a incorporar

| Área | Ideia | Onde no código | Elo medido | Nível | No Mapinguari? | Custo |
|---|---|---|---|---|---|---|
| poda | Extensão singular, multicorte, dupla e tripla extensão | {src/search.cpp:1038 \| Score singularBeta = ttScore - (depth * SBetaMargin) / 64;} | +17.46 ±13.70 [6447a9c062] (SPRT, Threads=1) | A | não | M |
| poda | Late move pruning | {src/search.cpp:1012 \| if (seenMoves >= (depth * depth + LmpBase) / (2 - improving))} | +28.25 ±16.71 [bb77ee2698] | A | não | P |
| poda | Futility em nós quietos | {src/search.cpp:1015 \| // Futility pruning. If our evaluation is far below alpha,} | +8.17 ±6.49 [3753987a07] | A | não | P |
| poda | Reverse futility (RFP) | {src/search.cpp:862 \| // Reverse futility pruning. When evaluation is far above beta, assume that at least a move} | +29.0 ±18.8 [d0b532a968] (partida de 816 jogos, sem SPRT) | A | não | P |
| poda | Razoring | {src/search.cpp:852 \| // Razoring. When evaluation is far below alpha, we could probably only catch up with a capture,} | +16.97 ±13.61 [a70bf700cf] (ajuste "More razoring"; o commit "Fixed razoring" 71111cd não tem medição) | B | não | P |
| poda | Null move pruning | {src/search.cpp:876 \| && ss->staticEval + NmpA * depth - NmpB >= beta} | +1.90 ±1.45 [ae20bdc89e] (ajuste; introdução em 91c6f3d, sem medição) | B | não | P |
| poda | ProbCut | {src/search.cpp:735 \| const Score probcutBeta = beta + ProbcutBetaMargin;} | +2.02 ±2.36 [42392f5681] (ajuste; introdução em feab9fbc54, sem medição) | B | não | M |
| redução | LMR | {src/search.cpp:1071 \| int R = lmrTable[depth][seenMoves];} | +51.5 ±27.0 [aac52979d0] (partida de 428 jogos, sem SPRT) | A | não | M |
| ordenação | Histórico de continuação | {src/movepick.cpp:94 \| + (ss - 1)->contHistory[chIndex]} | +43.66 ±20.91 [8c4143b206] | A | não | M |
| correção de avaliação | Correction history (peão e não-peão) | {src/search.cpp:379 \| eval += PawnChWeight * pawnCorrhist[ChIndex(pos.pawnKey)][pos.sideToMove] / 512;} | +5.61 ±2.99 [302ec63939] (LTC; STC +2.03 ±1.63) | A | não | M |
| busca | Janela de aspiração pelo score médio² | {src/search.cpp:1379 \| int window = AspWindowStartDelta + avgScore * avgScore / 13000;} | +1.24 ±0.99 [b6178395ee] (ajuste; o commit e9aace5 misturou aspiração e tempo) | B | não | P |
| TT | Buckets de 3 entradas | {src/tt.h:17 \| constexpr int EntriesPerBucket = 3;} | +5.58 ±5.59 [f5a1a46b0e] | A | não | M |
| TT | Huge pages (madvise, Linux) | {src/util.h:19 \| madvise(result, size, MADV_HUGEPAGE);} | +26.39 ±8.72 [0fb4cb1215] | A | não | P |
| paralelismo | Voto entre threads no fim da busca | {src/search.cpp:1505 \| votes[st->rootMoves[0].move] += (st->rootMoves[0].score - minScore + 9) * st->completeDepth;} | +3.79 ±3.60 [1ea205cdbe] (Threads=8, 4.0+0.04s) | A | não | P |
| tempo | Escala ótima do tempo (melhor lance por nós, em outro trecho) | {src/timeman.cpp:29 \| 0.88 * settings.time[us] / double(timeLeft));} | +10.33 ±6.20 [7172cb5ee8] | B | não | P |
| NNUE | Acumulador incremental; refresh ao cruzar a metade do tabuleiro | {src/nnue.cpp:49 \| if ((oldKing & 0b100) != (newKing & 0b100))} | +10.60 ±5.77 [43fc70f160] | A | não | G |
| NNUE | 768 entradas, L1 = 1536, 13 buckets de rei, 8 de saída, QA = 255 | {src/nnue.h:26 \| constexpr int L1 = 1536;} {src/nnue.h:40 \| constexpr int KingBuckets = 13;} {src/nnue.h:45 \| constexpr int NetworkQA = 255;} | +66.20 ±18.95 [4042d32cb9] (troca de rede; a introdução da NNUE não tem medição no TSV) | B | não | G |
| SIMD | Caminho AVX2 | {src/simd.h:66 \| #elif defined(__AVX2__)} | sem medição | D | não | P |

Notas da tabela: o Lazy SMP em si (commit 9f939e7, "Add unused threads option") não tem medição. Só o voto (1ea205cdbe) tem. Os valores do TSV são de testes com Threads=1, exceto o voto.

## Desvantagens a evitar

- Copiar o último bloco de Elo de uma mensagem de commit. O minerador antigo usava sempre o último bloco; hoje os 16 commits do Obsidian com mais de um teste ficam marcados `varios_testes` e fora das estatísticas. Em 62f3203202 ficou +23.34 (nodes fixos), enquanto o STC do mesmo commit deu -3.96 ±4.80 (reprovado).
- Trocar rede o tempo todo: 30 linhas de NNUE no TSV, 21 delas trocas de rede ("New net" e variações). Isso depende de um pipeline de treino contínuo, que o Mapinguari não tem.
- Acumular ajustes finos como se fossem ganhos: 48 das 154 linhas "ganho" têm IC95 cruzando zero (ex.: d6e783924a, -0.02 ±1.11).
- Esta engine não tem avaliação clássica no HEAD. Os números antigos de avaliação clássica no TSV não servem de referência para a Fase 2 do Mapinguari.

## Licença e reuso

GPL-3.0: pode estudar e reimplementar a ideia com código próprio. Não copiar trechos, funções ou constantes (a citação acima é de uma linha).

## Não verificado

- Força atual na CCRL e no Stockfish 19 `UCI_Elo`: não encontrada.
- Commit exato em que a NNUE foi introduzida: o primeiro commit com "nnue" na mensagem é 9781e8b, sem medição.
- Introdução do probcut e do razoring: não confirmei com `-S` que feab9fbc54 é o primeiro commit com o código.
- Chess Programming Wiki: não consultada, portanto nenhuma contradição foi checada.
- Atividade: 2025-07 e 2025-08 sem commits; 1 commit em 2025-09. O último teste SPRT é de 2025-06-26 (f90784d). A engine parece parada, mas com histórico de testes completo até junho de 2025.
- A regra do brief "ganho = limite inferior ≥ 0" não bate com o TSV (ver 48 linhas acima). Usei o TSV como está.
## Veja também
[berserk](berserk.md) (mesmos testes no OpenBench), [caissa](caissa.md) e [stockfish](stockfish.md) (histórico de correção e acumulador), [síntese](sintese.md).
