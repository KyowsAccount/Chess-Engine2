---
plugin: grill
version: 1.2.3
date: 2026-12-20
target: C:\Users\Gamer\Downloads\Chess-Engine2-main (escopo restrito da Fase 5)
style: Crítica dura + roadmap (e texto em estilo de artigo, ver docs/artigo-matematica-e-arquitetura.md)
addons: Auditoria de suposições
agents: recon, architecture, testing (security, error-handling e edge-cases não foram rodados, de propósito)
---

# Relatório do grill:roast: Fase 5 do Mapinguari

**Escopo.** `docs/arquitetura.md` e os ADRs 0001 a 0004 (rascunho), `docs/matematica.md`, `tools/matematica/`, `engine/tests/fuzz.cpp` e `docs/regressao.md`, confrontados com `engine/src`. Os dois revisores só leram e rodaram cópias fora do repositório. Os fatos que mudaram documentos foram conferidos por mim no código antes de eu aplicar a correção; o que ainda não foi conferido está marcado.

**Legenda de estado:** **corrigido** (feito e verificado nesta sessão), **parcial**, **aberto**.

## Veredito
O rascunho não quebra nada hoje (não muda código do motor), mas tinha **três erros de raciocínio nos ADRs, números de custo otimistas e testes mais fracos do que eu afirmei**. O maior risco não era técnico, era de confiança: eu havia apresentado "10 de 10 mutantes" e "7 de 7 defeitos" com amostras escolhidas por mim. Com mutantes escolhidos por um revisor adversarial, 10 de 27 sobreviviam nas fórmulas e 4 de 6 passavam pelo fuzzer. Hoje: 20 de 20 nas fórmulas e 11 de 11 no fuzzer, com os mesmos mutantes do revisor dentro da lista.

## Três ações mais importantes
1. **Um oráculo de regras independente do gerador de lances.** O fuzzer só prova consistência interna. O revisor rodou um perft diferencial contra o Stockfish 19 (947 FENs, profundidade 4, 0 divergências) uma vez, mas isso ainda não é um alvo reproduzível (`make perft-diff`). Sem ele, a legalidade só tem 6 posições do CPW como juiz externo.
2. **Resolver o F21 (en passant na chave Zobrist) antes de gerar qualquer dado de treino**, porque muda o texto do FEN, a deduplicação e o `bench`.
3. **Validar ou remover `llr_pentanomial`.** A fórmula só confere no teste nulo; a ±270 Elo diverge ≈ 3× do fastchess, e a causa não está esclarecida.

## Confiança
- **Alta:** os ADRs 0001 e 0002 reescritos (cada afirmação foi conferida no código: dois pares `do_move`/`undo_move` na busca, entrada de tabela não atômica, ausência de lance nulo); o custo do SPRT (a fórmula bate com a tabela do Van den Bergh); os 20 e os 11 mutantes.
- **Média:** a escolha da opção C do ADR 0001 (`DirtyPieces`) é uma proposta do revisor, não testada; a estimativa de 440 posições/s por núcleo no ADR 0004 é de guardanapo.
- **Baixa:** qualquer afirmação sobre a GT 1030, sobre Lazy SMP sob estresse e sobre outros compiladores (tudo foi medido num PC e com o g++ MinGW).

## Achados

