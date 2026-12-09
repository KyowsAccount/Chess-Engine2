# Fase 6: protocolo do livro de partidas reais (escrito ANTES de baixar qualquer partida)

Regra desta fase, igual à da Fase 5: **o livro novo só entra se ganhar partidas** contra o livro atual. O resto da fase
(exportar PGN, setas desenhadas, setas do melhor lance) não mexe na força do motor e é verificado por testes, não por Elo.

## O que é "o livro novo"

Um livro de aberturas é uma tabela "nesta posição, jogue um destes lances". O atual tem 63 linhas escritas à mão (até 16
meios-lances, média 8). O novo acrescenta, por cima, **contagens de lances tiradas de partidas reais de jogadores fortes**:
em cada posição, quais lances foram jogados e quantas vezes. Ele não faz o motor "entender" melhor o meio-jogo: só muda
quais aberturas ele joga e com que frequência.

## Fonte e licença (registrado como li)

- **Fonte:** API de partidas do Lichess (`lichess.org/api/games/user/…`), partidas dos melhores de cada ritmo (clássico,
  rápido, blitz), pela lista do ranking do dia do download. Um pedido por vez, espera de 1 minuto depois de um 429,
  User-Agent genérico. A base mensal (`database.lichess.org`) é recusada pelo proxy deste ambiente e o Chess.com **não** é
  usado (não li os termos dele).
- **Licença:** a página da base do Lichess diz que as exportações da base estão sob **CC0**. Para a API de partidas por
  usuário **não li uma declaração própria** (as páginas de termos ficam atrás de uma verificação anti-robô, que não
  contornei). Por isso o repositório guarda só **contagens de lances por posição**: nenhum PGN, nome, id de partida ou id da FIDE.
  Os PGN brutos ficam fora do repositório.

## Filtros e construção (valores fixados agora, antes de ver os dados)

- Só partidas padrão, valendo Elo, sem robôs, com os dois jogadores com Elo do Lichess ≥ 2300 e pelo menos 12 meios-lances;
  sem repetir partida (pelo id).
- **Profundidade máxima: 12 meios-lances.** Os níveis fracos (Iniciante a Amador) também consultam o livro depois do sorteio
  de erro; sem limite, jogariam como mestres na abertura. O Elo publicado deles foi medido com 6 lances sorteados, em que o
  livro quase não aparece, e **não será remedido**: o limite de 12 é a forma de não mexer neles além do que já mexia.
- Um lance só entra se foi jogado **≥ 8 vezes** na posição e em **≥ 3%** das passagens por ela.
- **Pesos explícitos** (a contagem), não lances repetidos na lista. Na posição em que existem dados, os lances escritos à mão que
  faltam nos dados ficam com o menor peso dali; fora dos dados, o livro à mão vale como antes (todos os lances com o mesmo peso).
- O rótulo "livro" e o nome da abertura continuam vindo **só das linhas escritas à mão**.
- **Orçamento:** no máximo 150 KB a mais no arquivo do app e no máximo 500 ms a mais para montar o livro no navegador.

## O teste que decide (o único)

- Livro **à mão** contra livro **à mão + real** (o que seria entregue), mesmo nível dos dois lados: **Avançado**
  (profundidade 5, rápido), pelo adaptador de níveis, `--random-plies 0` (a abertura vem do livro), semente de sorteio
  **diferente** para cada lado, 400 partidas, `--concurrency 3`, máquina parada.
- **Entra** se o limite inferior do intervalo de 95% da diferença de Elo ficar **acima de 0** e não houver lance ilegal,
  estouro de tempo nem travada. Se o limite inferior ficar entre −25 e 0, uma rodada de confirmação de 400 partidas
  (semente de aberturas 2000). Não passando, o livro **não entra**; nesse caso o resultado e os scripts ficam registrados
  aqui como tentativa sem ganho. Trocar o critério (por exemplo, "não perde" mais "joga aberturas mais variadas") é decisão
  do usuário, não minha, e só depois do resultado.
- A rodada é **inválida** se mais de 5% das partidas forem repetidas (o juiz informa quantas são distintas).
- Há uma chance real de o ganho ser pequeno demais para aparecer em 400 partidas (a margem é de uns ±35 Elo).

## Só diagnóstico (não decide nada)

