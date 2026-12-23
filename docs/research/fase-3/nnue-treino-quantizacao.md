# Fase 3: treino e quantização da primeira rede (2026-12-22)

Síntese de duas notas de pesquisa (só leitura de fontes; nada foi rodado para escrevê-la). "Não verificado" = não achei fonte que confirme.

## Inferência inteira
- Constantes do exemplo oficial do `bullet` (MIT): QA = 255, QB = 64, SCALE = 400; export com `round` dos pesos de entrada em QA, de saída em QB e do viés em QA·QB ([simple.rs](https://raw.githubusercontent.com/jw1912/bullet/main/examples/simple.rs)). A [CPW](https://www.chessprogramming.org/NNUE) chama as mesmas de valores comuns.
- Ordem da saída: soma de `screlu(acc)·peso` nas duas perspectivas (a de quem joga primeiro), divide por QA, soma o viés, multiplica por SCALE, divide por QA·QB (mesmas duas fontes).
- Divisão em C++ trunca para zero; `//` em Python arredonda para baixo. O verificador em Python precisa truncar (conhecimento da linguagem).
- Overflow: com `|w| ≤ 1,98·64 ≈ 127`, cada termo vale no máximo 255²·127 ≈ 8,3·10⁶. A soma de uma perspectiva com N ≤ 256 cabe em `int32`; a soma das duas pode não caber, então o total é `int64` (conta própria).
- SCReLU é a ativação mais usada nas redes recentes e não vetoriza sozinha ([CPW](https://www.chessprogramming.org/NNUE)). Ganho de Elo sobre CReLU: não verificado.
- Índice das 768 entradas: cor relativa·384 + peça·64 + casa; a visão das pretas troca a cor e espelha a casa com `casa ^ 56` ([CPW](https://www.chessprogramming.org/NNUE)).

## Dados e treino
- Volume: um relato de hobby diz que 15 milhões de posições não bastaram e recomenda 100 milhões ([Talkchess](https://talkchess.com/viewtopic.php?t=83944)); o exemplo do `bullet` passa bilhões de amostras. Nenhuma fonte compara rede pequena com avaliação clássica tapered.
- Geração: alguns lances aleatórios, depois 5 a 10 mil nós por lance, descartando xeque e posições cujo melhor lance é captura (mesmo tópico). Adjudicação: não verificado.
- Alvo: mistura de `sigmoid(score/escala)` e resultado. **Os nomes se invertem entre as ferramentas:** no [nnue-pytorch](https://github.com/official-stockfish/nnue-pytorch/blob/master/docs/nnue.md) o λ pesa a avaliação; no `bullet`, o `wdl` pesa o resultado.
- `bullet`: AdamW, lote 16.384, taxa 0,001 reduzida a 10% no superbatch 18 de 40, pesos limitados a ±1,98.

## O que o Mapinguari vai fazer (decisões, com o que é escolha minha)
- `(768 → N)×2 → 1`, SCReLU, QA = 255, QB = 64. **SCALE = 1/K medido nos próprios dados** (a avaliação clássica tem K = 0,972, ou seja ≈ 179 centipeões, e não 400).
- Peso do resultado na primeira geração: 0,4 (escolha, sem fonte).
- N e o número de posições saem do que o `datagen` render nesta máquina; o teto é de duas tentativas antes de declarar que a rede não venceu.
