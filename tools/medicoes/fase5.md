# Fase 5: protocolo de medição da força do motor

Escrito **antes** do primeiro teste, para a regra de aceitação não mudar depois de ver os resultados.

## Regra

Cada melhoria é uma versão nova do motor, medida **contra a última versão aceita** (a primeira é a base: o motor da `main`
no início da Fase 5, guardado como `base`). Uma melhoria **só entra** se, nas partidas abaixo, o **limite inferior do intervalo
de 95%** da diferença de Elo ficar **acima de 0**. Perdeu, empatou ou o intervalo pegou o zero: **não entra** e fica
registrada como tentativa que não ganhou.

- Partidas: **400** por rodada, controle de tempo **1000+20 ms** por lado, **concorrência 3** numa máquina parada (4 núcleos),
  aberturas aleatórias de 6 meios-lances pareadas (cada abertura é jogada com as duas cores), semente **1000**.
- Única exceção prevista: se a estimativa for positiva e o limite inferior ficar **entre −25 e 0**, joga-se **uma** segunda
  rodada igual com a semente **2000** e decide-se pelas **800 partidas juntas**, com a mesma regra. Não há terceira rodada.
- Ferramenta: `tools/medicoes/ab.sh` (grava comando, data, commit e a saída inteira em `tools/medicoes/logs/ab-*.log`).
- Melhorias pequenas demais para medir sozinhas (a margem de 400 partidas é de uns ±45 Elo) entram **juntas num passo só**,
  e o passo é que é medido: killers e histórico de lances são um passo.
- Um passo também só entra se **todos os testes** (`scripts/verify.sh`) continuarem verdes. Mudança proposital na busca regrava
  `engine/tests/search_baseline.txt` com `--record` e o commit diz isso.

## Critério de sucesso e quando parar

**+150 Elo contra a base**, com o limite inferior acima de 0, medido numa rodada final de 400 partidas (versão final contra
`base`, 1000+20), **mais** todos os testes verdes **e** os níveis do Mapinguari remedidos. Chegando nisso, a Fase 5 para; o
que sobrar fica na lista de pendências, sem mais rodadas.

## O que a Fase 5 muda fora do motor

- O Elo de **todos** os níveis do Mapinguari (a escada abaixo do Casual é construída sobre ele). Uma sonda logo depois do
  primeiro passo (Casual novo contra Casual antigo, 200 partidas) diz o tamanho do estrago; se a escada sair das margens dos
  alvos pedidos (≈250, 500, 700, 900, 1000), o `erro` de cada degrau é recalibrado, não só os números atualizados.
- A comparação contra o Stockfish 19 limitado do site ("Quão forte é": 100 partidas, 2 s + 30 ms) é repetida no fim.
- Os rótulos (`labels.test.cjs`) dependem da busca em profundidade 6: cada diferença é revisada, não regravada às cegas.

## Cuidados de determinismo (valem para todos os passos)

- A chave Zobrist incremental é conferida contra o recálculo completo em **todo nó** do perft.
- Nativo e WebAssembly usam o **mesmo tamanho de tabela** e a tabela é **zerada a cada `w_analyze`**: é isso que mantém o rótulo de
  um lance igual, não importa o que foi analisado antes.
- Nada de corte pela tabela na raiz (o MultiPV exclui lances lá) nem em nó PV (truncaria a linha principal). Placar de mate é
  guardado relativo ao ply. `check-analysis` roda depois de cada passo.
- Repetição tem duas fontes: o histórico real do UCI (`position … moves`) e a própria busca. O WebAssembly só recebe um FEN,
  então só vê repetições dentro da busca.
- Poda por lance nulo: nunca em xeque, nem em nó PV, nem quando quem joga só tem rei e peões.
- A avaliação continua **original**: fórmulas próprias, sem copiar tabelas publicadas.

---

# Resultados (registrados depois; a regra acima não foi alterada)

## Passo 1: Zobrist + tabela de transposição + PVS + repetição (`tt1`)

Entraram juntos porque a tabela só corta em nós sem janela cheia, e sem PVS quase todo nó tem janela cheia; a repetição usa a
mesma chave. Verificações: chave Zobrist igual ao recálculo em todo nó do perft rápido (30 casos, 0 divergências; um defeito
plantado de propósito dá 6830), perft, táticas UCI, `check-analysis` e o WebAssembly (mesmos lances e mesmos nós que o nativo).
Nos 6 casos do `search_baseline` o lance escolhido não mudou e os nós caíram de 1,8x a 5,8x (posição inicial, profundidade 7:
2 644 798 → 454 172).

