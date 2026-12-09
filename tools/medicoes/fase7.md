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

---

# Emendas após revisão, ainda ANTES de extrair qualquer posição

## Tentativas, para não repetir até passar

- Filtros, `K`, a força da regularização, a amostragem e qualquer outro ajuste do procedimento são escolhidos **só no erro de validação**, nunca no resultado das
  partidas do motor.
- **Toda versão que joga partidas é registrada** em `fase7.md`, passando ou não, com o log.
- **No máximo duas versões por passo.** A segunda enfrenta o mesmo critério e a mesma regra de confirmação. Perdeu as duas: o passo não entra e a avaliação segue como está.

## Posições "tranquilas" de verdade

Sem xeque e sem captura no último lance não basta: sobra peça ameaçada e recaptura pendente, e aí a avaliação estática e o resultado discordam por razões que tabelas de casas
não aprendem. Filtro: o comando de depuração `eval` do motor imprime a avaliação estática **e** a da busca de capturas (janela cheia, ply 0); **só ficam as posições em que as
duas são iguais**. Além disso: depois do meio-lance 12, não em xeque, no máximo **10 posições por partida**, sorteadas com semente fixa (corta a correlação dentro da partida e a memória).

## O modelo tem de espelhar o motor exatamente, e a conferência tem de poder falhar

Fase: cavalo e bispo 1, torre 2, dama 4, peão 0, soma limitada a 24 (promoções podem passar de 24 sem o limite). Peças pretas leem a tabela em `casa ^ 56`. A mistura usa divisão inteira do C++ (trunca
para zero). O bônus de tempo tem o sinal de quem joga, e o resultado é do ponto de vista de quem joga. Conferência: o `eval` do motor contra o modelo do script em **pelo menos 10 000 posições do conjunto de
dados**, diferença máxima de 1 centipeão. **Controle negativo:** tirar o espelho das pretas no modelo tem de **fazer a conferência falhar**. O erro de validação é reportado com as **tabelas já arredondadas para inteiros**,
que são as que o motor usa.

## Refatoração: medir a diferença, não supor

Hoje as peças somam sem misturar e só o rei é misturado por fase. Misturar todas as peças trunca somas negativas de outro jeito, então pode haver diferença de 1 cp. **Antes de tocar `eval.cpp`**, guardo o motor da `main`
como `base7` (nativo e WebAssembly). Depois da refatoração (mesmos valores de hoje), meço a **diferença máxima** entre a avaliação antiga e a nova em todas as posições do perft e numa amostra do conjunto de dados. Se os lances
do `search_baseline` mudarem, descubro por quê **antes** de regravar.

## Deriva de escala

Fixar `K` na avaliação atual só ancora a escala por alto, e há valores em centipeões que não são a avaliação: a margem do Casual (90), os níveis personalizados, os limiares de chance de vitória dos rótulos do app, e qualquer margem
da busca (`search.cpp`). **Âncora:** depois do ajuste, a tabela inteira é multiplicada por **um fator único** para que o valor médio do peão (média dos números do peão nas colunas c a f, fileiras 2 a 5, meio-jogo e final) volte a ser o da
avaliação de hoje. O fator e os valores de material aprendidos (antes e depois de ancorar) são impressos e registrados. Se o fator sair de 0,8 a 1,2, isso é dito, porque níveis e rótulos mexeriam por motivos que não são qualidade de avaliação.

## Efeitos colaterais, como na Fase 5

- Os testes de rótulos (`labels.test.cjs`) e as afirmações do navegador (g4 é Capivarada, `best4 === 'd8h4'`, 1.e4 é Livro) são revistos **posição por posição**, nunca regravados só para passar.
- Se a escada abaixo do Casual sair das metas pedidas pelo usuário (uns 250, 500, 700, 900 e 1000), o `erro` de cada degrau é **recalibrado**; atualizar só o número publicado não basta.
- No fim, repetir o motor nativo contra o Stockfish 19 limitado ("Quão forte é").

