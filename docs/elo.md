# Elo do Mapinguari

Regra deste arquivo: só entra número medido, com partidas, intervalo e arquivo de origem. Se não há medição, está escrito "pendente".

**Escala.** Todo Elo daqui é "na escala `UCI_Elo` do Stockfish limitado" (`UCI_LimitStrength=true`), no controle de tempo indicado. Não é Elo CCRL nem Elo humano: a wiki do Stockfish ancora essa escala no CCRL 40/4 com tempo longo, e as nossas partidas são curtas. A margem "±" é metade do intervalo de confiança de 95%.

## Elo atual (Fase 0, Windows 11, i3-9100, 3 partidas em paralelo)

Motor no commit `66cbe2f` (versão 0.5). Stockfish 19 oficial (`sf_19`), `Threads=1`, `Hash=16`, `Move Overhead=20`. fastchess 1.8.3, livro `8moves_v3`, 2 s + 0,03 s por lance, 100 partidas por nível (pares com cores trocadas). Comando: `mingw32-make elo SF_ELO=<nível> SF_ROUNDS=50 SEED=11`. Log: `tools/medicoes/logs/fase0-escada-sf19-2000-2100-2+0.03-s11.log`.

| Stockfish 19 em | Resultado (V=D) | Placar | Diferença (±95%) | Elo do Mapinguari |
|---|---|---|---|---|
| `UCI_Elo` 2000 | +41 =9 −50 | 45,5% | −31 (±69) | 1969 |
| `UCI_Elo` 2100 | +43 =6 −51 | 46,0% | −28 (±73) | 2072 |
| **Combinado** (média ponderada pelo inverso da variância) | 200 partidas | | | **≈ 2018 ±50** |

- **Estouros de tempo: 2 em 200 partidas, ambos do Mapinguari** (os dois jogos da mesma abertura, "Round 48" do nível 2000, 52 ms e 22 ms acima do relógio). Contam como derrota no resultado acima. **Classificação provável: F10 do relatório do `grill:roast`** (quiescência sem poda e profundidade 1 que nunca aborta). Evidência: no PGN, lances que terminaram na profundidade 1 gastaram **0,95 s (`23.b4`) e 0,46 s (`29.Ra1`)**, enquanto uma iteração de profundidade 1 leva ~3 ms; havia damas e um peão passado. Não confirmado: a posição não foi reproduzida, e o agendador do Windows com 3 partidas em paralelo não está descartado. Corrigir F10 antes dos SPRT da Fase 2.
- **As opções chegaram ao Stockfish:** com o log de rastreio do fastchess (`-log level=trace`), conferi em 2 partidas que `Threads 1`, `Hash 16`, `Move Overhead 20`, `UCI_LimitStrength true` e `UCI_Elo 2100` foram enviadas, sem erro de opção desconhecida. Os placares quase iguais dos dois níveis (45,5% e 46,0%) são ruído de 100 partidas (±70), não opção ignorada.
- **Contra engines abertas de força conhecida: pendente.** O prompt pede esse segundo juiz além do Stockfish, e o Stockfish limitado tem escala própria (ver "Escala"). Falta escolher uma engine perto de 2000 na lista CCRL Blitz, com binário para Windows e licença que permita baixar, e pedir o aval do usuário para baixar.
- O Stockfish não estourou o tempo em nenhuma partida (se estourasse, a rodada seria descartada).
- Comparação com a medição antiga (outro computador, `tools/medicoes/fase7.md`): ≈ 2060 ±50. A diferença de 42 é de 1,2 desvio da diferença entre as duas medidas, então **não há evidência de mudança**. Máquina, sistema, ferramenta e controle de tempo mudaram, então também não se pode dizer que são iguais.

## Medidor validado (fastchess + SPRT)

O SPRT usado: `elo0=0 elo1=5 alfa=beta=0,05 model=logistic` (limites do LLR ±2,94). Log: `tools/medicoes/logs/fase0-sanidade-sprt.log`.

