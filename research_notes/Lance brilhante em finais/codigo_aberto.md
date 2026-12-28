# Detecção de lance Brilhante em projetos de código aberto, com foco em finais

Data da pesquisa: 2026-12-26. Todo código citado foi lido no branch padrão de cada repositório, na data acima, via API e arquivos brutos do GitHub. Trechos e números de linha são desse momento.

## O que foi lido de fato (e o que não foi)

| Projeto | Licença (confirmada) | Lógica Brilhante lida? |
|---|---|---|
| WintrCat/wintrchess | GPL-3.0 (API do GitHub) | Sim: `shared/src/lib/reporter/classification/brilliant.ts`, `classify.ts`, `utils/criticalMove.ts`, `utils/pieceSafety.ts` (parcial), `utils/dangerLevels.ts` (parcial) |
| WintrCat/freechess | NOASSERTION (a API não identificou; o arquivo LICENSE não foi aberto) | Sim: `src/lib/analysis.ts`, linhas 159 a 240. O helper `isPieceHanging` não foi lido |
| franciscoBSalgueiro/en-croissant | GPL-3.0 (API do GitHub) | Só busca por texto. Não há classificação automática de Brilhante (ver abaixo) |
| Analisador em Hugging Face (`Fu01978/Chess_Analyzer/analyzer.py`) | Não verificada | Sim, trechos: linhas 5, 275 a 300, 339 a 375. `check_sacrifice` (linhas 140 a 210) não foi lido por completo |
| Pawn Appetit | Não verificada | Não. O código não foi localizado |
| Chessigma | Não verificada | Não. Apareceu só como resultado de busca (chessigma.com/benchmarks/brilliant) |
| Lichess (lila) | Não verificada | Não verificado |
| arXiv 2406.11895 (Predicting User Perception of Move Brilliance in Chess) | Artigo | Só o resumo do resultado de busca. Não foi lido |

Nenhuma issue do GitHub sobre falsos Brilhantes em finais foi encontrada. As buscas só devolveram blogs e fóruns.

---

## Pergunta 1: quais projetos abertos implementam classificação Brilhante?

### Takeaway
Dois projetos têm classificação Brilhante automática com código lido: WintrChess (sucessor do freechess) e o freechess original. O analisador do Hugging Face também tem uma, em Python. En Croissant tem o rótulo "Brilhante", mas só como anotação manual, sem detecção automática.

