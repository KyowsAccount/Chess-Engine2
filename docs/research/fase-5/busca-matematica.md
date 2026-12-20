# Matemática da busca em árvore

Origem: pesquisador (modelo Haiku), 2026-12-20, sem conectores pagos. **[verificado]** = número lido na página citada; **[não verificado]** = fonte secundária, fórum ou trecho. "Conferido" = recalculado por Claude.

## Fator de ramificação e alfa-beta
- Em xadrez o fator médio é ~35 a 38 lances por posição. EBF da iteração N = nós(N)/nós(N−1). [verificado] ([CPW Branching Factor](https://www.chessprogramming.org/Branching_Factor)).
- Alfa-beta com boa ordenação: EBF ≈ √b. Motores modernos, com transposições, lance nulo e LMR, ficam abaixo de 3, perto de 2. Efeito par/ímpar: o EBF é menor em profundidade par. [verificado] (mesma página).
- Árvore mínima de Knuth e Moore (1975): b^⌈d/2⌉ + b^⌊d/2⌋ − 1 folhas. Para b = 40: d4 = 3.199 e d8 = 5.119.999, contra 40⁴ = 2.560.000 e 40⁸ do minimax. [verificado] ([CPW Alpha-Beta](https://www.chessprogramming.org/Alpha-Beta)); conferido.

## Perft (CPW Perft Results) [verificado]
- Posição inicial, d1 a d8: 20; 400; 8.902; 197.281; 4.865.609; 119.060.324; 3.195.901.860; 84.998.978.956.
- Kiwipete, d1 a d6: 48; 2.039; 97.862; 4.085.603; 193.690.690; 8.031.647.685.
- Posição 3, d1 a d8: 14; 191; 2.812; 43.238; 674.624; 11.030.083; 178.633.661; 3.009.794.393.
- Posição 4, d1 a d6: 6; 264; 9.467; 422.333; 15.833.292; 706.045.033.
- Posição 5, d1 a d5: 44; 1.486; 62.379; 2.103.487; 89.941.194.
- Posição 6, d1 a d6: 46; 2.079; 89.890; 3.894.594; 164.075.551; 6.923.051.137.
- Razões: inicial d6/d5 = 24,47 e d8/d7 = 26,60; Kiwipete d6/d5 = 41,47 (conferido). Não é 35^d porque o número de lances legais depende do material e da posição.
- Cuidado da própria página: a posição 5 já pegou bugs, e há discussão sobre um valor da posição 2. Use como alvo, e confira com um segundo gerador se houver dúvida.

## Elo por profundidade e por tempo
Não há número publicado confiável para "Elo por ply" em motores atuais. Faixa honesta: 40 a 100 Elo por dobra de tempo, com retorno decrescente (fórum TalkChess, Laskos). Heinz: ~200 Elo por ply no Belle, com ganho por iteração caindo de ~169 para ~84 entre 6 e 12 plies no Fritz 6 ([Heinz](https://people.csail.mit.edu/heinz/dt/node49.html), trecho de busca). Tudo **[não verificado]**; serve só como ordem de grandeza. Não achei estudo do Fishtest com nós por lance.

## Material
- Padrão 1, 3, 3, 5, 9. [verificado] ([CPW Material](https://www.chessprogramming.org/Material)). O CPW diz que o par de bispos pode valer até meio peão.
- Kaufman: as versões divergem (1999: bispo ≈ 3,3 e par +0,3; 2011: bispo e cavalo 3,5, dama 10, par +0,5). **[não verificado]**: não li fonte primária; não use um conjunto como verdade.
- Valores do Stockfish (peão 208, cavalo 781 etc.) só em espelho de terceiro, versão desconhecida: **[não verificado]**.

## Tabela de transposição
- Entradas = MB × 2²⁰ ÷ bytes por entrada. Exemplo: 64 MB com entradas de 16 bytes → 4.194.304 entradas. [conta própria]
- Colisão de chave completa de 64 bits: P ≈ n²/(2·2⁶⁴). Para n = 4.194.304, P ≈ 4,8×10⁻⁷ (conferido). A tabela do CPW (James Gillogly, WCCC de 1989) dá 39 bits para 10⁵ posições e P = 0,01 e 46 para 10⁶, e a conta n²/(2·2ᵏ) confere. [verificado; conferido por Claude na página]
- Falso acerto por sonda com índice de b bits e verificação de c bits ≈ m·2^−(b+c) (m entradas comparadas): fórmula derivada pelo pesquisador, fora do CPW.

## Lacunas
O livro de Heinz (2000), a fórmula exata de Fischer e Kannan para vitória × vantagem em peões (estava numa imagem) e os valores oficiais do Stockfish.
