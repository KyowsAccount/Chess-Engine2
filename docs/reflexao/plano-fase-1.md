# Reflexão: PLANO.md, fase 1 (táticas), passo A

Escrita em 2026-12-24, antes dos resultados. Máquina: i3-9100 (4 núcleos), 16 GB, Windows 11.
O que o usuário relatou: joga no **Forte ou no Máximo** e viu o motor entregar um cavalo sem motivo.

## 1. O que um profissional de ponta faria que eu não pedi?

- **Reproduzir o sintoma antes de melhorar táticas em geral.** O motor do site joga partidas no Forte e o Stockfish 19 marca cada lance que perde 20 pontos ou mais de chance de vitória (`taticas.mjs partidas`).
- **Calibrar o medidor antes de ler qualquer número.** O Stockfish no lugar do motor tem de acertar quase tudo; um lance ao acaso, quase nada. Feito na amostra de 119 posições: 100% e 7% no ataque.
- **Medir o binário publicado**, o WebAssembly dentro de `docs/jogar.html`, e não o programa nativo, que é mais rápido que o que se joga.

## 2. Que material bruto ele usaria?

- O [banco de problemas do Lichess](https://database.lichess.org/#puzzles) (CC0), não a lista resumida de táticas. Formato conferido nos dados: o FEN é a posição antes do lance do adversário e a solução começa no 2º lance.
- As partidas do próprio motor do site e o código de `engine/src/search.cpp`.
- Resultados de SPRT nos commits, conferidos um a um: [Berserk 04c2dc9da5](https://github.com/jhonnold/berserk/commit/04c2dc9da5) (xeques na quiescência: +5,39 ±3,51 em 8 s e +7,36 ±4,18 em 40 s) e [Obsidian d6e8ce878d](https://github.com/gab8192/Obsidian/commit/d6e8ce878d) (+0,81 ±0,87, sem atingir o limite do teste).

## 3. Que métodos e ferramentas?

- `tools/medicoes/taticas.mjs`: amostra por tema com semente fixa (987 posições, 31 temas, metade guardada para a conferência final), juiz Stockfish 19 com 200 mil posições por busca, intervalo de Wilson de 95%.
- Para qualquer mudança de busca depois: SPRT no fastchess, uma mudança por vez, como manda o `PLANO.md`.

## 4. O que, além do Claude e do usuário, mostra que está certo?

- A solução publicada pelo Lichess (gerada por motor e votada por quem resolve), independente do nosso juiz.
- O Stockfish 19 como juiz de defesa e das partidas.
- O SPRT contra a versão anterior e o perft (12/12 testes neste PC) para mudanças futuras.
- As 492 posições de conferência, que não entram em nenhum ajuste.

## Alternativas consideradas para medir

- **Motor nativo por UCI:** rápido, mas não é o que o usuário joga.
- **`app/test/levels_uci.cjs` (adaptador que mede Elo):** usa o `engine.wasm` recém-compilado, e este PC não tem o wasi-sdk.
- **Escolhida:** Node chamando o WebAssembly publicado com a mesma função de escolha de lance do app.

## Como as respostas mudaram o plano

1. Entraram as partidas com juiz, que o passo A não pedia, por causa do cavalo.
2. Entraram os dois controles do medidor.
3. Por causa do limite de 30 minutos (escolha do usuário), o Máximo só roda onde o Forte errar.

## Resultado do juiz externo

Forte: 99% no ataque e 97% na defesa (479 problemas); Avançado 90% e 79%; Casual 60% e 61%. Nas 9 partidas do Forte contra o Stockfish a 2700: 5 vitórias, nenhuma derrota, 4 entregas em 407 lances, uma delas com perda de cavalo. Números e limites em `tools/medicoes/taticas.md`.

## Passo B: o que as respostas mudaram

- Com o Forte no teto (99%), a métrica passou a ser **acerto calculando pouco** (20 mil posições), determinística.
- Os exemplos que o banco não tem vieram de regras testadas (`motivos.mjs`) e de posições sorteadas que o Stockfish confirmou, não de posições desenhadas de memória.
- O exercício de mates básicos, que não estava no plano, achou a maior fraqueza: torre contra rei.
- Juiz externo da mudança: as posições guardadas. **Falta o SPRT**, que é quem decide se a mudança fica.
