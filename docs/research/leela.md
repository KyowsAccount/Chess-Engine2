# Leela Chess Zero

- **Repositório:** github.com/LeelaChessZero/lc0 (organização LeelaChessZero, repo lc0). Site: lczero.org.
- **Licença:** GPL-3.0 (spdx_id `GPL-3.0`, lido da API do GitHub em 2026-12-17). Exceções para bibliotecas de GPU: não verificadas (não li o COPYING nem as dependências).
- **Linguagem:** C++ no núcleo; treino em Python; cliente de treino em Go (segundo a página de visão geral do projeto).
- **Versão estudada:** último release v0.32.1 (publicado em 2025-11-23); commit lido na master: 33195d5 (2026-12-10).
- **Elo:** lista CCRL Blitz, Lc0 0.29.0 com rede w753723 em GPU RTX 2080: 3697 (posição 48). Fonte: https://computerchess.org.uk/ccrl/404/ . Atenção: é rating com GPU, não se aplica ao Mapinguari em CPU, e a escala CCRL não é a do UCI_Elo. Número de partidas da linha (3258) não confirmado.

## Vantagens que merecem ser incorporadas

- **Política como ordenação de lances.** A rede devolve uma distribuição sobre os lances; a busca testa primeiro os mais prováveis. Por que funciona: é a ordenação clássica, mas aprendida. Ganho: não verificado. Custo: alto. Pré-requisito: inferência de rede em CPU e pesos com licença clara.
- **Modelo de lances humanos (Maia).** Rede treinada para prever o lance que um humano jogaria, em faixas de 600 a 2600 da escala Lichess, e não o lance ótimo. Por que serve: é a base da Fase 4 do projeto. Ganho: não verificado. Custo: alto. Pré-requisito: a rede acima e partidas humanas com licença de uso. Fonte: https://www.maiachess.com/ .
- **Alvo de política vindo da busca.** O treino usa a distribuição de visitas da busca como alvo, mais rica que o lance final. Por que funciona: ensina a rede o que a busca descobriu. Ganho: não verificado. Custo: alto. Pré-requisito: rede e self-play. Fonte: https://lczero.org/dev/overview .
- **Filtro de dados de treino (rescorer).** Um componente reavalia posições com tablebases Syzygy e detecta lances de erro intencional antes de gravar o dado. Por que funciona: dado ruim contamina a rede. Ganho: não verificado. Custo: baixo a médio como ideia. Pré-requisito: tablebases Syzygy. Fonte: https://lczero.org/dev/overview .
- **Cabeça de vitória, empate e derrota (WDL).** A avaliação vira três probabilidades, não um número, separando empates. Ganho: não verificado. Custo: alto, pois depende de rede. Pré-requisito: rede.

Conclusão: sem rede, nada disso se aplica direto ao alfa-beta do Mapinguari. A única ideia de custo menor é o filtro de dados, que exige tablebases.

## Desvantagens a evitar (inclua o que exige GPU)

- **Treino: exige GPU e muitos voluntários.** O projeto é distribuído: clientes jogam a rede contra si mesmos, enviam partidas, e servidores treinam. Com 4 núcleos de CPU e sem GPU, é inviável. Fonte: https://lczero.org/dev/overview .
- **Inferência: o caminho principal é GPU.** Há uma página oficial sobre rodar em CPU Intel (Haswell ou posterior), não lida. Velocidade em CPU: não medida.
- **Tamanho da rede.** A topologia tem blocos residuais com canais, com redes típicas de dezenas de blocos e centenas de canais (https://lczero.org/dev/backend/nn). Custo de memória e de cálculo é alto; roda lenta sem GPU (estimativa, não medida).
- **MCTS não substitui alfa-beta.** O lc0 usa PUCT com avaliação por rede em lotes. Trocar a busca do Mapinguari por MCTS é outro projeto. Fonte: https://arxiv.org/abs/1712.01815 (AlphaZero).
- **Arquitetura atual: conflito não resolvido.** A página de topologia lida descreve torre residual com SE. Um resumo de busca cita transformers (arXiv 2409.12272), mas não li o artigo. Marcar como não verificado.
- **Licença dos pesos e dos dados.** Pesos de redes e partidas humanas podem ter licenças próprias. Não verificado.

## Licença e clean-room

- GPL-3.0 é incompatível com o MIT do Mapinguari se houver cópia de código. Só reimplementar ideias com código próprio, a partir de descrições (documentação e artigos).
- Não abri código-fonte do lc0. Só documentação e resumos.
- Exceções para bibliotecas NVIDIA: não verificadas.

## Fontes consultadas

- API GitHub: https://api.github.com/repos/LeelaChessZero/lc0 (licença, release, commit).
- https://lczero.org/dev/backend/nn (topologia da rede).
- https://lczero.org/dev/overview (componentes e treino distribuído).
- https://lczero.org/blog/2018/10/lc0-training (histórico de treino, 2018).
- https://computerchess.org.uk/ccrl/404/ (CCRL Blitz).
- https://www.maiachess.com/ (Maia).
- https://arxiv.org/abs/1712.01815 (AlphaZero; lido pela API do arXiv, não pelo alphaXiv).
- https://arxiv.org/pdf/2409.12272 (só resumo de busca, não lido).
- https://draft.lczero.org/dev/lc0/search/alphazero (só encontrado, não lido).
