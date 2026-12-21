# Síntese da Fase 1: o que incorporar ao Mapinguari

Escrita em 2026-12-18 a partir das oito notas (links no fim). Cada engine foi lida num commit fixado (`dados/versoes-estudadas.md`). Os números de Elo vêm das mensagens de commit, e as citações de código foram conferidas por máquina contra esses commits (resultado na última seção). As previsões para o Mapinguari são minhas e vão ser confirmadas ou refutadas pelo SPRT da Fase 2.

## Como ler os números

Cada Elo tem um nível de evidência:

- **A**: medido no commit que *introduziu* a técnica na engine. É o análogo mais próximo do nosso caso.
- **B**: medido como ajuste de uma técnica que já existia.
- **C**: só documentado (texto do autor, README, artigo), sem margem de erro.
- **D**: sem fonte. É hipótese minha, e vem sempre marcada.

Cinco limites valem para tudo abaixo:

1. Só testes **aprovados** chegam ao git. Os que falharam não aparecem, então não dá para estimar com que frequência uma técnica funciona. Um ganho que acabou de passar o SPRT tende a estar inflado (maldição do vencedor).
2. Ganhos não se somam por regra. Uma cadeia dentro de uma engine (cada passo medido contra o anterior) encadeia, mas a soma ignora todos os outros commits entre as introduções, e cada SPRT aprovado vem inflado. Por isso a soma da seção do M1 é um limite superior de plausibilidade, não uma previsão.
3. As medições são de engines acima de 3000 Elo, contra versões anteriores delas mesmas, com 1 thread e controle de tempo curto (8 a 60 s). O Mapinguari tem ≈ 2018 na escala `UCI_Elo`. Para técnicas básicas o ganho pode ser maior aqui, mas isso é hipótese (nível D).
4. A mediana dos ajustes finos é 2,05 Elo (quartis 1,3 e 3,8; 957 medições de ganho sem ressalva). Isso mede o *ajuste* de uma técnica já madura, não o ganho de *introduzi-la*. As introduções de null move, LMR, futilidade e aspiração no Stockfish (2008 a 2013) e no Ethereal (2016) vieram antes de qualquer medição registrada.
5. O TSV (`dados/ganhos-medidos.tsv`) guarda uma medição por commit. Em 1.029 de 2.802 linhas o commit trazia mais de um teste e, fora do Stockfish (onde STC e LTC vêm rotulados), o minerador não sabe qual é o geral. Essas linhas levam `varios_testes` na coluna `ressalva` (também `960`, `poucos_jogos`, `margem_alta`) e ficam fora de qualquer estatística. A marca é conservadora, porque a maioria é STC mais LTC comuns. Ela evita o caso da Caissa e do Obsidian, em que o TSV tinha o teste de finais ou de nós fixos no lugar do geral. Para qualquer número que importe, leia o commit.

"Ganho" no TSV significa que o limite inferior do SPRT era ≥ 0, não que o intervalo de confiança exclua o zero: 48 das 154 linhas de ganho do Obsidian cruzam o zero.

## Onde o Mapinguari está

Lido em `engine/src/search.cpp` (416 linhas): PVS com aprofundamento iterativo e janela cheia na raiz (sem aspiração); tabela de transposição de uma casa só, 16 bytes por entrada, com época e idade; repetição e regra dos 50 lances; ordenação só por lance da iteração anterior, lance da tabela e MVV-LVA; quiescência que gera todos os lances legais e depois filtra capturas (linhas 206 a 217), sem poda; uma thread. Não há extensão de xeque, null move, redução de lances tardios, histórico, killers, SEE, poda nem Lazy SMP.

## Pré-requisitos antes do primeiro SPRT da Fase 2

- **F10** (estouro de tempo na profundidade 1, `HANDOFF.md`): corrigir antes, senão o ruído de tempo entra em todo teste. F9 e F16 também, cada um com teste vermelho primeiro.
- **Ferramentas nesta máquina:** Stockfish 19, fastchess e os livros não estão aqui (`C:\Users\Gamer\Tools` não existe em `ADM`). Reinstalar exige o seu aval.
- **Binário OLD fixo:** `scripts/build_version.sh` nunca rodou no Windows, e todo `make sprt` precisa dele.
- **Velocidade bruta:** medir nós por segundo antes e depois de gerar só capturas na quiescência. No Obsidian, só trocar o jeito de alocar a TT com páginas grandes (Linux) deu +26.39 ±8.72 [0fb4cb1215] (A), então velocidade rende Elo medível nesse nível. Não tem número para o Mapinguari (D).

