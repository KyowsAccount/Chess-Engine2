# Elo dos níveis do app

O app tem três famílias de níveis, e cada uma é medida de um jeito. Os logs históricos (comando, data, commit, saída
inteira da ferramenta) estão em `tools/medicoes/logs/`. Em todas as rodadas: **zero lances ilegais, zero estouros de tempo,
zero travadas**, nos dois lados.

**Valores atuais do Mapinguari.** Veja a seção 8, com a G3 e os dois novos níveis. As seções 1 a 7 e o protocolo de reprodutibilidade abaixo são históricos. O Stockfish lite mantém as referências anteriores.

**Reprodutibilidade.** A semente (1000, 500…) fixa só as aberturas sorteadas pela ferramenta. Os adaptadores não recebem
`Seed`, então o sorteio dos próprios níveis (a escolha entre lances perto do melhor e o `erro`) usa `Math.random`: **rodar de
novo dá partidas diferentes**, com o mesmo Elo dentro da margem. Não acrescentei `Seed` depois, para não invalidar as rodadas
que já existem.

**Escala.** É a escala do Stockfish 19 limitado, que ele diz ser aproximadamente a do CCRL Blitz (motores). Não é a da FIDE,
nem a do chess.com ou do Lichess. Os nomes de títulos (Mestre Nacional, Grande Mestre…) nos níveis do Stockfish são só
referência.

## 1. Níveis do Mapinguari medidos contra o Stockfish (Casual para cima)

Cada nível foi jogado contra o Stockfish 19 nativo com a força limitada (`UCI_LimitStrength=true`, `UCI_Elo=N`). O nível é
jogado por `app/test/levels_uci.cjs`, que usa o mesmo código (`chooseEngineMove`) e o mesmo motor WebAssembly do app: o que
foi medido é o que o app joga. Cada rodada tem 40 partidas, abertura aleatória de 6 meios-lances, aberturas pareadas e
semente 1000. O Stockfish roda com `Threads=1`, `Hash=16` e `Move Overhead=20`.

```bash
tools/medicoes/medir_nivel.sh NIVEL ELO_DO_STOCKFISH 40 CONTROLE_DE_TEMPO 3 1000
```

| Nível (id) | Stockfish | Relógio (ms) | V = D | Placar | Diferença (95%) | Elo medido | No app |
|---|---|---|---|---|---|---|---|
| Casual (`casual`) | 1400 | 20000+200 | +18 =0 −22 | 45,0% | −35 (−151 a +73) | 1365 ±112 | ≈ 1370 ±120 |
| Avançado (`medio`) | 1800 | 20000+200 | +12 =5 −23 | 36,2% | −98 (−216 a +1) | 1702 ±109 | ≈ 1700 ±110 |
| Forte (`forte`) | 2100 | 30000+3000 | +11 =5 −24 | 33,8% | −117 (−239 a −18) | 1983 ±111 | era ≈ 1980 ±120 (motor 0.3; ver seção 5) |
| Máximo (`maximo`) | 2100 | 30000+3000 | +11 =4 −25 | 32,5% | −127 (−254 a −27) | 1973 ±114 | era ≈ 1970 ±120 (motor 0.3; ver seção 5) |

Arquivos: `casual-sf1400-40p-…`, `medio-sf1800-40p-…`, `forte-sf2100-40p-tc30000+3000-s1000.log`,
`maximo-sf2100-40p-tc30000+3000-s1000.log`. As rodadas piloto (8 a 10 partidas) também estão na pasta; serviram só para
escolher o Elo do adversário e não entram na tabela.

- **Critério.** Só vale a medida em que o placar ficou entre 25% e 75%. Fora disso o adversário está longe demais.
- **Margem.** É o intervalo de 95% da ferramenta (metade da largura, arredondada para cima em dezenas). Com 40 partidas é
  grande, uns ±110. O Forte (1980) e o Máximo (1970), medidos com o motor 0.3, **não se distinguiam**: pensar 2,8 s em vez de 0,9 s não apareceu como
  ganho mensurável.
- **Máquina.** Forte e Máximo jogam por tempo, então a força depende da CPU. Foram medidos em 4 núcleos de um contêiner na
  nuvem, sem outra carga. Num aparelho mais lento, valem menos.
- **Livro.** O adaptador consulta o livro de 63 linhas, como o app. Mas a ferramenta sorteia os 6 primeiros meios-lances de
  cada partida, e a posição sorteada raramente está no livro. Por isso o livro quase não entra na medida (não contei quantas
  vezes entrou).

