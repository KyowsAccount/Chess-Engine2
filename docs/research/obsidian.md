# Obsidian
- **Repositório:** https://github.com/gab8192/Obsidian (dono: gab8192). "An UCI chess engine".
- **Licença:** GPL-3.0 (spdx_id `GPL-3.0`, lido da API `/license`).
- **Linguagem:** C++ (repo principal; `src/fathom` é código de tablebases de terceiros).
- **Versão/commit estudado:** branch `main` (lido em 2026-12-17; último push 2025-10-16). Última release tagueada: v16.0 (2025-05-21). Commit exato não fixado.
- **Elo CCRL:** não verificado na lista oficial. Um post do TalkChess (https://talkchess.com/viewtopic.php?p=959133) cita ~3559 para Obsidian 10.0 em lista CCRL 40/15, sem data confirmada e sem abrir a página. Não verificado.
- **Força citada pelo autor:** README diz que, em 18/07/2024, era o 3º motor mais forte em 10+1s, atrás de Stockfish e Torch (https://github.com/gab8192/Obsidian). Autodeclarado.

## Vantagens que merecem ser incorporadas
Fonte de todas as ideias: código em `src/search.cpp`, `src/nnue.cpp`, `src/tt.cpp`, `src/threads.cpp`, `src/movepick.cpp`, `src/history.h`. Ganhos de Elo: só os de commit (SPRT no próprio texto do commit) — link: https://github.com/gab8192/Obsidian/commits/main. Os demais: "não verificado".

**Busca**
- Poda nula (NMP): só em nós `cutNode`, com redução dependente de profundidade e da avaliação. Por quê: corta nós com folga. Ganho: não verificado. Custo: baixo. Pré-req.: make/unmake de nulo, TT.
- LMR com tabela log×log e ajustes por histórico e "complexidade". Por quê: corta lances tardios. Ganho: não verificado. Custo: médio. Pré-req.: ordenação de lances e histórico.
- Poda de quietos perto da folha (razoring, reverse futility, futility, LMP) com margens por profundidade e "melhorando". Por quê: poupa nós fracos. Ganho: não verificado. Custo: baixo. Pré-req.: avaliação estática confiável.
- Probcut: busca rasa com beta elevado. Ganho: não verificado. Custo: médio. Pré-req.: busca rasa separada e TT.
- Extensão singular: busca com o lance da TT excluído. Ganho: não verificado. Custo: médio. Pré-req.: `excludedMove` no negamax e TT.
- Janelas de aspiração na raiz. Commit "Squared average score in asp window": Elo 1.24 ±0.99 (https://github.com/gab8192/Obsidian/commits/main). Custo: baixo. Pré-req.: iteração em profundidade.

**Ordenação e histórico**
- Histórico butterfly, de continuação (lances 1, 2, 4 e 6 plies atrás), de capturas, de peões (indexado pelo hash de peões) e correção de avaliação por hash de peões e de não-peões. Por quê: prevê quais quietos vão dar corte. Ganho: não verificado. Custo: médio. Pré-req.: MovePicker em estágios.
- MovePicker com estágios e tamanho reduzido. Commit "Shrink MovePicker": de 5.480 para 1.896 bytes (https://github.com/gab8192/Obsidian/commits/main). Custo: baixo.

**NNUE**
- Arquitetura: transformador de features com buckets de rei (13) e buckets de saída (8), acumulador incremental (add/sub por lance; refresh completo só quando o rei muda de bucket). Camadas L1 (1536 entradas), L2 (16) e L3 (32). Por quê: avaliação forte com atualização barata. Ganho: não verificado. Custo: alto. Pré-req.: dataset, trainer, SIMD, quantização.
- Quantização mista: transformador em int16, L1 em int8, L2 e L3 em float (`nnue.cpp`). Custo: médio-alto. Pré-req.: pipeline de quantização.
- Treino: dados do Lc0 com o trainer `bullet` (https://github.com/jw1912/bullet), segundo o README. Custo: alto (GPU ou muito tempo de CPU). Mapinguari tem 4 núcleos e sem GPU útil: inviável no curto prazo.

**Transposição (TT)**
- Buckets com idade, substituição por profundidade menos distância de idade, prefetch e limpeza paralela. Custo: baixo. Pré-req.: Zobrist (já existe no Mapinguari).

**Paralelismo**
- Threads auxiliares compartilhando a TT (`threads.cpp`). Não verificado se é Lazy SMP idêntico. Custo: médio. Pré-req.: TT thread-safe.

**Infraestrutura de teste**
- Testes com OpenBench (instância de Witek902, agradecida no README). Commits trazem SPRT (Elo, LLR, jogos) e a assinatura "Bench N" (contagem de nós), que confirma busca idêntica. Custo: baixo (prática). Pré-req.: servidor OpenBench ou fastchess local.

## Desvantagens a evitar
- GPL-3.0 incompatível com MIT do Mapinguari se houver cópia de código.
- Treino da rede exige muito cálculo (o README agradece 128 threads doadas e instância OpenBench); não cabe em 4 núcleos sem GPU.
- Dependência de Lc0 como fonte de dados; licença desses dados não verificada.
- Muitos parâmetros afinados por SPRT: sem infraestrutura de teste, a afinação é cara.
- Refresh de acumulador por bucket de rei é fonte de bugs de correção; exige testes de paridade.

## Licença e clean-room
- GPL-3.0: o Mapinguari pode reimplementar **ideias** (poda nula, LMR, histórico de continuação, buckets de rei) com código próprio, sem copiar trechos, nomes de variáveis ou tabelas.
- Não copiar constantes, margens nem parâmetros afinados desta nota ou do código.
- Antes de qualquer uso, confirmar com o usuário sobre a compatibilidade MIT/GPL.

## Fontes consultadas (links)
- Repositório (API GitHub, árvore e commits): https://github.com/gab8192/Obsidian
- README: https://raw.githubusercontent.com/gab8192/Obsidian/main/README.md
- Licença (API): https://api.github.com/repos/gab8192/Obsidian/license
- Releases: https://github.com/gab8192/Obsidian/releases
- Commits com SPRT: https://github.com/gab8192/Obsidian/commits/main
- Trainer: https://github.com/jw1912/bullet
- CCRL (busca; página não aberta): https://talkchess.com/viewtopic.php?p=959133
- Não consultados: wiki do Obsidian, CPW, lista CCRL oficial, artigos (alphaXiv).