Variedade (quantas aberturas diferentes de 8 meios-lances em 200 sorteios, livro à mão contra livro novo), avaliação do
Stockfish 19 nas posições em que o livro termina (200 sorteios: média e fatia com |avaliação| > 100), tamanho e tempo de montagem.

## Os outros três itens (sem Elo)

- **PGN:** o texto exportado, lido de volta pelo leitor do app, tem de dar os mesmos lances (ida e volta), com cabeçalhos
  escapados e resultado certo (1-0, 0-1, ½-½ ou `*`). Só nos modos "jogo" e "motores".
- **Setas desenhadas:** botão direito arrasta uma seta; botão direito numa casa marca em vermelho; clique esquerdo limpa. Só
  com mouse (tela de toque não tem botão direito). Não pode quebrar nenhum teste de lance existente.
- **Setas do melhor lance (revisão):** **verde** = o melhor lance do analisador escolhido na posição antes do lance;
  **azul** = o lance jogado, quando for diferente. Ligar e desligar por um botão. (Essa leitura de "verde e azul" é minha;
  se você queria outra, é fácil trocar.)

---

# Emendas feitas ANTES da rodada decisiva (depois de pilotos de validade)

Os pilotos abaixo serviram só para ver se o teste é válido. Vi os placares deles e **não** os uso para decidir nada.

1. **Sem `Seed`.** O adaptador reinicia o sorteio a cada partida; com `Seed` fixo as partidas saem todas iguais (piloto de 60
   partidas: 2 distintas). Sem `Seed`, o sorteio do livro usa a aleatoriedade do sistema: a rodada não é reproduzível
   pela semente, mas o log guarda todas as partidas. Isso substitui o "semente diferente para cada lado".
2. **Variedade.** Avançado puro, sem `Seed`, deu 46 partidas distintas em 60 (23% repetidas, acima do limite de 5%), porque
   depois do livro a busca de profundidade fixa é determinística. Para a rodada decisiva o nível é o **Avançado do protocolo
   com `margin` 30 em 3 linhas, só no teste** (`Config={"margin":30,"multipv":3}`), igual dos dois lados. O Avançado entregue
   não tem margem. Piloto desse desenho: 100 partidas, 100 distintas. Escolhi esse desenho por manter o nível do protocolo e
   dar variedade, e não pelo placar. (Também testei o Casual puro: 100 distintas.)
3. **Relógio 20000+200.** Com 1000+20 houve estouros de tempo no adaptador (que ignora o relógio e pensa o quanto precisa).
4. **Dados.** O download foi interrompido por demora (uns 50 s por jogador). Usei os **104 de 294 jogadores** já baixados
   (ordem alfabética do nome, que não tem relação com a força), do ranking de 2026-12-09: 24 544 partidas lidas, 231 repetidas,
   8 425 fora dos filtros (Elo, variante, robô), 46 curtas, **15 842 usadas**. Resultado: 2 395 lances em 2 031 posições, 20,5 KB.
   Os primeiros lances mais comuns: e4 47%, d4 33%, Cf3 12%, c4 5%.
5. A rodada decisiva (400 partidas) é uma rodada **nova**, depois destas emendas, com o livro acima.

---

# Resultado da rodada decisiva (400 partidas) e emenda 2 (decisão do usuário), escritas ANTES de qualquer dado ou rodada nova

## Resultado

Livro à mão + real (104 jogadores, Elo ≥ 2300, 15 842 partidas) contra o livro à mão, Avançado com margem 30, 20000+200, sem `Seed`:
**+128 =136 −136, 49,0%, diferença de Elo −7 (de −35 a +21)**, 400 partidas distintas, zero lances ilegais, estouros de tempo ou travadas.
Log: `logs/livro-real-contra-escrito-400p-tc20000+200.log`. O limite inferior (−35) ficou abaixo de 0 e abaixo até da faixa de
confirmação (−25 a 0): **pelo protocolo, esse livro não entra.**

Diagnóstico (200 sorteios por livro; Stockfish 19, profundidade 12, nas posições em que o livro termina; não decide nada):

| Livro | Sequências distintas | Prefixos distintos de 8 meios-lances | Comprimento médio | Avaliação média (brancas) | Com \|avaliação\| > 100 |
|---|---|---|---|---|---|
| à mão | 32 | 32 | 7,5 | +11 cp | 2 (1%) |
| à mão + real | 161 | 146 | 9,2 | +25 cp | 4 (2%) |