## 2. Degraus fracos (abaixo do Casual): cadeia de partidas entre vizinhos

Abaixo de 1320 o Stockfish não aceita ser limitado, então não há régua direta. Os degraus fracos são o próprio Casual
(profundidade 3, com livro) que, em parte dos lances, joga um lance legal ao acaso (`erro` em `app/src/levels.js`). O Elo de
cada um vem de uma **cadeia**: cada nível joga contra o vizinho de cima, e o Elo é o do vizinho mais a diferença medida.
A âncora é o Casual (1370, seção 1). Cada elo tem 200 partidas, semente 1000, só `Level` (sem `Config`).

```bash
tools/medicoes/medir_cadeia.sh NIVEL_FRACO NIVEL_DE_CIMA 200 4 1000
```

| Nível (id, erro) | Contra | V = D | Placar | Diferença do vizinho (95%) | Elo acumulado ±95% | No app |
|---|---|---|---|---|---|---|
| Amador (`amador`, 5,5%) | Casual | +21 =33 −146 | 18,8% | −255 (−313 a −206) | 1115 ±124 | ≈ 1120 ±130 |
| Intermediário III (`int3`, 11%) | Amador | +51 =20 −129 | 30,5% | −143 (−195 a −96) | 972 ±133 | ≈ 970 ±140 |
| Intermediário II (`int2`, 15%) | Int. III | +75 =19 −106 | 42,2% | −54 (−102 a −9) | 918 ±141 | ≈ 920 ±150 |
| Intermediário I (`int1`, 27%) | Int. II | +27 =16 −157 | 17,5% | −269 (−336 a −216) | 649 ±153 | ≈ 650 ±160 |
| Iniciante II (`ini2`, 37%) | Int. I | +37 =33 −130 | 26,8% | −175 (−227 a −129) | 474 ±161 | ≈ 470 ±170 |
| Iniciante I (`ini1`, 52%) | Iniciante II | +21 =40 −139 | 20,5% | −235 (−290 a −189) | 239 ±169 | ≈ 240 ±170 |

Arquivos: `cadeia-<nível>-contra-<vizinho>-200p-s1000.log`. Os pilotos que escolheram os valores de `erro`
(20 a 30 partidas, `Config` em JSON) têm `-piloto-` no nome e não entram na tabela.

- **O critério mudou aqui, de propósito.** Para o Stockfish vale 25–75% (rodadas de 40 a 60 partidas). Nesta cadeia três
  elos ficaram em 17–21%. Com 200 partidas a margem de um elo a 17–20% (±50 a ±60) é parecida com a de um a 30–40% (±47),
  então relaxei a faixa para **15–85%** só para esta cadeia, e deixei registrado.
- **A margem acumulada é grande** (±124 a ±169): soma, em raiz quadrada, a margem do Casual (±112, só 40 partidas) e a de cada
  elo. Por isso os números abaixo de 1320 saem marcados "(estimado)" no app. Cada elo seguinte herda o erro dos anteriores.
- **Int. II e Int. III** ficam a 54 Elo um do outro (−102 a −9): dá para separá-los, mas por pouco. Os alvos pedidos de 900 e
  1000 viraram 920 e 970.
- **Conferência independente.** O antigo Iniciante (profundidade 2, 5 linhas, margem 250, que existia antes) foi medido uma
  vez contra o Stockfish 1320: 11,2%, fora da faixa, o que dá uns 961 (faixa 622–1087). Contra o Int. III, em 200 partidas,
  ele fez 29,0% (−156, de −211 a −107), o que dá **≈ 816** pela cadeia. As faixas se sobrepõem, mas os centros diferem uns 145
  Elo, com a cadeia mais baixa. Log: `cadeia-casual-contra-int3-200p-s1000-piloto-*.log` (Casual com `Config` de profundidade 2).
  Ou a cadeia subestima um pouco os degraus fracos, ou a medida de 11% contra o Stockfish os superestima.
- **Modelo.** A cadeia supõe que o Elo é transitivo e segue a curva logística, o que vale menos para jogadores que erram ao
  acaso. É uma estimativa, não uma nota.

## 3. Stockfish lite do site (WebAssembly): níveis de 2000 a 3070 e "sem limite"

O site joga os níveis mais fortes com o Stockfish 19 lite (rede neural pequena, 1,8 MB), via
`docs/stockfish/stockfish-19-lite-single.js`, a 0,5 s por lance. Para saber o quanto o lite vale, ele jogou (em Node, com o
mesmo arquivo que o site publica) contra o Stockfish 19 completo nativo, o mesmo `UCI_Elo` e o mesmo relógio (10000+200 ms,
que dá uns 0,45 s por lance), 60 partidas por ponto, semente 1000:

