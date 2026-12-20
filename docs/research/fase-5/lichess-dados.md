# Banco aberto do Lichess: o que serve para o motor

Origem: pesquisador (modelo Haiku), consultas de 2026-12-20, só páginas e cabeçalhos HTTP (`Content-Length`); nenhum arquivo grande foi baixado. Fontes: [database.lichess.org](https://database.lichess.org/), [lichess-org/database](https://github.com/lichess-org/database), [Termos de Serviço](https://lichess.org/terms-of-service).

## Partidas padrão (um PGN comprimido em zstd por mês)
- Nome: `lichess_db_standard_rated_AAAA-MM.pgn.zst`. Cada arquivo é só um mês. 2026-11 tem 30.885.485.643 bytes (30,9 GB) e 2026-10 tem 30.982.323.881 bytes. Arquivo pequeno para teste: 2016-01, 0,87 GB.
- A tabela da página mostra 95.146.393 partidas na linha de 30,9 GB, mas **não confirmei o mês dessa linha**.
- Etiquetas PGN (Elo, TimeControl, Termination, ECO): lista exata **não confirmada**. A fração com `[%eval]` (cerca de 6%) vem de um cartão de dataset secundário e antigo: **não verificada**.
- **Licença CC0** para os dados (declaração do site). O código do repositório é AGPL-3.0, o que não vale para os dados.

## Avaliações (`lichess_db_eval.jsonl.zst`)
- 22.553.228.074 bytes (22,6 GB) e **418.731.891 posições** avaliadas pelo Stockfish, segundo a página de 2026-12-20. Um resumo de busca deu 394,7 milhões com data de 2026-07-29; a página é a fonte primária e foi lida hoje. CC0.
- Uma posição por linha, em JSON: `fen` e `evals`, e em cada avaliação `depth`, `knodes`, `cp` (ausente se há mate certo), `mate` e `line` (a variante principal em UCI). Para uma só linha, a página recomenda escolher a avaliação de maior profundidade e usar a primeira variante.
- **Cuidados:** o Stockfish rodou nos navegadores dos usuários, em versões e profundidades variadas, então os rótulos não são uniformes. Converter `mate` em valor grande ou descartar mates é decisão de projeto. Tamanho descomprimido oficial: não encontrado.

## Outros conjuntos
- Puzzles: 6.217.718 puzzles, 0,31 GB, CC0, gerados com Stockfish NNUE a 40 meganós.
- Transmissões (broadcast): 1.335.880 partidas, **CC BY-SA 4.0** (exige atribuição), então ficam fora do que usarmos.
- Chess960: 30.553.404 partidas; antichess 38,7 milhões e atomic 30,2 milhões (totais da página). A licença de cada um não foi lida separadamente.
- Termos de serviço: uso pessoal e comercial permitido, com "reasonable caps, limits, restrictions" a critério do Lichess. Limites da API (uma requisição por vez, pausa de 60 s após 429): vêm de busca e fórum, **não verificados**. Os dumps são arquivos estáticos e não passam pela API.

## Uso prático com 15 GB livres
Nem o mês de partidas nem o arquivo de avaliações cabem descomprimidos. Leitura em fluxo (`zstd -dc`, módulo `zstandard` do Python, `python-chess` para o PGN), com 1 a 3 meses de partidas ou uma amostra das avaliações com limite de posições: **ferramentas não verificadas** nas fontes. Abandono, perda por tempo e bots existem e **não foram quantificados**.

## Por finalidade
- **Livro de aberturas:** partidas de 2 a 3 meses, só resultado e lances.
- **Rótulos para NNUE:** arquivo de avaliações em fluxo, maior profundidade, sem mates. Isso rotula com o Stockfish, o que muda a regra do prompt da Fase 3 (rótulos do próprio Mapinguari): decisão do usuário.
- **Modelo de lances humanos:** partidas filtradas por rating, cuidando de bots e abandono.