O livro real joga aberturas bem mais variadas e as saídas continuam equilibradas. Isso não é ganho de força.

## Emenda 2: o que o usuário decidiu

"Baixar mais partidas e testar mais; incluir jogadores muito bons (Carlsen, Fischer) e também mais fracos; se não ficar claramente
melhor, deixar o motor como está e **guardar** o que foi achado para usar quando for bom; implementar só quando ajudar o motor."
Como vou fazer, e o que não consigo:

1. **Mais dados.** Retomo o download do ranking (pula o que já baixou) e acrescento contas de super-GMs do Lichess (Carlsen e outros
   que existirem e tiverem título GM, conferidos pela API). Limite de tempo: cerca de 90 minutos de download; uso o que estiver
   completo, como antes, e registro os números.
2. **Fischer não está ao meu alcance.** O Lichess só tem partidas jogadas nele; as partidas históricas (Fischer e outros) vivem em
   outras fontes que este ambiente não alcança, e cujas licenças eu não li. Os "jogadores muito bons" aqui são os do Lichess,
   inclusive super-GMs.
3. **Variantes por nível de Elo, sobre os mesmos dados** (sem novo download): Elo mínimo 2300 (já medido: −7), **2500** e **2700**
   dos dois lados. Com os dados maiores, a variante de 2300 se repete.
4. **Jogadores fracos.** Não há como sortear "jogadores aleatórios" no Lichess sem listar contas de pessoas comuns, e eu não
   guardo nomes. Além disso, partidas fracas trazem lances ruins de abertura, que o livro copiaria (a frequência de um lance
   não mede se ele é bom). Por isso **não** incluo partidas fracas nos livros testados. Se o usuário quiser mesmo assim, a
   variante é "Elo ≥ 1800", que também dá para fazer com os dados que já baixei se eu relaxar o filtro (preciso baixar de
   novo com outro critério de jogadores). Fica registrado como não testado.
5. **Mesmo teste e mesma regra:** 400 partidas, Avançado com margem 30, 20000+200, sem `Seed`, contra o livro à mão. Como vou
   testar várias variantes, **uma variante só entra se passar duas vezes**: limite inferior > 0 na primeira rodada **e** em
   uma rodada de confirmação com partidas novas (mesmo teste, outro sorteio). Isso evita escolher a sorte.
6. **Guardar o que foi achado, fora do motor.** Mesmo que nenhuma variante entre, o repositório guarda as **contagens de lances
   por posição** (sem nome, sem id de partida, sem PGN), em `tools/livro/dados/`, para refazer livros com outros limites sem
   baixar tudo de novo, e os scripts de download e de montagem. O app entregue não usa o livro real enquanto nenhuma variante passar.
7. **Aviso sobre o poder do teste.** Com 400 partidas a margem é de uns ±28 Elo. Um livro que ajude 10 a 20 Elo, o que seria
   um bom resultado para o motor, **não aparece** nessa medida. Um resultado "sem ganho" quer dizer "não achamos ganho
   acima de uns 30 Elo", não "não ajuda".
8. As partidas dos *broadcasts* oficiais do Lichess (torneios de mesa) têm licença CC BY-SA 4.0 (a base do Lichess diz isso),
   diferente da CC0 do resto. **Não uso broadcasts** nesta fase, para não misturar licenças.

## Resultados das variantes por Elo (104 jogadores) e a regra da confirmação (escrita ANTES da rodada de confirmação)

| Variante (dados dos 104 jogadores) | Partidas usadas | Lances no livro | Resultado (400 partidas) | Diferença de Elo (95%) |
|---|---|---|---|---|
| Elo ≥ 2300 (decisiva) | 15 842 | 2 395 | +128 =136 −136 | −7 (−35 a +21) |
| Elo ≥ 2500 | 9 907 | 1 606 | +126 =149 −125 | +1 (−26 a +28) |
| Elo ≥ 2700 | 3 918 | 701 | +146 =132 −122 | +21 (−7 a +49) |

Logs: `logs/livro-real-contra-escrito-…`, `logs/livro-elo2500-…`, `logs/livro-elo2700-…`. Todas com 400 partidas distintas e zero falhas.
Só o Elo ≥ 2700 ficou na faixa de confirmação do protocolo (limite inferior entre −25 e 0).

