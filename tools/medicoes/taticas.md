# Táticas: ataque e defesa por nível (PLANO.md, fase 1, passo A)

Medido em 2026-12-24 no motor **do site** (o WebAssembly de `docs/jogar.html`, commit `c7e67e4`), i3-9100, um núcleo, cerca de 30 minutos de cálculo ao todo. Juiz: Stockfish 19 (200 mil posições por busca; "entregar" = perder 20 pontos ou mais de chance de vitória). Reflexão: `docs/reflexao/plano-fase-1.md`.

```bash
node tools/medicoes/taticas.mjs preparar <lichess_db_puzzle.csv.zst>
node tools/medicoes/taticas.mjs medir --minutos 18
node tools/medicoes/taticas.mjs medir --niveis maximo --erros-de forte --minutos 3
node tools/medicoes/taticas.mjs partidas --minutos 9
node tools/medicoes/taticas.mjs resumo
node tools/medicoes/taticas.test.mjs
```

## Amostra

`taticas/posicoes.tsv`: 987 problemas do Lichess (CC0), 31 temas, sorteados com semente fixa entre os bem avaliados (popularidade ≥ 85, ≥ 500 tentativas). Vieram do começo do banco (ids até `3dlkw`, 365 mil problemas; o download foi interrompido, e o id é sorteado). **495 para ajustar, 492 guardadas para a conferência final, que ainda não foram medidas.**

## Calibração do medidor

| Quem joga | Ataque | Defesa |
|---|---|---|
| Stockfish 19 no lugar do motor | 100% (119/119) | 100% (96/96), circular: é o próprio juiz |
| Lance ao acaso | 7% (8/119) | 25% (24/96) |

Os 25% da defesa são o piso: muitos lances quaisquer não caem na tática.

## Resultado (479 posições; a defesa só conta nas 409 em que dava para evitar)

| Grupo de temas | Casual ataque / defesa | Avançado | Forte |
|---|---|---|---|
| **Tudo** | **60% / 61%** | **90% / 79%** | **99% / 97%** |
| Atacar duas coisas | 56 / 64 | 90 / 81 | 100 / 98 |
| Tirar a defesa | 55 / 55 | 90 / 74 | 99 / 97 |
| Material | 38 / 55 | 86 / 78 | 100 / 99 |
| Atacar o rei | 52 / 52 | 92 / 78 | 100 / 97 |
| Outras | 59 / 67 | 88 / 81 | 99 / 97 |

Intervalo de 95% de "tudo": Forte 98–100 e 95–98; Avançado 87–92 e 75–83; Casual 55–64 e 56–65. Por tema (`resumo`), a amostra é pequena (8 a 236) e os intervalos, largos.

- **Casual**, mais fraco em atacar: sacrifício 14% (12/86), liberação 27%, raio X 29%, atração 34%.
- **Avançado**, mais fraco em defender: mate de fileira de trás 60% (12/20), liberação 65%, mate em 3 66%.
- **Forte**: 12 problemas com falha (3 no ataque, 11 na defesa, 2 nos dois). No Máximo, 4 dos 12 passam; sem repetir o Forte como controle, isso não separa tempo de acaso.

## Partidas: Forte contra o Stockfish 19 limitado a 2700

9 partidas, tabela mantida entre lances (como no app, mas **sem** o pensar na vez do adversário): 5 mates a favor, nenhum contra, 4 sem mate. **4 entregas em 407 lances**, conferidas depois com 3 milhões de posições:

| Partida | O motor jogou | Melhor | Queda | Material em 6 meios-lances | Forte sem histórico | Máximo |
|---|---|---|---|---|---|---|
| 3 | `h8e8` (cavalo de g6 fica cravado) | `g6h4` | 0,18 | −3 | não repete | `g6f4` |
| 5 | `d3b5` | `d3c3` | 0,30 | 0 | repete | `d3c3` |
| 5 | `c2b4` (salto de cavalo) | `d7d2` | 0,38 | 0 | não repete | `b6c5` |
| 6 | `b2b4` | `d2f4` | 0,31 | −1 | repete | `d2f4` |

Posições completas em `taticas/partidas.jsonl`. A primeira fica abaixo do corte no juiz fundo.

## O que isto diz e o que não diz

- **Diz:** em táticas curtas tiradas de partidas humanas, o Forte quase não erra.
- **Não diz** que o motor do site não entrega peça: as falhas aparecem em partidas, cerca de 1 a cada 100 lances, e nenhuma é o caso relatado com certeza (falta o PGN).
- **Lacunas:** o ataque confere só o **primeiro** lance da solução; `medir` zera a tabela e não tem histórico; as partidas não simulam o pensar na vez do adversário; o corte por tempo faz o resultado variar entre rodadas; o processador não foi vigiado por temperatura.

