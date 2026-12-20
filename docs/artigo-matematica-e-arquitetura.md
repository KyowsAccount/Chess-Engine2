# Fundamentos matemáticos e arquitetura modular de um motor de xadrez

### Medição estatística de força, modelo de vitória, hashing e decisões de projeto no Mapinguari

**Projeto Mapinguari** · rascunho de 2026-12-20 · branch `mapinguari-v2/fase-5` · texto escrito com assistência de IA e **não revisado por pares**

*As fórmulas estão em LaTeX (aparecem renderizadas no GitHub e no VS Code). Toda afirmação traz uma marca de verificação, explicada na Seção 1.*

---

## Resumo

Este texto reúne a matemática e a arquitetura do Mapinguari, um motor de xadrez UCI em C++ com cerca de 2.000 pontos Elo, preparadas antes da introdução de uma avaliação por rede neural. Formalizamos o Elo logístico, a estatística de partidas em pares, o Elo normalizado e o teste sequencial da razão de verossimilhança (SPRT). Mostramos, pelo teorema da parada opcional, que a duração esperada do teste no pior caso é $T=-AB/\sigma^2$. Com a variância medida dos pares, aceitar uma mudança de $+5$ Elo custa de 33 a 46 mil partidas, o que torna ganhos pequenos indecidíveis num PC de quatro núcleos. Tratamos também o modelo de vitória, a mistura de rótulos do treino (e a armadilha da convenção de $\lambda$), a árvore mínima de Knuth e Moore, as colisões de chaves de 64 bits e as regras de empate da FIDE como predicados sobre posições. Na parte de arquitetura, propomos módulos de interface estreita e cinco registros de decisão, corrigidos depois de uma revisão crítica adversarial. A verificação combina 49 testes de fórmula (22 defeitos injetados, 22 detectados) e um fuzzer de 10 milhões de posições (11 defeitos injetados, 11 detectados). O que não foi verificado está marcado como tal.

**Palavras-chave:** motor de xadrez; Elo; SPRT; estatística pentanomial; hash de Zobrist; NNUE; arquitetura de software; teste de mutação.

## Abstract

This text collects the mathematics and the software architecture of Mapinguari, a UCI chess engine in C++ rated about 2000 Elo, prepared before adding a neural-network evaluation. We formalize the logistic Elo model, paired-game statistics, normalized Elo and the sequential probability ratio test (SPRT). Using optional stopping we show that the worst-case expected test length is $T=-AB/\sigma^2$; with the measured pair variance, accepting a $+5$ Elo change costs 33 to 46 thousand games, so small gains are undecidable on a four-core PC. We also cover the win-probability model, the label mixing used in training (and the pitfall of the $\lambda$ convention), the Knuth–Moore minimal tree, 64-bit key collisions, and the FIDE draw rules seen as predicates on positions. For the architecture we propose narrow-interface modules and five decision records, corrected after an adversarial critical review. Verification combines 49 formula tests (22 injected defects, 22 detected) and a 10-million-position fuzzer (11 injected defects, 11 detected). Whatever was not verified is marked as such.

**Keywords:** chess engine; Elo rating; SPRT; pentanomial statistics; Zobrist hashing; NNUE; software architecture; mutation testing.

---

## 1. Introdução

O Mapinguari é um motor de xadrez UCI em C++17 (2.196 linhas, das quais 1.679 em oito arquivos `.cpp`), medido em $\approx 2018 \pm 50$ na escala `UCI_Elo` do Stockfish 19 limitado (`docs/elo.md`). O projeto tem sete fases: medição, estudo de engines, busca, rede neural (NNUE), aprendizado com partidas humanas, matemática e arquitetura, e o site. As fases 3 e 4 exigem CPU e GPU que o PC de desenvolvimento (Intel i3-9100, quatro núcleos, GT 1030 de 2 GB) provavelmente não oferece. Por isso a matemática e a arquitetura foram adiantadas: são leves em computação e definem a interface entre o motor e o treinador, que vai rodar noutro PC.

**Contribuições.** (i) Cada fórmula usada pelo projeto, com fonte, teste e limite de validade (Seções 3 a 6). (ii) A correção de um custo de SPRT que eu havia subestimado (Seção 3.4). (iii) Uma arquitetura modular e cinco decisões registradas (Seção 7). (iv) A verificação, inclusive o que ela deixou passar na primeira versão (Seção 8).

**Convenção de marcas.** **[V]** conferido numa fonte primária lida durante este trabalho; **[C]** calculado por nós; **[P]** verificado como propriedade ou definição, sem valor externo; **[NV]** não verificado. Uma marca só vale para a afirmação que ela acompanha.