**Regra da confirmação, fixada agora:** mais 400 partidas novas, mesmo teste, mesmo livro (`logs/…-confirmacao-…`). A variante só entra se,
somadas as duas rodadas (800 partidas, intervalo calculado pela mesma fórmula da ferramenta, que conferi reproduzindo os três intervalos
acima), o **limite inferior ficar acima de 0** e a **rodada de confirmação sozinha** tiver diferença de Elo positiva. Caso contrário, não entra.

## Confirmação do Elo ≥ 2700 (104 jogadores): não entra

Confirmação (400 partidas novas): +129 =137 −134, **−4 (de −32 a +23)**. Somadas as duas rodadas (800 partidas): +275 =269 −256, **+8 (de −11 a +28)**.
Pela regra fixada antes, a variante **não entra** (confirmação negativa e limite inferior das 800 abaixo de 0). O +21 da primeira rodada era
variação do acaso. Log: `logs/livro-elo2700-confirmacao-contra-escrito-400p-tc20000+200.log`.

## Emenda 3: dados completos (registrada ANTES das rodadas)

O download terminou: **70 978 partidas em 301 arquivos** (294 jogadores do ranking de 2026-12-09 mais 7 contas de super-GMs com título GM,
escolhidas pela API; as contas não ficam no repositório). Com os mesmos filtros e limites do protocolo (profundidade 12, ≥ 8 jogadas e ≥ 3%),
três livros novos, um por Elo mínimo dos dois jogadores:

| Elo mínimo | Partidas usadas | Lances no livro | Posições | Tamanho |
|---|---|---|---|---|
| 2300 | 44 679 | 5 650 | 4 522 | 47,8 KB |
| 2500 | 27 572 | 3 963 | 3 262 | 33,6 KB |
| 2700 | 10 755 | 1 735 | 1 491 | 15,0 KB |

Cada um roda **uma rodada de 400 partidas, o mesmo teste**, contra o livro à mão. A regra é a da confirmação acima, para todos:
limite inferior > 0 na primeira rodada ou na faixa de −25 a 0 leva a **uma** rodada de confirmação, e só entra se o limite inferior das duas
rodadas somadas ficar acima de 0 e a confirmação sozinha for positiva. Com seis variantes testadas no total (as três de 104 jogadores e estas
três), a chance de uma passar só por sorte não é pequena; é por isso que a confirmação é obrigatória. Orçamento de tamanho: só 150 KB a mais no app.

## Resultado final do livro: nenhuma variante entra

Dados completos (301 arquivos, 70 978 partidas), mesmo teste de 400 partidas por rodada, contra o livro à mão, regra da emenda 3.
Todas as rodadas: 400 partidas distintas, zero lances ilegais, estouros de tempo ou travadas.

| Elo mínimo | Lances no livro | Rodada 1 | Confirmação | Somadas (800 partidas) | Entra? |
|---|---|---|---|---|---|
| 2300 | 5 650 | +8 (−19 a +35) | +2 (−26 a +29) | **+5 (−14 a +24)** | não |
| 2500 | 3 963 | +14 (−12 a +40) | +14 (−14 a +42) | **+14 (−5 a +33)** | não |
| 2700 | 1 735 | +12 (−16 a +40) | +17 (−10 a +45) | **+15 (−5 a +34)** | não |

Logs: `logs/livro-completo-elo{2300,2500,2700}-contra-escrito-…` e `…-confirmacao-…`. Dos seis livros testados nesta tabela e nas anteriores (três com 104 jogadores e três
com os dados completos), **nenhum** passou na regra; o sétimo (torneios abertos, emenda 4, logo abaixo) também não. Os dois de Elo mais alto, com os dados completos, apontam para um ganho pequeno, de uns
**+15 Elo**, mas o intervalo de 95% ainda inclui o zero (limite inferior −5), então a medida não o estabelece. Esses dois são os melhores de seis variantes
testadas, então **o número tende a estar inflado pela escolha**.

**O que isso quer dizer, sem exagero:** não achamos ganho acima de uns 30 Elo; um ganho real de 10 a 15 Elo não aparece com 800 partidas (margem de
±20). Para decidir se esses +15 existem seriam necessárias cerca de 3 000 partidas novas por livro, uns 100 minutos de máquina, com a hipótese
já escolhida de antemão (o livro de Elo ≥ 2700, o menor, 15 KB). Não fiz isso: por decisão do usuário, só entra no motor o que ganhar de forma clara.

