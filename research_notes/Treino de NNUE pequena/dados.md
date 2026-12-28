# Composição dos dados de treino para NNUE pequena (autojogo)

Escopo: redes (768 -> N)x2 -> 1, com N = 64 ou 128, treinadas com ~30 milhões de posições quietas rotuladas pela própria busca (5000 nós por lance), alvo = (1-w)*sigmoid(eval) + w*resultado.

Data da pesquisa: 27/12/2026 (data do pedido). Limitação: as fontes que consegui abrir são de 2024 ou anteriores, e não consegui confirmar o estado de 2026. Tudo abaixo deve ser lido com essa ressalva.

Legenda: **[Medido]** = resultado experimental publicado. **[Regra]** = recomendação ou prática de autor, sem medição publicada. **[Anedota]** = relato informal de fórum.

## Pergunta 1: política de abertura, filtros e lambda

### Takeaway
A fonte primária mais forte (wiki do nnue-pytorch) documenta a fórmula de lambda, mas não dá valores padrão nem uma política de abertura. O único estudo acadêmico encontrado (Tan & Medina, 2024) defende posições "quietas" e um critério de equilíbrio de avaliação, mas usa xadrez com avaliação manual simples e não mede lambda. Não encontrei documentação pública confiável sobre UHO/UHO_XXL no pipeline do Stockfish. Mistura de aberturas por fração: não encontrei dado publicado.

