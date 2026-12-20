# ADR 0001: o acumulador do NNUE fica numa pilha do buscador, alimentada pelo `do_move`

**Status:** proposto, revisado em 2026-12-20 depois da revisão crítica · **Quem decide:** usuário

## Contexto
Um NNUE guarda um **acumulador** por perspectiva: a soma dos pesos das características ativas. Ele precisa ser atualizado a cada lance, desfeito ao voltar, e cada thread precisa do seu. Hoje `evaluate(const Position&)` não tem estado e a `Position` não conhece avaliação.

Fatos do código (conferidos): a busca tem **só dois pares** `do_move`/`undo_move` (`search.cpp` 222/224, na quiescência, e 282/292, no `negamax`). Fora dela, `perft`, o montador de histórico do `uci`, o `wasm_api` e o `fuzz` chamam `do_move` e **nenhum avalia**. Não existe lance nulo nem `do_null_move`.

## Opções
- **A. Pilha no `Searcher` com `push(pos, lance)` antes do `do_move`.** A `Position` fica pura, mas o `push` precisa **reimplementar** o que `do_move` já decide (torre do roque, peão do en passant, promoção): um segundo lugar que pode divergir.
- **B. Delta e acumulador dentro do `StateInfo`.** Esquecer é impossível, mas a `Position` passa a depender do formato da rede, e o `StateInfo` local de cada nó cresceria em centenas de bytes.
- **C. `do_move` devolve um `DirtyPieces` pequeno por parâmetro de saída** (como já faz com `StateInfo`); a busca guarda a pilha. A `Position` não conhece o formato da rede e não há decodificação duplicada.

## Decisão
**C**, com um único `Searcher::make(lance)` e `Searcher::unmake(lance)` que juntam `do_move` com `push` e `undo_move` com `pop`. Com só dois pontos de chamada, esquecer um `push` ou `pop` é impossível por construção.
- A pilha é indexada por ply e **mora no heap** (128 plies × 2 perspectivas × N × 2 bytes: 128 KB com N = 256), não num membro do `Searcher`, que já ocupa cerca de 34 KB da pilha da thread.
- O `unmake` vem **antes** do `if (aborted) return 0;`, porque o `undo_move` já vem antes.
- Caminhos sem pilha precisam existir: `evaluate(pos)` do comando `eval`, a folha de `search.cpp:237` e `quiescence_score`, que cria outro `Searcher` (o construtor inicializa a pilha).

## Verificação (substitui o "fuzzing do acumulador" do rascunho, que não enxerga o `Searcher`)
- Flag de build `EVAL_VERIFY`: a cada `evaluate`, compara o incremental com o cálculo do zero e confere `profundidade_da_pilha == ply` na entrada e na saída do nó.
- Critério de aceite: o `bench` nos dois modos dá o **mesmo número de nós** e zero divergência.
- O `DirtyPieces` é testado no fuzzer contra o diff de tabuleiro, reaproveitando `Foto`.

## Consequências
- Mais fácil: trocar de rede sem tocar na `Position`; `perft` e geração de lances sem custo.
- Mais difícil: `do_move` ganha um parâmetro de saída; a assinatura muda em todos os chamadores (perft, uci, wasm, fuzz).
- **A rede é estado global escondido** (quem carrega os pesos?). Entra no ADR 0005.
- Se um dia houver baldes de rei, a pilha precisa de um bit "precisa recalcular". A rede do ADR 0004, `(768 → N)×2 → 1`, não tem isso: o rascunho anterior citava o recálculo no lance do rei sem a rede escolhida precisar dele.

## Passos
1. Esperar a Fase 2 estabilizar as linhas 218 a 292 de `search.cpp`.
2. Commit mecânico: `make`/`unmake` com pilha nula, `bench` idêntico.
3. `DirtyPieces`, o teste do fuzzer e `EVAL_VERIFY`, só quando houver rede.