## Práticas

`free -m` antes de montar a matriz esparsa (números em float32). O conjunto de posições é extraído **primeiro** e copiado para fora do diretório temporário, e os PGN brutos também ganham uma cópia fora do repositório (baixá-los de novo levou ~3 horas).

---

# Emenda 5: três correções feitas depois do primeiro ajuste de teste, ANTES de qualquer partida do motor

Primeiro ajuste de teste (só erro de validação; nenhuma partida jogada): erro da avaliação atual no conjunto de teste 0,6368, ajustada 0,6228 (sem sobreajuste: validação 0,6256 < treino 0,6264).
Três problemas apareceram, e as correções saem **dessas observações e da teoria**, não de resultado de partida:

1. **Convergência.** O otimizador parou em 9 iterações com os parâmetros em centipeões. Passa a otimizar em unidades de 100 cp e com tolerâncias apertadas; a grade da regularização é refeita nessa unidade.
2. **Filtro de tranquilidade de um lado só.** O bônus de tempo aprendido deu **−6 cp** (quem joga ficaria pior), sinal de viés: `static == qs` olhava só as capturas de quem joga, e
   deixava passar posições em que **o adversário** ameaça algo. O filtro passa a exigir os **dois lados** tranquilos: a posição também é avaliada com o lado de jogar trocado
   (sem en passant), e as duas avaliações estáticas têm de coincidir com as respectivas buscas de capturas. O conjunto é extraído de novo com esse filtro.
3. **Âncora de escala.** A âncora pelo valor médio do peão (colunas c a f, fileiras 2 a 5) deu fator 1,141 e levaria a dama a 1028 cp. Isso aconteceu porque o peão da avaliação
   ANTIGA tem bônus de avanço (média 113,5), enquanto o ajustado ficou em 99,5; já cavalo, bispo, torre e dama ajustados batem com os antigos (314/318, 335/330, 499/502, 901/901 contra 320, 330, 502, 900).
   A âncora passa a ser o **valor médio das peças maiores** (cavalo, bispo, torre e dama; média das 64 casas e das duas fases) igual ao da avaliação atual. O fator e os valores antes e depois continuam registrados,
   e se o fator sair de 0,9 a 1,1 não há o que explicar; fora disso, é dito.

O resto do protocolo não muda (seleção só por validação, no máximo duas versões por passo, mesma regra de aceitação em partidas).

---

# Tentativa 1 (v1: tabelas de casas + tempo, ajustadas): **não entra**

Dados: 342 909 posições tranquilas dos dois lados (filtro da emenda 5) de 36 776 partidas, 80% treino, 10% validação, 10% teste por partida. K = 0,972, regularização lam = 0,01 (escolhida na validação),
fator de âncora 0,985. Erro (entropia cruzada) da avaliação atual contra a ajustada, já arredondada: **teste 0,6323 → 0,6192**, validação 0,6356 → 0,6232. Material aprendido (ancorado; meio-jogo, final):
peão (103, 158), cavalo (300, 317), bispo (342, 316), torre (466, 533), dama (913, 917); tempo +13 cp. O motor com as tabelas novas bate com o modelo em 70 455 posições (diferença máxima 0 cp);
os dois controles negativos (espelho das pretas e sinal do tempo) falham como devem. Artefatos: `tools/avaliacao/resultados/`.

Partidas contra `base7` (motor da `main`), 1000+20, concorrência 3, máquina parada:

| Rodada | Resultado | Diferença de Elo (95%) |
|---|---|---|
| 1 (semente 1000) | +195 =36 −169 | +23 (−10 a +55) |
| 2, confirmação (semente 2000) | +192 =39 −169 | +20 (−12 a +53) |
| **Somadas (800)** | **+387 =75 −338** | **+21 (−2 a +44)** |

