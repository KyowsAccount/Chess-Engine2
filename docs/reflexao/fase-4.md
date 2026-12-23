# Reflexão antes da Fase 4 (aprender com as pessoas), 2026-12-22

**1. O que um profissional de ponta faria que não foi pedido?**
- Separaria as estatísticas por faixa de rating: o erro comum de quem tem 1100 não é o de quem tem 1900.
- Descartaria bullet e partidas curtas, para os erros não virem do relógio.
- Só mostraria como "erro" um lance que o Stockfish 19 em profundidade alta também reprova, e publicaria a taxa de concordância.

**2. Material bruto de partida.**
Os arquivos mensais de PGN do banco do Lichess (CC0). As contagens antigas (`tools/livro/dados/`) não servem: guardam só quantas vezes cada lance foi jogado, sem o resultado.

**3. Métodos e ferramentas.**
Node 26 (lê `zstd` em fluxo, sem instalar nada), o leitor de PGN e os lances legais que o app já tem (`app/src/pgn.js`, `core.js`), o motor por UCI para avaliar os lances populares, o Stockfish 19 para confirmar. A política humana (item b), se couber, é uma rede pequena em PyTorch.

**4. O que mostraria que está certo, além de mim e de você?**
- Livro com estatística (item a) e explicação (item c): concordância com o Stockfish 19 nos lances apontados como erro, e erro médio em centipeões.
- Política (item b): acerto do primeiro lance em partidas que ficaram fora do treino, e SPRT; sem ganho, não entra na busca (regra do prompt).

**O que mudou no plano:** o item (a) vira explorador de aberturas no site, e não livro dentro do motor, porque o livro do Lichess já perdeu 7 Elo na campanha antiga (`tools/medicoes/fase6.md`).
