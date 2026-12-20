# Stockfish
- Repositório: github.com/official-stockfish/Stockfish (dono: official-stockfish; nome lido da API).
- Licença: GPL-3.0 (spdx_id "GPL-3.0", lido de /repos/.../license).
- Linguagem: C++.
- Commit estudado: 84eda064 (13/12/2026, topo da API no dia da consulta). Release citada: Stockfish 19 (commit edb0d9db, 05/09/2026).
- Data da consulta: 17/12/2026.
- Elo na CCRL: não verificado (lista Blitz 2m+1s em computerchess.org.uk/ccrl/404; não obtive o número).
- Ganho declarado da SF19 sobre a SF18: "até 44 pontos", mensagem do commit edb0d9db (testes: tests.stockfishchess.org/tests/view/6a85df4c5b1b38ebda864ccd). Afirmação do projeto; a página do Fishtest não expôs dados.

## Vantagens que merecem ser incorporadas

Busca:
- Redução de lances tardios (LMR) com divisor por profundidade em tabela, em vez de constante. Ajusta quanto cortar conforme profundidade. Ganho: não verificado (commit 95f36800). Custo baixo. Pré-requisito: ordenação com histórico.
- Poda por futilidade com margem contínua (transição suave, não degraus). Ganho: não verificado (commit 7bd32a51). Custo baixo. Pré-requisito: avaliação estática.
- ProbCut mais agressivo quando a posição melhora (commit d6483505). Ganho: não verificado. Custo baixo-médio. Pré-requisito: busca rasa e TT.
- Extensão singular com profundidade simplificada (commit 49ea5ded). Ganho: não verificado. Custo médio. Pré-requisito: TT com lance de exclusão.
- Poda nula com redução que depende da avaliação estática e varia entre threads ímpares/pares (commits 3e8fde75, 61c68717). Ganho: não verificado. Custo baixo.

Ordenação de lances:
- Histórico de capturas subdividido por casa atacada (commit eb0403f1). Ganho: não verificado. Custo baixo.
- Histórico de correção (correction history): corrige a avaliação estática com o erro observado; a versão atual separa por presença de damas (commit 7f531dcd). Ganho: não verificado. Custo médio. Pré-requisito: avaliação estática e histórico.
- Atualizar o histórico com mais profundidade quando a avaliação estática não previu o melhor lance (commit cc5e425c). Ganho: não verificado. Custo baixo.

Tabela de transposição:
- Penalizar entradas cujo valor inexato não casa com a janela atual (commit 319d61ef). Ganho: não verificado. Custo baixo.
- Envelhecimento secundário da TT (commit 94beadff). Ganho: não verificado. Custo baixo.

Paralelismo:
- Lazy SMP: threads independentes com histórico de continuação compartilhado (commit f9b002cf) e seleção de thread simplificada (commit 9449162d). Ganho: não verificado por número; a wiki mostra escalonamento quase linear medido por nós (wiki Useful-data). Custo baixo-médio. Pré-requisito: TT thread-safe. Adequado para 4 núcleos.

NNUE:
- Avaliação por rede neural: "> 80 Elo" no Fishtest contra a avaliação clássica, segundo o blog de 07/08/2020 (stockfishchess.org/blog/2020/introducing-nnue-evaluation). Verificado. Custo alto. Pré-requisitos: treino de rede e infraestrutura de testes.
- Atualização incremental do acumulador: sem ela, a wiki cita -67,55 ± 9,5 Elo (tests.stockfishchess.org/tests/view/64e8f64085e3e95030fd80bf). Verificado. Custo médio. Pré-requisito: rede NNUE própria.
- Arquitetura atual (SFNNv20, commit 26647279): features de ameaças e peões, 192 buckets de pilha de camadas escolhidos por padrão de peões e oficiais. O próprio commit diz que não se espera ganho de Elo. Custo alto. Evitar.
- Quantização int8/int16 e SIMD por arquitetura: ideia clara, detalhe não estudado. Custo alto.

## Desvantagens a evitar
- Sem Fishtest, um ganho pequeno não se distingue de ruído. Usar partidas em grande número e SPRT (fastchess ajuda a rodar, mas não substitui o método estatístico).
- NNUE exige treinar rede; com 4 núcleos e sem GPU, o custo de tempo é alto (não verificado em números).
- Muitos parâmetros afinados: copiar valores do projeto é proibido e não generaliza.
- Código SIMD separado por arquitetura (AVX2, AVX512, NEON, LSX/LASX) aumenta a manutenção.
- Simplificações "sem mudança funcional" são frequentes: exigem teste de regressão, não só revisão.
- Ganhos mínimos (ex.: 0,4 Elo para verificação exata de repetição, commit 54a85ce8) valem para correção, não para força.

## Licença e clean-room
- GPL-3.0 é incompatível com a licença MIT do Mapinguari se o código for copiado. Só reimplementar as ideias em prosa, com código próprio.
- Não copiar constantes, tabelas nem trechos. Citar nomes de técnicas é permitido.
- Registrar a origem da ideia (link) na mensagem do commit ou na documentação, sem colar código.

## Fontes consultadas
- Licença e repositório: api.github.com/repos/official-stockfish/Stockfish (e /license).
- Histórico de commits: api.github.com/repos/official-stockfish/Stockfish/commits (500 commits; a 6ª página deu limite de taxa).
- Release SF19: github.com/official-stockfish/Stockfish/commit/edb0d9db
- NNUE SFNNv14: github.com/official-stockfish/Stockfish/commit/5eeca739
- NNUE SFNNv20: github.com/official-stockfish/Stockfish/commit/26647279
- Blog NNUE: stockfishchess.org/blog/2020/introducing-nnue-evaluation/
- Blog SF12: stockfishchess.org/blog/2020/stockfish-12/ ("ao menos dez vezes mais pares de partidas vencidos que perdidos contra a SF11"; sem número de Elo)
- Wiki: github.com/official-stockfish/Stockfish/wiki (Useful-data)
- CCRL: computerchess.org.uk/ccrl/404/ (não aberta; sem número)
- Terceiros, não usados como número: chess.com "Stockfish 12 Released, 130 Elo Points Stronger".
