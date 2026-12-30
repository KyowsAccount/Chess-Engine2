# ADR 0005: o contrato do arquivo de pesos da rede

**Status:** aceito em 2026-12-22 · **Data da proposta:** 2026-12-20

## Contexto
O arquivo de pesos é a interface entre o treinador (`tools/nnue/train.py`) e o motor (`engine/src/nnue.cpp`). Os dois precisam calcular **o mesmo inteiro** para a mesma posição.

## Arquitetura
`(768 → N)×2 → 1`, ativação SCReLU. Uma característica por (cor relativa, tipo de peça, casa), vista de cada lado:

`índice = (peça_da_outra_cor ? 384 : 0) + (tipo − 1)·64 + casa`, onde a visão das pretas espelha a casa (`casa ^ 56`) e troca a cor relativa. Tipo: peão 1 … rei 6.

## Arquivo (little-endian)
| Campo | Tipo | Valor |
|---|---|---|
| mágico | 4 bytes | `MNUE` |
| versão | u32 | 1 |
| entradas | u32 | 768 |
| N | u32 | neurônios por perspectiva |
| QA, QB, SCALE | i32 ×3 | 255, 64, e a escala medida nos dados |
| pesos de entrada | i16 ×768·N | característica por característica (coluna de N valores) |
| viés de entrada | i16 ×N | escala QA |
| pesos de saída | i16 ×2N | primeiro a perspectiva de quem joga; escala QB, \|w\| ≤ 127 |
| viés de saída | i32 | escala QA·QB |
| soma de verificação | u64 | FNV-1a de todos os bytes anteriores |

## Inferência (inteiros, divisão truncada para zero como em C++)
```
soma  = Σ screlu(us[i])·w[i] + Σ screlu(them[i])·w[N+i]      screlu(v) = clamp(v, 0, QA)²
saida = (soma / QA + vies) · SCALE / (QA · QB)              centipeões, do lado a jogar
```
Cada perspectiva soma em `int32` (com N ≤ 256 e `|w| ≤ 127` o máximo é 2,11·10⁹ < 2³¹); o total é `int64`.

## Carregamento
Opção UCI `EvalFile`: `<embutida>` (padrão) usa a rede que vai dentro do executável, um caminho carrega um arquivo `.mnue`, e vazio ou `<empty>` liga a avaliação clássica. A rede é um objeto explícito ligado à posição (ADR 0001). Arquivo inválido (mágico, versão, tamanho ou soma errados) é recusado com `info string` e a avaliação não muda.

A rede embutida é `engine/nets/mapinguari-g3.mnue` desde 2026-12-30 (antes, a `g2` e a `g1`), posta no binário pelo CMake (`engine/cmake/embutir.cmake`). A rede virou o padrão em 2026-12-23, depois de a `g1` vencer a clássica no SPRT (`docs/elo.md`, Fase 3), e o `bench` passou de 70.062 para 74.119 nós. Num processador x86-64 sem AVX2 a rede embutida fica desligada e o motor avisa (simulado neste PC; não testado num processador desses). O motor do site (WebAssembly) não compila a parte UCI: o `wasm_api.cpp` carrega a mesma rede, embutida pelo `engine/wasm/build.sh`. O `datagen` rotula com a mesma rede embutida (desde `fbf91b2`; antes, com a clássica).

Limitação conhecida: com a rede, o motor não vê o mate em 2 de Morphy (`kbK5/pp6/1P6/8/8/8/8/R7 w`). É zugzwang, e o lance nulo corta a linha porque passar a vez não perderia. Com o lance nulo desligado o mate aparece. A busca de verificação do lance nulo resolveria e precisa de SPRT próprio.

## Verificação
`tools/nnue/verificar.py` calcula a saída inteira em Python para um conjunto fixo de FENs e o teste compara com o `eval` do motor carregado com a mesma rede.

## Consequências
- Trocar N ou a escala não muda o código; baldes de rei ou de saída exigem versão 2 do formato.
