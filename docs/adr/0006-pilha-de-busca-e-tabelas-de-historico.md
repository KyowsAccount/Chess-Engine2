# ADR 0006: onde moram os dados por ply e as tabelas de histórico

**Status:** aceito em 2026-12-21 (o usuário mandou seguir com as ideias da Fase 2) · **Quem decide:** usuário

## Contexto

`Searcher` é um objeto na **pilha da thread**, criado a cada `search()` (`search.cpp`). As ideias 2, 3, 4, 8 e 9 da `sintese.md` precisam de:

- dados **por ply**: killers, avaliação parada, lance jogado, lance excluído (singular);
- **tabelas de histórico**: butterfly (2×64×64 = 8 mil entradas, 16 KB), countermove (768 entradas), continuação (768×768 = 590 mil entradas, 1,1 MiB com 2 bytes) e capturas.

Restrições: o mesmo `go depth N` tem de dar o mesmo resultado sempre (o `bench` é a assinatura da busca, e o site promete que o rótulo de um lance não depende do que foi analisado antes); o Lazy SMP virá depois; a pilha da thread é pequena no Windows.

## Opções

| Opção | Ponto a favor | Ponto contra |
|---|---|---|
| **A.** Tudo dentro do `Searcher`, zerado a cada busca; fórmulas em `history.h` (só cabeçalho) | determinístico e pronto para várias threads sem nada a mais; nenhuma lista de fontes muda | o histórico não passa de um lance da partida para o outro |
| **B.** `MovePicker` em estágios, em arquivos próprios, desde já | gera menos lances nos nós que cortam cedo | mexe na ordem de tudo de uma vez: não dá para separar o ganho do histórico do ganho de velocidade; três listas de fontes à mão |
| **C.** Tabelas globais que sobrevivem entre buscas (como a `g_tt`) | um pouco mais de força em partida | estado global novo, que precisa ser limpo em todo `tt_clear()`/`ucinewgame` e atrapalha o Lazy SMP |

## Decisão

**A.** Em passos, cada um com seu SPRT:

1. **2a:** killers, countermove e histórico butterfly sobre a lista de lances que já existe.
2. **2b:** geração só de capturas e promoções para a quiescência. Mantendo a ordem relativa, o `bench` tem de ser **idêntico**: é teste de velocidade puro. Muda o `movegen`, então `perft-deep` e `perft-diff`.
3. `MovePicker` completo só se o perfil mostrar que gerar lances continua caro.

A tabela de continuação (ideia 8) fica no **heap** (`std::vector` dentro do `Searcher`).

## Faixas de ordenação (nada pode invadir a faixa de cima)

| Lance | Nota |
|---|---|
| linha principal da iteração anterior | 1.000.000 |
| lance da tabela de transposição | 900.000 |
| captura (MVV-LVA) | 10.090 a 10.999 |
| promoção sem captura | 9.200 a 9.500 |
| killer 1, killer 2, countermove | 8.000, 7.900, 7.800 |
| quieto por histórico | de −7.000 a +7.000 (a atualização saturada garante o teto) |

## Consequências

- Mais fácil: LMR, podas, continuação e singular ganham um lugar para os dados.
- Mais difícil: se o histórico entre lances valer Elo, mudar para C exige outro SPRT e cuidado com o `tt_clear()`.
- Os números de nós do `search_baseline.txt` mudam a cada passo aceito e são regravados.

## Ações

1. [ ] `history.h` com a atualização saturada e um teste dos limites.
2. [ ] 2a: teste vermelho, código, SPRT.
3. [ ] 2b: `bench` idêntico, medir nós por segundo, SPRT.
