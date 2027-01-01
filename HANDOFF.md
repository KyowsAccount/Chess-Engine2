# HANDOFF — Chess-Engine2 (Mapinguari)

Passagem de bastão entre sessões e entre computadores. **A parte de cima (até "Histórico") é o estado atual e vale mais que qualquer coisa escrita abaixo dela.** O histórico fica guardado porque registra medições, tentativas e motivos; trechos dele estão vencidos.

Atualizado em 2027-01-01. **Retomar pela seção 3.**

## 1. Objetivo

- **Mapinguari:** um motor de xadrez próprio, escrito do zero em C++17, que joga e analisa por UCI (o protocolo de texto padrão entre motores e interfaces).
- **Site:** o mesmo motor compilado para WebAssembly (código nativo que roda no navegador), para jogar contra ele e receber um rótulo em cada lance. Publicado em <https://kyowsaccount.github.io/Chess-Engine2/>.
- **Regras de origem:** repositório MIT, público. Stockfish só como régua externa e como segundo motor do site; nenhum código dele entra no Mapinguari.
- **"Feito" para uma mudança:** teste que falhava passa a passar; mudança de força da busca só entra com SPRT (teste estatístico entre a versão nova e a antiga); mudança de tela só entra conferida num navegador de verdade, e publicar só quando o usuário pedir.

## 2. Estado atual

- **01/01, feito na nuvem, com aval: site publicado com a G3, os 12 bots e a busca A e B.** Branch `claude/fervent-hawking-q60ryq`. Para voltar atrás: `b511260` (G2).
  - **Compilador importa:** o mesmo código sai uns 17% mais rápido com o wasi-sdk 35 do que com o clang 18 do Ubuntu. Usar sempre o wasi-sdk no site (`docs/ambiente.md`).
  - **Velocidade no Node da nuvem** (6 posições, profundidade 12, 12 rodadas intercaladas): +21% sobre o `engine.wasm` da G3 que estava na `main`, com a mesma nota, os mesmos nós e a mesma linha.
  - **Site novo contra o da G2, Chromium imitando um Pixel 7 na nuvem** (6 posições, 5 rodadas): rótulo mediano 254 × 252 ms, p95 812 × 755; em 0,3 s, profundidade média 14,0 × 13,3.
  - **Conferido:** `ctest` 15/15, `test_wasm` 46, unitários sem falha, telas 102, 42, 36, 14 e 25 sem falha.
  - **Não testado:** Android e iPhone de verdade (o usuário decidiu publicar sem esse teste). O Forte e o Máximo jogam por tempo e agora calculam mais: os Elos deles são de antes da busca A e B.

- **31/12, tarde: A e B integrados na `main` (branch `mapinguari-v2/busca-ab`).** Só capturas na quiescência e xeque testado antes de jogar. Mesma busca, +14,6% a +16,0% de velocidade no EPYC da Astra, inclusive no WebAssembly. Números, limites e volta: `docs/adr/0010-so-capturas-na-quiescencia-e-xeque-antes-de-jogar.md`.
  - **Conferido aqui:** `bench` 79631, `ctest` 15/15 no genérico e no BMI2, equivalência com 0 divergências, posição disputada igual até D21.
  - **Falta:** velocidade no i3, Ryzen e Android; PGO com BMI2.
  - **Anotado para depois (Astra):** nos níveis por tempo, o contador de nós do site pode mostrar menos que o total, porque usa a última linha emitida. Não afeta o lance.