**Organização.** A Seção 2 fixa a notação. As Seções 3 a 6 tratam da medição, do modelo de vitória, da busca e do hashing e das regras de empate. A Seção 7 descreve a arquitetura, a Seção 8 a verificação e a Seção 9 as suposições e limitações. A Seção 10 conclui.

## 2. Notação

| Símbolo | Significado |
|---|---|
| $D$, $E$ | diferença de Elo e pontuação esperada |
| $c=(c_0,\dots,c_4)$ | contagens de pares de partidas com $0,\tfrac14,\tfrac12,\tfrac34,1$ ponto |
| $N$, $\hat\mu$, $\hat v$ | número de pares, média e variância da pontuação do par |
| $d$ | proporção de empates |
| $e_\ell$, $e_n$ | Elo logístico e Elo normalizado |
| $\alpha,\beta$ | erros de tipo I e II do SPRT |
| $A,B$ | limites de Wald, $A=\ln\frac{\beta}{1-\alpha}$, $B=\ln\frac{1-\beta}{\alpha}$ |
| $C$ | $800/\ln 10$ |
| $z$ | quantil normal de 95%, $1{,}959964$ |

## 3. Medição estatística da força

### 3.1 Elo logístico

**Definição 3.1.** $E(D)=\dfrac{1}{1+10^{-D/400}}$ e $D(E)=-400\log_{10}\!\left(\dfrac1E-1\right)$.

**Proposição 3.2.** $D(E(D))=D$; $E(D)+E(-D)=1$; e $D'(E)=\dfrac{400}{\ln 10}\,\dfrac{1}{E(1-E)}$.

*Demonstração.* As duas primeiras seguem da definição: $E(D)+E(-D)=\frac1{1+10^{-a}}+\frac1{1+10^{a}}=1$ com $a=D/400$. A terceira é a derivada da inversa. $\blacksquare$

**Verificação.** [V] +100 Elo ↔ 64% e +200 ↔ 76% (Wikipedia); três linhas da tabela do CPW para dobrar o tempo (144, 59 e 51 Elo, com tolerância de 0,8 por arredondamento da tabela). [P] ida e volta, $E(0)=\frac12$. Para combinar medições independentes usa-se a média pesada por $1/\text{erro}^2$; o teste a confere contra o registro do projeto (2017,6 ±50,1, registrado como "≈ 2018 ±50"), mas **não é oráculo independente**, porque o registro foi calculado pela mesma fórmula.

### 3.2 Partidas em pares

O fastchess joga cada abertura duas vezes, com as cores trocadas. A unidade estatística é o par.

**Definição 3.3.** Com $x=(0,\frac14,\frac12,\frac34,1)$ e $N=\sum c_i$:
$$\hat\mu=\frac1N\sum_i c_i x_i,\qquad \hat v=\frac1N\sum_i c_i(x_i-\hat\mu)^2 .$$
O estimador é $\hat D=D(\hat\mu)$, com erro de 95% igual à meia-largura $\tfrac12\big[D(\hat\mu+z\sqrt{\hat v/N})-D(\hat\mu-z\sqrt{\hat v/N})\big]$.

**Verificação.** [V] Nos três conjuntos de pares do log do fastchess (`tools/medicoes/logs/fase0-sanidade-sprt.log`) a fórmula reproduz os seis valores impressos: $[18,9,48,8,17]\to -5{,}21\pm42{,}88$; $[126,35,40,7,2]\to -273{,}70\pm39{,}86$; $[2,7,42,35,127]\to +270{,}92\pm39{,}27$.

**Observação 3.4.** O erro "trinomial", calculado como se as partidas fossem independentes, dá $\pm45{,}6$ no primeiro conjunto, contra $\pm42{,}88$ do fastchess [C]. A diferença vem da correlação entre as duas partidas de um par; por isso a fórmula trinomial não foi implementada.

### 3.3 Elo normalizado

**Definição 3.5 (Van den Bergh).** $e_n=C\,\dfrac{\hat\mu-\frac12}{\sigma_{pg}}$ com $\sigma_{pg}=\sqrt{2\hat v}$, e erro de 95% igual a $zC/\sqrt{2N}$.

**Proposição 3.6.** Perto de $\hat\mu=\frac12$, $e_\ell\approx 2\sigma_{pg}\,e_n$. Com jogos independentes e proporção de empates $d$, $\sigma_{pg}=\frac12\sqrt{1-d}$ e portanto $e_\ell=e_n\sqrt{1-d}$.

