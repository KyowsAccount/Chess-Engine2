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