### Arquitetura (agente `architecture`; conferidos por mim)
| Sev. | Achado | Evidência | Estado |
|---|---|---|---|
| HIGH | ADR 0002 justificava a extração da tabela pelo Lazy SMP, mas a global já é compartilhada; o que bloqueia é a entrada de 16 bytes sem atomics | `search.cpp:55-77` (`probe` copia a struct; `store` grava campo a campo) | **corrigido** (ADR reescrito em 3 etapas) |
| HIGH | ADR 0001: a mitigação (fuzzing do acumulador) não enxerga o `Searcher`, onde mora o risco | só 2 pares `do_move`/`undo_move` na busca (`search.cpp:222/224` e `282/292`) | **corrigido** (`make`/`unmake` único, `EVAL_VERIFY`, opção C) |
| HIGH | Validador de rótulos não pega sinal trocado de perspectiva | `eval.cpp:127` devolve a nota de quem joga | **corrigido no ADR** (teste de espelho e de correlação); **teste não implementado** |
| HIGH | ADR 0004 dizia que o formato serve às três opções, mas os dados do Lichess não têm resultado | `docs/research/fase-5/lichess-dados.md` | **corrigido** (variante com `?`, λ = 1) |
| HIGH | Faltava o ADR do arquivo de pesos da rede | grep nos ADRs | **corrigido** (ADR 0005, aberto) |
| MEDIUM | Regra de dependências errada: não existe `movegen ← eval` | `eval.cpp` inclui só `eval.h` e `eval_params.h` | **corrigido** |
| MEDIUM | Opção A duplicaria a decodificação de roque, en passant e promoção fora da `Position` | `position.cpp:225-244` | **corrigido** (opção C) |
| MEDIUM | `VALUE_MATE` e `MAX_PLY` em `search.h` forçariam `eval → search` | `search.h:18-20` | **aberto** (mover para `types.h`) |
| MEDIUM | Estado global além da `g_tt`, e `init_bitboards()` que, esquecida, zera todas as chaves sem erro | `bitboard.h`, `uci.cpp` | **corrigido no texto**; sem teste |
| MEDIUM | Duplicata e FEN canônico indefinidos; F21 deixa a mesma posição com duas chaves | `position.cpp:244`, relatório de 17/12 F21 | **corrigido no ADR 0003**; F21 **aberto** |
| MEDIUM | Contaminação de rótulo: a busca puxa para 0 perto dos 100 meios-lances, não só em 100 | `search.cpp:249` | **corrigido no ADR** (margem a medir) |
| MEDIUM | Lazy SMP é o último item da Fase 2, mas o ADR o usava como motivo para extrair antes | `docs/reflexao/fase-2.md` | **corrigido** (etapas a, b e c) |
| LOW | `main.cpp` inclui `eval.h` sem usar; módulos `perft`, tempo e `bench` faltavam no quadro; `wasm_api.cpp` tem cópia do perft | `main.cpp:4`, `wasm_api.cpp:43-56` | quadro **corrigido**; resto **aberto** |
| GOOD | Sem ciclos de `#include`; a ordem de migração respeita a Fase 2; `bench` reproduzido hoje (7.620.255); `StateInfo` por parâmetro de saída é o padrão certo | — | — |

### Testes e fuzzer (agente `testing`; os itens marcados foram conferidos por mim)
| Sev. | Achado | Evidência | Estado |
|---|---|---|---|
| HIGH | Duração do SPRT subestimada (50% de empates; os logs têm 5 a 11%) | `T = 1.046.535·(1−d)/Δ²`; com a variância dos pares: 33 a 46 mil para `[0,5]` | **corrigido** (docs e `duracao_sprt_pentanomial`) |
| HIGH | O fuzzer não tinha oráculo de regras: halfmove, número do lance, promoção e roque por casa atacada passavam | 4 de 6 mutantes sobreviviam | **corrigido** (pós-condições; 11 de 11) |
| HIGH | Circularidade do fuzzer: `busca_curta` e a checagem de xeque usam o mesmo `generate_legal` e `attackers_to` do motor | `fuzz.cpp` | **corrigido**: pós-condições independentes e `mingw32-make perft-diff` (juiz externo, Stockfish 19): 290 posições a profundidade 4, 0 divergências; detecta o roque ilegal (12) e a promoção errada (47) reintroduzidos |
| HIGH | O teste de 300 ms media o shell (183 a 980 ms só para subir o processo) | 46 falhas em 120 execuções, nos dois binários | **corrigido** (movido para `uci_robust.py`); estabilidade depois da correção: ver abaixo |
| MEDIUM | 9 mutantes das fórmulas sobreviviam (α e β trocados, sem fator 2, sem `abs`, expoente ignorado, LLR ignora `elo0`, guardas de zero) | `mutacao.py` | **corrigido** (20 de 20) |
| MEDIUM | LLR validado num ponto só; nos outros dois do log diverge ≈ 3× | `docs/matematica.md` §3 | **corrigido**: o GSPRT exato (`llr_pentanomial_exato`) reproduz os 3 pontos do fastchess; a aproximação normal fica documentada como válida só perto do nulo |
| MEDIUM | Valores esperados circulares ou por definição rotulados como "externos" | `test_matematica.py` | **corrigido** (classificação no doc) |
| MEDIUM | O contador de 10 milhões mede jogadas: 64% das posições têm ≤ 10 peças, só ~45 undos de en passant em 10M, buscas sem histórico a profundidade 2 | medido pelo revisor em 2M posições | **aberto** (contadores de cobertura) |
| MEDIUM | Um trap do UBSan encerra o processo sem imprimir a violação | `printf` com buffer em pipe | **corrigido** (`setvbuf` sem buffer, banner, soma de verificação) |
| MEDIUM | `INT_MAX` em halfmove/fullmove, BOM antes de `uci` e a camada `uci.cpp` ficam fora do fuzz | F24 reproduzido | BOM (F24) **corrigido**; `INT_MAX` e a camada UCI **abertos** |
| MEDIUM | Sem ASan e TSan; se o teste de flags do CMake falhar, o fuzz roda sem UBSan e sem aviso | `CMakeLists.txt` | banner **corrigido**; ASan/TSan **abertos** (só em Linux) |
| MEDIUM | `docs/regressao.md` com lacunas (F13, F2, F4, F21 a F27, "falhava antes") | `uci_robust.py` | **corrigido** |
| LOW | NDEBUG é irrelevante (não há `assert` em `engine/src`); `matematica` some do ctest se o arquivo mudar de lugar; a segunda defesa do F1 (`MoveList::add` com limite) não existe | `movegen.h:13` | **aberto** |
| GOOD | Os oráculos de pares reproduzem os 6 valores do fastchess; Knuth-Moore, a tabela de Van den Bergh e os 24 bits de Gillogly são externos de verdade; corrupção de uma casa fora dos bitboards é pega por `estrutura_ok` | — | — |

