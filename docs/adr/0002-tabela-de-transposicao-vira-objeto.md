# ADR 0002: a tabela de transposição, em três etapas

**Status:** proposto, revisado em 2026-12-20 depois da revisão crítica · **Quem decide:** usuário

## Contexto
A tabela é a variável `g_tt` em `search.cpp:91`, mas a **classe `TranspositionTable` já existe** (`search.cpp:34-89`). O rascunho anterior dizia que o Lazy SMP exigia "dar dono" à tabela. Isso está errado: a global **já é compartilhada** por qualquer thread. O que impede o Lazy SMP é a **entrada de 16 bytes sem operações atômicas**: `probe` copia a struct inteira e `store` grava campo a campo. Uma leitura rasgada com a chave batendo vira corte errado em `search.cpp:258-261`. Se só o lance guardado vier corrompido, o dano é nulo, porque ele só reordena.

`epoch_` e `age_` mudam apenas entre buscas (`clear`, `new_search`, `resize`) e o `setoption`, o `ucinewgame` e o `position` esperam a busca terminar; logo os dois campos são compatíveis com o Lazy SMP, **desde que o coordenador chame `new_search()` uma vez**, e não cada auxiliar.

## Opções
- **A. Manter a global.** Sem custo. Para o `datagen` em volume, N processos com uma `g_tt` cada: nenhum refator.
- **B. Mover a classe para `tt.h` sem mudar semântica** (a `g_tt` fica em `search.cpp`) e tornar a entrada **lockless** junto com o Lazy SMP.
- **C. Dono explícito** (a sessão UCI ou o `datagen`) e a tabela passada em uma struct `SearchContext`.

## Decisão
**B agora, C depois.** Etapas:
- **(a) Mecânica, a qualquer momento:** `TTEntry`, `Bound` e a classe vão para `tt.h`; `bench` idêntico. Não conflita com a Fase 2, se o movimento não tocar as linhas de uso.
- **(b) Com o Lazy SMP, na Fase 2:** entrada lockless (guardar `chave ^ dados` e conferir na leitura, ou `std::atomic<uint64_t>` relaxado, sem passar de 16 bytes).
- **(c) Quando o `datagen` rodar num processo só:** o dono explícito, dentro de `SearchContext { TranspositionTable& tt; ... }`, em vez de um quinto parâmetro posicional. A rede e o pool de threads entram na mesma struct, sem mexer de novo nos chamadores.

## Regras que hoje são só convenção
- `new_search()` fica **dentro de `search()`** (hoje `search.cpp:343`), para o dono não precisar lembrar.
- A tabela sobrevive ao `join` da busca, porque o `ponderhit` reinicia a busca com a tabela quente.
- **WebAssembly:** assume `tt_clear()` em tempo constante, resultado independente do que veio antes e `search()` de 4 argumentos **sem threads**. Todo `std::thread` novo exige guarda `#ifndef __wasm__`.
- Chamadores a atualizar: `uci.cpp` (`search`, `tt_resize`, `tt_clear` e o `bench`), `wasm_api.cpp` e `fuzz.cpp`. Há ainda **três listas de fontes escritas à mão**: `chess_engine` e `fuzz` em `engine/CMakeLists.txt` e `engine/wasm/build.sh`; um alvo de biblioteca `engine_core` as unificaria.

## Testes
- Caracterização (já passa hoje, **não** é o vermelho do TDD): `go depth 8` na posição inicial dá o mesmo número de nós depois de `Clear Hash` e um número muito menor sem limpar (conferido por nós em 2026-12-20: 3.269.415, depois 75.866 sem limpar, depois 3.269.415 de novo após `Clear Hash`). Vale ir para o ctest.
- Vermelho de verdade, na etapa (c): duas tabelas no mesmo processo não interferem (impossível com a global).
- Etapa (b): estresse com 4 threads fazendo `probe`/`store` com dados derivados da chave. Espera-se divergência hoje e zero depois. O TSan não roda neste Windows.

## Consequências
- Mais fácil: a etapa (a) é pequena e segura; o `datagen` paralelo funciona com N processos desde já.
- Mais difícil: o `bench` de referência passa a ser o do último commit da Fase 2 (F9, F16 e F21 o alteram por desenho).
- Ordem: o Lazy SMP é o último item da Fase 2, e o `bench` fica com `Threads=1`.