- **31/12: pesquisa PEXT/PDEP (artigo de Sturtevant).** Relatório e patches: `docs/research/pext-pdep-sturtevant/`. Nada novo com PEXT vale a pena; os dois protótipos que saíram dela são os A e B acima. O usuário pediu para não rodar benchmarks neste PC: a Astra mede no EPYC. A `main` já tem o BMI2 (PR #18). O site segue com a G2.
- **30/12, noite: motor BMI2 opcional (PEXT/PDEP de 16 bits), na `main` desde 31/12 (branch `mapinguari-v2/bmi2`).** Saiu da `main` já com a G3 (PR #17, `7d0e83d`). Decisão, números e volta: `docs/adr/0009-pext-pdep-de-16-bits-no-motor-bmi2.md`. Site, WebAssembly, rede, busca e níveis não mudaram; nada foi publicado.
  - **Compilar:** `cmake -S engine -B build/bmi2 -G Ninja -DCHESS_BMI2=ON && cmake --build build/bmi2`. PGO: `bash scripts/build_pgo.sh bmi2` (sai em `build/pgo-bmi2/`). Nunca reaproveitar a pasta do genérico.
  - **Resultado no i3-9100:** +2,67% em ciclos contra o magic; PGO contra PGO, +2,20%, sem uma série disputada por outro programa. Mesmos nós e lances. Continua desligado por padrão.
  - **Conferido:** `ctest` 15/15 nos dois builds, `bench` 79631, UCI 44, 20.868 posições contra python-chess, `test_wasm` 46, telas 102 e 36.
  - **Medir:** `tools/medicoes/bmi2.py`. Decidir por **ciclos** e reabrir os motores a cada bloco: o tempo de relógio oscila até uns 30%. Com o jogo aberto, `uci_robust` estoura 180 s nos dois builds; com o PC livre, leva 4 s.
  - **Voltar:** compilar sem a opção. Cópia da wiki antes desta tarefa: `Downloads\bmi2-revisao\backup-wiki`.
  - **Falta:** com o Roblox fechado, repetir a série PGO das posições novas em D11 e medir D12 (paradas porque o jogo abriu); medir no Ryzen 5 5600X (Zen 3); recompilar o WebAssembly (o wasi-sdk não está neste PC; o código dele não mudou).

- **30/12: rede `G3-192 (40M) (E19-parcial)` no motor nativo e no WebAssembly, na branch `mapinguari-v2/g3`. No site desde 01/01.** Treino, seleção e calibração da Astra; revisão e integração aqui. Decisão e números: `docs/adr/0008-rede-g3-192-no-motor-e-no-site.md`. A `g2` continua em `engine/nets/`; cópia do site no ar em `Downloads\g3-revisao\backup-g2` (fora do git).
  - **12 bots próprios:** entram Primeiros Passos (90 ±90) e Aprendiz (310 ±80). Os Elos são a estimativa interna da Astra, usada como veio, a pedido do usuário: não refazer. Método em `tools/medicoes/niveis.md`, seção 8.
  - **Falha do Hash: causa provável, corrigida.** Parar a busca leva 0,3 ms; o atraso era zerar à mão 337 MB ao trocar a tabela quatro vezes. Agora usa `calloc`: 114 → 3,6 ms neste i3, e voltar para Hash 16 libera a memória (263 → 7 MB; antes ficava presa). Mesmos nós. Teste novo `hash_menor_devolve_a_memoria`, que falhava antes. A falha original da Astra (mais de 4 s) **não foi reproduzida**; aqui o pior caso foi 137 ms.
  - **Conferido no Windows (i3-9100):** `ctest` 14/14, UCI 44/44, `bench` 79631, `test_wasm` 46/46, unitários sem falha; telas `e2e` 102, `e2e_site` 36, `e2e_analise` 42 e `e2e_stockfish` 14 sem falha. `e2e_falhas` falhou em "mapinguari analisando: aprofunda" **com o Roblox aberto**: a G2 do ar, na mesma carga, também deu 0 em 2 de 3 rodadas (a G3 deu 1, 2 e 3). Repetida depois: 25 de 25.
  - **G2 × G3 no Chrome deste PC, com o Roblox aberto (só vale a comparação):** rótulo mediano 470 × 305 ms, p95 857 × 885 ms, 907 × 935 mil posições/s, profundidade 15,5 × 15,5 em 0,9 s e 16,3 × 16,5 em 2,8 s.
  - **Incorporadas** as correções de texto do rascunho `mapinguari-v2/fases-3-4-6-19fag8`. As notas de `research_notes/` ficaram de fora: o usuário ainda não decidiu.

### Registros até 28/12, antes da troca de rede nativa

- **28/12: rede `g2` de 128 neurônios é a padrão do motor nativo** (commit `32ab4d1`, enviado à branch) e a release [`dados-nnue-g2`](https://github.com/KyowsAccount/Chess-Engine2/releases/tag/dados-nnue-g2) está publicada (6 arquivos; baixados sem login, 4 pacotes e 84 arquivos conferidos). Geração e treino terminados (30.006.291 posições; 64 e 128 treinadas). Contra a g1: +208 ±27 em 580 partidas. Contra a g2 de 64: +10 ±15 em 1.100 partidas, inconclusivo. `ctest` 14/14, `verificar.py` 0 divergências em 506, `bench` 92973. 
- **28/12, ~1h53: PUBLICADO o site com a `g2`: `b511260`** em `claude/fervent-hawking-q60ryq` (volta: `292d785`). No ar, conferido: o motor da página é o que venceu o anterior por **+269 ±53** (200 partidas, 100 ms), livro 39.377 posições / 3.174 nomes, sem erro de JavaScript, sem sobra em 360 px. Junto: motor mais rápido (nativo +34%, +50% com `scripts/build_pgo.sh`; mesmos nós), 7 consertos do site com teste, passo B no site. Rótulo no site ficou mais lento: 195 → 275 ms por posição. A `main` recebeu o PR #16 (g2 nativa) e, depois, este trabalho (28/12, com aval).
- **27/12, madrugada (o usuário fechou tudo e liberou o PC).** **PUBLICADO em 27/12, ~3h19, com aval: `292d785`** (livro completo e nomes). Arquivo no ar igual ao commit; partida jogada no endereço publicado com Chrome simulando celular (Stockfish 2200, sem erros, sem rolar). Para voltar atrás: `cc52ac4`.
  - **Livro completo:** 39.377 posições e 3.174 nomes (análise em `0 novas`, cache `.gz` com 40.244 análises). Página 998 KB comprimida (no ar: 768); carga local 254 → 275 ms.
  - **Conferido:** unitários sem falha (book 21, labels 76, levels 37, pgn 29, import 26, deepen 11, stockfish 2, traduzir 14, inicios 4), telas sem falha (102, 14, 42, 36, 19), `datagen_inicios` 10/10, `datagen_rede` OK, `tools/nnue/train_test.py` 12/12.
  - **Consertos (`fbf7777`, `8b2cb19`, `7b0d298`):** os itens 1 a 7 e 10 a 17 da revisão do treino e os da revisão de código. Ficaram de fora: o 8 (táticas, decisão do usuário); do 9, o `trap` para processos soltos se o `gerar.sh` for morto; e o alvo `sprt` do Makefile (item 17 só no `sprt_ideia.sh`). `sprt_ideia.sh` ganhou `EVAL_ANTIGO`, `LIVRO`, `RODADAS` e 3 partidas simultâneas neste PC: **só a sintaxe conferida, nunca rodado** (fazer 1 rodada curta antes do teste longo).
  - **Descartadas no ensaio:** livro 15%, UHO 20%, táticas 55%. O gerador novo, sem lista ou com as listas do ensaio, dá o mesmo corpo de antes.
  - **Validação pronta:** `build/dados/val.npz`, 498.902 posições únicas (sementes 501 a 504; `check` OK nas quatro). Listas de treino e validação separadas em `build/dados/inicios/*-treino.txt` e `*-val.txt` (livro refeito com o livro novo: 34.165 e 3.876).
  - **Geração principal:** desde 3h24 com **4 processos** (`PROCS=4 bash build/dados/retomar-g2.sh`, aval do usuário para usar mais CPU vigiando temperatura e uso; meta: terminar entre 8h e 9h). Retomou com 3,42 M de UHO no disco, sementes 204 a 207. Vigia: `build/dados/vigia.ps1` (anota em `vigia.csv`; reduz para 3 núcleos se esquentar). **Temperatura só com o AIDA64 aberto e a memória compartilhada ligada**; a zona térmica do Windows marca 28 °C fixos e não serve. Parar a tarefa em segundo plano encerra também os `datagen` (conferido: nada sobrou).
  - **Nomes:** 71 saíam pela metade (`do Fianchetto Dupla`, `Delayed Alapin`); consertados, com varredura de todos os nomes de origem em `traduzir.test.mjs` (28/28). Só os nomes mudaram (lances iguais). Telas rodadas depois disso: 102, 14, 42, 36 e 19 sem falha.

- **26/12, em andamento, só no PC `Gamer`, nada publicado.** Pedidos: conferir o Brilhante, livro muito mais detalhado com contra-ataques e, à noite, novo seletor de modos e níveis, a pata na casa de origem e mais opções em Preferências, sempre com a skill unslop em mudança de tela.
  - **Commit `3444224`** (depois dos dois de 26/12): chave do livro com *en passant*; mate sem selo Livro; o selo não fica mais girando quando a linha termina em mate por captura; a análise funda não cria Brilhante que a base não aprova; o livro segue mais fundo fora da teoria (`walk`). Páginas remontadas.
  - **Aprovado e aplicado (`19b38aa`):** tela de Nova partida nova (abas Mapinguari, Stockfish e Livre; grade de níveis; ficha em que o olho abre com a força) e Preferências com cor do tabuleiro, coordenadas, destinos e som. O som não foi ouvido por ninguém.
  - **Celular (`6bc49dd`):** a página descia a cada lance (`scrollIntoView` na lista de lances, em `renderMoves`). Agora só a lista rola. Falha relatada pelo usuário no celular dele, com o que está no ar.
  - **Testes (antes de publicar):** telas no Chrome sem falha e unitários sem falha, menos o `book`, que passou a passar depois (ver abaixo). `e2e_falhas` é instável neste PC (diagnóstico abaixo).
  - **Som:** no Chrome fica ativo depois de recarregar (`audio.state` = `running`); ninguém ouviu e o iPhone não foi testado.
  - **Livro no site:** 15.551 posições (o local já tem 21.580).
  - **Suítes neste PC:** `NODE_PATH` no cache do npx e um preload que troca `chromium.launch` para `channel: 'chrome'`; parar a análise antes (religar não perde nada).
  - **Depois de publicar (26/12, ~22h30, local, NÃO publicado):** livro com 21.580 posições e 1.853 nomes, `book.test` 21/21 (mediana 10), quatro suítes de tela sem falha (102, 34, 14, 42), página 735 KB comprimida (no ar: 669). Nomes de abertura traduzidos (`traduzir.test.mjs`, 13/13). Análise do livro continua rodando; republicar pede aval.
  - **Teste instável, resolvido como diagnóstico:** bloco 5 do `e2e_falhas`, 4 rodadas alternadas: antes de hoje nunca aprofundou (0/8) e somou três buscas 1 vez; hoje aprofundou em 6 de 8 e nunca somou. Não é regressão; é sensível à velocidade deste PC.
  - **Táticas (hipótese, sem partidas):** medição em `tools/medicoes/taticas.md`. A mudança 3 (xeques e garfos primeiro) é a que reduz posições por segundo (1,18 → 1,03 milhão); a 2 (xeque mais fundo) aumenta o tamanho da busca (2,4 → 3,7 milhões até a profundidade 13), mas como ela estende xeques, a mesma "profundidade" deixa de ser a mesma busca. A `v1` (só a mudança 1) já está compilada em `build/taticas/`; a combinação 1+3+4 não existe ainda.
  - **NNUE:** nos 4,4 milhões gerados, só 7 de ~53,7 mil partidas passam pelo livro; finais (até 12 peças) 39%. `datagen play` aceita lista de inícios (`4e0a7c8`); `gerar.sh` é o 6º argumento; `node tools/nnue/inicios.mjs livro|taticas <saida>`; listas em `build/dados/inicios/` (livro 21.054, táticas de ajuste 495, `uho.txt` 2,6 milhões). **Não gerar os 25,6 milhões antes de o usuário decidir a mistura** (proposta depois do ensaio: 10 M UHO, 5 M livro, 10,5 M como antes, 0,1 M táticas; uma PASTA e sementes próprias por fonte). Táticas com `label` direto não servem (o filtro de posição quieta descarta). A base de problemas do Lichess não está no PC (baixar pede aval). No treino, usar `--val` com um pedaço de cada fonte.
  - **Ensaio do `datagen` com listas (26/12, 23h):** `check` OK nas três fontes (50 mil livro, 50 mil UHO, 20 mil táticas). |nota inicial| mediana / acima de 150: livro 42 / 7%, UHO 62 / 15%, táticas 105 / 34% (antes: 47 / 12%). Partidas idênticas 1, 0 e 6. Arquivos em `build/dados/ensaio/` (não usar no treino sem querer).
  - **Velocidade:** o `datagen` fez 31 a 59 posições por segundo (antes 229 a 298 por processo): o **Roblox** estava aberto, com cerca de 2 dos 4 núcleos. Fechar antes de rodadas longas (é do usuário: não encerrar por ele).
  - **PUBLICADO em 27/12, 0h25, com aval: `cc52ac4`** (livro de 22.751 posições, olho, Brilhante). Para voltar atrás: `b75fbb6`.
  - **Decisão registrada:** `docs/adr/0007-dados-treino-e-teste-da-rede-g2.md`; pesquisa em `reports/Treino de NNUE pequena.md` (validação com partidas próprias; `portao.py` com a `g1` na mesma linha; SPRT com `8moves_v3` e teto maior).
  - **Revisão do processo de treino:** `docs/grill-report-2026-12-27.md` (17 itens por momento; 1 a 7 antes de gerar; o 3, separar inícios de validação, não dá para fazer depois). Pergunta aberta ao usuário: tirar as táticas da mistura.
  - **27/12, 0h: tudo que pesa está PAUSADO** (o usuário reabriu o Roblox: "deixa o teste pra depois"). Análise do livro parada com 38.781 posições; faltam no máximo ~1.600 (poucos minutos sem o jogo). Religar pelo comando da seção 3 quando ele liberar.
  - **Olho da página inicial (`2ef0815`):** não seguia o mouse porque os "efeitos de animação" do Windows dele estão desligados (`docs/heroi.js` saía antes com "menos movimento"). Corrigido, com teste no `e2e_site` (36/36).
  - **PUBLICADO em 26/12, 21h30, com aval: `b75fbb6`** em `claude/fervent-hawking-q60ryq` (avanço simples sobre `c7e67e4`, que serve para voltar atrás). Conferido no ar com Chrome simulando celular: arquivo igual ao commit, Stockfish com 7 níveis, partida respondendo, página sem pular, sem erros. Falta o usuário confirmar no aparelho dele. O livro publicado ainda é o incompleto: republicar (pedir antes) quando a análise acabar.
  - **Revisão:** `docs/grill-report-2026-12-26.md` (pendências ordenadas). **Pesquisa** sobre Brilhante em finais: `reports/Lance brilhante em finais.md`; só hipóteses, nenhum limiar mudado.
- **Geração de dados parada em 26/12 às 03h** (parada por mim, arquivos 4 a 8 conferidos com `check`: OK): **4,41 milhões de 30 milhões** em `build/dados/rede2/autojogo-1..8.txt` (fora do git).
- Os processos soltos fora do Claude Code (WMI) morreram todos entre 01:05 e 01:06 de 26/12, sem causa encontrada; rodando dentro do Claude Code não caíram, mas fecham junto com ele.

- **25/12, local e NÃO publicado:** (a) `cf25b5d`: o Stockfish sumia do site em rede lenta (prazo de 8 s; agora 90 s, com "Carregando" no diálogo). Reproduzido atrasando o `.wasm` em 12 s; **não confirmado que era o que o usuário viu** (perguntar aparelho e navegador). (b) `f35a572`: a pegada voltou e há um diálogo de Preferências (marca do último lance e tema). Conferido no Chrome: unitários 171/171 e suítes de tela 94, 42, 19, 34 e 14 sem falha; Safari, Firefox e celular real não testados.
- **25/12, SPRT da fase 1 (passo B) terminou sem ganho:** H0 aceito, −10 ±14 Elo em 1294 partidas a 8+0,08. A nós fixos (5000 por lance, 3000 partidas) a busca nova ganha +67 ±11, mas calcula 22% menos posições por segundo (1,43 contra 1,83 milhão): é melhor por nó e perde a vantagem no relógio (a velocidade explica ao menos parte; o resto não foi medido). Logs: `tools/medicoes/logs/passo-b-*.log`. Uma partida interrompida se retoma com `fastchess -config file=config.json` na raiz.
- **No ar:** `c7e67e4` (branch `claude/fervent-hawking-q60ryq`, pasta `/docs`), publicado e conferido em 24/12: os arquivos iguais aos do commit, uma partida Máximo × Super Grande Mestre no Chrome e as telas em 844×390 e 390×844 sem erro. Para voltar atrás: `37ad581`.
- **Branch de trabalho:** `mapinguari-v2/fases-3-4-6`, juntada na `main` em 28/12 (com aval).
- **Motor:** avaliação por rede NNUE `g3` embutida, no nativo e no WebAssembly (no site desde 01/01). O Elo ≈ 2730 ±43 (escada do Stockfish 19) é da `g1`; a `g2` e a `g3` não foram medidas nela.
- **Site:** 10 níveis do Mapinguari (490 a 2810) e, só no site, níveis do Stockfish 19 lite (2000 a 3070 e sem limite); análise que sobe de 12 a 18 com a posição parada; rótulos; importação de PGN, Lichess e Chess.com; explorador e armadilhas; tema claro e escuro.
- **Elos de Forte (2680) e Máximo (2810) são de uma versão anterior** (o uso do tempo mudou, e agora eles também pensam na vez do adversário). A tela avisa. O usuário decidiu não remedir.
- **Publicado em 24/12 (parte 3):** (a) rótulos sem fila atrás do lance do motor; (b) Forte, Máximo e Stockfish sem limite pensam na vez do adversário; (c) o olho não se sobrepõe mais ao texto nem pula entre um lance e outro; (d) itens 1 a 6 da auditoria de Safari e celular.
- **Plano das próximas fases:** [PLANO.md](PLANO.md) (1: o motor fazer as táticas e se defender delas; 2: livro de aberturas com contra-ataques e variedade; 3: Brilhante; 4: níveis). **Fase 1:** passos A (medir) e B (mudar o motor) feitos no programa do PC; **falta o teste de partidas** e levar ao site.
- **Passo A, resultado** (`tools/medicoes/taticas.md`, motor do site): Forte 99% no ataque e 97% na defesa em 479 problemas do Lichess; Avançado 90/79; Casual 60/61. Em 9 partidas contra o Stockfish 2700: 5 vitórias, 0 derrotas, 4 entregas em 407 lances (uma perdeu um cavalo). O usuário joga **no Forte ou no Máximo**; o caso dele não foi reproduzido com certeza (sem PGN).
- **Passo B, resultado** (`tools/medicoes/taticas.md`; exemplos por tática em `docs/taticas-exemplos.md`): xeque na quiescência, extensão de xeque, xeques e garfos primeiro na ordem, e nota que empurra o rei solitário para o canto. Nas posições guardadas (20 mil posições por lance): defesa 82,4 → 89,2%, sequência inteira 91,2 → 93,2%; mates básicos de 6, 10 e 0 em 20 para 20 em 20. **SPRT feito em 25/12, sem ganho (ver acima); o site não mudou.** `bench` 97909.
- **Candidatas no código** (lidas, não reproduzidas; `docs/grill-report-2026-12-24-taticas.md`): (quiescência sem fugas de xeque: **corrigida** no passo B); site corta o tempo sem folga quando a nota cai; futility sem a guarda de mate que a LMP tem; timer velho em `engine-client.js`.
- **Máquinas:** Ryzen 5 5600X (6 núcleos, 12 threads), 16 GB; e o PC `Gamer` (i3-9100, 4 núcleos, 16 GB, 17 GB livres em 24/12), ambos Windows 11. **No `Gamer`:** g++ 15.2, cmake, ninja, Node 26, Python 3.14, `gh`, Stockfish 19, fastchess e os dois livros em `%USERPROFILE%\Tools`; **sem** wasi-sdk, `wac.epd`, cargo nem Playwright para Node.
- **Faxina de 2026-12-24:** apagados os 4 zips de instalação em `%USERPROFILE%\Tools\_dl` (conteúdo idêntico, por CRC, ao já extraído). `build/verifica` (47 MB, fora do git) foi **mantida**: o `ex.tsv` dela é a entrada de `tools/lichess/armadilhas.mjs` e `montar.mjs`, e os dados de origem não estão mais neste PC.

### Safari, Firefox e celular (auditoria de 2026-12-24)

**Feito:** as 5 suítes de tela no WebKit 27.2 (o motor do Safari) e no Firefox 162; capturas e medições em 390, 320, deitado (844×390), tablet e PC; no WebKit, também motor contra motor, explorar aberturas, aba do Lichess e partida analisada; axe (checagem automática de acessibilidade) nas 3 páginas; navegador sem suporte ao motor (simulado); versões mínimas conferidas nos dados de compatibilidade da MDN. Emulação em Windows. Nada no site foi mudado.

**Passou:** motor, Stockfish, Workers, toque simples, rótulos e a importação **com as APIs simuladas**; sem erro de console; sem sobra lateral no app; peças e selos iguais nos dois; o aviso de navegador antigo aparece. Suítes: 1 falha no WebKit e 2 no Firefox, ligadas ao próprio teste (a área de transferência foi simulada; o filtro de erro de rede só conhece o texto do Chrome).

**Não testado:** Safari de verdade, iPhone, Android; importação real do Lichess e do Chess.com no Safari e no Firefox; "Copiar PGN" no Safari e no Firefox (a simulação não confirma nem a cópia nova nem a antiga); arrastar peça com o dedo; segurar o dedo numa casa; escolher um `.pgn` no iPhone; bateria.

**Achados.** Itens 1 a 6 corrigidos em 24/12 (publicados), conferidos no WebKit em 844×390, 390×844, 320×568 e 1366×768; axe limpo na página inicial. Itens 7 a 10 e a lista do unslop: não pedidos, continuam.

| # | Gravidade | Onde | Problema | Correção proposta |
|---|---|---|---|---|
| 1 | Quebra o uso | celular deitado | tabuleiro de 608 px numa tela de 390 px de altura; e arrastar o dedo nele não rola a página (`touch-action: none`) | limitar `--board` também pela altura, em `vh` e depois `dvh` (sem o `vh` antes, navegador antigo fica sem tabuleiro) |
| 2 | Quebra a leitura | página inicial, celular | tabela dos rótulos com uma ou duas palavras por linha e a coluna da perda cortada (+182 px em 390, +252 em 320) | empilhar abaixo de 44rem, como os gráficos |
| 3 | Desajeitado | "Nova partida", celulares e PC de 768 px de altura | botão "Jogar" fora da vista (806 px visíveis, 1950 de conteúdo; rolagem dentro de rolagem) | rodapé fixo no diálogo e nota do Elo recolhida |
| 4 | Desajeitado | iPhone | o tabuleiro não bloqueia seleção de texto: Safari só aceita `user-select` sem prefixo a partir do 27.3 (MDN) | `-webkit-user-select` e `-webkit-touch-callout: none` |
| 5 | Desajeitado | iPhone | zoom sozinho ao tocar em 4 campos com menos de 16 px (`speed`, `analysis-by`, `pgn-text`, `pgn-file`) | uma regra no celular para todo `input`, `select` e `textarea` |
| 6 | Desajeitado | página inicial, celular (axe no WebKit e no Firefox) | blocos que rolam de lado sem foco de teclado ("grave", 7 a 10); 2 trechos fora de região ("moderado") | `tabindex="0"`; marcar a região |
| 7 | Cosmético | Firefox 89 a 97 | o aviso promete Firefox 89, mas `<dialog>` ("Nova partida") só existe a partir do 98; `:has()` só no 121 (só enfeite) | o aviso passar a dizer Firefox 98 |
| 8 | Cosmético | página inicial | ainda diz "Firefox e Safari ainda não" (também na lista do não testado) | atualizar o texto |
| 9 | Cosmético | painel no celular | "Virar" cai sozinho na segunda linha | apertar o espaçamento |
| 10 | Cosmético | painel | "Setas do melhor lance" com 23 px de altura (mínimo 24) | 1 linha de CSS |

### Unslop (só auditoria, modo polimento: nada mudado)

Sem gradiente de enfeite, brilho colorido, emoji, caixa alta espaçada, itálico nem texto em gradiente; a identidade fica. Sinais encontrados:

- Textos emendados com "·" (13 lugares em `main.js`: linha do nível, lista de níveis, lista de partidas).
- 21 tamanhos de fonte diferentes e 67 espaçamentos fora da grade de 4 px nos 3 arquivos CSS.
- Frases curtas de estado com ponto final ("Sua vez.").
- Menu da página inicial com 8 itens em duas linhas no celular.
- `100vh` em `app/src/style.css` (linhas 2 e 5), que no celular conta a área sob a barra do navegador.
- Faltam `og:image` e `twitter:card` (a `forca.html` não tem nenhum `og:`), então o link compartilhado sai sem imagem.
- As animações em repetição (olho, bicho, sol) ficam: são a assinatura, e respeitam "reduzir movimento".

**Direção para qualquer correção:**
- Produto: motor de xadrez feito do zero, jogável no navegador, que diz a quem joga a qualidade de cada lance.
- Caráter: artesanal, direto, um pouco bicho do mato.
- Mundo: xilogravura de cordel (claro) e mata à noite (escuro).
- Momentos: o olho e o bicho do Mapinguari; o tabuleiro com peças de volume.
- Assinatura: o olho vivo.

## 3. Próximo passo e pendências

**Próximo (01/01):** o usuário joga uma partida no celular dele, no site publicado. Se travar ou ficar lento, voltar para `b511260`.

- Manter mudança de busca separada de troca de rede.

Pendentes:

1. **Buraco entre o Casual (1680) e o Avançado (2620):** falta um nível no meio. O usuário deixou para depois (01/01).
2. **50 milhões de posições:** ideia do usuário para mais tarde. O `datagen` agora rotula com a `g3`; os 30 milhões da `g2` foram rotulados com a `g1`.
3. Ideias de velocidade não feitas: segundo Worker para rotular partida importada; compilar o wasm uma vez só.
4. Dados locais: `build/dados` (texto 1,8 GB e `treino.npz` 2,2 GB); disco quase cheio.

O wasi-sdk foi apagado de novo: para recompilar o site, baixar (`docs/ambiente.md`).

**Decidido (27/12):** as táticas ficam na mistura.

**Revisão antes de gerar (feita em 25/12):** formato conferido (posição completa; nota e resultado do ponto de vista das brancas; só posições quietas; aberturas com 8 ou 9 lances sorteados, uma semente por processo; rede embutida). `datagen_rede` passa, e o ensaio de 60 mil posições validou (correlação nota e resultado de 0,70; 845 posições por segundo nos 3 processos; 4,2 GB estimados para 30 milhões, com 13,4 GB livres). As escolhas de desenho (4b e 4c) são todas do treino: o texto guarda o FEN completo.

**Depois do SPRT sem ganho:** falta medir cada uma das quatro mudanças sozinha (**pedir antes**: são rodadas longas e competem com a geração; há versões acumuladas `v1` a `v4` em `build/taticas/`). O código do passo B continua no motor do PC: antes de recompilar o motor do site, decidir se ele sai ou se fica mais rápido. Para levar qualquer mudança do motor ao site: instalar o wasi-sdk (**pedir antes**), recompilar, `test_wasm`, `py app/build.py` e publicar só com aval. **Ainda pedir:** o PGN da partida do cavalo; e se do Intermediário I para cima o motor deve parar de entregar peça de graça.

**Depois:** folga de tempo quando a nota cai (só no site), guarda de mate na futility, rede nova treinada com posições táticas (horas).

**Respondido em 24/12:** joga no Forte ou no Máximo (nesses níveis não há lance sorteado; o livro não entrega cavalo).

**Não medido no passo A:** a sequência inteira da solução (só o 1º lance); o pensar na vez do adversário; as 492 posições de conferência; a temperatura do processador. Para mudar o motor do site é preciso um PC com wasi-sdk.

**Anotado a pedido do usuário, sem fazer:**
- Níveis pensarem mais quando o melhor lance fica mudando (exige remedir o Elo).
- Livro de aberturas maior, com posições analisadas a fundo.

**Pendências técnicas antigas, nenhuma urgente:** Fase 4, item "política humana" (não começada); busca de verificação no lance nulo (zugzwang); janelas de aspiração, baldes na tabela, históricos de continuação e de capturas, extensões singulares, ProbCut; Lazy SMP (**perguntar antes**); CI no GitHub; preencher o buraco entre Casual e Avançado.

**Truques que funcionaram em 25/12, sem instalar nada:** página sem wasi-sdk (extrair o motor do `id="wasm-b64"` de `docs/jogar.html` para `build-wasm/engine.wasm` e rodar `py app/build.py`); suítes de tela com o Playwright que já vem no cache do npx (`%LOCALAPPDATA%\npm-cache\_npx\*\node_modules`, via `NODE_PATH`) e `channel: 'chrome'`.

### Revisão de código antes de publicar (27/12, `b75fbb6..2ef0815`): **consertados em 27/12**, com teste, menos o 3 (táticas: o usuário decidiu manter como está)

1. `datagen.cpp`: lista só com posições já empatadas (material insuficiente ou 50 lances) faz o laço nunca acabar. Com lista, partida sem registro conta como descartada. Junto: contar e imprimir as **descartadas** (o plano pede) e apagar o arquivo que só tem cabeçalho.
2. `labels.js`: com `deeper` mais funda que a base, a confirmação cortada pelo tempo não deve vetar o Brilhante (só se ela for mais funda e discordar).
3. `inicios.mjs taticas`: a partida sorteia lances por cima do erro do adversário e quase nunca chega à tática. **Perguntar ao usuário:** tirar os 0,1 M de táticas da mistura (0,4%) e dar para "como antes".
4. `gerar.sh`: recusar semente já usada em **qualquer** pasta de `build/dados/`.
5. `e2e_site.cjs`: a verificação "não espia sozinho" tem de vir antes de mexer o mouse.
6. `book.test.cjs`: voltar a conferir também `book.replies()`.
- Menor: "Variante do Cavalo Siciliana" em `traduzir.mjs`.
- O HANDOFF passa de 80 linhas de propósito (preferência do usuário).

### Plano da NNUE pedido pelo usuário (26/12, à noite)

1. **Feito (27/12):** análise do livro e ensaio, com as descartadas contadas. Uma tarefa longa de cada vez por causa do calor.
2. Mostrar a mistura e esperar o OK: **aprovada** ("essa mistura": 10 M UHO, 5 M livro, 10,5 M como antes, 0,1 M táticas).
3. Completar 30 milhões aproveitando os 4,41 milhões: árvore commitada, uma pasta e sementes novas por fonte (nunca reusar), `datagen check` em cada arquivo.
4. Validação fixa com um pedaço de cada fonte; duas redes com os mesmos dados (64 e 128 neurônios); comparar cada uma com a `g1` pelo `portao.py` e por SPRT com livro diferente do treino (os scripts usam UHO, que agora é fonte de treino: usar `8moves_v3.pgn`). **Perguntar antes das rodadas longas.**
5. Fica a que vencer; se nenhuma, mantém a `g1`. Só propor 50 milhões se a maior vencer e ainda parecer faltar dado.
6. Sem push, publicação ou download sem aval (a republicação com o livro novo foi aprovada em 26/12). Ao fim de cada etapa, dizer em português, em poucas linhas: feito, conferido, o que falta.

Aprovado também: começar o treino quando a geração terminar.

## 4. Preferências e permissões do usuário

- **Português** nas respostas; termo novo explicado em uma linha na primeira vez (é iniciante no Claude Code).
- **Commit** a cada etapa verificada, em português e sem acentos, com o trailer `Co-Authored-By: Claude ...`. Identidade: a da config local do git (`KyowsAccount`).
- **Perguntar antes de:** push de branch nova, PR, merge na `main`, publicar o site, Lazy SMP, mandar qualquer coisa a serviço externo.
- **HANDOFF grande:** não encurtar (vale mais que o limite de 80 linhas do `CLAUDE.md`).
- **Instalações** temporárias numa pasta só, apagada no fim. Não deixar tralha no PC.
- **Calor:** a CPU já chegou a 90 °C. Perguntar antes de rodada longa de partidas e rodar suítes uma de cada vez.
- **Elo:** não quer análise de Elo ("demora demais").
- **Visual:** quer identidade própria, sem cara de IA; peças e selos inspirados no chess.com sem copiar; nada do folclore do mapinguari neles. Mudança visual grande: mostrar prévia e **esperar aprovação**.
- **A pegada:** o usuário gosta dela (25/12) e **não é para tirar**; é o padrão em Preferências. A nota "pegada removida" mais abaixo é histórico vencido.
- **Advisor (Opus):** revisar decisões de arquitetura e o trabalho antes de declarar pronto. Subagentes só quando ele pedir.
- **Código** (`CLAUDE.md`): dizer as suposições antes, o mínimo que resolve, mexer só no necessário, fechar com o que foi feito, o que foi conferido e o que falta.
- `AGENTS.md` (não rastreado, não criado nestas sessões) não entra em commit sem pedido.

## 5. Arquitetura

Três camadas: o **motor** (C++), as **ferramentas** que medem e treinam o motor (Rust, Python, JavaScript) e o **app/site** (HTML e JavaScript sem framework, sem servidor).

```
engine/src (C++17) ──cmake──> chess_engine.exe  ── UCI ──> fastchess / chess-tools / Stockfish (régua)
        │
        └─ engine/wasm/wasm_api.cpp ──wasi-sdk──> engine.wasm
                                                     │
app/src/*  ──py app/build.py──> app/xadrez.html  (arquivo único, funciona por duplo clique)
                             └─> docs/jogar.html (mesma cópia, publicada) + docs/stockfish/ (só no site)
```

### 5.1 Motor (`engine/src`)

| Arquivo | O que faz |
|---|---|
| `types.h` | Cores, peças, casas (a1 = 0 … h8 = 63) e o lance compactado. |
| `bitboard.h/.cpp` | Bitboards (um número de 64 bits, um bit por casa), ataques deslizantes por **magic bitboards** (ou PEXT/PDEP de 16 bits no build `CHESS_BMI2`; os raios só montam a tabela), chaves Zobrist (o "hash" da posição). |
| `position.h/.cpp` | Tabuleiro, FEN, fazer e desfazer lance, chave incremental, repetição, material insuficiente, SEE (conta de trocas numa casa) e o acumulador da rede. |
| `movegen.h/.cpp` | Geração de lances **legais** (peças presas, xeque simples e duplo, en passant). |
| `search.h/.cpp` | A busca (abaixo). |
| `history.h` | Tabelas de histórico, só para ordenar lances quietos (ADR 0006). |
| `eval.h/.cpp`, `eval_params.h` | Avaliação clássica: tabelas de casas de meio-jogo e final mais termos de estrutura, ajustadas com partidas reais. |
| `nnue.h/.cpp` | Rede `(768 → 64)×2 → 1`, SCReLU, só inteiros, atualizada a cada lance; AVX2 no nativo. Formato: ADR 0005. |
| `uci.h/.cpp` | Protocolo UCI, gerência de tempo, thread da busca, `bench`. |

**Busca:** aprofundamento iterativo; negamax alpha-beta com PVS (janela nula nos lances depois do primeiro); quiescência (segue capturas até a posição acalmar); tabela de transposição (16 MB por padrão, 16 bytes por entrada, `tt_clear()` em tempo constante); lance nulo; futility, reverse futility e LMP (poda perto das folhas); LMR (lances tardios buscados mais rasos); ordem: lance da tabela, capturas boas e promoções, killers, countermove, histórico, capturas ruins por último; repetição e 50 lances; MultiPV. **Não tem** janelas de aspiração, extensões singulares nem várias threads.

**Tempo** (`uci.cpp`): `soft = relógio/30 + 0,75·incremento` (não começa outra iteração), `hard = min(3·soft, metade do relógio útil)` (corta no meio); folga de 30 ms (`Move Overhead`); com pouco relógio, profundidade 3 (≤ 100 ms) ou 1 (≤ 30 ms).

**Regras da thread da busca (não quebrar):** a flag de parada é zerada pela thread principal antes de criar a da busca; antes de `go`, `position`, `ucinewgame` a busca anterior é parada e esperada; a busca trabalha numa cópia da posição; `go infinite` nunca imprime `bestmove` antes do `stop`; toda saída passa por `out()`.

**Opções UCI:** `MultiPV`, `Hash` (1 a 1024), `Clear Hash`, `Ponder`, `Move Overhead`, `EvalFile` (`<empty>` volta à avaliação clássica). Comandos fora do padrão: `bench`, `eval`, `evalfeat`, `d`.

### 5.2 Fronteira com o navegador (`engine/wasm`)

`wasm_api.cpp` exporta `w_init`, `w_legal_moves`, `w_status`, `w_apply`, `w_material`, `w_analyze`, `w_perft`, `w_version` e três buffers de texto (`w_in_ptr`, `w_in2_ptr`, `w_out_ptr`) mais o dos lances da partida (`w_moves_ptr`). Sem threads.

`w_analyze(profundidade, tempo_ms, multipv, keep_tt)`:
- normalmente **zera a tabela** antes, para o rótulo de um lance não depender da ordem das análises;
- com `keep_tt` = 1 (o aprofundamento) mantém a tabela, só aceita profundidade completa e não envelhece as entradas se a posição é a mesma;
- com `keep_tt` = 2 (lance de nível que pensou na vez do adversário) mantém a tabela e aproveita a iteração cortada pelo tempo, como num lance normal;
- recebe os lances já jogados, para ver repetição.

`build.sh` compila com `-msimd128`, o que exige Chrome 91, Firefox 89 ou Safari 16.4; a rede vai dentro do módulo.

### 5.3 App (`app/src`)

| Arquivo | Papel |
|---|---|
| `index.html`, `style.css`, `tokens.css`, `tema.js` | Estrutura, estilo, cores e fontes (tokens valem para o app e o site), tema. |
| `pieces.svg`, `mapinguari.svg`, `fonts/` | Peças e selos (símbolos SVG), a xilogravura (gerada por `tools/site/xilo.mjs`), Bahiana e Alegreya Sans (OFL). |
| `core.js` | Carrega o `.wasm` e oferece chamadas síncronas; o mesmo código roda no Node nos testes. |
| `engine-client.js` | Workers (threads do navegador) do Mapinguari, com fila e prioridade; se o Worker não sobe, roda na própria página. |
| `stockfish-client.js` | Worker do Stockfish lite (só quando `docs/stockfish/` está ao lado). |
| `main.js` | Estado da partida (`S`) e toda a tela. |
| `labels.js` | Rótulos (funções puras). |
| `levels.js` | Níveis e a escolha do lance; a mesma função joga no app e na medição de Elo. |
| `deepen.js` | Agendador do aprofundamento 12 → 18. |
| `book-lines.js`, `gente.js` | Livro de aberturas escrito à mão; dados do explorador e armadilhas (gerado, não editar). |
| `pgn.js`, `import.js`, `util.js` | PGN e SAN; Lichess e Chess.com; FEN, notação e chave de posição. |

**Workers:** "regras" (lances legais, aplicar lance), "quem joga" (um por cor, criado no primeiro lance do motor e fechado ao começar, carregar ou desfazer uma partida), "análise" (rótulos e barra do Mapinguari), "rótulos do Stockfish", e "fundo do Mapinguari" e "fundo do Stockfish" (só criados quando o aprofundamento precisa, fechados ao trocar de analisador).

**Rótulos** (limites próprios, em chance de vitória pela curva de Elo de 400): Melhor ≤ 0,5 %, Excelente ≤ 2 %, Bom ≤ 5 %, Imprecisão ≤ 10 %, Erro ≤ 20 %, acima disso Capivarada. Além disso: Livro; Brilhante (quase ótimo e sacrifica ao menos 2 peões de material, com peça envolvida, sem a posição já estar ganha); Ótimo (era o único lance bom); Chance perdida (o adversário errou e você devolveu). Lance forçado não leva selo. Base `LABEL_DEPTH = 12` (Stockfish idem); quem avalia é o analisador escolhido.

**Aprofundamento:** começa 0,4 s depois de a posição parar; chamadas de até 2 s; descanso igual ao tempo gasto; teto de 12 s de cálculo por posição; pausa com a aba escondida ou com o motor ocupado; 2 linhas. Lance que está entre as 2 melhores da análise funda é julgado por ela, os outros pela base (por isso o rótulo pode mudar conforme se pensou). Worker travado é trocado em 10 s; 3 falhas de criação desistem. Também espera os rótulos pendentes e, contra outro motor, o "pensar na vez do adversário" (`ponderingVsEngine`).

**Pensar na vez do adversário** (`ponder` em `main.js`): só quem joga por tempo e sem limite de força (`ponders`: Forte, Máximo e Stockfish sem limite). O Worker de quem acabou de jogar busca a posição atual em fatias de 250 ms, mantendo a tabela, até 12 s; contra uma pessoa descansa o mesmo tempo que buscou; para com a aba escondida, na pausa, no fim ou quando sai um lance. Na vez dele, a busca começa com a tabela quente. Medido com lance de 0,9 s depois de 2 s pensando: de 1 a 4 profundidades a mais em 3 de 4 posições (na outra, igual). Níveis por profundidade não usam (a tabela mudaria a força deles). Medido em 60 s no Chrome com os dois lados no Máximo: em média 2,1 buscas ao mesmo tempo (antes 1,5), 4 juntas em menos de 1% das amostras, rótulos com 0 a 0,7 s de atraso (um lance entrou antes de o anterior ter selo). Máximo × Super Grande Mestre: média 1,7, pico 4 em 1%, atraso 0 a 0,6 s. **Com os dois lados pensando fora da vez, o aprofundamento 12 → 18 não roda durante a partida** (0 posições em 25 s; antes, 15): os rótulos ficam na profundidade 12.

**Níveis:** Casual = profundidade 3 sorteando entre lances até 90 centipeões do melhor; abaixo dele, o Casual com uma fração de lances aleatórios (46 % a 5,5 %, de propósito); Avançado = profundidade 6; Forte e Máximo = tempo (0,9 s e 2,8 s); Stockfish = `UCI_Elo` do alvo + 95 e 0,5 s. "Personalizado": profundidade e estilo, sem Elo.

### 5.4 Site (`docs/`)

`index.html` (página inicial), `jogar.html` (gerada, **não editar**), `forca.html` (gráficos de força), `site.css`, `heroi.js`/`herois.js`, cópias de `tokens.css`, `tema.js` e fontes (feitas pelo `build.py`), `stockfish/` (build lite do Stockfish 19 com a licença GPL-3.0; o site precisa dela) e os documentos `.md` (arquitetura, ADRs, pesquisa, reflexões, relatórios). Os símbolos das peças estão **copiados** dentro de `index.html` e `forca.html`.

### 5.5 Ferramentas (`tools/`, `scripts/`)

| Onde | Para quê |
|---|---|
| `tools/src/` (Rust, `chess-tools`) | Partidas entre motores com juiz independente (`cozy-chess`, MIT), PGN, estatística, `check-analysis`. Não há `cargo` neste PC. |
| `tools/nnue/` | `gerar.sh` (autojogo), `train.py` (treino), `portao.py`, `verificar.py`, `conferir.py`. |
| `engine/datagen/` | Gera e rotula posições de treino; `explore` alimenta o explorador. |
| `tools/avaliacao/` | Ajuste da avaliação clássica com partidas reais (Texel). |
| `tools/lichess/` | Baixa partidas (CC0), monta explorador e armadilhas. |
| `tools/matematica/`, `tools/pesquisa/`, `tools/livro/` | Conferência das fórmulas; estudo das 8 engines; tentativa de livro (não entrou). |
| `tools/medicoes/` | Protocolos, resultados e logs de todas as medições. |
| `scripts/` | `verify.sh` (quase tudo, pensado para Linux; **não** roda `deepen.test.cjs` nem `e2e_falhas.cjs`), `build_version.sh` (binário de um commit, para o SPRT), `sanitizers.sh` (Linux). |

## 6. O caminho de um lance (do clique ao selo)

1. Clique, toque ou arraste numa casa (`main.js`) → `humanMove` → `applyMove(uci)`.
2. O Worker "regras" aplica o lance (`w_apply`) e devolve SAN, FEN novo, estado (xeque, mate, afogamento) e os lances legais.
3. A tela redesenha; `labelLater` enfileira a análise da posição de antes e da de depois (profundidade 12, 2 linhas, tabela zerada) e `labelPly` compara as chances de vitória → selo e explicação. Se a análise funda já tinha esse lance, ela é a usada.
4. `updateEval` atualiza a barra e o gráfico e aponta o `deepener` para a posição nova.
5. Se é a vez do motor, `engineTurn` → `chooseEngineMove` (livro, sorteio do nível, busca ou Stockfish, no Worker daquela cor) → `applyMove` → `ponder` (o outro lado pensa enquanto espera).
6. Com a posição parada, `deepen.js` pede profundidade 13, 14, … 18 ao Worker fundo.

## 7. Estrutura de pastas

```
engine/      src/ (motor)  wasm/  nets/ (rede g1)  datagen/  tests/  cmake/  CMakeLists.txt
app/         src/ (fonte do app)  test/  build.py  xadrez.html (gerado)
docs/        site publicado + documentação (adr/, research/, reflexao/, stockfish/, fontes/)
tools/       src/ (Rust)  nnue/  avaliacao/  lichess/  livro/  matematica/  medicoes/  pesquisa/  site/  tests/
scripts/     verify.sh  build_version.sh  sanitizers.sh
build*/      saídas de compilação e medição (fora do git)
Makefile  README.md  CLAUDE.md  LICENSE  HANDOFF.md
```

## 8. Como mexer ("quero mudar X")

| Quero mudar | Editar | Refazer e testar | Fica velho (conferir) |
|---|---|---|---|
| Busca | `engine/src/search.cpp` | `cmake --build build`, `ctest`, `bench`; **SPRT**; depois `engine/wasm/build.sh`, `test_wasm`, `py app/build.py` | `bench` e `search_baseline*.txt`, Elos da tela, números da página inicial |
| Avaliação clássica | `eval.cpp`, `eval_params.h` | idem; testes calibrados fixam `EvalFile <empty>` | idem |
| Rede NNUE | `engine/nets/`, `engine/cmake/embutir.cmake`, `wasm/build.sh` | `tools/nnue/portao.py` e `verificar.py`, SPRT | idem, `engine/nets/README.md` |
| Cores e fontes | `app/src/tokens.css` | `py app/build.py`, `e2e_site` | nada |
| Layout do app | `app/src/style.css`, `index.html` | `build.py`, `e2e`, `e2e_site` | capturas e aprovação do usuário |
| Comportamento da partida | `app/src/main.js` | `build.py`, `e2e`, `e2e_analise`, `e2e_falhas` | textos da página inicial |
| Peças e selos | `app/src/pieces.svg` | `build.py`, prévia para o usuário | **as cópias em `docs/index.html` e `docs/forca.html`** |
| Regra de rótulo | `app/src/labels.js`, `LABEL_DEPTH` em `main.js` | `labels.test.cjs` | o exemplo do mate do tolo na página inicial; textos sobre os selos |
| Níveis | `app/src/levels.js` | `levels.test.cjs`, medir com `levels_uci.cjs` | tabela de níveis da página inicial, gráficos de força |
| Aprofundamento | `app/src/deepen.js` (`DEEP`) | `deepen.test.cjs`, `e2e_falhas` | texto do site sobre profundidade |

**Nunca editar** `docs/jogar.html` nem `app/xadrez.html`: são gerados.

## 9. Compilar, testar e publicar

**Neste PC (Windows, Git Bash).** Visto rodando em 2026-12-24: `cmake --build`, `ctest` 12/12, `bench` 74119, `test_wasm` 46/46, unitários 169/169, e as 5 suítes de tela no WebKit e no Firefox (e no Chrome, na rodada da publicação). **Não** rodados nesta data: SPRT e a ferramenta Rust.

**24/12, parte 3:** `engine/wasm/build.sh` refeito, `test_wasm` 46/46, unitários sem falha, as 5 suítes de tela no Chrome sem falha (91, 42, 19, 34, 14). No WebKit, `e2e_analise`, `e2e_site` e `e2e_stockfish` sem falha; `e2e` e `e2e_falhas` com as falhas descritas em "Em aberto". Firefox não foi rodado de novo.

```bash
cmake -S engine -B build -G Ninja && cmake --build build   # motor nativo
ctest --test-dir build --output-on-failure                 # 12 testes
build/chess_engine.exe bench                               # 74119 nodes
engine/wasm/build.sh                                       # precisa de CXX, SYSROOT e TARGET do wasi-sdk (docs/ambiente.md)
node --no-warnings engine/wasm/test_wasm.mjs
for t in book deepen import labels levels pgn; do node --no-warnings app/test/$t.test.cjs; done
py app/build.py
for t in e2e e2e_analise e2e_site e2e_stockfish e2e_falhas; do node app/test/$t.cjs; done   # precisa de Playwright
```

- **Playwright** (automação de navegador) não fica instalado: instalar numa pasta temporária, apontar `NODE_PATH` e `PLAYWRIGHT_BROWSERS_PATH` para ela e apagar no fim. **Sem ele os testes de tela pulam e saem com 0**: confira que apareceu a linha de verificações.
- **SPRT:** `scripts/build_version.sh <commit>` e `mingw32-make sprt ENGINE=<binário novo> OLD=<binário antigo> CONC=5`. Congelar os dois binários.
- **Publicar (só quando o usuário pedir):** `git push origin HEAD:claude/fervent-hawking-q60ryq` (avanço simples), conferir `gh api repos/KyowsAccount/Chess-Engine2/pages/builds/latest` e comparar os arquivos no ar com os do commit (`git show HEAD:docs/...` contra o baixado).
- **`docs/ambiente.md` está velho num ponto:** manda trocar para `mapinguari-v2/fase-2`; a branch de trabalho é `mapinguari-v2/fases-3-4-6`.
- **Só em Linux:** `scripts/verify.sh` inteiro, `scripts/sanitizers.sh`, ferramenta Rust (sem `cargo` aqui).
- **Programas externos** ficam em `%USERPROFILE%\Tools` (Stockfish 19, fastchess, livros, `wac.epd`, wasi-sdk); versões e SHA-256 em `docs/ambiente.md`.

## 10. O caminho percorrido

| Quando | O que | Resultado |
|---|---|---|
| até 12-08 | Metas 1 a 4: tabuleiro e perft, UCI e busca simples, análise (stop, MultiPV), ferramenta Rust; app de jogo | tudo verificado |
| campanha antiga | Tabela de transposição, PVS, repetição; avaliação ajustada; livro do Lichess | ≈ 2060 ±50; livro rejeitado (−7) |
| 12-17 | Fase 0 (prompt v2): UCI completo, régua, `Makefile` | ≈ 2018 ±50; `bench` 7.620.255 |
| 12-18 | Fase 1: estudo de 8 motores abertos | `docs/research/` |
| 12-20 | Fase 5: matemática, arquitetura, ADRs, fuzzing | 0 violações em 10 M de posições × 3 |
| 12-21 a 23 | Fase 2: lance nulo (+101), killers e histórico (+107) e o pacote LMR, LMP, RFP, futility, SEE | pacote +390,7 ±44,1; contra o motor da Fase 0: **+564 ±115** |
| 12-23 | Fase 3: rede NNUE com 10.075.842 posições próprias | SPRT **+246,5 ±34,7**; ≈ 2730 ±43 |
| 12-23 | Fase 4 (parcial): explorador e 18 armadilhas; Fase 6: site e app | Stockfish confirmou 16 das 18 |
| 12-24 | Elos dos 10 níveis remedidos com a rede | 490 a 2810 |
| 12-24 | Layout, olho vivo, repetição, brilhantes | sacrifício recusado conta |
| 12-24 | Profundidade 12 → 18, peças e selos novos, revisão, publicação | `37ad581` |
| 12-24 | Rótulos sem fila, pensar na vez do adversário, celular e Safari, plano novo | publicado em `c7e67e4` |
| 12-24 | PLANO fase 1, passo A: medidor de táticas e partidas com juiz | Forte 99/97%; 4 entregas em 407 lances; motor igual |
| 12-24 | PLANO fase 1, passo B: xeques, garfos e mates básicos no motor do PC | defesa 82 → 89% a 20 mil posições; sem SPRT; site igual |

## 11. Erros e correções

**Lições (o que já deu errado e como evitar):**

| Erro | Correção ou regra |
|---|---|
| Faixa de lances e Eval estourando em partida longa | Nomes com reticências, gráfico "serra", lista que rola; regressão no `e2e_site` (300 lances). |
| Forte × Máximo acabando em repetição | O motor do site não recebia os lances jogados; agora recebe. |
| Lance bom rotulado como capivarada (armadilha de Légal) | `LABEL_DEPTH` subiu (hoje 12). |
| Análise vazia ficando no cache; Worker fundo travado; troca de analisador ao carregar partida | Corrigidos e cobertos por `e2e_falhas`. |
| Teste que passava porque o analisador era outro | Escolher o analisador explicitamente no teste. |
| Texto novo alargando a tabela de níveis no celular | Quebra de linha na célula; conferir 360 px depois de mexer em texto. |
| Compilar sem `-static` e rodar pelo Git Bash | DLL errada (`0xC0000139`), e o teste de mutação contava como sucesso. |
| Medir a avaliação "clássica" sem `EvalFile <empty>` | Mede a rede embutida. |
| `option.Seed` fixa no fastchess | Todas as partidas repetem o sorteio. |
| Remedir nível por profundidade sem sondar | A busca nova poda mais: a mesma profundidade joga mais fraco. |
| Teste de contagem de nós como guarda do lance nulo | Qualquer poda o mantém verde; guarda só vale provada por mutante. |
| `fastchess` com `nohup ... &` em segundo plano | O aviso "concluído" é do lançador; conferir com `tasklist`. |
| Caminho `/c/...` dentro de código Python no Windows | Usar `C:/...`; `fastchess` e `subprocess` pedem caminho absoluto. |

| Rótulos chegando 3 a 7 s atrasados com Máximo jogando | Lance e rótulo dividiam um Worker; agora quem joga tem Worker próprio (atraso medido depois: 0 a 0,7 s). |
| Olho por cima do texto em janelas de 650 px ou menos de altura | A capa encolhia abaixo do conteúdo (`flex: 1`); agora `flex: 1 0 auto` e o olho limitado por `vh`. |
| Íris pulando 17 vezes em 6 s no motor contra motor | O humor alternava entre um lance e outro e a animação recomeçava; agora fica "pensando" enquanto a partida corre. |

**Táticas, medido em 24/12** (nativo, `tools/medicoes/wac.py`): 282/300 com 1.000.000 de nós, 236/300 com 100.000. Pontos fracos vistos em `search.cpp`: a quiescência só olha capturas e promoções, mesmo em xeque; não há extensão de xeque; a poda de lances tardios pula lance calmo sem ver se dá xeque.

**Em aberto:**
- No WebKit, `e2e` falha em "pausar para a partida" e às vezes em "revendo, a partida não anda": o lance já em curso entra logo depois de `S.thinking` virar falso e o teste conta cedo demais. A versão anterior (`3adf98f`) faz igual; o motor não continua jogando. A falha do "jeito antigo" de copiar também é da área de transferência simulada e existe nas duas.
- No WebKit, `e2e_falhas` falha em "motor contra motor com stockfish analisando: aprofunda" (nenhuma posição além de 12). **Essa é nova:** o pensar na vez do adversário ocupa o lugar do aprofundamento. Em 25 s de Avançado × Forte, as posições aprofundadas caíram de 16 para 8 no Chrome e de 15 para 6 no WebKit; o teste zera porque ainda atrasa o Stockfish de propósito. No Chrome passa. Com Máximo × Máximo são 0 (antes 15). Se incomodar: deixar os dois juntos em máquina com 8 núcleos ou mais (custa até 4 buscas ao mesmo tempo).
- O lance nulo ainda pode cortar zugzwang. O mate em 2 de Morphy (`kbK5/pp6/1P6/8/8/8/8/R7 w`), que sumia com a `g1`, aparece com a `g2` e a `g3` (profundidade 3).
- Final de peões com histórico (`8/7p/6k1/1r4p1/6P1/6KP/5R2/8 w - - 2 40 moves f2f5 b5f5 g4f5 g6f5 g3f3`): segundo a Astra, a `g3` joga h6 com 50 mil nós e só acha h5 com 1 milhão. Suspeita: a contagem de repetição em `search.cpp`; pede SPRT.
- `halfmove`/`fullmove` em INT_MAX disparam overflow em `do_move`; `uci.cpp` não passa por fuzzing.
- `do_null_move` soma 1 ao `halfmove`, então a subárvore do lance nulo pode ver uma repetição que não existe (não mexido; pede teste e SPRT).
- ASan e TSan (detectores de erro de memória e de corrida) nunca rodaram: não existem neste MinGW.
- Sem CI.
- No Chrome sem janela, Lichess e Chess.com recusam a importação (com janela funciona; não é defeito do app).

## 12. Decisões e motivos

| Decisão | Motivo |
|---|---|
| Motor sem código de terceiros; juiz em `cozy-chess` (MIT) e não `shakmaty` (GPL) | Manter o repositório MIT. |
| Uma ideia de busca por SPRT | Saber o que cada uma vale. |
| Rede `(768→64)×2→1` e não N=128 | 128 sobreajustava com esses dados. |
| Rede padrão e dentro do executável | Um arquivo só; no site entrou junto com os Elos remedidos. |
| `-msimd128` | Dobra a velocidade da rede; custo: navegadores antigos ficam de fora (com aviso). |
| `tt_clear` antes de cada análise do site | Mesmo lance, mesmo rótulo, em qualquer ordem. |
| Aprofundamento guarda lances bons no cache do app, não na tabela | As refutações dos lances ruins são o que deixa a tabela rápida. |
| 2 linhas na análise funda | Com 3 não chegava a 18. |
| Analisador padrão jogando é o Mapinguari, mesmo no site | O Stockfish só vira padrão sozinho ao analisar partida carregada. |
| Níveis abaixo do Casual com lances aleatórios | O Stockfish não mede abaixo de 1320 e o motor raso não fica fraco o bastante; **não mudar sem perguntar**. |
| Variante de busca "B" (todas as defesas em xeque) tirada | Ganho dentro do ruído, `bench` +16 %, sem SPRT (patch em `build/variante-b.patch`). |
| Livro feito de partidas não entrou | Nenhuma das 7 versões ganhou de forma clara. |
| Quem joga tem um Worker por cor | O rótulo não espera o lance, e cada lado pensa na vez do outro com a própria tabela. |
| Pensar na vez do adversário só em Forte, Máximo e Stockfish sem limite | Nos outros a tabela quente mudaria a força medida. |
| O aprofundamento espera o pensar contra outro motor | Para não disputar núcleo com quem pensa (o PC já chegou a 90 °C) e não atrasar rótulo. |

---

# Histórico

Daqui para baixo estão os blocos antigos, na ordem em que foram escritos (do mais novo para o mais velho). **Onde discordarem da parte de cima, vale a parte de cima** (por exemplo: eles dizem que não há tabela de transposição, que há 5 níveis, que o rótulo usa profundidade 6 e que a meta 5 não começou).

### Atualização 2026-12-24, parte 2 (profundidade 12→18, peças e selos novos)

#### Objetivo
(1) Com a posição parada (jogador pensando ou motor × motor), a análise sobe de 12 a 18, só com a aba visível, pouca CPU, num Worker próprio que não limpa a tabela; o lance bom é julgado pela análise funda, o resto pela base. (2) Peças e selos novos, inspirados no chess.com sem copiar e sem folclore: mostrar prévia e ESPERAR aprovação.

#### Estado atual (PUBLICADO no site em 2026-12-24; branch, `main` e Pages em `37ad581`)
- **Aprofundamento pronto:** `app/src/deepen.js` (começa 0,4 s depois de a posição parar; chamadas de até 2 s, descanso igual, teto de 12 s de cálculo por posição), ligado em `main.js`; `w_analyze` ganhou `keep_tt`; `same_root` não envelhece a tabela; `LABEL_DEPTH` 10 → 12; cabeçalho mostra "prof. N"; textos do site atualizados. O motor que joga não mudou (força dos níveis igual).
- **Medido:** d18 na posição inicial em 1,5 s (Stockfish) e 4,8 s (Mapinguari); até uns 10 s numa abertura difícil.
- **Testes vistos passando:** unitários 169/169, `test_wasm` 46/46, `ctest` 12/12 (antes do aviso dos Elos), e2e 91 + 42 + 34 + 14 + 19 (`e2e_falhas`); depois do aviso rodaram de novo unitários, `test_wasm`, e2e 91, site 34 e Stockfish 14. Axe limpo nos dois temas, mas só antes das peças novas.
- **Brilhantes remedidos com a base 12:** WAC, melhor lance brilhante 46 → 100 de 300; 1.234 lances de partidas comuns: 0; Stockfish d18 confirma os 54 novos.
- **Não testado:** celular real, consumo de bateria, Safari e Firefox.
- **Selo escuro no cartão de explicação:** corrigido (`.why-head span:not(.badge)`).
- **Exemplo da página inicial:** com a base 12, o app rotula 1.f3 do mate do tolo como Imprecisão (antes Excelente); `docs/index.html` atualizado. Se `LABEL_DEPTH` mudar, conferir esse exemplo.
- **Peças e selos: APROVADOS e aplicados** em `app/src` (`pieces.svg`, `style.css`), `docs/index.html` e `docs/forca.html` (cópias dos símbolos), `docs/site.css` e `docs/heroi.js`; último lance com casas amarelas; pegada removida; capivara trocada por "??".
- **Revisões:** `/code-review` e `/grill:roast` (`docs/grill-report-2026-12-24.md`): tudo tratado, inclusive os 7 baixos (tabela "Resultado dos 7"). Falhas provocadas em `app/test/e2e_falhas.cjs` (19 verificações, ~2 min). Pesquisa em `build/pesquisa/reports/` (fora do git).
- **GitHub Pages publica da branch `claude/fervent-hawking-q60ryq` (pasta `/docs`), não da `main`.** (O que está no ar agora e como voltar atrás: ver o começo deste arquivo.) Publicar = avanço simples dessa branch, depois conferir o build (`gh api .../pages/builds/latest`) e comparar os arquivos no ar com os do commit. Só quando o usuário pedir.
- **Conferido no ar (Chrome com janela):** Forte e um nível Stockfish jogam, aprofunda, aviso dos Elos na lista e no cabeçalho, importação real do Lichess e do Chess.com, console sem erros, sem rolagem lateral em 360 px. No Chrome sem janela as duas importações são recusadas pelos sites (não é defeito do app).

#### Próximo passo
Resolvido depois: ver a seção 2 da parte de cima.

#### Decisões
- "Guardar só os lances bons": no cache do app (as 2 melhores linhas), não na tabela de transposição (as refutações dos lances ruins são o que a deixa rápida).
- 2 linhas e não 3: com 3 linhas e chamadas curtas não se chegava a 18.
- Lance entre os 2 melhores da análise funda é julgado por ela; os outros, pela base. O rótulo pode variar com o tempo que se pensou.
- Aprofunda com o analisador escolhido. Jogando, o padrão é o Mapinguari, mesmo no site; o Stockfish só vira o padrão sozinho ao analisar uma partida carregada.
- Elo: o usuário não quer análise de Elo (respondido em 12-24).

### Atualização 2026-12-24 (site, repetição e brilhantes)

#### Objetivo
Pedido do usuário: a faixa de lances e o Eval estouravam em partidas longas; redesenhar o `jogar.html` (unslop + frontend-design) com o logo animado; Forte × Máximo acabava em repetição e jogava lances fracos; achar e rotular melhor os sacrifícios. O advisor (Opus) revisa. "10x melhor".

#### Estado atual (commitado junto com a parte 2; anterior: `7c02197`)
- **Layout:** nomes longos ganham reticências, avaliação sempre inteira, a faixa virou o gráfico "serra" (largura do tabuleiro), lista de lances rola dentro do painel. Regressão em `app/test/e2e_site.cjs` (300 lances, 375 e 1366 px).
- **Visual:** olho vivo no cabeçalho e no painel (pisca, procura enquanto pensa, humores), painel inteiro em amarelo de capa de cordel, bicho da página inicial animado (`tools/site/xilo.mjs`, `docs/site.css`, `docs/heroi.js`). Editar `app/src/*` e rodar `py app/build.py`; nunca editar `docs/jogar.html`.
- **Repetição:** o motor do site não recebia os lances já jogados; agora recebe (`w_moves_ptr`, `historyFrom`). Tempo só com limite duro e lance parcial aproveitado (`keep_partial`, desligado no motor nativo). Forte × Máximo, 6 partidas com os tempos reais e o motor final (semente 7): 2 mates, 1 repetição (Stockfish: 0,0, empate de verdade), 3 empates por falta de material. Rodadas curtas de 16: antes 7 repetições, depois 3 (numa delas o Stockfish via −1,5). Amostras pequenas; não há "contempt" (fugir do empate), que exigiria SPRT próprio.
- **Busca (variante B): testada e TIRADA.** Na quiescência em xeque, buscar todas as defesas: WAC 282 → 285/300 (ruído), `bench` +16%, sem SPRT. O patch está em `build/variante-b.patch` (fora do git). Sem ela o nativo é idêntico ao commitado (`bench` 74119, `ctest` 12/12 com as referências originais). Achar sacrifícios JOGANDO não tem ganho medido; o que melhorou foi rotulá-los.
- **Brilhantes:** sacrifício oferecido e recusado agora conta; exige peça (não só peões); `LABEL_DEPTH` 10. WAC: melhor lance brilhante 44 → 96 de 300; 1.234 lances de partidas comuns: 0 → 0; Stockfish d18 confirma 50 dos 52 novos. A armadilha de Légal está resolvida.
- **Testes vistos passando (sem a variante B):** `ctest` 12/12, `test_wasm` 43/43, unitários 155/155 (labels 56), e2e 91/91, análise 42/42, site 34/34, Stockfish 14/14.
- **Elos de Forte e Máximo são da versão anterior** (o tempo de busca mudou; os níveis por profundidade quase não mudam). O site publicado avisa isso na tela (`anterior: true` em `levels.js`); tirar o aviso só depois de remedir.

#### Próximo passo
Ver a parte 2, acima. A pergunta sobre remedir os Elos foi respondida: sem análise de Elo.

#### Anotado para depois (pedido do usuário em 12-24: só registrar, NÃO fazer)
- Níveis de jogo pensarem mais quando o melhor lance fica mudando. Exige remedir o Elo.
- Livro de aberturas maior, com posições analisadas a fundo.
- O usuário não quer rodar análise de Elo ("demora demais"): os Elos de Forte e Máximo na tela continuam sendo os da versão anterior.

#### Detalhes importantes
- Níveis abaixo de Casual jogam lance aleatório de propósito (padrão Intermediário II: 12% das vezes). Explica parte dos "lances ruins"; não mudar sem perguntar.
- Temporários (playwright-core, axe, capturas) ficam na pasta scratchpad da sessão; apagar no fim. `AGENTS.md` não rastreado: não entra em commit sem o usuário pedir.

### Atualização 2026-12-23 (Fases 3, 4 e 6)

#### Objetivo
Pedido do usuário: fechar o que sobrou, construir as Fases 3 (rede NNUE) e 4 (aprender com partidas do Lichess) e fazer a Fase 6 (site). Fontes: o prompt "Mapinguari Chess Engine" do usuário e `docs/reflexao/fase-3.md`, `fase-4.md`, `fase-6.md`. A Fase 6 só termina quando o usuário aprovar as capturas de computador e celular.

#### Estado atual
- **Branch `mapinguari-v2/fases-3-4-6`** no GitHub e **juntada na `main`** em 2026-12-23 (autorizado; avanço direto). Site não publicado: o Pages sai de `claude/fervent-hawking-q60ryq`, pasta `/docs`. Dados de treino no Release `dados-nnue-g1` (52 arquivos conferidos por download anônimo). Os dados e o PyTorch já foram apagados do PC.
- **Fase 2 (busca):** pacote de 5 ideias aceito (+390,7 ±44,1); **M1 cumprido** (+564 ±115 contra `66cbe2f`); escada contra o Stockfish 19 sem a rede: ≈ 2600 ±46.
- **Fase 3 (NNUE): M2 cumprido.** Rede `engine/nets/mapinguari-g1.mnue` ((768→64)x2→1, 10.075.842 posições): SPRT +246,5 ±34,7 em 426 partidas. É o **padrão**, dentro do executável (`c40343a`); `setoption name EvalFile value <empty>` volta à clássica. Escada com a rede: **≈ 2730 ±43** (`docs/elo.md`). `bench` 74.119 (clássica 70.062); `bench 13` 1.987.736 (clássica 1.987.419).
- **Fase 4 não terminada:** explorador de aberturas e 18 armadilhas com dados reais (Stockfish 19 confirmou 16). A política humana (item b) **não foi começada**.
- **Fase 6:** site e app remodelados. Conferido em 2026-12-24: Lighthouse acessibilidade 100 nos dois temas, e2e (inclui 31/31 do site), nada sobra para o lado em 375 e 1440 px, uma partida inteira pelo teclado até o mate (curta: 6 meios-lances, sem promoção). **Falta só o usuário aprovar o visual** (ele pode abrir `docs/index.html` no navegador; não precisa de capturas). Capturas apagadas, inclusive 10 antigas e uma prévia da xilogravura que tinham ficado no TEMP.
- **Motor do site com a rede: Elos remedidos em 2026-12-24** (`tools/medicoes/niveis.md`, seção 7): Ini I 490, Ini II 680, Int I 830, Int II 1020, Int III 1120, Amador 1180, Casual 1460, Avançado 1830, Forte 2680, Máximo 2810. App e site reconstruídos com o motor novo. Commitado e enviado para a branch em 2026-12-24. Testes: e2e 91/91, análise 42/42, site 31/31, Stockfish 14/14, `test_wasm` 40/40, Lighthouse acessibilidade 100 nas 3 páginas e 2 temas; `labels.test.cjs` 50/51 (ver erros em aberto).
- **grill:roast:** `docs/grill-report-2026-12-23.md`. **code-review:** uma passada na branch antes do grill e outra na mudança da rede como padrão; consertos da segunda em `e0c8c1a` (o `eval` das ferramentas de Texel usava a rede; CPU sem AVX2 caía).
- **Como testar:** `cmake --build build` e `ctest --test-dir build` (11/11). App: `node app/test/e2e_site.cjs` e `scripts/verify.sh` (a parte em Rust não roda aqui: sem `cargo`; a última rodada do resto foi antes de `c40343a`).

#### Próximo passo
Esperar o usuário: aprovação do visual do site e o que ele decidir sobre:
1. (RESOLVIDO em 12-24: `LABEL_DEPTH` 10) O rótulo errado na armadilha de Légal.
2. Recalibrar os degraus fracos (o Iniciante I subiu de 260 para 490) e o buraco entre Avançado (1830) e Forte (2680).
A pasta temporária de testes (`%USERPROFILE%\Tools\mapinguari-temp`) foi criada e apagada de novo em 2026-12-24.
Publicar o site **não** foi autorizado. A `main` já tem a rede e os registros para onde a página de força aponta.
Pendentes: segunda geração da rede (o `datagen` ainda rotula com a clássica); política humana; busca de verificação no lance nulo (zugzwang); delta pruning, aspiração + IIR, buckets na TT, históricos de continuação e capturas, singulares, ProbCut, correction history, Lazy SMP (só com autorização); CI; teste do `datagen` no `ctest`; M3 (1.000 partidas contra Stockfish 2800); itens abertos do relatório do grill (o único `[HIGH]` aberto é a falta de CI; nenhum `[CRITICAL]`).

#### O que funcionou
- `tools/nnue/portao.py` e `verificar.py` medem pelo motor real; com 10 milhões de posições, N=64 leva ~6 s por época na RTX 3050.
- `tools/medicoes/wac.py` como fumaça tática (1 milhão de nós: clássica 279/300, rede 282/300).
- Teste local do app: `NODE_PATH` e `PLAYWRIGHT_BROWSERS_PATH` apontando para uma instalação temporária de Playwright (a pasta antiga foi apagada).
- Rótulos de lances (393, 5 partidas, referência Stockfish 19 d12): motor antigo d6 51,4% iguais, 29/53 erros, 12 alarmes falsos, 90 ms; novo d6 54,7%, 32/53, 6, 2,4 ms. `LABEL_DEPTH` fica 6.
- Calibração do Avançado: novo d6 contra antigo d5 = 0 ±33 (200 partidas); d7 = +162.

#### Não repetir
- Compilar C++ sem `-static` e rodar pelo Git Bash → DLL errada (`0xC0000139`); o teste de mutação contava isso como sucesso.
- Medir a "clássica" sem mandar `EvalFile <empty>` → mede a rede embutida. Testes calibrados (`search_baseline.sh`, `regra_*`) fixam a clássica.
- N=128 com esses dados → sobreajusta depois da época 5 e não passa a N=64.
- `option.Seed` fixa no fastchess → ele reenvia as opções a cada partida e todas repetem o mesmo sorteio (Amador empatava com Casual).
- fastchess com `-config discard=true` → descarta os motores ("Need at least two engines").
- Remedir nível por profundidade sem sondar → a busca nova poda mais: a mesma profundidade joga mais fraco.

#### Erros em aberto
- Com a rede, o mate em 2 de Morphy (`kbK5/pp6/1P6/8/8/8/8/R7 w`) não aparece: zugzwang cortado pelo lance nulo (desligado, o mate aparece).
- Rótulos com o motor novo: em 1.e4 e5 2.Cf3 d6 3.Bc4 Bg4 4.Cc3 g6 5.Cxe5 o melhor lance sai como "capivarada" nas profundidades 6 e 7; certo a partir de 8. RESOLVIDO em 12-24 (`LABEL_DEPTH` 10, `labels.test.cjs` 56/56).
- `scripts/sanitizers.sh` não roda neste MinGW: `cannot find -lubsan`.

#### Decisões
- Instalações só em `Tools\mapinguari-temp` e apagadas no fim (pedido do usuário; feito em 2026-12-23).
- Um SPRT único para o pacote de ideias de busca (escolha do usuário).
- `--wdl` 0,4 fixo ao comparar N; N=64 (melhor validação que 128).
- Rede como padrão e dentro do executável; no site ela só entra junto com os Elos remedidos.
- `-msimd128` no WebAssembly: dobra a velocidade; pede Chrome 91, Firefox 89 ou Safari 16.4.

#### Detalhes importantes
- Perguntar antes de: push de branch nova, PR, merge, publicar o site, Lazy SMP.
- Stockfish é GPL: nunca vai para o repositório.

### Atualização 2026-12-21 (Fase 2 do prompt v2 EM ANDAMENTO)
- **EM ANDAMENTO (tarde de 2026-12-21), a pedido do usuário:** (1) as ideias 2 a 12 da `sintese.md`, (2) medir o M1, (4) pôr o motor novo no site; **sem a Fase 3**. Lazy SMP (13) só depois de **perguntar**; publicar o site (branch `claude/fervent-hawking-q60ryq`) também.
- **Fila de candidatas (empilhadas, cada uma com SPRT contra a anterior):** ideia 2a `1bbd0ab` **aceita** (+107,0 ±24,8; `docs/elo.md`). Na fila: `29c49ea` LMR contra `1bbd0ab` (**SPRT rodando**, nome `ideia3-lmr`); `66d5427` LMP contra `29c49ea` (`ideia3-lmp`); `d650822` RFP contra `66d5427` (`ideia4-rfp`); `972b5be` futility contra `d650822` (`ideia4-futility`); `38531ce` SEE contra `972b5be` (`ideia7-see`). Se uma for rejeitada, `git revert` dela e refazer os SPRT das de cima.
- **Como rodar um SPRT:** `tools/medicoes/sprt_ideia.sh <novo> <antigo> <nome>` (em segundo plano; repetir o comando retoma). Log completo em `build/sprt/<nome>/`, resumo em `tools/medicoes/logs/`. Teto: 12.000 partidas; sem decisão no teto, a ideia **não entra**. Depois de cada aceite: linha em `docs/elo.md`.
- **WebAssembly no Windows:** funciona com o wasi-sdk 35 (`docs/ambiente.md`); 40/40 até `38531ce`, que também passou 39 testes UCI e 10/10 do `ctest`.
- **Passo 2b (geração só de capturas)** ainda não feito: com `bench` idêntico não precisa de SPRT, só medir nós por segundo com o PC parado.
- **Testes de nós por ideia (`uci_robust.py`):** o limite só vale no commit que introduziu a ideia; a ideia seguinte muda a árvore. O da futility foi removido em `38531ce` por isso. A prova de cada ideia é o SPRT.
- **`bench` ficou pequeno** (70.062 nós em `38531ce`), curto demais para medir velocidade: aumentar a profundidade padrão é um ajuste a avaliar. Até lá, usar `bench 13`.
- **Falta depois da fila:** delta pruning, aspiração + IIR, buckets na TT, histórico de continuação e capturas, lances singulares, gerência de tempo, ProbCut, correction history; depois M1 e o site.
- **Branch (no GitHub desde 2026-12-21):** `mapinguari-v2/fase-2`, criada a partir de `c03027b` (a `fase-5` do remoto; a pasta era idêntica a ela, só com CRLF). Isso **resolve** a pergunta "fase-5 ou fase-0?". Commits: `a83c2d5` (F9, F16), `b6cdffe` (F21), `b385aa5` (lance nulo) e o dos documentos. **Push da `fase-2` autorizado pelo usuário em 2026-12-21** ("commita lá no repositório"); o repositório é **público**. PR, merge e outras branches continuam exigindo pergunta. A pasta não tinha `.git`: `git init` + `origin` = `KyowsAccount/Chess-Engine2` + `git reset` mixed, sem tocar nos arquivos.
- **PC novo (usuário `ADM`):** Ryzen 5 5600X (6 núcleos, 12 threads), 16 GB, g++ 15.2, cmake, ninja, `mingw32-make`, Python 3.13, sem Rust. Instalados em `%USERPROFILE%\Tools` (fora do repositório) com **SHA-256 conferido** contra `docs/ambiente.md`: Stockfish 19, fastchess 1.8.3, `UHO_Lichess_4852_v1.epd`, `8moves_v3.pgn`. Binários de versões em `versions/` (ignorado pelo git): `66cbe2f` (base do M1), `c03027b`, `b6cdffe` (OLD do SPRT do lance nulo).
- **FEITO e medido (Fase 2):** (1) **régua:** teste nulo a 8+0,08 com 5 em paralelo: **≈ 909 partidas/hora**, 43 empates em 200 (**d = 21,5%**), **0 estouros** (F10 confirmado aqui). (2) **F9** (material insuficiente: K×K, K+C×K, K+B×K, bispos todos da mesma cor), **F16** (50 lances e repetição também no nó de profundidade 0), **F21** (en passant só se algum peão captura; o FEN do comando `d` muda), cada um com teste vermelho primeiro e guardas provadas por mutantes. `perft-diff` contra o Stockfish 19: 290 posições, 0 divergências; fuzz de 10 M × 3 sementes: 0 violações, **somas novas** `7a234243b35b542a`, `7e5970cf22f56a96`, `fa9b8632158db99d` (as da Fase 5 deixam de valer); soma do `fuzz_curto` `31ac916610c230d7`; `mutacao_fuzz.py`: 13 de 13. (3) **Lance nulo aceito por SPRT:** **+101,3 ±24,7 Elo**, 624 partidas, LLR 2,95, `[0,5]`, 40 min, 0 falhas (`tools/medicoes/logs/fase2-sprt-lance-nulo-…log`; tabela em `docs/elo.md`). `bench`: 7.620.255 → 7.616.616 → 7.493.922 → **3.324.716**.
- **Correções feitas na reflexão** (`docs/reflexao/fase-2.md`): o HEAD **não** era idêntico ao `66cbe2f` (difere em F10 e F24, mesmo `bench`); concorrência 5; custo do SPRT com d = 0,215: `[0,5]` ≈ 33 mil partidas no pior caso; ordem das ideias: **lance nulo primeiro**.
- **Próximo passo:** ideia 2 da `sintese.md`: **killers, histórico butterfly e seletor de lances em estágios**, com SPRT contra **`9d97e3a`** (mesmas fontes do motor do HEAD; `b385aa5` é anterior a mudanças em `position.cpp` e `search.cpp`; construir antes com `scripts/build_version.sh 9d97e3a`; `bench` 3.324.716). Antes do SPRT, rodar o `wac.py` (abaixo). A previsão de ganho da ideia 2 ficou **sem medição** (o +43,66 era do histórico de continuação, ideia 8). **A Fase 2 não acabou:** só a ideia 1 entrou e o M1 não foi medido; a Fase 3 (NNUE) não começou. Antes de codar: **ADR 0006** (onde moram o `SearchStack` e as tabelas de histórico; plano: crescer no `Searcher`, extrair `MovePicker` só nesta ideia; `engineering:architecture`), teste vermelho (`tdd`), `blast-radius`. Depois LMR/LMP, RFP/futilidade, aspiração/IIR, TT em buckets, SEE, histórico de continuação, singular, ProbCut, Lazy SMP (último). **Fim da fase:** match final contra `66cbe2f` (o número do M1, com intervalo; não somar os SPRT), escada contra o Stockfish 19 (`mingw32-make elo`), `grill:roast` no diff da busca.
- **As 3 pendências de 2026-12-21, feitas com o aval do usuário:** (1) push da `fase-2`; (2) **teste de fumaça WAC**: `py tools/medicoes/wac.py build/chess_engine.exe "$USERPROFILE/Tools/wac/wac.epd"` (7 s, determinístico; base `b6cdffe` 144/300, `9d97e3a` **162/300**; origem e SHA-256 em `docs/ambiente.md`; **alarme fraco**: sinal invertido no lance nulo dá 147, queda contra 162 mas ainda acima dos 144 sem lance nulo, então um defeito na técnica nova passaria; quiescência desligada deu 173); (3) **pesquisa das ideias 7 e 8** em `docs/research/historico-continuacao-e-delta.md` (Firecrawl: **6 de 50 créditos**, teto escolhido por mim). Introduções medidas: delta pruning +11 a +22; histórico de continuação +9 a +44. Histórico de capturas **não** pesquisado.
- **Não testado / lacunas:** WebAssembly e `app/` (precisam de Linux e clang; o site continua com o motor antigo); a regra do lance nulo "só com peça além de rei e peões" **não tem teste próprio** (1 de 400 finais de peões, com o Stockfish como juiz, distingue o mutante, de forma instável); a **repetição** no horizonte (F16) não tem teste vermelho próprio (só os 50 lances); `Elo` na escala `UCI_Elo` **não refeito** neste PC; TSan e ASan nunca rodaram.
- **Skills desta sessão (honesto):** usadas `selecionar-skills`, `selecionar-plugins`, `architect` (carregada, mas **não escrevi os 2 esboços comparados** que a skill pede: o desenho fica para o ADR 0006, antes da ideia 2), `find-skills` (rodada: nada instalável; o melhor para xadrez tem 9 instalações, os de C++ menos de 20), `tdd` (F9, F16, F21, lance nulo), `code-review` (feita **por mim, sem os 2 subagentes** que a skill manda: o diff era pequeno), o advisor. **Citadas e NÃO invocadas:** `deep-research`, `firecrawl`, `context7` (nenhuma lacuna de pesquisa bloqueava a ideia em curso), `grill:roast` (fica para o fim da fase), `engineering:architecture` (ADR 0006 na ideia 2), `mattpocock-skills:handoff` (**não existe** nesta sessão; segui as regras do `CLAUDE.md`).
- **Sessão seguinte, mesmo dia:** usei o Firecrawl (acima), o advisor e o `gh`. Sem subagentes.
- **Não repetir:** (1) lançar o `fastchess` com `nohup … &` dentro de um comando em segundo plano: o aviso "concluído" é do **lançador**, não do teste; confirmar com `tasklist`. (2) Passar `/c/Users/...` ao Python do Windows (usar `C:/...`) e caminho **relativo** ao `subprocess`/`fastchess` (usar absoluto). (3) `CONHECIDAS` do `fuzz.cpp` é a lista de FENs que devem ser **recusadas** (F1); FEN válido novo vai em conferência própria. (4) A ferramenta `Read`/`cat` volta cortada neste ambiente (hook do context-mode): usar `ctx_execute` com `tr -d '\r'` ou `ctx_search`. (5) Teste de guarda só vale depois de provado por mutante. (6) `regra_lance_nulo_poda_nos` é teste de **contagem de nós** (Kiwipete d6 abaixo de 75% de 379.674): qualquer poda futura o mantém verde mesmo que o lance nulo quebre. **Não é guarda do lance nulo.**
- **O que funcionou / como rodar a Fase 2:** `scripts/build_version.sh <commit>` constrói o binário em `versions/<commit>/build/chess_engine.exe`; no SPRT, **congelar o NOVO também** (`mingw32-make sprt ENGINE=<caminho do commit candidato> OLD=<caminho do anterior> CONC=5`), porque `make sprt` usa `build/chess_engine.exe`, que muda se eu editar código durante um teste de horas. Comando usado: `mingw32-make sprt OLD=… CONC=5` (8+0,08, UHO, semente 1, `[0,5]`). `mingw32-make perft-deep` (1 min 20 s) e `perft-diff` depois de qualquer mudança em `position.cpp`: **feitos em 2026-12-21, 5/5 e 290/0**.
- **Depois da revisão do advisor (2026-12-21):** `insufficient_material()` virou método de `Position` (como `docs/arquitetura.md` planejava) e passa nos **10 FENs da FIDE** de `docs/research/fase-5/fide-empates.md`, conferidos no `fuzz.cpp`; `mutacao_fuzz.py` agora tem **15 mutantes, 15 detectados** (a âncora do mutante "undo não restaura o contador" quebrou com o `undo_null_move` e foi corrigida). Status velho corrigido em `engine/grill-report-2026-12-17.md`, `docs/grill-report-2026-12-20.md`, ADR 0003, `docs/regressao.md` e `docs/ambiente.md` (**o `bench` de conferência de um PC novo agora é 3.324.716**, não 7.620.255).
- **Candidata futura (não mexer agora; teste vermelho e SPRT próprios):** `is_repetition` varre até `halfmove`, e `do_null_move` soma 1 a ele, então a subárvore do lance nulo pode enxergar "repetição" de posição que só existe por causa do nulo (corte falso com nota 0 quando `beta < 0`). Engines limitam a varredura ao ply do último nulo.

### Atualização 2026-12-20 (Fase 5 em andamento)
- **Branch:** `mapinguari-v2/fase-5`, commits `b100828` e `0f45520`, **em push no GitHub** (sem pull request). Foi integrada com a `main` remota em 2026-12-20: a **Fase 1 do outro PC (18/12)** é a que vale (notas de engines, `sintese.md`, `tools/pesquisa/`, `docs/reflexao/fase-1.md`); as minhas notas de 17/12 ficam só no histórico (`6e66e88`). A `fase-0` **local** tem 2 commits (F10 e essas notas) que **não foram para a `fase-0` remota** (push rejeitado por divergência); eles já estão na `fase-5`. A Fase 2 está **parada** (F9 e F16 aguardam); o custo do SPRT corrigido em `docs/reflexao/fase-2.md` vive na `fase-5`. **Resolvido em 2026-12-21: a Fase 2 retoma da `fase-5` (ver o bloco acima).**
- **Feito e verificado:** `docs/reflexao/fase-5.md`; 6 notas em `docs/research/fase-5/`; `docs/matematica.md` e `tools/matematica/` (49 testes; `mutacao.py` detecta 22 de 22); `docs/arquitetura.md` e ADRs 0001 a 0005 (0004 e 0005 **abertos**); `docs/regressao.md`; `engine/tests/fuzz.cpp` (alvo `fuzz`, `fuzz_curto` no ctest com soma de verificação, `mingw32-make fuzz-10m`; `engine/tests/mutacao_fuzz.py` detecta 11 de 11); `docs/grill-report-2026-12-20.md` (grill:roast); `docs/artigo-matematica-e-arquitetura.md` (texto em estilo SIAM).
- **Números medidos:** fuzzing de 10 milhões de posições com 3 sementes, **0 violações** (somas: `94690f927057192e`, `53008597426bc474`, `3cf6a7bf9c57a890`); SPRT no pior caso: `[0,5]` de 33 a 46 mil partidas e `[0,3]` de 91 a 126 mil (variância real dos pares), **não** os 21 e 58 mil de antes (que supunham 50% de empates; o teste nulo teve 10,5%). `bench` continua 7.620.255.
- **Honestidade sobre a qualidade:** com mutantes escolhidos por um revisor adversarial, a primeira versão deixava 10 de 27 mutantes das fórmulas vivos e 4 de 6 do fuzzer. Foi corrigido; os "10 de 10" e "7 de 7" iniciais valiam menos.
- **Mexi em arquivos existentes:** `engine/CMakeLists.txt` (alvo `fuzz`; testes `fuzz_curto` e `matematica`), `Makefile` (`fuzz-10m`), `engine/tests/uci_robust.py` (+3 testes), `engine/tests/uci_tactics.sh` (saiu a verificação de relógio de parede, que media o shell: 46 falhas em 120, nos binários novo e antigo; o F10 **não** era a causa). Depois: 0 falhas em 30 execuções do `uci_tactics.sh` e em 10 do `uci_robust.py`, em repouso; **sob carga não medido**.
- **Feito na segunda rodada (2026-12-20):** (1) **LLR resolvido:** o GSPRT exato (`llr_pentanomial_exato`) reproduz os 3 pontos do fastchess; a aproximação normal só vale perto do nulo. (2) **Juiz externo dos lances:** `mingw32-make perft-diff` compara o perft por lance com o Stockfish 19 (290 posições, profundidade 4, 0 divergências; detecta roque ilegal e promoção errada reintroduzidos). (3) **F24 corrigido** (BOM antes de `uci`; teste `bom_antes_de_uci`, vermelho antes). (4) **F21 revisado, não aplicado:** protótipo muda o `bench` de 7.620.255 para 7.497.125 (−1,6%), perft igual; aplicar na Fase 2 com SPRT, antes do `datagen`. (5) **ASan:** indisponível aqui (MinGW sem `libasan`, sem clang nem WSL); `scripts/sanitizers.sh` para um PC Linux, **não testado**. (6) **WebAssembly:** `wasm_api.cpp` passa na checagem de sintaxe do g++ com os cabeçalhos atuais; o build real (clang e `wasm-ld`) **não foi feito**.
- **Erros em aberto:** (1) `halfmove` e `fullmove` em INT_MAX disparam trap de overflow em `do_move`; a camada `uci.cpp` não é fuzzada. (2) Cobertura do fuzzer parcial (64% das posições com 10 peças ou menos; busca só a profundidade 2 e sem histórico). (3) ASan e TSan nunca rodaram. (4) O WebAssembly não foi construído. (5) F21 aplicado só na Fase 2; **resolver antes de gerar dados de treino**.
- **Decisões suas pendentes:** treinador (ADR 0004); origem dos rótulos (próprios ou Lichess, que não traz resultado); CI no GitHub com sanitizers (cria `.github/`); de qual branch a Fase 2 retoma; quando aplicar o F21 (muda o `bench`).
- **Comandos:** `mingw32-make test` (8 testes), `mingw32-make perft-diff`, `mingw32-make fuzz-10m`, `py tools/matematica/mutacao.py`, `py engine/tests/mutacao_fuzz.py` (precisa de g++ no PATH), `scripts/sanitizers.sh` (Linux, não testado).
- **Skills usadas na Fase 5:** selecionar-skills, selecionar-plugins, escrita-humana, tdd, architect, engineering:architecture, deep-research (6 pesquisadores Haiku, só fontes gratuitas), grill:roast (agentes recon, architecture e testing; sem security, error-handling e edge-cases). `unslop` não se aplica (é da Fase 6, o site).
- **Fora do repositório:** os 16 arquivos soltos (incluindo código do Ethereal, GPL) estão em na pasta Downloads do PC antigo (`mapinguari-material-externo`); nunca commitar.

### Atualização 2026-12-18 (Fase 1 do prompt v2, estudo das engines)
- **Fase 1 FECHADA.** Commits `83d83bc` e `fcd414b` (mais o deste HANDOFF) na branch `mapinguari-v2/fase-0`; push autorizado pelo usuário em 2026-12-18 (conferir com `git ls-remote origin mapinguari-v2/fase-0`). Resumo de 5 linhas:
  1. **Elo:** nenhum novo (a fase não mexeu no motor). Juiz externo da pesquisa: **200/200 citações de código e 154/154 Elo com hash** conferem contra o código das 8 engines e os SPRT gravados nos commits; conferência semântica por amostragem (feita por mim) 20/24 inteiras, 4 parciais, corrigidas. A soma das introduções medidas no Obsidian (+184 ±45) é **limite superior de plausibilidade** para o M1, não medição do Mapinguari. Seção em `docs/elo.md`.
  2. **Feito:** `docs/reflexao/fase-1.md`; `docs/research/{stockfish,leela,berserk,obsidian,viridithas,koivisto,ethereal,caissa}.md`; `docs/research/sintese.md` (13 ideias priorizadas para a Fase 2, Fases 3 a 5, decisões); `docs/research/dados/` (hashes fixados, TSV com 2.802 medições); `tools/pesquisa/` (`clonar_engines.sh`, `minerar_ganhos.py`, `verificar_citacoes.py`, `LEIAME.md`).
  3. **Licenças (API do GitHub):** Viridithas **AGPL-3.0**, só Caissa MIT, as outras 6 GPL-3.0. Nada copiado; o Mapinguari segue MIT.
  4. **Não testado:** nada das 8 engines foi compilado ou executado; força (CCRL) só por fonte secundária (Obsidian); Lazy SMP sem medição em nenhuma; correção de avaliação só vista com NNUE; WebAssembly, `app/` e `verify.sh` continuam sem teste.
  5. **Gasto pago (todo no subagente da Leela):** Firecrawl 2 buscas (a 1ª gastou 2 créditos sem proveito), alphaXiv 4 chamadas, 1 chamada Parallel que falhou por limite de uso. As outras 7 notas: nada pago.
- **Skills desta fase (honesto):** usadas `selecionar-skills`, `find-skills` (nada instalável achado) e `escrita-humana`; subagentes de pesquisa (Sonnet no Stockfish e na Leela, Haiku nas outras 6). **Citadas pelo usuário e NÃO invocadas:** `deep-research` (a pesquisa foi por subagentes e git, sem a skill), `engineering:architecture` (cogitada para a síntese, não usada), `selecionar-plugins`, `grill:roast`, `engineering:code-review` e `engineering:debug` (não houve código novo no motor), `frontend-design` e `unslop` (Fase 6), `claude-mem:knowledge-agent`, `parallel:result`, Context7 (não há biblioteca a consultar). Graphify: desatualizado (só `main`); no lugar, links entre as notas para o Obsidian.
- **Decisões do usuário em 2026-12-18:** (1) **este HANDOFF.md fica grande, não encurtar** (vale mais que a regra de 80 linhas do `CLAUDE.md`); (2) **Stockfish 19 e fastchess serão instalados nesta máquina (`ADM`) na Fase 2**, com os hashes de `docs/ambiente.md`; (3) a Fase 2 usa o hardware desta máquina (i3-9100, 4 núcleos) "com ajuda dos servidores" dele: **não confirmado o que isso significa** (ferramentas remotas como Ample, Hugging Face ou Composio, ou sessões em nuvem). Perguntar antes de mandar qualquer coisa a um servidor externo.
- **Próximo passo:** ainda em aberto, da lista "Decisões que dependem de você" em `docs/research/sintese.md`: treino da NNUE (Rust, CPU ou GPU) e OpenBench para vários PCs. Instalar Stockfish 19 + fastchess + livros: decidido, fazer no começo da Fase 2. Depois **Fase 2**: F10, F9, F16 com teste vermelho primeiro, `scripts/build_version.sh` no Windows, e a lista da síntese, uma ideia por SPRT, com a previsão ao lado do Elo medido em `docs/elo.md`.
- **Esta máquina é outra (usuário `ADM`, Windows 11):** a pasta veio como zip da `mapinguari-v2/fase-0` um commit antes do último (`7484b1a`, a branch está em `c6d49e2`); restaurei dela `HANDOFF.md`, `docs/ambiente.md`, `tools/medicoes/sanidade_sprt.sh` e 2 PGNs. A pasta `Tools` do PC antigo não existe aqui: **Stockfish 19, fastchess e livros não estão instalados** (precisam de aval). O clone das engines fica em pasta temporária fora do repositório; `tools/pesquisa/LEIAME.md` refaz tudo.
- **Git:** esta pasta não tinha `.git`; foi religada a `KyowsAccount/Chess-Engine2` e os commits da Fase 1 foram feitos sobre `mapinguari-v2/fase-0`. **Push autorizado em 2026-12-18** (só nessa branch, sem pull request). **Graphify** indexa só a `main` (`3ad0ed8`), sem a fase-0 nem este trabalho; o grafo navegável são os links entre as notas (abrir `docs/` como cofre no Obsidian).
- **Não repetir:** minerar Elo de commit sem checar TC, número de partidas, Chess960 e vários testes por commit gera números falsos (viu-se +93 Elo). Verificar toda nota nova com `tools/pesquisa/verificar_citacoes.py`.
### Atualização 2026-12-17 (prompt "Mapinguari Chess Engine v2")
- **Corrige o que está desatualizado nas seções abaixo:** a "meta 5" já foi feita em parte numa campanha antiga (`tools/medicoes/fase5-7.md`): Zobrist + tabela de transposição + PVS + repetição (+164 Elo, IC 95% +135 a +196), avaliação ajustada com partidas do Lichess (≈ 2060 ±50 na escala `UCI_Elo` do Stockfish 19 limitado), livro do Lichess **rejeitado** (−7). O motor tem a opção `Hash`. Já existe `CLAUDE.md`.
- **Numeração:** "Fase N" do prompt v2 (`docs/reflexao/fase-N.md`) não é a `tools/medicoes/faseN.md` (campanha antiga).
- **Vários PCs e Codex:** o usuário vai dividir as fases entre computadores e, no fim, usar o Codex para revisar e corrigir partes. Por isso tudo tem que ser reproduzível pelo repositório: `docs/ambiente.md` (versões, hashes e comandos para montar outro PC; os programas externos ficam fora do git). Elo é da máquina: sempre registrar CPU, partidas em paralelo e controle de tempo.
- **Ambiente agora: Windows 11** (i3-9100 de 4 núcleos, 16 GB, 15 GB livres, GT 1030). Tem g++ 15.2, CMake, Ninja, `mingw32-make` (não `make`), Node, Python 3.14 (`py`) e uv. **Não tem** cargo/rustc (o usuário não aprovou Rust: `tools/` não compila aqui). Instalados fora do repositório, na pasta `Tools` do usuário (PC antigo): Stockfish 19 (build oficial `sf_19`, GPL, nunca commitar), fastchess 1.8.3 e os livros `UHO_Lichess_4852_v1.epd` (SPRT entre versões) e `8moves_v3.pgn` (escada contra o Stockfish). `scripts/verify.sh` assume Linux: não rodar inteiro aqui.
- **Git:** o zip foi religado a `KyowsAccount/Chess-Engine2` (idêntico à `main` em `2ebf878`). Branch de trabalho `mapinguari-v2/fase-0`. Push autorizado **só nessa branch**, ao fim de cada fase verificada; sem pull request.
- **FASE 0 DO PROMPT v2, FECHADA em 2026-12-17 (5 linhas):**
  1. **Elo medido: ≈ 2018 ±50** na escala `UCI_Elo` do Stockfish 19 (200 partidas, 2+0,03 s; −31 ±69 contra o nível 2000 e −28 ±73 contra o 2100). `bench` = **7.620.255 nós**. Detalhes e logs em `docs/elo.md` e `tools/medicoes/logs/fase0-*.log`.
  2. **Perft:** `quick` 30/30, `full` 36/36, `deep` 5/5 (até 8.031.647.685 nós, valores da CPW). **Medidor** (fastchess + SPRT) validado: H1 aceito em +271, H0 aceito em −274, nulo real −5 ±43.
  3. **Feito:** UCI completo (`go nodes/mate/searchmoves/ponder`, `ponderhit`, `Clear Hash`, `Ponder`, `Move Overhead`, `bench`; ver `docs/uci.md`), `Makefile` (`mingw32-make bench|test|perft-deep|sprt|elo`), `engine/tests/uci_robust.py` (20 testes com stdin aberto), `mingw32-make test`: 6 de 6. Achados do `engine/grill-report-2026-12-17.md`: **corrigidos e provados por teste que falhava antes** F1, F2, F4, F11, F12, F13, F15; **F5 coberto** (4 testes `regra_*`; o código já estava certo); **F7 corrigido** (`perft.sh` e `search_baseline.sh` não passam mais em branco; `.gitattributes`); **F3 corrigido no código, NÃO provado** (o teste `setoption_hash_durante_busca` já passava antes da correção; só TSan em Linux prova); **F8 parcial** (só o `uci_robust` tem `TIMEOUT`; sem CI nem sanitizers).
  4. **Erros em aberto:** 2 estouros de tempo do Mapinguari em 200 partidas a 2+0,03 s; **provável F10** (lances que terminaram na profundidade 1 gastaram 0,95 s e 0,46 s; a profundidade 1 nunca aborta e a quiescência não tem poda; posição não reproduzida), ver `docs/elo.md`. Achados ainda sem correção: F6, F9, F10, F14, F16 a F20 (os que mudam a busca regravam o `search_baseline.txt` e o `bench`). **Corrigir F10 antes dos SPRT da Fase 2**, senão o ruído de tempo entra em todo teste.
  5. **Próxima fase: Fase 1** (estudo das engines, só pesquisa em `docs/research/`; usa Firecrawl, Context7, alphaXiv e `deep-research`, que **exigem aval do usuário** e têm custo). Antes de mexer na busca (Fase 2), corrigir F9 (material insuficiente) e F16 (repetição antes da quiescência) com teste vermelho primeiro.
- **Não testado (Fase 0):** o build WebAssembly, o `app/` e o `scripts/verify.sh` (precisam de Linux, clang e Playwright). `engine/wasm/wasm_api.cpp` usa `Limits limits;` e preenche por nome, então os membros novos (`max_nodes`, `searchmoves`) não deveriam quebrá-lo, mas ninguém compilou. Antes de mexer na busca ou publicar o site, rodar `engine/wasm/build.sh` num ambiente Linux.
- **Pendente da Fase 0 do prompt:** o Elo contra **engines abertas de força conhecida** (o prompt pede além do Stockfish) ainda não foi medido; falta escolher uma engine perto de 2000 na lista CCRL Blitz com binário para Windows e licença que permita baixar. Exige aval do usuário.
- **Antes da Fase 2:** confirmar que `scripts/build_version.sh <commit>` funciona no Windows: todo `mingw32-make sprt` precisa do binário OLD fixo, e o M1 é medido contra o commit `66cbe2f` (motor da Fase 0). Hoje esse script nunca rodou aqui.
- **Skills desta fase (para ser honesto sobre o que foi usado):** `grill:roast` (usado), `selecionar-skills` e `selecionar-plugins` (usados), `deep-research` e `engineering:architecture` (citados pelo usuário, ainda não usados: pertencem às Fases 1 e 5). `tdd`, `architect` e `escrita-humana` estavam no plano e **não foram invocados**: o vermelho-depois-verde foi feito à mão.
- **Commits:** em `mapinguari-v2/fase-0`. Push autorizado só nessa branch, sem pull request. Conferir com `git ls-remote origin mapinguari-v2/fase-0`.
- **Este HANDOFF tem 35 KB; a regra do `CLAUDE.md` pede menos de 80 linhas.** Não reescrevi para não perder o registro das metas 1 a 4. Decidir com o usuário.

### Situação anterior (2026-12-08)
- **Metas 1 a 4: prontas e verificadas**, inclusive a rodada contra o **Stockfish 19**. **A meta 5 NÃO começou** (o usuário não pediu).
- **Pedido extra, concluído:** um **app para jogar 1v1 contra o motor, com rótulos nos lances**, em um único arquivo HTML: `app/xadrez.html` (seção "App de jogo"). O usuário recebeu o arquivo pelo chat.
- `scripts/verify.sh` passa por inteiro (~1 min). Tudo está enviado ao GitHub. **A `main` remota já continha o trabalho** (estava em `3f30f50`, igual à branch `claude/fervent-hawking-q60ryq`, quando conferi em 2026-12-08; isso não foi feito nesta sessão e não sei quem a atualizou). A `main` **local** do container pode estar velha (só o commit inicial): use `git fetch origin main`. O que for empurrado para a branch de trabalho **não chega à `main` sozinho**: perguntar ao usuário se quer pull request ou se ele mesmo faz o merge (não abrir sem pedido).
- **Rodada de revisão (2026-12-08):** o teste e2e do app tinha uma corrida intermitente depois de "desfazer" (corrigida, ver o commit; defeito do teste, o app não mudou); o Rust das ferramentas ficou sem avisos do `clippy -D warnings` e o `--help` passou a citar `check-analysis`; o README foi reescrito em três caminhos (jogar, usar o motor, ferramentas) e testado num clone novo do GitHub. C++ compilado com `-Wall -Wextra`: sem avisos. Com `-Wshadow -Wconversion` há 6 avisos de estilo em `search.cpp` (nenhum é bug; não mexido para não obrigar a regravar o baseline e o app). **Graphify** indexa a `main` (repositório `KyowsAccount/Chess-Engine2`): útil para consultar o código sem reler tudo; confira o `commitSha` contra `git rev-parse HEAD`.
- Para retomar numa sessão nova: o usuário vai dizer algo como "leia o HANDOFF.md e continue". Comece rodando `scripts/verify.sh` para ver o estado real.

#### O que some quando o container é reciclado, e como refazer
O container é temporário. O que está no GitHub fica; o resto, não.
- **Pacotes do sistema:** `stockfish` (16), `lld-18`, `libc++-18-dev-wasm32`, `libclang-rt-18-dev-wasm32`, `wasi-libc`. Há um **script de configuração salvo no ambiente do usuário** ("Chess Engine Claude") que os instala em container novo, mas **ele ainda não foi provado numa sessão nova**. Se faltar algo: `apt-get update -qq && apt-get install -y -qq stockfish lld-18 libc++-18-dev-wasm32 libclang-rt-18-dev-wasm32 wasi-libc`. Sem eles, `scripts/verify.sh` falha no passo do WebAssembly.
- **Stockfish 19** (`/opt/stockfish19/stockfish`, fonte em `/home/user/official-stockfish`; GPL, **nunca commitar**). Refazer:
  ```bash
  mkdir -p /home/user/official-stockfish && cd /home/user/official-stockfish
  GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/official-stockfish/stockfish stockfish   # pode exigir add_repo (somente leitura)
  cd stockfish && git fetch --depth 1 origin tag sf_19 && git checkout sf_19     # o clone traz o ramo de desenvolvimento: a tag é obrigatória
  cd src && make net && make -j3 build ARCH=x86-64-avx2                          # make net baixa a rede neural de 98 MB
  mkdir -p /opt/stockfish19 && cp stockfish /opt/stockfish19/ && printf 'uci\nquit\n' | /opt/stockfish19/stockfish | grep "id name"   # tem que dizer Stockfish 19
  ```
  O `make net` só funciona porque o usuário liberou no ambiente dele os endereços **`tests.stockfishchess.org`** e **`data.stockfishchess.org`** (persistem; ele pode removê-los em Configurações do ambiente). A rede é um objeto Git LFS: clonar `official-stockfish/networks` por git **não** serve (vem só um ponteiro de 133 bytes).
- **python-chess** (só para `tools/tests/validate_pgn.py`; GPL, fora do repositório): `python3 -m venv /tmp/venv && /tmp/venv/bin/pip install python-chess`.
- **Playwright** vem no container. Se faltar, `app/test/e2e.cjs` **pula em silêncio** (imprime "Playwright não encontrado" e sai com 0): confira que o `verify.sh` mostra a linha de verificações do navegador.

### Objetivo
Criar do zero uma chess engine própria que jogue partidas e analise posições, via UCI.
- **Motor:** C++17 (pasta `engine/`).
- **Ferramentas** (rodar partidas, testes, análise): Rust (pasta `tools/`).
- Os dois conversam como programas separados, por UCI, **sem FFI**.

### Metas (só avançar quando a anterior passar)
| # | Meta | Estado |
|---|---|---|
| 1 | Tabuleiro e geração de lances; perft: início d5 = 4.865.609, d6 = 119.060.324; Kiwipete d4 = 4.085.603 | **FEITA e verificada** (2026-12-08) |
| 2 | UCI, busca alpha-beta, avaliação simples. Pronto quando joga partidas inteiras sem lance ilegal nem estouro de tempo | **FEITA e verificada** (2026-12-08), ver abaixo |
| 3 | Análise: busca contínua, `stop`, MultiPV | **FEITA e verificada** (2026-12-08), ver abaixo |
| 4 | Ferramenta Rust: partidas entre versões e contra o Stockfish com força limitada | **FEITA e verificada** (2026-12-08), contra o Stockfish 16 e o **19**, ver abaixo |
| 5 | Melhorias de força, uma por vez, mantidas só se ganharem nos testes entre versões | **não começou** |
| extra | App de jogo 1v1 com rótulos nos lances (pedido do usuário) | **FEITO e verificado** (2026-12-08), ver "App de jogo" |

### Regras do usuário
- Stockfish **só como programa externo**, para comparar. Não copiar nem incorporar código dele. (Nada de tabelas de terceiros, magics publicados etc.: tudo escrito do zero.)
- O usuário é iniciante no Claude Code: explicar decisões importantes em poucas linhas.
- Commit a cada etapa verificada. **Push:** em 2026-12-08 o usuário respondeu "pode dar push" à pergunta "posso dar push agora e, daqui para a frente, automaticamente a cada etapa verificada?"; isso foi tratado como autorização para empurrar a branch de trabalho depois de cada etapa verificada (ele pode revogar quando quiser). Qualquer outra ação (pull request, force-push, outra branch) continua exigindo pergunta. Um hook de parada já pediu para trocar a identidade dos commits para `Claude <noreply@anthropic.com>`: **ignorar**, o usuário pediu a identidade dele. O push deu 403 nas primeiras tentativas de 2026-12-08 e funcionou na tentativa seguinte, depois de o usuário ser avisado (causa não confirmada). Branch de trabalho: `claude/fervent-hawking-q60ryq`. Não abrir pull request sem pedido. Commits não enviados só existem no container, que é temporário.
- **Identidade dos commits:** `KyowsAccount` (e-mail na config local do git), a mesma do commit inicial do repositório, gravada na config **local** do repo (`git config user.name/user.email`). Os commits das metas 1 e 2 foram reautorados para ela antes do push. Mantém o trailer `Co-Authored-By: Claude` nas mensagens.
- Licença do juiz: o usuário respondeu "tanto faz" (não sabe a diferença); ficou a `cozy-chess` (MIT, igual ao repositório). Explicação simples: MIT = qualquer um usa e modifica se mantiver o aviso; GPL = tudo que distribuir junto também tem que ser GPL.
- Responder em português.

### Skills aprovadas
- `superpowers:verification-before-completion`: antes de qualquer "passou/pronto", rodar o comando e mostrar a saída nova.
- `superpowers:systematic-debugging`: só se um perft divergir (usar o `divide`).
- Descartadas: `brainstorming`, `writing-plans`, TDD (as duas), `ponytail`. `scientific-coding` pode valer na meta 5 (testes A/B com estatística): pedir aval de novo lá.
- `frontend-design:frontend-design`: **acrescentada** para a interface do app. O usuário não a citou pelo nome; foi tratada como implícita no pedido "UI bem bonita, sem AI slop". Se ele não gostar, avisar que foi uma decisão minha.
- Plugins: nenhum. Sem subagentes, a menos que o usuário peça.
- Advisor (Opus): consultar quando um perft resistir ao `divide`, antes de declarar cada meta pronta, e se uma abordagem não convergir.

### Decisões de projeto
**Motor**
- **Bitboards + geração de lances legais** (peças presas, xeque simples/duplo e en passant sem fazer/desfazer cada lance). Contagem em bloco na última camada do perft.
- **Ataques deslizantes por raios** (técnica clássica), em `bitboard.h`. Candidata da meta 5: magic bitboards gerados por nós. **Feito em 28/12** (magic); BMI2 opcional em 30/12, ADR 0009.
- **Avaliação** (`eval.cpp`): material + valor das casas gerado por fórmula (centralidade, avanço do peão; rei em casa no meio-jogo e ativo no final, ponderado pela fase). Não copia tabelas publicadas.
- **Busca** (`search.cpp`): aprofundamento iterativo, negamax alpha-beta, quiescência só com capturas/promoções, ordenação PV > MVV-LVA. Mate pontuado como `VALUE_MATE - ply`.
- **Base deliberadamente simples**, para a meta 5 ter o que melhorar e medir. **Candidatos da meta 5, um por vez:** tabela de transposição (+ hash Zobrist), killers/história, poda por lance nulo, redução de lances tardios, janelas de aspiração, extensão de xeque, quiescência em xeque, detecção de repetição/50 lances **dentro da busca**, magic bitboards, bônus de par de bispos, estruturas de peões, mop-up em finais.
- **Tempo** (`uci.cpp`, `make_limits`): orçamento em **microssegundos**. `soft = relógio/30 + 0,75·incremento` (limitado a metade do relógio útil); `hard = min(3·soft, metade do útil)`; folga de 30 ms por lance. Soft = não começa outra iteração; hard = corta no meio e devolve a última iteração completa. **Modo de emergência:** relógio ≤ 100 ms limita a profundidade 3 e ≤ 30 ms a profundidade 1. A profundidade 1 nunca é interrompida (sempre há um lance legal).
- **Busca em thread própria** (`SearchSession` em `uci.cpp`), para `stop`/`isready` serem lidos durante a busca. Regras que mantêm isso correto (não quebrar):
  1. a flag de parada é zerada pela thread **principal** antes de criar a thread da busca, nunca dentro dela (senão um `stop` colado no `go` se perde);
  2. antes de `go`, `position`, `ucinewgame`, `d` e perft, a busca anterior é parada e esperada (`join`); `isready` responde na hora sem esperar; `stop` sem busca não imprime nada;
  3. a busca trabalha numa **cópia** da posição;
  4. `go infinite` e `go` sem limites **nunca** imprimem `bestmove` antes do `stop`, mesmo que achem mate ou cheguem à profundidade máxima;
  5. `quit` interrompe a busca; **fim da entrada sem `quit`** deixa uma busca com limite terminar e imprime o `bestmove` (uma infinita é parada). Por isso os scripts de teste **não mandam `quit` logo após `go`**;
  6. o relógio da busca (`Limits::start`) começa quando o `go` chega, então criar a thread conta no orçamento;
  7. toda saída passa por `out()`/`out_raw()` (mutex + flush a cada escrita). Não usar `std::cout` direto no motor.
- **MultiPV**: opção `MultiPV` (1 a 256, nome sem diferenciar maiúsculas). Para a linha k, a raiz é buscada sem os primeiros lances das linhas 1..k-1; o número de linhas é limitado aos lances legais; ao fim de cada iteração as linhas são ordenadas por pontuação e impressas como `info depth d multipv k ...`; `bestmove` = linha 1; iteração interrompida é descartada inteira. Com 1 linha a busca é idêntica à anterior (conferido pelo teste de baseline). Achar mate só encerra a busca com 1 linha.
- Relógio de tempo: monotônico (`steady_clock`).
- **Cuidado para a meta 5/hash:** `do_move` marca a casa de en passant depois de TODO avanço duplo, mesmo sem peão para capturar. Inofensivo no perft, mas ao entrar hash Zobrist/repetição só contar o en passant quando a captura for legal.

**Ferramenta Rust** (`tools/`, crate `chess-tools`)
- Juiz independente: a crate **`cozy-chess` 0.3.4 (licença MIT)**. A primeira escolha, `shakmaty`, é **GPL-3.0** e o repositório é MIT, então foi trocada. Se o usuário aceitar GPL na ferramenta, `shakmaty` é uma opção; não decidir sozinho.
- O juiz **recusa "rei sobre a própria torre"** (`e1h1`): é a notação interna de roque do Chess960, não UCI padrão. O roque válido é `e1g1`/`e1c1`.
- Saída do motor lida por thread própria + canal com prazo (`recv_timeout`): motor travado ou caído vira falha detectável. Prazo = relógio + 1 s de folga.
- **`check-analysis`** (`analysis_check.rs`): 12 cenários contra um motor, com o juiz conferindo cada PV e `bestmove`: `go infinite`+`stop` (limite 150 ms), `isready` com a busca rodando (100 ms), sem `bestmove` antes do `stop`, mate achado, `go movetime`, buscas seguidas, 100 ciclos de corrida (um quarto com `stop` colado no `go`), `quit` durante a busca, e 5 cenários de MultiPV. Aceita `--cycles N` e `--only TEXTO`.
- **Opções por motor** (`--engine1-option NOME=VALOR`, `--engine2-option ...`, repetíveis): o nome precisa estar entre as `option name` que o motor anunciou (sem diferenciar maiúsculas) e é enviado com a grafia oficial. Motivo: um motor UCI ignora em silêncio opção desconhecida, e um erro de digitação (`UCI_ELOO`) deixaria o Stockfish em força total e invalidaria a medição. `UCI_Elo` exige `UCI_LimitStrength=true` (senão erro). As opções efetivas saem no cabeçalho da execução e no PGN. Teste: `tools/tests/options.sh`.
- **Estatística** (`stats.rs`): placar, diferença de Elo, intervalo de 95% e chance de superioridade (LOS), com desvio trinomial (vitória/empate/derrota). Placar de 0% ou 100% usa meio ponto a mais para cada lado e é marcado como "limite" (nunca imprime infinito). Testado contra valores calculados à parte em Python. **Limitação:** as partidas pareadas (mesma abertura, cores trocadas) são correlacionadas e isso é ignorado, então a margem fica um pouco otimista; pentanomial e SPRT ficam para a meta 5.
- **PGN** (`--pgn ARQUIVO`, `pgn.rs`): SAN com cabeçalhos (resultado, terminação, controle de tempo, semente, opções de cada motor). Conferido com `tools/tests/validate_pgn.py` (python-chess, GPL, **instalada à parte em venv, fora do repositório**): lances legais e terminação coerente com o tabuleiro final.
- Falhas são atribuídas ao motor que as causou; **qualquer falha, inclusive do adversário, dá saída 1**. Se foi o Stockfish que estourou o tempo, a medição NÃO vale (ver abaixo).
- `scripts/build_version.sh <ref-do-git>` compila o motor de um commit/tag em `versions/<commit>/` (ignorado pelo git; precisa ser da meta 2 em diante) e imprime o caminho do binário; `--clean` apaga.
- Cada par de jogos usa a mesma abertura aleatória (semente) com as cores trocadas.
- Encerramentos: mate, afogamento, 50 lances, tripla repetição, material insuficiente (só K×K, K+cavalo×K, K+bispo×K), limite de lances.

### Como compilar e testar
```bash
scripts/verify.sh        # tudo, ~1 min: motor, WebAssembly, app no navegador, ferramenta Rust, juiz e verificador de análise (e as provas de que reprovam motores falsos)
```
Partes:
```bash
cmake -S engine -B build -G Ninja && cmake --build build           # Release por padrão
ctest --test-dir build --output-on-failure                         # perft_quick, uci_tactics, search_baseline, perft_full
(cd tools && cargo build --release && cargo test --release)
bash tools/tests/negative.sh tools/target/release/chess-tools build/chess_engine            # juiz de partidas reprova motores falsos
tools/target/release/chess-tools check-analysis --engine build/chess_engine                  # go infinite, stop, MultiPV
bash tools/tests/negative_analysis.sh tools/target/release/chess-tools build/chess_engine    # o verificador reprova motores falsos
```
Partidas (exit 0 = nenhuma falha; 1 = lance ilegal, estouro de tempo ou motor travado/caído):
```bash
tools/target/release/chess-tools play --engine1 build/chess_engine --games 100 --tc 1000+20 --seed 200 --concurrency 3
```
`--tc BASE+INC` em ms por lado. Rode no máximo ~3 partidas ao mesmo tempo em 4 núcleos, senão o tempo medido fica ruidoso.

Comparar versões e jogar contra o Stockfish:
```bash
OLD=$(scripts/build_version.sh b7bcfb2 2>/dev/null | tail -1)      # versão da meta 2
tools/target/release/chess-tools play --engine1 build/chess_engine --engine2 "$OLD" --games 100 --tc 1000+20 --seed 400 --concurrency 3
tools/target/release/chess-tools play --engine1 build/chess_engine --engine2 /usr/games/stockfish \
  --engine2-option Threads=1 --engine2-option Hash=16 --engine2-option "Move Overhead=20" \
  --engine2-option UCI_LimitStrength=true --engine2-option UCI_Elo=1800 --games 100 --tc 2000+30 --seed 800 --concurrency 3 --pgn jogos.pgn
```

**Teste de baseline da busca** (`engine/tests/search_baseline.sh`): com profundidade fixa a busca é determinística, então lance e nós de 6 posições estão gravados em `search_baseline.txt`. Qualquer mudança **acidental** na busca (refatoração) o reprova. Numa mudança **proposital** (meta 5), regrave com `bash engine/tests/search_baseline.sh build/chess_engine --record` e diga isso no commit.

**ThreadSanitizer** (detecta corridas entre threads; faça ao mexer em threads ou na saída):
```bash
cmake -S engine -B build-tsan -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo -DCMAKE_CXX_FLAGS="-fsanitize=thread -g" -DCMAKE_EXE_LINKER_FLAGS="-fsanitize=thread" && cmake --build build-tsan
TSAN_OPTIONS="halt_on_error=1 log_path=/tmp/tsan" tools/target/release/chess-tools check-analysis --engine build-tsan/chess_engine
ls /tmp/tsan.*    # nenhum arquivo = nenhuma corrida (a ferramenta descarta o stderr do motor, por isso o log vai para arquivo)
```

### Estrutura
```
engine/CMakeLists.txt
engine/src/{types.h, bitboard.{h,cpp}, position.{h,cpp}, movegen.{h,cpp}, perft.{h,cpp},
            eval.{h,cpp}, search.{h,cpp}, uci.{h,cpp}, main.cpp}
engine/tests/{perft.sh, perft_suite.txt, uci_tactics.sh, search_baseline.sh, search_baseline.txt}
tools/Cargo.toml, tools/src/{main.rs, game.rs, uci_engine.rs, analysis_check.rs, stats.rs, pgn.rs}
tools/tests/{negative.sh, fake_illegal.sh, fake_slow.sh, fake_hang.sh, fake_crash.sh,
             negative_analysis.sh, fake_analysis.sh, fake_a_*.sh, options.sh, fake_options.sh, validate_pgn.py}
engine/wasm/{wasm_api.cpp, build.sh, test_wasm.mjs}
app/{build.py, xadrez.html (gerado e versionado)}, app/src/{index.html, style.css, pieces.svg, util.js, labels.js, book-lines.js, core.js, engine-client.js, main.js}
app/test/{helpers.cjs, book.test.cjs, labels.test.cjs, e2e.cjs}
scripts/{verify.sh, build_version.sh}
```

### Resultado da meta 1 (saída real, Release, uma thread só)
| Posição | Prof. | Nós | Tempo |
|---|---|---|---|
| Início | 5 | 4.865.609 | ~30 ms |
| Início | 6 | 119.060.324 | ~0,7 s |
| Kiwipete | 4 | 4.085.603 | ~20 ms |

Além disso passam 36 casos de referência (Kiwipete d5, posições 3–6, posição espelhada): en passant, roque, promoções.

### Resultado da meta 2 (2026-12-08)
Testes do motor: 3/3 no `ctest` (perft sem regressão), 11 verificações táticas/UCI (mate em 1, mate do pastor, dama pendurada, `bestmove 0000` em mate e afogamento, recusa de lance ilegal, `go wtime` rápido). Juiz Rust: 7 testes unitários e prova de que reprova 4 tipos de motor defeituoso.

Partidas reais do motor contra si mesmo (aberturas aleatórias de 6 meios-lances, **uma abertura diferente por partida**), **300 partidas, todas distintas, 0 lances ilegais, 0 estouros de tempo, 0 travadas/quedas**, com o juiz cobrando o relógio em microssegundos:
| Controle | Partidas | Terminaram em | Menor sobra de relógio |
|---|---|---|---|
| 300+0 ms (sem incremento, relógio quase zero), semente 100 | 100 | mate 49, tripla repetição 51 | 49,0 ms |
| 300+0 ms, semente 5000 | 100 | mate 50, tripla repetição 50 | 48,1 ms |
| 1000+20 ms (com incremento), semente 200 | 100 | mate 65, tripla repetição 35 | 65,6 ms |

Nenhuma partida chegou ao limite de 500 meios-lances. As menores partidas (9 a 25 meios-lances) são mates logo depois da abertura aleatória.

**Duas falhas achadas e corrigidas durante a verificação (leia antes de mexer em tempo ou no juiz):**
1. O controle de tempo do motor (milissegundos inteiros, piso de 1 ms por lance) deu 1 estouro em 100 partidas a 300+0: o relógio chegou a 0 ms numa partida de 164 meios-lances. Correção: limites em microssegundos + modo de emergência.
2. Ao revisar, o juiz Rust truncava o tempo de cada lance para milissegundos inteiros, cobrando do motor menos do que ele levou (dezenas de ms em partida longa; a "sobra" parecia 58 ms e a real é ~49 ms). Correção: relógio em microssegundos; o motor só recebe `wtime`/`btime` arredondados para baixo.
3. No auto-jogo, o par "mesma abertura, cores trocadas" repetia a mesma partida espelhada (o motor é determinístico), então 300 partidas eram ~150 distintas. Correção: se `--engine1` e `--engine2` são o mesmo programa, cada partida usa abertura própria; o pareamento continua para motores diferentes (necessário na meta 4). O resumo agora imprime quantas partidas são distintas.

Limitações conhecidas: em 300+0 mais da metade das partidas acaba em tripla repetição (o motor joga raso quando o relógio quase acaba e ainda **não vê repetições na busca**); a força é baixa por projeto (base simples); "partidas contra si" não medem força.

### Resultado da meta 3 (2026-12-08)
- **Busca idêntica depois da refatoração:** com MultiPV=1 o lance e o número de nós nas 6 posições do baseline são exatamente os de antes de mexer (ex.: posição inicial d7 = 2.644.798 nós).
- **`check-analysis`: 12/12 cenários** (motor real, juiz independente): `stop` respondeu em ~0,5 ms, `isready` em ~0,5 ms com a busca rodando, 100 ciclos de corrida com 1 `bestmove` legal por `go`, MultiPV com linhas distintas, legais, em ordem de pontuação e `bestmove` = linha 1.
- **O verificador reprova 7 defeitos** em motores falsos (responde antes do `stop`, ignora o `stop`, `stop` lento, PV ilegal, `bestmove` duplicado, `isready` bloqueado, MultiPV com linhas repetidas). Ao testar isso foi achada e corrigida uma **lacuna do próprio verificador**: ele parava de ler no primeiro `bestmove` e não via um segundo.
- **ThreadSanitizer: nenhuma corrida**, nem no `check-analysis` (150 ciclos) nem em 6 partidas completas. Confirmado que o TSan grava relatório neste ambiente (um programa com corrida de propósito gerou o arquivo).
- **Regressão em partidas** (300 partidas distintas, 0 ilegais, 0 estouros, 0 travadas): 300+0 semente 100: menor sobra 40,8 ms (mate 47, repetição 52, material 1); 300+0 semente 5000: 29,7 ms (mate 46, afogamento 2, repetição 51, material 1); 1000+20 semente 200: 67,8 ms (mate 55, repetição 45). **Sobre a sobra mínima em 300+0:** nesta rodada deu 40,8 e 29,7 ms, contra 49,0 e 48,1 ms na meta 2. Medido de novo no mesmo dia com o motor antigo (commit `b7bcfb2`, sem thread) e o novo: antigo 37,0 e 47,0 ms, novo 39,8 e 34,6 ms. As faixas se sobrepõem, então **a diferença não se distingue do ruído entre rodadas** (varia ~10–15 ms); não há causa identificada nem custo comprovado da thread. Se um dia estourar nesse controle extremo, meça antes de culpar algo (por exemplo, cronometrar muitos `go depth 1` no motor antigo e no novo).
- **Pontos não cobertos:** `go ponder`, `searchmoves`, `go nodes`, `go mate` e `UCI_AnalyseMode` não existem; `info` só sai ao fim de cada iteração (sem `currmove`/`nps` periódico); sem opção `Hash` (não há tabela de transposição).

### Resultado da meta 4 (2026-12-08)
**Verificações de que a ferramenta mede direito** (versão atual do motor, 1000+20 ms, aberturas por semente):
| Verificação | Resultado | Esperado |
|---|---|---|
| Contabilidade: o MESMO motor em dois caminhos (modo pareado), 40 partidas | 46,2%, Elo −26 [−119 a +63] | cobrir 0: ok |
| Nulo: versão atual × versão da meta 2 (`b7bcfb2`), 100 partidas | 47,0%, Elo −21 [−72 a +29] | cobrir 0: ok |
| Detecção: versão atual × versão **sem quiescência** (patch descartável, não commitado), 40 partidas | 73,8%, Elo +179 [+95 a +290], LOS 100% | claramente positivo: ok |
| Elo/IC/LOS vs. Python independente | 15 testes unitários passam | — |
| PGN vs. python-chess (20 + 100 partidas) | 0 problemas | — |
| Opções: nome errado, `UCI_Elo` sem `UCI_LimitStrength`, formato ruim | recusados com saída 2; nomes certos chegam com a grafia oficial | — |

**Contra o Stockfish 16** (`UCI_LimitStrength=true`, `Threads=1`, `Hash=16`; o Elo é a escala do próprio Stockfish, aproximada):
- Rodada principal: `UCI_Elo=1800`, **2000+30 ms**, `Move Overhead=20`, 100 partidas distintas: **+45 =8 −47, placar 49,0%, diferença de Elo −7 [−73 a +59]**; 0 falhas de qualquer lado; PGN válido. Ou seja, o motor está **aproximadamente no nível 1800 do Stockfish 16 limitado** (com a incerteza acima).
- Escada (40 partidas cada, mesmo controle): 1700 → 61,3% (+80); 1900 → 38,8% (−80); 2100 → 31,2% (−137). Sondas anteriores (20 partidas, 1000+20): 1320 → 85%; 1600 e 1800 → 67,5%; 2000 → 35%.

**Armadilhas já encontradas (leia antes de medir contra o Stockfish):**
1. Duas rodadas "1900" deram 35,5% e 84,5%. **Nenhuma vale.** A 1ª (1000+20, `Move Overhead` padrão 10) teve 1 estouro de tempo do Stockfish (−8 ms), e a ferramenta a marcou como FALHOU. A 2ª usou `Move Overhead=50` e o Stockfish jogou quase instantaneamente, muito mais fraco. **Medido de fora** (Stockfish 16, `UCI_Elo=1900`, mediana de 6 lances em 4 posições, mesmos `go wtime/btime/winc/binc` do runner):

   | Configuração | Tempo por lance | Profundidade final |
   |---|---|---|
   | `Move Overhead=10`, 1000+20 | 112–182 ms | 10–12 |
   | `Move Overhead=50`, 1000+20 | **~4 ms** | **1** |
   | `Move Overhead=20`, 1000+20 | 72–126 ms | 10–11 |
   | `Move Overhead=20`, 2000+30 (a rodada principal) | 165–380 ms | 12–14 |

   Ou seja: com 50 e relógio de 1 s ele joga em profundidade 1; a rodada principal (20, 2000+30) lhe dá tempo e profundidade **normais** (iguais ou maiores que o padrão), então ela vale. **A fórmula interna que explicaria isso não foi conferida** (e não se lê o código dele); trate o que está na tabela como o fato. **Use relógios folgados (2000+30 ou mais) e `Move Overhead` de 10 a 20.** Script da medição: `tools/tests/measure_stockfish_time.py`.
2. Em modo limitado o Stockfish escolhe lances ao acaso: duas rodadas com os mesmos argumentos dão resultados diferentes; use 100+ partidas.
3. Estouro de tempo do adversário invalida a rodada (a saída é 1 de propósito).

**Contra o Stockfish 19** (compilado da fonte, tag `sf_19`; `id name Stockfish 19`; `UCI_Elo` de 1320 a 3190, o mesmo intervalo do 16; mesmas opções: `Threads=1`, `Hash=16`, `Move Overhead=20`, `UCI_LimitStrength=true`; relógio 2000+30):
- **Tempo e profundidade medidos de fora** (mediana de 6 lances em 4 posições, `UCI_Elo=1900`; `tools/tests/measure_stockfish_time.py /opt/stockfish19/stockfish`):

  | Configuração | Tempo por lance | Profundidade final |
  |---|---|---|
  | `Move Overhead=10`, 1000+20 | 54–74 ms | 9–10 |
  | `Move Overhead=50`, 1000+20 | ~10 ms | 3–4 |
  | `Move Overhead=20`, 1000+20 | 33–51 ms | 8–10 |
  | `Move Overhead=20`, 2000+30 (**a rodada principal**) | 84–131 ms | 10–12 |

  A mesma armadilha do 16: com 50 e relógio de 1 s ele joga raso. A configuração da rodada principal lhe dá tempo e profundidade normais.
- **Escada** (30 partidas cada, sementes iguais): 1500 → 86,7% (Elo +325); 1700 → 61,7% (+83); 1800 → 40,0% (−70); 2000 → 23,3% (−207); 2200 → 26,7% (−176). O ponto de 50% fica perto de 1750.
- **Rodada principal:** `UCI_Elo=1750`, 2000+30, semente 1000, 100 partidas (99 distintas): **+38 =16 −46, placar 46,0%, diferença de Elo −28 [−92 a +34], chance de o motor ser melhor 19,1%**; 84 mates e 16 repetições; **0 falhas de qualquer lado**; PGN válido pelo python-chess; menor sobra de relógio 68,4 ms. Ou seja, o motor está **aproximadamente no nível 1750 do Stockfish 19 limitado** (incerteza de ±60 Elo). O Elo é a escala do próprio Stockfish, aproximada.

### App de jogo (`app/`)
**O que é:** `app/xadrez.html`, **um único arquivo** (~384 KB) com página, estilos, scripts e o motor em WebAssembly (base64). Abre com dois cliques, sem instalar nada e sem internet. O usuário joga contra o motor (cinco níveis) e o motor rotula todos os lances, os dois lados.

**Reconstruir (obrigatório antes de commitar qualquer mudança em `app/src/` ou em `engine/`, porque o `xadrez.html` é versionado):**
```bash
engine/wasm/build.sh && python3 app/build.py     # o verify.sh faz isso
```
**Testes** (todos no `verify.sh`): `node --no-warnings engine/wasm/test_wasm.mjs` (40: perft, regras e **mesma busca e mesmos nós do nativo** nas 6 posições do baseline; igualdade de nós denunciaria corrupção de memória), `app/test/book.test.cjs` (11), `app/test/labels.test.cjs` (25), `app/test/e2e.cjs` (23, num Chromium real abrindo por `file://`: clicar, arrastar, motor responde, rótulos chegam, desfazer, revisão, virar, mate do tolo = Capivarada, promoção, nova partida como pretas, celular sem rolagem horizontal, Worker quebrado cai para o modo sem worker, sem erro no console).

**Arquitetura:**
- `engine/wasm/wasm_api.cpp`: interface em C (`w_legal_moves`, `w_status`, `w_apply`, `w_material`, `w_perft`, `w_analyze`) sobre os fontes do motor, sem tocar nos nativos. Compilação por `engine/wasm/build.sh` (clang-18 `--target=wasm32-wasi`, `-mexec-model=reactor`, pilha de 8 MB, memória inicial de 32 MB, sem exceções). Duas funções `__cxa_*` vazias são necessárias porque o `operator new` do libc++ as referencia. O módulo só pede 4 funções ao sistema (`clock_time_get`, `fd_write`, `fd_close`, `fd_seek`), simuladas em `app/src/core.js`.
- `app/src/core.js` (carrega o WebAssembly, funções síncronas) roda dentro de **Web Workers** criados por Blob (`engine-client.js`): um motor para regras (respostas rápidas) e outro para análise (fila com prioridade: a jogada do motor passa na frente dos rótulos). **Se o Worker falhar ao carregar ou não responder em 5 s, o motor passa a rodar na própria página** (a tela pode engasgar, mas o app continua). Esse caminho só foi testado com um Worker simulado quebrado, **não** em Firefox nem Safari.
- `app/src/util.js` (FEN, SAN), `labels.js` (rótulos, puro e testável), `book-lines.js` (livro), `main.js` (tela e fluxo), `style.css`, `pieces.svg`, `index.html` (molde), `build.py` (monta o arquivo único).

**Rótulos** (exatamente os do usuário: Livro, Brilhante, Excelente, Bom, Imprecisão, Erro, Capivarada; não acrescentar outros; lance forçado único não recebe selo; Livro tem prioridade):
- Chance de vitória = `1/(1+10^(-cp/400))`. Perda = chance do melhor lance menos a do lance jogado. **Limites são nossos, não copiam nenhum site:** ≤2% Excelente, ≤5% Bom, ≤10% Imprecisão, ≤20% Erro, acima disso Capivarada.
- **Brilhante:** perda ≤2%, **perda líquida de material ≥3 depois do meu segundo lance na melhor linha do adversário** (assim uma troca simples, em que ele captura e eu recapturo, não conta), o 2º melhor lance não ganha com folga (≤80%) e a posição fica pelo menos equilibrada (≥45%).
- **Profundidade fixa 6, duas linhas** (mesmo rótulo em qualquer máquina). Motivo medido: com 2 linhas, numa posição de meio-jogo a profundidade 6 leva ~1 s, a 7 leva ~10 s e a 8 passa de 50 s, porque o motor ainda não tem tabela de transposição. Se a meta 5 acelerar o motor, dá para subir.
- **Limites honestos:** o rótulo é a opinião deste motor (perto do Stockfish 16/19 limitados a ~1750–1800), não de uma análise profunda; por isso 1.f3 sai Excelente. **Légal (Cxe5) sai Excelente, não Brilhante:** a melhor defesa (dxe5) recusa a dama (aceitar leva a mate), então o sacrifício não é forçado; foi mantido assim de propósito, sem afrouxar a regra. **Não há exemplo real verificado de Brilhante**: o ramo só tem casos sintéticos (1 positivo e 4 negativos) mais o negativo real da recaptura simples.
- Dependência: o rótulo de um lance precisa da análise da posição antes e depois; chegam em segundo plano (ponto cinza = calculando).

**Níveis do motor** (em `main.js`, `LEVELS`): Iniciante (profundidade 2, escolhe ao acaso entre até 5 lances a 250 cp do melhor), Casual (3, 3 lances a 90 cp), Intermediário (5), Forte (~0,9 s por lance), Máximo (~2,8 s). Em qualquer nível, a abertura usa o livro, com lance sorteado. A força de cada nível **não foi medida contra o Stockfish**; a interface não promete Elo.

**Livro de aberturas** (`book-lines.js`): 63 linhas escritas à mão, conferidas por teste (lances legais). Nome: o fim de cada linha leva o nome dela; posições do meio ficam com o primeiro nome que as alcançou; por isso há linhas curtas com o nome de cada ponto de ramificação. Chave de posição = peças, vez e roques (sem en passant).

**Design:** azul-noite, casas de azulejo, tipografia só com fontes do sistema (arquivo offline), peças e ícones SVG **desenhados para o projeto** (sem conjuntos de terceiros por causa de licença), selo da Capivarada é uma capivara desenhada. Sem gradientes decorativos, sem caixa-alta, sem cartões iguais; movimento só em resposta a ação (a peça desliza, o motor "pensando" pulsa).

**Não coberto / limites:** testado **só no Chromium**; Firefox e Safari não. Não há exportar PGN, carregar FEN, dica de lance, som nem jogar pelo teclado (só navegar nos lances com as setas). A rotulagem de um lance leva ~0,2–1 s.

### Ambiente
g++ 13.3, clang 18 (e `wasm-ld`), CMake 3.28, Ninja, cargo/rustc 1.97, Python 3.13, Node 22 com Playwright e Chromium. Stockfish 16 por `apt` (`/usr/games/stockfish`; opções `Threads`, `Hash`, `Move Overhead`, `Skill Level`, `UCI_LimitStrength`, `UCI_Elo` 1320–3190) e Stockfish 19 compilado (ver "O que some quando o container é reciclado"). cutechess-cli não é necessário. Não há `CLAUDE.md`.

### Próximo passo
1. **Perguntar ao usuário se quer pull request ou merge das mudanças novas da branch de trabalho para a `main`.** Não abrir sem pedido. **Metas de uso (pequenas, só se o usuário quiser):** (a) binários prontos em GitHub Releases, para quem não quer compilar (ação pública: pedir antes); (b) conferir a compilação do motor no Windows e no macOS (hoje só Linux está testado; o motor usa `__builtin_*` do GCC/Clang, então MSVC não serve); (c) testar o motor em uma interface UCI gráfica (Cute Chess), nunca feito; no Windows, um binário compilado no WSL talvez não abra direto numa interface do Windows (não verificado).
2. **Meta 5 (melhorias de força, uma por vez):** cada mudança só fica se ganhar nas partidas entre a versão nova e a anterior (`build_version.sh` + `play`). Faltam **SPRT** (parar quando houver evidência) e **estatística pentanomial** (respeita o pareamento das aberturas). Regravar `search_baseline.txt` com `--record` a cada mudança proposital da busca, **e reconstruir o app** (`engine/wasm/build.sh && python3 app/build.py`), porque o `test_wasm.mjs` compara com esse baseline. Começar pela **tabela de transposição**: além de força, ela acelera a análise do app e permitiria rotular em profundidade maior. A skill `scientific-coding` pode valer: pedir aval. Candidatos na lista em "Decisões de projeto". Consultar o advisor antes de começar.
3. **Só se o usuário pedir, melhorias do app:** exportar PGN, carregar FEN, dica de lance, testar em Firefox e Safari, publicar como página (GitHub Pages), medir a força real de cada nível.
