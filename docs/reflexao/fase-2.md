# Reflexão da Fase 2: busca (alfa-beta moderna)

Escrita em 2026-12-20, antes de mexer em `engine/src/search.cpp`.

**Ponto de partida, conferido hoje.** `search.cpp` tem 416 linhas: tabela de transposição, PVS, quiescência e repetição. Não tem lance nulo, LMR, killers, history, poda por futilidade, aspiration, SEE, singular, probcut nem threads. O binário da Fase 0 (`66cbe2f`) foi compilado com `scripts/build_version.sh` em 23 s e dá `bench` = 7.620.255 nós, igual ao registrado; o HEAD da `fase-5` (`c03027b`) difere dele só pelo F10 (`search.cpp`, −3 linhas) e pelo F24 (`uci.cpp`, +1 linha), com o mesmo `bench` (conferido em 2026-12-21 com `git diff 66cbe2f HEAD -- engine/src`). **Correção:** a primeira versão desta frase dizia "idêntico", e estava errada. Elo de partida: ≈ 2018 ±50 (`docs/elo.md`).

## 1. O que um profissional de ponta faria que eu não pedi?

- **Consertar o relógio antes de medir qualquer ideia.** Dois estouros de tempo em 200 partidas (lances de 0,95 s e 0,46 s na profundidade 1) contam como derrota e contaminam todo SPRT. Causa provável: F10; não reproduzida. F9 e F16 também mudam a saída da busca, então entram antes e regravam `search_baseline.txt`.
- **Medir o próprio medidor no controle de tempo real**: o mesmo binário contra uma cópia, 8+0,08, sem H1 e sem estouro. Na Fase 0 isso foi feito a 1+0,01 (−5 ±43).
- **Não somar ganhos de SPRTs.** Cada aceite é viesado para cima. O número do M1 vem de um match final contra `66cbe2f`, com intervalo.
- **Rodar um teste barato antes de cada SPRT**: um conjunto de posições táticas com **nós fixos** (corrigido em 2026-12-21: com profundidade fixa, toda poda nova daria alarme falso). Ele pega parte dos defeitos de busca antes de gastar horas de partidas; o alcance medido está em `docs/ambiente.md`, seção 5.

## 2. Qual material bruto usar, em vez do digerido?

- Os **testes de SPRT que aceitaram cada ideia**, com link, já listados em `docs/research/` (Fishtest do Stockfish, OpenBench de Berserk, Caissa e outras). Os que não têm link ficam "não verificado".
- Os **comentários de ganho no código aberto**: "~249 elo" para LMR de lances quietos e "~42 elo" para poda por SEE. São comentários de autor, não medição. Servem para ordenar, não para prometer.
- As páginas do Chess Programming Wiki para o que as notas cobrem pouco: como indexar o history de continuação e delta pruning. **Feito em 2026-12-21:** `docs/research/historico-continuacao-e-delta.md` (corrige a contagem anterior: o history de continuação já aparecia em `obsidian.md` e `stockfish.md`).
- Posições de teste: **WAC obtido em 2026-12-21** com o aval do usuário, fora do repositório (`Tools/wac/`, origem e SHA-256 em `docs/ambiente.md`).

## 3. Métodos e ferramentas

- **Medição:** fastchess 1.8.3, SPRT `elo0=0 elo1=5`, modelo `logistic`, 8+0,08, **5 partidas em paralelo** (o PC mudou em 2026-12-21: Ryzen 5 5600X, 6 núcleos e 12 threads, 16 GB; 5 = núcleos físicos menos 1, nunca 12 com SMT; o i3-9100 usava 3), livro `UHO_Lichess_4852_v1.epd`, semente fixa (`mingw32-make sprt OLD=...`). Vale para a fase inteira; mudar no meio invalida a comparação. **Custo no pior caso** (Elo verdadeiro entre as duas hipóteses, fórmula de Van den Bergh conferida na Fase 5, T = 1.046.535·(1−d)/Δ², com d a proporção de empates). O teste nulo do Mapinguari teve 21 empates em 200 partidas, **d ≈ 0,105** (a 1+0,01 s; a 8+0,08 s pode ser maior): `[0,5]` ≈ **37 mil** partidas, `[0,3]` ≈ **104 mil** e `[0,10]` ≈ 9,4 mil. Com 50% de empates seriam 21 mil, 58 mil e 5,2 mil. Logo `elo1=3` está fora do alcance deste PC. Só ganhos grandes (lance nulo, LMR) se resolvem aqui; refinos de +1 a +3 Elo ficam sem decisão. **Medido em 2026-12-21 neste PC** (teste nulo, mesmo binário contra ele mesmo, 200 partidas, `tools/medicoes/logs/fase2-nulo-8+0.08-c5-200p-s1.log`): 13 min 12 s = **≈ 909 partidas por hora**; **43 empates em 200 (d = 21,5%)** a 8+0,08 (era 10,5% a 1+0,01); **0 estouros de tempo** (confirma o F10 aqui); resultado −19,1 ±24,6 Elo (o zero está dentro do intervalo). Com d = 0,215 e a mesma fórmula: `[0,5]` ≈ **33 mil** partidas no pior caso (≈ 36 h), `[0,3]` ≈ **91 mil** (≈ 100 h), `[0,10]` ≈ 8,2 mil (≈ 9 h). Só ganhos grandes se resolvem; ganhos de +40 Elo ou mais terminam em dezenas de minutos.
- **Ordem das ideias** (ganho esperado por custo, e o que cada uma exige): **lance nulo primeiro** (mudei a ordem em 2026-12-21: a `sintese.md` o dá com custo P, sem dependência e previsão de +40 a +100 Elo, então o SPRT resolve rápido e valida o caminho de medição), depois killers e history, LMR, RFP/futilidade (razoring fica de fora: a síntese o descarta), aspiration, SEE com delta pruning, countermoves e continuation history, singular, probcut. **Lazy SMP por último:** ele toma os núcleos que o SPRT usa para partidas em paralelo, e o `bench` precisa continuar com uma thread para servir de assinatura entre PCs.
- **Cada ideia:** teste vermelho primeiro (`tdd`), `blast-radius` antes de tocar na busca, um commit, um SPRT, `bench` novo registrado.
- **Refinos de +1 a +3 Elo** das notas (por exemplo +1,94 e +1,65) não resolvem em SPRT [0,5] com o nosso poder de fogo. Ficam fora até a base estar completa.
- **Limite da máquina:** TSan não existe aqui; a correção das threads só se prova em Linux (já anotado em F3). Velocidade do SPRT: ≈ 909 partidas/hora neste PC (medida, ver acima).

## 4. Quem, além de mim e do usuário, mostra que está certo?

- **SPRT por ideia** (fastchess), sempre contra o binário do commit anterior.
- **Match final contra `66cbe2f`**, com intervalo de confiança: é o número do M1 (+150 Elo).
- **Escada contra o Stockfish 19** (`mingw32-make elo`), para voltar à escala `UCI_Elo` do `docs/elo.md`. A engine aberta de força conhecida continua pendente da Fase 0.
- **Perft publicado** (`mingw32-make perft-deep`) depois de qualquer mudança em geração de lances; só a busca muda, mas o teste custa 1 min 45 s.
- **WAC** (`tools/medicoes/wac.py`) como teste de fumaça, não como critério de aceite.

**Pronto quando:** o M1 medido e registrado em `docs/elo.md` com intervalo, o `bench` novo no `HANDOFF.md`, e cada técnica aceita ou rejeitada com o LLR do seu SPRT.