```bash
tools/medicoes/medir_sf_lite.sh ELO 60 10000+200 3 1000        # lite e completo no mesmo UCI_Elo
ELO_LITE=N tools/medicoes/medir_sf_lite.sh ELO 60 10000+200 3 2000   # lite em N, completo em ELO
```

| Lite | Completo | V = D | Placar | Diferença (95%) |
|---|---|---|---|---|
| UCI_Elo 2200 | UCI_Elo 2200 | +21 =3 −36 | 37,5% | −89 (−186 a −4) |
| UCI_Elo 2800 | UCI_Elo 2800 | +17 =13 −30 | 39,2% | −76 (−161 a 0) |
| UCI_Elo 3190 | UCI_Elo 3190 | +12 =16 −32 | 33,3% | −120 (−206 a −47) |
| sem limite | UCI_Elo 3190 | +44 =8 −8 | 80,0% | +241 (+155 a +363) |
| **UCI_Elo 2295** | UCI_Elo 2200 | +22 =2 −36 | 38,3% | −83 (−179 a +3) |
| **UCI_Elo 2895** | UCI_Elo 2800 | +24 =11 −25 | 49,2% | −6 (−87 a +75) |

- **O lite joga uns 95 Elo abaixo do número do `UCI_Elo`**: média ponderada das três primeiras linhas, **−96 ±48**.
- **Compensação.** Cada nível do Stockfish usa o `UCI_Elo` do alvo mais 95 (alvo 2200 → `UCI_Elo` 2295). As duas últimas linhas
  conferem isso direto: 2895 contra 2800 deu 49% (o esperado), mas **2295 contra 2200 não confirmou**: deu 38% (−83, de −179 a
  +3), ou seja, o nível de 2200 mediu uns 2117 (2021 a 2203), e o app mostra 2200 ±100. Juntas, as duas ficam uns 40 Elo abaixo
  do alvo, ±60: dentro da margem de ±100 que o app mostra, mas no limite de baixo. Por isso "(estimado)". Os níveis 2000,
  2400 e 2600 não foram medidos; são interpolação (2000 ainda sai um pouco da faixa medida).
- **Monstro.** O teto do Stockfish é `UCI_Elo` 3190, onde não dá para compensar. O lite mede ali 3190 − 120 = **3070 ±90**
  (medido, sem "estimado").
- **Sem limite.** O lite sem limite faz 80% contra o completo em 3190. É mais que o 75% do critério, então **não há número**:
  só "acima de 3190". A força depende do aparelho (0,5 s por lance).
- **Escala.** O Elo do completo em `UCI_Elo` N é o N que o próprio Stockfish promete; a incerteza dessa calibração não está nas
  margens acima.
- **Relógio.** O app dá ao Stockfish `go movetime 500`; a medida usa um relógio de 10000+200 ms, que dá uns 0,45 s. É uma
  aproximação.
- **Não medido:** o lite no navegador (só em Node), e qualquer aparelho que não seja esta máquina de 4 núcleos.

## 4. O que ainda não foi medido

- O **Personalizado** (só os melhores, só os piores, ao acaso) não tem Elo.
- A cadeia abaixo do Casual não foi repetida com outra semente nem com a âncora refeita em mais partidas.
- Nenhum nível foi medido contra humanos.

## 5. Fase 5: motor 0.4 (tabela de transposição, busca de variação principal, repetição)

O motor ficou uns +164 Elo mais forte (400 partidas contra a versão anterior: +164, de +135 a +196; ver `fase5.md`). Foi preciso
remedir o que depende da força do motor. O que está na seção 1 acima é do motor 0.3 e ficou como registro; vale o que está aqui.

**Forte e Máximo (jogam por tempo, então mudam com o motor).** Mesmo método da seção 1: 40 partidas, 30000+3000 ms, abertura
aleatória de 6 meios-lances, aberturas pareadas, semente 1000, Stockfish 19 com `Threads=1`, `Hash=16`, `Move Overhead=20`.

| Nível | Stockfish | V = D | Placar | Diferença (95%) | Elo medido | No app |
|---|---|---|---|---|---|---|
| Forte | 2100 | +16 =3 −21 | 43,8% | −44 (−156 a +60) | 2056 ±108 | ≈ 2060 ±110 |
| Máximo | 2200 | +12 =3 −25 | 33,8% | −117 (−244 a −15) | 2083 ±115 | ≈ 2080 ±120 |
| Máximo (**descartada**) | 2400 | +6 =4 −30 | 20,0% | −241 (−410 a −136) | fora da faixa de 25–75% | não usada |