## Lista priorizada para a Fase 2

Ordem de implementação, uma por SPRT. A ordem segue dependência (histórico antes de LMR) e custo (P = menos de 50 linhas, M = 50 a 300, G = mais que isso). A coluna "Previsão" é hipótese minha, nível D, baseada na evidência da coluna anterior.

| # | Ideia | Evidência medida | Previsão | Custo | Depende de | Engines |
|---|---|---|---|---|---|---|
| 1 | **Null move** (R = 3 + depth/4, sem rodar só com rei e peões, verificação em profundidade alta) | "~60 Elo" em 1+0.1, texto do autor, sem SPRT [204da1c359] (C); ajustes +5.37 ±3.80 [94e78e35] e +1.90 ±1.45 [ae20bdc89e] (B) | +40 a +100 | P | nada | [caissa](caissa.md), [ethereal](ethereal.md), [obsidian](obsidian.md), [koivisto](koivisto.md) |
| 2 | **Killers, countermoves, histórico butterfly e seletor de lances em estágios** (TT, capturas boas, killers, quietos por histórico, capturas ruins) | ajuste +3.50 ±2.48 [bd26c8f60b] (B). O +43.66 [8c4143b206] que constava aqui é a introdução do histórico de **continuação** (ideia 8) e não conta para esta. Introdução de killers, countermoves e butterfly: sem medição em nenhuma das oito (o Ethereal os tem no seletor, `c8261e6`, sem número) | +40 a +100 (D: sem medição de introdução) | M | nada | [stockfish](stockfish.md), [obsidian](obsidian.md), [koivisto](koivisto.md), [berserk](berserk.md) |
| 3 | **LMR** (tabela log×log, ajustada pelo histórico) **e LMP** | LMR +51.5 ±27.0 [aac52979d0] (428 jogos, sem SPRT, A); LMP +28.25 ±16.71 [bb77ee2698] (A); ajuste de LMR +3.85 ±3.08 [beba3c0b07] (B) | +40 a +90 | M | 2 | [obsidian](obsidian.md), [ethereal](ethereal.md), [koivisto](koivisto.md) |
| 4 | **Reverse futility e futilidade**, com `improving` | RFP +29.0 ±18.8 [d0b532a968] (816 jogos, sem SPRT, A); futilidade +8.17 ±6.49 [3753987a07] (A); `improving` +2.92 ±2.81 [9d0c43de] (B) | +20 a +50 | P | nada | [obsidian](obsidian.md), [ethereal](ethereal.md) |
| 5 | **Janela de aspiração e IIR** (reduzir 1 ply sem lance da tabela) | aspiração +1.82 ±1.20 [5be570c] (A); IIR +6.74 ±4.67 [7ba082b] (A, 8 s) e +2.88 ±2.25 [3071b40] (60 s) | +5 a +20 | P | nada | [berserk](berserk.md), [stockfish](stockfish.md), [ethereal](ethereal.md) |
| 6 | **Tabela de transposição em buckets** de 3 entradas, troca por idade, prefetch, avaliação guardada | +24.6 [3e7a7f6658] (combinado com outra mudança, A); +5.58 ±5.59 [f5a1a46b0e] (A); prefetch +7.04 ±3.86 [a635eb2fc0] (B); Caissa "~30 Elo" [9cf3cbdf20] (C) | +10 a +30 | M | nada | [viridithas](viridithas.md), [obsidian](obsidian.md), [caissa](caissa.md), [koivisto](koivisto.md) |
| 7 | **SEE** (ordenar capturas, podar capturas e quietos ruins) e **poda na quiescência** (SEE e delta pruning) | SEE de quietos +6.19 ±4.58 [3537fbea49] (B); quiescência com SEE +1.54 ±1.64 [da8513f0ea] (B). Introdução do SEE: sem medição. Delta pruning, introdução: +21.95 ±11.05 [stash e9c635b8ab] e +11.28 ±8.91 [STRO4K a3a0355d74] (A) | +15 a +50 | M | 2 | [koivisto](koivisto.md), [stockfish](stockfish.md), [delta pruning](historico-continuacao-e-delta.md) |
| 8 | **Histórico de continuação e de capturas** | +43.66 ±20.91 [8c4143b206] e +8.88 ±5.20 [tcheran a631fa73dc] (A); ajuste +1.94 ±1.79 [d7e1f05] (B) | +10 a +45 | M | 2 | [obsidian](obsidian.md), [berserk](berserk.md), [continuação](historico-continuacao-e-delta.md) |
| 9 | **Extensão singular** (com multicorte e extensão negativa) | +17.46 ±13.70 [6447a9c062] (A); no Ethereal foram três partes medidas em sequência (`aa36bc0`), que não se somam | +6 a +18 | M | 2, 6 | [obsidian](obsidian.md), [ethereal](ethereal.md), [koivisto](koivisto.md) |
| 10 | **Gestão de tempo** (fração de nós no melhor lance, estabilidade, queda da avaliação; lances restantes por curva, não 30 fixos) | +13.12 ±7.12 [690719e6c4] e +10.33 ±6.20 [7172cb5ee8] (B); +3.26 ±4.13 [1476b9d] (B) | +3 a +13 | P | nada | [koivisto](koivisto.md), [obsidian](obsidian.md), [berserk](berserk.md), [leela](leela.md) |
| 11 | **ProbCut** | +4.37 ±3.32 [ac9c2e3df5] (A); ajustes +1.85 ±1.42 [3e3c96b] e +2.02 ±2.36 [42392f5681] (B) | +2 a +6 | M | 6 | [caissa](caissa.md), [berserk](berserk.md) |
| 12 | **Histórico de correção da avaliação** | introdução +1.60 ±1.54 [b4d995d0d9] (A, Stockfish); +5.61 ±2.99 [302ec63939] (A, Obsidian). Só testado com NNUE: com avaliação clássica é D | +2 a +6 | M | 2 | [stockfish](stockfish.md), [obsidian](obsidian.md) |
| 13 | **Lazy SMP** (4 threads, TT compartilhada, voto no lance final) | A introdução não tem medição em nenhuma das oito. Só o voto: +3.79 ±3.60 [1ea205cdbe] e +4.89 ±2.83 [62618e524a] | sem número; medir 4 threads contra 1 | G | 6 | [stockfish](stockfish.md), [obsidian](obsidian.md), [caissa](caissa.md) |

