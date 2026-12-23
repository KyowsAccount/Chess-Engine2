---
plugin: grill
version: 1.2.3
date: 2026-12-23
target: branch mapinguari-v2/fases-3-4-6 (comparada com origin/main)
style: Hard-Nosed Critique + Roadmap
addons: []
agents: [architecture, error-handling, security, testing]
---

# Grill: branch das fases 3, 4 e 6

Quatro revisores leram o código sem executá-lo. Depois cada achado sério foi conferido no arquivo, e os consertados foram executados. As linhas citadas são do commit `b2b38f5`. Os consertos estão em `757c41e`. O estilo foi escolhido por mim, já que o pedido foi para não perguntar, e o reconhecimento inicial do plugin foi pulado.

## Veredito

A rede no motor está bem feita: o carregador valida tudo antes de mudar o estado e o acumulador tem um dono só. O problema estava em quem deveria provar isso. O teste de mutação contava o erro de carregar uma DLL como "defeito detectado", o `verify.sh` parava no meio, nenhum teste passava pelo `EvalFile`, e o `datagen` terminava com sucesso mesmo que o disco enchesse. Esses quatro estão consertados. Continua sem CI: tudo depende de alguém lembrar de rodar os scripts.

## Três ações que sobram

1. Criar CI que rode `ctest` e os testes em Node a cada push. Precisa de push, então depende de autorização.
2. Pôr um teste do `datagen` no `ctest` (gerar, rotular e conferir algumas posições).
3. Rodar `scripts/sanitizers.sh` num Linux ou WSL. O MinGW daqui não tem os sanitizers (`cannot find -lubsan`).

## Falhas graves, com exemplo

| # | Nível | Onde | O que acontecia | Situação |
|---|---|---|---|---|
| 1 | [HIGH] | `engine/tests/mutacao_fuzz.py:50` | Sem `-static`, no Git Bash os binários mutantes morriam com `0xC0000139` (DLL errada) e o script imprimia "15 de 15 detectados" sem rodar nenhum. Não havia controle sem defeito. Achado ao conferir o conserto do item 2 | Consertado: controle + `-static`; 15/15 com a violação impressa |
| 2 | [HIGH] | `engine/tests/mutacao_fuzz.py:12`, `scripts/sanitizers.sh:13` | Faltava `nnue.cpp` na lista de fontes: os dois não ligavam | Consertado; o sanitizers não foi testado |
| 3 | [HIGH] | `scripts/verify.sh:29` | As 2 falhas de "Copiar PGN" abortavam o script (o Windows copia com `\r\n`), e `e2e_site.cjs` não estava nele | Consertado: `e2e.cjs` 91/91, `e2e_site.cjs` 31/31 |
| 4 | [HIGH] | `engine/src/eval.cpp:124` | Nenhum teste automático ia do `EvalFile` até a avaliação usada no jogo | Consertado: teste em `uci_robust.py`, 40/40 |
| 5 | [HIGH] | `engine/datagen/datagen.cpp:133` | `fwrite`, `fflush` e `fclose` ignorados: disco cheio terminava como "pronto", saída 0 | Consertado; a falha de disco em si não foi provocada |
| 6 | [HIGH] | `.github/` ausente | Não há CI | Aberto |

## Médias

| # | Onde | O que acontecia | Situação |
|---|---|---|---|
| 7 | `engine/datagen/datagen.cpp:403` | `5e3` nós virava 5, e `0` significava busca sem limite | Consertado |
| 8 | `engine/datagen/datagen.cpp:148` | Nome errado na entrada zerava a saída anterior | Consertado |
| 9 | `tools/medicoes/sprt_ideia.sh:16` | Retomar um SPRT aceitava outra rede no mesmo caminho (dois revisores) | Consertado: cópia da rede e sha256. Controle com rede fraca: perdeu 9 de 9, `EvalFile` só no lado novo |
| 10 | `tools/lichess/montar.mjs:41` | Sem `--juiz`, gravava zero armadilhas dizendo que o Stockfish as confirmou | Consertado |
| 11 | `tools/lichess/armadilhas.mjs:120` | Caminho errado só estourava no fim, perdendo a análise | Falha cedo agora; ainda não salva parcial nem tem tempo limite |
| 12 | `app/src/main.js:402` | No modo de explorar, rever um lance mostrava "Vez das..." da última posição | Consertado, com teste |
| 13 | `tools/nnue/portao.py:65` | O "portão" nunca saía com erro | Consertado: sai com 1 |
| 14 | `engine/datagen/datagen.cpp:378` | `explore` cortava partidas com lance não entendido sem contar | Consertado |
| 15 | `tools/lichess/montar.mjs:46` | Site e app mostravam porcentagens diferentes para a mesma armadilha | Consertado: 20 comparações iguais |
| 16 | `app/src/gente.js`, `docs/herois.js` | Dados publicados quase sem validação | `e2e_site.cjs` confere quebra-cabeças e armadilhas |
| 17 | `tools/nnue/gerar.sh:22` | Roda o `datagen` de dentro de `build/`, e no Windows isso trava o `cmake --build` | Aberto: o script está em execução |
| 18 | `engine/datagen/datagen.cpp` | Sem teste do `datagen` no `ctest` | Aberto |
| 19 | `app/src/main.js:530` | Promoção no modo de explorar sem teste | Aberto |