Arquivos: `forte-sf2100-40p-tc30000+3000-s1000.log`, `maximo-sf2200-40p-tc30000+3000-s1000.log` e, descartada, `maximo-sf2400-40p-…`.
Os dois ficam acima do que o motor 0.3 tinha (1980 e 1970), mas **cada medida tem margem de uns ±110**: a diferença entre a medida
nova e a antiga de cada nível (+73 e +110) está dentro da margem de cada uma e não é uma estimativa do ganho. O ganho do motor
é o da comparação direta (+164). Forte (2060) e Máximo (2080) continuam sem se distinguir. Pensar 2,8 s em vez de 0,9 s não
apareceu como ganho mensurável. Conferi à parte que o Forte usa de 0,4 a 0,9 s por lance (7 posições; profundidade 6 a 8 no
meio-jogo, 12 num final de torres; a profundidade 14 é só teto) e o Máximo de 1,7 a 2,8 s (4 posições; profundidade 7 a 8).

**Níveis de profundidade fixa.** No `search_baseline` (6 posições) o lance escolhido não mudou com o motor novo, só os nós, mas
isso não garante o mesmo nos níveis (que usam várias linhas e sorteio). Por isso, sondas de 200 partidas, "nível com o motor novo contra o mesmo nível com o motor
antigo" (`ENGINE_WASM` troca o WebAssembly): Casual 49,0% (−7, de −47 a +33), Avançado 52,0% (+14, de −18 a +46),
Intermediário II 49,0% (−7, de −52 a +38), Iniciante I 55,0% (+35, de −6 a +77). Nenhuma exclui o zero, então o Elo medido
antes (Casual, Avançado e a cadeia de degraus fracos) **continua valendo dentro das margens**. Isso só exclui deslocamentos
maiores que uns 45 Elo; não prova deslocamento zero. O Casual, o Avançado e os degraus fracos **não foram remedidos contra o
Stockfish**.

**Motor nativo contra o Stockfish 19 limitado** (2000+30 ms, 100 partidas por rodada, semente 1000, `medir_nativo.sh`):
SF 1900: +53 =3 −44, 54,5%, +31 (−36 a +101); SF 2000: +38 =6 −56, 41,0%, −63 (−134 a +2). Estimativa: cerca de 1930 ±50 no motor 0.4,
contra 1750 ±60 no 0.3. Logs: `nativo-sf1900-100p-tc2000+30-s1000.log` e `nativo-sf2000-100p-tc2000+30-s1000.log`.

**Atenção na escada.** O Máximo (2080 ±120) passou do Especialista do Stockfish lite (2000 ±100, estimado): as margens se
sobrepõem, então a ordem entre eles não é garantida. Os níveis do Stockfish não foram remedidos (o Stockfish não mudou).

## 6. Fase 7: motor 0.5 (avaliação ajustada com partidas reais)

A avaliação nova ganhou +126 Elo (de +93 a +162) em 400 partidas contra a versão anterior (ver `fase7.md`). Os níveis foram remedidos como na seção 5; **vale o que está aqui**, e as seções 1 a 5 ficam como registro. O protocolo e as decisões tomadas antes de ver os resultados estão em `fase7.md`.

**Casual, Avançado, Forte e Máximo contra o Stockfish 19 limitado** (`medir_nivel.sh`, abertura aleatória, aberturas pareadas, `Threads=1`, `Hash=16`, `Move Overhead=20`; sementes 3000 e 4000 para não sobrescrever os logs da Fase 5):

| Nível | Stockfish | Relógio | V E D | Placar | Diferença (95%) | Elo medido | No app |
|---|---|---|---|---|---|---|---|
| Casual (2 rodadas somadas) | 1500 | 20000+200 | +35 =6 −99 | 27,1% | −172 (−241 a −113) | 1328 ±64 | ≈ 1330 ±70 |
| Avançado | 1800 | 20000+200 | +19 =3 −18 | 51,2% | +9 (−97 a +116) | 1809 ±106 | ≈ 1810 ±110 |
| Forte | 2200 | 30000+3000 | +18 =2 −20 | 47,5% | −17 (−128 a +89) | 2183 ±108 | ≈ 2180 ±110 |
| Máximo | 2200 | 30000+3000 | +20 =0 −20 | 50,0% | 0 (−111 a +111) | 2200 ±111 | ≈ 2200 ±120 |

