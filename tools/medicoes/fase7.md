# Fase 7: aprender a avaliação do motor com partidas reais (protocolo escrito ANTES de extrair qualquer posição)

Mesma disciplina das Fases 5 e 6: **uma mudança só entra no motor se ganhar partidas** contra a versão que está na `main`.

## O que é

Hoje a avaliação estática do motor (`engine/src/eval.cpp`, 68 linhas) é material mais tabelas de casas geradas por fórmulas simples
("centralidade", avanço do peão), com um rei que muda de tabela do meio-jogo para o final. Ela foi escrita à mão, sem medir nada.
A ideia: **ajustar esses números com partidas reais** (o chamado ajuste de Texel): escolher os valores que melhor fazem a avaliação
prever o resultado da partida a partir de posições tranquilas dela. Os valores saem dos dados (tabelas próprias, não copiadas de nenhum
motor), e o que fica no repositório são só os números ajustados e o script que os produz.

## Dados e privacidade

- As partidas do Lichess já baixadas na Fase 6 (301 arquivos, Elo ≥ 2300 dos dois jogadores). Ficam **fora** do repositório, como antes
  (têm nomes e ids da FIDE). No repositório entram os scripts e os números ajustados, nada de PGN, posição ou nome.
- Só partidas com `Termination "Normal"` (mate, abandono, empate combinado): partidas perdidas no relógio dizem pouco sobre a posição.
- **Posições:** depois do meio-lance 12 (saída da abertura), **tranquilas** (quem joga não está em xeque e o último lance não foi captura
  nem promoção). Rótulo: resultado da partida pelo lado das brancas (1, ½, 0).
- **Treino e validação separados por partida** (nunca duas posições da mesma partida dos dois lados): 90% das partidas para treinar, 10% para validar.

## O modelo (primeiro passo)

A avaliação continua **linear**, para o ajuste ser um problema bem comportado:
valor de cada (tipo de peça, casa) **no meio-jogo e no final** (6 × 64 × 2 números, com o material embutido), misturados pela mesma fase
que o motor já usa (0 a 24), mais um bônus para quem joga. As peças pretas usam a tabela espelhada, como hoje. 769 números no total.

- Ponto de partida e âncora: **a avaliação atual**. O ajuste minimiza a entropia cruzada entre o resultado e `sigmoide(K × avaliação)`, com um
  termo que puxa cada número para o valor atual (regularização L2). `K` é fixado ajustando-o à avaliação **atual** (assim a escala em centipeões
  continua parecida com a de hoje, e os rótulos do app, que traduzem centipeões em chance de vitória, continuam fazendo sentido).
- A força da regularização é escolhida na **validação** (menor erro de validação), nunca nas partidas de teste do motor.

## A regra de aceitação (igual à da Fase 5)

Motor com a avaliação nova **contra o motor da `main`** (`base7`): **400 partidas, 1000+20 ms, concorrência 3, máquina parada, aberturas
aleatórias de 6 meios-lances pareadas, semente 1000** (`tools/medicoes/ab.sh`). **Entra** se o limite inferior do intervalo de 95% da diferença
de Elo ficar **acima de 0**. Se a estimativa for positiva e o limite inferior ficar entre −25 e 0: uma rodada de confirmação com a semente 2000, e
decide-se pelas 800 partidas juntas. Sem terceira rodada. Todos os testes (`scripts/verify.sh`) verdes. Mudança na avaliação muda a busca, então
`engine/tests/search_baseline.txt` é regravado com `--record` e o commit diz isso.

## Passos e quando parar

1. **PST + tempo, ajustados** (o modelo acima). Mede-se contra `base7`.
2. **Só se o passo 1 entrar e a meta abaixo ainda não tiver sido atingida:** termos novos (par de bispos, torre em coluna aberta ou semiaberta,
   peão dobrado, isolado e passado, mobilidade simples), ajustados do mesmo jeito. Mede-se contra o motor do passo 1.

**Meta de parada:** **+100 Elo contra `base7`, com o limite inferior acima de 0**, numa rodada final, mais testes verdes e níveis remedidos. Atingida,
a fase para; o que sobrar fica como pendência. (O número é um palpite meu de quanto a avaliação pode render; o critério de entrada de cada passo é o
limite inferior acima de 0, não a meta.)

## O que essa mudança move fora do motor (e custa)

Uma avaliação melhor muda a força de **todos** os níveis do Mapinguari, inclusive os de profundidade fixa, cujos Elo publicados foram medidos com a
avaliação antiga. Se um passo entrar: sondas (nível novo contra o mesmo nível com o motor antigo, 200 partidas) mostram o tamanho do deslocamento; os
níveis que se mexerem além da margem são **remedidos contra o Stockfish 19 limitado** (como na Fase 5), os degraus fracos abaixo do Casual são refeitos
em cadeia, e site, README e `niveis.md` são atualizados. Isso leva horas de máquina parada, e é a parte cara da fase.

## Cuidados de verificação

- O ajuste só vale se o motor calcular **exatamente** o que o modelo calcula. Um comando de depuração `eval` do motor imprime a avaliação estática; um teste
  compara, em milhares de posições, o motor com o modelo do script (diferença de no máximo 1 centipeão, por arredondamento).
- Primeiro refatora-se a avaliação para ler tabelas **com os valores atuais** (o motor não pode mudar de força nem de lances, fora de arredondamento de 1 cp), e só
  depois trocam-se os valores.
- Os números ajustados são tabelas próprias geradas dos dados; o código que as produz vai para `tools/avaliacao/`.
