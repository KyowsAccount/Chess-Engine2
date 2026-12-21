# ADR 0003: formato de texto para os dados de treino

**Status:** proposto, revisado em 2026-12-20 depois da revisão crítica · **Quem decide:** usuário

## Contexto
O `datagen` (Fase 3) gera posições com avaliação e resultado, e o treinador as lê, possivelmente noutro PC e com outra ferramenta. Os formatos binários conhecidos (binpack do Stockfish, bulletformat do Bullet) **não foram lidos por inteiro** (`docs/research/fase-5/nnue-arquitetura-treino.md`). Um formato de texto é legível, testável e independente do treinador.

## Opções
- **A. Texto próprio**, uma posição por linha. Fácil de validar; mais lento de ler.
- **B. binpack** (Stockfish): compacto, especificação grande, ferramenta GPL.
- **C. bulletformat** (Bullet): compacto, mas só vale se o treinador for o Bullet.

## Decisão
**A.** Uma linha por posição, campos separados por ` | `: `FEN | pontuação em centipeões | resultado`.
- **Pontuação e resultado são sempre do ponto de vista das brancas.** O motor devolve a pontuação de quem joga, então a conversão fica no escritor do `datagen`.
- **Variante sem resultado:** os dados do Lichess (`fen`, `evals`, `depth`, `cp`, `mate`) **não trazem o resultado da partida**. Nesse caso o campo 3 é `?` e o treino usa só a busca (λ = 1 na convenção do nnue-pytorch). Antes de usá-los, ler as primeiras linhas em fluxo e conferir se o FEN tem os contadores de lance e o sinal do `cp` contra o comando `eval` do motor.
- Linhas que começam com `#` são comentário. A primeira registra a origem: saída de `git describe --dirty` (o `datagen` **se recusa a rodar com a árvore suja**), profundidade ou nós, semente, `Hash`, número de threads, identificador da rede e as regras de término e adjudicação.

## Validação
- **Validador do arquivo** (só o que um FEN sozinho determina): posição legal; não é mate nem afogamento; sem material insuficiente (a função do passo 1 da migração); pontuação fora da faixa de mate (`|p| < VALUE_MATE − MAX_PLY`); sem duplicata; e **FEN canônico**: `set_fen(f)` aceita e `fen()` devolve o mesmo texto.
- **Filtro na geração**, dentro do `datagen`, onde existe a lista de chaves da partida: **repetição**, e o contador de meios-lances com **margem a medir** (a busca já puxa a nota para 0 perto de 100, não só em 100).
- **Teste de espelho de cores** (o validador por linha não vê sinal trocado): espelhar a posição troca o sinal da avaliação estática e vira `1 − r` no resultado.
- **Teste do arquivo inteiro:** a correlação entre pontuação e resultado tem de ser positiva (limiar a medir). Um arquivo de perspectiva trocada dá correlação negativa e é rejeitado inteiro.
- **Duplicata:** a chave são os 4 primeiros campos do FEN canônico. **F21 corrigido em `b6cdffe` (2026-12-21):** a casa de en passant só entra no `fen()` e na chave Zobrist se algum peão pode capturar (antes, todo avanço duplo a gravava e a mesma posição ganhava duas chaves). O FEN canônico tem `-` quando ninguém captura.
- **Regras de término do `datagen`** (mate, afogamento, material insuficiente, 50 lances, tripla repetição, limite de lances, adjudicação por pontuação) ainda não estão escritas; a tripla repetição precisa de contagem sobre o histórico, diferente da repetição simples da busca. Devem virar uma função compartilhada.

## Consequências
- Mais fácil: conferir à mão, testar o validador com FENs conhecidos, trocar de treinador.
- Mais difícil: o volume em disco (cerca de 90 bytes por linha, estimativa não medida) e a leitura em Python, que tende a ser o gargalo: o conversor para um cache binário passa a ser **obrigatório**, não opcional.
- A revisitar: conversores para binpack ou bulletformat, só depois de ler a documentação oficial.
