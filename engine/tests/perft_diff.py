"""Perft diferencial: compara, lance por lance, a contagem de perft do Mapinguari com a do Stockfish em posições de partidas
aleatórias. É o juiz EXTERNO da legalidade dos lances: o fuzzer só prova consistência interna e o perft_suite.txt tem poucas
posições. Uso: py engine/tests/perft_diff.py <motor> <stockfish> <fuzz> [posições=300] [profundidade=4] [semente=7]
Sai com 0 se tudo bate (ou se o Stockfish não existe: pula), 1 se há divergência, 2 em erro de uso ou do ambiente.
"""
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uci_robust import Engine  # noqa: E402  (só lê definições; o main do outro arquivo não roda)

LANCE = re.compile(r"^([a-h][1-8][a-h][1-8][qrbn]?): (\d+)$")


def perft(e, fen, profundidade):
    """(contagem por lance, total) segundo o motor `e`."""
    antes = len(e.seen)
    e.send("position fen " + fen)
    e.send("go perft %d" % profundidade)
    if e.read_until(lambda l: l.startswith("Nodes"), 120) is None:
        raise RuntimeError("o motor não respondeu o perft de " + fen)
    por_lance = {}
    for linha in e.seen[antes:]:
        m = LANCE.match(linha)
        if m:
            por_lance[m.group(1)] = int(m.group(2))
    total = int(e.seen[-1].split(":")[1])
    return por_lance, total


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        return 2
    motor, stockfish, fuzz = sys.argv[1:4]
    quantas = int(sys.argv[4]) if len(sys.argv) > 4 else 300
    profundidade = int(sys.argv[5]) if len(sys.argv) > 5 else 4
    semente = sys.argv[6] if len(sys.argv) > 6 else "7"
    if not os.path.exists(stockfish):
        print("perft-diff: Stockfish não encontrado em %s; pulando (instale-o, ver docs/ambiente.md)" % stockfish)
        return 0
    saida = subprocess.run([fuzz, str(quantas * 400), semente, "dump", str(quantas)], capture_output=True, text=True).stdout
    fens = [l[4:] for l in saida.splitlines() if l.startswith("FEN ")]
    if not fens:
        print("perft-diff: o fuzzer não despejou posições")
        return 2
    nosso, sf = Engine(motor), Engine(stockfish)
    sf.send("uci")
    if sf.read_until(lambda l: l == "uciok", 20) is None:
        print("perft-diff: o Stockfish não respondeu ao handshake")
        return 2
    divergencias = []
    try:
        for fen in fens:
            a, ta = perft(nosso, fen, profundidade)
            b, tb = perft(sf, fen, profundidade)
            if a != b or ta != tb:
                divergencias.append((fen, ta, tb, sorted(set(a.items()) ^ set(b.items()))[:4]))
    finally:
        nosso.close()
        sf.close()
    print("perft-diff: %d posições, profundidade %d, %d divergência(s)" % (len(fens), profundidade, len(divergencias)))
    for fen, ta, tb, dif in divergencias[:5]:
        print("  DIVERGE %s | nosso %d | stockfish %d | %s" % (fen, ta, tb, dif))
    return 1 if divergencias else 0


if __name__ == "__main__":
    sys.exit(main())
