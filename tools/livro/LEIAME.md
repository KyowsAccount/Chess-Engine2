# Livro de aberturas

O app joga o livro gerado em `app/src/book-data.js` (consulta em `app/src/book.js`); o repertório legível, abertura por abertura,
está em [docs/repertorio.md](../../docs/repertorio.md). Os dois saem de `montar-livro.mjs`; não edite à mão.

- **Teoria e nomes:** `fonte/*.tsv`, do [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) no commit `48a8c0e`
  (CC0, domínio público): 3 865 linhas de aberturas, defesas, sistemas, gambitos e variantes. `traduzir.mjs` põe os nomes em português.
- **Lances comuns:** as contagens de partidas reais de `dados/` (ver abaixo), para o livro ter resposta também aos lances sem nome.
- **Quem escolhe o lance:** um juiz, o Stockfish rodado à parte, com busca de nós fixos. Em cada posição o motor joga só o que está a
  até 0,12 peão do melhor; o selo "Livro" é do lance de teoria que não perde mais de 1 peão. Nenhum código nem rede do Stockfish entra
  no Mapinguari: o que fica no repositório é o resultado da análise (`dados/analises.jsonl.gz`).

Para refazer (retomável; a análise leva horas num núcleo):

```bash
node tools/livro/montar-livro.mjs analisar --juiz STOCKFISH   # pode parar e continuar
node tools/livro/montar-livro.mjs gerar                       # escreve o livro e o repertório
node app/test/book.test.cjs
```

O que este livro **não** promete: vantagem contra quem se defende certo (nenhum livro dá), nem mais Elo (isso não foi medido).

---

# Histórico: livro a partir de partidas reais (tentativa da Fase 6: **não entrou no motor**)

Resultado e método: `tools/medicoes/fase6.md`. Em resumo: sete livros feitos de partidas do Lichess (seis de jogadores fortes, um de torneios abertos com jogadores de todos os níveis) foram medidos contra o livro à mão (400 partidas
cada, a maioria com confirmação) e **nenhum ganhou de forma clara**; os de Elo mais alto apontam para uns +15 Elo, com o intervalo de 95% ainda
incluindo o zero. Na época o app seguiu só com o livro escrito à mão (63 linhas), que o livro acima substituiu.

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

## O remendo da tentativa

`integracao.patch` guarda o código com que a tentativa foi medida (commit `377fae8`). Ele **não aplica mais** no app atual; fica como registro.
