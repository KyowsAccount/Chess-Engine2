# Mapinguari

Mapinguari é um motor de xadrez escrito do zero em C++17, com o nome de um monstro do folclore amazônico. O repositório se chama `Chess-Engine2` e traz também ferramentas de teste em Rust e um app para jogar contra o motor. O motor fala UCI, o protocolo que os motores de xadrez usam para conversar com as interfaces.

Você pode usar o projeto de três jeitos. Escolha o que combina com você.

## 1. Só jogar

Não precisa instalar nada.

1. Baixe `app/xadrez.html`: abra o arquivo no GitHub e clique em *Download raw file*.
2. Dê dois cliques nele. Ele abre no navegador e funciona sem internet.

Você joga contra o motor em dez níveis do Mapinguari, do Iniciante I (cerca de 490 de Elo) ao Máximo (cerca de 2800), ou num nível personalizado (só os melhores lances, só os piores ou lances ao acaso). Também dá para pôr dois motores para jogar um contra o outro, ou analisar uma partida que você jogou: o botão "Analisar partida" lê um PGN colado ou um arquivo, ou busca as partidas recentes de um usuário do Lichess ou do Chess.com (o pedido sai direto do seu navegador para o site deles, sem passar por nós; só xadrez padrão), e rotula cada lance com o motivo. Suas partidas contra o motor e as de motor contra motor podem ser exportadas em PGN (botões "Baixar PGN" e "Copiar PGN") e coladas depois em "Analisar partida". Com o botão direito do mouse você desenha setas e marcas no tabuleiro, e na revisão a opção "Setas do melhor lance" mostra em verde o melhor lance do motor e em azul o lance jogado (só com mouse; tela de toque não tem botão direito). Também testamos um livro de aberturas feito de partidas reais do Lichess (sete variantes, de jogadores fortes e de torneios abertos, 400 partidas cada, contra o livro à mão): nenhuma ganhou de forma clara, então o motor segue com o livro à mão; scripts, logs e as contagens ficam em `tools/livro/` e `tools/medicoes/fase6.md`. Do Casual (1460) para cima o Elo foi medido contra o Stockfish 19 limitado; abaixo disso é estimado numa cadeia de partidas entre os níveis, com margem grande (uns ±90 a ±130). O Elo é na escala do Stockfish, que não é a da FIDE nem a do chess.com. Comandos e logs das medidas estão em `tools/medicoes/niveis.md`. No **site** (a página `jogar`), há também sete níveis do Stockfish 19 (de 2000 a 3070 e sem limite) e a opção "Análise por", que troca quem avalia a posição e rotula os lances: o Mapinguari, o Stockfish ou os dois. O Stockfish tem licença GPL-3.0 e não vai no arquivo baixado (`docs/stockfish/LEIAME.md` traz a origem e o código-fonte).

Os rótulos são a opinião deste motor, que é bem mais fraco que o Stockfish. O critério está explicado no próprio app, em "Como os rótulos funcionam". O app foi testado no Chromium; Firefox e Safari ainda não.

## 2. Usar o motor

Para compilar você precisa de `git`, CMake 3.16 ou mais novo e um compilador C++17, GCC ou Clang. Foi testado no Linux e no Windows 11 (com o GCC do MinGW-w64; veja [docs/ambiente.md](docs/ambiente.md)). O macOS não foi testado. O Visual Studio (MSVC) não serve, porque o motor usa recursos do GCC e do Clang.

```bash
git clone https://github.com/KyowsAccount/Chess-Engine2.git
cd Chess-Engine2
cmake -S engine -B build && cmake --build build
```

A compilação leva poucos segundos e gera `build/chess_engine`. Para ver se funciona, mande lances por UCI:

```bash
printf 'uci\nisready\nposition startpos moves e2e4\ngo movetime 1000\n' | ./build/chess_engine
```

A resposta termina em `bestmove ...`, com o lance escolhido.

Para usar o motor numa interface gráfica que aceite UCI, como o Cute Chess, cadastre `build/chess_engine` como motor novo. Esse passo ainda não foi testado. O que foi testado é o motor com a ferramenta do item 3, que confere cada lance e cada relógio.

O motor entende `uci`, `isready`, `ucinewgame`, `position`, `go` (com `depth`, `movetime`, `nodes`, `mate`, `wtime`, `btime`, `winc`, `binc`, `searchmoves`, `ponder` e `infinite`), `stop`, `ponderhit`, `setoption`, `quit` e `d`, que mostra o tabuleiro. As opções são `MultiPV`, de 1 a 256, para analisar várias linhas ao mesmo tempo, e `Hash`, o tamanho em megabytes da tabela de transposição (de 1 a 1024, padrão 16). O motor avalia as posições com uma rede neural que vai dentro do executável (`engine/nets/`); `setoption name EvalFile value <empty>` volta à avaliação clássica. A rede atual é a G3, descrita em [engine/nets/README.md](engine/nets/README.md); os dados de treino dela não estão publicados. Os da anterior, a G2, estão no [Release `dados-nnue-g2`](https://github.com/KyowsAccount/Chess-Engine2/releases/tag/dados-nnue-g2). A lista completa de comandos e opções está em [docs/uci.md](docs/uci.md).

## 3. Ferramentas em Rust

Estas ferramentas jogam partidas entre motores. Um juiz independente confere lances ilegais e estouro de tempo, e o resultado vem com placar, diferença de Elo e margem de erro.

Você precisa do motor do item 2 e do Rust 1.88 ou mais novo (testado com 1.97). Instale pelo [rustup](https://rustup.rs), porque o `cargo` do `apt` costuma ser velho demais.

```bash
cd tools && cargo build --release && cd ..
tools/target/release/chess-tools play --engine1 build/chess_engine --games 10 --tc 1000+20
```

Sem `--engine2`, o motor joga contra si mesmo. Com dois motores diferentes, a ferramenta compara versões ou mede o motor contra o Stockfish com força limitada; o Stockfish entra só como programa externo, para comparar. `chess-tools --help` lista as opções, e o comando `check-analysis` confere `go infinite`, `stop` e MultiPV.

## Para desenvolver

O `scripts/verify.sh` compila tudo e roda todos os testes em cerca de um minuto. Ele pede mais do que os itens acima: Ninja, Node, Python 3, Rust 1.88 ou mais novo e o compilador de WebAssembly. Foi testado com Node 22; o Node do `apt` no Ubuntu 24.04 é mais antigo. No Ubuntu 24.04, instale o que falta com:

```bash
sudo apt-get install -y ninja-build clang-18 lld-18 libc++-18-dev-wasm32 libclang-rt-18-dev-wasm32 wasi-libc
```

O teste do app no navegador usa o Playwright. Sem ele, esse passo é pulado sem aviso, então confira se a saída mostra a linha de verificações do navegador.

| Pasta | O quê |
|---|---|
| `engine/` | o motor (C++17): regras, busca, UCI, testes de perft e de busca |
| `engine/wasm/` | o mesmo motor compilado para WebAssembly (usado pelo app) |
| `tools/` | ferramentas em Rust: partidas entre motores com juiz independente, comparação de versões e contra o Stockfish |
| `app/` | o app de jogo (fontes em `app/src`; `python3 app/build.py` monta o `xadrez.html`) |

Quem for continuar o trabalho deve começar pelo `HANDOFF.md`, que registra o contexto, as decisões e o que falta fazer.

## Licença

MIT, em `LICENSE`.
