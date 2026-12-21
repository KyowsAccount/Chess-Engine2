# Histórico de continuação e delta pruning (lacunas das ideias 7 e 8)

Pesquisa de 2026-12-21, com o aval do usuário: Chess Programming Wiki (CPW) pelo Firecrawl (6 créditos de um teto de 50) e mensagens de commit pela API do GitHub. Níveis de evidência A a D como em [`sintese.md`](sintese.md). Nenhum código foi copiado, e nada foi compilado nem testado no Mapinguari.

## Histórico de continuação

**O que é.** Uma tabela de histórico indexada por dois lances: o que foi jogado *n* plies atrás e o candidato de agora. Com 1 ply é a resposta ao lance do adversário (*counter-move history*); com 2, a continuação do próprio lance anterior (*follow-up history*). Essas duas são as mais comuns, e o Stockfish usa até 6 (C: [CPW, History Heuristic](https://www.chessprogramming.org/History_Heuristic)).

**Como o Obsidian introduziu** (leitura do commit [8c4143b206](https://github.com/gab8192/Obsidian/commit/8c4143b206)):
- índice dos dois lances: (peça, casa de destino);
- usa os lances de 1 e de 2 plies atrás, e só quando existe lance naquele ply;
- na ordenação, soma os valores à nota do lance quieto;
- no corte, dá bônus ao melhor lance e penalidade aos outros quietos tentados, nas duas tabelas.

**Atualização.** A forma usual puxa o valor de volta na proporção do que ele já acumulou, o que o mantém dentro de um teto (linhas citadas em [`stockfish.md`](stockfish.md)).

**Tamanho (calculado).** (12 peças × 64 casas)² = 589.824 entradas: 2,25 MiB com inteiros de 4 bytes, ou 1,1 MiB com 2 bytes. Pesa no build WebAssembly.

| Commit | O que foi medido | Elo | Partidas, limites, tempo | Nível |
|---|---|---|---|---|
| Obsidian `8c4143b206` | introdução, 1 e 2 plies | +43,66 ±20,91 | 552, [0, 10], 8+0,08 | A (amostra pequena, tende a inflar) |
| [tcheran `a631fa73dc`](https://github.com/tcheran-chess/tcheran/commit/a631fa73dc) | introdução, só 1 ply | +8,88 ±5,20 | 5.362, [0, 5], 8+0,08 | A |
| [tcheran `47ba8f5891`](https://github.com/tcheran-chess/tcheran/commit/47ba8f5891) | acrescentar 4 plies | +2,16 ±1,73 | 40.426, [0, 5], 8+0,08 | B |

**Para o Mapinguari (D):** prever +10 a +45. Começar com 1 e 2 plies; mais plies só depois, cada um com o seu SPRT.

## Delta pruning

**O que é.** Na quiescência, antes de tentar uma captura, conferir se a avaliação parada, mais o valor da peça capturada, mais uma margem (em torno de 200 centipawns) alcança alpha; se não alcança, a captura é pulada. A versão ampla corta o nó inteiro, sem gerar lances, quando nem o maior ganho possível (uma dama, mais o ganho da promoção se houver peão para promover) alcança alpha (C: [CPW, Delta Pruning](https://www.chessprogramming.org/Delta_Pruning)).

**Quando desligar.** No fim de jogo tardio: senão a quiescência fica cega a material insuficiente e a trocas que levam a um final ganho ao custo de material (C, mesma página). Por prudência, também em xeque e em promoções (D).

| Commit | O que foi medido | Elo | Partidas, limites, tempo | Nível |
|---|---|---|---|---|
| [stash `e9c635b8ab`](https://github.com/mhouppin/stash-bot/commit/e9c635b8ab) | introdução | +21,95 ±11,05 | 2.996, [0, 5], 10+0,1 | A |
| [STRO4K `a3a0355d74`](https://github.com/ONE-RANDOM-HUMAN/STRO4K/commit/a3a0355d74) | introdução (motor de 4 KB) | +11,28 ±8,91 | 3.976, [0, 10], 8+0,08 | A |
| [weak-chess-engine `754c91e3e6`](https://github.com/Dragjon/weak-chess-engine/commit/754c91e3e6) | introdução (motor fraco) | +14,58 ±10,13 | 2.384, [0, 10], 8+0,08 | A |
| [STRO4K `e3a7beea50`](https://github.com/ONE-RANDOM-HUMAN/STRO4K/commit/e3a7beea50) | **remoção**, mais tarde | −0,61 ±5,70 | 8.494, [−10, 0] | B |

A última linha mostra que, naquela engine, tirar a técnica depois não custou nada mensurável. O motivo eu não apurei.

**Para o Mapinguari (D):** prever 0 a +20. Testar **depois** do SEE, num SPRT separado, para saber se ela ainda acrescenta algo.

## O que ficou sem resposta

- Histórico de **capturas** (a outra metade da ideia 8): não pesquisado.
- Introdução de killers, countermoves e histórico butterfly (ideia 2): continua sem medição.
- As medições acima são de outras engines, algumas muito diferentes da nossa. Quem decide é o SPRT no Mapinguari.
