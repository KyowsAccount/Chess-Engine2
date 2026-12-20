# Berserk
- **Repositório:** github.com/jhonnold/berserk (dono `jhonnold`; autor Jay Honnold, pelo cabeçalho de `datagen.c`)
- **Licença:** GPL-3.0 (SPDX `GPL-3.0`, lido de `/repos/jhonnold/berserk/license`)
- **Linguagem:** C (campo `language` da API)
- **Estudado:** commit `3e3c96b` (2026-12-10, master); última release: tag `14` (2026-05-24)
- **Data do estudo:** 2026-12-17
- **Elo CCRL:** 3627 (Berserk 14, 64-bit, 4 CPUs, lista 40/15; 1214 partidas), https://computerchess.org.uk/ccrl/4040/ . O README ainda cita 3514, desatualizado. Lista 40/2: 3761 (build 20250606, 8 CPUs; 1208 partidas), https://computerchess.org.uk/ccrl/404/

## Resumo
Berserk não é forte por ser barato. Acumula dezenas de ganhos pequenos, cada um validado por SPRT, e usa uma rede NNUE grande treinada em GPU. Para o Mapinguari, o aproveitável é a busca, que roda em CPU. Todo Elo abaixo é incremento sobre um motor que já tinha a técnica; o ganho da técnica-base no Mapinguari é não verificado.