Logs: `logs/ab-v1-contra-base7-400p-tc1000+20-s1000.log` e `…-s2000.log` (zero lances ilegais, estouros de tempo ou travadas). O limite inferior das 800 partidas ficou em **−2**, abaixo de 0: pela regra, **não entra**,
sem terceira rodada. O sinal é consistente nas duas rodadas, e dá para ler como "provável ganho de uns 20 Elo, ainda não estabelecido"; a regra não aceita isso.

# Emenda 6: a segunda (e última) tentativa do passo 1, registrada ANTES de qualquer partida dela

Regra do protocolo: no máximo duas versões por passo. A v2 é o **modelo ampliado**, que no plano era o passo 2: além das tabelas de casas e do tempo, termos que um motor de partida de verdade tem e este não tem:
par de bispos, torre em coluna aberta e semiaberta, peão dobrado, peão isolado, peão passado (por fileira), mobilidade segura (casas atacadas que não são ocupadas por peça própria nem atacadas por peão adversário) de cavalo, bispo, torre e dama,
e escudo de peões do rei. Cada um é um número no meio-jogo e outro no final (cerca de 32 números a mais), tudo **linear**, ajustados com os mesmos dados, a mesma regularização e a mesma seleção na validação.

- **Fonte única de verdade:** os termos são calculados no código C++ da avaliação, e o motor tem um comando de depuração que imprime as contagens de cada termo. O extrator pede essas contagens ao motor
  (em vez de reimplementar a lógica em outra língua), e o modelo em Python só faz álgebra linear. Conferência: o motor contra o modelo em dezenas de milhares de posições, diferença máxima 0, mais um controle negativo
  também para os termos novos. Com todos os pesos novos em zero, o motor tem de dar exatamente a avaliação da v1.
- **Porta antes das partidas:** a v2 só joga partidas se o erro de **validação** com os termos novos ficar pelo menos **0,002 abaixo do da v1** (a v1 ganhou 0,0131 sobre a avaliação atual). Se não ficar, não vale jogar: a v2 é descartada sem partidas.
- **Custo de velocidade:** mobilidade e estrutura de peões custam tempo por avaliação; medir nós por segundo contra o `base7`. A comparação em partidas já inclui esse custo.
- **Mesma regra de aceitação**: 400 partidas contra `base7`, 1000+20, semente 1000; confirmação com semente 2000 se o limite inferior ficar entre −25 e 0; decide-se pelas 800 juntas. Perdeu: a Fase 7 termina sem trocar a avaliação,
  e os números, os scripts e os logs ficam registrados.

---

# Tentativa 2 (v2: tabelas de casas, tempo e 16 termos novos): **entra**

Antes de jogar, a v2 passou na porta de validação: erro de validação (tabelas arredondadas) 0,6172 contra 0,6232 da v1 no mesmo conjunto (queda de 0,0060, acima dos 0,002 exigidos); erro no conjunto de teste
0,6117 (v2), 0,6192 (v1) e 0,6323 (avaliação atual). Regularização lam = 0,1, K = 0,972, fator de âncora 1,001 (a v2 já aprendeu material parecido com o atual: cavalo 320/320, bispo 329/326, torre 497/504, dama 904/903;
peão 109/127). Termos aprendidos, meio-jogo | final: par de bispos 40 | 106, torre em coluna aberta 28 | 25, semiaberta 12 | 7, peão dobrado −19 | −17, isolado −11 | −23, passado (fileiras 2 a 7) −3, −33, −4, 24, 22, 51 | 4, 35, 55, 74, 118, 108,
mobilidade de cavalo 8 | 9, bispo 8 | 4, torre 4 | 9, dama 4 | 14, escudo do rei 18 | −6; tempo +15. (Alguns números do meio-jogo, como o peão passado na terceira fileira, ficam estranhos
sozinhos porque as tabelas de casas do peão se reorganizam junto; o que vale é a soma, e o que mede é a partida.) O motor com essas tabelas bate com o modelo em 40 000 posições (diferença máxima 0 cp) e os três controles negativos
(espelho das pretas, sinal do tempo, um peso zerado) falham como devem. Custo de velocidade dos termos novos: de −6% a +12% por nó, dentro do ruído.