Logs: `casual-sf1500-40p-…-s3000.log` (+13 =1 −26, 33,8%), `casual-sf1500-100p-…-s4000.log` (+22 =5 −73, 24,5%), `medio-sf1800-40p-…-s3000.log`, `forte-sf2200-40p-tc30000+3000-s3000.log` e `maximo-sf2200-40p-tc30000+3000-s3000.log`. Todas com zero lances ilegais, estouros de tempo ou travadas.

- **O Casual é a medida menos firme.** A rodada de 100 partidas ficou em 24,5%, meio ponto abaixo da faixa de 25–75%; valeu a soma das 140, que ficou dentro (27,1%), como eu tinha decidido antes de ver o resultado. A sonda de 200 partidas (novo × antigo) dava +127 sobre os 1370 antigos, o que esperaria uns 1497; a medida contra o Stockfish deu 1328, uns 170 abaixo (uns 2 desvios). A medida antiga (Fase 5, 40 partidas, ±120) pode ter saído otimista, ou é ruído. Vale a medida direta.
- **Forte e Máximo continuam sem se distinguir** (2183 e 2200). Pensar 2,8 s em vez de 0,9 s não aparece como ganho mensurável.
- **Avançado:** o esperado pela sonda (1700 + 108 = 1808) bateu com o medido (1809).

**Degraus fracos (abaixo do Casual).** Com o Casual novo em 1328, a cadeia da semente 7000 (distâncias ao Casual: Amador −246, Int. III −408, Int. II −495, Int. I −723, Ini. II −919, Ini. I −1185) dava 1082, 920, 833, 605, 409 e 143: todos de 67 a 107 abaixo das metas pedidas (uns 250, 500, 700, 900 e 1000). O `erro` foi **recalibrado** por interpolação (regras escritas antes de rodar, em `fase7.md`): Int. III 11% → 8,5%, Int. II 15% → 12%, Int. I 27% → 22%, Ini. II 37% → 32%, Ini. I 52% → 46%; o Amador ficou em 5,5%. Nova cadeia, semente 8000, 200 partidas por elo, só `Level`, faixa de 15–85%:

| Nível (id, erro) | Contra | V E D | Placar | Diferença do vizinho (95%) | Elo acumulado ±95% | Meta | No app |
|---|---|---|---|---|---|---|---|
| Amador (`amador`, 5,5%) | Casual | +27 =24 −149 | 19,5% | −246 (−307 a −196) | 1082 ±85 | — | ≈ 1080 ±90 |
| Intermediário III (`int3`, 8,5%) | Amador | +70 =20 −110 | 40,0% | −70 (−119 a −25) | 1012 ±97 | 1000 | ≈ 1010 ±100 |
| Intermediário II (`int2`, 12%) | Int. III | +71 =17 −112 | 39,8% | −72 (−121 a −26) | 939 ±108 | 900 | ≈ 940 ±110 |
| Intermediário I (`int1`, 22%) | Int. II | +33 =10 −157 | 19,0% | −252 (−318 a −198) | 688 ±123 | 700 | ≈ 690 ±130 |
| Iniciante II (`ini2`, 32%) | Int. I | +34 =28 −138 | 24,0% | −200 (−256 a −153) | 487 ±134 | 500 | ≈ 490 ±140 |
| Iniciante I (`ini1`, 46%) | Iniciante II | +30 =25 −145 | 21,2% | −228 (−286 a −178) | 260 ±144 | 250 | ≈ 260 ±150 |

Arquivos: `cadeia-<nível>-contra-<vizinho>-200p-s8000.log` (o elo do Amador é o de `…-s7000.log`: o Amador não mudou). Os cinco degraus ficaram a menos de 40 Elo da meta (o mais longe é o Int. II, +39) na **primeira tentativa**. A margem acumulada soma, em raiz quadrada, a do Casual (±64) e a de cada elo. Ainda valem as ressalvas da seção 2: a cadeia supõe que o Elo é transitivo, e o Elo de quem erra ao acaso é uma estimativa, não uma nota. A conferência independente com o antigo Iniciante (seção 2) não foi repetida.

**Motor nativo contra o Stockfish 19 limitado** (2000+30 ms, 100 partidas, semente 3000, `medir_nativo.sh`): SF 2000: +56 =3 −41, 57,5%, +53 (−14 a +123); SF 2100: +43 =6 −51, 46,0%, −28 (−96 a +38). Estimativa: **cerca de 2060 ±50** no motor 0.5, contra 1930 ±50 no 0.4. Logs: `nativo-sf2000-100p-tc2000+30-s3000.log` e `nativo-sf2100-100p-tc2000+30-s3000.log`. Combina com os +126 da comparação direta.

