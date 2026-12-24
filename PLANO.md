# Plano das próximas fases do Mapinguari

Nada daqui foi começado. Ordem pensada para entregar primeiro o que você vê na tela e deixar por último o que
precisa de horas de partidas.

Antes de começar, preciso de você:

1. **O cavalo sacrificado à toa:** em qual nível foi e, se der, o PGN (botão "Copiar PGN"). Do Iniciante I ao Amador o
   motor joga ao acaso em 46% a 5,5% dos lances de propósito, e isso explica um cavalo entregue. No Forte ou no Máximo
   seria defeito de verdade e passaria na frente de tudo.
2. **Partidas longas:** as fases 4 e 5 só se provam com partidas, que esquentam o PC. Eu pergunto antes de rodar.

## Fase 1: reconhecer e explicar as táticas que se veem no tabuleiro

O painel do lance passa a dizer o que aconteceu, por exemplo "Garfo: o cavalo ataca a dama e a torre".
Ideia base: a lista de 38 táticas do [chess.com](https://www.chess.com/pt-BR/article/view/taticas-de-xadrez-38-definicoes-e-exemplos),
com textos nossos.

- Garfo (ataque duplo), cravada, espeto e raio X, ataque e xeque descoberto, xeque duplo.
- Peça pendurada, peça presa, rei vulnerável.
- Mates: em 1, 2 e 3 ou mais, sufocado, apoiado, coordenado, fileira de trás.
- Promoção, subpromoção, en passant, afogamento, xeque perpétuo.

**Pronta quando:** cada tática mostrada tem posições de teste e acerta pelo menos 9 em cada 10 avisos (um aviso
errado é pior que nenhum). Posições de teste: banco de problemas do [Lichess](https://database.lichess.org/#puzzles),
licença CC0 (uso livre), com uma coluna de temas. Falta conferir quais dos 38 nomes têm tema lá.

## Fase 2: táticas que só aparecem olhando a sequência de lances

Remoção do defensor, desvio, isca, sobrecarga, interferência, liberação, lance intermediário (zwischenzug), moinho,
peça desesperada, sacrifício de dama e de qualidade, simplificação, ataque a f7/f2 e ao rei rocado, defesa,
zugzwang e táticas de final.

**Pronta quando:** mesmo critério da fase 1. A que não chegar a 9 em 10 fica fora da tela.

## Fase 3: Brilhante só quando for necessário

Hoje o selo exige sacrificar material, ser quase o melhor lance e a posição não estar ganha sem ele. Não exige que o
sacrifício seja melhor que um lance calmo, então um sacrifício que não muda nada pode ganhar o selo.

- Exigir que o melhor lance sem sacrifício seja claramente pior (começar com 10 pontos de chance de vitória).
- Confirmar com uma busca mais funda antes de mostrar.
- Aceitar partida sem nenhum Brilhante.

**Pronta quando:** sacrifício que empata com um lance calmo não ganha o selo, e as posições de sacrifício
verdadeiro que já passam nos testes continuam passando.

## Fase 4: o Mapinguari usar melhor as táticas

Primeiro medir: quantos problemas do Lichess ele resolve em cada tema, no tempo do Forte e do Máximo. Só então mexer
na busca, nos temas fracos. Nos níveis baixos quase não se veem táticas porque eles buscam raso (profundidade 3) e
erram de propósito.

Candidatas, uma por vez, cada uma com seu teste estatístico de partidas (SPRT):

- Verificar o lance nulo: hoje o motor não acha um mate em 2 conhecido (de Morphy), que depende de zugzwang.
- Extensões singulares: olhar mais fundo quando só um lance presta.
- Janelas de aspiração, históricos de continuação e de capturas, ProbCut: buscar mais fundo no mesmo tempo.
- Segunda geração da rede de avaliação (horas de processamento).

**Pronta quando:** a porcentagem sobe nos temas fracos e partidas contra a versão anterior não mostram piora.

## Fase 5: níveis e aberturas

- Pensar mais quando o melhor lance fica mudando entre uma profundidade e a outra.
- Nos níveis baixos, decidir se o lance ao acaso pode entregar uma peça de graça. Mudar isso muda a força de cada
  nível, então o Elo mostrado deixa de valer até ser medido de novo.
- Livro de aberturas maior (hoje são cerca de 60 linhas escritas à mão), com as posições analisadas a fundo. Fonte
  possível: `lichess-org/chess-openings` (conferir a licença antes).

**Pronta quando:** o livro novo passa no teste de lances legais e cada mudança de força foi testada em partidas.

## Outras ideias, para você escolher

- Resumo no fim da partida: táticas que você fez e as que deixou passar (depende das fases 1 e 2).
- Modo de treino com problemas do Lichess por tema.
- Busca em vários núcleos (Lazy SMP). No GitHub Pages o navegador não libera a memória compartilhada sem um
  contorno; precisa de estudo antes, e eu pergunto antes de começar.
