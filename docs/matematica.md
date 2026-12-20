# Matemática do Mapinguari

Cada fórmula abaixo tem a fonte, o teste que a cobre e o que **não** está verificado. Os testes estão em `tools/matematica/test_matematica.py` (49 testes, só biblioteca padrão) e rodam em `mingw32-make test` (teste nº 8 do ctest) ou direto com `py tools/matematica/test_matematica.py`.

**Como ler os valores esperados.** Nem todo teste tem um valor externo, e este documento diz qual é qual: **externo** (publicado ou impresso por outra ferramenta: Wikipedia, Chess Programming Wiki, Van den Bergh, fastchess); **definição** (segue direto da fórmula, só guarda contra mudança acidental); **propriedade** (simetria, extremos, razões); **espelho** (reimplementação de um trecho do motor, sem executá-lo). Os oráculos externos foram conferidos na própria fonte, não só nas notas dos pesquisadores: o PDF de Van den Bergh, as páginas do CPW e os logs do fastchess.

**Qualidade dos testes, medida.** `py tools/matematica/mutacao.py` introduz 22 defeitos um por vez e confere se algum teste falha. A primeira versão (35 testes) deixava **10 mutantes sobreviverem** a um revisor que escolheu os defeitos de forma adversarial; hoje os 22 morrem. Os "10 de 10" que eu relatei antes vinham de mutantes escolhidos por mim e valiam menos.

O motor em si usa pouca matemática. Estas fórmulas servem às medições (Elo, SPRT), ao ajuste da avaliação e, nas Fases 3 e 4, ao treino. Notas de pesquisa com as fontes: `docs/research/fase-5/`.

## 1. Elo logístico
- Pontuação esperada E = 1/(1 + 10^(−D/400)) e D = −400·log10(1/E − 1). Funções `pontuacao_de_elo` e `elo_de_pontuacao`.
- **Externo:** +100 Elo ↔ 64% e +200 Elo ↔ 76% (Wikipedia); três linhas da tabela do CPW de dobrar o tempo (144, 59 e 51 Elo, tolerância de 0,8 por arredondamento da fonte). **Propriedade:** ida e volta, 0 Elo = 50%.
- **Combinar medições:** média pesada por 1/erro², erro = (Σ 1/erro²)^(−1/2). O teste confere −31 ±69 e −28 ±73 contra o registro de `docs/elo.md` (2017,6 ±50,1 contra "≈ 2018 ±50"). **Não é oráculo independente:** o registro foi calculado pela mesma média pesada; o teste prova a implementação contra o que o projeto já gravou, e a tolerância de 0,5 é o arredondamento do registro.

## 2. Erro de Elo e partidas em pares
O fastchess joga cada abertura duas vezes, com as cores trocadas, e reporta contagens de pares em `Ptnml(0-2)`: [0, ¼, ½, ¾, 1 ponto]. A variância vem da pontuação do par, não da partida.
- Média s e variância v dos pares; o erro de 95% do Elo é a meia-largura de Elo(s ± 1,96·√(v/N)).
- nElo = (800/ln 10)·(s − ½)/√(2v), com erro de 95% = 1,96·(800/ln 10)/√(2N).
- **Externo (log do fastchess `tools/medicoes/logs/fase0-sanidade-sprt.log`):** pares `[18, 9, 48, 8, 17]` → Elo −5,21 ±42,88 e nElo −5,88 ±48,15; `[126, 35, 40, 7, 2]` → −273,70 ±39,86 e −338,34 ±33,23; `[2, 7, 42, 35, 127]` → +270,92 ±39,27 e +334,98 ±32,99. As fórmulas reproduzem os seis valores.
- Pares sem variância dão erro. No log, o caso é `nodes=40000` contra `nodes=40001` (175 vitórias e 175 derrotas, todos os pares iguais, `[0, 0, 204, 0, 0]`): o fastchess imprimiu `Elo: -0.00 +/- 0.00`, `nElo: -nan` e **decidiu H0 com LLR −2,95**. O módulo levanta `ValueError`.
- **Não verificado:** a fórmula trinomial do erro (W/D/L de partidas independentes), derivada pelo pesquisador. Ela **não** reproduz as barras do fastchess quando há pares (no teste nulo dá ±45,6, contra ±42,88), e por isso não foi implementada.