O razoring não entra. O Ethereal o removeu em 2020 sem perda mensurável (simplificação aprovada, +0.45 ±1.82 [69850324f4]), e o Stockfish o mantém só com simplificações. Se um dia entrar, a evidência é +7.17 ±4.62 [3a55e560e0] (Berserk, A).

### O M1 (+150 Elo) é plausível?

O Obsidian mediu, em sequência e sempre contra a versão anterior, as introduções de LMR, LMP, RFP, histórico contínuo, singular, futilidade e TT em buckets. Somadas, dão **+184 ±45 Elo** (margens somadas em quadratura, 95%). Só as medidas por SPRT, sem as duas partidas curtas de LMR e RFP, dão **+103 ±31**.

Isso não é uma previsão para o Mapinguari. A soma ignora os outros commits entre as introduções, cada SPRT aprovado vem inflado, e o Obsidian tinha outro nível quando mediu. Serve como limite superior de plausibilidade: +150 não é uma ordem de grandeza absurda, e o limite inferior da soma mais conservadora (+72) fica abaixo da meta. Também não inclui null move, killers, SEE nem aspiração, que o Obsidian não mediu na introdução. A Fase 2 registra a previsão e o resultado de cada ideia lado a lado em `docs/elo.md`.

## Fase 3: NNUE

**Quanto rende.** O Stockfish mediu a NNUE contra a própria avaliação clássica: +92.77 ±2.1 [84f3e86790] (10+0.1, 1 thread). O Ethereal mediu +97.00 ±3.47 [b9b8463] (10+0.1s) com uma rede HalfKP própria; o TSV traz +121.51 de outro bloco do mesmo commit. A avaliação clássica do Mapinguari é bem mais simples que a do Stockfish, então a diferença pode ser maior, mas uma rede pequena treinada com poucos dados também pode ficar abaixo do esperado. Previsão: ≥ +100 (D). Para o M2 (NNUE vence a clássica no SPRT), o risco está no treino, não na inferência.

