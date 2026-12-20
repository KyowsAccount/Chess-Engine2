# Reflexão da Fase 1: estudo das engines

Escrita em 2026-12-17, antes de pedir qualquer pesquisa. Ponto de partida do Mapinguari: C++17, alfa-beta com tabela de transposição, PVS e repetição; **sem** lance nulo, LMR, killers, history, aspiration, futility, singular, probcut, SEE, Lazy SMP nem NNUE; ≈ 2018 ±50 na escala `UCI_Elo` do Stockfish 19 (`docs/elo.md`). Hardware: i3-9100 de 4 núcleos, sem GPU útil.

## 1. O que um profissional de ponta faria que eu não pedi?

- **Quantificar cada ideia pelo teste que a aceitou, não por resumo de blog.** O Stockfish grava no texto de cada commit o resultado do SPRT no Fishtest (`STC`/`LTC`, LLR, Elo ± erro). O mesmo vale para o OpenBench, usado por Berserk, Obsidian, Viridithas, Koivisto, Caissa e Ethereal. Todo ganho de Elo da síntese vai ter link para o commit ou teste. Sem link, fica marcado **"não verificado"**.
- **Ordenar pelo nosso ponto de partida.** Numa engine sem poda, o primeiro lance nulo e o primeiro LMR valem centenas de Elo; um ajuste fino do Stockfish vale 1 ou 2. A síntese ordena por ganho esperado dividido pelo custo de implementar, e não pela fama da engine.
- **Registrar a licença exata de cada engine**, lida da API do GitHub (`/repos/{dono}/{repo}/license`), e estudar só **ideias** (clean-room): nada de código nem de tabelas de parâmetros afinados. O Stockfish é GPL-3.0 e o repositório é MIT.
- **Procurar um segundo juiz de força**: uma engine aberta perto de 2000 na lista CCRL, que o prompt pede e a Fase 0 deixou pendente. Entra como uma nona pesquisa.

## 2. Qual material bruto ele usaria?

- **Os repositórios oficiais** (README, documentação, histórico de commits e pull requests), a **Chess Programming Wiki** ([chessprogramming.org](https://www.chessprogramming.org/)), os **testes do Fishtest** (`tests.stockfishchess.org`) e os **artigos**: AlphaZero (arXiv 1712.01815) e o NNUE original de Nasu para shogi, buscados no alphaXiv.
- **A lista CCRL** ([computerchess.org.uk/ccrl](https://computerchess.org.uk/ccrl/)) para a força de cada engine, com número de partidas.
- Não usar vídeo, fórum sem autor identificado nem resumo de IA como fonte de número.

## 3. Que métodos e ferramentas específicos ele usaria?

- **Subagentes pesquisadores em paralelo** (um por engine, modelo Haiku, no máximo uma página cada em `docs/research/<engine>.md`), conforme a regra 2 do prompt.
- **Busca web nativa e `curl` na API do GitHub** primeiro (grátis); **Firecrawl** só para ler páginas que a busca nativa não abre (**teto de 6 chamadas por pesquisador**, uma chamada de teste primeiro para saber o preço, e eu paro em ~300 créditos para pedir novo aval); **alphaXiv** para artigos; **Context7** só se uma biblioteca entrar (PyTorch, na Fase 3); skill `deep-research` para a síntese.
- Cada nota segue o mesmo molde (licença, vantagens por área, desvantagens, custo para nós, fontes), para a síntese poder ser montada sem reler tudo.

## 4. O que, além do Claude e do usuário, mostra que o resultado está certo?

- **A API do GitHub** para as licenças (objetiva) e **os links de commit e teste** para cada ganho de Elo. Vou conferir sozinho uma amostra de afirmações de cada nota (no mínimo 3 por engine) contra a fonte, porque a regra do projeto trata o que o pesquisador devolve como não verificado.
- **O juiz final de cada ideia é o SPRT da Fase 2**, não a estimativa: a síntese diz o que testar primeiro, não o que "vale" Elo.
- Resultado desta fase, registrado no `HANDOFF.md`: licenças confirmadas pela API (x de 8) e afirmações de ganho com link (y de z).

## Como as respostas mudaram o plano

1. Cada pesquisador devolve **ganho com link ou "não verificado"**, licença da API e a **contagem de chamadas** ao Firecrawl (para eu somar o gasto).
2. **Regra clean-room** no texto de cada tarefa: ideias e mecanismos em prosa; nenhum trecho de código, nenhuma tabela de constantes afinadas.
3. **Nona pesquisa** (engine aberta de ~2000 Elo para a Fase 0 pendente), fora do prazo de uma página por engine.
4. A síntese será escrita por mim, depois de conferir amostras, e passará pelo advisor (decisão difícil de desfazer: a ordem do que implementar na Fase 2).
5. `find-skills` não achou skill confiável (de 1 a 9 instalações, autores desconhecidos): nada a instalar.