| Rodada | Resultado | Diferença de Elo (95%) |
|---|---|---|
| 1 (semente 1000), v2 contra `base7` | +252 =35 −113 (67,4%) | **+126 (+93 a +162)** |

Log: `logs/ab-v2-contra-base7-400p-tc1000+20-s1000.log` (zero lances ilegais, estouros de tempo ou travadas; 399 partidas distintas). O limite inferior (+93) está acima de 0: **entra**, numa rodada só, e a meta de parada
(+100 com o limite inferior acima de 0) foi atingida. As duas tentativas do passo 1 foram: v1 (+21, −2 a +44, não entrou) e v2 (+126, entrou).

Instalação: `engine/src/eval_params.h` recebe `tools/avaliacao/resultados/eval_params_v2.h`; `search_baseline.txt` regravado com `--record` (a avaliação mudou de propósito: os LANCES mudaram em 2 das 6 posições, a inicial e a Kiwipete, e os nós
em todas); os quatro testes do comando `eval` deixaram de depender de números exatos e passaram a verificar propriedades; `scripts/verify.sh` completo: TUDO OK, **sem alterar nenhum teste de rótulo** (`labels.test.cjs`, 51 verificações) nem as
afirmações do navegador (g4 é Capivarada, `best4 === 'd8h4'`, 1.e4 é Livro).

---

# Níveis depois da avaliação nova (registrado ANTES de remedir)

Sondas, "nível com o motor novo contra o mesmo nível com o motor antigo" (200 partidas, `ENGINE_WASM` troca o WebAssembly, relógio de folga 20000+200, abertura sorteada):

| Nível | Placar do novo | Diferença (95%) |
|---|---|---|
| Casual (profundidade 3) | 67,5% (+109 =52 −39) | **+127 (+85 a +172)** |
| Avançado (profundidade 5) | 65,0% (+81 =98 −21) | **+108 (+74 a +143)** |
| Intermediário II (Casual + 15% de erro) | 55,2% (+102 =17 −81) | +37 (−9 a +84) |
| Iniciante I (Casual + 52% de erro) | 44,8% (+55 =69 −76) | −37 (−76 a +2) |

Logs: `logs/sonda7-<nível>-novo-contra-antigo-200p-tc20000+200.log`. Casual e Avançado mudaram bem além da margem (±110 a ±120) do Elo publicado (1370 e 1700), então **não valem mais** e serão remedidos contra o
Stockfish 19 limitado. Os degraus fracos se mexeram pouco e em direções diferentes (a parte aleatória dilui o ganho de avaliação), então a escada é **refeita em cadeia** em cima do Casual novo.
Forte e Máximo jogam por tempo e dependem da avaliação: também remedidos.

Bateria, com sementes novas (3000 para o Stockfish, 7000 para a cadeia) para **não sobrescrever os logs da Fase 5**: cadeia com os seis elos (200 partidas, só `Level`); Casual contra o Stockfish 1500 e Avançado contra o 1800 (40 partidas,
20000+200; a esperança é ~50%, pelos deslocamentos acima); Forte e Máximo contra o 2200 (40 partidas, 30000+3000); e o motor nativo contra o Stockfish 19 limitado em 2000 e 2100 (100 partidas, 2 s + 30 ms; era 1930
na Fase 5). Mesmo critério: só vale a rodada em que o placar ficou entre 25% e 75% (na cadeia, 15% a 85%, como na Fase 3); fora disso refaz-se contra um Stockfish mais perto, e é dito. Se algum degrau da escada sair
das metas que o usuário pediu (uns 250, 500, 700, 900 e 1000), o `erro` dele é recalibrado e o valor medido é o do `erro` novo.

## Resultados parciais da bateria (nativo, Casual e Avançado) e uma rodada extra do Casual, decidida antes de ver seu resultado

