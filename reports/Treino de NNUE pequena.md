# Só as partidas decidem a rede

**Mantenha a mistura aprovada, treine as redes de 64 e 128 neurônios com os mesmos dados e `--wdl 0.4`, valide com partidas separadas de cada fonte e decida por SPRT num livro que não gerou dados.** SPRT é um teste que joga partidas até poder dizer se a rede nova é mais forte ou não. O método de teste tem apoio em documentação e em matemática. A composição dos dados quase não tem: não encontrei medição publicada das frações por fonte, do melhor peso entre avaliação e resultado para redes desse tamanho, nem de quantas posições saturam 64 ou 128 neurônios. Três detalhes do código mudam o que você deve rodar: o `portao.py` só reprova redes piores que a avaliação clássica (não compara com a g1), o `--limit` corta pela ordem dos arquivos, e trocar o livro de teste exige mudar o formato nos scripts. Além disso, o teto de 12.000 partidas do `sprt_ideia.sh` fica abaixo do necessário para confirmar um ganho de 5 Elo (Elo é a unidade de força relativa entre jogadores).

## A mistura aprovada é uma aposta sem medição publicada

Somando o que já existe, metade dos 30 milhões vem de partidas com aberturas sorteadas.

| Fonte | A gerar | Total no treino | Fatia |
|---|---|---|---|
| Como antes (8 ou 9 lances sorteados) | 10,5 milhões | 14,9 milhões | 50% |
| UHO (aberturas desbalanceadas tiradas do Lichess) | 10 milhões | 10 milhões | 33% |
| Livro do projeto | 5 milhões | 5 milhões | 17% |
| Táticas | 0,1 milhão | 0,1 milhão | 0,3% |

