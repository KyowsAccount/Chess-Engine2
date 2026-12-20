# Reflexão da Fase 2: busca (alfa-beta moderna)

Escrita em 2026-12-20, antes de mexer em `engine/src/search.cpp`.

**Ponto de partida, conferido hoje.** `search.cpp` tem 416 linhas: tabela de transposição, PVS, quiescência e repetição. Não tem lance nulo, LMR, killers, history, poda por futilidade, aspiration, SEE, singular, probcut nem threads. O binário da Fase 0 (`66cbe2f`) foi compilado com `scripts/build_version.sh` em 23 s e dá `bench` = 7.620.255 nós, igual ao registrado; `engine/src` do HEAD é idêntico ao dele. Elo de partida: ≈ 2018 ±50 (`docs/elo.md`).

## 1. O que um profissional de ponta faria que eu não pedi?

- **Consertar o relógio antes de medir qualquer ideia.** Dois estouros de tempo em 200 partidas (lances de 0,95 s e 0,46 s na profundidade 1) contam como derrota e contaminam todo SPRT. Causa provável: F10; não reproduzida. F9 e F16 também mudam a saída da busca, então entram antes e regravam `search_baseline.txt`.
- **Medir o próprio medidor no controle de tempo real**: o mesmo binário contra uma cópia, 8+0,08, sem H1 e sem estouro. Na Fase 0 isso foi feito a 1+0,01 (−5 ±43).
- **Não somar ganhos de SPRTs.** Cada aceite é viesado para cima. O número do M1 vem de um match final contra `66cbe2f`, com intervalo.
- **Rodar um teste barato antes de cada SPRT**: um subconjunto de posições táticas em profundidade fixa. Ele pega lance nulo quebrado (zugzwang) e mate errado vindo da TT antes de gastar horas de partidas.

## 2. Qual material bruto usar, em vez do digerido?

- Os **testes de SPRT que aceitaram cada ideia**, com link, já listados em `docs/research/` (Fishtest do Stockfish, OpenBench de Berserk, Caissa e outras). Os que não têm link ficam "não verificado".
- Os **comentários de ganho no código aberto**: "~249 elo" para LMR de lances quietos e "~42 elo" para poda por SEE. São comentários de autor, não medição. Servem para ordenar, não para prometer.
- As páginas do Chess Programming Wiki para o que as notas cobrem pouco: history de continuação (0 de 9 notas) e delta pruning (0 de 9).
- Posições de teste: **falta obter** um conjunto (WAC ou STS). Não está no repositório; baixar é decisão do usuário.

## 3. Métodos e ferramentas

- **Medição:** fastchess 1.8.3, SPRT `elo0=0 elo1=5`, modelo `logistic`, 8+0,08, 3 partidas em paralelo, livro `UHO_Lichess_4852_v1.epd`, semente fixa (`mingw32-make sprt OLD=...`). Vale para a fase inteira; mudar no meio invalida a comparação. **Custo no pior caso** (Elo verdadeiro entre as duas hipóteses, fórmula de Van den Bergh conferida na Fase 5, T = 1.046.535·(1−d)/Δ², com d a proporção de empates). O teste nulo do Mapinguari teve 21 empates em 200 partidas, **d ≈ 0,105** (a 1+0,01 s; a 8+0,08 s pode ser maior): `[0,5]` ≈ **37 mil** partidas, `[0,3]` ≈ **104 mil** e `[0,10]` ≈ 9,4 mil. Com 50% de empates seriam 21 mil, 58 mil e 5,2 mil. Logo `elo1=3` está fora do alcance deste PC. Só ganhos grandes (lance nulo, LMR) se resolvem aqui; refinos de +1 a +3 Elo ficam sem decisão. Velocidade em partidas por hora: ainda não medida.
- **Ordem das ideias** (ganho esperado por custo, e o que cada uma exige): killers e history, depois lance nulo, LMR, RFP/futilidade/razoring, aspiration, SEE com delta pruning, countermoves e continuation history, singular, probcut. **Lazy SMP por último:** ele toma os núcleos que o SPRT usa para partidas em paralelo, e o `bench` precisa continuar com uma thread para servir de assinatura entre PCs.
- **Cada ideia:** teste vermelho primeiro (`tdd`), `blast-radius` antes de tocar na busca, um commit, um SPRT, `bench` novo registrado.
- **Refinos de +1 a +3 Elo** das notas (por exemplo +1,94 e +1,65) não resolvem em SPRT [0,5] com o nosso poder de fogo. Ficam fora até a base estar completa.
- **Limite da máquina:** TSan não existe aqui; a correção das threads só se prova em Linux (já anotado em F3). Velocidade do SPRT em partidas por hora: **não medida**; medir no teste nulo.

## 4. Quem, além de mim e do usuário, mostra que está certo?

- **SPRT por ideia** (fastchess), sempre contra o binário do commit anterior.
- **Match final contra `66cbe2f`**, com intervalo de confiança: é o número do M1 (+150 Elo).
- **Escada contra o Stockfish 19** (`mingw32-make elo`), para voltar à escala `UCI_Elo` do `docs/elo.md`. A engine aberta de força conhecida continua pendente da Fase 0.
- **Perft publicado** (`mingw32-make perft-deep`) depois de qualquer mudança em geração de lances; só a busca muda, mas o teste custa 1 min 45 s.
- **Conjunto de posições táticas** como teste de fumaça, quando existir.

**Pronto quando:** o M1 medido e registrado em `docs/elo.md` com intervalo, o `bench` novo no `HANDOFF.md`, e cada técnica aceita ou rejeitada com o LLR do seu SPRT.
