# As táticas e o Mapinguari

Lista do [artigo do chess.com](https://www.chess.com/pt-BR/article/view/taticas-de-xadrez-38-definicoes-e-exemplos), com explicações nossas. Gerado em 2026-12-24.

**Como ler.** "Acha" é jogar a sequência inteira da solução; "se defende" é não cair na tática, na posição anterior. "Antes" é o motor do commit `c7e67e4` no computador; "depois" é a versão com as mudanças de 24/12. Os dois calculam **20 mil posições por lance**, bem menos do que no nível Forte (cerca de 1 milhão), de propósito: é onde a diferença aparece. **Essa versão nova ainda não jogou o teste de partidas e não está no site.** Com poucas posições por linha, uma diferença de alguns pontos pode ser acaso.

Os links abrem o problema no Lichess (nele você joga a solução) ou a posição no tabuleiro de análise.

## Atacar duas coisas ou por uma linha

| Tática | O que é | Exemplo | Posições | Acha: antes → depois | Se defende: antes → depois |
|---|---|---|---|---|---|
| Garfo (ataque duplo) | uma peça ataca duas ao mesmo tempo, e só dá para salvar uma | [ver](https://lichess.org/training/02Jv8) | 160 | 96% → 99% | 81% → 92% |
| Forquilha (espeto) | ataca uma peça valiosa; ela foge e a que estava atrás cai | [ver](https://lichess.org/training/0FlSr) | 54 | 96% → 100% | 80% → 89% |
| Cravada | a peça não pode sair porque atrás dela há algo mais valioso | [ver](https://lichess.org/training/0FbaF) | 124 | 92% → 91% | 79% → 84% |
| Ataque de raio X | a peça de longo alcance age através de outra | [ver](https://lichess.org/training/155Xa) | 39 | 95% → 97% | 94% → 97% |
| Ataque descoberto | uma peça sai da frente e abre o ataque de outra | [ver](https://lichess.org/training/0DTq1) | 129 | 90% → 97% | 81% → 89% |
| Xeque descoberto | o mesmo, e o ataque aberto é no rei | [ver](https://lichess.org/training/00Y6y) | 118 | 91% → 97% | 77% → 86% |
| Xeque duplo | duas peças dão xeque juntas; o rei tem de andar | [ver](https://lichess.org/training/0PWJd) | 68 | 97% → 100% | 85% → 92% |
| Moinho | xeques descobertos repetidos, comendo uma peça a cada volta | [ver](https://lichess.org/training/1ezAA) | 7 | 71% → 100% | 57% → 71% |

## Tirar a defesa

| Tática | O que é | Exemplo | Posições | Acha: antes → depois | Se defende: antes → depois |
|---|---|---|---|---|---|
| Remoção do defensor | capturar ou expulsar quem protegia o alvo | [ver](https://lichess.org/training/0ape1) | 37 | 100% → 100% | 81% → 84% |
| Isca | forçar uma peça (muitas vezes o rei) para uma casa ruim | [ver](https://lichess.org/training/2U68s) | 151 | 83% → 94% | 70% → 85% |
| Desvio | tirar uma peça do posto que ela guardava | [ver](https://lichess.org/training/0p9D7) | 102 | 97% → 97% | 78% → 92% |
| Sobrecarga | uma peça com duas tarefas não dá conta das duas (conta junto com desvio e interferência) | [ver](https://lichess.org/training/0p9D7) | 128 | 98% → 98% | 78% → 91% |
| Interferência | pôr uma peça no meio da linha entre duas do adversário | [ver](https://lichess.org/training/0qKSL) | 34 | 100% → 100% | 81% → 87% |
| Sacrifício de liberação | entregar material para abrir casa ou linha | [ver](https://lichess.org/training/1MUO5) | 51 | 88% → 88% | 74% → 79% |

## Material

| Tática | O que é | Exemplo | Posições | Acha: antes → depois | Se defende: antes → depois |
|---|---|---|---|---|---|
| Peça pendurada | peça sem defesa que dá para pegar | [ver](https://lichess.org/training/05nNw) | 61 | 100% → 97% | 93% → 95% |
| Peça presa | peça sem casa segura para onde ir | [ver](https://lichess.org/training/0ETU4) | 37 | 92% → 95% | 86% → 86% |
| Sacrifício | dar material em troca de algo melhor | [ver](https://lichess.org/training/0uzZF) | 300 | 86% → 93% | 72% → 85% |
| Sacrifício de troca | dar uma torre por um bispo ou cavalo | [ver](https://lichess.org/training/019PB) | 33 | 79% → 85% | 50% → 63% |
| Sacrifício de dama | dar a dama para chegar a mate ou a mais material | [ver](https://lichess.org/training/00Oim) | 39 | 95% → 97% | 88% → 97% |
| Desesperado | a peça que já vai cair leva alguma coisa antes | [ver](https://lichess.org/training/0054a) | 33 | 91% → 88% | 90% → 84% |
| Simplificação | trocar peças para chegar a um final fácil de ganhar | [ver](https://lichess.org/training/00LH7) | 41 | 95% → 93% | 83% → 90% |
| Zwischenzug (lance intermediário) | antes da recaptura esperada, um lance mais forte | [ver](https://lichess.org/training/0KW4n) | 45 | 93% → 98% | 89% → 95% |

## Atacar o rei

| Tática | O que é | Exemplo | Posições | Acha: antes → depois | Se defende: antes → depois |
|---|---|---|---|---|---|
| Atacar f7 e f2 | o peão que só o rei protege | [ver](https://lichess.org/training/3Skqn) | 42 | 93% → 95% | 82% → 91% |
| Atacar um rei rocado | romper o abrigo do rei depois do roque | [ver](https://lichess.org/training/01AEw) | 203 | 90% → 97% | 74% → 86% |
| Rei vulnerável | aproveitar um rei exposto | [ver](https://lichess.org/training/0lRit) | 86 | 90% → 95% | 78% → 83% |
| Fileira de trás | o rei preso na primeira fileira pelos próprios peões leva mate | [ver](https://lichess.org/training/13uIW) | 61 | 100% → 100% | 87% → 93% |
| Mate em 1 | dar mate neste lance | [ver](https://lichess.org/training/0AqXs) | 117 | 100% → 100% | 94% → 97% |
| Mate em 2 | forçar mate em dois lances | [ver](https://lichess.org/training/04jaE) | 185 | 100% → 100% | 90% → 95% |
| Mate em 3 ou mais | sequência forçada mais longa | [ver](https://lichess.org/training/0306X) | 195 | 92% → 98% | 75% → 95% |
| Mate coordenado | duas ou mais peças fecham a rede | [ver](https://lichess.org/training/001wR) | 72 | 94% → 97% | 86% → 98% |
| Mate sufocado | o cavalo dá mate num rei cercado pelas próprias peças | [ver](https://lichess.org/training/02Int) | 38 | 100% → 100% | 91% → 91% |
| Mate apoiado | a dama encosta no rei, protegida por outra peça | [ver](https://lichess.org/training/000hf) | 45 | 96% → 98% | 77% → 97% |

## Finais e outras

| Tática | O que é | Exemplo | Posições | Acha: antes → depois | Se defende: antes → depois |
|---|---|---|---|---|---|
| Tática de final | as mesmas ideias com poucas peças | [ver](https://lichess.org/training/0z5OU) | 577 | 92% → 92% | 87% → 90% |
| Zugzwang | o adversário é obrigado a jogar, e todo lance piora | [ver](https://lichess.org/training/0nZiH) | 36 | 81% → 83% | 76% → 79% |
| Promoção | levar o peão até o fim | [ver](https://lichess.org/training/01Nbh) | 85 | 95% → 96% | 83% → 91% |
| Subpromoção | promover a cavalo, torre ou bispo porque a dama não serve | [ver](https://lichess.org/training/08kOh) | 32 | 94% → 97% | 77% → 92% |
| En passant | a captura especial de peão | [ver](https://lichess.org/training/066Be) | 35 | 86% → 91% | 83% → 93% |
| Afogamento | quem está perdendo fica sem lance e sem xeque: empate | [ver](https://lichess.org/analysis/6Q1/8/8/8/5q2/8/4p3/K1k5_w_-_-_0_1) | 5 | 100% → 100% | — |
| Xeque perpétuo | xeques sem fim para empatar | [ver](https://lichess.org/analysis/2k1K3/6p1/r3P3/8/8/8/Qp6/3q4_w_-_-_0_1) | 16 | 94% → 94% | — |
| Defesa | o único lance que segura a ameaça | [ver](https://lichess.org/training/1rDYd) | 80 | 79% → 74% | 82% → 81% |

## Mates básicos (rei e dama, torre ou dois bispos contra o rei)

O motor joga contra o Stockfish 19 até o fim, 20 posições de cada, 20 mil posições por lance.

| Final | Antes | Depois |
|---|---|---|
| Rei e dama | 6 de 20 | 20 de 20 |
| Rei e torre | 10 de 20 | 20 de 20 |
| Rei e dois bispos | 0 de 20 | 20 de 20 |

Antes, as falhas eram todas pela regra dos 50 lances.
