# Plano das próximas fases do Mapinguari

Feito até agora (2026-12-24): os passos A e B da fase 1 no programa do PC; falta o teste de partidas e levar ao site. O resto não foi começado.

Antes de começar, preciso de você:

1. **Níveis baixos:** do Iniciante I ao Amador o motor joga parte dos lances ao acaso de propósito, então a melhora nas
   táticas quase não aparece neles. Minha sugestão: os dois Iniciantes continuam assim, e do Intermediário I para cima
   entra uma checagem para não entregar peça de graça. Isso muda a força desses níveis. Em qual nível você joga?
2. **O cavalo sacrificado à toa:** em qual nível foi e, se der, o PGN (botão "Copiar PGN").
3. **Partidas longas:** esquentam o PC. Eu pergunto antes de rodar.

## Fase 1: o Mapinguari fazer as táticas e se defender delas

O motor não decora nomes: ele acha um garfo calculando os lances à frente, e se defende calculando a resposta do
adversário. Por isso o trabalho é na busca (quanto e o que ele calcula) e na rede de avaliação.

**Onde ele está hoje** (24/12, programa do PC): no teste WAC, de 300 posições táticas, acerta 282 calculando 1 milhão
de posições por lance e 236 calculando 100 mil. Depende muito de quanto calcula. Falta medir a defesa e cada tática
em separado.

**Passo A: medir por tema**, com os problemas do [Lichess](https://database.lichess.org/#puzzles) (uso livre, CC0):

- **Atacar:** depois do lance do adversário, ele acha a sequência?
- **Defender:** na posição antes desse lance, ele evita deixar a tática acontecer? O Stockfish entra só como juiz.
- Medir nos níveis de verdade (Casual, Avançado, Forte e Máximo).
- Um conjunto de problemas para ajustar e outro, separado, para conferir no fim.
- Tática sem tema no Lichess ganha posições próprias.

**Resultado do passo A** (`tools/medicoes/taticas.md`): o Forte já acerta 99% no ataque e 97% na defesa; o que sobra aparece
em partidas (4 entregas em 407 lances). Por isso o passo B começa pelas posições em que ele falhou, não por temas em geral.
**Resultado do passo B** (mesmo arquivo): entraram as fugas de xeque, o lance a mais em xeque, xeques e garfos primeiro na
fila e a técnica de mate contra o rei sozinho. Falta o SPRT. Ficaram para depois a guarda de mate na futilidade e o prazo
extra quando a nota cai.

**Passo B: melhorar a busca**, uma mudança por vez. Primeiro passa pelos problemas; o que ajudar vai para o teste
estatístico de partidas (SPRT).

- Olhar os xeques até o fim: a última etapa do cálculo só vê capturas e promoções, mesmo com o rei em xeque. Uma
  correção parcial já foi feita e tirada sem teste de partidas (WAC 282 → 285).
- Calcular um lance a mais quando há xeque: hoje não existe.
- Não pular lance calmo que dá xeque: a poda perto do fim pode deixar de olhar um garfo com xeque.
- Verificação do lance nulo (há um mate em 2 que ele não vê por isso) e extensões singulares.
- Depois: janelas de aspiração, históricos de continuação e de capturas, ProbCut e uma rede nova, treinada também com
  posições táticas (horas de processamento).

**Pronta quando:** atacar e defender melhoram no conjunto separado e as partidas contra a versão anterior não mostram
piora.

### As táticas (todas do [artigo](https://www.chess.com/pt-BR/article/view/taticas-de-xadrez-38-definicoes-e-exemplos); nenhuma sai)

- **Atacar duas coisas ou por uma linha:** garfo ou ataque duplo, forquilha (espeto), cravada, ataque de raio X,
  ataque e xeque descoberto, xeque duplo, moinho.
- **Tirar a defesa:** remoção do defensor (capturar a peça que protegia outra), isca ou desvio, sobrecarregar,
  interferência, sacrifício de liberação.
- **Material:** peça pendurada, peça presa, sacrifício, sacrifício de troca, sacrifício de dama, desesperado,
  simplificação, zwischenzug (lance intermediário).
- **Atacar o rei:** atacar f7 e f2, atacar um rei rocado, rei vulnerável, fileira de trás, xeque-mates básicos, mate em
  1, mate em 2, mate em 3 ou mais, mate coordenado, mate sufocado, mate apoiado.
- **Finais e outras:** tática de final, zugzwang, promoção, subpromoção, en passant, afogamento, xeque perpétuo, defesa.

## Fase 2: livro de aberturas com ataque e contra-ataque

Hoje são cerca de 60 linhas escritas à mão.

- **Fonte:** `lichess-org/chess-openings` (uso livre, CC0): 3.865 aberturas e variantes com nome, cerca de 190 KB de
  lances.
- **Ataque e contra-ataque:** para cada lance comum do adversário, uma ou mais boas respostas, até a linha acabar. Fora
  do livro o motor pensa sozinho, porque nenhuma lista tem todos os lances possíveis.
- **Duas listas:** os nomes (tudo) e os lances que o Mapinguari pode jogar (só os aprovados por uma análise funda). A
  fonte tem linhas ruins, até o mate do tolo, que não podem ganhar o selo Livro nem ser jogadas.
- **Variar:** um repertório de brancas (Londres, Escocesa, Italiana, Gambito da Dama e outras) e um de pretas
  (Siciliana, Francesa, Defesas Índias e outras). A cada partida sorteia uma família e evita repetir as últimas.
- O livro é montado na geração da página, não quando ela abre.

**Pronta quando:** toda linha passa no teste de lances legais; o motor responde a qualquer primeiro lance; em 50
partidas aparecem pelo menos 10 aberturas diferentes; nenhum lance do repertório perde material na análise funda.

**O que esperar:** um livro feito de partidas já foi tentado e não deixou o motor mais forte. O ganho é variedade e não
cair em armadilha. Os Elos do Mapinguari na tela passam a ser de "versão anterior".

## Fase 3: Brilhante só quando for necessário

Hoje o selo não exige que o sacrifício seja melhor que um lance calmo.

- Exigir que o melhor lance sem sacrifício seja claramente pior (começar com 10 pontos de chance de vitória).
- Confirmar com uma busca mais funda antes de mostrar.
- Aceitar partida sem nenhum Brilhante.

**Pronta quando:** sacrifício que empata com um lance calmo não ganha o selo, e os sacrifícios verdadeiros que já
passam nos testes continuam passando.

## Fase 4: níveis

- Pensar mais quando o melhor lance fica mudando entre uma profundidade e a outra.
- A decisão da pergunta 1 sobre os níveis baixos.

**Pronta quando:** cada mudança de força foi testada em partidas.

## Ideias extras (você não pediu)

- Mostrar no painel o nome da tática que aconteceu.
- Resumo das táticas no fim da partida e treino com problemas por tema.
- Busca em vários núcleos (Lazy SMP). Precisa de estudo no GitHub Pages, e eu pergunto antes.