### Cited Findings
- WintrChess classifica Brilhante em `shared/src/lib/reporter/classify.ts`, linhas 67 a 71. A condição é: `opts.includeBrilliant && classifValues[classification] >= classifValues[Classification.BEST] && considerBrilliantClassification(previous, current)`. O lance só vira Brilhante se já for classificado como Melhor ou acima. Fonte: [WintrChess classify.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classify.ts)
- No WintrChess, antes de tudo, `classify.ts` linhas 37 a 50 devolvem Forçado se há no máximo 1 lance legal, Teoria se a abertura é reconhecida, e Melhor em xeque-mate. Fonte: mesmo arquivo.
- freechess (`src/lib/analysis.ts`, linhas 159 a 190): o teste só roda quando o veredito é Melhor (linha 160). Ele exige `absoluteEvaluation >= 0`, `!winningAnyways` e que o lance não seja promoção (linha 168). Depois pula o lance se a posição anterior estava em xeque (linha 171). Fonte: [freechess analysis.ts](https://github.com/WintrCat/freechess/blob/master/src/lib/analysis.ts)
- En Croissant: a palavra "brilliant" aparece só em `src/utils/annotation.ts` (rótulo "Brilliant", linha com `name: "Brilliant"`), em `src/state/keybinds.ts` (atalho tecla 1) e em `src/components/boards/BoardAnalysis.tsx` (linha 153, `setAnnotation("!!")`). São anotações que o usuário coloca. A flag `is_sacrifice` existe em `src-tauri/src/chess.rs` (linhas 459, 554, 616) e vai para `MoveAnalysis` em `src/bindings/generated.ts` (linha 544), mas não gera o rótulo Brilhante. Não li como essa flag é calculada. Fonte: [en-croissant chess.rs](https://github.com/franciscoBSalgueiro/en-croissant/blob/master/src-tauri/src/chess.rs)
- Analisador em Python (Hugging Face), `analyzer.py` linha 5: a ordem de rótulos é Livro → Brilhante → Ótimo → Erro → Melhor → Excelente → Bom → Imprecisão → Erro → Capivarada. A função de classificação está nas linhas 339 a 371. Fonte: [analyzer.py](https://huggingface.co/spaces/Fu01978/Chess_Analyzer/blob/main/analyzer.py)

### Inferences
- A forma mais comum é: "é o melhor lance (ou quase) + algo de material é sacrificado + a posição continua boa". Os três projetos seguem essa ideia com nomes de condições diferentes.
- En Croissant não é um caso de "Brilhante automático com falso positivo em finais", porque não há detecção automática para ter falso positivo.

### Gaps
- Pawn Appetit, Chessigma e lila não foram lidos. Não é possível afirmar como fazem a detecção.
- O código de detecção do arquivo `checkSacrifice` do analisador Python não foi lido por completo.

---

## Pergunta 2: condições de detecção de sacrifício, limiares de chance de vitória, cortes de "já ganhando"

### Takeaway
Os três projetos com código lido detectam sacrifício por "peça que ficaria pendurada após o lance", não por SEE (avaliação estática de trocas) completa. Os cortes de "já ganhando" são 700 cp (freechess e WintrChess) e 0,97 de valor esperado (Python). Nenhum deles usa chance de vitória com uma curva fixa como o nosso `winChance`.

### Cited Findings

**freechess (`src/lib/analysis.ts`, linhas 163 a 194):**
- Corte de "já ganhando": `winningAnyways = (absoluteSecondEvaluation >= 700 && topMove.evaluation.type == "cp") || (topMove.evaluation.type == "mate" && secondTopMove.evaluation.type == "mate")` (linhas 163 a 166). Fonte: [freechess analysis.ts](https://github.com/WintrCat/freechess/blob/master/src/lib/analysis.ts)
- Condição de sacrifício: `absoluteEvaluation >= 0 && !winningAnyways && !position.move.san.includes("=")` (linha 168). Promoção nunca é Brilhante.
- Ignora peças do próprio lado de tipo rei e peão (linha 180: `if (piece.type == "k" || piece.type == "p") continue;`). Em final de peões, sacrifício de peão nunca vira Brilhante aqui.
- Se a peça capturada no lance é de valor maior ou igual ao da peça candidata, ela não conta como sacrifício (linhas 184 a 186: `if (pieceValues[lastPiece.type] >= pieceValues[piece.type]) continue;`).
- "Pendurada" = `isPieceHanging(lastPosition.fen, position.fen, piece.square)` (linha 189). A definição da função não foi lida.
- Descarta se alguma captura da peça deixa uma peça inimiga de valor igual ou maior também pendurada, ou dá mate em 1 (linhas 196 a 240). Para peças de valor 5 ou mais (torre), não é descartado pelo mate em 1 (linhas 233 a 237).

**WintrChess (`shared/src/lib/reporter/utils/criticalMove.ts`, linhas 17 a 39):**
- Corte "já ganhando": se a segunda melhor avaliação subjetiva é cp e ≥ 700, descarta (linhas 20 a 24). Se não há segunda avaliação, usa a avaliação do próprio lance (linhas 26 a 29).
- Posição perdida: se a avaliação subjetiva do lance jogado é < 0, descarta (linha 33).
- Descarta promoção em dama (linha 36) e lance que escapa de xeque (linha 39).

**WintrChess (`shared/src/lib/reporter/classification/brilliant.ts`, linhas 16 a 73):**
- Passos, em ordem:
  1. `isMoveCriticalCandidate` (linha 20).
  2. Promoção nunca é Brilhante (linha 23).
  3. Calcula as peças "inseguras" (`getUnsafePieces`) antes e depois do lance.
  4. Se o lance não dá xeque e reduz o número de peças inseguras, descarta. Isso é "mover uma peça para a segurança" (linhas 38 a 41).
  5. Descarta se toda peça insegura tem `hasDangerLevels` (contra-ameaça de igual ou maior valor) (linhas 44 a 52).
  6. Peças presas (`isPieceTrapped`): descarta se todas as peças inseguras estão presas, se a peça movida estava presa, ou se o número de peças presas caiu (linhas 54 a 70).
  7. Retorna verdadeiro se restou pelo menos uma peça insegura (linha 72).
- Segurança de peça, `utils/pieceSafety.ts` (linhas 12 a 56, lido em parte): uma peça com atacante direto de valor menor é insegura (linhas 34 a 38). Peça com número de atacantes menor ou igual ao de defensores é segura (linhas 41 a 43). Exceção: troca "decimal" de torre por duas peças menores é segura (linhas 24 a 31).

**WintrChess (`shared/src/lib/reporter/classify.ts`, linhas 49 a 58):**
- Xeque-mate sempre Melhor. Lance igual ao melhor da análise é Melhor. Demais casos vão para `pointLossClassify`.

**Analisador Python (`analyzer.py`, linhas 349 a 371):**
- `already_winning = player_ep_before >= 0.97`.
- `lands_well = player_ep_after >= 0.45`.
- Caminho: `if lands_well and (not already_winning or ep_jump >= 0.15)`. Ou seja: se já estava quase ganho (≥ 0,97), só é Brilhante quando a chance sobe pelo menos 0,15.
- Material: `_net_exchange` (linhas 275 a 300). `0 <= net <= 2` vira Ótimo (Great), não Brilhante. Net < 0 ou ≥ 3 é Brilhante.
- O comentário da linha 279 diz "1 ≤ ganho ≤ 2 → ganho pequeno, rebaixa para Ótimo".

**Nosso projeto (`app/src/labels.js`, linhas 31 a 41 e 75 a 79), para comparação:**
- `maxLoss: 0.02` (perda em chance de vitória contra o melhor lance).
- `minGap: 0.03` (melhor que o melhor outro lance em chance).
- `minSacrifice: 2` (perda líquida de material em unidades de peão, depois da troca).
- `minPiece: 3` (o que o adversário pode tomar é ao menos uma peça menor).
- `maxAlreadyWon: 0.80` (em chance de vitória de outro lance, não em cp).
- `minPosition: 0.45` (chance depois do lance).
- `winChance` = 1 / (1 + 10^(−cp/400)), em `labels.js` linhas 51 a 54.

### Inferences
- 700 cp no freechess e WintrChess: com a curva de `winChance` do nosso projeto, 700 cp dá cerca de 0,98. O nosso corte de 0,80 equivale a cerca de 241 cp, bem mais rígido: uma posição com 241 a 700 cp (chance de 0,80 a 0,98) já é "ganha" para o freechess e o WintrChess, mas não para o nosso código. Vale registrar como diferença real, não como erro. Cálculo: winChance(cp) = 1/(1+10^(-cp/400)).
- O analisador Python tem um critério extra que nós não temos: mesmo com posição quase ganha, o lance pode ser Brilhante se a chance sobe 0,15 ou mais (exemplo dado no próprio comentário: sacrifício de bispo num ataque que leva a mate).
- Nosso projeto usa uma regra de material mais explícita (perda líquida de pelo menos 2 peões). O analisador Python usa "net < 0" ou "net ≥ 3" e rebaixa 0 a 2. São regras parecidas, mas os limites diferem.

### Gaps
- `isPieceHanging` (freechess) não foi lido. Não sei a definição exata de "pendurada".
- `getUnsafePieces`, `hasDangerLevels` e `isPieceTrapped` do WintrChess foram lidos só em parte. As condições exatas estão descritas acima com as linhas lidas.
- Não há limiar de avaliação de tablebase nem de "apenas lance" (only move) em nenhum dos projetos lidos.

---

## Pergunta 3: tratamento diferenciado de finais

### Takeaway
Nenhum dos projetos com código lido tem um ramo específico para final. Não há contagem de material para "é final", nem consulta de tablebase, nem detecção de zugzwang ou de "único lance" (only move). A proteção contra falsos positivos em final vem de regras gerais: corte de "já ganhando", exclusão de peões e reis como sacrifício, exclusão de promoção, e a regra "peça de valor ≥ torre continua Brilhante mesmo se a captura der mate em 1".

### Cited Findings
- WintrChess, `shared/src/lib/reporter/classification/critical.ts`, linha 23: comentário "A critical move cannot be a capture of free material" (um lance crítico não pode ser captura de material de graça). A busca por "endgame", "tablebase", "insufficient", "material", "zugzwang" e "only move" em todo `shared/` retornou só este comentário. Fonte: [WintrChess critical.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classification/critical.ts)
- freechess: sem ramo de final. A proteção é o corte de 700 cp e a exclusão de peões e reis (linha 180). Fonte: [freechess analysis.ts](https://github.com/WintrCat/freechess/blob/master/src/lib/analysis.ts)
- Analisador Python: o corte de "já ganhando" é 0,97 em valor esperado. Não há ramo de final. Fonte: [analyzer.py](https://huggingface.co/spaces/Fu01978/Chess_Analyzer/blob/main/analyzer.py)
- En Croissant: tem "Tablebase" na interface (`src/components/panels/analysis/TablebaseInfo.tsx`, que consulta a API de tablebase do Lichess via `src/utils/lichess/api`) e um rótulo de fase "Final" no gráfico de avaliação (`src/components/common/EvalChart.tsx`, linhas 145 a 176). Mas esses recursos não entram na classificação de lances. Fonte: [en-croissant](https://github.com/franciscoBSalgueiro/en-croissant)

### Inferences
- Em final, o risco de falso Brilhante vem de dois casos. (a) Posição já ganha, com avaliação alta; o corte de 700 cp ou 0,97 barra. (b) Sacrifício de peão, que o freechess ignora de propósito (linha 180), mas que o WintrChess e o nosso código não excluem explicitamente. Vale checar se o nosso `minPiece: 3` já barra peão (valor 1), o que indica que sim, por construção.
- A regra "torre ou mais continua Brilhante mesmo se a captura der mate em 1" (freechess, linhas 233 a 237) é a única regra que lida com ponta de mate. Num final de torre, isso pode produzir Brilhante onde um motor forte veria só uma troca.
- Uma opção que nenhum projeto lido usa, mas que é candidata para o nosso caso: um teste de "único lance" (only move) com tablebase para finais com até 7 peças (as tablebases do Lichess cobrem isso). Isto é hipótese minha, não achado de código, e deve ser tratada como tal.

### Gaps
- Não encontrei issue no GitHub sobre falsos Brilhantes em finais. Não é possível dizer se o problema foi relatado.
- Não verifiquei se o WintrChess ou o freechess têm testes com posições de final.
- Não li o artigo arXiv 2406.11895.

---

## Achados para o nosso projeto (inferências, não verificadas no nosso código)

1. O nosso `BRILLIANT.minPiece: 3` já exclui sacrifício de peão, por valor. Isso é equivalente a `pieceValues ≥ 3` do freechess, sem o caso especial de rei e peão.
2. Não temos regra de "posição já ganha com outro lance" em cp fixo. Usamos chance de vitória (0,80, ≈241 cp). Os outros usam 700 cp (≈0,98) ou 0,97 de valor esperado. Se houver falsos positivos em finais com vantagem enorme, o corte mais alto dos outros projetos pode ser a primeira coisa a comparar.
3. Não temos a exceção de "torre ou mais" do freechess. Isso é uma diferença de design, não um bug.
4. A regra "perda de material ≥ 2 peões" do nosso projeto é mais explícita que a do analisador Python ("net < 0 ou ≥ 3").

Nada disso foi testado no nosso código. Antes de mudar qualquer limiar, é preciso reproduzir um falso positivo de final no nosso motor.

## Licenças

- WintrChess: GPL-3.0. Não copiar código. Só ler as condições para entender a lógica.
- freechess: licença não identificada pela API (NOASSERTION). Abrir o arquivo LICENSE antes de qualquer uso. Não copiar código.
- En Croissant: GPL-3.0.
- Analisador do Hugging Face: não verificada.
- Pawn Appetit, Chessigma, lila: não verificadas.

## Fontes

- [WintrChess classify.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classify.ts)
- [WintrChess brilliant.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classification/brilliant.ts)
- [WintrChess criticalMove.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/utils/criticalMove.ts)
- [WintrChess pieceSafety.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/utils/pieceSafety.ts)
- [WintrChess critical.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classification/critical.ts)
- [freechess analysis.ts](https://github.com/WintrCat/freechess/blob/master/src/lib/analysis.ts)
- [en-croissant chess.rs](https://github.com/franciscoBSalgueiro/en-croissant/blob/master/src-tauri/src/chess.rs)
- [analyzer.py (Hugging Face)](https://huggingface.co/spaces/Fu01978/Chess_Analyzer/blob/main/analyzer.py)
- [arXiv 2406.11895](https://arxiv.org/abs/2406.11895) (só resumo, não lido)
