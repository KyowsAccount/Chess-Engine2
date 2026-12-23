# ADR 0001: o acumulador do NNUE fica na `Position`, como a chave Zobrist

**Status:** aceito em 2026-12-22 (substitui a decisão "C" proposta em 2026-12-20) · **Quem decide:** usuário (delegou: "tente deixar o resultado o melhor possível")

## Contexto
Um NNUE guarda um **acumulador** por perspectiva: a soma dos pesos das características ativas. Ele precisa acompanhar cada lance e voltar no `undo`. A busca mudou desde a proposta: há lance nulo (`do_null_move`), e o `negamax` desfaz lances em dois pontos (o normal e o da poda de futilidade).

## Opções
- **C (proposta antiga).** `do_move` devolve um `DirtyPieces`; o `Searcher` guarda uma pilha de acumuladores. Dois donos (tabuleiro e pilha) que precisam ficar em sincronia, assinatura de `do_move` mudando em todos os chamadores, cuidado especial no lance nulo.
- **D (escolhida).** A `Position` mantém o acumulador como estado derivado, atualizado nas três funções que já mantêm a chave Zobrist (`put_piece`, `remove_piece`, `move_piece`). Sem rede carregada o ponteiro é nulo e o custo é um teste por chamada.

## Decisão
**D.** Um dono só. Como os pesos são inteiros, somar e subtrair a mesma coluna desfaz exatamente, então o `undo_move` existente já restaura o acumulador, inclusive no caminho da futilidade. O lance nulo não mexe em peça e não precisa de nada. A rede é um objeto explícito (`const Network*`) ligado à `Position` por `attach()`; não há rede global escondida.

## Consequências
- Mais fácil: `evaluate(pos)` continua com a mesma assinatura; busca, quiescência, `perft` e o comando `eval` não mudam.
- Mais difícil: cada `Position` passa a carregar o acumulador (2 × N × 2 bytes) e paga a atualização em nós que não chegam a avaliar. Se a medição de nós por segundo mostrar que isso pesa, a atualização preguiçosa entra dentro da própria `Position`, sem mudar quem chama.
- Se um dia houver baldes por casa do rei, o lance de rei passa a exigir recálculo completo.

## Verificação
`engine/tests/nnue_test.cpp` compara o acumulador incremental com o recálculo do zero depois de `do_move` e de `undo_move` em partidas aleatórias.
