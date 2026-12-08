# Chess-Engine2

Um motor de xadrez escrito do zero (C++), com ferramentas de teste em Rust e um app para jogar contra ele.

## Jogar

1. Baixe o arquivo **`app/xadrez.html`**: abra-o no GitHub e clique em *Download raw file*. (Enquanto não houver um pull request para `main`, ele está na branch `claude/fervent-hawking-q60ryq`.)
2. Dê dois cliques nele. Abre no navegador, sem instalar nada e sem internet.

Você joga contra o motor (cinco níveis) e ele rotula cada lance, o seu e o dele:
**Livro, Brilhante, Excelente, Bom, Imprecisão, Erro e Capivarada.**
Clique nos lances da lista (ou use as setas do teclado) para rever a partida.

Os rótulos são a opinião deste motor, que é bem mais fraco que um Stockfish. Detalhes em "Como os rótulos funcionam", dentro do próprio app.
Testado no Chromium; Firefox e Safari ainda não foram testados.

## Para desenvolver

`scripts/verify.sh` compila tudo e roda todos os testes (~1 min). O que cada pasta faz:

| Pasta | O quê |
|---|---|
| `engine/` | o motor (C++17): regras, busca, UCI, testes de perft e de busca |
| `engine/wasm/` | o mesmo motor compilado para WebAssembly (usado pelo app) |
| `tools/` | ferramentas em Rust: partidas entre motores com juiz independente, comparação de versões e contra o Stockfish |
| `app/` | o app de jogo (fontes em `app/src`; `python3 app/build.py` monta o `xadrez.html`) |

Para quem continua o trabalho: leia o `HANDOFF.md`.
