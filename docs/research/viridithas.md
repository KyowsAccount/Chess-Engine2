# Viridithas

- **Repositório:** https://github.com/cosmobobak/viridithas (autor: cosmobobak; README: "A superhuman chess engine.")
- **Licença:** AGPL-3.0 (`spdx_id` = `AGPL-3.0`, lido da API `/license`; README: `AGPL-3.0-only`). Versões até 20.0.0 eram MIT, segundo o README.
- **Linguagem:** Rust (Cargo.toml). Usa C para tablebases (Pyrrhic/Fathom).
- **Versão/commit estudado:** 21.0.0, commit `976673b` (2026-11-28), clone raso do branch `master`. Data da nota: 2026-12-17.
- **Elo CCRL 40/15:** Viridithas 20.0.0 64-bit 4CPU = 3632 (+14/-14), 1128 partidas, página datada de 14/12/2026: https://www.computerchess.org.uk/ccrl/4040/ . A versão 21.0.0 não aparece nessa lista (não verificado). Escala CCRL, não comparável direto ao UCI_Elo do Stockfish.

## Vantagens que merecem ser incorporadas

**Busca**
- *Reduções de LMR com muitos ajustes* (melhor reduzir menos em nós PV, em nós de corte, em movimentos de check e quando a eval estática está longe do esperado). Por que: reduz o trabalho onde a chance de corte é baixa. Ganho: não verificado. Custo: baixo. Pré-requisito: ordenação de lances com histórico.
- *Poda de nulo com verificação* (busca de verificação com nulo desligado em profundidade alta). Por que: evita erros de zugzwang. Ganho: não verificado. Custo: baixo. Pré-requisito: busca com profundidade e TT.
- *ProbCut adaptativo* (corte com busca reduzida, usando a qsearch como guia). Ganho: não verificado. Custo: médio.
- *Extensão singular* com extensão dupla e multi-corte. Por que: estende lances que são únicos. Ganho: não verificado. Custo: médio. Pré-requisito: TT confiável e busca de exclusão.
- *Razoring, poda por eval estática (RFP) e poda por futilidade* (com margens que dependem de melhora). Custo: baixo, são podas simples.
- *Poda de lances tardios, poda por histórico e poda SEE* (corte por SEE separado para lances táticos e quietos). Custo: baixo. Pré-requisito: histórico e SEE.

**Ordenação**
- *Tabelas de histórico* separadas para lances quietos, táticos e de continuação. Por que: ordena lances que costumam causar corte. Ganho: não verificado. Custo: baixo a médio.
- *Histórico de correção* (ajusta a eval estática por padrão de peões, com limite). Por que: corrige o viés da eval clássica. Ganho: não verificado. Custo: baixo. Pré-requisito: eval com erro sistemático.

**NNUE**
- *Transformador de características com buckets de rei* e pesos PSQT separados (um atalho que soma uma parte linear). Por que: separa os pesos por posição do rei. Ganho: não verificado. Custo: alto. Pré-requisito: treino e geração de dados.
- *Atualização incremental do acumulador*, inclusive características de pawn-pawn e de ameaças. Custo: alto.
- *Ativação ReLU ao quadrado* em vez de ReLU linear: viri49 deu +35.8 ±11.6 Elo contra viri44 (link: https://github.com/cosmobobak/viridithas/blob/master/notes/networkhistory.txt). Custo: baixo. Ganho verificado (interno, não CCRL).
- *Quantização* (inteiros com SIMD). Custo: médio.

**Treino e dados**
- *Autojogo sem livro de abertura*: lances aleatórios com filtro SEE para variar as posições. Custo: médio. Pré-requisito: motor estável e geração de dados.
- *Ciclo de gerações de redes* (cada geração reanalisa os dados e mistura ~20–40% de foco em WDL). Ganhos registrados no arquivo networkhistory.txt: viri11 ~20 Elo, viri12 +50, viri16 +111.6 ±18.4 contra viri14. Custo: alto. Pré-requisito: CPU de treino (sem GPU é o gargalo).
- *Lição de dados*: viri37 e viri38 caíram com −58 e −88 Elo porque o datagen tinha um bug com lances ruidosos (link acima). Custo: nulo, só checar.

**TT e paralelismo**
- *Lazy SMP*: a thread principal e os helpers rodam a mesma busca com TT compartilhada (src/search.rs, comentário sobre Lazy SMP). Custo: médio. Pré-requisito: TT segura para threads.

## Desvantagens a evitar
- NNUE exige pipeline de dados e treino inteiro (centenas de milhões de posições, como os 450M e 1.35B citados no networkhistory). Sem GPU, com 4 núcleos e 15 GB, isso é inviável por ora.
- Os ganhos de NNUE vêm do treino em volume; uma eval clássica bem afinada rende menos, mas cabe no hardware.
- O autor diz que usar `improving` no LMR "não deveria funcionar" (opinião, sem número). Não tratar como verdade.
- A própria árvore do Viridithas mostra regressões (viri15, viri34, viri38) que só apareceram com teste SPRT. Testar cada mudança.

## Licença e clean-room
- AGPL-3.0 para o código atual. O Mapinguari é MIT: não copiar código, comentários, tabelas nem constantes. Só reimplementar as ideias a partir desta nota, com código próprio.
- Os pesos das redes são CC0 (README), mas não usar a rede do Viridithas: ela treinou com dados do próprio motor e o Mapinguari precisa dos próprios.
- Quem implementar deve trabalhar a partir desta nota, não do código-fonte aberto.

## Fontes consultadas
- README: https://github.com/cosmobobak/viridithas/blob/master/README.md
- LICENSE (API): https://api.github.com/repos/cosmobobak/viridithas/license
- Histórico de redes: https://github.com/cosmobobak/viridithas/blob/master/notes/networkhistory.txt
- Busca (src/search.rs): https://github.com/cosmobobak/viridithas/blob/master/src/search.rs
- CCRL 40/15: https://www.computerchess.org.uk/ccrl/4040/
- Redes (repo separado): https://github.com/cosmobobak/viridithas-networks
- Resultados de Elo por versão no GitHub: não consultados (API com limite de taxa).
- Firecrawl: 0 chamadas. Busca web nativa: 2 consultas.
