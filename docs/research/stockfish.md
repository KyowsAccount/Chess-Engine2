# Stockfish
Commit `84eda064146c` (2026-12-13) e nnue-pytorch `4582ecc6542b` | GPL-3.0 | força: não verificado | avaliação: NNUE com dois conjuntos de entradas, {src/nnue/nnue_architecture.h:40 | using ThreatFeatureSet = Features::FullThreats;} e {src/nnue/nnue_architecture.h:42 | using PSQFeatureSet    = Features::K32H3;}

## Vantagens a incorporar
| Área | Ideia | Onde no código | Elo medido | Nível | No Mapinguari? | Custo |
|---|---|---|---|---|---|---|
| poda | Null move: R = 7 + depth/3 | {src/search.cpp:1080 \| Depth R = 7 + depth / 3} | +2.86 ±2.51 [96b1f64ec4] | B | não | P |
| busca | LMR: tabela log, ajustada pelo histórico (statScore) | {src/search.cpp:82 \| int(2872 / 128.0 * std::log(i))} {src/search.cpp:1426 \| r -= ss->statScore * 429 / 4096;} | +3.35 ±2.70 [9cc15b3049] | B | não | M |
| poda | Futilidade do filho (RFP) e do pai | {src/search.cpp:1067 \| if (eval - futilityMargin >= beta)} {src/search.cpp:1290 \| lmrDepth < 12 && futilityValue <= alpha} | pai +3.78 ±3.27 [af050e5eed] | B | não | P |
| poda | LMP por contagem; SEE em capturas e xeques | {src/search.cpp:1240 \| moveCount >= (3 + depth * depth)} {src/search.cpp:1264 \| int margin = 173 * depth + captHist * 33 / 1024;} | SEE +1.11 ±1.18 [24b37e4586]; LMP sem medição | B | não | M |
| busca | IIR: reduz 1 sem lance da TT | {src/search.cpp:1126 \| depth >= 6 && !ttData.move} | +1.66 ±1.59 [cc992e5e4a] | B | não | P |
| busca | Aspiração centrada na média do score | {src/search.cpp:388 \| alpha = std::max(avg - delta, -VALUE_INFINITE);} | +2.32 ±2.17 [5c93616a3f] | B | não | P |
| busca | Singular e extensão negativa | {src/search.cpp:1321 \| Value singularBeta =} | +3.17 ±2.75 [37bd1e774e] | B | não | M |
| busca | Quiescência com poda por SEE | {src/search.cpp:1889 \| if (!pos.see_ge(move, -74))} | +1.54 ±1.64 [da8513f0ea] | B | parcial | M |
| ordenação | MovePicker em estágios: boas capturas por SEE antes dos quietos | {src/movepick.cpp:383 \| if (pos.see_ge(*cur, -cur->value / 18))} | o Elo é só do estágio BAD_QUIET (quietos ruins), não das boas capturas: +1.73 ±1.67 [a5a76a6370] | B | parcial | M |
| ordenação | Históricos butterfly, continuação e peão; atualização saturada | {src/history.h:74 \| val + clampedBonus - val * std::abs(clampedBonus) / D} {src/history.h:154 \| using PawnHistory} | só peão +1.95 ±1.81 [b0658f09b9] | A (peão) | não | M |
| avaliação | Correction history corrige a eval estática | {src/search.cpp:109 \| return 14120 * pcv + 9650 * micv} | introdução +1.60 ±1.54 [b4d995d0d9]; mais tabelas +8.70 ±4.70 [60351b9df9] | A | não | M |
| TT | Cluster de entradas; troca a de menor depth − 8·idade | {src/tt.cpp:299 \| tte[i].depth8 - 8 * tte[i].relative_age(generation8)} | +2.34 ±2.48 [d47aa639bd] | B | parcial | M |
| paralelismo | Lazy SMP: threads na mesma raiz, TT compartilhada, voto do melhor lance | {src/thread.cpp:352 \| votes[th->worker->rootMoves[0].pv[0]] +=} | sem medição (mensagem de [ecc5ff6693]: só não regressão); correction history compartilhada +4.91 ±3.90 [1a67ccc72e] | C | não | M |
| tempo | Tempo ótimo × queda da eval × estabilidade × esforço de nós | {src/search.cpp:632 \| fallingEval * reduction * bestMoveInstability * highBestMoveEffort;} | +2.76 ±2.37 [07a2619b62] | B | parcial | P |
| NNUE | Acumulador incremental i16, 1ª camada esparsa, buckets de saída por nº de peças | {src/nnue/nnue_accumulator.h:44 \| std::array<std::array<i16, L1>, COLOR_NB> accumulation;} {src/nnue/network.cpp:125 \| (pos.count<ALL_PIECES>() - 1) / 4;} | vs clássica +92.77 ±2.1 [84f3e86790]; esparsa +10.04 ±5.27 [38e61663d8]; buckets 8→32 +3.60 ±2.89 [5c4cef0bfe] | A | não | G |
| NNUE | Treino: perda em espaço WDL, mistura λ entre score e resultado, dados .binpack | {nnue-pytorch/model/nnue.py:72 \| pf * actual_lambda + t * (1.0 - actual_lambda)} {nnue-pytorch/config.py:19 \| Training datasets (.binpack).} | sem medição | C | não | G |

Nível B: o número é de um ajuste; a introdução de null move, LMR, futilidade, LMP, singular, aspiração, TT em clusters e SEE (2008-2013) é anterior ao TSV (2014-07) e sem medição; a do IIR não foi localizada. O +92.77 (10+0.1, 1 thread) é contra a avaliação clássica do Stockfish, não a do Mapinguari.

