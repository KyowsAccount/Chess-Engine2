# Koivisto

- **Repositório:** https://github.com/Luecx/Koivisto (dono: Luecx, Finn Eggers; autor principal com Kim Kåhre)
- **Licença:** GPL-3.0 (SPDX `GPL-3.0`, lido da API do GitHub em 2026-12-17)
- **Linguagem:** C++ (UCI, sem interface gráfica)
- **Versão/commit estudado:** README e wiki atuais; último push no repositório em 2024-07-24. Versões citadas: 5.0 (jul/2021, primeira NNUE), 5.9 (2 camadas), 7.11 (meia-rede relativa ao rei), 8.0 (teste CCRL de 2022).
- **Elo CCRL 40/15:** Koivisto 8.0 = 3421 (1 CPU) e 3479 (4 CPUs), cálculo de 9/abr/2022, 1.372.089 partidas (Bayeselo). Fonte: https://talkchess.com/viewtopic.php?p=924356 (post do testador CCRL). Não conferido na página oficial da CCRL. Um site secundário (rankred) cita 3466 sem data: **não verificado**.

## Vantagens que merecem ser incorporadas

- **Busca:** a lista de técnicas da CPW para o Koivisto traz PVS, tabela de transposição, iterative deepening, aspiration windows e Lazy SMP. Ganho em Elo: **não verificado**. Custo: médio (Lazy SMP exige TT compartilhada segura e 4 threads). Pré-requisito: TT com trava ou sem trava consistente.
- **Treino de rede com dados próprios:** o autor gerou ~1,5 M partidas de autojogo, extraiu posições e treinou um tuner escrito do zero. Primeiro resultado: NNUE 5.0 = **+103,93 ± 5,74 Elo** contra o master (10.240 partidas, 10+0,1 s, 1 thread), https://talkchess.com/viewtopic.php?p=898550. Custo: alto. Pré-requisito: gerador de dados e tuner próprio.
- **Filtragem de posições:** o primeiro treino ganhou só +40 Elo por causa de um filtro errado, corrigido depois. Lição: validar o filtro de dados antes de culpar a arquitetura. Ganho: mesmo post acima. Custo: baixo (é uma checagem). Pré-requisito: pipeline de dados.
- **Dados de terceiros:** rede treinada em 100 M posições de dados do Ethereal (cedidos por Andrew Grant) ficou ~+150 Elo acima do master, mesmo link. Ganho medido em autojogo. Custo: médio. Pré-requisito: verificar a licença dos dados antes de usar.
- **Arquitetura NNUE (wiki Evaluation, https://github.com/Luecx/Koivisto/wiki/Evaluation):** entrada de 12.288 posições por lado (16 grupos de rei, espelhados verticalmente), duas camadas, acumuladores atualizados incrementalmente a cada lance, uma camada densa final. Ganho em Elo: **não verificado** nesta fonte. Custo: alto (exige inferência incremental e SIMD). Pré-requisito: tabela de atualização de acumulador e vetorização AVX2.
- **Paralelismo (CPW):** Lazy SMP listado na página do Koivisto. Ganho: **não verificado**. Custo: médio.
- **Treinador CUDA (CudAD, https://github.com/Luecx/CudAD):** rede neural em CUDA para o Koivisto. Exige CUDA Toolkit, CMake e Visual Studio (`cl` no PATH). Custo: **inviável** aqui, pois o Mapinguari não tem GPU útil.

## Desvantagens a evitar

- O próprio autor diz que a etapa de geração de dados é um "privilégio" de projetos com muitos recursos. Com 4 núcleos e sem GPU, o treino de NNUE do zero fica lento.
- A inferência usa intrínsecos AVX2 (`_mm256_*`). Sem AVX2, a rede não roda na velocidade planejada.
- Os números de Elo do Koivisto vêm de testes com um build específico. Um build diferente pode mudar o resultado.
- Não consegui confirmar pelas fontes primárias as reduções, poda e extensões do Koivisto (LMR, null move, singular, history). A página da wiki de busca e o código-fonte não estavam acessíveis (a API do GitHub atingiu o limite). Tratar isso como **não verificado**.

## Licença e clean-room

- O Koivisto é **GPL-3.0** e o Mapinguari é **MIT**. Não copiar código, tabelas de índices (`kingSquareIndex`, `index`) nem pesos ou constantes afinadas.
- Reimplementar só as ideias (agrupar o rei em faixas, acumulador incremental, filtro de dados) com código próprio e documentar a origem da ideia.
- Dados de treino de terceiros têm licença própria. Confirmar antes de usar.

## Fontes consultadas

- https://github.com/Luecx/Koivisto (README; API: `/repos/Luecx/Koivisto`, `/license`)
- https://github.com/Luecx/Koivisto/wiki/Evaluation (arquitetura NNUE)
- https://github.com/Luecx/CudAD (treinador CUDA)
- https://talkchess.com/viewtopic.php?p=898550 (anúncio do Koivisto 5.0, +103,93 Elo)
- https://talkchess.com/viewtopic.php?p=924356 (CCRL 40/15, Koivisto 8.0)
- https://www.chessprogramming.org/Koivisto (lista de técnicas de busca)
- https://www.rankred.com/chess-engines/ (3466, secundário, não verificado)
- https://talkchess.com/viewtopic.php?p=900073 (Koivisto 6.0; só trecho de busca, não verificado)