**Arquitetura de partida.** As engines pequenas documentadas no código são simples. O Koivisto usa entrada peça×casa×cor×bucket de rei, 512 neurônios ocultos, pesos int16 e saída única: {koivisto/src_files/nn/defs.h:36 \| #define HIDDEN_SIZE    (512)}. O Berserk usa {berserk/src/nn/defs.h:23 \| #define N_KING_BUCKETS 16}, 512 ocultos e 8 buckets de saída por número de peças. Proposta (nível D): começar com 768 entradas → 128 a 256 neurônios por perspectiva → 1, int16, acumulador incremental, só AVX2, **sem buckets**. O objetivo da primeira rede é provar o pipeline inteiro (dados, treino, quantização, inferência igual ao treinador). Buckets de rei e de saída entram depois, um por SPRT. O `nnue.md` do nnue-pytorch recomenda começar simples (citação na nota do Stockfish).

**Lições de treino já pagas por outros.**

- Um gerador de dados com defeito custou caro no Viridithas: {viridithas/notes/networkhistory.txt:101 \| -58.1 +/- 15.4, LOS: 0.0 %, DrawRatio: 34.2 %}. O autor atribui isso a posições ruidosas que o gerador não excluía. O filtro padrão remove lances táticos e xeques e exige ao menos 16 lances.
- Mais épocas nem sempre ajudam: {viridithas/notes/networkhistory.txt:30 \| -41.6 +/- 7.5 Elo, LOS: 0.0 %}.
- A Caissa mistura o resultado da partida com a avaliação, e o peso do resultado cai com o número do lance: {caissa/src/utils/CudaNetworkTrainer.cpp:572 \| const float wdlLambda = lambda * expf(-(float)pos.GetMoveCount() / 120.0f);}. Posição com resultado de tablebase usa o resultado exato. É o análogo do lambda ajustável pedido no prompt.
- A Leela guarda por posição o valor da busca e o resultado separados e mistura no treino: {lczero-training/tf/tfprocess.py:491 \| self.qMix = lambda z, q: q * q_ratio + z * (1 - q_ratio)}. O padrão é zero, ou seja, só o resultado: {lczero-training/tf/tfprocess.py:485 \| q_ratio = self.cfg['training'].get('q_ratio', 0)}. O exemplo do treinador novo também treina só a cabeça do resultado. Misturar não é consenso, então o lambda entra como parâmetro com SPRT por geração, como o prompt pede.

**O que bloqueia.** O treinador da Caissa só roda em CUDA e o nnue-pytorch exige PyTorch com GPU para ser prático. O `bullet` (MIT) é Rust, e o Rust não foi aprovado nesta máquina. Não verifiquei se o `bullet` roda só em CPU, nem se a GT 1030 serve para PyTorch. Isso é decisão sua e pesquisa da Fase 3 (ver "Decisões").

## Fase 4: aprender com as jogadas das pessoas

**Política humana (item b).** A Maia (CSSLab/maia-chess, feita sobre a Leela, arXiv 2006.01855) é uma rede de 6 blocos × 64 filtros treinada com cerca de 12 milhões de partidas do Lichess por faixa de rating (1100 a 1900). Usada só como política, sem busca, acerta mais de 52% dos lances humanos (nível C). A conta do agente dá ≈ 30 milhões de multiplicações-acumulações por avaliação, o que só cabe num i3 se for chamada na raiz (não medido). O README da Maia declara GPL para o software e não diz nada sobre a licença dos pesos. Caminho seguro: treinar uma política própria nos dados do Lichess (CC0). A temperatura padrão da política na Leela é 1,359: {lc0/src/neural/shared_params.cc:69 \| options->Add<FloatOption>(kPolicySoftmaxTemp, 0.1f, 10.0f) = 1.359f;}. Pela regra do prompt, a política só entra na ordenação se o SPRT ou o erro médio contra o Stockfish 19 melhorar. Previsão: sem número (D), custo G.

**Livro (item a) e análise que explica o erro (item c).** Nenhuma das oito notas cobre estatística de resultado por posição nem análise explicativa. A Fase 4 precisa de pesquisa própria sobre o banco do Lichess. Um dado de partida: a campanha antiga rejeitou o livro do Lichess (−7).

**Autojogo variado para gerar dados.** A Leela usa temperatura, ruído de Dirichlet na raiz (ε = 0,25) e desistência com "playthrough", em que parte dos jogos ignora a desistência para medir falsos positivos (AlphaZero, arXiv 1712.01815). O análogo em alfa-beta é sortear o lance entre os melhores por softmax dos scores. O Viridithas faz 8 lances aleatórios na raiz e filtra o ruído (nota do Viridithas). Nível C.

## Fase 5: pontos de matemática que as notas já apontam

- **Probabilidade de vitória em função da avaliação.** O Lc0 usa um modelo logístico com dois parâmetros: {lc0/src/search/classic/search.cc:251 \| auto w_new = FastLogistic((-1.0f + mu_new) / s_new);}, em que μ é o valor e s a nitidez, e o empate é o que sobra. Um valor de μ = +1,00 equivale a 50% de vitória das brancas: {lc0/changelog.txt:219 \| means 50% white win chance.}. Para o `docs/matematica.md`: ajustar μ e s com as partidas do próprio Mapinguari e conferir com teste automatizado. O Stockfish também tem um modelo de WDL, que as notas não estudaram.
- **Tempo por lance.** A Leela estima os lances restantes por uma curva log-logística (mediana 51,5): {lc0/src/search/classic/stoppers/legacy.cc:75 \| params.GetOrDefault<float>("midpoint-move", 51.5f)),}. O Mapinguari divide por 30 fixos (`engine/src/uci.cpp:159`). Sem medição (nível D), custo P, entra junto com a gestão de tempo (item 10).
- **Elo por dobra de tempo ou profundidade.** Nenhuma nota traz o número, e é a ligação entre velocidade e força. Medir no Mapinguari: ele contra ele mesmo com tempo ×1, ×2 e ×4.

