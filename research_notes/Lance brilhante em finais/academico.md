# Detecção de lances brilhantes e falhas da classificação por probabilidade de vitória em finais

## Quem escreveu o artigo de 2024

### Takeaway
O artigo de 2024 sobre "brilhante" é de Kamron Zaidi e Michael Guerzhoy (Universidade de Toronto), não de Guzdial. Ele usa features da árvore de busca de engines (Leela e Maia) em diferentes números de nós, e não só a probabilidade de vitória.

### Cited Findings
- Título: "Predicting User Perception of Move Brilliance in Chess", arXiv:2406.11895, submetido em 14 jun 2024 — [arXiv](https://arxiv.org/abs/2406.11895)
- Rede neural sobre a saída de uma engine e features que descrevem a forma da árvore de jogo; acurácia de 79% (com base de 50%), PPV de 83% e NPV de 75% — [arXiv abstract](https://arxiv.org/abs/2406.11895)
- Lances "brilhantes" percebidos por humanos não são apenas o melhor lance; um lance tem mais chance de ser previsto como brilhante quando uma engine mais fraca o considera de qualidade inferior (para a mesma avaliação de uma engine mais forte) — [arXiv abstract](https://arxiv.org/abs/2406.11895)
- Features extraídas de Leela e Maia, variando o número de nós: forma (largura e altura) de subárvores dentro da árvore de jogo — [Say Chess, 2025-03-23 (resumo de estudo)](https://saychess.substack.com/p/finding-brilliant-moves-with-engines)
- Secundário (não verificado no PDF): 624 estudos da Lichess, rotulados com `!!` e `!` (820 brilhantes, 1.637 bons, 4.518 outros); probabilidade de vitória sozinha atinge 61%, contra 79% do modelo completo — [chess.com.puter MOVE_CLASSIFICATION.md](https://github.com/reynoldsnlp/chess.com.puter/blob/main/MOVE_CLASSIFICATION.md)

### Inferences
- Para o app, o sinal de "brilhante" não é só ganho de vitória. Um sinal forte é a diferença entre o lance e o que engines mais fracas veem como alternativa. Isso sugere um filtro: um lance que é único e contra-intuitivo, mas só em finais muito simplificadas, pode não ser brilhante, e sim óbvio ou forçado.
- Os números de 79% e 61% vêm de um rótulo humano (anotações `!!`), não de um critério objetivo. Eles medem concordância com humanos, não correção.

### Gaps
- Não consegui ler o PDF completo, então não confirmei a lista exata de features, a divisão por fase do jogo e a seção de limitações do artigo. Não há evidência de que o artigo trate finais separadamente.
- Os números 624/820/1.637/4.518 e 61% vêm de um repositório secundário, não do artigo.

---

## Como a probabilidade de vitória depende do material e da fase

### Takeaway
Stockfish calcula WDL a partir de uma função logística da avaliação, com parâmetros que dependem do material. O Lichess usa uma fórmula só de centipawns, sem termo de material. Nos dois casos, a mesma diferença em centipawns pode pesar muito diferente numa final, o que causa saturação e classificações enganosas.

### Cited Findings
- Stockfish: com `UCI_ShowWDL`, as probabilidades "dependem da avaliação da engine e do material restante no tabuleiro", e são calculadas por um modelo WDL ajustado a partidas do fishtest — [GitHub official-stockfish/WDL_model](https://github.com/official-stockfish/WDL_model)
- Stockfish: a calibração é feita para que 100 centipawns signifiquem 50% de chance de vencer em autojogo, no controle LTC do fishtest — [GitHub official-stockfish/WDL_model](https://github.com/official-stockfish/WDL_model)
- Modelo WDL: vitória = 1 / (1 + exp(-(x - a)/b)), com a e b dependendo da posição; a versão atual usa o material. A variante proposta troca o material pelo número do lance (`mom`), com a e b como polinômios de grau 3 (8 coeficientes ajustados). Em SF16.1 o modelo ainda normalizava por `p_a(32)` — [DeepWiki WDL_model](https://deepwiki.com/official-stockfish/WDL_model/5-reference) e [GitHub official-stockfish/WDL_model](https://github.com/official-stockfish/WDL_model)
- Lichess: Win% = 50% · 2 / (1 + exp(-0.00368208 · centipawns)). Esta fórmula não tem termo de material nem de fase — [Lichess accuracy page, trecho indexado](https://lichess.org/page/accuracy)
- Lichess: centipawns dependem da avaliação. Perder 300 cp numa posição igual é um grande erro; perder 300 cp numa posição já ganha ou perdida "quase não faz diferença" — [Lichess accuracy page](https://lichess.org/page/accuracy)
- Lichess admite que em posições desequilibradas "a maioria dos lances não muda as chances de vitória de forma relevante", então a precisão pode ficar alta mesmo sem conversão limpa — [Lichess accuracy page](https://lichess.org/page/accuracy)
- Comentário de análise (2026-06-24): o Lichess usa duas métricas derivadas da avaliação, expected score e precisão de lance — [Lichess blog jk_182](https://lichess.org/@/jk_182/blog/comparing-different-ways-to-calculate-accuracy/6aeYnbh8)

### Inferences
- Saturação: com a fórmula de Lichess, em avaliações grandes a curva fica quase plana (conta feita com o coeficiente citado: +500 cp dá cerca de 86% e +700 cp cerca de 93%, um ganho de ~7 pontos para 200 cp). Um lance que perde 200 cp numa posição ganha quase não muda a Win%, e então não deveria ser "brilhante" por ganho de chance. Isso já ajuda a reduzir falsos positivos.
- Material: como o WDL da Stockfish depende do material e o Lichess não, em uma final de poucas peças a mesma avaliação pode ter Win% muito diferente do que se espera. Não encontrei a magnitude exata dessa diferença; é preciso medir com os parâmetros reais.

### Gaps
- Não encontrei os valores ajustados dos coeficientes do WDL da Stockfish por material, nem a versão exata que o app usaria.
- Não encontrei fonte que quantifique o erro da fórmula de Lichess em finais.

---

## Erros da engine em finais: horizonte, fortalezas e tablebases

### Takeaway
Engines podem errar em posições adversariais de finais, mudando o resultado teórico. Tablebases dão o resultado exato para posições com poucas peças e servem como verdade de referência. Não achei fontes sobre fortalezas nem corridas de promoção no escopo pesquisado.

### Cited Findings
- Rosenthal et al., "Discovery of Adversarial Endgame Chess Positions" (arXiv:2612.31237, dezembro de 2026): engines são tratadas como oráculos, mas em posições adversariais escolhem lances que mudam o resultado teórico. Os erros formam aglomerados locais densos, e tablebases servem de verdade de referência — [arXiv abstract](https://arxiv.org/abs/2612.31237)
- O mesmo artigo cita tablebases (Ströhlein, 1970) como forma de eliminar essa fraqueza, e separa os erros em categorias como efeito de horizonte e poda excessiva — [arXiv HTML 2612.31237](https://arxiv.org/html/2612.31237v1)
- Lichess: fórmulas de centipawns são dependentes da posição, por isso "300 centipawns" não tem significado sozinho para um humano — [Lichess accuracy page](https://lichess.org/page/accuracy)

### Inferences
- Efeito de horizonte: em finais, uma engine rasa pode não ver a conversão ou a perda, então o ganho de Win% de um lance pode ser ilusório. Isso favorece um teste de profundidade: se o lance continua bom em uma busca mais funda, a classificação é mais confiável.
- Tablebase como guarda: tablebases dão o resultado exato para posições com poucas peças (o limite de peças não foi verificado nesta pesquisa), e uma consulta permite checar se o lance preserva o resultado teórico. Se o resultado já é o mesmo antes e depois do lance, não há "brilhante" por vitória, e sim um lance correto.
- Regra de "único lance vencedor": um lance só deveria ser brilhante se for o único que preserva o resultado vencedor. Isso é uma hipótese deduzida, não algo que um artigo confirme.

### Gaps
- Não encontrei fonte sobre fortalezas (fortress) nem corrida de peões para promoção especificamente.
- Não encontrei fonte que valide a regra de "único lance vencedor" como filtro para brilhantismo.
- A magnitude exata do efeito de horizonte nas categorias de erro do artigo de 2612.31237 não foi lida; o trecho indexado não trouxe os números.

---

## Recomendação prática (hipótese para o app, não validada)

- Saturação: ao classificar lances, usar a diferença de Win% (fórmula de Lichess) e não só centipawns. Lances com diferença pequena em posições já decididas não deveriam virar "brilhante".
- Material: considerar um limiar de material (ex.: poucas peças) em que a classificação de "brilhante" fica desligada ou exige checagem extra.
- Tablebase: se possível, confirmar com tablebase de até 7 peças antes de rotular como brilhante.
- Busca: exigir que o lance continue o melhor numa busca mais funda, para reduzir efeito de horizonte.
- Próximo passo para validar: medir em partidas reais do app quantos rótulos "brilhante" caem em finais com menos de N peças e ver quantos mudam com tablebase.

---

## Fontes consultadas

- [arXiv 2406.11895 (Zaidi e Guerzhoy)](https://arxiv.org/abs/2406.11895)
- [arXiv 2612.31237 (Rosenthal et al.)](https://arxiv.org/abs/2612.31237) e [HTML](https://arxiv.org/html/2612.31237v1)
- [official-stockfish/WDL_model](https://github.com/official-stockfish/WDL_model)
- [DeepWiki WDL_model, referência](https://deepwiki.com/official-stockfish/WDL_model/5-reference)
- [Lichess Accuracy metric](https://lichess.org/page/accuracy)
- [Say Chess, Finding Brilliant Moves with Engines](https://saychess.substack.com/p/finding-brilliant-moves-with-engines)
- [chess.com.puter MOVE_CLASSIFICATION.md (secundário)](https://github.com/reynoldsnlp/chess.com.puter/blob/main/MOVE_CLASSIFICATION.md)

Pendências: a lista de features e as limitações do artigo de 2024 não foram lidas no PDF; os coeficientes do WDL por material não foram obtidos; sobre fortalezas e corridas de promoção não há fonte nesta pesquisa.
