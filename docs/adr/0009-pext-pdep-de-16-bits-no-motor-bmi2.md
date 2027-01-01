# ADR 0009: ataques por PEXT/PDEP de 16 bits num motor BMI2 à parte

**Status:** aceito como opção desligada por padrão em 2026-12-30 · **Quem decide:** usuário

## Contexto
A tabela de ataques de torre e bispo (magic bitboards) ocupa 841 KiB. A Astra comparou formas menores num AMD EPYC e indicou PEXT/PDEP com 16 bits para o motor nativo. O WebAssembly e o ARM não têm essas instruções, e os AMD até o Zen 2 têm, mas as executam em microcódigo: 18 ciclos em vez de 3 ([uops.info](https://uops.info/html-instr/PEXT_R64_R64_R64.html)).

## Decisão
1. `-DCHESS_BMI2=ON` compila um motor à parte. PEXT dá o índice, a tabela guarda 16 bits e PDEP refaz o ataque. O padrão é **OFF**: magic de 64 bits no motor genérico, no site e no ARM.
2. A escolha é por `CHESS_BMI2`, não por `__BMI2__`: aceitar a instrução não quer dizer executá-la depressa.
3. A opção vale para a pasta de build inteira, porque a estrutura está num header. Use uma pasta só para ele.
4. `cpu_bmi2.cpp`, compilado sem BMI2, roda antes de tudo: numa CPU sem suporte, avisa e fecha. O motor se apresenta como `Mapinguari 0.5 BMI2`.

## Por que está certo
PDEP(PEXT(a, r), r) = a AND r. Todo ataque `a` está dentro dos raios `r` da peça, então volta igual. Os raios têm no máximo 14 casas (torre) e 13 (bispo): cabem em 16 bits. `mask` (sem as pontas) dá o índice; `rays` (com as pontas) guarda o ataque.

## Evidência (Intel Core i3-9100, g++ 15.2, núcleo fixo)
Ganho em ciclos do processo contra o magic atual. Mesmos lances, notas, linhas e nós em todas as buscas.

| Versão | Tabela | Ganho [IC 95%] | Blocos a favor |
|---|---:|---|---:|
| **PEXT/PDEP 16 bits** | 210 KiB | **+2,67%** [+2,33; +3,02] | 20 de 20 |
| PEXT 64 bits | 841 KiB | +1,91% [+1,32; +2,45] | 19 de 20 |
| Magic com `-mbmi2` | 841 KiB | +1,50% [+0,89; +2,03] | 19 de 20 |
| Magic 8 bits com dicionário | 155 KiB | −4,17% [−4,47; −3,88] | 0 de 20 |
| **16 bits, PGO contra PGO** | 210 KiB | **+2,20%** [+1,73; +2,65] | 18 de 18 |

A compactação sozinha (16 bits contra PEXT 64) vale +0,76% [+0,31; +1,21]; contra o magic com `-mbmi2`, +1,16% [+0,66; +1,67].

- **Como foi medido:** 90 posições da Astra e 90 novas, de 90 partidas distintas, em D10 e D11. Cada bloco reabre todos os motores. O intervalo sorteia blocos.
- **O método mudou depois de ver os primeiros números.** Na primeira rodada, os motores ficaram abertos a série toda, e o ganho em ciclos do 16 bits foi +4,17, +4,11, +3,64 e +1,37%. A diferença entre séries passava do intervalo, daí reabrir os motores.
- **Uma série PGO ficou fora da conta.** A de posições novas em D11 rodou a 1,07 milhão de nós/s, metade das outras: algo disputou o processador. Com ela, o ganho seria +2,65% [+2,15; +3,18], 24 de 24 blocos. Falta repeti-la.
- **Dados:** `docs/research/dados/bmi2/series.zip` tem todas as séries, por posição, inclusive as da primeira rodada (`abertos-`) e a disputada (`disputada-`). A tabela sai de `bmi2.py blocos magic` sobre `astra-d1?.csv` e `novas-d1?.csv`; a linha do PGO, sobre `pgo-*.csv`.
- **Tempo de relógio:** oscilou até uns 30% por bloco e não serve para decidir aqui.
- **Correção:** 1.119.744 ocupações, 20.868 posições contra o python-chess, `ctest` 15 de 15, perft inicial até D6.

Por série, sorteando posições dentro de cada fase (20.000 sorteios):

| Série | Nós/s, magic → 16 bits | Ganho em ciclos [IC 95%] |
|---|---|---|
| Astra D10 | 1.780.513 → 1.846.220 | +2,74% [+2,49; +3,00] |
| Astra D11 | 1.959.868 → 2.009.425 | +2,48% [+2,26; +2,72] |
| Novas D10 | 1.852.068 → 1.893.176 | +2,61% [+2,16; +3,16] |
| Novas D11 | 1.833.093 → 1.881.547 | +2,36% [+1,95; +2,93] |

| Motor inteiro | Genérico | BMI2 |
|---|---:|---:|
| Memória do processo | 6.880 KiB | 6.244 KiB |
| Executável | 3.520.860 bytes | 3.520.298 bytes |
| Pronto em (normal; PGO) | 21,7; 27,6 ms | 24,4; 21,8 ms |

A partida não mostra diferença: o sinal troca entre os dois pares.

## Opções consideradas
- **PEXT de 64 bits:** mais simples, sem PDEP, mas um pouco mais lento e com a tabela grande.
- **Só ligar `-mbmi2`:** metade do ganho, sem mudar código, com a mesma restrição de CPU.
- **8 bits com dicionário:** menor de todas e mais lenta, porque faz duas leituras em fila.
- **PEXT imitado no WebAssembly:** a Astra mediu cerca de 17% mais lento.

## Consequências
- Há dois motores nativos para compilar e testar.
- O ganho não foi convertido em Elo.
- Não medidos: Ryzen 5 5600X, profundidades acima de 11, contadores de cache e de desvios. O motor não informa `seldepth`. ASan não rodou (falta a biblioteca no MinGW daqui); o UBSan passou nos ataques.
- **Voltar:** compilar sem a opção. Nada mais muda.
