# Prompt para a Astra: medir os protótipos A e B

Astra, preciso que você meça dois protótipos do motor Mapinguari na sua máquina (a do EPYC). Eles não usam PEXT/PDEP: cortam trabalho inútil na busca. O Claude provou que a árvore de busca fica igual, mas **não mediu a velocidade**. Essa é a sua parte.

- Repositório: https://github.com/KyowsAccount/Chess-Engine2
- Branch: `mapinguari-v2/pesquisa-bmi2` (o motor dela é igual ao da `main` em `9371628`)
- Leia antes: `docs/research/pext-pdep-sturtevant/relatorio.md`, seções 4 e 5
- Patches, na mesma pasta: `prototipo-A.diff`, `prototipo-B.diff`, `prototipo-AB.diff`. Cada um se aplica sozinho sobre o motor limpo. **Não some A e B: use o AB.**

## O que cada um faz

- **A:** na quiescência, fora de xeque, gera só capturas e promoções, em vez de todos os lances (89% eram jogados fora).
- **B:** na poda de futilidade, descobre se o lance dá xeque antes de jogá-lo (34% dos lances executados eram desfeitos na hora, com cópia e atualização da rede).

## Regras

- Não altere G3, pesos, busca, níveis nem Elos. Não faça merge, não envie nada à `main` e não publique o site.
- Não converta velocidade em Elo.
- Mostre também os resultados ruins e inconclusivos. Se algo não rodar, escreva "não medido".
- Se achar erro nos patches, no relatório ou no medidor, diga qual e mostre como reproduzir.

## 1. Preparar

```bash
git clone -b mapinguari-v2/pesquisa-bmi2 https://github.com/KyowsAccount/Chess-Engine2 base
P=$PWD/base/docs/research/pext-pdep-sturtevant
for v in A B AB; do cp -r base $v; git -C $v apply $P/prototipo-$v.diff; done
for v in base A B AB; do
  cmake -S $v/engine -B $v/build/gen -G Ninja && cmake --build $v/build/gen
done
for v in base AB; do
  cmake -S $v/engine -B $v/build/bmi2 -G Ninja -DCHESS_BMI2=ON && cmake --build $v/build/bmi2
  (cd $v && bash scripts/build_pgo.sh)          # sai em $v/build-pgo/
done
```

Use o mesmo compilador e as mesmas opções em todos. Anote CPU, compilador, opções e o commit.

## 2. Correção, antes de medir

Se um item falhar, pare e relate.

1. `chess_engine bench` dá **79631** nós em todos os executáveis.
2. `ctest --output-on-failure` em `build/gen` das quatro versões e em `build/bmi2` das duas.
3. Funções novas contra as antigas, com 0 divergências:
   ```bash
   cd AB && g++ -std=c++17 -O2 -mpopcnt -Iengine/src $P/equivalencia.cpp \
     engine/src/{position,movegen,nnue,bitboard}.cpp -o equivalencia
   ./equivalencia $P/fens-perft.txt 4
   ```
   Resultado daqui: 277.955 posições, 1.696.287 capturas/promoções, 9.320.035 quietos, 0 divergências. Rode também com as suas 20.868 posições (um FEN por linha), profundidade 1.
4. A mesma prova com ASan e UBSan, em profundidade menor. Aqui isso **não foi feito**.
5. Revise os patches procurando casos que faltem: en passant, promoção com e sem captura, peça cravada, xeque descoberto e roque que dá xeque.

## 3. Velocidade nativa

O medidor é `base/tools/medicoes/bmi2.py`. Ele para sozinho se algum lance, nota, linha, profundidade ou número de nós divergir. **O suporte a Linux é novo e não foi testado:** a coluna `ciclos` traz o tempo de CPU em nanossegundos. Faça antes um teste curto e confira que ela não sai zerada e que fica perto de `ms`.

```bash
F=base/docs/research/dados/bmi2
M="base=base/build/gen/chess_engine A=A/build/gen/chess_engine B=B/build/gen/chess_engine AB=AB/build/gen/chess_engine"
for pos in astra novas; do for d in 10 11 12; do
  taskset -c 2 python3 base/tools/medicoes/bmi2.py medir $F/$pos-90.json $d gen-$pos-d$d.csv $M
  python3 base/tools/medicoes/bmi2.py resumo gen-$pos-d$d.csv base
done; done
python3 base/tools/medicoes/bmi2.py blocos base gen-*.csv
```

- **Uma série por vez**, com a máquina parada e um núcleo livre. Descarte só série com interferência comprovada, guarde-a e diga por quê.
- Repita `base` × `AB` com os executáveis BMI2 e com os PGO, em D10 e D11.
- Se puder, rode `perf stat -e cycles,instructions,branch-misses,cache-misses,L1-dcache-load-misses` em `bench 13`, nas quatro versões. Se a máquina virtual não der os contadores, registre isso.
- Compare memória máxima (`/usr/bin/time -v`) e tamanho do executável.

## 4. Velocidade no site (WebAssembly)

É o resultado que mais interessa, porque os patches servem ao navegador.

1. Compile o WASM de `base`, `A`, `B` e `AB` com `engine/wasm/build.sh`, sempre com o mesmo clang.
2. Rode `node --no-warnings engine/wasm/test_wasm.mjs` em cada um: 46 verificações, 0 falhas.
3. No Chromium, use as mesmas configurações do seu teste anterior: D3 MultiPV 3, D6 MultiPV 1, D9 MultiPV 1 e D12 MultiPV 2. Compare nós (têm que ser iguais), tempo e intervalo de 95%.
4. Os bots com profundidade fixa devem jogar igual. **Forte (0,9 s) e Máximo (2,8 s) têm limite de tempo:** um motor mais rápido pode ir mais fundo e ficar mais forte. Diga quantos nós e que profundidade cada versão alcança nesses dois tempos. Não mude os Elos.

## 5. Como decidir

Para cada patch, com a mesma árvore e o intervalo de 95% sorteando **blocos**:

- **Aprovar:** intervalo inteiro acima de zero nas duas amostras, no nativo e no WASM.
- **Rejeitar:** intervalo inteiro abaixo de zero em algum dos dois.
- **Inconclusivo:** o resto. Diga quanto falta medir.

Se A ou B sozinho for tão bom quanto AB, prefira o mais simples.

## 6. Entregar

Um ZIP com:

- `README.md`: resumo, ambiente, comandos, tabelas de ganho por versão e por série, e a decisão para A, B e AB
- CSVs brutos, saídas do `perf` e registros dos testes
- patches corrigidos, se precisar mudar algo, com o motivo
- um prompt curto para o Claude integrar o que for aprovado
- `SHA256SUMS`