## Passo B: mudanças no motor (2026-12-24, só no programa do PC)

Comparação com **quantidade fixa de posições por lance** (`go nodes`), que não depende da velocidade nem da temperatura do processador e dá sempre o mesmo resultado. Referência: o motor do commit `8259841` (o mesmo código de `c7e67e4`).

```bash
node tools/medicoes/taticas.mjs exemplos <lichess_db_puzzle.csv.zst>     # táticas sem tema no Lichess (motivos.mjs)
node tools/medicoes/compostas.mjs                                        # afogamento e xeque perpétuo
node tools/medicoes/taticas.mjs medir --motor <exe> --nos 20000 --rotulo nome --saida arquivo.jsonl [--conjunto conferencia]
node tools/medicoes/taticas.mjs mates --motor <exe> --nos 20000          # rei e dama / torre / dois bispos
node tools/medicoes/motivos.test.mjs
```

O medidor passou a cobrar também a **sequência inteira** da solução.

Quatro mudanças, nesta ordem (cada uma com um teste em `engine/tests/uci_tactics.sh` que falhava antes):

1. Em xeque, a quiescência olha todas as saídas; sem saída é mate.
2. Em xeque, a busca vai um meio-lance mais fundo.
3. Lances quietos que dão xeque direto ou fazem garfo (sem perder a peça) vão para o começo da fila.
4. Contra o rei sozinho, com material de mate, a avaliação sobe quando o rei vai para a borda e o outro se aproxima (`eval.cpp`, `mop_up`).

| Posições de **ajuste**, 20 mil | Ataque (1º lance) | Sequência inteira | Defesa |
|---|---|---|---|
| Referência | 94,7% | 92,7% | 82,0% |
| + 1 | 94,3% | 92,1% | 85,3% |
| + 2 | 95,2% | 93,5% | 85,2% |
| + 3 e 4 (final) | 97,1% | 95,4% | 88,1% |

| Posições **guardadas** (nunca usadas no desenvolvimento) | Ataque | Sequência | Defesa |
|---|---|---|---|
| 20 mil: referência → final (637; defesa 544) | 94,3 → 95,9% | 91,2 → 93,2% | 82,4 → 89,2% |
| 200 mil: referência → 1 a 3 | 97,8 → 98,4% | 97,0 → 97,5% | 92,5 → 94,7% |

A 20 mil, a defesa ganhou 48 posições e perdeu 11. Com 200 mil o ganho é menor, e não há medição em 200 mil com o item 4 (que só age contra o rei sozinho). Mates básicos contra o Stockfish: 6/20, 10/20 e 0/20 → 20/20 nos três. Por tática, em `docs/taticas-exemplos.md`.

**Custo:** cerca de 7% menos posições por segundo, e mais posições para chegar à mesma profundidade (`bench 11`: 710.843 → 1.097.836). `bench`: 74.119 → 97.909. As duas referências de `search_baseline` foram regravadas e o limite de `regra_trocas_ruins_fora_da_quiescencia` recalculado (mutante: 141.775).

### Velocidade de cada mudança (2026-12-26)

`bench 13`, 5 rodadas alternando os programas de `build/taticas/` (i3-9100, nada mais rodando além dos serviços do sistema). Mediana:

| Programa | Posições até a profundidade 13 | Posições por segundo | Tempo até a profundidade |
|---|---|---|---|
| referência | 1,99 milhão | 1,12 milhão | 1,8 s |
| + 1 (saídas do xeque) | 2,40 milhões | 1,23 milhão | 1,9 s |
| + 2 (xeque um meio-lance mais fundo) | 3,67 milhões | 1,18 milhão | 3,1 s |
| + 3 (xeques e garfos primeiro) | 3,83 milhões | 1,03 milhão | 3,7 s |
| + 4 (rei sozinho) | 3,85 milhões | 0,97 milhão | 4,0 s |

Lido junto com a tabela de ajuste acima: a mudança 1 ganha 3,3 pontos de defesa quase sem custo; a 2 aumenta muito a busca e quase não mexe na tática (mas, ao estender xeques, muda o que "profundidade 13" quer dizer, então o tempo dela não é comparável ao das outras linhas); a 3 ganha cerca de 2 a 3 pontos e é a que reduz posições por segundo. **Hipótese a testar em partidas:** a mudança 1 sozinha, e depois 1 + 3 + 4 sem a 2 (essa combinação ainda não está compilada). Força se mede com SPRT.

**O que falta:** **nenhuma partida foi jogada.** Sem SPRT contra a referência não se sabe se o motor ficou mais forte. O motor do site não mudou: recompilá-lo pede o wasi-sdk, e até lá `test_wasm` acusará diferença contra `search_baseline_rede.txt`.