**Atenção na escada.** O Forte (2180) e o Máximo (2200) ficaram **no mesmo patamar do Mestre Nacional** do Stockfish lite (2200 ±100, estimado) e acima do Especialista (2000): as margens se sobrepõem, então a ordem entre o Máximo e o Mestre Nacional não é garantida. Os níveis do Stockfish não foram remedidos (o Stockfish não mudou). O Personalizado continua sem Elo e nenhum nível foi medido contra humanos.

## 7. Motor do site com a rede NNUE e a busca nova (2026-12-24): histórico antes da G3

O `engine.wasm` passou a ter a rede e a busca nova (`5bc6c28`), então os níveis do Mapinguari foram remedidos. O Avançado foi para
profundidade 6; o Forte e o Máximo continuam limitados por tempo (0,9 s e 2,8 s). Máquina: Ryzen 5 5600X, Windows 11, 4 partidas em
paralelo, `medir_nivel_fastchess.sh`, livro `8moves_v3` em ordem aleatória e pareado, Stockfish 19 com `Threads=1`, `Hash=16`,
`Move Overhead=20`. Zero estouros de tempo, lances ilegais ou quedas. Logs: `logs/rede-*.log`.

**Casual para cima, contra o Stockfish 19 limitado.**

| Nível | `UCI_Elo` | tc (s) | V E D | Placar | Diferença (95%) | No app |
|---|---|---|---|---|---|---|
| Casual | 1400 | 20+0,2 | +56 =5 −39 | 58,5% | +60 (±66) | ≈ 1460 ±70 |
| Avançado | 1800 | 20+0,2 | +47 =15 −38 | 54,5% | +31 (±56) | ≈ 1830 ±60 |
| Forte | 2800 | 30+3 | +6 =8 −16 | 33,3% | −120 (±125) | ≈ 2680 ±130 |
| Máximo | 2900 | 30+3 | +6 =10 −14 | 36,7% | −95 (±125) | ≈ 2810 ±130 |

O Casual soma 40 partidas de uma rodada interrompida com 60 da retomada (mesma configuração, salva pelo fastchess). Forte e Máximo
ficaram com 30 partidas cada, e não as 40 das medidas anteriores, a pedido, para terminar antes.

**Degraus abaixo do Casual** (200 partidas cada, 120+1, semente 8000; a margem acumulada soma em raiz quadrada).

| Nível | Contra | V E D | Placar | Diferença (95%) | Elo acumulado | No app |
|---|---|---|---|---|---|---|
| Amador | Casual | +15 =37 −148 | 16,8% | −279 (±51) | 1181 ±84 | ≈ 1180 ±90 |
| Intermediário III | Amador | +64 =36 −100 | 41,0% | −63 (±40) | 1118 ±93 | ≈ 1120 ±100 |
| Intermediário II | Int. III | +60 =25 −115 | 36,3% | −98 (±47) | 1020 ±104 | ≈ 1020 ±110 |
| Intermediário I | Int. II | +39 =24 −137 | 25,5% | −186 (±47) | 834 ±114 | ≈ 830 ±120 |
| Iniciante II | Int. I | +38 =39 −123 | 28,8% | −158 (±43) | 676 ±122 | ≈ 680 ±130 |
| Iniciante I | Iniciante II | +29 =42 −129 | 25,0% | −191 (±45) | 485 ±130 | ≈ 490 ±130 |

**Ressalvas.**

- O `erro` dos degraus **não** foi recalibrado: as metas antigas (uns 250, 500, 700, 900 e 1000) não valem mais, e o Iniciante I
  subiu de uns 260 para uns 490.
- Entre o Avançado (1830) e o Forte (2680) não há nível do Mapinguari.
- Forte e Máximo se sobrepõem entre si e com o Grande Mestre e o Super Grande Mestre do Stockfish lite (2600 e 2800, estimados).
  Os níveis do Stockfish não foram remedidos.

## 8. Arena interna com a G3-192 · 30/12/2026

Astra/Codex, cópia local sobre `186fa248`. Rede G3-192 (40M) (E19-parcial). A escala usa os perfis reais em WebAssembly com Node e adversários Stockfish 19 nativos limitados. Valores provisórios para orientar o seletor. Não use a diferença entre colunas como ganho da G3. Mudaram a rede anterior de referência, o protocolo e a máquina.

