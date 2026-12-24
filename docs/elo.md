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
| M1 | +150 Elo sobre a Fase 0 (busca) | **cumprido** (2026-12-23): +564 ±115 contra `66cbe2f` em 200 partidas (ver "M1" no fim) |
| M2 | NNUE própria vence a avaliação clássica no SPRT | **cumprido** (2026-12-23): +246 ±35 em 426 partidas (ver "Fase 3") |
| M3 | Empata ou vence 1.000 partidas contra Stockfish a 2800 | não começou (hoje ≈ 2730 ±43 na escada curta, uns 70 abaixo) |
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

## Fase 2: busca (PC novo: Ryzen 5 5600X, Windows 11)
**O PC mudou em 2026-12-21** (antes: i3-9100). Elo é da máquina: tudo abaixo é medido neste PC, 5 partidas em paralelo, 8+0,08, `Hash=16`, livro `UHO_Lichess_4852_v1.epd`, fastchess 1.8.3, semente 1. A escala `UCI_Elo` foi refeita neste PC no fim da fase (ver "Escada" abaixo): ≈ 2600 ±46.

**Régua do próprio medidor (teste nulo).** Mesmo binário (`c03027b`) contra ele mesmo, 200 partidas, `tools/medicoes/logs/fase2-nulo-8+0.08-c5-200p-s1.log`: −19,1 ±24,6 Elo (o zero cabe no intervalo), 71 e 86 vitórias de cada cor, **43 empates (21,5%)**, **0 estouros de tempo**, 13 min 12 s, **≈ 909 partidas/hora**. Custo de um SPRT `[0,5]` no pior caso com esse número de empates: ≈ 33 mil partidas (≈ 36 h); só ganhos grandes se resolvem aqui.

**Correções de base, sem SPRT.** F9 (material insuficiente), F16 (empates por regra antes da quiescência) e F21 (en passant só se capturável) são correções de regra, não ideias de busca. Um SPRT `[0,5]` não decide uma mudança neutra, e o custo seria de dezenas de horas. A evidência é outra: teste vermelho antes de cada uma, mutantes pegos, `perft-diff` contra o Stockfish 19 (290 posições, 0 divergências), fuzzing de 10 milhões de posições × 3 sementes com 0 violações. **O dano real, se existir, aparece no match final do M1.** Commits `a83c2d5` e `b6cdffe`.

**Ideias de busca**, cada uma contra o commit anterior (`mingw32-make sprt`, `elo0=0 elo1=5`, `alpha=beta=0,05`, modelo `logistic`). A previsão vem de `docs/research/sintese.md` (hipótese, nível D). O ponto estimado de um SPRT que parou cedo vem **inflado** (todo aceite é viesado para cima); não se somam os ganhos: o M1 sai do match final contra `66cbe2f`.

| # | Ideia | Previsão | Resultado do SPRT | Partidas | Decisão | Arquivo |
|---|---|---|---|---|---|---|
| 1 | Lance nulo (`b385aa5`; R = 3 + depth/4, `depth ≥ 3`, só com peça além de rei e peões) | +40 a +100 | **+101,3 ±24,7**, LLR 2,95 em (−2,94; 2,94), 335 V, 158 D, 131 E, Ptnml [17, 38, 96, 73, 88] | 624 | **aceito (H1)** | `tools/medicoes/logs/fase2-sprt-lance-nulo-b385aa5-contra-b6cdffe-c5-tc8+0.08-s1.log` |
| 2a | Killers, countermove e histórico butterfly (`1bbd0ab`, ADR 0006) | sem medição de introdução | **+107,0 ±24,8**, LLR 2,95 em (−2,94; 2,94), 319 V, 144 D, 123 E, Ptnml [15, 28, 97, 73, 80], 0 estouros | 586 | **aceito (H1)** | `tools/medicoes/logs/fase2-sprt-ideia2a-killers-historico-1bbd0ab-contra-9d97e3a-c5-tc8+0.08-s1.log` |
| 3 a 7 | Pacote num SPRT só (decisão do usuário): LMR, LMP, reverse futility, futility e SEE (`38531ce`) | cada ideia tinha a sua em `sintese.md`; previsões não se somam | **+390,7 ±44,1**, LLR 2,96 em (−2,94; 2,94), 349 V, 14 D, 51 E, Ptnml [0, 1, 14, 48, 144], 0 estouros | 414 | **aceito (H1)** | `tools/medicoes/logs/fase2-sprt-pacote-lmr-lmp-rfp-futility-see-38531ce-contra-1bbd0ab-c4-tc8+0.08-s1.log` |

`bench` (assinatura da busca, 1 thread): 7.620.255 (Fase 0) → 7.616.616 (F9, F16) → 7.493.922 (F21) → **3.324.716** (lance nulo) → **70.062** (pacote; `bench 13`: 1.987.419 nós) → **74.119** (a rede como padrão; `bench 13`: 1.987.736). Os nós caíram 56% com o lance nulo e os 6 lances do baseline não mudaram.

**Limites conhecidos desta rodada.** (1) A regra do lance nulo "só com peça além de rei e peões" não tem teste próprio: com o Stockfish 19 como juiz, só 1 de 400 finais de peões aleatórios distinguiu o mutante sem a regra, e de forma instável por profundidade. (2) O WAC como teste de fumaça só entrou depois desta rodada (`docs/ambiente.md`, seção 5). (3) O WebAssembly e o `app/` não foram reconstruídos (precisam de Linux e clang): o motor do site continua o antigo.

**O pacote (2026-12-23).** As cinco ideias entraram juntas, então não se sabe quanto cada uma dá. O teste rodou com 4 partidas em paralelo, e não 5, enquanto a mesma máquina instalava e compilava outras coisas: os dois lados sofreram a mesma carga e não houve estouro de tempo, mas as condições não são idênticas às das linhas de cima. O ponto estimado de um SPRT que para cedo vem inflado.

