# Reflexão da Fase 5: matemática e arquitetura

Escrita em 2026-12-20, antes de qualquer código desta fase, na branch `mapinguari-v2/fase-5`.

**Ponto de partida, conferido hoje.** O motor é um executável só, com 2.196 linhas (1.679 nos `.cpp`) e sem módulos separados (`position`, `movegen`, `eval`, `search`, `uci`). A tabela de transposição é uma variável global dentro de `search.cpp`, e `evaluate(const Position&)` é uma função solta. Nenhuma fórmula do projeto tem teste. Testes que existem: perft, `uci_tactics`, `search_baseline` e `uci_robust` (22). `bench` = 7.620.255 nós. A Fase 2 continua aberta e edita `search.cpp`, então esta fase **só acrescenta**: nada de mover `search.cpp` nem a tabela agora.

## 1. O que um profissional de ponta faria que eu não pedi?

- **Conferir cada fórmula com um valor que não sai da própria fórmula.** Recalcular com a mesma fórmula só prova a aritmética. Os oráculos são os publicados (Wikipedia: +100 Elo = 64%; tabela de nElo e a duração esperada do SPRT de Van den Bergh; perft e Knuth-Moore do Chess Programming Wiki) e os do próprio projeto: o combinado do `docs/elo.md` (2017,6 ±50,1) e o log do fastchess de 200 partidas (88/91/21 → −5,21 ±42,88 Elo, LLR −0,08).
- **Documentar a fórmula que o motor usa, não a do Stockfish.** A campanha antiga ajustou a avaliação com sigmoide de K = 0,972 (`tools/avaliacao/ajustar.py`). Os modelos do Stockfish e do nnue-pytorch entram como contexto, nunca como vetor de teste.
- **Fuzzing dentro do processo** (a meta do prompt: zero crash em 10 milhões de posições). Pelo UCI seria lento demais.
- **Medir o custo do SPRT antes de depender dele.** Já saiu daqui: com `elo1=5` o pior caso é de cerca de 37 mil partidas, e com `elo1=3` cerca de 104 mil, usando a proporção de empates medida no teste nulo (10,5%); com 50% de empates seriam 21 mil e 58 mil (corrigido em `fase-2.md`).

## 2. Qual material bruto usar?

- O texto das Leis da FIDE no Handbook E.01 (artigos 5.2.2, 9.2.3, 9.3 e 9.6), e não resumos.
- O código público do nnue-pytorch, do Bullet e do `WDL_model` do Stockfish, lido só para tirar constantes e a forma da perda.
- As páginas e cabeçalhos HTTP de `database.lichess.org` (418.731.891 posições avaliadas, 22,6 GB, CC0). Nenhum arquivo grande foi baixado.
- Os PDFs de Van den Bergh em `cantate.be/Fishtest` para o SPRT.
- Os próprios logs do projeto em `tools/medicoes/logs`.

## 3. Métodos e ferramentas

- **Python só com biblioteca padrão** (`py`, `unittest`) em `tools/matematica/`, registrado no ctest. Nada novo para instalar.
- **Programa de fuzzing em C++** como alvo novo do CMake: lances aleatórios com semente fixa, `do_move`/`undo_move`, chave Zobrist incremental contra `compute_key()` e FEN malformado.
- Duas formas para a posse do acumulador do NNUE (`architect`), registro das decisões (`engineering:architecture`) e `grill:roast` só com os agentes de arquitetura e de testes, sobre o rascunho.
- Teste vermelho primeiro (`tdd`), nos pontos que você aprovou: A (matemática em Python) e B (fuzzing em C++).

## 4. Quem, além de mim e do usuário, mostra que está certo?

- **Valores publicados** (Wikipedia, Van den Bergh, CPW) e o **fastchess**, uma implementação independente do SPRT e do Elo.
- **perft do CPW** pelo `go perft`, que já roda no ctest.
- **FIDE 5.2.2** para a regra de material insuficiente, com 10 FENs e o veredito vindo da regra prática do `python-chess`. Ele não está instalado aqui, então os vereditos vêm do código lido e ficam marcados como "não verificado na FIDE".
- Sanitizers (ASan e UBSan) **só em Linux**, no outro PC: não testado neste Windows.

**Pronto quando:** `docs/matematica.md` com cada fórmula, a fonte e o status; todos os testes de fórmula verdes no ctest; o fuzzing com o número de posições, o tempo e zero crash registrados em `docs/`; `docs/arquitetura.md` e os ADRs revisados; `bench` ainda em 7.620.255; `docs/regressao.md` com o teste de cada bug corrigido (a lacuna conhecida é o F3, que só o TSan em Linux prova).