*Demonstração.* Pela Proposição 3.2, $D'(\tfrac12)=1600/\ln10$, logo $e_\ell\approx\frac{1600}{\ln 10}(\hat\mu-\frac12)$; já $e_n=\frac{800}{\ln 10}\frac{\hat\mu-1/2}{\sigma_{pg}}$. A razão é $2\sigma_{pg}$. Para jogos independentes com empate $d$, a variância de uma partida é $\frac{1-d}{4}$. $\blacksquare$

**Verificação.** [V] a tabela de Van den Bergh para $e_n=5$: $d=0\to5{,}00$; $0{,}5\to3{,}54$; $0{,}9\to1{,}58$. [V] os nElo e erros dos três conjuntos acima ($-5{,}88\pm48{,}15$; $-338{,}34\pm33{,}23$; $+334{,}98\pm32{,}99$).

### 3.4 O teste sequencial (SPRT)

**Teorema 3.7 (Wald, 1945).** Para decidir entre $H_0$ e $H_1$, monitora-se o logaritmo da razão de verossimilhança (LLR) e para-se quando ele sai de $(A,B)$. Desprezando o excesso sobre os limites, os erros ficam em $\alpha$ e $\beta$. [NV: clássico, não consultado diretamente; os limites impressos pelo fastchess, $\pm 2{,}94$, conferem para $\alpha=\beta=0{,}05$, pois $\ln 19=2{,}9444$.]

**Definição 3.8 (GSPRT, aproximação normal).** Para uma pontuação $\varphi$ com estimativa $\hat\varphi$ e variância estimada $V$,
$$\mathrm{LLR}\approx\frac{(\varphi_1-\varphi_0)\,(2\hat\varphi-\varphi_0-\varphi_1)}{2V},$$
com $V=\hat v/N$ para pares (Van den Bergh, eq. 2.1 de *A Practical Introduction to the GSPRT*) [V, lido].

**Duas versões do LLR.** O GSPRT *exato* maximiza a verossimilhança dos pares com a média presa em cada hipótese (verossimilhança empírica), $\mathrm{LLR}=L(\hat\theta_1)-L(\hat\theta_0)$ [V, eq. 1.1]; a função `llr_pentanomial_exato` o calcula por bissecção e **reproduz os três pontos do log do fastchess**: $-0{,}081$, $+2{,}954$ e $-2{,}957$ contra $-0{,}08$, $+2{,}95$ e $-2{,}96$. A *aproximação normal* da Definição 3.8 concorda no nulo ($-0{,}081$) mas dá $+8{,}64$ e $-8{,}82$ a $\pm270$ Elo, cerca de três vezes o exato. A causa provável, uma hipótese consistente com os números e não testada diretamente, é que o exato usa a variância da distribuição restrita à hipótese e a aproximação usa a variância observada, bem menor longe do nulo. Para decidir um SPRT usa-se o exato.

**Proposição 3.9 (duração esperada, pior caso).** Em unidades normalizadas, com $\Delta e_n=e_{n,1}-e_{n,0}$,
$$T=-AB\left(\frac{C}{\Delta e_n}\right)^{2}.$$

*Demonstração (esboço).* No ponto médio das hipóteses, o LLR é, aproximadamente, uma caminhada aleatória sem deriva com variância $\sigma^2=(\Delta t)^2$ por partida, onde $\Delta t=\Delta e_n/C$. Seja $\tau$ o instante de parada. Pelo teorema da parada opcional aplicado à martingale $S_n$ e a $S_n^2-\sigma^2 n$, $\mathbb E[S_\tau^2]=\sigma^2\,\mathbb E[\tau]$. Desprezando o excesso, $S_\tau\in\{A,B\}$ com $\Pr(S_\tau=B)=\frac{-A}{B-A}$, logo $\mathbb E[S_\tau^2]=B^2\frac{-A}{B-A}+A^2\frac{B}{B-A}=-AB$. Portanto $\mathbb E[\tau]=-AB/\sigma^2$. $\blacksquare$

**Verificação.** [V] A tabela publicada: $T(\Delta e_n=5)=41\,861$; $T(2)=261\,634$; $T(1)=1\,046\,535$. [V] Com pares $[25,0,50,0,25]$ (sem empates) o módulo devolve os $41\,861$; com $[1,4,6,4,1]$ (50% de empates), a linha $d=0{,}5$ da tabela de conversão.

**Corolário 3.10 (custo neste PC).** Pela Proposição 3.6, para limites em Elo logístico $T=-AB\,C^2\,(2\sigma_{pg})^2/\Delta e_\ell^2$ perto do nulo. Com a variância real dos pares [C]:

| Medição | `[0,3]` | `[0,5]` | `[0,10]` |
|---|---|---|---|
| Teste nulo, 1+0,01 s (10,5% de empates) | 91 mil | 33 mil | 8,2 mil |
| Escada contra o Stockfish, 2+0,03 s | 126 mil | 46 mil | 11,4 mil |
| Se houvesse 50% de empates (otimista) | 58 mil | 21 mil | 5,2 mil |

São números de pior caso (Elo verdadeiro no meio das hipóteses); ganhos grandes resolvem bem antes. A velocidade em partidas por hora **ainda não foi medida** [NV]. **Consequência:** neste PC só ganhos grandes (lance nulo, reduções por LMR) são decidíveis por SPRT; refinos de $+1$ a $+3$ Elo não são.

*Nota de método.* Uma versão anterior deste texto supôs 50% de empates e anunciou 21 mil partidas para `[0,5]`. O teste nulo do projeto teve 21 empates em 200 partidas (10,5%); o número correto é de 33 a 46 mil.

## 4. Modelo de vitória e rótulos de treino

### 4.1 O modelo do Mapinguari

**Definição 4.1.** $P(x)=\dfrac1{1+10^{-Kx/400}}$, com $x$ em centipeões e $K=0{,}972$, ajustado por Texel (`tools/avaliacao/ajustar.py`; `tools/medicoes/fase7.md`).

**Proposição 4.2.** $P(0)=\frac12$; $P(x)+P(-x)=1$; $P(400/K)=10/11$; e, para $K=1$, $P(100)=E(100)\approx0{,}64$.

*Demonstração.* Substituição direta na definição; o último caso é a Definição 3.1. $\blacksquare$ [P] O valor de $K$ é um parâmetro ajustado aos dados do projeto, sem valor externo. O modelo do Stockfish (logística de dois parâmetros dependentes do material) é contexto: seus coeficientes vêm de código GPL e **não** são usados nem testados aqui [NV: tabela de empates calculada pelo pesquisador mostra 98,7% em 0 cp, que ele próprio achou alto].

### 4.2 Mistura de rótulos e perda

**Definição 4.3.** Sejam $p$ a probabilidade dada pela busca e $r\in\{0,\frac12,1\}$ o resultado da partida. Na convenção do nnue-pytorch, $t_\lambda=\lambda p+(1-\lambda)r$ (com $\lambda=1$ só busca); na do Bullet, $t_w=w\,r+(1-w)\,p$ (com $w$ pesando o **resultado**). A perda é $|t-q|^{\gamma}$, com $\gamma=2{,}434$ no nnue-pytorch e $\gamma=2$ no Bullet.

**Proposição 4.4.** $t_\lambda=t_w$ se e somente se $w=1-\lambda$. Em particular, $\lambda=0{,}7$ num é $w=0{,}3$ no outro, e ler o mesmo número na convenção errada dá outro alvo.

*Demonstração.* $\lambda p+(1-\lambda)r=(1-w)p+wr$ para todo $p,r$ se e só se $1-\lambda=w$. $\blacksquare$ [P] testado como propriedade. **As duas bibliotecas nunca rodaram aqui**: a convenção vem da leitura do código. As constantes do nnue-pytorch (deslocamentos e escalas) são GPL e **não** são testadas como verdade [NV].

### 4.3 Fonte de rótulos

O Lichess publica 418.731.891 posições avaliadas pelo Stockfish em CC0 (22,6 GB comprimidos; páginas lidas em 2026-12-20) [V]. Elas **não trazem o resultado da partida**, então só treinam com $\lambda=1$. Isso contradiz a regra da Fase 3, que pede rótulos do próprio motor; a escolha é do usuário.

## 5. Busca e hashing

**Teorema 5.1 (Knuth e Moore, 1975).** Numa árvore de fator de ramificação constante $b$ e profundidade $d$, com ordenação perfeita, a busca alfa-beta visita no mínimo $b^{\lceil d/2\rceil}+b^{\lfloor d/2\rfloor}-1$ folhas. [V] A tabela do CPW para $b=40$ dá $3\,199$ ($d=4$) e $5\,119\,999$ ($d=8$), reproduzidos pelo módulo; o teorema em si é clássico [NV, artigo não consultado].

**Fator de ramificação efetivo.** $\mathrm{EBF}_N=\text{nós}(N)/\text{nós}(N-1)$. Para o perft da posição inicial, $d_6/d_5=24{,}47$ e $d_8/d_7=26{,}60$ [V, divisão dos números do CPW]. Os valores do perft estão em `engine/tests/perft_suite.txt` e rodam no ctest.

