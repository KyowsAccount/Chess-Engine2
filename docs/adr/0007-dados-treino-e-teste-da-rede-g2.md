# ADR 0007: dados, treino e teste da rede que pode substituir a g1

**Status:** mistura de inícios aceita pelo usuário em 2026-12-26; treino e teste propostos em 2026-12-27 · **Quem decide:** usuário

## Contexto
Há 4,41 milhões de posições geradas de partidas com 8 ou 9 lances sorteados; a meta é 30 milhões. Nessas partidas (cerca de 53,7 mil), só 7 passam por uma posição do livro do app: a rede quase não vê aberturas reais. O treino usa `--wdl 0.4` (peso do resultado), o mesmo da g1. Pesquisa e fontes: `reports/Treino de NNUE pequena.md`.

## Decisão
1. **Mistura dos ~25,6 milhões que faltam:** 10 M a partir do UHO, 5 M do livro do app, 10,5 M como antes e 0,1 M de posições táticas. Cada fonte numa pasta, com sementes novas: 9 a 11 (antes), 201 a 203 (UHO), 301 a 303 (livro), 401 a 403 (táticas). As sementes 1 a 8 e 101 a 103 já foram usadas.
2. **Validação:** partidas próprias (sementes 501 a 504), um pedaço de cada fonte, a partir de inícios que o treino não usa. Sempre passar `--val`: sem ele o treinador separa o fim dos dados, que seria a última fonte.
3. **Treino:** redes de 64 e 128 neurônios com os mesmos dados, mesma semente, mesmas épocas e `--wdl 0.4`.
4. **Portão:** `portao.py` com a g1 (`engine/nets/mapinguari-g1.mnue`) na mesma linha das novas, por fonte e no total. Sozinho ele só reprova quem perde para a avaliação clássica.
5. **Força:** SPRT [0, 5] a 8+0,08 com o livro `8moves_v3.pgn`, porque o UHO agora também gera dados. No `sprt_ideia.sh` mudar o livro, `format=pgn`, o cabeçalho e o nome do teste. O teto de 12.000 partidas fica abaixo das cerca de 15 mil que +5 Elo pede em média: subir o teto. Perguntar antes de rodar.
6. **Escolha:** fica a que vencer; se nenhuma vencer, a g1. 50 milhões só se a de 128 vencer a de 64 em partidas e o erro dela ainda cair de 20 para 30 milhões.

## Opções consideradas
- **Só lances sorteados (como antes):** nada a mudar no gerador; aberturas reais continuam ausentes.
- **Mistura (escolhida):** cobre aberturas reais; as frações são uma aposta sem medição publicada.
- **Só aberturas de livro:** mais realista, mas perde a variedade de posições estranhas que as partidas sorteadas dão.

## Consequências
- A comparação com a g1 passa a precisar de um livro de teste que não gerou dados.
- A fonte "táticas", como está (`inicios.mjs taticas` + 1 ou 2 lances sorteados), quase nunca chega à tática do problema: ou ela sai (0,4% dos dados) ou o gerador precisa de um modo que jogue o lance do erro. **Decidido pelo usuário em 2026-12-27: ficam na mistura, como estão.**
- Antes de gerar: corrigir o laço sem fim com lista de posições empatadas, contar as partidas descartadas e impedir semente repetida entre pastas (achados da revisão de 27/12).
