# Ethereal

Commit estudado: `0e47e9b67f34` (2024-06-11, 1440 commits). Licença: GPL-3.0. Força: não verificado (CCRL não consultado). Avaliação: clássica até 2020; rede NNUE própria (HalfKP-like) desde 2021. Autor: Andrew Grant, que também escreveu o OpenBench.

## Vantagens a incorporar

| Área | Ideia | Onde no código | Elo medido | Nível | No Mapinguari? | Custo |
|---|---|---|---|---|---|---|
| busca | Null move pruning com R adaptativo | C1 | introdução `c2faf4e` sem medição; refinamento `94e78e35` +5.37 ±3.80 | B | não | P |
| poda | Reverse futility com "improving" | C2 | `9d0c43de` +2.92 ±2.81 (TSV) | B | não | P |
| poda | ProbCut | C3 | `744f902`: SPRT aprovado, sem número de Elo na mensagem | A (sem medição) | não | M |
| redução | IIR em cutnodes | C4 | `3071b40` +2.88 ±2.25 (TC 60+0.6s; 10+0.1s deu 4.39 ±3.07) | A | não | P |
| poda | Late move pruning | C5 | TSV: 5 ganhos, maior 6.31; commit de origem não verificado | B | não | P |
| poda | Futility com margem por LMR | C6 | `fb4fa2c` sem medição; TSV: 5 ganhos, maior 5.57 | B | não | P |
| redução | LMR com tabela logarítmica | C7 | `5b7d52b`/`a5ab808` sem medição; TSV: 18 ganhos, maior 6.53 | B | não | M |
| extensão | Singular extension pelo lance da TT | C8 | `aa36bc0` +6.23, +3.46, +12.68 (três partes em sequência; não somar) | A | não | M |
| janela | Aspiration window no root | C9 | `668844f` sem medição; `90faf96` janela dinâmica, SPRT sem número | A/B | não | P |
| ordenação | Killers e counter move no picker | C10 | `c8261e6` sem medição | B | não | M |
| ordenação | Histórico de quietos e de capturas | C11 | TSV: 27 linhas, 21 ganhos; ex. `d45da976` +4.89 ±3.50 | B | não | M |
| TT | Tabela em buckets (`TTBucket`), memória alinhada em 2 MB para huge pages | C12 | sem medição nesta nota (não verificado) | D | parcial (`engine/src/search.cpp`, epoch) | P |
| tempo | Tempo ideal e máximo com MoveOverhead | C13 | `60f4d5c5` +8.33 ±5.52; `2b02a838` +34.71 ±11.91 (margem larga, não copiar) | B | não verificado | P |
| paralelismo | Threads iguais; só a principal reporta | C14 | `f695b4f` sem medição; TSV: 6 linhas, 2 ganhos | B | não | M |
| NNUE | Rede própria HalfKP-like | commits, não código | `b9b8463` +97.00 ±3.47 (10+0.1s); TSV usa +121.51 ±5.35 (último bloco) | A | não | G |
| tuning | Texel com K ótimo e Adagrad | C15 | sem medição (ferramenta) | C (`Tuning.pdf`) | sim (`tools/avaliacao/ajustar.py`) | P |

Citações de código (uma linha cada; a coluna "Onde" aponta para elas):
- C1 {src/search.c:513 | && depth >= NullMovePruningDepth}
- C2 {src/search.c:491 | eval - BetaMargin * MAX(0, (depth - improving)) >= beta)}
- C3 {src/search.c:535 | && depth >= ProbCutDepth}
- C4 {src/search.c:567 | // Step 11. Internal Iterative Reductions. Artifically lower the depth on cutnodes}
- C5 {src/search.c:599 | && depth <= LateMovePruningDepth}
- C6 {src/search.c:611 | // Step 14A (~3 elo). Futility Pruning. If our score is far below alpha,}
- C7 {src/search.c:155 | LMRTable[depth][played] = 0.7844 + log(depth) * log(played) / 2.4696;}
- C8 {src/search.c:669 | extension = singular ? singularity(thread, ttMove, ttValue, depth, PvNode, alpha, beta, cutnode) : inCheck;}
- C9 {src/search.c:278 | int alpha  = -MATE, beta = MATE, delta = WindowSize;}
- C10 {src/movepicker.c:53 | get_refutation_moves(thread, &mp->killer1, &mp->killer2, &mp->counter);}
- C11 {src/search.c:780 | // Step 20 (~760 elo). Update History counters on a fail high for a quiet move.}
- C12 {src/transposition.c:73 | Table.buckets = aligned_alloc(2 * MB, (1ull << keySize) * sizeof(TTBucket));}
- C13 {src/timeman.c:60 | tm->ideal_usage =  1.80 * (limits->time - MoveOverhead) / (limits->mtg +  5) + limits->inc;}
- C14 {src/search.c:232 | const int mainThread  = thread->index == 0;}
- C15 {src/tuner.c:145 | K = computeOptimalK(entries);}

Notas:
- Os "(~N elo)" nos comentários do código (C6, C11) são afirmações do autor sem commit de medição vinculado. Não usar como Elo medido.
- O TSV tem 326 linhas de Ethereal, não ~480: 227 `ganho`, 80 `simplificacao`, 13 `sem_limites`, 6 `estimativa` (TSV final). Só 17 dos 227 ganhos ficaram sem ressalva, porque 272 das 326 linhas vêm de commits com mais de um teste (`varios_testes`).
- Quando um commit traz várias medições, o minerador usa a de TC mais longo (ou a última, sem TC) e marca `varios_testes`. Os Elo desta nota foram lidos nas mensagens dos commits, com o bloco indicado.

## Desvantagens a evitar

- Muitas técnicas de 2015-2016 (LMR, futility, NMP, aspiration, killers) entraram sem medição. Copiar o desenho é razoável; copiar o Elo, não.
- Testes de 10+0.1s com `Threads=1` e `Hash=8MB` (`b9b8463`, `3071b40`) medem força em TC curto e com um thread. Em 60s o ganho de IIR caiu de 4.39 para 2.88.
- Ganhos não são aditivos: as três partes da singular (`aa36bc0`) foram medidas em sequência, cada uma sobre a anterior.
- Mediana de ajustes finos não é "ganho da técnica"; a tabela usa só o commit de introdução ou o ajuste nomeado.
- NNUE: não medi quanto código `b9b8463` adicionou (não verificado).

## Licença e reuso

GPL-3.0: pode estudar e reimplementar a ideia com código próprio; não copiar trechos de `src/`.

## Não verificado

- Força (CCRL) e comparação de Elo entre engines.
- Os "~N elo" dos comentários de `src/search.c`.
- Se o Lazy SMP de Ethereal pula profundidades nos helpers (só li `src/search.c:253`).
- Fila e workers do OpenBench: o README público (lido via download) só descreve o framework para jogos fixos e SPRT, com instância pública que hospeda vários motores.
- O `Tuning.pdf` do repositório (não li).
## Veja também
[koivisto](koivisto.md) e [berserk](berserk.md) (também usam o OpenBench), [stockfish](stockfish.md) (as mesmas podas, em versão atual), [síntese](sintese.md).