## 3. SPRT
- Limites de Wald: A = ln(β/(1−α)) e B = ln((1−β)/α). Para α = β = 0,05, ±ln 19 = ±2,944 (o fastchess imprime `(-2.94, 2.94)`). **Externo** (fastchess) para o caso simétrico; **definição** (Wald) para α ≠ β.
- **LLR do GSPRT exato** (`llr_pentanomial_exato`): máxima verossimilhança dos pares com a média da pontuação presa em cada hipótese (verossimilhança empírica), LLR = L(θ̂₁) − L(θ̂₀) (Van den Bergh, eq. 1.1). **Externo:** reproduz os três pontos do log do fastchess: −0,081 (nulo), +2,954 e −2,957 contra −0,08, +2,95 e −2,96.
- **Aproximação normal** (`llr_pentanomial`, Van den Bergh, eq. 2.1): LLR ≈ ½(φ1−φ0)(2φ̂−φ0−φ1)/V, com V = v/N. Concorda com o exato perto do nulo (−0,081) e **diverge ≈ 3× a ±270 Elo** (+8,64 e −8,82 contra +2,95 e −2,96). Causa provável (hipótese consistente, não testada diretamente): o exato usa a variância da distribuição restrita à hipótese e a aproximação usa a variância observada, que longe do nulo é bem menor. **Para decidir um SPRT use a função exata.**
- **Elo normalizado:** e_l = e_n·√(1−d), com d a proporção de empates. **Externo:** a tabela de Van den Bergh para nElo = 5 (d = 0 → 5,00; 0,5 → 3,54; 0,9 → 1,58).
- **Duração esperada no pior caso** (Elo verdadeiro no meio das hipóteses): T = (−A·B)·(C/Δe_n)², com C = 800/ln 10. **Externo:** a tabela publicada, T(Δe_n = 5) = 41.861 e T(2) = 261.634 jogos. Prova: o LLR é, nesse ponto, uma caminhada aleatória sem deriva com variância (Δt)² por partida; pelo teorema da parada opcional, E[τ] = −AB/σ² (desprezando o excesso sobre o limite). Função `duracao_sprt_pentanomial` usa a variância real dos pares; **externo:** pares `[25, 0, 50, 0, 25]` (sem empates) devolvem os 41.861 da tabela, e `[1, 4, 6, 4, 1]` (50% de empates) a linha d = 0,5.

**Consequência para este PC.** O custo cai com a proporção de empates e com a variância real dos pares. Medido no pior caso, para `[0,5]` e `[0,3]` (conta própria com a variância dos pares dos logs do projeto, [C]):

| Medição | `[0,3]` | `[0,5]` | `[0,10]` |
|---|---|---|---|
| Teste nulo a 1+0,01 s (10,5% de empates) | 91 mil | **33 mil** | 8,2 mil |
| Escada contra o Stockfish a 2+0,03 s | 126 mil | **46 mil** | 11,4 mil |
| Suposição de 50% de empates (otimista) | 58 mil | 21 mil | 5,2 mil |

A velocidade em partidas por hora ainda não foi medida. Só ganhos grandes se decidem aqui. O pior caso é o do Elo verdadeiro no meio das duas hipóteses; um ganho de +50 ou mais resolve bem antes.

## 4. Modelo de vitória pela avaliação
- **O do Mapinguari:** P = 1/(1 + 10^(−K·x/400)), com x em centipeões e K = 0,972, ajustado por Texel em `tools/avaliacao/ajustar.py` (campanha antiga, `tools/medicoes/fase7.md`). Função `probabilidade_de_vitoria`.
- **Testes (definição e propriedade, sem valor externo):** P(0) = ½, simetria P(x) + P(−x) = 1, odds de 10:1 em x = 400/K (P = 10/11, definição), e com K = 1 vale a curva do Elo (100 cp ↔ 64%, Wikipedia). K é um parâmetro ajustado aos dados do projeto.
- **Contexto, não é do Mapinguari:** o Stockfish usa uma logística de dois parâmetros que dependem do material (`WDL_model`), com 100 cp = 50% de vitória. Os coeficientes vêm de código GPL e **não** são usados nem testados aqui. A tabela cp → vitória/empate/derrota calculada pelo pesquisador mostra 98,7% de empate em 0 cp, que ele mesmo achou alto: não é publicada.

## 5. Mistura de rótulos e perda do treino (Fases 3 e 4)
- Alvo misto: o resultado da partida (0, ½, 1) misturado com a probabilidade da busca. Funções `alvo_misto_busca` e `alvo_misto_resultado`.
- **Armadilha:** no **nnue-pytorch** λ pesa a **busca** (λ = 1 usa só a avaliação, λ = 0 só o resultado). No **Bullet**, `wdl` pesa o **resultado**. O mesmo alvo é λ = 0,7 num e wdl = 0,3 no outro; ler o número na convenção errada dá outro alvo. Esse teste é de propriedade e de definição: **as duas bibliotecas nunca rodaram aqui**; a convenção vem de leitura do código delas.
- Perda: |alvo − previsão|^p. O nnue-pytorch usa p = 2,434 (potência), e o Bullet, erro quadrático (p = 2). Testes de propriedade: simetria no erro, e que o expoente de fato é usado (|0,2|^p/|0,1|^p = 2^p).
- **Não testado como verdade:** as constantes do nnue-pytorch (deslocamentos 289,1258 e 285,2706, escalas 379,9872 e 295,6540) e o exemplo "+150 cp, resultado 1, λ = 0,7 → perda 0,019667". São GPL e o exemplo só foi calculado, nunca publicado.