## Baixas

| Onde | O quê | Situação |
|---|---|---|
| `engine/src/nnue.cpp:82` | Arquivo de vários GB entrava na memória antes da recusa | Consertado |
| `.gitignore` | Não cobria `.exe`, `.mnue`, `.npz` | Consertado |
| `tools/medicoes/sprt_ideia.sh:48` | Caminho local num log versionado | Consertado |
| `docs/adr/0004...md`, `docs/reflexao/fase-3.md` | Caminho local em documento | Consertado |
| `docs/forca.html:187`, `docs/index.html:485` | "Stockfish só como adversário externo", mas o site o distribui em `docs/stockfish/` | Consertado |
| `tools/nnue/gerar.sh:14` | Erro de compilação vai para `/dev/null` | Aberto, junto com o 17 |
| `tools/nnue/train.py:201` | Só grava no fim e a rede não registra dados nem parâmetros | Aberto |
| `engine/src/uci.cpp:334` | `EvalFile` aceito não imprime qual rede ficou ativa | Aberto |
| `app/src/main.js:784` | `j.elo` entra no HTML sem `esc()` (anterior à branch) | Aberto |
| `engine/src/nnue.cpp:52` | Caminho sem AVX2 da rede sem teste | Aberto |

## O que está bom

- [GOOD] `engine/src/nnue.cpp:89`: confere cabeçalho, tamanho, soma e limites antes de atribuir qualquer coisa. Os limites impedem estouro de `int16` e `int32`.
- [GOOD] `engine/src/position.cpp:92`: o acumulador é atualizado nas mesmas funções que mexem nas peças, e `engine/tests/nnue_test.cpp` compara com uma referência separada.
- [GOOD] `tools/lichess/`: os dados publicados têm posições e contagens, sem nome nem id de jogador.
- [GOOD] `app/src/main.js:133` e `:485`: o HTML novo só recebe notação calculada pelo núcleo.

## Plano curto

O que rende mais por hora é o CI (item 6) e o teste do `datagen` (18): juntos cobrem a maior parte do que ainda pode quebrar sem aviso. Não vale reescrever nada.

| Ordem | Item | Impacto | Risco de mexer | Esforço |
|---|---|---|---|---|
| 1 | CI (6) | alto | baixo | meio dia |
| 2 | Teste do `datagen` (18) | alto | baixo | 2 h |
| 3 | `gerar.sh` (17 e o `/dev/null`) | médio | baixo | 15 min |
| 4 | Sanitizers no Linux | médio | nenhum | 30 min |
| 5 | Registro de dados e parâmetros no `train.py` | médio | baixo | 1 h |
| 6 | `info string` do `EvalFile` | baixo | baixo | 10 min |
| 7 | Parcial e tempo limite no `armadilhas.mjs` | baixo | baixo | 2 h |
| 8 | Promoção no `e2e_site.cjs` | baixo | nenhum | 30 min |
| 9 | `esc()` no `j.elo` | baixo | nenhum | 5 min |
| 10 | Rede sem AVX2 no teste | baixo | baixo | 1 h |

## Sinais de alerta

- Um verificador sem controle não prova nada. Antes de acreditar em "N de N detectados", ver o motor sem defeito passar.
- Os testes de navegador pulam em silêncio quando o Playwright falta. "Passou" pode querer dizer "não rodou".

## Confiança

- Alta nos itens consertados que foram executados. Não testados: a falha de disco (5), o sanitizers (2) e o `verify.sh` inteiro (os testes de app dele rodaram um a um; o script recompila `build/`, que estava em uso).
- Média nos abertos: saíram de leitura do código.

## Fixing Plan

### Fase 1: críticos
Nenhum achado `[CRITICAL]`.

### Fase 2: altos
- **CI** (item 6): adicionar um workflow do GitHub Actions com `cmake`, `ctest` e os testes `app/test/*.test.cjs`. Arquivo novo em `.github/workflows/`. Meio dia.

### Fase 3: médios
- **`gerar.sh`** (17): copiar `datagen` para a pasta de saída e rodar a cópia. `tools/nnue/gerar.sh`. 10 min.
- **Teste do `datagen`** (18): `add_test` que roda `play`, `sample`, `label` e `check` com poucos nós. `engine/CMakeLists.txt` e um script em `engine/tests/`. 2 h.
- **Parcial no `armadilhas.mjs`** (11): gravar a cada N posições e limitar a espera pelo motor. `tools/lichess/armadilhas.mjs`. 2 h.
- **Promoção** (19): um caso a mais em `app/test/e2e_site.cjs`. 30 min.

### Fase 4: baixos, quando mexer no arquivo
- `tools/nnue/gerar.sh`: deixar o erro do `cmake` aparecer.
- `tools/nnue/train.py`: gravar argumentos, cabeçalhos dos dados e perdas ao lado da rede.
- `engine/src/uci.cpp`: `info string` no sucesso do `EvalFile`.
- `app/src/main.js`: `esc()` em `j.elo`.
- `engine/tests/nnue_test.cpp`: compilar também sem AVX2.

### Dependências
- O conserto do `gerar.sh` espera a geração atual terminar.
- O CI depende de autorização para push.

### Esforço total
Cerca de um dia: meio de CI, o resto somado.
