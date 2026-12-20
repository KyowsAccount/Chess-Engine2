# Empates pelas regras da FIDE e como os motores os implementam

Origem: pesquisador (modelo Haiku), 2026-12-20, sem conectores pagos. As citações das Leis vêm do [Handbook da FIDE, E.01](https://handbook.fide.com/chapter/E012023) (edição em vigor desde 1/1/2023; não achei edição de 2026, o que não prova que não exista).

## O que as Leis dizem
- **5.2.1** (afogamento): empate quando quem joga não tem lance legal e o rei não está em xeque.
- **5.2.2** (posição morta): empate quando "neither player can checkmate the opponent's king with any series of legal moves". Automático. A Lei **não lista materiais**.
- **6.9**: quem perde por tempo perde, salvo se o adversário não puder dar mate por nenhuma sequência legal; então é empate.
- **9.2** (repetição, por reivindicação): a mesma posição pelo menos 3 vezes, "not necessarily by a repetition of moves". **9.2.3**: posições iguais se e só se o mesmo jogador tem a vez, as peças são as mesmas nas mesmas casas e os lances possíveis são os mesmos. Não são iguais se havia en passant possível ou se um direito de roque foi perdido.
- **9.3** (50 lances, por reivindicação): 50 lances de cada lado sem movimento de peão e sem captura.
- **9.6** (automático): a mesma posição 5 vezes, ou 75 lances de cada lado sem peão e sem captura. Mate no último lance tem precedência.
- Consequência: repetição é de **posição**, não do mesmo lance, e não precisa ser seguida. 50 lances = contador de meios-lances ≥ 100.

## Material insuficiente
A lista K×K, KB×K, KN×K e bispos todos da mesma cor é **prática das implementações**, não texto da FIDE. A referência lida é `has_insufficient_material` do [python-chess](https://github.com/niklasf/python-chess/blob/master/chess/__init__.py). KNN×K e KN×KN são ambíguos pela redação "any series" (o adversário poderia colaborar): decisão de projeto, **não verificado na FIDE**.

| # | FEN | Material | Morta? |
|---|---|---|---|
| 1 | `8/8/8/4k3/8/8/8/4K3 w - - 0 1` | K×K | sim |
| 2 | `8/8/8/4k3/8/8/8/3BK3 w - - 0 1` | KB×K | sim |
| 3 | `8/8/8/4k3/8/8/8/3NK3 w - - 0 1` | KN×K | sim |
| 4 | `5b2/8/8/4k3/8/8/8/2B1K3 w - - 0 1` | KB×KB, c1 e f8 escuras | sim |
| 5 | `8/5b2/8/4k3/8/8/8/2B1K3 w - - 0 1` | KB×KB, c1 escura e f7 clara | não |
| 6 | `8/8/8/4k3/8/B7/8/2B1K3 w - - 0 1` | KBB×K, ambos escuros | sim |
| 7 | `8/8/8/4k3/8/8/8/2NNK3 w - - 0 1` | KNN×K | não |
| 8 | `8/8/8/4kn2/8/8/8/3NK3 w - - 0 1` | KN×KN | não |
| 9 | `8/8/8/4k3/8/8/p7/2B1K3 w - - 0 1` | KB×K+peão | não |
| 10 | `8/8/8/4k3/8/8/8/R3K3 w - - 0 1` | KR×K | não |

As filas e as cores das casas foram conferidas à mão (a1 é escura). Os vereditos são da regra prática, não de uma execução do `python-chess`.

## Como os motores fazem
- A maioria conta a **primeira repetição dentro da árvore** como empate; outros só aceitam uma repetição se a ocorrência anterior está no histórico antes da raiz ([CPW Repetitions](https://www.chessprogramming.org/Repetitions)). O problema GHI (mesma posição, resultado diferente conforme o caminho) afeta a tabela de transposição ([CPW GHI](https://www.chessprogramming.org/Graph_History_Interaction)).
- **Ordem em `search()`** (lida no código público do Stockfish e do Ethereal em 2026-12, não copiada): `depth <= 0` chama a `qsearch` **antes** do teste de empate, e a própria `qsearch` testa empate (`is_draw`) no começo. Logo a folha ainda pega repetição e regra dos 50 lances. A quiescência do Mapinguari não tem teste de empate nenhum.
- Stockfish: `is_repetition` vale uma vez estritamente depois da raiz, ou duas vezes na raiz ou antes; `is_draw` inclui `rule50 > 99`. CPW sobre os 50 lances: contador ≥ 100 e pelo menos um lance legal ([CPW Fifty-move Rule](https://www.chessprogramming.org/Fifty-move_Rule)).

## Não verificado
- Como Stockfish e Ethereal gravam o score de empate na tabela de transposição.
- O mecanismo de material insuficiente no Stockfish (só trecho de espelho de terceiros).
- Belle, Zarkov, Rookie e Axon: só pela wiki.
- Uma lista de materiais em documento oficial da FIDE (não achei).
