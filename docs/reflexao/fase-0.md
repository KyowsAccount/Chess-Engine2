# Reflexão da Fase 0: base e medição

Escrita em 2026-12-17, antes de mexer no motor. Máquina: i3-9100 (4 núcleos, AVX2), 16 GB, Windows 11, g++ 15.2.
Numeração: esta é a Fase 0 **do prompt Mapinguari v2**. As pastas `tools/medicoes/fase5-7.md` são de uma campanha antiga e não seguem essa numeração.

## 1. O que um profissional de ponta faria que eu não pedi?

- **Revisar o código antes de medir.** Medir Elo em cima de um bug de hash ou de repetição produz número bonito e errado. O `grill:roast` (modo Paranoid, só `engine/`) está rodando, e o resultado decide o que corrige antes do `bench`.
- **Um comando `bench` com número fixo de nós**, a convenção do Stockfish e do OpenBench: toda mudança que não deveria mexer na busca tem de manter o mesmo total. O Stockfish 19 daqui responde `bench 16 1 10` com 453.169 nós (435 mil nós/s). O nosso `search_baseline.txt` faz isso para só 6 posições; o `bench` o generaliza.
- **Uma camada `deep` de perft** com os maiores valores publicados que cabem em minutos: startpos d7 (3.195.901.860), Kiwipete d6 (8.031.647.685), pos3 d7 (178.633.661), pos4 d6 (706.045.033), pos6 d6 (6.923.051.137). Conferi cada número na CPW. O pos5 d6 que eu lembrava **não existe** na tabela e fica de fora.
- **Provar que o medidor funciona antes de confiar nele:** o mesmo binário contra si mesmo não pode aceitar H1, e um motor sabidamente pior (sem quiescência) tem de ser rejeitado. A campanha antiga fez isso (−26 e +179 Elo) e o HANDOFF registra.

## 2. Que material bruto ele usaria em vez do que já veio digerido?

- **Os números de perft da Chess Programming Wiki** ([Perft Results](https://www.chessprogramming.org/Perft_Results)), não a saída de outra engine.
- **As aberturas do repositório [official-stockfish/books](https://github.com/official-stockfish/books)** (listagem conferida): `UHO_Lichess_4852_v1.epd.zip` para SPRT entre versões, e `8moves_v3.pgn.zip` para a escada contra o Stockfish, porque um relato no TalkChess diz que a calibração do `UCI_Elo` de 2019 usou esse livro (fonte secundária, não verificada no código).
- **O próprio binário do Stockfish 19** (build oficial `sf_19`, zip de 81.431.614 bytes, SHA-256 `3c8bf1f9…0b48a7`; o GitHub não publica hash para comparar). Fica em `C:\Users\Gamer\Tools\stockfish19\`, fora do repositório, por causa da GPL.

## 3. Que métodos e ferramentas específicos ele usaria?

- **Perft** com o `go perft` e o `go perftkeys` do próprio motor (o segundo confere a chave Zobrist incremental em todo nó). Resultado aqui: `quick` 30/30; `full` **36/36 em 28 s**, com pos5 d5 = 89.941.194 e pos6 d5 = 164.075.551.
- **SPRT** (teste sequencial de razão de verossimilhança, que para quando há evidência) com elo0=0, elo1=3 a 5 e alfa e beta de 0,05. Guia: [engine-testing-guide](https://dannyhammer.github.io/engine-testing-guide/sprt.html). Execução pelo **fastchess**, documentado no [Fishtest wiki](https://official-stockfish.github.io/docs/fishtest-wiki/Running-Fastchess.html). **Grafia exata das opções: não verificada**, porque o fastchess não está instalado (não foi aprovado) e eu não li o `man.md` dele.
- **Escada contra o Stockfish 19** com `UCI_LimitStrength=true`, `UCI_Elo` de 1320 a 3190 (faixa lida do `uci` do binário), `Threads=1`, `Hash=16` e **`Move Overhead=20`**. O motivo está medido em `HANDOFF.md`: com `Move Overhead=50` e relógio de 1 s o Stockfish jogou em profundidade 1, e a rodada ficou inválida.

## 4. O que, além do Claude e do usuário, mostra que está certo?

- **Tabelas publicadas da CPW** (perft) e o **Stockfish 19** (escada de `UCI_Elo`), ambos externos.
- **Ressalva de escala:** a [wiki do Stockfish](https://github.com/official-stockfish/Stockfish/wiki/UCI-&-Commands) diz que o `UCI_Elo` é ancorado no CCRL 40/4 e calibrado em controle de tempo longo (60+0,6 s nas versões antigas, 120+1 s na mais recente, segundo cópias que consegui ler). Nossas partidas usam cerca de 2 s + 30 ms. O número que vou publicar é "Elo na escala `UCI_Elo` do Stockfish 19, neste controle de tempo", **não** Elo CCRL.
- Para a Fase 2 em diante: SPRT próprio e as posições WAC e STS (ainda sem fonte conferida).

## Como as respostas mudaram o plano

1. Perft ganha a camada `deep` (números da CPW) e passa a rodar no `make`.
2. `bench` entra antes de qualquer poda nova, e o `search_baseline.txt` passa a ser derivado dele.
3. O `make sprt` só é aceito depois dos dois testes de sanidade do medidor (mesmo binário e motor pior).
4. A escada contra o Stockfish usa `Move Overhead=20` e a escala é declarada como `UCI_Elo`, não CCRL.
5. **Bloqueio resolvido (2026-12-17):** o usuário aprovou instalar o fastchess 1.8.3 (`Disservin/fastchess`, 7.192.293 bytes conferidos) e os livros `UHO_Lichess_4852_v1` e `8moves_v3`, todos em `C:\Users\Gamer\Tools\`, fora do repositório. As opções do `make sprt` foram lidas da ajuda do programa instalado, não da memória.
6. **Efeito da revisão `grill:roast`:** antes de medir, foram corrigidos os achados que mudariam o resultado ou travariam o medidor (`go` sem resposta, FEN que estourava a pilha, `position` recusado). Detalhes em `engine/grill-report-2026-12-17.md`.