## Vantagens que merecem ser incorporadas
Formato: ideia, por quê, Elo (link), custo, pré-requisito.
- **Base, NMP e LMR**: o que o Mapinguari não tem. Custo: médio. Pré-req: busca PVS. Referências: https://www.chessprogramming.org/Null_Move_Pruning e https://www.chessprogramming.org/Late_Move_Reductions. Ganho base: não verificado. Refinamento de NMP: +4.13 (https://github.com/jhonnold/berserk/commit/0afe5fa).
- **Busca, correção por histórico** (peões, não-peões, continuação): corrige a avaliação estática com o erro observado em posições parecidas. Elo: não-peões +2.72 (https://chess.grantnet.us/test/41027/), continuação +2.75 (https://github.com/jhonnold/berserk/commit/525dab9). Custo: baixo. Pré-req: hash de peões e histórico de lances.
- **Busca, LMR ajustado pelo histórico**: aplica o histórico de LMR continuamente, sobre um LMR já existente. Elo +1.94 (https://chess.grantnet.us/test/41078/). Custo: médio. Pré-req: LMR e histórico.
- **Busca, extensão tripla em lance muito singular**: Elo +6.73 (https://github.com/jhonnold/berserk/commit/0e42746). Custo: médio. Pré-req: busca singular.
- **Poda, ProbCut com corte guardado na TT** como limite inferior: Elo +3.00 (https://chess.grantnet.us/test/41222/); ajuste de SEE +3.11 (https://chess.grantnet.us/test/41241/). Custo: médio. Pré-req: busca rasa de verificação e TT.
- **Poda, RFP com "opponent worsening"**: Elo +1.65 (https://github.com/jhonnold/berserk/commit/899c0be). Custo: baixo. Pré-req: avaliação estática e flag de melhora.
- **Poda, reduzir mais lance ruim estaticamente em LMR**: Elo +1.42 (https://github.com/jhonnold/berserk/commit/17e2cfe). Custo: baixo. Pré-req: LMR.
- **Ordenação, killers, countermove, histórico de captura e de continuação**: base não verificado; refinamento de lances fáceis de captura +2.01 (https://github.com/jhonnold/berserk/commit/bc624e7). Custo: baixo. Pré-req: gerador de lances com etapas. Referências: https://www.chessprogramming.org/Killer_Heuristic e https://www.chessprogramming.org/Countermove_Heuristic.
- **QS, evitar quietos mais eficazmente**: Elo +2.88 (https://github.com/jhonnold/berserk/commit/d81bf31). Custo: baixo. Pré-req: quiescence.
- **TT, substituição alternada priorizando a posição recente**: Elo +3.76 (https://github.com/jhonnold/berserk/commit/fe1363a). Custo: baixo. Pré-req: TT com idade.
- **Paralelismo, votar o melhor lance entre threads**: Elo +3.53 (https://github.com/jhonnold/berserk/commit/a9a2943). Custo: baixo. Pré-req: threads com TT compartilhada (o Mapinguari ainda não tem). Compartilhar histórico de correção entre 8 threads: +4.18 (https://chess.grantnet.us/test/41034/).
- **NNUE, entradas de ameaça (60144) e rede pairwise**: Elo +3.27 no teste da arquitetura (https://chess.grantnet.us/test/41010/). Custo: alto. Pré-req: GPU, dados e trainer.
- **NNUE, quantização e atualização incremental**: cálculo da saída em int16 com camadas 2 e 3 quantizadas (#572, sem Elo citado), e ameaças calculadas a cada lance (#509, sem Elo citado). Elo não verificado por item. Custo: médio. Pré-req: acumulador incremental. Speedups de magics e FindNNZ no CReLU: +8.40 (https://chess.grantnet.us/test/40824/).
- **Ajuste, SPSA de constantes de busca e da camada final**: Elo +4.24 (https://chess.grantnet.us/test/41221/); +17.23 na camada final (https://github.com/jhonnold/berserk/commit/eef2a8a). Custo: médio. Pré-req: harness de SPRT.

## Desvantagens a evitar
- Depende de muitos jogos: os testes do autor vão de 18 mil a 79 mil partidas (ex.: https://chess.grantnet.us/test/41223/). Com 4 núcleos, use SPRT curto e aceite só resultado claro.
- Nem tudo ganha: há regressões, como SPSA com -14.12 (https://github.com/jhonnold/berserk/commit/e4a2148) e verificação em NMP com -0.68 (https://github.com/jhonnold/berserk/commit/accb7d6). Teste cada ideia.
- Os Elos dos commits são de self-play curto (10+0.1 e 60+0.6), não CCRL, e não se somam.
- Documentação inconsistente: o README descreve 2x(12288+60144 para 512), depois 512, 16, 32, 32, 1. O commit #600 descreve pairwise 512 e 8x[16 para 32 para 1]. Confirme no código antes de citar.
- O README cita "Aspiration Windows", mas não encontrei o termo em `src/`. Não verificado.
- Constantes SPSA sem explicação: não copie valores.

## NNUE e dados de treino
- Dados: `src/datagen.c` faz self-play com o próprio motor. Começa com 6 a 9 lances aleatórios, ou de uma posição de livro em arquivo FEN, e filtra com busca de verificação por profundidade e nós. Número de posições e engines de origem: não verificado.
- Trainer: bullet (MIT). Berserk o usa desde o commit 90e053b (#600). Antes, Grapheus, segundo o README. O bullet cita só GPUs (CUDA, ROCm, Metal): https://github.com/jw1912/bullet
- OpenBench: o README o credita, e o commit d0286ba (2026-08-29) diz "support genfens for openbench". As páginas de teste do grantnet citam OpenBench (verificado).

## Licença e clean-room
- Berserk é GPL-3.0. O Mapinguari (MIT) não pode copiar código, tabelas, constantes SPSA nem pesos. Reimplemente as ideias em código próprio, a partir desta nota.
- Não usar pesos nem dados do Berserk (derivados de GPL, e a licença dos dados não foi verificada).
- bullet é MIT (LICENSE, Jamie Whiting, 2023): pode ser usado como ferramenta.

## Fontes consultadas
- API GitHub (repo, licença, releases): https://api.github.com/repos/jhonnold/berserk
- README: https://github.com/jhonnold/berserk
- Histórico do repo (823 commits, clone sem blobs) e `src/datagen.c`, `src/search.c`, `src/nn/`: https://github.com/jhonnold/berserk/commits
- CCRL 40/15 e 40/2: https://computerchess.org.uk/ccrl/4040/ e https://computerchess.org.uk/ccrl/404/
- bullet: https://github.com/jw1912/bullet
- CPW (técnicas-base): https://www.chessprogramming.org/Null_Move_Pruning
- Firecrawl: 2 chamadas (busca instant e scrape da entrevista no TalkChess, sem dado técnico útil): https://talkchess.com/viewtopic.php?t=79949&start=10