**Proposição 5.2 (colisões de chave).** Para $n$ posições com chaves uniformes de $k$ bits, a probabilidade de alguma colisão é no máximo $\binom n2 2^{-k}\le \dfrac{n^2}{2\cdot2^k}$.

*Demonstração.* Limite da união sobre os $\binom n2$ pares, cada um com probabilidade $2^{-k}$. $\blacksquare$

**Verificação.** [V] A tabela de James Gillogly (WCCC de 1989), reproduzida no CPW: bits necessários para $n$ de $10^5$ a $10^{10}$ e $P$ de $10^{-2}$ a $10^{-5}$ (24 valores), todos reproduzidos pela função `bits_para_colisao`. Exemplo: com $k=64$ e $n=2^{22}$, $P\le4{,}8\times10^{-7}$ [C]. **Cuidado:** $P$ é a chance de *alguma* colisão entre $n$ posições, não a chance por consulta; esta é $\approx m\,2^{-(b+c)}$ para $m$ entradas comparadas, com $b$ bits de índice e $c$ de verificação [NV].

**Tamanho da tabela.** O motor arredonda para baixo até uma potência de dois de entradas de 16 bytes: 16 MB $\to2^{20}$ entradas. A função em Python é um espelho do `resize()` e **não executa o motor** [P].

## 6. Regras de empate como predicados sobre posições

O texto das Leis foi conferido no Handbook da FIDE (E.01, edição de 2023) [V].

**Definição 6.1 (repetição; art. 9.2.3).** Duas posições são *iguais* se e somente se o mesmo jogador tem a vez, peças do mesmo tipo e cor ocupam as mesmas casas, e os lances possíveis de todas as peças são os mesmos (o que distingue posições com direitos de roque ou de en passant diferentes). A tripla repetição é de **posição**, "not necessarily by a repetition of moves": não precisa ser consecutiva nem repetir o mesmo lance. A regra dos 50 lances (art. 9.3) conta 50 lances de cada lado sem movimento de peão nem captura, isto é, o contador de meios-lances $\ge100$; o art. 9.6 torna automáticos o empate com 75 lances e o de cinco repetições.

**Definição 6.2 (posição morta; art. 5.2.2).** A partida é empatada quando "neither player can checkmate the opponent's king with any series of legal moves". A Lei **não lista materiais**.

**Definição 6.3 (predicado prático $\Phi$).** $\Phi(P)$ vale se não há peões, torres nem damas e: (i) há no máximo uma peça menor no total, ou (ii) todos os bispos estão em casas da mesma cor e não há cavalos. Esta é a prática das implementações (a referência lida é `has_insufficient_material` do python-chess) [V, lido] e não texto da FIDE.

**Afirmação 6.4.** $\Phi(P)\Rightarrow P$ é morta. [NV: a demonstração completa exige análise de casos (canto, borda, bispos de mesma cor) e não foi feita aqui; é a convenção aceita.]

**Observação 6.5 (rei e dois cavalos).** KNN×K **não** satisfaz $\Phi$. Pela nossa leitura da definição 6.2 ele também não é morta, pois existe sequência que termina em mate se o adversário colaborar; a FIDE não diz isso explicitamente. Exemplo conferido no motor: `7k/5K2/5NN1/8/8/8/8/8 b - - 0 1` é aceita, tem 0 lances legais e devolve `bestmove 0000` (rei preto em h8, em xeque do cavalo de g6, sem casa de fuga) [V].

**Observação 6.6 (onde testar o empate na busca).** Segundo o código público lido do Stockfish e do Ethereal (não copiado), `search()` chama a quiescência quando `depth <= 0` **antes** do teste de empate, e a própria quiescência testa empate. No Mapinguari a quiescência não testa, e o teste de `negamax` vem depois do retorno (`search.cpp:238` contra `248-249`): uma linha que termina exatamente em repetição ou em 50 lances parece uma posição comum. Duas correções são válidas: mover os testes para antes da chamada, ou testar dentro da quiescência. A decisão é da Fase 2 (achado F16).

## 7. Arquitetura

### 7.1 Estado atual

O motor é um executável só. As dependências pelos `#include` são acíclicas:

```
types <- bitboard <- position <- { movegen, eval, search }
perft -> movegen        search -> eval, movegen        uci -> todos
```

