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
Opção UCI `EvalFile`: caminho de um arquivo `.mnue`, ou vazio para a avaliação clássica. A rede é um objeto explícito ligado à posição (ADR 0001). Arquivo inválido (mágico, versão, tamanho ou soma errados) é recusado com `info string` e a avaliação não muda. Enquanto a rede não vencer no SPRT, o padrão continua sendo a avaliação clássica, e o `bench` não muda.

## Verificação
`tools/nnue/verificar.py` calcula a saída inteira em Python para um conjunto fixo de FENs e o teste compara com o `eval` do motor carregado com a mesma rede.

## Consequências
- Trocar N ou a escala não muda o código; baldes de rei ou de saída exigem versão 2 do formato.