## Auditoria de suposições
| # | Suposição | Veredito | Validação rápida |
|---|---|---|---|
| 1 | "`bench` fica em 7.620.255 depois das extrações" | Vale hoje; será falsa ao fim da Fase 2 (F9, F16 e F21 mudam a saída) | Exigir o `bench` do último commit da Fase 2 |
| 2 | "Duas buscas com `tt_clear` dão os mesmos nós" | **Verdadeiro, conferido** (3.269.415, depois 75.866 sem limpar, depois 3.269.415) | Pôr no ctest |
| 3 | "Um acumulador por thread basta" | Falsa: é uma pilha por ply e por thread, também em `quiescence_score` | `EVAL_VERIFY` com `bench` nos dois modos |
| 4 | "Lazy SMP com uma tabela compartilhada" | Falsa sem atomics | Estresse de 4 threads; espera-se divergência hoje |
| 5 | "O formato serve às três opções de rótulo" | Falsa para o Lichess (sem resultado) | Ler as primeiras linhas em fluxo |
| 6 | "Rejeitar `halfmove ≥ 100` basta" | Fraca: a busca puxa para 0 antes | Medir `|nota|` por faixa de contador em 100 mil linhas |
| 7 | "A aproximação normal do LLR basta perto do nulo" | 1 ponto a favor, 2 contra a ±270 Elo | Regredir 100+ pontos com `-ratinginterval 1` |
| 8 | "10 milhões de posições cobrem o espaço" | Parcial: 64% com ≤ 10 peças | Contadores de cobertura; usar o livro UHO como `INICIOS` |
| 9 | "A semente fixa torna a rodada reprodutível" | Conferido no g++ MinGW; **não** em outro compilador ou sistema | Soma de verificação agora impressa e fixada no ctest; comparar no Linux |
| 10 | "UBSan trap faz o papel do ASan" | Refutada para memória e corrida | CI em Linux com ASan e TSan |
| 11 | "Chave incremental igual ao recálculo implica chave correta" | Refutada pelo F21 | Teste metamórfico de transposição |
| 12 | "A coluna 'falhava antes' é verdadeira" | Só o F10 foi medido | Compilar os commits anteriores fora do repositório |
| 13 | "O treino não roda neste PC" | Não verificado nos dois sentidos | `torch.cuda.get_arch_list()` |
| 14 | "A rede `(768→N)×2→1` é rápida o bastante" | Não medida | Micro-benchmark de inferência |

## Roadmap (impacto, risco, esforço)
**Ganhos rápidos (menos de 1 dia):** [feitos nesta sessão] testes que matam os 9 mutantes; teste de 300 ms movido; `setvbuf`, banner e soma de verificação; correção de `matematica.md`, `regressao.md`, `arquitetura.md` e dos ADRs.
**Falta (por prioridade):**
1. `make perft-diff` contra o Stockfish 19, fora do ctest, que pula se não houver o binário. Alto, baixo, ~4 h.
2. Validar `llr_pentanomial` contra o fastchess ou removê-la. Médio, médio, 1 dia.
3. Resolver o F21 (e decidir o formato do F16) com teste metamórfico de transposição, vermelho primeiro; regrava `search_baseline.txt`. Alto, médio, 1 dia.
4. Testes do ADR 0003 (espelho de cores, correlação por arquivo) junto com o `datagen`. Alto, baixo.
5. Contadores de cobertura no fuzz, `INICIOS` do livro UHO, undo de en passant mais frequente, busca com histórico. Médio, baixo, 3 h.
6. Fuzz do UCI por subprocesso (`INT_MAX`, `-1`, `2^63`, BOM, linha de 1 MB). Alto, baixo, 1 dia.
7. Testar os outros 4 campos do F13 e `movestogo -5`. Médio, baixo, 1 h.
8. CI no GitHub com ASan, UBSan e TSan. **Exige o seu aval** (cria `.github/`). Alto, baixo, 4 h.
9. Compilar os commits anteriores a cada conserto e medir "falhava antes". Médio, baixo, 2 h.
10. ADR 0002, etapa (a): mover a tabela para `tt.h`. Baixo, baixo, 2 h, com `bench` idêntico.
11. Mover `VALUE_*` e `MAX_PLY` para `types.h`. Baixo, baixo.
12. ADR 0005: contrato do arquivo de pesos e verificador bit a bit. Alto, médio.
13. Esqueleto do `datagen` para medir posições por segundo e taxa de rejeição; micro-benchmark da inferência. Médio, baixo.
14. `Searcher::make`/`unmake` (depois que a Fase 2 estabilizar as linhas 218 a 292). Médio, médio.
15. Biblioteca `engine_core` para unificar as três listas de fontes. Baixo, baixo.