O `search` não conhece o `uci` (a saída vai por `InfoCallback`). Há estado global além da tabela de transposição `g_tt`: as tabelas de ataque e o Zobrist, preenchidas por `init_bitboards()`, que **precisa rodar antes de tudo** (se for esquecida, todas as chaves ficam zeradas e a repetição passa a valer em tudo, sem erro visível). A busca tem **dois** pares `do_move`/`undo_move`; os demais chamadores (`perft`, o montador de histórico do `uci`, o WebAssembly, o fuzzer) não avaliam. Não existem lance nulo nem `Position::insufficient_material()`.

### 7.2 Módulos e interfaces

| Módulo | É dono de | Interface mínima |
|---|---|---|
| `board` | peças, vez, roque, en passant, chave Zobrist | `Position`, `do_move`/`undo_move`, `key()` |
| `movegen`, `perft` | nada (funções puras) | `generate_legal`, `perft` |
| `eval` | pesos e, depois, a rede | `evaluate(pos, pilha)` |
| `tt` | a tabela e a idade das entradas | `probe`, `store`, `new_search`, `clear`, `resize` |
| `search` | um `Searcher` por thread | `search(pos, limites, stop, info)` |
| `uci` | opções, thread de busca, E/S, política de tempo | `uci_loop` |
| `datagen`, `trainer` | rótulos e pesos (fora do motor) | formato de texto do ADR 0003 |

**Regra:** as dependências apontam num só sentido (`board` $\leftarrow$ `movegen`, `eval` $\leftarrow$ `search` $\leftarrow$ `uci`). Para a rede limitar sua saída, `VALUE_MATE` e `MAX_PLY` (hoje em `search.h`) vão para `types.h`; senão a flecha inverte.

### 7.3 Decisões

- **ADR 0001, o acumulador do NNUE.** Três opções: pilha no buscador alimentada por `push` (A), delta no `StateInfo` (B), ou `do_move` devolvendo um `DirtyPieces` por parâmetro de saída (C). Propõe-se **C**, com um único `make`/`unmake` no buscador: como só há dois pares de chamadas, esquecer um `push` ou `pop` fica impossível por construção. A opção A duplicaria a decodificação de roque, en passant e promoção fora da `Position`. A verificação é uma flag `EVAL_VERIFY` (incremental contra o cálculo do zero, com o `bench` idêntico nos dois modos), **não** o fuzzing da `Position`, que não enxerga o `Searcher`.
- **ADR 0002, a tabela de transposição.** A versão inicial dizia que o Lazy SMP exigia dar dono à tabela. Isso estava **errado**: a global já é compartilhada entre threads; o que bloqueia o Lazy SMP é a entrada de 16 bytes sem operações atômicas (`probe` copia a struct, `store` grava campo a campo), que permite leitura rasgada com a chave batendo. Três etapas: (a) mover a classe para `tt.h` (mecânico, `bench` idêntico); (b) entrada sem trava junto com o Lazy SMP; (c) dono explícito num `SearchContext`, só quando o `datagen` rodar num processo.
- **ADR 0003, o formato de dados.** Texto `FEN | pontuação | resultado`, tudo do ponto de vista das brancas. Como o validador de arquivo não vê sinal trocado, exigem-se um teste de espelho de cores e a correlação positiva entre pontuação e resultado no arquivo inteiro; a repetição só pode ser filtrada na geração, onde existe o histórico. Os dados do Lichess não têm resultado, então ganham a variante `?` com $\lambda=1$. O achado F21 (en passant na chave Zobrist depois de todo avanço duplo) precisa ser resolvido **antes** de gerar dados.
- **ADR 0004, o treino.** Aguarda o usuário: treinador próprio em PyTorch, Bullet (MIT, Rust) ou nnue-pytorch (GPL). A recusa de instalar Rust vale para este PC.
- **ADR 0005, o arquivo de pesos.** Aberto: layout, quantização, ativação e carregamento. Os dois espelhos Python (avaliação clássica e inferência da rede) precisam bater bit a bit com o C++.

### 7.4 Riscos

A refatoração durante a Fase 2 gera conflito nas linhas 218 a 292 de `search.cpp` e invalida baselines, então a extração espera. O WebAssembly assume `tt_clear()` em tempo constante, `search()` de quatro argumentos e **nenhuma thread**; todo `std::thread` novo precisa de guarda.

## 8. Verificação

### 8.1 Testes das fórmulas

Os 49 testes (`tools/matematica/test_matematica.py`) têm valor esperado de quatro tipos: externo (Wikipedia, CPW, Van den Bergh, fastchess), definição, propriedade e espelho. A classificação por área está em `docs/matematica.md`. Dois exemplos de valor **não** independente: o combinado de 2018 é calculado pela mesma média pesada, e a razão $d_6/d_5$ é só uma divisão.

