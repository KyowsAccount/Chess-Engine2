# UCI no Mapinguari

UCI é o protocolo de texto que as interfaces gráficas e os programas de partidas usam para falar com o motor. Estado em 2026-12-17.

## Comandos

| Comando | Suporte |
|---|---|
| `uci`, `isready`, `ucinewgame`, `quit` | sim |
| `position startpos|fen ... [moves ...]` | sim. Lance em maiúsculas é aceito. Se o `position` for recusado, o `go` seguinte responde `bestmove 0000` até chegar um `position` válido |
| `setoption name N [value V]` | sim. Para a busca antes de mudar qualquer opção. Valor que não é número e opção desconhecida geram `info string erro: ...` |
| `go` com `wtime btime winc binc movestogo movetime depth nodes mate searchmoves infinite ponder` | sim, todos |
| `stop`, `ponderhit` | sim. O `ponderhit` reinicia a busca com o relógio real, aproveitando a tabela de transposição |
| `debug`, `register` | aceitos e ignorados (o UCI permite) |
| `bench [profundidade]` | extra: 8 posições, profundidade 7 por padrão, tabela limpa antes de cada uma. Imprime o total de nós, a assinatura da busca. Também funciona como `chess_engine bench` |
| `go perft N`, `go perftkeys N`, `d`, `eval`, `evalfeat` | extras de depuração. O perft aceita até a profundidade 15 |

## Opções

`Hash` (1 a 1024 MB, padrão 16), `Clear Hash` (botão), `MultiPV` (1 a 256), `Ponder` (liga o lance de ponder no `bestmove`), `Move Overhead` (0 a 5000 ms, padrão 30), `EvalFile` (`<embutida>`, o padrão, usa a rede neural que vai dentro do executável; `<empty>` usa a avaliação clássica; um caminho carrega um arquivo `.mnue`). Num processador x86-64 sem AVX2 a rede embutida fica desligada e o motor avisa; para usar redes nele, compile com `-DCHESS_AVX2=OFF`.

## O que não existe, e por quê

- **`Threads`:** a busca usa uma thread só. A opção só será anunciada quando o Lazy SMP existir; anunciar uma opção sem efeito enganaria quem mede.
- **`UCI_AnalyseMode`, `UCI_Chess960`, `UCI_LimitStrength`, `UCI_Elo`:** nada na busca muda com elas hoje.
- **`info currmove`, `hashfull`, `seldepth`:** o `info` sai só no fim de cada iteração, com `depth multipv score nodes nps time pv`.

## Limites conhecidos

- `go nodes N` confere o limite a cada 1.024 nós e ao fim de cada iteração: pode passar de N em até uns mil nós. A profundidade 1 sempre termina.
- Uma FEN é recusada se tiver material impossível (mais de 8 peões, ou peças além do conjunto inicial sem peão que possa ter sido promovido).
- Os testes estão em `engine/tests/uci_robust.py` (stdin aberto) e `engine/tests/uci_tactics.sh`.