| Nível | ID | Antes | G3 interna | IC 95% | Controle¹ |
|---|---|---:|---:|---:|---:|
| Primeiros Passos | `passos` | novo | **90 ±90** | 0 a 162 | 118 |
| Aprendiz | `aprendiz` | novo | **310 ±80** | 231 a 385 | 351 |
| Iniciante I | `ini1` | 490 | **530 ±80** | 452 a 599 | 571 |
| Iniciante II | `ini2` | 680 | **770 ±70** | 700 a 834 | 810 |
| Intermediário I | `int1` | 830 | **960 ±70** | 893 a 1017 | 993 |
| Intermediário II | `int2` | 1020 | **1190 ±60** | 1136 a 1246 | 1224 |
| Intermediário III | `int3` | 1120 | **1290 ±60** | 1242 a 1344 | 1316 |
| Amador | `amador` | 1180 | **1390 ±60** | 1338 a 1434 | 1394 |
| Casual | `casual` | 1460 | **1680 ±40** | 1650 a 1712 | — |
| Avançado | `medio` | 1830 | **2620 ±60** | 2575 a 2679 | — |
| Forte | `forte` | 2680 | **2940 ±90** | 2853 a 3022 | 2970 |
| Máximo | `maximo` | 2810 | **3050 ±90** | 2985 a 3133 | 3020 |

¹ O controle usa apenas confrontos entre vizinhos na parte inferior e apenas o respectivo Stockfish na parte superior. Os dois níveis centrais são referências. As margens da coluna G3 foram arredondadas para cima, em dezenas, para cobrir o intervalo bruto a partir do ponto exibido. São margens estatísticas condicionadas à arena. Não abrangem a troca do ritmo, do computador ou do algoritmo de limitação.

As partidas usam pares de cores invertidas. As aberturas do 8moves_v3 começam depois de 16 meios-lances. Os lotes de controle com livro partem da posição inicial. A arena limpa a tabela a cada busca do Mapinguari e desativa a reflexão na vez do adversário. Uma thread, 16 MiB de hash e margem de 20 ms no Stockfish. No protocolo principal, a profundidade máxima do Stockfish é o maior valor entre 6 e a profundidade da seleção de força acrescida de um. Esse protocolo difere do relógio das seções anteriores.

O ajuste Bradley–Terry usa a pontuação média, com empate valendo meio ponto. Há 20 mil reamostragens por pares, separadas por confronto. Os parâmetros do Casual e do Avançado usam, respectivamente, 1450/1600/1750 e 2300/2500 de UCI_Elo. As partidas com 1850 e 2000 serviram de triagem. Os oito bots seguintes em direção à base foram ajustados por confrontos a uma ou duas posições de distância. Forte e Máximo usam dois adversários limitados e um duelo direto, com poucos pares.

| Primeiro × segundo | Jogos | V | E | D | Pontos | IC 95% dos pontos |
|---|---:|---:|---:|---:|---:|---:|
| Primeiros Passos × Aprendiz | 480 | 41 | 117 | 322 | 20,7% | 17,8% a 23,8% |
| Aprendiz × Iniciante I | 480 | 64 | 83 | 333 | 22,0% | 18,8% a 25,3% |
| Iniciante I × Iniciante II | 480 | 71 | 52 | 357 | 20,2% | 16,9% a 23,6% |
| Iniciante II × Intermediário I | 480 | 113 | 22 | 345 | 25,8% | 22,0% a 29,8% |
| Intermediário I × Intermediário II | 480 | 87 | 27 | 366 | 20,9% | 17,4% a 24,6% |
| Intermediário II × Intermediário III | 480 | 169 | 17 | 294 | 37,0% | 32,9% a 41,2% |
| Intermediário III × Amador | 480 | 181 | 12 | 287 | 39,0% | 34,7% a 43,2% |
| Amador × Casual | 480 | 70 | 15 | 395 | 16,1% | 13,0% a 19,5% |
| Casual × Avançado | 192 | 0 | 1 | 191 | 0,3% | 0,0% a 0,8% |
| Máximo × Forte | 12 | 7 | 5 | 0 | 79,2% | 66,7% a 91,7% |

