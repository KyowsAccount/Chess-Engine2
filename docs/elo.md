# Elo do Mapinguari

Regra deste arquivo: só entra número medido, com partidas, intervalo e arquivo de origem. Se não há medição, está escrito "pendente".

**Escala.** Todo Elo daqui é "na escala `UCI_Elo` do Stockfish limitado" (`UCI_LimitStrength=true`), no controle de tempo indicado. Não é Elo CCRL nem Elo humano: a wiki do Stockfish ancora essa escala no CCRL 40/4 com tempo longo, e as nossas partidas são curtas.

## Histórico (outro computador, container Linux, ferramenta `chess-tools`)

Medido antes do prompt Mapinguari v2. Fonte: `tools/medicoes/` e `HANDOFF.md`. IC = intervalo de confiança de 95%.

| Versão | Adversário | Controle | Partidas | Resultado | Fonte |
|---|---|---|---|---|---|
| motor da meta 2 | Stockfish 19, `UCI_Elo` 1750 | 2000+30 ms | 100 | 46,0%, −28 (IC −92 a +34) | HANDOFF, "Resultado da meta 4" |
| `tt1` (TT + PVS + repetição) | `base` (sem TT) | 1000+20 ms | 400 | **+164** (IC +135 a +196) | `tools/medicoes/fase5.md` |
| avaliação ajustada com partidas do Lichess | Stockfish 19, `UCI_Elo` 2000 e 2100 | 2000+30 ms | 100 + 100 | **≈ 2060 ±50** (antes ≈ 1930); +126 na comparação direta | `tools/medicoes/fase7.md` |

Livro de aberturas do Lichess (Elo ≥ 2300): −7 (IC −35 a +21) em 400 partidas, **rejeitado** pelo protocolo (`fase6.md`).

## Nesta máquina (Windows, i3-9100, Fase 0 do prompt v2)

| Medida | Resultado | Data |
|---|---|---|
| Perft `quick` (motor compilado com g++ 15.2) | 30 de 30 casos corretos | 2026-12-17 |
| Perft `full` (inclui pos5 d5 = 89.941.194 e pos6 d5 = 164.075.551) | **36 de 36** casos corretos, 28 s | 2026-12-17 |
| Velocidade da busca, posição inicial, 1 thread | ~1,4 milhão de nós/s; profundidade 9 = 19.230.201 nós em 13,9 s | 2026-12-17 |
| Stockfish 19 (referência, `bench 16 1 10`) | 453.169 nós, 435 mil nós/s | 2026-12-17 |
| Escada contra o Stockfish 19 neste computador | **pendente** | — |
| SPRT entre versões | **pendente** | — |

A escada e o SPRT dependem de um programa que jogue as partidas (fastchess ou cutechess) ou de um executor próprio. Ver `docs/reflexao/fase-0.md`.

## Marcos do prompt

| Marco | Critério | Estado |
|---|---|---|
| M1 | +150 Elo sobre a Fase 0 (busca) | não começou |
| M2 | NNUE própria vence a avaliação clássica no SPRT | não começou |
| M3 | Empata ou vence 1.000 partidas contra Stockfish a 2800 | não começou (hoje ≈ 2060, uns 740 abaixo) |
| M4 | A menos de 100 Elo do Stockfish 19 completo, mesma máquina e tempo | não começou |
| M5 | Vence os bots mais fortes do chess.com | não começou |
