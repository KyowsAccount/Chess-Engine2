# Treino e teste de uma NNUE pequena contra a anterior

Data da pesquisa: 2026-12-27. As fontes foram lidas nesta data, mas não sei se os valores padrão mudaram depois; confira antes de usar.

Legenda usada abaixo:
- **[medido]**: número ou resultado que a fonte afirma ter medido.
- **[doc]**: o que a documentação oficial diz (regra de configuração, não medição de força).
- **[regra]**: regra prática ou cálculo meu, sem fonte de medição direta.
- **[não verificado]**: aparece só em busca ou fórum; não confirmei no texto original.

---

## Resumo para decidir

1. Treino: use um conjunto de validação separado por partida (não por posição), batch e épocas com parada antecipada pela perda de validação, e confirme a força só por partidas. A perda de validação é um sinal fraco de força.
2. Teste: SPRT com elo0 = 0, elo1 = 5 (ou 10 se esperar ganho grande), alpha = beta = 0,05. Isso dá limites de LLR de cerca de ±2,94 [medido no guia de SPRT; ver fonte 1].
3. Rede maior pode perder em tempo curto porque cada posição fica mais cara. Para separar qualidade da rede de velocidade, rode também com nós fixos, e depois com tempo real.
4. Livro de teste: diferente do livro de treino e distinto do UHO. A documentação do Fishtest diz que livros não balanceados são melhores para testar motores [doc, com método descrito]. Sem verificar o 8moves_v3 no repositório de livros.

---

## (a) Treino de (768 -> N)x2 -> 1 com N = 64 ou 128

### Arquitetura e custo
- A primeira camada oculta é o parâmetro que mais pesa em velocidade e tamanho [doc, nnue-pytorch `docs/nnue.md`]. Isso sustenta a previsão de que a rede maior fica mais lenta.
- O mesmo documento diz que, no Stockfish, passar de 256 neurônios exige várias passadas sobre os índices, porque o AVX2 não tem registradores suficientes [doc]. Logo 64 e 128 ficam os dois abaixo desse limite [regra, pela leitura do documento].

### Função de perda
- O nnue-pytorch interpola o alvo de avaliação com o resultado da partida: `wdl = lambda * wdl_eval + (1 - lambda) * game_result`, e a perda pode ser interpolada do mesmo jeito [doc]. O valor de lambda é uma escolha sua; o documento diz que depende do caso.
- Use a mesma lambda e o mesmo escalonamento nas duas redes. Caso contrário, a comparação mede a configuração, não o tamanho.

### Batch, épocas e taxa de aprendizado
- Batch: o exemplo do documento oficial usa 8192 [doc, como exemplo]. Uma busca trouxe 16384 no README atual e 8192 num fórum de 2020 [não verificado; o README bruto que li não mostrou esse valor].
- Com 30 milhões de posições e batch 8192, uma época tem cerca de 3.663 passos [regra, conta simples]. Com 16384, cerca de 1.832.
- Épocas: uma busca diz que o melhor modelo oficial teve mais de 200 épocas, mas em bases muito maiores [não verificado]. Um wiki de variante diz que uma época é 20 milhões de posições [não verificado]. Com 30 milhões de posições e uma rede pequena, a regra prática é parar pela perda de validação, não por um número fixo.
- Taxa de aprendizado: não achei o padrão oficial nem o valor de gamma [lacuna]. Um espelho não oficial usa StepLR com decaimento por época [não verificado]. Regra prática: começar com um otimizador tipo Adam, reduzir a taxa por degraus quando a validação parar de cair. O README do nnue-pytorch cita o Ranger como sugestão [doc, só como menção].
- Fixe a semente, o batch, a taxa e o número máximo de épocas iguais para as duas redes. Só o N deve mudar.

### Validação honesta
- Separe a validação por partida de origem, não por posição. Posições da mesma partida são muito parecidas; se uma cai na validação e outra no treino, a perda de validação fica otimista [regra].
- Como os dados saem de partidas com livro, a validação deve ter um pedaço de cada fonte de abertura que você usa, e nenhuma partida de validação pode vir do livro de teste [regra, alinhado com o seu plano].
- Perda de validação e força de jogo nem sempre andam juntas. Não achei fonte com medição direta dessa relação para redes NNUE pequenas [lacuna]. Trate perda menor como indício, e só aceite uma rede pelo resultado de partidas.

---

## (b) Teste de força

### SPRT: parâmetros
Fonte 1 (guia de SPRT, Danny Hammer) [doc]:
- elo0 = diferença de Elo na hipótese nula; elo1 = na alternativa; alpha = falso positivo; beta = falso negativo.
- Limites de ganho ("gainer"), quando elo0 + elo1 > 0 (ex.: [0, 5] ou [0, 10]). Para testar algo que deve ganhar força.
- Limites de não regressão, quando elo0 + elo1 < 0 (ex.: [-10, 0]), usados para refatorações.
- Com alpha = beta = 0,05, os limites de LLR ficam em (-2,94, 2,94) [doc].
- O SPRT não diz o Elo exato; diz qual das duas hipóteses é mais provável [doc].

Fonte 2 (Fishtest, matemática) [doc]: os limites do Fishtest são em Elo normalizado, e a duração esperada do teste depende só dos limites escolhidos, não do empate nem do livro. O Fishtest usa GSPRT, que substitui os parâmetros pelos estimadores de máxima verossimilhança.