| Teste | Esperado | Obtido |
|---|---|---|
| Motor com 40.000 nós contra o mesmo com 10.000 | aceitar H1 | **H1 aceito**, +271 ±39 (426 partidas) |
| Motor com 10.000 nós contra o mesmo com 40.000 | aceitar H0 | **H0 aceito**, −274 ±40 (420 partidas) |
| Mesmo binário contra uma cópia, 1+0,01 s, 200 partidas | nenhum H1 | −5 ±43, LLR −0,08, sem H1, sem estouro de tempo nem lance ilegal |
| 40.000 contra 40.001 nós | nenhum H1 | H0 aceito, mas **degenerado**: o limite de nós só é conferido a cada 1.024 nós, então as duas buscas são idênticas |

## Medidas desta máquina que não são Elo

| Medida | Resultado |
|---|---|
| Perft `quick` e `full` | 30 de 30 e 36 de 36 corretos (28 s) |
| Perft `deep` (valores da CPW) | **5 de 5 corretos** em 1 min 45 s: startpos d7 = 3.195.901.860; Kiwipete d6 = 8.031.647.685; pos3 d7 = 178.633.661; pos4 d6 = 706.045.033; pos6 d6 = 6.923.051.137. Log: `fase0-perft-deep.log` |
| `bench` (8 posições, profundidade 7, Hash 16 MB) | **7.620.255 nós**, ~2,9 M nós/s, 1 thread |
| Stockfish 19, `bench 16 1 10` | 453.169 nós, 435 mil nós/s |

O `bench` é a assinatura da busca: qualquer mudança que não deveria alterar a busca tem de manter 7.620.255. Toda mudança proposital da busca deve registrar o novo valor no commit.

## Histórico (outro computador, container Linux, ferramenta `chess-tools`)

Medido antes do prompt Mapinguari v2. Fonte: `tools/medicoes/` e `HANDOFF.md`.

| Versão | Adversário | Controle | Partidas | Resultado | Fonte |
|---|---|---|---|---|---|
| motor da meta 2 | Stockfish 19, `UCI_Elo` 1750 | 2000+30 ms | 100 | 46,0%, −28 (IC −92 a +34) | HANDOFF, "Resultado da meta 4" |
| `tt1` (TT + PVS + repetição) | `base` (sem TT) | 1000+20 ms | 400 | **+164** (IC +135 a +196) | `tools/medicoes/fase5.md` |
| avaliação ajustada com partidas do Lichess | Stockfish 19, `UCI_Elo` 2000 e 2100 | 2000+30 ms | 100 + 100 | **≈ 2060 ±50** (antes ≈ 1930) | `tools/medicoes/fase7.md` |

Livro de aberturas do Lichess (Elo ≥ 2300): −7 (IC −35 a +21) em 400 partidas, **rejeitado** pelo protocolo (`fase6.md`).

## Marcos do prompt

| Marco | Critério | Estado |
|---|---|---|
| M1 | +150 Elo sobre a Fase 0 (busca) | não começou (base: ≈ 2018 ±50, `bench` 7.620.255) |
| M2 | NNUE própria vence a avaliação clássica no SPRT | não começou |
| M3 | Empata ou vence 1.000 partidas contra Stockfish a 2800 | não começou (hoje ≈ 2018, uns 780 abaixo) |
| M4 | A menos de 100 Elo do Stockfish 19 completo, mesma máquina e tempo | não começou |
| M5 | Vence os bots mais fortes do chess.com | não começou |

## Fase 1: estudo das engines (juiz externo da pesquisa)
Não há Elo novo do Mapinguari nesta fase: ela não mexeu no motor. O resultado medido é o da pesquisa, conferido contra o código e os SPRT das próprias engines (detalhes em `docs/research/sintese.md`).

| Conferência | Resultado |
|---|---|
| Citações de código nas 9 notas, contra o commit fixado de cada engine | **200/200** |
| Elo escrito como `valor [hash]` ou `hash … valor ±margem`, contra a mensagem do commit ou o TSV | **154/154** |
| Amostra semântica (3 por nota, feita por Claude, não é juiz externo): a linha sustenta a frase | 20/24 por inteiro, 4/24 em parte (corrigidas) |

O verificador não cobre números sem hash (por exemplo, valores de artigos). A previsão de Elo de cada ideia para o Mapinguari está em `docs/research/sintese.md`, marcada como estimativa; as metas M1 a M5 só valem com o SPRT das fases seguintes. Reproduzir: `tools/pesquisa/LEIAME.md`.
