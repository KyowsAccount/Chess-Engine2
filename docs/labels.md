# Rótulos da Fase 3: o que foi conferido

Cada linha de treino é `FEN | nota em centipeões | resultado`, do ponto de vista das brancas (ADR 0003). A nota vem de uma busca do próprio Mapinguari (`b2b38f5`) com 5.000 nós.

## Todas as posições

`datagen check` lê o arquivo inteiro e recusa linha mal formada, FEN inválida ou não canônica, posição ilegal, sem lance legal, sem material ou com nota de mate.

| Conjunto | Origem | Linhas | Recusadas | Repetidas | Correlação com o resultado |
|---|---|---|---|---|---|
| Treino (5 partes) | autojogo, sementes 1 a 5 | 10.000.226 | 0 | 267.596 | 0,679 a 0,687 |
| Validação | autojogo, semente 101 | 300.004 | 0 | 5.171 | 0,672 |
| Humanas (5 partes) | partidas do Lichess | 607.444 | 0 | 0 | 0,36 a 0,37 |

A correlação mais baixa nas humanas é esperada: o resultado de uma partida entre pessoas depende de erros que vêm depois da posição.

## Amostra contra o Stockfish 19

`tools/nnue/conferir.py`, 2.000 posições sorteadas por conjunto (semente 1), Stockfish com 100.000 nós. As unidades dos dois motores são diferentes, então cada nota vira chance de vitória com a escala que melhor prevê o resultado das partidas. Divergência é uma diferença de mais de 25 pontos percentuais. O Stockfish é GPL e roda como programa separado: nenhum código nem rede dele entra no projeto, e os rótulos dele não são usados no treino.

| Conjunto | Divergência | Lados opostos | Diferença média | Correlação de ordem | Erro no resultado: Mapinguari / Stockfish |
|---|---|---|---|---|---|
| Validação (autojogo) | 5,9% | 0,1% | 8,1 pontos | 0,925 | 0,0985 / 0,0921 |
| Humanas | 1,5% | 0,2% | 5,7 pontos | 0,868 | 0,2074 / 0,1993 |

"Lados opostos" é quando um dá mais de 65% às brancas e o outro menos de 35%. Nenhuma das 4.000 posições amostradas foi inválida.

Os piores casos são táticos: o Stockfish acha mate ou ganho de peça que 5.000 nós não alcançam. Os rótulos ficam bons o bastante para uma primeira rede, e o erro no resultado mostra quanto ainda há a ganhar com mais nós.

## Para repetir

```bash
build/datagen check arquivo.txt
python tools/nnue/conferir.py STOCKFISH arquivo.txt --amostra 2000 --nos 100000 --semente 1
```
