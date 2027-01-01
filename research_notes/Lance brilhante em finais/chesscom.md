# Chess.com: como o Game Review decide "Brilliant" (!!), com foco em finais

Data da pesquisa: 26/12/2026. Escopo: critérios oficiais e como mudaram. Limite: as páginas oficiais lidas não trazem data de revisão clara; a fonte mais recente datada é de fev/2024.

## Como ler as fontes

- **Oficial**: Central de Ajuda (support.chess.com) e artigos assinados pela equipe de conteúdo da Chess.com.
- **Comunidade**: posts de fóruns de usuários. Quando a resposta vem de moderador, está marcado.
- Não foi possível ler o texto completo de todas as páginas; os trechos abaixo são os que apareceram nas buscas e foram conferidos no texto retornado.

---

## Pergunta 1: condições publicadas para Brilliant

### Takeaway
A regra oficial atual é curta: "a Brilliant move is when you find a good piece sacrifice", com duas condições extras: não estar em posição ruim depois do lance e não estar completamente ganhando sem ele. O limiar de "bom sacrifício" depende do nível (mais generoso para iniciantes). Nenhuma página lida publica números de rating.

### Achados citados (oficial)
- Chess.com, "How are moves classified?" (Classification V2): "Brilliant Moves are always the best or nearly best move in the position, but they are also special in some way. We replaced the old Brilliant algorithm with a simpler definition: a Brilliant move is when you find a good piece sacrifice. There are additional conditions: You should not be in a bad position after a Brilliant move; You should not be completely winning even if you hadn't found the move. We are also more generous in defining a piece sacrifice for newer players compared to those who are higher-rated." — [Chess.com Help Center](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc)
- Mesmo artigo: "Classifying moves... With Classification V2, Chess.com has adopted an Expected Points Model... Expected Points uses data science to determine a player's winning chances based on their rating and the engine evaluation" — ou seja, a classificação depende do rating, não só do motor. — [mesmo link](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc)
- Mesmo artigo, sobre Great (!): "moves that were critical to the outcome of the game... turning a losing position into an equal one, an equal position into a winning one, or finding the only good move in a position." Também mais generoso para iniciantes. — [mesmo link](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc)
- Artigo de ajuda sobre Quick Analysis: o modal de fim de partida roda uma versão rápida do Game Review no dispositivo, então a contagem de brilhantes pode diferir da análise completa. — [Why did my move classification change in Game Review?](https://support.chess.com/en/articles/11845102-why-did-my-move-classification-change-in-game-review) (trecho de busca; leitura parcial)

### Inferências
- Os "limiares dependentes de rating" aparecem só como princípio ("mais generoso para iniciantes"). Não há tabela publicada de rating → limite.
- "Best or nearly best" é a condição de qualidade; "good piece sacrifice" é a condição de forma. Pelo texto, um lance sem sacrifício de peça não é Brilliant pela regra atual.

### Lacunas
- Tabela de limites do Expected Points (valores exatos por classificação): não foi capturada no texto lido.
- Definição exata de "good piece sacrifice" e de "near-best" (quantas centipawns/pontos de chance): não publicada nas páginas lidas.

---

## Pergunta 2: peões, promoção, lances forçados, finais

### Takeaway
Para finais, a regra oficial mais específica está num artigo de fev/2024 assinado pelo NM Jeremy Kane (Instructional Content Manager da Chess.com): em final, o sacrifício precisa ser o único bom lance; se havia várias vitórias antes, o lance pode ser o melhor, mas não é Brilliant. Sobre peões, promoção e lances forçados, o artigo oficial de ajuda não cita nada explícito.

### Achados citados
- Artigo de Kane, "How To Play A Brilliant Move" (publicado 07/02/2024; autor NM CoachJKane, descrito como Instructional Content Manager): "The algorithm that Game Review uses is complicated, but here are the basic things that it looks for when awarding a brilliant move. 1. A brilliant move is usually a strong sacrifice of a piece or an exchange... 2. In the endgame, a brilliant sacrifice must be the only good move. If you were winning in several ways before the sacrifice, then the move may be best, but it won't be brilliant." — [How To Play A Brilliant Move](https://www.chess.com/article/view/how-to-play-a-brilliant-move)
- O mesmo artigo cita "Promotion Tactics": "In the endgame, you can find many brilliant moves that have nothing to do with a kingside attack. When there's a sacrifice that leads to promotion, there's a great chance that it will be a brilliant move." Isto é orientação didática, não regra do algoritmo. — [mesmo link](https://www.chess.com/article/view/how-to-play-a-brilliant-move)
- Mesmo artigo sobre Great (!): "the only good move in the position" é um dos três casos. — [mesmo link](https://www.chess.com/article/view/how-to-play-a-brilliant-move)
- Artigo de ajuda: "We are also more generous in defining a piece sacrifice for newer players" — nada específico sobre peões. — [Help Center](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc)

### Inferências
- Em final, a regra prática é: sacrifício (de peça, ou de peça/exchange) + único lance bom. Isto encaixa com uma posição "ganhando de várias formas" ser excluída.
- Um sacrifício de peão que leva a promoção não aparece como regra. O artigo só diz que é "great chance" de ser Brilliant, sem dizer que o algoritmo o trata assim. Não tratar como confirmado.

### Lacunas (não encontrado)
- Posição oficial sobre sacrifício de peão: não encontrada.
- Posição oficial sobre promoção e underpromotion: não encontrada.
- Posição oficial sobre lance forçado (um só lance legal, xeque forçado): não encontrada como regra. Há exemplos de xeques em sequência no artigo de Kane, sem regra explícita.

---

## Pergunta 3: falsos positivos em finais ou posições já vencidas

### Takeaway
A equipe admite que a regra não é perfeita, mas não encontramos resposta oficial específica sobre falsos positivos em final. A condição "não estar completamente ganhando sem o lance" é a única resposta oficial direta para posição já vencida.

### Achados citados
- Moderador (fórum da Chess.com), 31/03/2021, em post sobre classificação: "...updates to the Brilliant move classification in the near future... It just really doesn't [work well] in another percentage. We have a whole new definition coming for that." Post e URL exatos não foram capturados na busca. Marcar como oficial de moderação, mas com URL não verificada.
- Fórum, "New criteria for 'brilliant' moves?" (nov/2021 a jan/2022). Usuários reclamam de brilhantes em excesso, sem resposta de staff visível no trecho lido. Ex.: um usuário dá quatro critérios próprios ("winning", "unique", "sacrifice", "quiet") — isto é **especulação de usuário**, não critério oficial. — [link](https://www.chess.com/forum/view/community/new-criteria-for-brilliant-moves)
- Fórum, "brilliant moves depend on rating?!" (16/02/2025): usuário cita resposta de @Martin-stahl sobre "a move that is not normal for things like the flow of the game or the rating of the players". Não está claro se Martin-stahl é staff; **não verificado como oficial**. — [link](https://www.chess.com/forum/view/site-feedback/brilliant-moves-depend-on-rating)

### Inferências
- Pelo texto oficial, uma posição já vencida (vencedora sem o lance) não deve dar Brilliant. Os relatos de excesso de brilhantes na comunidade sugerem que a regra falha em alguns casos, principalmente com iniciantes. Isto é inferência, não confirmado pela equipe.

### Lacunas
- Resposta oficial específica a "falso positivo em final": não encontrada.
- Post de staff dizendo como a "new definition" de 2021 funciona: não encontrado. O texto de 2024 pode ser essa definição; não confirmado.

---

## Como a regra mudou

| Período | O que se sabe | Fonte | Confiança |
|---|---|---|---|
| Antes de Classification V2 | "Old Brilliant algorithm" (critérios não publicados nesta pesquisa) | Help Center, 2021+ | Oficial, sem detalhes |
| 2021 (V2) | Expected Points Model; Brilliant simplificado para "good piece sacrifice" + 2 condições; Great (!) novo | Help Center | Oficial |
| 31/03/2021 | Moderador: Brilliant "doesn't work well" em parte dos casos; nova definição anunciada | Fórum, moderador | Oficial (moderação); URL não capturada |
| nov/2021–jan/2022 | Comunidade reclama de excesso de brilhantes | Fórum | Comunidade |
| 07/02/2024 | Kane: final exige único bom lance | chess.com article | Oficial (staff de conteúdo) |
| 16/02/2025 | Comunidade pergunta se rating muda a classificação de lances | Fórum | Comunidade; resposta de Martin-stahl não verificada como staff |

Não foi achado changelog oficial que mostre a mudança de 2021 em detalhe nem uma data para a "new definition".

---

## Resumo para o Chess-Engine2 (uso prático)

- Regra oficial atual (para o nosso lance brilhante em final): (1) lance é o melhor ou quase o melhor; (2) é um sacrifício de peça (ou exchange); (3) em final, é o único bom lance; (4) depois do lance, não estamos em posição ruim; (5) sem o lance, não estávamos completamente vencendo. O limite de rating existe, mas os números não são públicos.
- Sacrifício de peão, promoção e lance forçado: sem regra oficial explícita. Tratar como comportamento não documentado.
- Não há fonte oficial sobre falsos positivos em final. Se for usar como referência, usar a regra acima e marcar o resto como não documentado.

## Fontes consultadas

Oficial:
- https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc
- https://support.chess.com/en/articles/11845102-why-did-my-move-classification-change-in-game-review (trecho)
- https://support.chess.com/en/articles/8584089-how-does-game-review-work (listada, sem trecho relevante lido)
- https://www.chess.com/article/view/how-to-play-a-brilliant-move

Comunidade / moderação:
- https://www.chess.com/forum/view/community/new-criteria-for-brilliant-moves
- https://www.chess.com/forum/view/site-feedback/brilliant-moves-depend-on-rating
- Post de moderador de 31/03/2021 (URL não capturada)
