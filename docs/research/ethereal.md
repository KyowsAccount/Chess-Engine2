# Ethereal

- **Repositório:** https://github.com/AndyGrant/Ethereal (autor: Andrew Grant)
- **Licença:** GPL-3.0 (SPDX `GPL-3.0`, lido da API de licença do GitHub)
- **Linguagem:** C
- **Versão/commit estudado:** HEAD de `master`, commit `0e47e9b`. Versão no código: `VERSION_ID "14.40"` (src/uci.h). Última tag no GitHub: v14.00. Último push: 2024-08-20. Pesquisa em 2026-12-17.
- **Elo CCRL (verificado nas listas):**
  - Blitz (lista 404): #31, 14.25 64-bit 8CPU, 3724 +8/-8, 6403 partidas. https://computerchess.org.uk/ccrl/404/
  - 40/15 (lista 4040): #38, 14.25 64-bit 4CPU, 3599 +8/-8, 4364 partidas. https://computerchess.org.uk/ccrl/4040/
  - FRC (lista 404FRC): #25, 14.25, 3974 +6/-6, 13379 partidas. https://computerchess.org.uk/ccrl/404FRC/
  - Ressalva: os números são da 14.25, que é build com NNUE (comercial desde a 13, segundo CPW). Não há prova de que o código do repositório reproduza essa força.

## Vantagens que merecem ser incorporadas

Os ganhos "(~N elo)" abaixo são comentários no código de src/search.c (https://raw.githubusercontent.com/AndyGrant/Ethereal/master/src/search.c). São estimativas do autor, não medições independentes.

**Busca**
- Lance nulo: se a posição está tão boa que um lance extra do adversário não muda o resultado, poda o nó. Comentário no código: ~93 elo. Custo: baixo. Pré-requisito: busca alfa-beta com TT (o Mapinguari já tem).
- Reduções tardias (LMR): lances tardios e quietos são buscados com profundidade menor. Comentário: ~249 elo (quiet LMR). Custo: médio. Pré-requisito: boa ordenação de lances, senão a redução erra demais.
- Poda de beta / futilidade reversa: nó estático muito acima de beta é cortado. Comentário: ~32 elo. Custo: baixo.
- Poda de futilidade e contagem de lances: lances quietos são descartados quando a avaliação está longe de alfa. Comentários: ~3 a ~175 elo, conforme o passo. Custo: baixo. Pré-requisito: avaliação estática.
- Poda SEE: poda capturas com troca perdedora. Comentário: ~42 elo. Custo: médio (exige SEE).
- ProbCut: corte antecipado com captura boa verificada em busca rasa. Comentário: ~9 elo. Custo: médio.
- Extensão singular: estende um lance quando só ele passa por uma busca reduzida. Ganho: não verificado. Custo: alto.
- Janelas de aspiração: busca na janela estreita em torno do score anterior. Lista da CPW, ganho: não verificado. Custo: baixo.

**Ordenação de lances**
- Killers e heurística de histórico: lances quietos que causaram corte ganham prioridade. Listados na CPW (https://www.chessprogramming.org/Ethereal). Ganho: não verificado. Custo: baixo.
- Atualização de histórico em fail-high: comentário no código cita ~760 elo. Número suspeito, pois inclui o efeito de todo o sistema de histórico. Tratar como não verificado. Custo: baixo.

**Avaliação e ajuste automático (Texel)**
- Método de Texel: ajusta os pesos da avaliação minimizando o erro entre a pontuação e o resultado real das partidas, com função sigmoide. Uma partida de referência do próprio Texel (32 000 partidas a 1+0.08) rendeu 99,6 Elo no acumulado de ajustes. https://www.chessprogramming.org/Texel%27s_Tuning_Method
- Grant usa regressão logística com AdaGrad para ajustar a avaliação (CPW, Ethereal, 12.50). Ganho desse ajuste no Ethereal: não verificado. Custo: médio (precisa de base de posições com resultado). Pré-requisito: avaliação com pesos parametrizados.

**NNUE**
- Rede neural de avaliação. Grant passou a vender a versão com NNUE; o README diz que o NNUE tornou o projeto comercial (https://github.com/AndyGrant/Ethereal). Ganho: não verificado. Custo: alto (treino com bilhões de posições e GPU; o Mapinguari não tem GPU). Recomendação: fora de escopo agora.

**Transposição (TT)**
- Não há dado verificado sobre o TT do Ethereal. Não citar ganho.

**Paralelismo**
- Lazy SMP desde a 8.60 (CPW). Ganho: não verificado. Custo: médio, com 4 núcleos é viável. Pré-requisito: TT segura para threads.

**Testes**
- OpenBench é o servidor de testes distribuídos do autor (README). Para uma máquina só, o equivalente é um teste SPRT local (ex.: fastchess, que o usuário quer instalar). Custo: alto se for montar o servidor; baixo se for local.

## Desvantagens a evitar
- A força atual vem de NNUE comercial treinada em bilhões de posições. Sem GPU, não reproduzível aqui.
- Os ganhos de busca são estimativas do autor em comentários de código, não medições. Medir no Mapinguari antes de confiar.
- O repositório parou em 2024-08-20 e o código (14.40) não bate com a última tag (v14.00). Não assumir que o código do repo é a versão da lista CCRL.
- Texel exige uma base de posições com resultado e tempo de cálculo. Só vale depois de a avaliação estar parametrizada.

## Licença e clean-room
- GPL-3.0. O Mapinguari é MIT, então não pode copiar código, tabelas de constantes ou parâmetros afinados do Ethereal.
- Pode reimplementar as IDEIAS (lance nulo, LMR, futilidade, Texel) com código próprio, escrito a partir de descrições em prosa e de testes próprios.
- Não copiar os valores de margem, as fórmulas de LMR nem os pesos afinados de src/.

## Fontes consultadas
- Repositório: https://github.com/AndyGrant/Ethereal
- README (raw): https://raw.githubusercontent.com/AndyGrant/Ethereal/master/README.md
- Licença (API): https://api.github.com/repos/AndyGrant/Ethereal/license
- Código busca: https://raw.githubusercontent.com/AndyGrant/Ethereal/master/src/search.c
- Versão: https://raw.githubusercontent.com/AndyGrant/Ethereal/master/src/uci.h
- CPW Ethereal: https://www.chessprogramming.org/Ethereal
- CPW Texel: https://www.chessprogramming.org/Texel%27s_Tuning_Method
- CCRL: https://computerchess.org.uk/ccrl/404/ · https://computerchess.org.uk/ccrl/4040/ · https://computerchess.org.uk/ccrl/404FRC/
