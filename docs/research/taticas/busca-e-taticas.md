# Busca alfa-beta e táticas: o que foi medido

> Nota de um agente pesquisador. Conferidos depois na fonte (`gh api`): só os commits Berserk `04c2dc9da5` e Obsidian `d6e8ce878d`. O resto está **não conferido**: confira antes de mudar código por causa dele.

Pesquisa de 2026-12-24. Não repete `docs/research/sintese.md`, que cobre null move, LMR, LMP, RFP, futilidade, aspiração, TT, SEE, histórico, singular e ProbCut. Fontes livres (web, GitHub via `gh`). Os números vêm das mensagens de commit ou dos links de teste; quando a mensagem não traz número, está escrito "sem número".

Níveis: **A** medido na introdução, **B** ajuste, **C** texto ou fórum sem medição, **D** sem fonte.

## 1. Check evasions na quiescência

**Takeaway:** a medição mais limpa é da Berserk (gerar xeques quietos em QS nas profundidades baixas, +5,39 Elo). Evasões de xeque na QS aparecem em várias engines, mas quase sempre sem número na mensagem.

- Berserk, "Generate quiet checks in QS at early depths (#496)": +5,39 ±3,51 em 8+0,08 s (18.368 partidas, LLR 2,96) e +7,36 ±4,18 em 40+0,4 s (12.424 partidas, LLR 2,97). Nível A. [commit 04c2dc9da5](https://github.com/jhonnold/berserk/commit/04c2dc9da5)
- Obsidian, "In QS in check save depth 1": +0,81 ±0,87 em 10+0,1 s (156.636 partidas), LLR 1,57, abaixo do limite de aprovação (2,89). Nível A, fraco. [commit d6e8ce878d](https://github.com/gab8192/Obsidian/commit/d6e8ce878d)
- Obsidian, "Visit quiet ttmove in qsearch when in check": +2,48 ±3,86 em 8+0,08 s, LLR 1,09, não aprovado. [commit 4b4ff3e79f](https://github.com/gab8192/Obsidian/commit/4b4ff3e79f)
- Ethereal, "No longer jump into quiscence search while in check": sem número. Adiciona um ply de extensão quando já está em xeque e evita o salto para QS. [commit 08571b4ed2](https://github.com/AndyGrant/Ethereal/commit/08571b4ed2)
- Stockfish, "Introduce movecount pruning for qsearch()": a poda não se aplica a xeque, a quem está em xeque e a lances que dão xeque. STC e LTC com LLR ≥ 2,96 (aprovado), mas a mensagem não traz Elo. [commit d5f86b6359](https://github.com/official-stockfish/Stockfish/commit/d5f86b63597fdb25b8c670e42ca468c99ca95a74); [teste STC](https://tests.stockfishchess.org/tests/view/5f40581787a5c3c63d8f535f)
- Fórum, não verificado: um autor relatou "primeiro 2 ply de QS: xeques, promoções, capturas e evasões de xeque, conforme necessário", +7 Elo com margem larga, resultado preliminar. [TalkChess p=947721](https://www.talkchess.com/viewtopic.php?p=947721). Só vi o trecho de busca, não a página inteira.

## 2. Extensão de xeque e não podar/reduzir lances que dão xeque

**Takeaway:** as engines modernas tratam o xeque mais por não reduzir do que por estender. Não encontrei SPRT com Elo para a extensão de xeque isolada em nenhuma das engines lidas.

- Berserk, "Don't reduce while in check or giving check": nível A, mas a mensagem não tem número. [commit c1912162a0](https://github.com/jhonnold/berserk/commit/c1912162a0)
- Berserk, "Prune negative SEE checks in Quiesce (#25)": poda xeques com SEE negativo só na QS. Sem número na mensagem. [commit d2485d76b2](https://github.com/jhonnold/berserk/commit/d2485d76b2)
- Ethereal, "Added check extensions" (98492590f5) e depois "Remove check extensions and replaced with single reply or check evasion extensions with no cap" (f0d8541990): a engine trocou a extensão de xeque por extensão de resposta única (só quando há um lance legal). Sem número nas duas. [98492590f5](https://github.com/AndyGrant/Ethereal/commit/98492590f5); [f0d8541990](https://github.com/AndyGrant/Ethereal/commit/f0d8541990)
- Ethereal, "added check validation and check validation pruning" (22c18b7377): sem número. [commit](https://github.com/AndyGrant/Ethereal/commit/22c18b7377)
- Fórum, só trecho de busca, anedótico e antigo: um autor reportou que tirar a extensão de xeque ganhou Elo; outro reportou −10 Elo ao tirar todas as extensões de xeque no Crafty. [TalkChess p=664912](https://talkchess.com/viewtopic.php?p=664912); [TalkChess p=717669](https://www.talkchess.com/forum3/viewtopic.php?p=717669). Não abri as páginas.
- Chessprogramming wiki "Check Extensions": não consegui ler (o hook bloqueou o fetch). Gap.

## 3. Usar o resultado de uma iteração interrompida

**Takeaway:** a regra segura, pelo código da Stockfish, é atualizar o último lance completo só quando a iteração terminou. Usar o parcial só se o primeiro lance foi buscado até o fim com valor exato dentro da janela. A evidência de que o parcial causa erro é minha (nível D).

- Stockfish, `src/search.cpp` (master, 2482 linhas): `if (!threads.stop) { ... lastBestMovePV = rootMoves[0].pv; lastBestMoveScore = ...; }`. Uma iteração parada não sobrescreve o último lance completo. Também há `recover_aborted_multipv` quando a busca para no MultiPV. [arquivo](https://github.com/official-stockfish/Stockfish/blob/master/src/search.cpp)
- Stockfish, "Add UCI regression tests for recent stop-handling fixes" (22586d22a9): houve bugs de parada que ganharam teste de regressão. Sinal de que o tratamento é fácil de errar. [commit](https://github.com/official-stockfish/Stockfish/commit/22586d22a9)
- Chessprogramming wiki "Iterative Deepening" (trecho de busca): se a busca não termina, usa-se o lance da última iteração completa, e o lance anterior é buscado primeiro na próxima. [página](https://www.chessprogramming.org:443/Iterative_Deepening)
- Sem medição de Elo para essa escolha. Gap.

## 4. Verificação da null move

**Takeaway:** a Stockfish verifica só em profundidade alta. O código diz isso, mas não achei o commit com Elo da introdução ou da mudança de limiar.

- Stockfish, `src/search.cpp`, passo 10: a verificação roda com `depth ≥ 16` (`if (nmpMinPly || depth < 16) return nullValue;`). Se a null move acerta, a verificação é uma busca sem null move até `nmpMinPly`. [arquivo](https://github.com/official-stockfish/Stockfish/blob/master/src/search.cpp)
- Stockfish: depois vieram "Scale Null Move Pruning reduction dynamically" (9d4090e826) e "Reduce depth after a near-miss null move search" (96b1f64ec4). Não li os números dessas mensagens. Gap.
- Literatura, só trecho de busca: verificação não ajuda na Crafty (Hyatt) e, segundo Costalba, não tem a ver com zugzwang; o fórum diz o contrário para posições simples. [Null-move heuristic (Wikipedia)](https://en.wikipedia.org/wiki/Null-move_heuristic); [verified null-move pruning, arXiv 0808.1125](https://arxiv.org/pdf/0808.1125). Sem Elo.
- Obsidian, "Don't Update pins after NMP" (6c841ce876): não é verificação. Ignorar.

## O que isto muda para o Mapinguari

1. Medir primeiro (nível A, com número): xeque em QS nas profundidades baixas (Berserk) e a poda de movimentos em QS que não dão xeque (Stockfish). Custo P.
2. Parada: confirmar que a partida de web não troca o lance por um parcial sem a regra acima. Custo P, sem Elo, é teste de regressão.
3. Verificação da null move: medir só depois da null move da Fase 2 existir. Gap de número.
4. Extensão de xeque: sem número confiável nas oito engines lidas; só anedota de fórum.

## Lacunas

- Nenhum Elo de xeque isolado (extensão ou não reduzir) com link de SPRT.
- Chessprogramming "Check Extensions" e "Null Move Pruning": tentativas de fetch bloqueadas pelo hook; só trechos de busca.
- Berserk, Ethereal, Obsidian: várias mensagens de xeque sem número.
- Não compilei nem rodei nada. Os números são leitura de commit, como na síntese.