Motor nativo contra o Stockfish 19 limitado (100 partidas, 2 s + 30 ms): **SF 2000: +56 =3 −41, 57,5%, +53 (−14 a +123)**; **SF 2100: +43 =6 −51, 46,0%, −28 (−96 a +38)**. Estimativa: **≈ 2060 ±50** (2053 e 2072), contra ≈ 1930 antes da Fase 7;
bate com os +126 da comparação direta. Logs: `logs/nativo-sf2000-…-s3000.log` e `…sf2100…`.

Avançado contra o SF 1800 (40 partidas, 20000+200): +19 =3 −18, 51,2%, **+9 (−97 a +116) → ≈ 1809 ±110**. Bate com o esperado pela sonda (1700 + 108 = 1808).

Casual contra o SF 1500 (40 partidas): +13 =1 −26, 33,8%, **−117 (−249 a −13) → ≈ 1383 ±115**. O esperado pela sonda era ≈ 1490 (1365 + 127), e a diferença está dentro das margens, mas **a cadeia dos degraus fracos pendura no Casual**, então
ancorar tudo em 40 partidas seria frágil. **Decisão, antes de ver o resultado:** uma segunda rodada do Casual contra o SF 1500 com **100 partidas** (semente 4000), e o Elo do Casual será o das **140 partidas somadas**, qualquer que seja o resultado.

## Resultados da bateria (Forte, Máximo e Casual com 140 partidas) e recalibração da escada, registrada ANTES de rodar

Todas as rodadas: zero lances ilegais, estouros de tempo ou travadas, nos dois lados. Elo calculado com a fórmula trinomial (reproduzida em Python e conferida contra a ferramenta: o Casual de 100 partidas dá −196 (−283 a −126) nas duas).

| Nível | Contra | Partidas | Placar | Diferença (95%) | Elo publicado |
|---|---|---|---|---|---|
| Forte (prof. 14 + 900 ms) | SF 2200 | +18 =2 −20 | 47,5% | −17 (−128 a +89) | **≈ 2183 ±108** (era 2060) |
| Máximo (prof. 20 + 2800 ms) | SF 2200 | +20 =0 −20 | 50,0% | 0 (−111 a +111) | **≈ 2200 ±111** (era 2080) |
| Casual, 2ª rodada (100 p.) | SF 1500 | +22 =5 −73 | 24,5% | −196 (−283 a −126) | (rodada isolada; 0,5 ponto abaixo da faixa) |
| Casual, **140 partidas somadas** (decisão pré-registrada) | SF 1500 | +35 =6 −99 | 27,1% | −172 (−241 a −113) | **≈ 1328 ±64** (era 1370) |

Logs: `logs/forte-sf2200-40p-tc30000+3000-s3000.log`, `logs/maximo-sf2200-40p-tc30000+3000-s3000.log`, `logs/casual-sf1500-100p-tc20000+200-s4000.log` (+ o de 40 partidas, semente 3000).

Duas coisas que ficam ditas:

- **A rodada de 100 partidas ficou em 24,5%, um pouco abaixo da faixa de 25%.** Eu tinha decidido antes de ver o resultado que valia a soma das 140 (27,1%, dentro da faixa), e é isso que vale; nenhuma rodada foi descartada.
- **Tensão entre as medidas do Casual.** A sonda (novo × antigo, 200 partidas) deu +127, o que sobre os 1370 antigos esperaria ≈ 1497. A medida contra o Stockfish deu 1328 ±64, uns 170 abaixo. A medida antiga do Casual (Fase 5, 40 partidas, ±120) pode ter saído otimista, ou é ruído (uns 2 desvios).
  O Avançado, que não tem essa tensão (esperado 1808, medido 1809), mostra que a sonda funciona. O que vale e é publicado é a medida direta contra o Stockfish (1328), não "antigo + 127". Como a escada dos degraus fracos pende no Casual, ela desce junto.
