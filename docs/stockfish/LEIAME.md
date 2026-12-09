# Stockfish 19 (versão lite) no site

Esta pasta guarda o Stockfish que o site usa para jogar os níveis mais fortes e para analisar partidas. Ele **só existe no
site**: o `xadrez.html` que se baixa para jogar sem internet não o inclui.

## O que é

Stockfish.js 19.0.1, de Nathan Rugg (Chess.com), que é o Stockfish 19 compilado para WebAssembly. A versão lite usa uma
rede neural bem menor que a do Stockfish completo: cabe em 1,8 MB e roda em qualquer hospedagem, mas é mais fraca que o
Stockfish completo. Quanto mais fraca, medimos em `tools/medicoes/niveis.md`.

## Licença e código-fonte

Stockfish é software livre sob a **GPL-3.0**. O texto da licença está em `Copying.txt`, nesta pasta.
O código-fonte, como a GPL exige que se ofereça:

- Stockfish.js (o que gerou estes arquivos): <https://github.com/nmrugg/stockfish.js>, versão 19.0.1
  (<https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.1>)
- Stockfish: <https://github.com/official-stockfish/Stockfish>

O resto do projeto é MIT. O app conversa com o Stockfish só por mensagens UCI entre a página e um Web Worker, e o
Stockfish continua sendo um programa à parte, com a licença dele.

## Os arquivos

Copiados sem alteração do pacote npm `stockfish@19.0.1` (hash de integridade do pacote, conferido contra o registro do
npm: `sha512-bTwsO4e9HAwPBKls1+szcfibmaWRNzTF20rQE/XPdB3LOSoT6XTZDr1zYwriwSRRFT5MkvqrglPmJrKEVXGnyQ==`).

| Arquivo | sha256 |
|---|---|
| `stockfish-19-lite-single.js` | `ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a` |
| `stockfish-19-lite-single.wasm` | `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de` |
| `Copying.txt` | `0b383d5a63da644f628d99c33976ea6487ed89aaa59f0b3257992deac1171e6b` |

Para conferir: `sha256sum docs/stockfish/*`.

## Como o app usa

`jogar.html` abre um Web Worker com `stockfish/stockfish-19-lite-single.js` e espera o `uciok` por até 8 s. Se o arquivo
não existe (arquivo baixado, aberto por `file://`) ou não responde, o Stockfish simplesmente não aparece. São dois
Workers: um joga (com `UCI_LimitStrength` e `UCI_Elo`) e outro analisa (sem limite). O servidor precisa mandar o `.wasm`
como `application/wasm`. Os testes do repositório conferem isso num servidor local; no GitHub Pages só dá para confirmar
depois de publicado.
