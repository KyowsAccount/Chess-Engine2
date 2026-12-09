# Livro de aberturas a partir de partidas reais (tentativa da Fase 6: **não entrou no motor**)

Resultado e método: `tools/medicoes/fase6.md`. Em resumo: sete livros feitos de partidas do Lichess (seis de jogadores fortes, um de torneios abertos com jogadores de todos os níveis) foram medidos contra o livro à mão (400 partidas
cada, a maioria com confirmação) e **nenhum ganhou de forma clara**; os de Elo mais alto apontam para uns +15 Elo, com o intervalo de 95% ainda
incluindo o zero. Por isso o app usa só o livro à mão (`app/src/book-lines.js`).

## O que há aqui

- `baixar.sh PASTA [JOGADORES_POR_RITMO] [PARTIDAS_POR_JOGADOR]`: baixa partidas da API pública do Lichess (clássico, rápido e blitz) dos melhores do ranking
  do dia. Um pedido por vez, espera de 65 s depois de um 429, User-Agent genérico, pode ser retomado. `JOGADORES_EXTRAS="conta1 conta2"` acrescenta contas
  (a lista não fica no repositório). **A PASTA tem de ficar fora do repositório:** os PGN têm nomes e ids da FIDE.
- `baixar-torneios.sh PASTA [ARENAS]`: baixa partidas de arenas (torneios abertos) finalizadas, com jogadores de todos os níveis, sem escolher ninguém. Mesmas regras de educação e de privacidade.
- `construir.cjs PASTA [SAIDA]`: lê os PGN e escreve uma árvore de lances e contagens (`BOOK_TREE`). Filtros: padrão, valendo Elo, sem robôs, os dois com Elo ≥
  `MIN_ELO` (padrão 2300), mínimo de 12 meios-lances; profundidade 12; um lance só entra com `MIN_COUNT` jogadas (padrão 8) e `MIN_SHARE` das passagens (padrão 3%).
- `dados/contagens-torneios-elo1200.js.gz`: o mesmo, para as 12 arenas (8 305 partidas, Elo ≥ 1200 dos dois jogadores).
- `dados/contagens-elo{2300,2500,2700}.js.gz`: o resultado do construtor sobre 70 978 partidas (301 arquivos, ranking de 2026-12-09), com `MIN_COUNT=2` e `MIN_SHARE=0`.
  Só lances e contagens. Para refazer um livro com limites mais duros, filtre os tokens `lance:contagem` (e os filhos entre parênteses) por contagem.

## Licença e privacidade

A página da base de dados do Lichess diz que as exportações da base estão sob **CC0**. Para a API de partidas por usuário não li uma declaração própria,
e as páginas de termos ficam atrás de uma verificação anti-robô que não contornei. Por isso só o agregado (lances e contagens) entra no repositório.
Partidas de *broadcasts* têm outra licença (CC BY-SA 4.0) e não foram usadas. O Chess.com não foi usado (não li os termos dele).

## Como religar o livro no app (se um dia passar na medida)

O código de integração foi retirado do app. Está em **`tools/livro/integracao.patch`** (`git apply tools/livro/integracao.patch`, conferido: aplica limpo no estado atual; é a diferença entre o app das setas e o último commit com a integração, `377fae8`) e, enquanto a branch existir, nesses commits. O patch inclui: `addTree` em `app/src/core.js`
(monta a árvore por cima do livro à mão, com pesos), `pickBook` em `app/src/levels.js` (sorteio ponderado), o terceiro argumento de `buildBook` no worker,
`bookWeights` em `main.js`, a opção `Book` do adaptador `app/test/levels_uci.cjs` e os testes de `book.test.cjs`/`levels.test.cjs`. O teste que decide é o de
`fase6.md`: 400 partidas, Avançado com `margin` 30 em 3 linhas, 20000+200, sem `Seed`, `--random-plies 0`, contra o livro à mão, com confirmação.