- **O Forte e o Máximo continuam sem se distinguir** (2183 e 2200, margens de ±110): pensar 2,8 s em vez de 0,9 s não aparece como ganho mensurável, como já estava dito.

### Escada dos degraus fracos: recalibrar o `erro`

A cadeia da semente 7000 (distância ao Casual, somando os elos: amador −246, int3 −408, int2 −495, int1 −723, ini2 −919, ini1 −1185), ancorada no Casual novo de 1328, dá **amador ≈ 1082, int3 ≈ 920, int2 ≈ 833, int1 ≈ 605, ini2 ≈ 409, ini1 ≈ 143**.
Contra as metas do usuário (uns 250, 500, 700, 900 e 1000) todos os degraus ficam de 67 a 107 Elo abaixo: a escada desceu junto com o Casual (a parte aleatória não ganhou com a avaliação nova; o Casual ganhou). Pela regra já escrita acima, o `erro` é **recalibrado**, não só o número publicado.

**Regras, escritas agora, antes de rodar:**

1. Tolerância: um degrau está **na meta** se a estimativa ficar a **±50 Elo** da meta (a escada antiga ficou entre 10 e 50 dos alvos). O Amador não tem meta (fica acima de 1000, no 5,5% de sempre).
2. Novos `erro` por interpolação linear nos pontos (erro, distância ao Casual) da cadeia atual — (0,055; 246), (0,11; 408), (0,15; 495), (0,27; 723), (0,37; 919), (0,52; 1185) — para as distâncias-alvo 1328 − meta = 328, 428, 628, 828 e 1078:
   **int3 0,085 · int2 0,12 · int1 0,22 · ini2 0,32 · ini1 0,46** (arredondados).
3. Nova cadeia, **semente 8000**, 200 partidas, só `Level` (sem `Config`), faixa 15–85%: int3×amador, int2×int3, int1×int2, ini2×int1, ini1×ini2. O elo amador×casual não muda (o Amador não mudou) e vale o da semente 7000.
4. **No máximo duas tentativas.** A segunda refaz só os degraus que ficaram fora de ±50, reinterpolando com todos os pontos medidos. O que ainda ficar fora é publicado com o valor medido, e é dito.
5. A margem publicada é a de sempre: raiz da soma dos quadrados da margem do Casual (±64) e da de cada elo até o degrau. Continuam marcados "(estimado)".

### Resultado da cadeia recalibrada (tentativa 1, semente 8000) — todos os degraus na meta

Zero lances ilegais, estouros de tempo ou travadas, nos dois lados, nos cinco elos. Todos entre 15% e 85% (19,0% a 40,0%). O elo amador×casual é o da semente 7000 (−246, o Amador não mudou).

| Degrau (id, `erro`) | Contra | V E D | Placar | Diferença do vizinho (95%) | Elo acumulado ±95% | Meta | Desvio | Publicado |
|---|---|---|---|---|---|---|---|---|
| Amador (`amador`, 5,5%) | Casual | +27 =24 −149 | 19,5% | −246 (−307 a −196) | 1082 ±85 | — | — | ≈ 1080 ±90 |
| Intermediário III (`int3`, 8,5%) | Amador | +70 =20 −110 | 40,0% | −70 (−119 a −25) | 1012 ±97 | 1000 | +12 | ≈ 1010 ±100 |
| Intermediário II (`int2`, 12%) | Int. III | +71 =17 −112 | 39,8% | −72 (−121 a −26) | 939 ±108 | 900 | +39 | ≈ 940 ±110 |
| Intermediário I (`int1`, 22%) | Int. II | +33 =10 −157 | 19,0% | −252 (−318 a −198) | 688 ±123 | 700 | −12 | ≈ 690 ±130 |
| Iniciante II (`ini2`, 32%) | Int. I | +34 =28 −138 | 24,0% | −200 (−256 a −153) | 487 ±134 | 500 | −13 | ≈ 490 ±140 |
| Iniciante I (`ini1`, 46%) | Iniciante II | +30 =25 −145 | 21,2% | −228 (−286 a −178) | 260 ±144 | 250 | +10 | ≈ 260 ±150 |

