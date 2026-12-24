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
