# Elo logístico e SPRT (fastchess e Fishtest)

Origem: pesquisador (modelo Haiku), 2026-12-20, sem conectores pagos. "Conferido" = recalculado por Claude com um script independente da nota; isso prova só a aritmética, não a fonte.

## Elo logístico
- E = 1/(1+10^(−D/400)) e D = −400·log10(1/E − 1). Fontes: [CPW Match Statistics](https://www.chessprogramming.org/Match_Statistics) e [Wikipedia, Elo rating system](https://en.wikipedia.org/wiki/Elo_rating_system).
- Vetores publicados (Wikipedia): +100 Elo ↔ 64% e +200 Elo ↔ 76%. Conferido: 99,95 e 200,24 (o texto arredonda a pontuação).
- Tabela do CPW (W/D/L em % → Elo publicado): 44,97/49,20/5,83 → 144; 21,77/73,17/5,07 → 59; 18,97/76,63/4,40 → 51. Recalculado pela fórmula: 143,65; 58,6; 51,0. A diferença de até 0,7 é arredondamento da tabela (origem **não verificada**).
- LOS = 0,5 + 0,5·erf((W−L)/√(2(W+L))) (CPW). Exemplo: W=60, L=40 → 0,9773.
- Erro de Elo, IC 95% = ±1,96·σ_D com σ_D = (400/ln10)·√(s(1−s)−d/4)/(s(1−s)·√N). Derivado pelo pesquisador pelo método delta, **não verificado em fonte primária**; para N=1000 e 300/400/300 dá ±16,7. Vale só para jogos independentes: com pares de cores trocadas o fastchess usa a estatística pentanomial e as barras diferem. **Não serve como vetor de teste.**

## SPRT
- Limites de Wald com α=β=0,05: ±ln 19 = ±2,94444 ([Van den Bergh, sprta.pdf](https://www.cantate.be/Fishtest/sprta.pdf)).
- O Fishtest usa GSPRT: LLR = L(θ̂1) − L(θ̂0), com a máxima verossimilhança restrita a cada hipótese ([GSPRT](https://www.cantate.be/Fishtest/GSPRT_approximation.pdf), [Fishtest Mathematics](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html)). Aproximação normal: LLR ≈ ½(φ1−φ0)(2φ̂−φ0−φ1)/V(φ̂), com V = (1/N)(−φ̂² + Σ aᵢ²·p̂ᵢ). Trinomial: a = (1, ½, 0). Pentanomial (pares com cores trocadas, N = pares): a = (1, ¾, ½, ¼, 0).
- nElo ([Normalized Elo](https://www.cantate.be/Fishtest/normalized_elo_practical.pdf)): t = (µ−½)/σ_pg; e_n = (800/ln10)·t; em livro balanceado **e_l = e_n·√(1−d)**. Tabela para e_n = 5, em e_l: d=0 → 5,00; 0,3 → 4,18; 0,5 → 3,54; 0,6 → 3,16; 0,7 → 2,74; 0,8 → 2,24; 0,9 → 1,58. Conferido e **confirmado no próprio PDF** (Claude, 2026-12-20).
- Duração esperada no pior caso (α=β=0,05): T = 1.046.535/(Δe_n)² jogos. Δe_n = 5 → 41.861; 3 → 116.282; 2 → 261.634. Conferido e **confirmado no PDF**, que também traz 1.046.535 (Δ=1), 65.408 (Δ=4) e 29.070 (Δ=6).
- Conta própria, **não publicada**: com `model=logistic` e 50% de empates, `[0,5]` ≈ 20.931 e `[0,3]` ≈ 58.141 jogos (usa e_n = e_l/√(1−d)).
- fastchess: `-sprt elo0= elo1= alpha= beta= model=normalized|logistic|bayesian`. O padrão é `normalized` (nElo); o Makefile do projeto usa `logistic` ([man.md](https://raw.githubusercontent.com/Disservin/fastchess/master/man.md)).
- Simulação pentanomial em [vdbergh/pentanomial](https://github.com/vdbergh/pentanomial): a unidade do "expected" não está clara (**não verificado**).

## Oráculos do próprio projeto (conferidos)
- `docs/elo.md`: −31 ±69 (nível 2000) e −28 ±73 (nível 2100), combinados por inverso da variância, dão 2017,6 ±50,1 (registrado: ≈ 2018 ±50).
- Log do fastchess, teste nulo de 200 partidas: 88 vitórias, 91 derrotas, 21 empates; Elo −5,21 ±42,88; nElo −5,88 ±48,15; pentanomial `[18, 9, 48, 8, 17]`. O LLR final registrado é −0,08. Conferir qual linha do log é a final antes de virar teste.

## Não verificado
- Um par W/D/L com LLR publicado em fonte primária (os exemplos do TalkChess não abriram).
- Limites LTC oficiais do Fishtest.
- Fator de conversão para BayesElo (0,734) e `draw_elo` 198: só em fórum.
- A fórmula exata de V no código do fastchess (o código não foi copiado: clean-room).