### Cited Findings
- A wiki do nnue-pytorch define o alvo com lambda: `wdl_value = lambda_ * wdl_space_eval + (1 - lambda_) * game_result`, e a perda: `loss = lambda_ * loss_eval + (1 - lambda_) * loss_result`. [Medido na definição; sem valores padrão] — [Stockfish nnue-pytorch wiki](https://official-stockfish.github.io/docs/nnue-pytorch-wiki/docs/nnue.html)
- A mesma wiki diz que lambda 1 põe todo o peso na avaliação e lambda 0 todo o peso no resultado (a frase exata vem de um guia citado na busca, não confirmei na página principal). — [Stockfish nnue-pytorch wiki](https://official-stockfish.github.io/docs/nnue-pytorch-wiki/docs/nnue.html) [Regra/fonte secundária]
- Um guia do nodchip/Stockfish mostra o comando de geração `gensfen` com "Use NNUE" = false (eval clássica) e um exemplo de treino com lambda 1. — [nodchip/Stockfish](https://github.com/nodchip/Stockfish) (trecho obtido só por busca, não aberto diretamente) [Regra]
- Estudo de datasets: "coletar pares aleatórios posição/score resulta em treino subótimo"; a proposta é filtrar posições ruidosas (garfos, capturas, ameaças táticas) e manter só posições quietas. — [Study of the Proper NNUE Dataset, arXiv:2412.17948](https://arxiv.org/html/2412.17948v1) [Medido apenas qualitativamente; sem número de Elo comparável]
- Critério de equilíbrio sugerido pelo mesmo estudo: 50% das avaliações positivas e 50% negativas (relativas ao lado que joga); pelo menos 50% entre -100 e 100; pelo menos 40% com material desequilibrado (abs > 100). — [arXiv:2412.17948](https://arxiv.org/html/2412.17948v1) [Regra; o estudo é em xadrez chinês e usa avaliação manual de tabelas de casas, então não é transferível diretamente]
- O estudo usa 44.000 partidas de grandes mestres mais 30.000 partidas sintéticas por autojogo entre motores diferentes e o próprio motor. — [arXiv:2412.17948](https://arxiv.org/html/2412.17948v1) [Medido, pequena escala]
- Em variantes (variant-nnue-tools), a geração usa opções como `random_move_count 8` e `random_move_max_ply 20`; em outros forks, a prática comum citada é gerar uma lista de todos os lances aleatórios até um ply N (N = 4 é citado) e depois jogar partidas de profundidade fixa a partir dessas posições. — [ianfab/variant-nnue-tools](https://github.com/ianfab/variant-nnue-tools), [macteki/variant-nnue-tools](https://github.com/macteki/variant-nnue-tools) [Regra; vem de buscas, não de leitura integral]
- Não encontrei fonte para UHO / UHO_XXL no pipeline de treino de NNUE. Não encontrei fração recomendada de aberturas de livro, aberturas aleatórias ou táticas. [Gap]
- Não confirmei filtros de "em xeque", "capturas" ou "ply inicial" em documentação primária do nnue-pytorch. A própria wiki menciona que a avaliação "não é chamada em xeque" ao falar de features do modelo, o que é outra coisa. [Gap]
- O README do nnue-pytorch diz que a rede completa de treino de limiares precisa de 800+ GB de armazenamento, e que um binpack pequeno gera redes mais fracas. Não diz quantas posições saturam. — [nnue-pytorch README](https://raw.githubusercontent.com/official-stockfish/nnue-pytorch/master/README.md) [Medido em armazenamento, não em ganho de Elo]

### Inferences
- Para a sua rede de 30 milhões, a receita mais defensável com o que achei é: filtrar posições quietas e tirar posições com captura/xeque pendente antes do rótulo. Isso vem do estudo e de práticas de fórum, não de número publicado.
- Usar lambda intermediário (entre 0 e 1) combina o sinal da busca com o resultado final. Os fontes não dão um valor ótimo; o valor precisa ser testado.
- Mistura de inícios (partidas como antes + aberturas de livro + aleatórias + táticas): não há base publicada para frações. Trate como hipótese a testar com o ensaio que já está planejado.

### Gaps
- Valores padrão de lambda do Stockfish e do Bullet: não encontrados em fonte aberta lida integralmente.
- Frações de aberturas (livro, UHO, aleatórias, equilibradas): nenhuma fonte publicada encontrada.
- Filtros (xeque, captura, ply inicial, adjudicação): não confirmados em fonte primária.
- Bullet: busca não trouxe documentação de lambda/WDL no loader sfbinpack. Documentação de loaders existe (sfbinpack, bulletformat, montyformat, viriformat, segundo um resumo do DeepWiki). [Gap de conteúdo]

## Pergunta 2: quantos dados para 64 versus 128 neurônios

### Takeaway
Não encontrei nenhuma medição publicada de saturação por tamanho de dado para redes de 64 ou 128 neurônios. O único relato é um fórum com números de dezenas a centenas de milhões de posições, sem controle experimental. A pergunta precisa de um experimento próprio: curva de dados fixa com N = 64 e N = 128.

### Cited Findings
- Relato de fórum: uma rede 768x8 treinada com 150 milhões de posições venceu uma 768x128 treinada com 40 milhões. O autor concluiu que a quantidade de partidas importa. — [Talkchess, thread de NNUE](https://talkchess.com/viewtopic.php?p=952367) [Anedota; motores, buscas e rotulagem diferentes]
- No mesmo relato, outro autor escreveu que redes maiores precisam de mais posições, e que 768x32x1 deu resultado igual. — [Talkchess](https://www.talkchess.com/viewtopic.php?p=975750) [Anedota]
- Stockfish: a transição de 256x2->32->32->1 para 1024x2->8->32->1 é citada como exemplo de como a camada inicial domina o custo; a wiki não dá curva de dados. — [Stockfish nnue-pytorch wiki](https://official-stockfish.github.io/docs/nnue-pytorch-wiki/docs/nnue.html) [Medido em custo de inferência, não em dados]

### Inferences
- Com 768 entradas e N pequeno, a rede tem poucos parâmetros (768*N na primeira camada). Isso sugere que 30 milhões de posições podem bastar para N = 64, mas isso é uma inferência, não medição.
- Um N = 128 pode ganhar com mais dados, mas a diferença precisa ser medida. A decisão de subir para 50 milhões só faz sentido se a rede de 128 vencer e a curva ainda subir, como o pedido já diz.

### Gaps
- Nenhuma curva de saturação publicada para N = 64 ou 128. [Gap]
- Nenhuma fonte com validação fixa e holdout por fonte. [Gap]

## Fontes que não consegui abrir na íntegra
- wiki do Stockfish (página de sumário) e README do nnue-pytorch foram lidos por extração. A página `docs/nnue.md` do nnue-pytorch foi lida como wiki HTML.
- Página `gensfen.md` do Stockfish: 404 ao buscar pelo caminho raw. Não confirmada.
- Bullet: página principal e docs não foram lidas com conteúdo; só resultados de busca.
- Wiki de treino de dados do Chess Programming Wiki: buscas não trouxeram a página de treino de dados com conteúdo. Não confirmado.

## Como usar estas notas
- Para o ensaio de mistura de inícios: nenhuma fonte dá frações prontas. Recomendar-se-ia testar pelo menos quatro misturas (partidas como antes, aberturas de livro, aleatórias, táticas) com o mesmo número de posições e medir equilíbrio e descarte por fonte, como o pedido já prevê.
- Para lambda: testar valores fixos (por exemplo 0,5 e 0,75 e 1,0) em um conjunto de validação fixo antes de escolher.
- Para 64 vs 128: o experimento precisa de curva em pelo menos três tamanhos de dado (por exemplo 10, 20 e 30 milhões) com o mesmo código e o mesmo conjunto de teste, para ver se a diferença cresce com dados.
