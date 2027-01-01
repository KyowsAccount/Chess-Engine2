# Montar o ambiente em outro computador

O repositório tem o motor, os testes, as medições e as notas. Três coisas ficam **fora** dele, de propósito (licença GPL e tamanho): o Stockfish 19, o fastchess e os livros de aberturas. Este guia refaz tudo em um PC novo. Escrito em 2026-12-17 a partir do Windows 11 onde as medições foram feitas.

## 1. Pegar o código

```bash
git clone https://github.com/KyowsAccount/Chess-Engine2.git
cd Chess-Engine2
git switch main        # tem todo o trabalho até 2026-12-28; a branch em andamento, se houver, está no HANDOFF.md
```

Um PC por vez em cada branch. Antes de trocar de PC: `git push`; no outro, `git pull`. Cada fase termina com um commit e, com autorização do usuário, um push.

## 2. Programas necessários

| Para quê | Windows (usado aqui) | Linux |
|---|---|---|
| Compilar o motor | g++ 15.2 MinGW-w64 UCRT, CMake ≥ 3.16, Ninja | g++ ≥ 11, CMake, Ninja |
| Motor BMI2, opcional (ADR 0009) | o mesmo, com `-DCHESS_BMI2=ON` numa pasta só para ele, como `build/bmi2`. Só para Intel a partir do Haswell e AMD a partir do Zen 3 | idem |
| Rodar scripts e `make` | Git Bash, `mingw32-make` (do MinGW) | bash, make |
| Teste `uci_robust.py` | Python 3 pelo comando `py` (o `python` da Microsoft Store não serve) | `python3` |

O motor usa `__builtin_popcountll` e afins: precisa de GCC ou Clang. MSVC não compila. A ferramenta Rust em `tools/` (partidas e juiz) precisa de `cargo`, que **não** foi instalado neste PC; as medições da Fase 0 usam o fastchess no lugar dela.

## 3. Programas externos (ficam em `~/Tools`, fora do repositório)

O `Makefile` procura em `$(TOOLS)`, que no Windows é `%USERPROFILE%/Tools`. Para outro lugar: `mingw32-make elo TOOLS=/outro/lugar`.

| Programa | Versão | Origem | SHA-256 do arquivo baixado | Destino |
|---|---|---|---|---|
| Stockfish | 19 (`sf_19`, publicada em 2026-09-05) | `https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip` (Linux: `stockfish-linux-x86-64-universal.tar.gz` na mesma página) | `3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7` (Windows, 81.431.614 bytes) | `Tools/stockfish19/` |
| fastchess | 1.8.3 (`v1.8.3-alpha`, publicada em 2026-11-07; o "alpha" é só o nome que o projeto usa) | `https://github.com/Disservin/fastchess/releases/download/v1.8.3-alpha/fastchess-windows-x86-64.zip` | `e4c66cceec4122d0638022da55e6841487a1dd9a4819685893749dbd7c645033` (7.192.293 bytes) | `Tools/fastchess/` |
| Livro `UHO_Lichess_4852_v1.epd` (SPRT entre versões) | repositório `official-stockfish/books` (CC0) | `https://raw.githubusercontent.com/official-stockfish/books/master/UHO_Lichess_4852_v1.epd.zip` | `4e298f11e8acfa106babe02968f2e61582145e7874c59284690b20b9650e0e07` | `Tools/books/` (descompactar) |
| Livro `8moves_v3.pgn` (escada contra o Stockfish) | idem | `.../8moves_v3.pgn.zip` | `7e1e9dd118b4bb97d8a8b5b8a790c86e21f8509d59a27d2883767d94477be02e` | `Tools/books/` (descompactar) |
| `wac.epd` (*Win At Chess*, 300 posições táticas, para o teste de fumaça da seção 5) | cópia fixada no commit `b7942c1` | `https://raw.githubusercontent.com/lithander/MinimalChessEngine/b7942c1ed22d2486f5a7e01d9a0f4d822059e8b3/MinimalChessBoard/wac.epd` (repositório MIT; byte a byte igual à de `kervinck/floyd`) | `9bfb7b42cf5bbc7f3d60ff767ca3be460e0ae4d9110ef9a71ddf0bd7071d4d46` (22.862 bytes) | `Tools/wac/` |
| wasi-sdk 35.0 (só para o site: compila o motor para WebAssembly) | `wasi-sdk-35` (publicada em 2026-12-11) | `https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-35/wasi-sdk-35.0-x86_64-windows.tar.gz` | `1b7b1a913800d15a033e70ec0d2ea5809023e683e08d0d57fd88c752545935ab` (674.205.817 bytes) | `Tools/wasi-sdk/` (extrair) |

**Motor em WebAssembly para o site** (sempre com o wasi-sdk: o clang 18 do Ubuntu passa nos testes, mas o motor sai uns 17% mais lento). No Windows, no Git Bash, da raiz do projeto:

