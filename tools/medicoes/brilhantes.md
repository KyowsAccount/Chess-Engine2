# Selo Brilhante: o que errava e o que foi medido (26/12/2026)

Ferramenta: `brilhantes.mjs`, com o motor do site (`build-wasm/engine.wasm`, rótulo na profundidade 12, confirmação na 16).
Juiz: Stockfish 19, 1,5 milhão de nós, um núcleo. Partidas: 80 de `build/sprt.pgn` (motor contra motor, 9 677 lances; o
arquivo é local, fora do git).

## Antes

Em 80 partidas o app deu **35** selos; o juiz confirma **11** (31%). Um selo é confirmado quando o lance perde no máximo
2 pontos de chance de vitória para o melhor do juiz e fica ao menos 10 pontos acima do melhor outro lance.

Causas vistas nos casos reprovados:

- o sacrifício empatava com um lance calmo (inclusive finais em que qualquer lance empata);
- a profundidade 12 aprovava lance que perde;
- trocar até a posição sem material de mate contava como sacrifício;
- lance fora das duas linhas da análise podia parecer muito melhor que todos.

## O que mudou (`app/src/labels.js`)

1. O lance tem de estar nas linhas da análise e ser melhor que o melhor **outro** lance (`minGap`).
2. A conta de material segue as retomadas na mesma casa até a troca acabar.
3. Trocar até ninguém poder dar mate nunca é Brilhante.
4. Uma análise 4 níveis mais funda precisa concordar.

## Escolha do corte da folga

Candidatos das 80 partidas, com a folga nas duas profundidades e o veredito do juiz ("aceitável": folga no juiz ≥ 3 pontos):

| Corte | Selos | Confirmados | Aceitáveis |
|---|---|---|---|
| 0,10 | 9 | 6 (67%) | 7 (78%) |
| 0,08 | 10 | 6 (60%) | 8 (80%) |
| 0,05 | 13 | 8 (62%) | 11 (85%) |
| **0,03** | 17 | 10 (59%) | 13 (76%) |

Ficou **0,03**: com 0,10 sumiam sacrifícios verdadeiros que este motor vê com folga pequena (a armadilha de Légal tem 3 a 5
pontos aqui e 15 no juiz). A tabela sai dos candidatos das mesmas 80 partidas em que o corte foi escolhido: a precisão em
partidas novas tende a ser um pouco pior.

## Sacrifícios verdadeiros

Problemas do Lichess com o tema sacrifício (`taticas/posicoes.tsv`, 184 lances em que a peça é tomada e não volta logo):
**antes 172 (93%), depois 168 (91%)** com o selo.

## O que continua errando

Cerca de 4 em cada 10 selos em partidas ainda não passam no critério estrito, quase sempre porque a avaliação do Mapinguari
está errada (sobretudo em finais). Com a análise por Stockfish no site, o rótulo vem dele; essa combinação não foi medida.

## Para repetir

```bash
node tools/medicoes/brilhantes.mjs problemas
MIN_GAP=0 node tools/medicoes/brilhantes.mjs partidas build/sprt.pgn 80 --juiz STOCKFISH
```
