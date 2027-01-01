# PEXT/PDEP além da tabela de 16 bits: o que o artigo de Sturtevant traz para o Mapinguari

31/12/2026, sobre a `main` em `9371628`. Cada afirmação leva uma marca: **[Artigo]**, **[Mapinguari]** (contado ou provado neste código) ou **[Hipótese]**.

## Conclusão

1. **O artigo não traz outro uso de PEXT/PDEP que valha a pena no nosso xadrez.** O equivalente dele aqui é a tabela de ataques, e essa já está na `main` (ADR 0009).
2. **A leitura mostrou dois desperdícios no nosso código, sem relação com BMI2.** Os protótipos A e B tiram os dois com a mesma árvore de busca, e serviriam também ao site, porque são C++ comum.
3. **Falta medir a velocidade.** Aqui só contei trabalho e provei equivalência. Nenhum benchmark rodou neste PC.

## 1. O artigo

Sturtevant, *An Efficient Chinese Checkers Implementation: Ranking, Bitboards, and BMI2 pext and pdep Instructions*, Computers and Games 2022 ([PDF](https://webdocs.cs.ualberta.ca/~nathanst/papers/sturtevant2022ccbitboard.pdf), [vídeo](https://www.youtube.com/watch?v=PwEpX9FJHpE)). Li o texto do artigo em trechos e só partes da transcrição do vídeo; os números abaixo são do artigo.

- **Estado:** um inteiro de 64 bits por jogador, 49 casas num tabuleiro 7×7.
- **Passo:** `~tabuleiro & vizinhos[casa]`.
- **Salto:** PEXT tira os bits das casas puladas e, do tabuleiro invertido, os das casas de chegada. Um AND testa todas as direções de uma vez, e PDEP devolve as chegadas ao tabuleiro. Repete até não surgir casa nova.
- **Jogar e desfazer:** o lance é um inteiro com dois bits, e um XOR faz as duas coisas.
- **Ranking:** cada posição vira um número único, usado como índice na memória do solucionador.

Tabela 1 do artigo, 7×7 com 3 peças, em microssegundos:

| Operação | Vetores | Bitboard + BMI2 | Bitboard sem BMI2 |
|---|---:|---:|---:|
| Gerar + jogar + desfazer | 235.388 | 25.555 (**9,2×**) | 345.085 (1,5× mais lento) |
| Achar o vencedor | 3.611 | 2.127 (1,7×) | 2.123 |
| Ranking, jogador 1 | 5.455 | 3.095 (1,8×) | 3.097 |
| Ranking, jogador 2 | 20.744 | 3.508 (5,9×) | 77.082 |

Condições: notebook Intel Core i9 de 8 núcleos a 2,3 GHz, C++ com `-O3`. A comparação é contra **vetores com busca em profundidade**. No programa completo, o ganho caiu para 2× (4 peças) e 2,8× (3 peças).

**Por que não vale para nós:** o Mapinguari já usa bitboards e consulta direta à tabela. Partimos de onde o artigo chega.

## 2. A conta da tabela de ataques

Com $O$ = casas ocupadas, $m$ = casas que podem barrar e $r$ = raios inteiros:

$$
i = \operatorname{PEXT}(O, m),\qquad T[i] = \operatorname{PEXT}(A(O), r),\qquad A(O) = \operatorname{PDEP}(T[i], r)
$$

- **Índice:** PEXT leva os $2^{|m|}$ subconjuntos de $m$ a $0 \dots 2^{|m|}-1$, um para um. Não há colisão nem buraco.
- **Reconstrução:** $\operatorname{PDEP}(\operatorname{PEXT}(A,r),r) = A \mathbin{\&} r = A$, porque $A \subseteq r$.
- **16 bits bastam:** $|r| \le 14$ na torre e $\le 13$ no bispo.

```mermaid
flowchart LR
  O["ocupadas"] -->|PEXT com m| I["índice"] --> T[("uint16 T")] -->|PDEP com r| A["ataque"]
```

| | Entradas | 64 bits | 16 bits |
|---|---:|---:|---:|
| Torres | 102.400 | 819.200 | 204.800 |
| Bispos | 5.248 | 41.984 | 10.496 |
| **Total** | **107.648** | **861.184 bytes (841 KiB)** | **215.296 bytes (210,25 KiB)** |

**[Mapinguari]** Provado nas 1.119.744 ocupações dos raios (teste `attacks`).

**Cache.** Uma linha de 64 bytes leva 8 ataques de 64 bits ou 32 de 16 bits, e a tabela inteira passa a caber nos 256 KiB de L2 do i3. **[Hipótese]** Isso explicaria o ganho, mas não medi cache. O preço é o PDEP: 3 ciclos a mais de espera por consulta onde ele é rápido. O saldo da compactação sozinha no i3 foi pequeno: +0,76% [+0,31; +1,21] em ciclos.

## 3. Processadores

Espera (do operando da máscara) e intervalo, em ciclos, do uops.info ([PEXT](https://uops.info/html-instr/PEXT_R64_R64_R64.html), [PDEP](https://uops.info/html-instr/PDEP_R64_R64_R64.html)):

| | PEXT | PDEP | Indicado |
|---|---|---|---|
| Intel Coffee Lake (i3-9100) | 3 / 1 | 3 / 1 ¹ | BMI2: +2,67% medido |
| AMD Zen 3 (Ryzen 5 5600X) | 3 / 1 | 3 / 1 ² | BMI2, falta medir |
| AMD Zen 2 | 18 / 19 | 18 / 19 | Magic |

¹ Não li a linha do Coffee Lake para o PDEP; a do Kaby Lake, mesma família, dá intervalo 1. ² Pela documentação da AMD citada na página.

- **Zen 2, ordem de grandeza [Hipótese]:** 14,7 consultas por nó (seção 4) × (19 + 19) ciclos dão uns 560 ciclos por nó. A 2 milhões de nós/s e 4 GHz, um nó inteiro custa uns 2.000.
- **O Stockfish faz igual:** [`entry_x86.cpp`](https://github.com/official-stockfish/Stockfish/blob/master/src/universal/entry_x86.cpp) escolhe o motor ao abrir e evita o BMI2 em Excavator, Zen, Zen+ e Zen 2. O nosso só recusa CPU **sem** BMI2: num Zen 2 ele abre e roda devagar.
- **WebAssembly** não tem PEXT nem PDEP. O artigo mostra o risco de imitá-las (1,5× mais lento), e a Astra mediu cerca de −17% no nosso site. Magic fica.

## 4. Para onde vão as consultas de ataque

**[Mapinguari]** Contadores numa cópia do código, `bench` padrão: 79.631 nós, 1.170.102 consultas de torre ou bispo, 14,7 por nó.

| Lugar | Consultas | Parte |
|---|---:|---:|
| Geração de lances legais | 473.063 | 40% |
| `in_check()` | 300.402 | 26% |
| SEE (trocas) | 233.782 | 20% |
| Bônus de ameaça na ordenação | 162.837 | 14% |

O motor BMI2 acelera **todas** elas, e o ganho total foi de 2,67%. Outra tabela disputaria só o que sobrou disso. Fazer menos trabalho tem mais espaço:

- **Quiescência:** gera 542.234 lances e aproveita só as 60.166 capturas e promoções. **89% são jogados fora.**
- **Lances desfeitos na hora:** de 118.088 lances executados, 40.027 (**34%**) são desfeitos logo depois pela poda de futilidade. Cada um copia o acumulador da G3 duas vezes (768 bytes por cópia) e ainda atualiza a rede, só para saber se o lance dá xeque.

## 5. Protótipos

Ficam em patches, fora do motor oficial.

**A. Gerar só capturas na quiescência.** O mesmo gerador, com `target = theirs`:

```cpp
if (in_check) generate_legal(pos, list);
else generate_captures(pos, list);   // mesma ordem relativa
```

**B. Saber se dá xeque antes de jogar.** `quiet_gives_check(m)` olha o ataque da peça, o xeque descoberto e o roque sem mexer no tabuleiro. O lance podado nem chega a ser executado.

| `bench` | Atual | Com A e B |
|---|---:|---:|
| Nós | 79.631 | **79.631** |
| Lances gerados na quiescência fora de xeque | 542.234 | 60.166 (−89%) |
| Lances executados | 118.088 | 78.061 (−34%) |
| Consultas de ataque | 1.170.102 | 1.051.879 (−10%) |

**Prova:** `equivalencia.cpp` comparou as funções novas com as antigas em 1.819.305 capturas/promoções e 10.516.561 lances quietos (203.178 com xeque), a partir das 6 posições clássicas de perft e de 1.266 posições táticas: **0 divergências**. A referência da busca com a G3 também bate (`search_baseline.sh check rede`).

**Não medido:** NPS, tempo, memória e cache. A redução de trabalho não diz quanto a velocidade sobe.

## 6. Classificação

| Proposta | Situação | Motivo |
|---|---|---|
| PEXT/PDEP de 16 bits no motor nativo | **Recomendada, já feita** | medida no i3 e no EPYC |
| Magic no site, ARM e motor genérico | **Recomendada, já é assim** | sem PEXT ou com PEXT lento |
| A. Só capturas na quiescência | **Recomendada para medir primeiro** | 89% do trabalho some; serve ao site |
| B. Xeque antes de jogar | **Recomendada para medir primeiro** | 34% dos lances executados somem; serve ao site |
| Calcular "em xeque" uma vez por nó | Experimental | `in_check()` se repete na mesma posição |
| SEE que para cedo | Experimental | a busca só usa o sinal do resultado |
| Escolher o motor ao abrir, como o Stockfish | Experimental | um executável só e proteção no Zen 2; mais complexo |
| Ranking com índice denso | Experimental, outro assunto | só serviria a tabelas de finais, como rei e peão contra rei |
| PEXT/PDEP dos saltos em cavalo, rei e peão | **Descartada** | já é uma leitura de tabela ou um deslocamento |
| Lance como XOR de dois bits | **Descartada** | jogar também muda casas, chave, roque e rede |
| PEXT dentro do SEE | **Descartada** | já entra pela consulta de ataques |
| PEXT imitado no WebAssembly | **Descartada** | cerca de 17% mais lento |
| Tabela de 8 bits | **Descartada** | −4,17% em ciclos no i3 |

## 7. Repetir

```bash
git apply docs/research/pext-pdep-sturtevant/prototipo-AB.diff   # ou -A, ou -B
cmake -S engine -B build/proto -G Ninja && cmake --build build/proto --target chess_engine
build/proto/chess_engine bench                                   # 79631 nós
git apply -R docs/research/pext-pdep-sturtevant/prototipo-AB.diff
py tools/medicoes/bmi2.py medir docs/research/dados/bmi2/novas-90.json 10 saida.csv magic=<atual> proto=<protótipo>
py tools/medicoes/bmi2.py blocos magic saida.csv
```

Medir A, B e AB separados, no motor genérico e no BMI2, num PC livre. Se confirmar, repetir no WebAssembly.
