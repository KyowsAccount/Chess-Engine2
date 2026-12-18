# Viridithas

Commit estudado: `976673b05b5c` · Licença: AGPL-3.0-only (citação [0]) · Força: não verificado para este commit (busca web trouxe listas CCRL 40/15 só de versões posteriores, sem confirmação no site oficial) · Avaliação: NNUE própria (rede grande) + busca em Rust com Lazy SMP.

## Vantagens a incorporar

Citações de código e de dados estão na lista abaixo da tabela, numeradas.

| Área | Ideia | Onde no código | Elo medido | Nível | No Mapinguari? | Custo |
|---|---|---|---|---|---|---|
| Poda | Reverse futility (beta pruning), margem cresce com a profundidade | [1] | +9 (sem margem) [97ae82676d], mensagem do commit | A | não | P |
| Poda | Null move com verificação, R = 4 + depth/3 | [2] | sem medição | D | não | M |
| Redução | Tabela LMR log-log (base + ln·ln / divisão) | [3] | sem medição | D | não | M |
| Redução | Ajuste do LMR pelo histórico do lance | [4] | sem medição | D | não | M |
| Poda | ProbCut adaptativo (QS antes da busca reduzida) | [5] | sem medição (commit a56237f, "add probcut from drofa") | D | não | M |
| Extensão | Singular com duplas extensões | [6] | sem medição (commit 7d29047) | D | não | M |
| Correção | Histórico de correção soma no avaliador | [7] | sem medição | D | não | M |
| TT | Clusters de 3 entradas; troca por idade ao quadrado | [8] | +24.6 [3e7a7f6658], combinado com "não reduzir Q-promoções" | A (combinado) | parcial (entrada única, search.cpp:55-63) | M |
| Ordenação | Estágios do seletor: TT, capturas boas, killer, quietos | [9] | sem medição | D | parcial (MVV-LVA + TT, search.cpp:175-177; sem killers) | M |
| Paralelismo | Lazy SMP com votação ponderada pelo score e profundidade | [10] | sem medição (cda3a0a, b640668 trazem só bench) | D | não | M |
| Tempo | Janela ótima 73% e dura 46% do tempo do lance | [11] | sem medição | D | parcial (check_abort em search.cpp:159; alocação não lida) | M |
| NNUE | Ativação ReLU quadrada no lugar da linear | [12] | +35.8 ±11.6 vs viri44; TC não indicado no trecho | C | não (HCE) | G |
| Dados | Filtrar posições com ruído na geração | [13] | ~20 junto com "more data" (texto do autor, sem margem) | C | não | M |
| Dados | Datagen: 8 lances aleatórios na raiz, 25 000 nós por lance | [14] | sem medição | D | não | P |

Filtro padrão da geração de dados: remove lances táticos e xeque, com mínimo de 16 lances (citações [15] e [16]). O ganho de Elo desse filtro não está separado do restante.

Citações (formato `{caminho:linha | texto}`):

- [0] {Cargo.toml:6 | license = "AGPL-3.0-only"}
- [1] {src/search.rs:1109 | && eval - rfp_margin(&t.board, &t.info, depth, improving, correction) >= beta}
- [2] {src/search.rs:1124 | && !t.nmp_banned_for(t.board.turn())}
- [3] {src/search.rs:2185 | out.lm_reduction_table[depth][played] = (base + ld * lp / division) as i32;}
- [4] {src/search.rs:1417 | lmr_reduction -= stat_score * 1024 / t.info.conf.history_lmr_divisor;}
- [5] {src/search.rs:1238 | let ada_depth = (depth_base - (qs_value - pc_beta) / t.info.conf.probcut_ada_div)}
- [6] {src/search.rs:1346 | sext = 2 + i32::from(is_quiet && value < r_beta - t.info.conf.text_margin);}
- [7] {src/history.rs:234 | pub fn correction(&self) -> i32}
- [8] {src/transpositiontable.rs:354 | depth + insert_flag_bonus + (age_differential * age_differential) / 4 + i32::from(pv);}
- [9] {src/movepicker.rs:27 | pub enum Stage}
- [10] {src/search.rs:1952 | // Thread voting: each thread votes for its best move,}
- [11] {src/timemgmt.rs:25 | pub const OPTIMAL_WINDOW_FRAC: u32 = 73;}
- [12] {notes/networkhistory.txt:145 | 35.8 +/- 11.6, LOS: 100.0 %, DrawRatio: 44.2 %}
- [13] {notes/networkhistory.txt:19 | first improvement on viri1, ~20 Elo.}
- [14] {src/datagen.rs:55 | const RANDOM_MOVES_ROOT: usize = 8;}
- [15] {src/datagen/dataformat.rs:50 | filter_tactical: true,}
- [16] {src/datagen/dataformat.rs:46 | min_ply: 16,}

## Desvantagens a evitar

- Datagen com bug custou caro: viri37 deu {notes/networkhistory.txt:101 | -58.1 +/- 15.4, LOS: 0.0 %, DrawRatio: 34.2 %} contra viri36. O próprio autor diz que o gerador não excluía lances ruidosos.
- Rede sem ganho: {notes/networkhistory.txt:166 | -504.03 +- 252.80 (95%)} (viri54, skip connection tipo PSQT).
- Mais épocas nem sempre ajudam: {notes/networkhistory.txt:30 | -41.6 +/- 7.5 Elo, LOS: 0.0 %} (viri15, 120 épocas).

## Licença e reuso

AGPL-3.0: não copiar código para o Mapinguari (MIT). Só reimplementar as ideias com código próprio. Licença dos pesos da rede: não verificada.

## Não verificado

- Força de Viridithas no commit estudado (CCRL 40/15 ou lista oficial): não confirmada.
- Elo de busca (NMP, LMR, probcut, singular, correção, ordenação, paralelismo, tempo): sem medição no repositório além das mensagens citadas. Nada estimado por analogia.
- Nenhum build nem teste: Rust não instalado e instalação não autorizada. Sem bench nem partidas.
- Números de `networkhistory.txt` usam TCs e versões diferentes (fixed-nodes, 8+0.08s, STC, LTC); não reproduzidos.
- "~10 elo" do weather-factory (README) é afirmação do autor, sem margem.
## Veja também
[berserk](berserk.md) e [obsidian](obsidian.md) (histórico de correção e buckets de TT), [caissa](caissa.md) (alvo do treino e tabela de transposição), [stockfish](stockfish.md), [síntese](sintese.md).