O único estudo que encontrei sobre composição propõe ficar com posições quietas (sem troca ou ameaça imediata) e relata cerca de +100 Elo da rede contra uma avaliação manual. Ele foi feito em **xiangqi, o xadrez chinês**, e não mede frações por fonte nem lambda ([estudo no arXiv, 2024](https://arxiv.org/html/2412.17948v1)). O filtro de posição quieta já existe no seu gerador: ele só grava quando não há xeque, o melhor lance não é captura nem promoção e a nota fica abaixo de 3.000 centipeões (centésimos de peão); aberturas com nota acima de 300 são descartadas ([datagen.cpp](../engine/datagen/datagen.cpp)).

O ensaio do projeto mostra que as fontes diferem no equilíbrio inicial. A nota inicial mediana (em valor absoluto) e a fração acima de 150 centipeões foram **42 e 7% no livro, 47 e 12% no modo antigo, 62 e 15% em UHO e 105 e 34% nas táticas**, com 1, 0 e 6 partidas idênticas em livro, UHO e táticas ([HANDOFF](../HANDOFF.md)). Isso descreve os dados e não mede força. Mudar as frações é uma hipótese para uma rodada futura, não um ajuste para esta.

## No treino, mude só o número de neurônios

O lambda é o peso da avaliação da busca no alvo do treino; o resto vem do resultado da partida ([wiki do nnue-pytorch](https://official-stockfish.github.io/docs/nnue-pytorch-wiki/docs/nnue.html)). O seu `--wdl` é o peso do resultado, então **`--wdl 0.4` equivale a lambda 0,6** ([train.py](../tools/nnue/train.py)). A g1 foi treinada com esse valor ([registro das redes](../engine/nets/README.md)). Use-o nas duas redes. Não escolha outro pela perda de validação (o erro medido em posições fora do treino): mudar o peso muda o próprio alvo, e perdas com alvos diferentes não se comparam. Testar 0,25 ou 0,5 é uma hipótese que só partidas resolvem.

O treinador usa AdamW com taxa 0,001, divide a taxa por 10 a 60% e a 85% das épocas, usa lotes de 16.384 posições e 30 épocas, e **grava a última época**: não há parada antecipada nem escolha da melhor. Mantenha épocas, lote e semente iguais. Se a validação ainda cair na época 30, anote. O motor aceita N múltiplo de 16 até 256, então a rede de 128 não exige mudança de código ([nnue.h](../engine/src/nnue.h)).

Sobre quantidade, o que achei é um relato informal: um autor disse que sua rede 768x8 treinada com 150 milhões de posições venceu a 768x128 treinada com 40 milhões, numa tentativa em que a avaliação manual dele ainda ganhava da 768x8 ([TalkChess](https://www.talkchess.com/viewtopic.php?p=975762)). Isso não vale como curva. No seu projeto, **a g1 (64 neurônios, 10 milhões de posições) venceu a avaliação clássica por +246 ± 35 Elo** ([registro das redes](../engine/nets/README.md)), o que mostra que 10 milhões bastaram para passar a clássica, não que saturaram a rede.

Minha proposta para o critério de "falta dado": pensar em 50 milhões só se a rede de 128 vencer a de 64 em partidas e, além disso, o erro dela ainda cair de 20 para 30 milhões mais do que varia entre duas sementes de treino. Meça essa curva com o `portao.py` sobre o mesmo arquivo de validação, não com a perda que o treinador imprime: o `train.py` reajusta a escala da nota (`SCALE`, que converte centipeões em chance de vitória) em cada conjunto de treino, e o alvo muda junto; o portão ajusta o alvo na própria validação, igual para todas as redes. Para a curva, **corte cada fonte na mesma proporção** e prepare um arquivo por tamanho. O `--limit` pega as primeiras posições na ordem dos arquivos e misturaria tamanho com composição. Fixe também o número de passos (90, 45 e 30 épocas para 10, 20 e 30 milhões), para a rede com menos dados não treinar três vezes menos.

## Valide com partidas próprias e use o portão como filtro

O `--val` tira do treino só as posições idênticas às da validação. Posições vizinhas da mesma partida continuam no treino se você recortar a validação dos mesmos arquivos, e a perda fica otimista. Gere a validação em execuções próprias, como a g1 fez com a semente 101. As sementes 1 a 8 e 101 a 103 já aparecem nos arquivos do projeto, então escolha faixas novas. Os três arquivos do ensaio (livro, UHO e táticas, em `build/dados/ensaio/`) são partidas separadas e podem formar três pedaços da validação; falta um do modo antigo. Eles têm dois limites. Somam 50 mil, 50 mil e 20 mil posições, então as táticas seriam cerca de 17% desse conjunto contra 0,3% do treino: leia o resultado por fonte, ou monte o total nas proporções do treino. E saem das mesmas listas de inícios que o treino vai usar (14.681 do livro e 495 táticas), o que ainda deixa a perda dessas duas fontes otimista; a saída limpa é reservar alguns inícios só para a validação. O `--val` recebe o `.npz` preparado e o `portao.py` recebe o `.txt`. Sempre passe `--val`: sem ele, o treinador separa o fim dos dados, que será a última fonte da lista.

O portão precisa da g1 na mesma linha, porque ele reprova apenas quem perde para a clássica ([portao.py](../tools/nnue/portao.py)). Rode por fonte e no total, e compare os números à mão.

```
python tools/nnue/portao.py build/chess_engine.exe val-uho.txt engine/nets/mapinguari-g1.mnue rede64.mnue rede128.mnue
```

O `erro_no_alvo` não é um juiz neutro entre a g1 e as novas. Os rótulos saem da busca com a própria g1 embutida (a linha do HANDOFF que fala em avaliação clássica é antiga), e as redes novas são treinadas justamente para prever esse alvo. Olhe também o `erro_no_resultado`, que depende menos de quem rotulou, e trate os dois como indício. Não encontrei medição que ligue perda de validação a força em redes deste tamanho.

## Teste no 8moves_v3 e reserve partidas suficientes

Use `elo0 = 0`, `elo1 = 5` e erros de 5%. O teste acumula a LLR (razão de verossimilhança, um placar de qual hipótese as partidas favorecem) e para em ±2,94 ([guia de SPRT](https://dannyhammer.github.io/engine-testing-guide/sprt.html)). Decida em tempo real (8+0,08: 8 segundos mais 0,08 por lance), porque a velocidade faz parte da força; nós fixos servem só de diagnóstico. Você já viu isso numa mudança de busca: **+67 ± 11 Elo a nós fixos e −10 ± 14 a 8+0,08**, calculando 22% menos posições por segundo ([HANDOFF](../HANDOFF.md)).

A documentação do Fishtest, o sistema de testes do Stockfish, afirma que livros desbalanceados são melhores para testar motores, e avisa que mudanças escolhidas com um livro tendem a parecer melhores nele ([FAQ do Fishtest](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-FAQ.html)). Por analogia, uma rede que treinou com posições de UHO pode ser favorecida em UHO; ninguém mediu quanto. Trocar para o `8moves_v3.pgn` é uma precaução com um custo provável: não verifiquei o equilíbrio desse livro, e se ele for mais equilibrado, como se espera, tende a separar menos as redes. A troca pede três ajustes no [sprt_ideia.sh](../tools/medicoes/sprt_ideia.sh): o caminho do livro, `format=pgn` e o cabeçalho do resumo. O alvo `sprt` do [Makefile](../Makefile) também fixa `format=epd`. Use um nome de teste novo, porque o script retoma a configuração salva de um nome repetido sem conferir o livro.

A duração depende do ganho real. Calculei a tabela abaixo (aproximação) com a variância por par de partidas de um teste seu entre versões próximas, de 1.294 partidas com UHO e 38% de empates ([log](../tools/medicoes/logs/passo-b-sprt-v5-contra-base-tc8+0.08-c3-parte2.log)). Com o 8moves a variância será outra.

| Ganho real | Partidas até decidir, em média |
|---|---|
| +20 Elo | cerca de 2 mil |
| +10 Elo | cerca de 5 mil |
| +5 Elo | cerca de 14 a 15 mil |
| +2,5 Elo | cerca de 22 mil |
| 0 (rede igual à g1) | cerca de 14 a 15 mil |

O `sprt_ideia.sh` para em 6.000 rodadas, ou 12.000 partidas. **Chegar ao teto é ficar sem veredito, e então a g1 fica.** Se quiser um teto maior, decida antes de começar. A frase do Fishtest de que a duração depende só dos limites vale para Elo normalizado, e o seu projeto usa o modelo logístico ([matemática do Fishtest](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html)).

Rode 64 nova contra g1 (mede dados e rótulos novos, com o mesmo tamanho) e 128 nova contra g1. Se as duas passarem, jogue 128 contra 64 diretamente, porque o Elo de dois testes separados e interrompidos pelo SPRT não serve para ordená-las. Esse confronto precisa definir `EvalFile` nos dois motores, e o script hoje define só no novo. Antes de levar a 128 ao site, meça no WebAssembly (o formato do motor no navegador): a g1 ganhou +246 no motor nativo, +149 no navegador com instruções vetoriais e +58 sem elas, em condições diferentes entre si ([registro das redes](../engine/nets/README.md)). O mesmo registro avisa que partidas contra o próprio motor costumam exagerar a diferença.

## O que é evidência e o que é regra prática

| Escolha | Recomendação | Base |
|---|---|---|
| Só posições quietas | manter o filtro atual | prática comum; estudo em xiangqi |
| Frações por fonte | manter as aprovadas | hipótese; nenhuma medição encontrada |
| Lambda 0,6 (`--wdl 0.4`) | igual nas duas redes | a fórmula é documentada; o valor é regra prática |
| 30 milhões para 64 e 128 | treinar ambas e medir | sem curva publicada |
| Validação por partidas separadas | adotar, por fonte | regra prática, confirmada no código quanto ao vazamento possível |
| Perda e `portao.py` | só como filtro | relação com força não medida |
| SPRT [0, 5], erros de 5% | adotar | matemática do teste; os limites são escolha |
| Livro de teste desbalanceado | preferível em geral | documentação do Fishtest, medição do próprio projeto deles |
| Livro de teste fora do treino | usar 8moves_v3 | precaução; efeito não medido |
| Decidir em tempo real | adotar | medido no projeto para uma mudança de busca; para a rede de 128, inferência |

## Conclusão

Esta rodada responde a duas perguntas diferentes: se os dados e rótulos novos ajudam (64 nova contra g1) e se o tamanho ajuda (128 contra 64). Ela não responde se a mistura é boa, porque as duas redes compartilham a mesma. Para saber se UHO, livro ou táticas contribuem, a rodada seguinte teria de retirar uma fonte por vez, com o mesmo total de posições e o mesmo tamanho de rede.

O erro por fonte no portão será a primeira evidência local sobre onde cada rede prevê pior. Ele serve para escolher qual experimento fazer depois, e a escolha da rede continua com as partidas.
