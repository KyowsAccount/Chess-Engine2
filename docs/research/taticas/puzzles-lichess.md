# Puzzles do Lichess para medir ataque e defesa por tema

Fontes primárias: [database.lichess.org](https://database.lichess.org/) (página com o formato do CSV), [temas no site](https://lichess.org/training/themes), [arquivo de tradução lila](https://raw.githubusercontent.com/lichess-org/lila/master/translation/source/puzzleTheme.xml) (`translation/source/puzzleTheme.xml`, branch master, lido em 2026-12-24). O arquivo `lichess_db_puzzle.csv.zst` NÃO foi baixado.

## 1. Formato do CSV e convenção de FEN e lances

**Colunas** (citação exata de database.lichess.org): `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate`

**Convenção** (citação exata): "FEN is the position before the opponent makes their move." e "The position to present to the player is after applying the first move to that FEN." e "The second move is the beginning of the solution."

Ou seja: o primeiro lance de `Moves` é do adversário (o que cria a posição de tática); o solver começa no segundo lance. Moves em UCI.

Exemplo do próprio site: `00sO1,1k1r4/...,b8c7 e1a5 b7b6 f1d1,...,discoveredAttack master middlegame short` (o solver joga `e1a5` após `b8c7`).

Outras colunas (página do database): "Popularity is a number between 100 (best) and -100 (worst)" calculado como 100 * (upvotes - downvotes)/(upvotes + downvotes), com votos ponderados. "OpeningTags" só existe para puzzles que começam antes do lance 20. "DailyDate" é timestamp em ms, quando foi puzzle do dia.

## 2. Identificadores de tema (camelCase, campo Themes)

Fonte: a página oficial de temas (`lichess.org/training/themes`) e as chaves `name=` do `puzzleTheme.xml` do lila. Confirmado que todos abaixo existem como chave no XML, salvo indicado.

| Motivo (nome do usuário) | Identificador | Contagem no site |
|---|---|---|
| Fork | `fork` | 854.486 |
| Pin | `pin` | 393.929 |
| Skewer | `skewer` | 146.133 |
| Discovered attack | `discoveredAttack` | 335.717 |
| Discovered check | `discoveredCheck` | 108.802 |
| Double check | `doubleCheck` | 33.991 |
| X-ray | `xRayAttack` | 22.945 |
| Capturing the defender | `capturingDefender` | 44.063 |
| Attraction | `attraction` | 232.619 (rótulo "Advanced Attraction") |
| Deflection | `deflection` | 280.939 |
| Interference | `interference` | 23.961 |
| Clearance | `clearance` | 84.266 |
| Overloading | **não existe** (ver abaixo) | — |
| Hanging piece | `hangingPiece` | 257.685 |
| Trapped piece | `trappedPiece` | 75.103 |
| Sacrifice | `sacrifice` | 480.758 |
| Intermezzo | `intermezzo` | 80.495 |
| Mates (geral) | `mate`, `mateIn1`..`mateIn5`, `oneMove` | 2.019.773 (mate); 934.775 (mateIn1) |
| Back rank | `backRankMate` | 214.125 |
| Smothered | `smotheredMate` | 25.272 |
| f2/f7 | `attackingF2F7` | não confirmado (contagem não lida) |
| Exposed king | `exposedKing` | 194.034 |
| Zugzwang | `zugzwang` | 66.283 |
| Promotion | `promotion` | 154.938 |
| Underpromotion | `underPromotion` | 1.203 |
| En passant | `enPassant` | 9.093 |
| Defensive move | `defensiveMove` | 389.165 |
| Quiet move | `quietMove` | 267.125 |
| Endgame | `endgame` | 3.234.685 (fase; também `rookEndgame`, `pawnEndgame` etc.) |

Outros úteis: `advantage`, `crushing`, `equality`, `kingsideAttack` (561.340), `queensideAttack`, `oneMove`, `short`, `long`, `veryLong`, `master`, `superGM`, `middlegame`, `opening`.

**Motivos sem tema próprio no Lichess:** só **overloading** (sobrecarga). A descrição oficial do tema `interference` diz: "Sometimes also called "overloading"." Ou seja, o Lichess trata sobrecarga como sinônimo de `interference`, não como tag separada. Todos os outros motivos da lista existem.

Motivos da lista que **não** foram verificados como tema: nenhum além de overloading. "Trapped piece" e "x-ray" existem sob os nomes acima.

## 3. Uma solução só? (citação da página do database)

"All player moves of the solution are "only moves"." e "I.e. playing any other move would considerably worsen the player position." e "An exception is made for mates in one: there can be several. Any move that checkmates should win the puzzle."

Isto é uma **afirmação de gerador**, não verificada por nós. Para benchmark, é preciso checar: a tabela não garante unicidade para lances além de mate-em-1, e a checagem foi feita com Stockfish NNUE a 40 meganós.

## 4. Armadilhas conhecidas para benchmark

- **Tags automáticas e por votos.** Citação: "The resulting puzzles were then automatically tagged." e "Finally, player votes refine the tags and define popularity." Os temas podem estar errados ou incompletos. Não usar como verdade de terreno sem amostragem manual.
- **Temas não são disjuntos.** Um puzzle tem vários temas (ex.: `advantage attraction fork middlegame sacrifice veryLong`). Contar "fork" e "sacrifice" juntos dupla-conta.
- **Viés do gerador.** Os puzzles saem de partidas humanas, analisadas com Stockfish NNUE a 40 Mnós. Uma engine mais forte pode achar outra solução "só" válida, e o puzzle a daria como errada.
- **Rating por Glicko-2.** Citação: "each attempt to solve is considered as a Glicko2 rated game between the player and the puzzle." Rating é de humanos, não de engine. Usar faixa de rating para controlar dificuldade, não para medir força.
- **Viés de popularidade e de tempo de jogo.** Puzzles populares e de jogos rápidos/blitz dominam; mates-em-1 são 934 mil, mates raros (`balestraMate` 1.368) são pouco testados.
- **Contadores de lance no FEN.** Corrigido em 2026-12-24 contra o arquivo baixado: o CSV traz os contadores (ex.: `... b - - 0 24`). A frase "only contains pieces, active color, castling rights, and en passant square" vale para outro campo, não para o CSV. O histórico da partida (repetição) não está no problema.
- **Licença.** A página indica "Creative Commons CC0 license" para o banco de puzzles (há também CC BY-SA 4.0 para partidas, na mesma página). Confirmar a licença de cada dado usado antes de redistribuir.

## 5. Gerador (ornicar/lichess-puzzler)

README em `https://raw.githubusercontent.com/ornicar/lichess-puzzler/master/README.md`: diz que usa Stockfish e database.lichess.org para gerar candidatos, e um validador manual com revisão humana (score 0-5, rating, topics). É um README antigo de projeto; **não** confirmei se o código atual do gerador de tags é o mesmo. Marcado como **não confirmado**: o algoritmo exato de tagueamento (`automatically tagged`) e o código do tagger.

## Lacunas (não confirmado)
- Contagem exata de `attackingF2F7` (página mostra o nome, mas o número não foi lido).
- Se o arquivo CSV atual tem as mesmas colunas (a página diz "last updated on 2026-12-24"; o formato foi lido na mesma página).
- Código do tagger e critério de confiança das tags.
- Taxa de puzzles com solução única fora de mate-em-1 (não medida).