### 8.2 Teste de mutação: o que a primeira versão escondia

Introduz-se um defeito por vez numa cópia do módulo e confere-se se algum teste falha. A primeira versão, avaliada com mutantes escolhidos por um revisor adversarial, deixava **10 sobreviverem de 27 válidos** (por exemplo: $\alpha$ e $\beta$ trocados; sem o fator 2 na colisão; sem valor absoluto na perda; expoente ignorado; LLR que ignora $e_0$). Os "10 de 10" que eu havia relatado vinham de mutantes escolhidos por mim. Depois de acrescentar testes, os **22 mutantes** (os meus, os do revisor, um da função de duração e dois do LLR exato) são detectados (`tools/matematica/mutacao.py`).

### 8.3 O fuzzer

`engine/tests/fuzz.cpp` joga partidas aleatórias, corrompe FENs e faz buscas curtas, conferindo: chave incremental igual ao recálculo; `undo_move` que devolve a posição inteira e o número do lance completo; coerência entre tabuleiro e bitboards; um rei por lado; FEN de ida e volta; e, **a cada lance**, pós-condições recalculadas sem o gerador (contador de meios-lances, peça de destino, casa de en passant, direitos de roque, quantidade de peças e, no roque, rei e casa de passagem não atacados). O build usa UBSan em modo trap e `_GLIBCXX_ASSERTIONS`; o ASan e o TSan só existem em Linux [NV aqui].

**Primeira versão.** Só provava consistência interna: de seis defeitos adversariais, quatro passavam (halfmove que não zera, número do lance não devolvido no `undo`, promoção a cavalo que vira dama, roque por casa atacada). Com as pós-condições, **os 11 defeitos injetados são detectados** (`engine/tests/mutacao_fuzz.py`).

**Resultado.** Três execuções de 10 milhões de posições (sementes 1, 2 e 3; 9.696.970 lances mais 303.030 FENs corrompidos cada) terminaram com 0 violações, em 26 a 30 s. Somas de verificação das chaves: `94690f927057192e`, `53008597426bc474` e `3cf6a7bf9c57a890`. **Limites medidos pelo revisor** (2 milhões de posições, semente 1): 64% das posições têm 10 peças ou menos; cerca de 45 desfazimentos de en passant em 10 milhões; as buscas rodam a cada 4.096 lances, em profundidade 2, sem histórico. "0 violações" vale para o que o fuzzer enxerga, não para o motor inteiro. O juiz externo é o perft diferencial contra o Stockfish 19 (`make perft-diff`), que compara a contagem por lance em posições de partidas aleatórias: 290 posições a profundidade 4, 0 divergências [V]. Provado capaz: reintroduzidos numa cópia, o roque por casa atacada gera 12 divergências e a promoção errada 47.

### 8.4 Estabilidade da suíte

A verificação de 300 ms do `uci_tactics.sh` falhou 46 vezes em 120 execuções, nos binários novo e antigo (Fase 0), sempre a mesma. O revisor mostrou que ela media o shell, não o motor: subir e sair do processo custava de 183 a 980 ms, e o motor respondia em 4 a 43 ms. O F10, que eu suspeitava ser a causa, **foi descartado como causa** (o binário anterior falhava igual). A verificação foi movida para `uci_robust.py`, com o motor já de pé. **Depois da correção, com o PC em repouso: 0 falhas em 30 execuções do `uci_tactics.sh` (antes, 8 de 30) e 0 em 10 do `uci_robust.py`.** Não repeti a medição sob carga (três motores ocupando CPU), que é o cenário do SPRT, então a estabilidade do teste novo de 150 ms nesse cenário **não está medida** [NV].

## 9. Suposições e limitações

| Suposição | Estado |
|---|---|
| A aproximação normal do LLR basta perto do nulo | confirmada: concorda no nulo e diverge $\approx3\times$ a $\pm270$ Elo; o GSPRT exato reproduz os três pontos do fastchess |
| O custo do SPRT medido vale para o jogo real | usa a variância de logs a 1+0,01 s e 2+0,03 s; a 8+0,08 s não foi medida |
| 10 milhões de posições aleatórias cobrem o espaço relevante | parcial (cobertura medida acima) |
| A semente fixa torna a rodada reprodutível entre PCs | conferido no g++ MinGW; **não** em outro compilador ou sistema |
| O treino não roda neste PC | **não verificado** nos dois sentidos |
| A rede $(768\to N)\times2\to1$ é rápida o bastante | não medida |
| A coluna "falhava antes" da tabela de regressão é verdadeira | medida só para o F10 |

