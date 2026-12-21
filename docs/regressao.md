# Regressão: o teste de cada bug corrigido

A Fase 5 pede "um teste de regressão para todo bug corrigido". Esta tabela liga cada achado do `engine/grill-report-2026-12-17.md` ao teste que o guarda. **"Falhava antes" só foi medido para o F10** (o teste falha no binário `66cbe2f`, com 3.528 ms numa rodada e 7.442 ms em outra: o número varia cerca de 2×). O binário `66cbe2f` já contém as correções de F1 a F15, então as demais linhas não se reproduzem com ele; a coluna vem do HANDOFF da Fase 0. Para confirmá-las é preciso compilar os commits anteriores a cada conserto, fora do repositório.

| Achado | Teste | Falhava antes? |
|---|---|---|
| F1: FEN com mais de 256 lances legais corrompia a pilha | `uci_robust.py`: `fen_com_excesso_de_pecas`; e `fuzz.cpp`: `CONHECIDAS` (as duas FENs do achado, que têm de ser recusadas) | HANDOFF: sim |
| F2: `go` sem limite válido nunca respondia `bestmove` | `go_com_argumento_ruim`, `go_nodes`, `go_mate`, `go_searchmoves` | HANDOFF: sim |
| F3: `setoption Hash` realocava a tabela sem parar a busca | `setoption_hash_durante_busca` | **não**: já passava antes. **Lacuna conhecida:** só o TSan, que roda em Linux, prova o conserto |
| F4: `position` inválido deixava a posição antiga; lance em maiúsculas | `position_invalido`, `position_com_lance_em_maiusculas` | HANDOFF: sim |
| F5: mate, afogamento, 50 lances e mate vindo da tabela | `regra_mate_no_lance_100`, `regra_peao_zera_o_relogio`, `regra_afogamento_nao_e_mate`, `regra_mate_vindo_da_tt` | o código já estava certo; os testes cobrem |
| F7: scripts de teste que passavam em branco | `perft.sh` e `search_baseline.sh` agora falham em branco; `.gitattributes` | **não registrado**: o HANDOFF diz que foi corrigido, não que o vermelho foi visto |
| F10: o relógio estourava na profundidade 1 | `movetime_curto_nao_estoura_com_muitas_damas` (7.442 ms antes, 20 ms depois) e a guarda `limite_minusculo_devolve_lance_legal` | o primeiro **sim, medido**; a guarda passa antes e depois |
| F11: `go perft` sem limite derrubava o processo | `perft_com_limite` | HANDOFF: sim |
| F12: byte nulo na FEN criava peça fantasma | `fen_com_byte_nulo`; e `fuzz.cpp` (peça inválida) | HANDOFF: sim; o fuzzer pega o defeito reintroduzido (`mutacao_fuzz.py`) |
| F13: overflow no cálculo de tempo | `go_movetime_enorme_nao_estoura` | HANDOFF: sim. **Lacuna:** só `movetime` é coberto; o conserto mexeu em 5 campos (`wtime`, `btime`, `winc`, `binc`, `movetime`). Medido hoje: valores enormes nesses campos e em `movestogo` não estouram; `movestogo -5` dá profundidade 1 em 15 ms e **não tem teste** |
| F15: `setoption` trocava valor inválido pelo mínimo | `setoption_invalido` | HANDOFF: sim |
| F24: BOM UTF-8 antes de `uci` impedia o `uciok` | `bom_antes_de_uci` em `uci_robust.py` | **sim, medido** (vermelho antes do conserto, verde depois) |
| F19 (parcial): o teste de 300 ms media o shell, não o motor | `relogio_de_300_ms_responde_rapido` em `uci_robust.py` (a verificação de parede saiu do `uci_tactics.sh`) | a verificação antiga falhava em 46 de 120 execuções, nos dois binários |

**Abertos, sem teste de regressão** (conferidos nesta sessão quando marcado):
- **F6, F8** (parcial: só o `uci_robust` tem limite de tempo; não há CI nem sanitizers fora do alvo `fuzz`), **F14, F17, F18, F20.** (F9 e F16 foram **corrigidos em `a83c2d5`**, com os testes `regra_*` do `uci_robust.py`.)
- **F21** (en passant na chave Zobrist após todo avanço duplo): **CORRIGIDO em `b6cdffe` (2026-12-21)**; o histórico da investigação segue abaixo. Protótipo numa cópia, duas linhas em `position.cpp` (`ep_` só quando um peão adversário pode capturar, no `do_move` e no `set_fen`): o FEN fica `-` em vez de `e3` quando não há captura, o perft é idêntico (4.865.609) e o `bench` vai de 7.620.255 para **7.497.125 (−1,6%)**. **Aplicado em `b6cdffe`:** `bench` 7.616.616 → 7.493.922, regra de en passant do fuzzer reescrita de forma independente, 3 testes `regra_ep_*` no `uci_robust.py`, `perft-diff` 290/0. Sem SPRT próprio (ver `docs/elo.md`).
- **F24** (BOM UTF-8 antes de `uci`): **corrigido** (ver tabela). Ainda aberto: `halfmove` e `fullmove` em INT_MAX disparam trap de overflow em `do_move` (reproduzido).
- **F22** (`bestmove` espúrio no `ucinewgame` durante `go infinite`): inconclusivo, a sonda do revisor não distingue. **F23, F25, F26, F27:** não conferidos.

**Defeitos de regras que o fuzzer só pega desde esta revisão** (`engine/tests/mutacao_fuzz.py`, 11 de 11 detectados): halfmove que não zera em lance de peão, undo que não devolve o número do lance completo, promoção a cavalo que vira dama e roque por casa atacada. Antes, o fuzzer só provava consistência interna e deixava os quatro passarem.