### O que da Leela não serve

A busca PUCT precisa da política de uma rede em cada nó. O AlphaZero avalia 80 mil posições por segundo contra 70 milhões do Stockfish (arXiv 1712.01815). Lote e perda virtual existem para a GPU. A rede grande (SE-ResNet ou transformer com smolgen) gasta 214 milhões de FLOPs por avaliação (arXiv 2409.12272): fora do orçamento de um i3. A força da Leela na CCRL 40/15 (Lc0 0.28.0 w744204: 3332 ±12, 14/12/2026) não é comparável: hardware desconhecido.

## O que não incorporar agora

- **Afinação em escala de Fishtest:** o Stockfish usou 127 mil e 106 mil partidas em controle muito longo para uma afinação de busca (+5.52 ±3.87 [61acbfc7d3]). As dezenas de constantes SPSA do Berserk e do Stockfish valem para o nível e a rede deles. Aqui as margens são calibradas para uma avaliação clássica e precisam ser medidas.
- **Entradas de ameaça:** 59.808 entradas no Berserk (+7.22 ±3.35 [90e053b]) e 60.144 na Caissa (+20.58 ±6.13 [7d820a9af7]). Custo G e exigem rede e dados muito maiores.
- **AVX-512, NEON e RISC-V:** o i3-9100 tem AVX2 e não tem AVX-512.
- **Troca constante de rede:** 30 linhas de NNUE no TSV do Obsidian, 21 delas trocas de rede ("New net" e variações). Depende de um pipeline de treino contínuo que não existe aqui.
- **Avaliadores de finais e Syzygy:** a Caissa tem bitbase de KPK e avaliadores por material, sem medição isolada (nível C), e a remoção de um deles (KBNvK) ficou mal medida no TSV. Tablebases Syzygy não foram estudadas nas oito notas.
- **Livro de aberturas:** o do Lichess já foi rejeitado na campanha antiga (−7). A Fase 4 reabre a pergunta com estatística por posição.

## Decisões que dependem de você

1. **Treino da NNUE (Fase 3):** instalar Rust (para o `bullet`), usar PyTorch em CPU, ou alugar GPU. Cada caminho muda o custo e o prazo. Nenhum foi testado nesta máquina.
2. **Testes com vários PCs:** o `HANDOFF` diz que as fases serão divididas entre computadores. O OpenBench (de Andrew Grant, usado pelo Ethereal) distribui partidas entre máquinas e registra cada SPRT com link, e o fastchess + `make sprt` não faz isso. Não verifiquei o custo de montar o servidor dele (nota do Ethereal, "Não verificado").
3. **Licença:** o Mapinguari continua MIT, e nada foi copiado. Seis das oito engines são GPL-3.0, o Viridithas é **AGPL-3.0** e só a Caissa é MIT. Se um dia você quiser portar código, só o da Caissa é compatível, com aviso de copyright.
4. **Reinstalar as ferramentas** de medição nesta máquina (Stockfish 19, fastchess, livros), com os hashes de `docs/ambiente.md`.
5. **Push:** a pasta não tem `.git`. O plano é commitar sobre a branch `mapinguari-v2/fase-0` e empurrar só com o seu aval.