**Limitações gerais.** Tudo foi medido num PC e num compilador. Várias fontes foram lidas por agentes pesquisadores (modelo Haiku) e só as marcadas [V] foram conferidas por mim na fonte. Este texto não passou por revisão por pares.

## 10. Conclusão

A matemática do Mapinguari agora tem fonte, teste e limite de validade por fórmula, e a arquitetura tem cinco decisões registradas, três delas corrigidas por uma revisão que apontou erros de raciocínio meus. O resultado mais útil para o planejamento foi negativo: o SPRT neste PC custa de 33 a 46 mil partidas para `[0,5]` no pior caso, então a Fase 2 só decide ganhos grandes. Fica para depois: o conserto do F21 (já prototipado: o `bench` cai 1,6%) antes de qualquer geração de dados, o ASan e o TSan num PC Linux, o contrato do arquivo de pesos e a escolha do treinador.

## Referências

Cada entrada traz o estado: **[lido]** consultado diretamente neste trabalho; **[via pesquisador]** lido por um agente, não por mim; **[clássico]** referência bibliográfica conhecida, não consultada.

1. A. E. Elo, *The Rating of Chessplayers, Past and Present*, Arco, 1978. [clássico]
2. "Elo rating system", Wikipedia. https://en.wikipedia.org/wiki/Elo_rating_system [via pesquisador]
3. Chess Programming Wiki, "Match Statistics". https://www.chessprogramming.org/Match_Statistics [via pesquisador; tabela de dobrar o tempo]
4. M. Van den Bergh, "Comments on Normalized Elo". https://www.cantate.be/Fishtest/normalized_elo_practical.pdf [lido: tabelas de duração e de conversão]
5. M. Van den Bergh, "A Practical Introduction to the GSPRT". https://www.cantate.be/Fishtest/GSPRT_approximation.pdf [lido: eq. 1.1 e 2.1]
6. M. Van den Bergh, "The SPRT for a Brownian Motion". https://www.cantate.be/Fishtest/sprta.pdf [lido o texto; a figura da página 2 não foi lida]
7. A. Wald, "Sequential tests of statistical hypotheses", *Annals of Mathematical Statistics* 16(2):117–186, 1945. [clássico]
8. Fishtest, "Fishtest Mathematics". https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html [via pesquisador]
9. fastchess, `man.md`. https://raw.githubusercontent.com/Disservin/fastchess/master/man.md [via pesquisador]
10. D. E. Knuth e R. W. Moore, "An analysis of alpha-beta pruning", *Artificial Intelligence* 6(4):293–326, 1975. [clássico; valores pela tabela do CPW]
11. Chess Programming Wiki, "Alpha-Beta", "Branching Factor", "Perft Results", "Transposition Table" (seção "Bits Required", J. Gillogly, WCCC 1989). https://www.chessprogramming.org/ [lido: Alpha-Beta e Transposition Table; Perft cruzado com `perft_suite.txt`]
12. A. L. Zobrist, "A new hashing method with application for game playing", Univ. of Wisconsin, Tech. Rep. 88, 1970; reimpresso em *ICCA Journal* 13(2):69–73, 1990. [clássico]
13. FIDE, *Laws of Chess*, edição em vigor desde 1/1/2023, Handbook E.01. https://handbook.fide.com/chapter/E012023 [lido: artigos 5.2, 6.9, 9.2, 9.3 e 9.6]
14. Chess Programming Wiki, "Repetitions", "Fifty-move Rule", "Graph History Interaction". [via pesquisador]
15. Stockfish (official-stockfish), `search.cpp` e `position.cpp`; Ethereal, `search.c`. Código público, lido para verificar a ordem dos testes de empate, não copiado. [via pesquisador]
16. python-chess, `has_insufficient_material`. https://github.com/niklasf/python-chess [via pesquisador]
17. official-stockfish, `WDL_model`, `nnue-pytorch` (`nnue.py`, `config.py`); J. Wiśniewski, Bullet. Constantes citadas como contexto: código GPL e MIT. [via pesquisador]
18. Lichess, "Open Database". https://database.lichess.org/ [via pesquisador; tamanhos pelo cabeçalho HTTP]
19. E. A. Heinz, *Scalable Search in Computer Chess*, Vieweg, 2000. [clássico; **não lido**; só resumo de busca]
20. Documentos do projeto: `docs/elo.md`; `tools/medicoes/logs/fase0-sanidade-sprt.log`; `tools/avaliacao/ajustar.py`; `docs/matematica.md`; `docs/arquitetura.md` e `docs/adr/`; `docs/grill-report-2026-12-20.md`.