**O que ficou no repositório:**
- `tools/livro/baixar.sh` e `tools/livro/construir.cjs`: baixam as partidas (só pela API do Lichess, uma por vez) e montam o livro. Os PGN brutos **não** ficam
  no repositório (têm nomes e ids da FIDE), nem a lista de jogadores.
- `tools/livro/dados/contagens-elo{2300,2500,2700}.js.gz` (134 KB no total): lances e contagens por posição, até 12 meios-lances, com limites
  permissivos (≥ 2 jogadas), sem nomes, ids de partida nem PGN. Servem para refazer livros com outros limites sem baixar tudo de novo.
- Os logs das rodadas. O app entregue **não usa** o livro real: o código de integração (pesos no sorteio, montagem da árvore no worker, a opção
  `Book` do adaptador de níveis) foi retirado do app; ele está em `tools/livro/integracao.patch` (e, enquanto a branch existir, até o commit `377fae8`), e `tools/livro/LEIAME.md` diz como religá-lo.

**O que não foi feito:** partidas de Fischer (fora do alcance deste ambiente e das licenças que li); partidas de jogadores fracos (decisão explicada na
emenda 2, item 4); partidas de *broadcasts* (licença CC BY-SA); o teste em nível por tempo (Forte e Máximo), onde o livro poderia pesar mais; mais de
800 partidas por variante.

---

# Emenda 4: jogadores de todos os níveis ("bons e ruins"), registrada ANTES de baixar

**Correção.** Na emenda 2 (item 4) escrevi que não havia como sortear "jogadores aleatórios" sem listar contas de pessoas comuns. Estava errado:
a API de torneios do Lichess (`/api/tournament/{id}/games`) devolve as partidas de uma arena aberta, com jogadores de todos os níveis, sem eu escolher
ninguém (teste: uma arena de bullet trouxe 1 186 partidas, Elo de 776 a 2 567, mediana 1 912). Como o usuário pediu esse teste, faço.

**Variante única, "torneios abertos":** partidas de até 20 arenas finalizadas (a lista que a API dá), padrão, valendo Elo, ritmos bullet, blitz e rapid
(sem ultrabullet), os dois jogadores com Elo ≥ 1200 (corta contas novas e lixo), sem robôs, mesmos limites (12 meios-lances, ≥ 8 jogadas, ≥ 3%).
**Mesmo teste** (400 partidas, Avançado com margem 30, 20000+200, sem `Seed`, contra o livro à mão) e **mesma regra** (confirmação na faixa de −25 a 0;
só entra com o limite inferior das 800 acima de 0 e a confirmação positiva). É uma variante só, para não aumentar mais o número de testes (sete no total).
Meu palpite, registrado antes: não vai ganhar dos livros de jogadores fortes, porque os lances mais jogados por jogadores comuns incluem aberturas fracas
(a frequência não mede se o lance é bom). Se der diferente, vale como resultado.
Os PGN e os nomes ficam fora do repositório; as contagens vão para `tools/livro/dados/`.

## Resultado da emenda 4: torneios abertos (jogadores de todos os níveis): não entra

12 arenas (a lista que a API deu, dentro do "até 20" registrado): 8 305 partidas, 7 445 usadas (Elo ≥ 1200 dos dois), livro de 721 lances em 656 posições (6,4 KB);
primeiros lances: e4 54%, d4 24%, Cf3 5%, c4 3%, e3 3%, g3 3%. Rodada de 400 partidas, mesmo teste: **+130 =142 −128, +2 (de −26 a +29)**, 400 distintas, zero falhas.
O limite inferior (−26) ficou um ponto abaixo da faixa de confirmação (−25 a 0): **não entra e não tem confirmação**. Log: `logs/livro-torneios-contra-escrito-400p-tc20000+200.log`
(a rodada usou o código de `tools/livro/integracao.patch` aplicado só na árvore de trabalho, sem commit; o cabeçalho do log diz isso). Contagens guardadas em
`tools/livro/dados/contagens-torneios-elo1200.js.gz`. Sete variantes testadas no total; nenhuma passou. Palpite registrado antes (não ganha): confirmado, dentro da margem.