Recomendação para "a nova rede é melhor que a g1":
- elo0 = 0, elo1 = 5, alpha = beta = 0,05 [regra]. Use elo1 = 10 se você espera um ganho grande; elo1 menor exige mais partidas.
- Para "a rede de 128 não piorou em nada": use não regressão, por exemplo [-3, 0] [regra].

### Quantas partidas esperar
- Nenhuma fonte que li dá um número para o seu caso. Estimativa minha [regra]: assumindo 60% de empates e variância de pontuação por partida de cerca de 0,10, um ganho real de +5 Elo gera LLR esperado por partida de cerca de 0,00026, então chegar a 2,94 leva da ordem de 11 mil partidas. Para [0, 10], a ordem é de 3 mil. Trate isso como ordem de grandeza.
- Não tire conclusão de teste parado no meio. O Fishtest diz que conclusões de teste inacabado não têm significado estatístico [doc].

### Tempo ou nós fixos
- Tempo real mede a rede com a velocidade real. Nós fixos isolam a qualidade da avaliação [doc, OpenBench: o tipo "Fixed Nodes" existe].
- Uma rede maior pode vencer em nós fixos e perder em tempo curto, porque calcula menos nós por segundo. Isso segue da regra de custo do item (a) [regra]. Por isso: rode os dois tipos e reporte os dois.
- Com o mesmo número de nós, a rede de 128 pode ter vantagem injusta no cálculo de avaliação. Não use só nós fixos para decidir.
- O FAQ do Fishtest usa TC 10+0,1 como exemplo de teste de ajuste (20.000 partidas) [doc, exemplo; não é regra de patch].

### Escolha de livro de abertura
- Fishtest FAQ [doc]: "Using this procedure it has been shown that unbalanced books are definitely better than balanced books for engine tests." O método: jogar master contra ele mesmo com livro fixo e comparar o Elo normalizado com barras de erro. Essa afirmação é do próprio projeto; não tenho medição independente.
- Stockfish wiki [doc]: motores fortes em tempo longo a partir da posição inicial têm quase 100% de empates; por isso se usam livros não balanceados.
- Viés de seleção [doc, Fishtest FAQ]: patches escolhidos com um livro tendem a ser superestimados nele. Retestar com outro livro antes de aceitar.
- Por isso o livro de teste deve ser diferente do livro de treino. O seu plano já separa os livros [regra].
- CPW [doc]: taxa de vitórias e empates depende do livro e do tempo.
- O 8moves_v3 (citado por você) não foi verificado no repositório de livros: a página que li só mostrou a tabela de visão geral sem os detalhes [lacuna]. Antes de usar, confirme no `books.json` do repositório official-stockfish/books.

### Ferramenta de partidas (fastchess)
- Exemplo oficial [doc]: `-engine cmd=... -each tc=10+0.1 -rounds 200 -repeat -concurrency 4`; o README recomenda usar livro de abertura [doc].
- Há modo rápido `-quick cmd=... cmd=... book=BOOK` [doc].
- `-repeat` joga cada abertura com as cores trocadas [regra, pelo exemplo].
- Sintaxe exata do SPRT no fastchess não verificada [lacuna]; confira o `--help` da sua versão.
- Estatística: CPW [doc] afirma que o modelo trinomial falha com partidas pareadas e livros não balanceados. O Fishtest usa pentanomial. Se a ferramenta só dá trinomial, o intervalo de confiança fica otimista [regra, cautela].

---

## Erros que enganam (checklist)
- Mesmo livro para treino e teste: viés alto. Use livros diferentes.
- Parar o teste quando o resultado agrada: só SPRT com limites fixos dá o erro previsto.
- Comparar tempo com nós fixos sem dizer qual: são coisas diferentes.
- Validação por posição: vaza informação entre treino e validação.
- Aceitar uma rede só pela perda de validação.
- Ainda sem medição direta: a relação entre perda e força em redes pequenas.

---

## Lacunas
- Padrões de taxa de aprendizado e gamma do nnue-pytorch (não confirmados no documento oficial lido).
- Número de épocas e batch recomendados para 30 milhões de posições: não achei fonte medida.
- Detalhes do 8moves_v3 e sua posição no repositório de livros.
- Sintaxe SPRT do fastchess.
- Bullet: a página de documentação que tentei abrir retornou 404; não li a documentação do Bullet.
- Chess Programming Wiki (Match Statistics): li o texto, mas não a seção SPRT inteira.

## Fontes
1. Guia de SPRT (Danny Hammer): https://dannyhammer.github.io/engine-testing-guide/sprt.html
2. Matemática do Fishtest: https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html
3. FAQ do Fishtest (livros, viés de seleção): https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-FAQ.html
4. Documento do nnue-pytorch (hiperparâmetros, lambda, neurônios): https://raw.githubusercontent.com/official-stockfish/nnue-pytorch/master/docs/nnue.md
5. README do nnue-pytorch: https://github.com/official-stockfish/nnue-pytorch
6. README do fast-chess: https://github.com/Disservin/fast-chess
7. Wiki do OpenBench (SPRT e cargas fixas): https://github.com/AndyGrant/OpenBench/wiki/SPRT-and-Fixed%E2%80%90Game-Workloads
8. Chess Programming Wiki, Match Statistics: https://www.chessprogramming.org/Match_Statistics
9. FAQ do Stockfish (avaliação, livros desbalanceados): https://official-stockfish.github.io/docs/stockfish-wiki/Stockfish-FAQ.html
10. Repositório de livros do Stockfish: https://github.com/official-stockfish/books