## 6. Busca
- **Fator de ramificação efetivo** = nós(N)/nós(N−1). Teste de propriedade numa árvore uniforme e o quociente d6/d5 do perft inicial (24,47), que é só a divisão dos dois números do CPW.
- **Árvore mínima de Knuth e Moore:** b^⌈d/2⌉ + b^⌊d/2⌋ − 1 folhas. **Externo:** a tabela do CPW com b = 40 (d4 = 3.199; d8 = 5.119.999).
- **Perft:** os valores de referência do CPW estão em `engine/tests/perft_suite.txt` e rodam em `perft_quick`, `perft_full` e `mingw32-make perft-deep` (até 8.031.647.685 nós em Kiwipete d6). Nove números das notas de pesquisa foram cruzados com esse arquivo e batem. Não crescem como 35^d porque o número de lances legais depende da posição.
- **Elo por profundidade ou por dobra de tempo:** ordem de 40 a 100 Elo por dobra, com retorno decrescente. Só fórum e trechos de busca: **não verificado e sem teste**. Serve de sanidade, não de meta.

## 7. Tabela de transposição
- Entradas = MB·2²⁰ ÷ bytes, arredondado para baixo até uma potência de dois. A função em Python é um **espelho** do `resize()` de `search.cpp` (16 MB → 2²⁰ entradas de 16 bytes) e **não** executa o motor; ela levanta erro para 0 MB, e o motor trata 0 como 1.
- Colisão: P ≈ n²/(2·2^k) é a chance de haver **alguma** colisão entre n posições armazenadas (limite da união). **Não** é a chance por consulta à tabela, que é ≈ m·2^−(b+c) para m entradas comparadas, com b bits de índice e c de verificação (derivada pelo pesquisador; sem teste).
- **Externo:** a tabela inteira de James Gillogly (WCCC de 1989) no CPW: os 24 valores de bits para 10⁵ a 10¹⁰ posições e P de 10⁻² a 10⁻⁵ são reproduzidos. Mais uma propriedade: o número de bits é o **menor** que cabe.

## 8. Regras de empate (F9 e F16)
O texto das Leis foi conferido no Handbook da FIDE (E.01, edição de 2023): 5.2.2 (posição morta), 9.2 e 9.2.3 (repetição), 9.3 (50 lances), 9.6 (5 repetições e 75 lances, automáticos) e 6.9 (tempo).
- Repetição é a mesma **posição** (mesmo jogador com a vez, mesmas peças, mesmos lances possíveis), "not necessarily by a repetition of moves".
- 50 lances = 50 de cada lado sem peão e sem captura, ou seja, contador de meios-lances ≥ 100.
- A Lei 5.2.2 **não lista materiais**. K×K, KB×K, KN×K e bispos todos da mesma cor são a prática das implementações; KNN×K não entra, pela nossa leitura da definição (existe uma sequência que termina em mate se o adversário colaborar; a FIDE não diz isso explicitamente). Exemplo conferido no motor: `7k/5K2/5NN1/8/8/8/8/8 b - - 0 1` é aceito, tem 0 lances legais e devolve `bestmove 0000`. A lista de 10 FENs com veredito está em `docs/research/fase-5/fide-empates.md`.
- **Teste pendente:** a função de material insuficiente em C++ (`Position`) ainda não existe. Quando existir, ela vira um teste vermelho primeiro, com esses 10 FENs, e serve ao F9 (Fase 2) e ao validador de rótulos (Fase 3).
- O Stockfish e o Ethereal, segundo o pesquisador, testam empate também dentro da quiescência; a do Mapinguari não testa. Isso entra na decisão do F16.

## O que está e o que não está testado
| Área | Testes | Valor esperado |
|---|---|---|
| Elo logístico e combinar medições | 8 | externo (Wikipedia, CPW); o combinado é o registro do projeto |
| SPRT, nElo e duração | 8 | externo (Van den Bergh, fastchess) e definição (Wald) |
| Partidas em pares e LLR | 12 | externo (3 conjuntos do fastchess, inclusive o LLR exato) e propriedade |
| Busca | 5 | externo (CPW, 2 valores) e propriedade |
| Tabela de transposição | 6 | externo (CPW, 24 valores), propriedade e espelho |
| Modelo de vitória | 4 | definição e propriedade |
| Mistura e perda | 6 | propriedade |
| Elo por profundidade, material, constantes do Stockfish e do nnue-pytorch | 0 | **não verificado** |