| Primeiro × segundo | Jogos | V | E | D | Pontos | IC 95% dos pontos |
|---|---:|---:|---:|---:|---:|---:|
| Casual × Stockfish 1450 | 160 | 120 | 9 | 31 | 77,8% | 72,2% a 83,4% |
| Casual × Stockfish 1600 | 160 | 88 | 19 | 53 | 60,9% | 54,4% a 67,5% |
| Casual × Stockfish 1750 | 120 | 42 | 18 | 60 | 42,5% | 35,0% a 50,0% |
| Avançado × Stockfish 1850 | 160 | 150 | 7 | 3 | 95,9% | 93,1% a 98,1% |
| Avançado × Stockfish 2000 | 160 | 154 | 2 | 4 | 96,9% | 94,1% a 99,1% |
| Avançado × Stockfish 2300 | 120 | 97 | 11 | 12 | 85,4% | 78,3% a 91,7% |
| Avançado × Stockfish 2500 | 120 | 70 | 24 | 26 | 68,3% | 60,8% a 75,8% |
| Forte × Stockfish 2800 | 32 | 18 | 11 | 3 | 73,4% | 60,9% a 85,9% |
| Máximo × Stockfish 2900 | 32 | 15 | 13 | 4 | 67,2% | 56,2% a 78,1% |

| Primeiro × segundo | Jogos | V | E | D | Pontos | IC 95% dos pontos |
|---|---:|---:|---:|---:|---:|---:|
| Casual × Stockfish 1600 | 32 | 14 | 0 | 18 | 43,8% | 31,2% a 56,2% |
| Avançado × Stockfish 2300 | 32 | 16 | 7 | 9 | 60,9% | 43,8% a 76,6% |

**Sensibilidade à forma de limitar o Stockfish.** Com relógio de 20 s + 200 ms para o Stockfish e os perfis originais do Mapinguari, o Casual ficou em 1556 [1463 a 1644] e o Avançado em 2377 [2256 a 2506] por confronto direto. Com o mesmo adversário limitado por profundidade, os resultados diretos foram 1677 [1630 a 1727] e 2607 [2523 a 2717]. Entre colchetes está o intervalo pareado de 95%. São só 16 pares por controle de relógio, com aberturas novas. O teste muda tanto o esforço de busca quanto as aberturas. Trate a distância observada como alerta de sensibilidade. Até a incerteza da referência Casual se propaga integralmente para os oito níveis abaixo dele.

O ganho da rede foi testado separadamente com o mesmo código, compilador e perfis. O placar é da G3 contra a G2.

| Perfil do confronto | Jogos | V | E | D | G3 | ΔElo | IC 95% de ΔElo |
|---|---:|---:|---:|---:|---:|---:|---:|
| Casual · profundidade 3 | 640 | 294 | 62 | 284 | 50,8% | 5,4 | -20,7 a 31,6 |
| Avançado · profundidade 6 | 640 | 244 | 196 | 200 | 53,4% | 23,9 | 0,5 a 47,5 |
| 100 ms por lance · PV única | 200 | 64 | 86 | 50 | 53,5% | 24,4 | -12,2 a 61,4 |

### Réplica independente no Avançado

Nos três perfis iniciais, o Avançado foi o único em que o intervalo percentil de 95% ficou inteiramente acima de zero, por apenas 0,54 Elo no limite inferior. Um teste bicaudal que inverte os sinais das diferenças por par deu p = 0,05093. Com correção de Holm para as três comparações, p = 0,1528. O intervalo simultâneo conservador no Avançado foi de −4,9 a +52,5 Elo. A diferença entre os métodos num resultado tão próximo do limite justifica cautela.

Após ver os primeiros resultados, fixei uma verificação adicional em **1.024 novas aberturas**, índices 8600 a 9623 de starts.txt. A G3 fez **768 V, 684 E e 596 D** nas 2.048 partidas da réplica. Isso dá 54,2% dos pontos e **29,2 Elo**, IC de 95% de 17,1 a 41,4. No teste bicaudal por pares, p = 0,000003. O critério de ganho foi atendido para o Avançado. A regra era superar 50% com p inferior a 0,05. O resultado da exploração ficou separado. O cenário mede uma busca de profundidade 6 em WebAssembly e não se estende automaticamente aos outros níveis.

Na posição inicial com o livro, Primeiros Passos marcou 19,2% contra Aprendiz e Aprendiz marcou 20,1% contra Iniciante I. Os níveis novos usam sorteio de lance legal em 74% e 60% das decisões, antes do livro. Um sorteio pode ser um bom lance.

Os registros desta rodada ficam no pacote Mapinguari-G3-Provas.zip. Ele contém os resultados por partida, PGNs, roteiros da arena e conferência, amostra de lances e medições. Os sete níveis Stockfish lite são os da versão anterior. Nenhuma dessas estimativas é comparável a um título ou rating humano.
