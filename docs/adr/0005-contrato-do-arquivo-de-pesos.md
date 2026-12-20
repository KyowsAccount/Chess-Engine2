# ADR 0005: o contrato do arquivo de pesos da rede

**Status:** **aberto**, nenhuma decisão tomada · **Data:** 2026-12-20 · **Quem decide:** usuário, na Fase 3

## Contexto
O arquivo de pesos é a verdadeira interface entre o motor e o treinador, e nenhum dos ADRs 0001 a 0004 o define. Sem ele, não dá para escrever o código de inferência nem o treinador. O ADR 0004 adia só a escolha da ferramenta de treino; este contrato precisa existir antes de qualquer código de inferência, e vale para as três ferramentas.

## O que precisa ser decidido (e o que impede decidir hoje)
| Ponto | Estado |
|---|---|
| Camadas e tamanho da entrada: `(768 → N)×2 → 1`, com N a escolher | N depende da medição de velocidade (ADR 0004) |
| Ativação (CReLU ou SCReLU) | sem fonte primária lida |
| Quantização: constantes QA, QB e SCALE | **não verificadas** (`docs/research/fase-5/nnue-arquitetura-treino.md`); o que se leu foi 127/64/400 num modelo secundário |
| Cabeçalho: número mágico, versão, identificador da arquitetura, tamanhos, constantes de quantização, SHA-256 dos pesos | a definir |
| Carregamento: embutido no executável ou arquivo externo; como o WebAssembly o recebe | a definir |
| Opção UCI (`EvalFile`) e o que acontece sem arquivo | a definir; a rede **não pode ser estado global escondido** |
| Efeito no `bench` | a avaliação clássica continua sendo a padrão até a rede vencer em SPRT |

## Verificação exigida
Existem hoje o espelho em Python da avaliação clássica (`tools/avaliacao/modelo.py`) e o código C++ dela. A inferência da rede terá um segundo espelho no treinador, e **os dois têm de bater bit a bit**. Critério: um verificador em Python lê o arquivo de pesos, calcula a saída de um conjunto fixo de posições em aritmética inteira e compara com um arquivo de valores de referência (golden) gerado pelo C++.

## Passos
1. Ler a documentação do Stockfish sobre o formato `.nnue` e a do Bullet **antes** de fixar a quantização (cuidado de licença: descrever, não copiar).
2. Fixar o layout e escrever o verificador em Python.
3. Só então a inferência em C++.
