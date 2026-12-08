# Chess-Engine2

Um motor de xadrez escrito do zero em C++17, com ferramentas de teste em Rust e um app para jogar contra ele. O motor fala UCI, o protocolo padrão dos motores de xadrez.

Há três jeitos de usar o projeto. Escolha o seu.

## 1. Só jogar (sem instalar nada)

1. Baixe **`app/xadrez.html`**: abra o arquivo no GitHub e clique em *Download raw file*.
2. Dê dois cliques nele. Abre no navegador, sem instalar nada e sem internet.

Você joga contra o motor (cinco níveis) e ele rotula cada lance, o seu e o dele:
**Livro, Brilhante, Excelente, Bom, Imprecisão, Erro e Capivarada.**
Clique nos lances da lista (ou use as setas do teclado) para rever a partida.

Os rótulos são a opinião deste motor, que é bem mais fraco que um Stockfish. Detalhes em "Como os rótulos funcionam", dentro do próprio app.
Testado no Chromium; Firefox e Safari ainda não foram testados.

## 2. Usar o motor (compilar e conectar a uma interface)

Precisa de `git`, CMake 3.16 ou mais novo e um compilador C++17 que seja GCC ou Clang. Testado no Linux. **Windows e macOS não foram testados**; no Windows, o caminho mais provável é o WSL (também não testado). O Visual Studio (MSVC) não serve: o motor usa recursos do GCC/Clang.

```bash
git clone https://github.com/KyowsAccount/Chess-Engine2.git
cd Chess-Engine2
cmake -S engine -B build && cmake --build build
```

Em alguns segundos sai o motor, em `build/chess_engine`. Para conferir que funciona, mande lances por UCI:

```bash
printf 'uci\nisready\nposition startpos moves e2e4\ngo movetime 1000\n' | ./build/chess_engine
```

A resposta termina em `bestmove ...`. Em uma interface gráfica que aceite motores UCI (por exemplo o Cute Chess), cadastre o arquivo `build/chess_engine` como motor novo. **Isso ainda não foi testado**: o motor foi testado com a ferramenta do item 3, que confere cada lance e cada relógio.

Comandos aceitos: `uci`, `isready`, `ucinewgame`, `position`, `go` (`depth`, `movetime`, `wtime`/`btime`/`winc`/`binc`, `infinite`), `stop`, `setoption`, `quit` e `d` (mostra o tabuleiro). A única opção é `MultiPV` (1 a 256), para analisar várias linhas. Ainda não existem `go ponder`, `go nodes`, `go mate` nem `searchmoves`.

## 3. Ferramentas em Rust (partidas entre motores)

Precisa do motor do item 2 e do Rust **1.88 ou mais novo** (instale pelo [rustup](https://rustup.rs); o `cargo` do `apt` costuma ser velho demais; testado com 1.97). A ferramenta joga partidas, com um juiz independente que confere lances ilegais e estouro de tempo, e mostra o placar com a diferença de Elo e a margem de erro.

```bash
cd tools && cargo build --release && cd ..
tools/target/release/chess-tools play --engine1 build/chess_engine --games 10 --tc 1000+20
```

Sem `--engine2`, o motor joga contra si mesmo. Com dois motores diferentes, compara versões ou mede contra o Stockfish com força limitada. `chess-tools --help` lista todas as opções, e `check-analysis` confere `go infinite`, `stop` e MultiPV. O Stockfish é usado só como programa externo, para comparar.

## Para desenvolver

`scripts/verify.sh` compila tudo e roda todos os testes (~1 min). Ele exige mais do que os itens acima: Ninja, Node, Python 3, Rust 1.88+ e o compilador de WebAssembly (testado com Node 22; o Node do `apt` do Ubuntu 24.04 é mais antigo). No Ubuntu 24.04:

```bash
sudo apt-get install -y ninja-build clang-18 lld-18 libc++-18-dev-wasm32 libclang-rt-18-dev-wasm32 wasi-libc
```

O teste do app no navegador usa o Playwright; sem ele, esse passo é **pulado em silêncio** (confira que a saída mostra a linha de verificações do navegador).

| Pasta | O quê |
|---|---|
| `engine/` | o motor (C++17): regras, busca, UCI, testes de perft e de busca |
| `engine/wasm/` | o mesmo motor compilado para WebAssembly (usado pelo app) |
| `tools/` | ferramentas em Rust: partidas entre motores com juiz independente, comparação de versões e contra o Stockfish |
| `app/` | o app de jogo (fontes em `app/src`; `python3 app/build.py` monta o `xadrez.html`) |

Para quem continua o trabalho: leia o `HANDOFF.md`.

## Licença

MIT, em `LICENSE`.