### Resumo do TSV (Stockfish, 1359 linhas, Elo recalculado de V/E/D)
Só linhas `ganho` **sem ressalva** (508 das 650). A mediana mede ajuste fino, não a técnica. Colunas: ganhos limpos/ganhos totais, mediana, 3 maiores (Elo [hash10]).
| Técnica | Limpos/total | Mediana | 3 maiores |
|---|---|---|---|
| nnue | 122/158 | 1.67 | +7.20 [d9fd516547], +6.02 [4488343cf6], +5.30 [def601cc15] |
| lmr | 60/78 | 1.62 | +3.35 [9cc15b3049], +3.21 [00e34a758f], +3.05 [e1f181ee64] |
| busca geral | 49/68 | 1.44 | +5.52 [61acbfc7d3], +5.08 [5c03883107], +4.62 [b0b31558a2] |
| histórico | 47/58 | 1.59 | +4.93 [4a66a7c9ca], +3.64 [3c379e55d9], +3.59 [2c86ae196d] |
| futility | 24/26 | 1.51 | +3.78 [af050e5eed], +3.77 [1a168201bd], +3.60 [fb7d3ab32e] |
| tt | 17/20 | 1.45 | +2.40 [30fdbf4328], +2.34 [d47aa639bd], +2.04 [c9af7674bc] |
| correção eval | 14/17 | 1.60 | +8.70 [60351b9df9], +2.77 [e2612f9a29], +2.27 [c83ddd9e4b] |
| avaliação clássica | 13/15 | 1.65 | +3.11 [c14b69790a], +2.65 [a2f01c07eb], +2.42 [d212e663bb] |
| singular | 13/17 | 1.66 | +3.17 [37bd1e774e], +2.35 [39da50ed23], +2.07 [a47a1c1804] |
| null move | 11/12 | 1.22 | +2.86 [96b1f64ec4], +1.59 [0571e4e390], +1.48 [356d7c5c12] |
| ordenação | 9/11 | 2.01 | +2.45 [04ce2c04d7], +2.33 [627974c99f], +2.07 [08e0f52b77] |
| quiescência | 9/10 | 1.34 | +2.67 [660da1ca7b], +1.77 [d9ec82e743], +1.48 [4f4f78f86e] |
| probcut | 8/10 | 1.37 | +1.66 [e18619d078], +1.53 [69ad4667fb], +1.38 [81c1d31084] |
| extensão | 6/8 | 1.33 | +2.02 [f2b6b5cfc9], +1.62 [741aaf8a38], +1.39 [a77a895c3b] |
Com menos de 6 linhas limpas: razoring (4, mediana 2.00), IIR (4, 1.52), aspiração (4, 1.68), SEE (3, 1.54), tempo (5, 1.30). Três valores altos da versão anterior do TSV agora têm a ressalva `margem_alta` e ficaram fora: +31.80 [1af972ef6e] (só SSE2), +30.88 [afc3e378c0] (bug do MultiPV) e +15.72 [84b1940fca] (afinação em VLTC); não são ideias de busca. Ganhos recém-aprovados no SPRT tendem a estar inflados.
## Desvantagens a evitar
- Tudo passa pelo Fishtest e por SPSA: {CONTRIBUTING.md:41 | Functional changes need to be tested on fishtest.} {src/tune.h:55 | makes the setup of a fishtest tuning}. Uma afinação de busca usou 127k + 106k partidas em VVLTC (+5.52 ±3.87 [61acbfc7d3]); [070db8b3a1] afina 623 pesos de rede com SPSA (60k partidas). As constantes valem para 180+1.8 ou mais: {src/search.cpp:88 | optimized to time controls of 180 + 1.8}.
- Margens calibradas para a escala da NNUE: {src/search.cpp:1052 | eval < alpha - 339 * depth}. Com a avaliação clássica do Mapinguari é preciso reafinar.
- Treino pesado (rede inicial: milhões de posições, mensagem de [84f3e86790]): {nnue-pytorch/docs/training.md:12 | 8 GB of GPU VRAM} e {nnue-pytorch/docs/training.md:17 | requires 800+ GB of storage}. O Mapinguari não tem GPU útil.
- Entrada gigante: {src/nnue/features/full_threats.h:43 | Dimensions = 59808;}. Começar simples: {nnue-pytorch/docs/nnue.md:266 | is very simple, fast, and good enough.}
- SIMD de outras plataformas (AVX512, NEON, RISC-V +132.43 ±14.97 [d5bbc6b67d]) não ajuda o i3-9100, que tem AVX2.

## Licença e reuso
GPL-3.0: reimplementar com código próprio; não copiar código, tabelas de parâmetros nem redes `.nnue` para o Mapinguari (MIT).

## Não verificado
- Força do Stockfish nesta versão (CCRL); origem do IIR; Elo da introdução do ProbCut e do Lazy SMP (2011 e 2015, mensagens sem Elo).
- Ganho do Lazy SMP em 4 threads; soma das técnicas (não é aditiva).
- Arquitetura e rede nova são medidas juntas (SFNNv14 a v20): o ganho só da arquitetura não se isola.
- Nada foi compilado ou executado; o artigo de Nasu (2018) não foi lido (o `nnue.md` o cobre).

## Veja também
[berserk](berserk.md), [obsidian](obsidian.md), [caissa](caissa.md) (correction history, cache de acumulador; achados por busca de texto), [bullet](https://github.com/jw1912/bullet) (treino), [síntese](sintese.md)