**Sinais de alerta:** teste vermelho intermitente no ctest; número em documento sem teste de valor absoluto; "0 violações" sem relatório de cobertura; coluna "falhava antes" copiada em vez de medida; tolerância de teste próxima da diferença real; tudo medido num PC e num compilador só; `bench` mudando em commit de extração.

## Fixing Plan
Nenhum achado CRITICAL. Cada item abaixo remete a uma linha das tabelas acima.

### Fase 1: críticos
Nenhum.

### Fase 2: HIGH (esta semana)
- **Perft diferencial** (HIGH: oráculo de regras e circularidade). *Fix:* `make perft-diff`, 1.000 FENs de partidas aleatórias, profundidade 4, comparando os números por lance com o Stockfish 19. *Esforço:* ~4 h. *Arquivos:* `Makefile`, novo `engine/tests/perft_diff.py`.
- **Testes do ADR 0003** (HIGH: perspectiva). *Fix:* escrever com o `datagen`. *Arquivos:* futuro `engine/tests/`.
- **Estado já corrigido:** ADR 0001, 0002, 0004 e 0005; custo do SPRT; pós-condições do fuzzer; teste de 300 ms (medição de estabilidade a seguir).

### Fase 3: MEDIUM
- **LLR** (validar ou remover). *Arquivos:* `tools/matematica/matematica.py`, `docs/matematica.md`.
- **F21 e F16** (decisão de projeto; mudam o `bench`). *Arquivos:* `engine/src/position.cpp`, `engine/src/search.cpp`, `engine/tests/search_baseline.txt`.
- **Cobertura do fuzz e fuzz do UCI.** *Arquivos:* `engine/tests/fuzz.cpp`, novo `engine/tests/fuzz_uci.py`.
- **F13 em 4 campos e `movestogo`.** *Arquivo:* `engine/tests/uci_robust.py`.
- **ASan e TSan por CI** (precisa de aval). *Arquivo:* novo `.github/workflows/`.
- **`VALUE_*` para `types.h`.** *Arquivos:* `engine/src/types.h`, `engine/src/search.h`.

### Fase 4: LOW, por arquivo
- `engine/src/movegen.h`: limite em `MoveList::add`.
- `engine/src/main.cpp`: `#include "eval.h"` sem uso.
- `engine/wasm/wasm_api.cpp`: cópia do perft.
- `engine/CMakeLists.txt`: aviso quando o teste de flags do UBSan falha; o registro do teste `matematica` não pode sumir em silêncio.

### Dependências
- A extração da tabela (etapas b e c) e o `make`/`unmake` dependem de a Fase 2 estabilizar `search.cpp`.
- O `datagen` depende do F21 e do ADR 0005.
- O F21 depende de o F7 já estar corrigido (para a regravação do baseline não passar em branco).

### Esforço estimado
Fase 2: ~1 dia. Fase 3: ~4 a 5 dias. Fase 4: oportunista. **Total:** ~1 semana, sem contar o `datagen` e a rede.

## Atualização no mesmo dia (depois do relatório)
- **LLR:** resolvido. O GSPRT exato reproduz os três pontos do fastchess (−0,081, +2,954 e −2,957). A aproximação normal só vale perto do nulo.
- **Juiz externo dos lances:** `mingw32-make perft-diff` compara o perft por lance com o Stockfish 19 em posições de partidas aleatórias: 290 posições, profundidade 4, 0 divergências. Provado capaz: detecta roque por casa atacada (12 divergências) e promoção errada (47).
- **F24:** corrigido com teste vermelho primeiro (`bom_antes_de_uci`).
- **F21:** revisado e prototipado fora do repositório: `bench` 7.620.255 → 7.497.125 (−1,6%), perft idêntico. Não aplicado; entra na Fase 2 com SPRT, antes do `datagen`.
- **ASan:** indisponível neste Windows (o MinGW não tem `libasan`; sem clang nem WSL). Script `scripts/sanitizers.sh` para um PC Linux, **não testado**.
- **WebAssembly:** `wasm_api.cpp` passa na checagem de sintaxe do g++ com os cabeçalhos atuais; o build real (clang e `wasm-ld`) **não foi feito**.