```bash
S=$(cygpath -m "$HOME/Tools/wasi-sdk/wasi-sdk-35.0-x86_64-windows")
CXX="$S/bin/clang++.exe" SYSROOT="$S/share/wasi-sysroot" TARGET=wasm32-wasip1 bash engine/wasm/build.sh
node --no-warnings engine/wasm/test_wasm.mjs   # 46 verificações, 0 falhas
```

No Linux, o pacote é `wasi-sdk-35.0-x86_64-linux.tar.gz`, na mesma página (SHA-256 `92848e3c1e3ba924d88489232ab916af7e7ff143ae9dd5f0e437ee0ba4e88d72`, calculado no arquivo baixado), e o compilador é `$S/bin/clang++`.

Pastas esperadas pelo `Makefile` (Windows): `Tools/fastchess/fastchess-windows-x86-64/fastchess.exe`, `Tools/stockfish19/stockfish/stockfish-windows-x86-64-universal.exe`, `Tools/books/UHO_Lichess_4852_v1.epd`, `Tools/books/8moves_v3.pgn`. Confira o Stockfish com `printf 'uci\nquit\n' | <stockfish> | grep "id name"`: tem que dizer `Stockfish 19`.

## 4. Conferir que o PC novo está igual

```bash
mingw32-make bench        # tem que imprimir 79631 nodes desde a rede g3, com a rede embutida (era 3324716 no HEAD da `fase-2` e 7620255 na Fase 0, `66cbe2f`; o número independe da máquina, os nós por segundo não, e **muda a cada ideia de busca aceita**: o valor vigente está no `HANDOFF.md`)
mingw32-make test         # 15 de 15 testes
mingw32-make perft-deep   # 5 de 5, cerca de 2 minutos
```

Se o `bench` der outro total, o motor compilado não é o do commit (ou o `Hash` não é 16 MB).

## 5. Medir sem enganar

- **Elo é da máquina.** Os 2018 ±50 de `docs/elo.md` valem para o i3-9100 com 3 partidas em paralelo e 2 s + 0,03 s. Em outro PC, registre CPU, partidas em paralelo e controle de tempo, e não compare número com número sem isso. O que **não** muda de PC para PC: o `bench`, o perft e o resultado de um SPRT entre duas versões rodadas no mesmo PC.
- **Mudança na busca:** só entra com SPRT aceito (`mingw32-make sprt OLD=<binário da versão anterior> ELO1=3`). O binário OLD tem que ser compilado do commit anterior, no mesmo PC.
- **Teste de fumaça antes de cada SPRT** (uns 7 s; o mesmo resultado em toda rodada): `py tools/medicoes/wac.py build/chess_engine.exe "$USERPROFILE/Tools/wac/wac.epd"` (no Git Bash). Com o padrão de 100 mil nós: `b6cdffe` 144/300, com o lance nulo (código de `9d97e3a`) **162/300**; com a rede embutida (`c40343a`), 236/300. Compare com a versão anterior: **queda é sinal para investigar antes de gastar horas de SPRT**; subir não prova nada, quem decide é o SPRT. **É um alarme fraco** (cópias com defeito de propósito, 2026-12-21): serve para ver uma mudança estragar o que já funcionava (sinal invertido no lance nulo: 162 → 147), mas um defeito na técnica que está entrando pode passar, porque 147 ainda é **mais** que os 144 da versão sem lance nulo; e com a quiescência desligada o número **subiu** para 173 (com os mesmos nós a busca vai mais fundo).
- **Contra o Stockfish:** `Move Overhead=20` e `Threads=1` (o `make elo` já faz). Com `Move Overhead=50` e relógio curto o Stockfish joga em profundidade 1 e a rodada não vale. Se o Stockfish estourar o tempo, descarte a rodada.
- **Estouro de tempo do Mapinguari** conta como derrota e deve ser anotado (hoje há 2 em 200 partidas, ver `docs/elo.md`).

## 6. Onde está cada coisa

| O quê | Onde |
|---|---|
| Estado do projeto e próximo passo | `HANDOFF.md` (seção "Atualização 2026-12-17" no topo) |
| Elo, medições e marcos M1 a M5 | `docs/elo.md` e `tools/medicoes/logs/fase0-*` |
| Perguntas de engenheiro antes de cada fase | `docs/reflexao/fase-N.md` |
| Revisão do código do motor (achados F1 a F27 e plano de correção) | `engine/grill-report-2026-12-17.md` |
| UCI suportado | `docs/uci.md` |
| Estudo das outras engines (Fase 1) | `docs/research/` |
| Regras do usuário e idioma | `CLAUDE.md` |

## 7. Para a revisão final com outra ferramenta (por exemplo o Codex)

Peça que comece por `HANDOFF.md`, depois `engine/grill-report-2026-12-17.md` (seguem sem correção: F6, F14 e F17 a F20; **F9, F10, F16 e F21 já foram corrigidos**, ver os commits no `HANDOFF.md`) e `docs/research/sintese.md`. Regras que valem para qualquer ferramenta: o Stockfish é só um programa externo (nunca copiar código dele, que é GPL); nenhuma melhora de força entra sem SPRT; toda correção de bug começa por um teste que falha; nada de "pronto" sem rodar o comando e mostrar a saída.