| Versão | Contra | Partidas | V = D | Placar | Diferença (95%) | Decisão |
|---|---|---|---|---|---|---|
| `tt1` | `base` | 400 (1000+20, semente 1000) | +232 =112 −56 | 72,0% | **+164 (+135 a +196)** | **entra** (limite inferior > 0) |

Log: `logs/ab-tt1-contra-base-400p-tc1000+20-s1000.log`. Zero lances ilegais, estouros de tempo ou travadas, nos dois lados.

## Critério de sucesso

+164 contra a base, com o limite inferior em +135: **atingido já no passo 1**. Pelo protocolo, a Fase 5 **para aqui**. Não foram
tentados, e ficam como pendências sem nenhum resultado registrado: killers e histórico de lances, poda por lance nulo,
redução de lances tardios, janelas de aspiração, uma avaliação melhor. Nenhum deles foi medido, então nada se pode dizer
sobre quanto valeriam.

## Níveis: o que mudou e o que não mudou

Sondas "nível novo contra o mesmo nível com o motor antigo" (200 partidas, mesmo adaptador, dois WebAssembly; `ENGINE_WASM`):

| Nível | Placar do novo | Diferença (95%) |
|---|---|---|
| Casual (profundidade 3) | 49,0% | −7 (−47 a +33) |
| Avançado (profundidade 5) | 52,0% | +14 (−18 a +46) |
| Intermediário II (Casual + 15% de erro) | 49,0% | −7 (−52 a +38) |
| Iniciante I (Casual + 52% de erro) | 55,0% | +35 (−6 a +77) |

Nenhuma sonda exclui o zero, então **os níveis de profundidade fixa não se deslocaram de forma detectável** (a margem de cada
sonda é de uns ±45 Elo). Por isso o Elo medido antes desses níveis, e da escada de degraus fracos construída sobre o Casual,
continua valendo dentro das margens que o app mostra (±110 a ±170). Isso **não** prova deslocamento zero: só exclui
deslocamentos maiores que uns 45 Elo. Forte e Máximo jogam por tempo e mudaram muito: foram medidos de novo (ver `niveis.md`).

## Níveis por tempo remedidos (Forte e Máximo) e repetições

Forte e Máximo jogam por relógio, então mudaram com o motor. Medidos como na seção 1 do `niveis.md` (40 partidas, 30000+3000,
semente 1000; detalhes e arquivos na seção 5 de lá): **Forte ≈ 2060 ±110** (SF 2100: 43,8%, −44) e **Máximo ≈ 2080 ±120**
(SF 2200: 33,8%, −117). A primeira rodada do Máximo, contra o SF 2400, deu 20,0% (fora da faixa de 25–75%) e foi descartada
e refeita contra o SF 2200; o log descartado ficou na pasta. A mudança em relação ao motor 0.3 (+73 e +110) está dentro da
margem de cada medida e não é uma estimativa do ganho; o ganho é o da comparação direta (+164).

Repetições: em 100 partidas do motor novo contra si mesmo, 1000+20 ms, semente 200 (`logs/repeticao-novo-contra-novo-…`), 13 terminaram em
tripla repetição, contra **39 em 100** da versão anterior nas mesmas condições (`logs/repeticao-base-contra-base-…`; o HANDOFF registrava 35 numa rodada
antiga). Zero lances ilegais, estouros de tempo ou travadas nas duas.

O binário entregue (0.4) é o mesmo que ganhou o A/B (`tt1`): `search_baseline.sh` rodado nos dois dá os mesmos lances e os mesmos
nós nas 6 posições (ex.: posição inicial, profundidade 7: 454 172 nós). A diferença conhecida é o nome da versão (0.3 → 0.4).

Verificação final: `scripts/verify.sh` terminou em "TUDO OK" (ctest com 5 testes, o `perft_keys` é novo; as outras contagens
não mudaram).

## O que não foi feito

- Killers/histórico, poda por lance nulo, redução de lances tardios, janelas de aspiração e avaliação melhor: **não tentados**.
- Casual, Avançado e os degraus fracos não foram remedidos contra o Stockfish (só as sondas de 200 partidas contra o motor antigo).
- A comparação com o Stockfish 16 que existia antes da Fase 5 não foi repetida.
- Nada foi testado fora do Chromium, nem no GitHub Pages já publicado.