## Lacunas

- **Força das engines:** a única fonte achada foi um post do TalkChess (Obsidian 10.0 com 3559 na CCRL 40/15, lista de 2024-02-24, fonte secundária). Não consultei a CCRL para as outras.
- **Introdução sem medição:** null move, LMR, futilidade, aspiração e killers no Stockfish e no Ethereal vieram antes dos registros. Os níveis A da tabela vêm do Obsidian, do Berserk, da Caissa e do Viridithas.
- **Lazy SMP:** nenhuma das oito mediu a introdução. O ganho em 4 threads é desconhecido.
- **Histórico de correção com avaliação clássica:** só foi testado em engines com NNUE.
- **Nada foi compilado ou executado** nas oito engines. As notas são leitura de código e de histórico.
- **Taxa de acerto das técnicas:** impossível estimar, porque só os testes aprovados estão no git.

## Resultado do juiz externo

Dois juízes que não são eu nem o usuário: o **código das engines no commit fixado** e as **medições gravadas nas mensagens de commit** (SPRT do OpenBench e do Fishtest). Quem os consulta é `tools/pesquisa/verificar_citacoes.py`, que roda sem mim.

| Nota | Citações de código | Elo com hash |
|---|---|---|
| stockfish | 32/32 | 58/58 |
| leela | 31/31 | 0/0 (não grava SPRT) |
| berserk | 28/28 | 11/11 |
| obsidian | 21/21 | 18/18 |
| viridithas | 20/20 | 1/1 |
| koivisto | 25/25 | 12/12 |
| ethereal | 15/15 | 7/7 |
| caissa | 17/17 | 9/9 |
| síntese | 11/11 | 38/38 |
| **Total** | **200/200** | **154/154** |

O que isso prova e o que não prova:

- **Prova** que cada linha citada existe no commit fixado com aquele texto (até 5 linhas de folga) e que cada Elo escrito como `valor [hash]` ou `hash … valor ±margem` aparece na mensagem desse commit ou no TSV. Números sem hash (por exemplo, o 2105 ±28 do artigo da Leela) não são conferidos pela máquina.
- **Não prova** que a linha sustenta a frase. Para isso sorteei 3 citações por nota (24 no total) e li a frase ao lado do código: **20 sustentavam por inteiro, 4 só em parte** (uma linha de cabeçalho citada para "Threats, PP e K32H3" mostrava outra coisa; "buckets de rei espelhados" sem citação própria; um Elo de estágio de ordenação colado a outra frase; um ganho de ~20 Elo que o autor atribui a "filtro de ruído, mais dados"). As 4 foram corrigidas e a verificação rodou de novo. Nenhuma amostra contradizia a nota. Esta conferência semântica foi feita por mim, não por um juiz externo, e cobre 24 de 200 citações.
- **Defeitos que o processo achou e foram corrigidos** (cada um mudaria um número desta síntese): o minerador não lia o `SPRT | 60.0+0.60s` do Berserk, aceitava teste Chess960 e de poucas partidas como ganho (+93.7 e +94.9 Elo falsos), contava o mesmo commit duas vezes quando tinha STC e LTC, classificava "King Buckets" como tabela de transposição e, nos commits com mais de um teste, podia guardar o de finais ou de nós fixos no lugar do geral (Caissa). Hoje esses commits levam a ressalva `varios_testes`. O verificador ignorava em silêncio citações fora do formato (mostrou "6/6" onde havia 20) e atribuía o Elo de um commit ao hash vizinho. Testei o verificador com erros injetados (texto errado, arquivo falso, Elo errado, citação malformada): ele reprova os quatro.
- **Precisão da classificação por técnica** no TSV: 94 de 96 linhas conferidas à mão nas categorias de técnica. A categoria `outros` (29%) é versão, merge e limpeza, e nenhuma mediana a usa.

A previsão de cada ideia da tabela vira um teste: na Fase 2, cada patch registra o Elo medido ao lado da previsão em `docs/elo.md`. Esse será o juiz final.

## Notas

[stockfish](stockfish.md), [leela](leela.md), [berserk](berserk.md), [obsidian](obsidian.md), [viridithas](viridithas.md), [koivisto](koivisto.md), [ethereal](ethereal.md), [caissa](caissa.md). Dados: [versões estudadas](dados/versoes-estudadas.md) e [ganhos medidos](dados/ganhos-medidos.tsv). Reflexão: [fase-1](../reflexao/fase-1.md).