**M1, match final (2026-12-23).** `657378b` (mesma busca de `38531ce`) contra `66cbe2f`, 200 partidas, 8+0,08, 4 em paralelo, livro UHO, semente 1: **188 V, 3 D, 9 E (96,25%), +564 ±115 Elo**, Ptnml [0, 0, 3, 9, 88], 0 estouros. Log: `tools/medicoes/logs/fase2-m1-657378b-contra-66cbe2f-tc8+0.08-200p-s1.log`. O critério (+150) passa com folga. O número em si diz pouco: com placar de 96% a escala de Elo fica imprecisa, e partida contra a versão antiga do mesmo motor costuma exagerar o ganho que aparece contra outros adversários. Durante o match a máquina também rodava a busca de armadilhas, carga igual para os dois lados. O número absoluto está na escada abaixo.

**Escada contra o Stockfish 19 neste PC (2026-12-23).** Motor `8e88a08` (busca de `38531ce`), 2+0,03, livro `8moves_v3`, 4 em paralelo, semente 11, 100 partidas por nível, 0 estouros de tempo. Logs: `tools/medicoes/logs/fase2-escada-sf19-{2500,2700}-2+0.03-s11.log`.

| Stockfish 19 em | Resultado (V, D, E) | Placar | Diferença (±95%) | Elo do Mapinguari |
|---|---|---|---|---|
| `UCI_Elo` 2500 | 59, 34, 7 | 62,5% | +89 (±67) | 2589 |
| `UCI_Elo` 2700 | 28, 54, 18 | 37,0% | −92 (±64) | 2608 |
| **Combinado** (média ponderada pelo inverso da variância) | 200 partidas | | | **≈ 2600 ±46** |

A Fase 0 deu ≈ 2018 ±50 em outro computador, então a diferença mistura o motor e a máquina.

## Fase 3: a rede NNUE (2026-12-23)

Primeira rede própria, `(768 → 64)×2 → 1`, treinada com 10.075.842 posições (`engine/nets/README.md`). SPRT `[0, 5]`, mesmo binário nos dois lados (`052c275`), só o lado novo com a rede, 8+0,08, 4 em paralelo, livro UHO, semente 1:

| Teste | Resultado | Partidas | Decisão |
|---|---|---|---|
| `mapinguari-g1.mnue` contra a avaliação clássica | **+246 ±35 Elo**, LLR 2,95 em (−2,94; 2,94), 305 V, 45 D, 76 E, Ptnml [2, 7, 40, 57, 107], 0 estouros | 426 | **aceito (H1)** |

Depois disso a rede virou a avaliação padrão do motor (`c40343a`), dentro do executável: `bench` 74.119 (`bench 13`: 1.987.736 nós). O motor do site continuava com a clássica nessa data (passou a usar a rede em `5bc6c28`). Log do SPRT: `tools/medicoes/logs/fase3-sprt-nnue-n64-052c275-contra-052c275-c4-tc8+0.08-s1.log`. Na mesma máquina e posição, o motor busca 3,35 milhões de nós por segundo com a rede e 2,46 milhões sem (`bench 13`). O ganho medido é contra o próprio motor, e o ponto estimado de um SPRT que para cedo vem inflado.

**Escada contra o Stockfish 19 com a rede (2026-12-23).** `c40343a`, nas condições da escada anterior (2+0,03, `8moves_v3`, 4 em paralelo, semente 11, 100 partidas por nível), 0 estouros. Logs: `tools/medicoes/logs/fase3-escada-sf19-{2700,2900}-2+0.03-s11.log`.

| Stockfish 19 em | Resultado (V, D, E) | Placar | Diferença (±95%) | Elo do Mapinguari |
|---|---|---|---|---|
| `UCI_Elo` 2700 | 40, 37, 23 | 51,5% | +10 (±56) | 2710 |
| `UCI_Elo` 2900 | 18, 57, 25 | 30,5% | −143 (±67) | 2757 |
| **Combinado** (média ponderada pelo inverso da variância) | 200 partidas | | | **≈ 2730 ±43** |

No mesmo nível 2700, o motor sem a rede fez 37,0% e este fez 51,5%: cerca de 100 pontos contra um adversário de fora, menos que os +246 contra si mesmo. A média sobe de ≈ 2600 para ≈ 2730, mas as duas escadas usaram níveis diferentes, então a comparação no 2700 é a mais direta.

**Níveis do app com a rede (2026-12-24).** Remedidos com o motor do site (WebAssembly): o Máximo ficou em ≈ 2810 ±130 (30+3, 30 partidas). Não se compara direto com os ≈ 2730 acima, porque o relógio é outro. Tabela completa em `tools/medicoes/niveis.md`, seção 7.

## Fase 4: aprender com as pessoas (2026-12-23)

Explorador de aberturas e armadilhas, a partir de 600.000 partidas do Lichess de novembro de 2026 (CC0, sem bullet). Entre 9.193 posições com 60 partidas ou mais, o Mapinguari (300 mil nós) analisou 4.903 lances populares (50 partidas ou mais e 5% ou mais numa faixa de rating) e apontou 18 armadilhas (perda de 130 centipeões ou mais, deixando quem jogou pelo menos 100 atrás). O Stockfish 19 (600 mil nós) **confirmou 16 de 18 (89%)**. Isso mede quanto do que o Mapinguari aponta está certo, e não quantas armadilhas ele deixou passar. Os peões mostrados no site são a perda medida pelo Stockfish. A política humana (item b do prompt) não foi feita.
