# Reflexão antes da Fase 3 (NNUE), 2026-12-22

**Situação.** Esta máquina é outra (Ryzen 5 5600X, 16 GB, RTX 3050 de 6 GB), então o bloqueio da `sintese.md` ("sem GPU para treinar") caiu. O treino roda aqui, em PyTorch, num ambiente isolado em `%USERPROFILE%\Tools\mapinguari-temp`.

**1. O que um profissional de ponta faria que não foi pedido?**
- Ajustaria a escala da sigmoide nos próprios dados antes de treinar. A constante medida para a avaliação clássica, K = 0,972 (`tools/avaliacao/ajustar.py`), corresponde a `sigmoid(cp/179)`, e não ao `cp/400` dos exemplos prontos. Com a escala errada a rede sai numa unidade diferente e as margens da busca (RFP, futilidade) deixam de valer.
- Exigiria que o inteiro calculado em C++ seja idêntico ao calculado em Python, num conjunto fixo de posições (ADR 0005).
- Compararia o acumulador incremental com o recálculo do zero dentro do fuzzer.
- Deixaria a avaliação clássica como padrão até a rede vencer no SPRT.

**2. Material bruto de partida.**
Autojogo do próprio Mapinguari (`datagen`, nós fixos por lance, aberturas aleatórias) e posições de partidas humanas do banco do Lichess (CC0, `database.lichess.org`), rotuladas pela busca do Mapinguari. Nada rotulado pelo Stockfish: ele fica só como juiz.

**3. Métodos e ferramentas.**
Rede `(768 → N)×2 → 1` com SCReLU e pesos `int16` (arquitetura usada nos exemplos do `bullet`, MIT, e descrita no `docs/nnue.md` do nnue-pytorch), treinador próprio em PyTorch, `datagen` em C++ com o código do motor, vários processos (a tabela de transposição é global), fastchess com o livro UHO para o SPRT `[0, 5]`.

**4. O que mostraria que está certo, além de mim e de você?**
- SPRT da rede contra a avaliação clássica no mesmo commit de busca (fastchess).
- Amostra de rótulos conferida contra o Stockfish 19, com a taxa de divergência em `docs/labels.md`.
- Perft, fuzz e testes UCI inalterados.
- Match contra o `66cbe2f` (base da Fase 0) e escada contra o Stockfish 19 limitado, registrados em `docs/elo.md`.

**O que mudou no plano por causa destas respostas:** a escala da sigmoide virou parâmetro medido; a comparação bit a bit passou a ser critério de aceite; no máximo duas tentativas de treino antes de declarar que a rede não venceu.