Logs: `logs/cadeia-<degrau>-contra-<vizinho>-200p-s8000.log`. Os cinco ficaram dentro de ±50 da meta **na primeira tentativa** (o mais longe é o Int. II, +39), então não houve segunda. Nenhum elo foi descartado ou refeito.

Margens publicadas: raiz da soma dos quadrados da margem do Casual (±64) e da de cada elo até o degrau, arredondada para cima de 10 em 10, como na Fase 5.

### Números que valem depois da Fase 7

| Nível | Antes | Agora |
|---|---|---|
| Iniciante I | 240 ±170 | **260 ±150** (estimado) |
| Iniciante II | 470 ±170 | **490 ±140** (estimado) |
| Intermediário I | 650 ±160 | **690 ±130** (estimado) |
| Intermediário II | 920 ±150 | **940 ±110** (estimado) |
| Intermediário III | 970 ±140 | **1010 ±100** (estimado) |
| Amador | 1120 ±130 | **1080 ±90** (estimado) |
| Casual | 1370 ±120 | **1330 ±70** |
| Avançado | 1700 ±110 | **1810 ±110** |
| Forte | 2060 ±110 | **2180 ±110** |
| Máximo | 2080 ±120 | **2200 ±120** |
| Motor nativo (2 s + 30 ms) | ≈ 1930 ±50 | **≈ 2060 ±50** |

O Casual desceu 40 mesmo com a avaliação melhor (dentro das margens: ver a tensão registrada acima), e os degraus fracos mudaram de `erro` justamente para continuarem nas metas. A versão do motor passa de 0.4 para **0.5** (`uci.cpp` e `wasm_api.cpp`); o binário que ganhou o A/B (v2) e o entregue só diferem no nome da versão, como na Fase 5.

## Fechamento

- `scripts/verify.sh` completo, depois de tudo instalado (motor 0.5, `levels.js` com os Elo e `erro` novos, app e `docs/jogar.html` reconstruídos): **TUDO OK**. Contagens: 5 testes do motor (ctest, com `search_baseline` idêntico ao regravado na instalação da v2: o binário entregue só difere do que ganhou o A/B no nome da versão), 40 do WebAssembly, 11 do livro, 51 dos rótulos (nenhum teste de rótulo foi alterado na fase), 33 dos níveis, 29 do PGN, 26 da importação, 91 + 14 + 42 no navegador.
- **O binário entregue é o que ganhou o A/B**, conferido direto (não só pelo `search_baseline`, que foi regravado depois de instalar a v2): as 6 posições do baseline rodadas com o binário `v2` do A/B e com `build/chess_engine` (0.5) dão **o mesmo lance e os mesmos nós nas seis** (posição inicial, profundidade 7: e2e3, 491 392 nós; Kiwipete e2a6, 387 528; pos3 b4f4, 149 274; pos4 c4c5, 79 937; pos5 d7c8q, 216 274; pos6 c3d5, 393 400). A única diferença é o nome (`id name Mapinguari 0.4` → `0.5`).
- Site (`docs/index.html`): tabelas de níveis e de "Quão forte é", texto das medidas, seção nova sobre a avaliação aprendida, linha da fase na tabela de estado, `README.md` e `niveis.md` (seção 6) atualizados. O site foi aberto no Chromium: textos novos presentes, zero erros de página.
- Não repetido, e dito: a conferência independente do antigo Iniciante (seção 2 de `niveis.md`); os níveis do Stockfish do site (o Stockfish não mudou); Firefox, Safari, GitHub Pages em si e toque.
- Em aberto: o `HANDOFF.md` ainda descreve o estado anterior às Fases 5 a 7 (só é reescrito quando o usuário pedir); o Casual é a medida menos firme (tensão com a sonda, acima); a avaliação foi ajustada com partidas de Lichess de jogadores ≥2300 e vale para partidas rápidas.
