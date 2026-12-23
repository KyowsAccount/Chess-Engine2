"""Confere uma amostra dos rótulos do datagen contra o Stockfish (programa externo, GPL: nada dele entra no projeto).

    python conferir.py STOCKFISH autojogo1.txt [mais.txt ...] [--amostra 2000] [--nos 100000] [--semente 1]

Entrada: linhas "FEN | centipeões | resultado" (ADR 0003), do ponto de vista das brancas. Precisa do python-chess.
Como as unidades dos dois motores diferem, cada um vira chance de vitória com a escala que melhor prevê o resultado
das próprias partidas (a do Stockfish é ajustada nesta amostra). "Divergência" é uma diferença acima de 25 pontos.
"""

import argparse
import random

import chess
import chess.engine
import numpy as np

LIMITE = 0.25


def fit(cp, result):
    lo, hi = 20.0, 2000.0
    error = lambda s: np.mean((result - 1 / (1 + np.exp(-np.clip(cp / s, -40, 40)))) ** 2)
    for _ in range(60):
        a, b = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        lo, hi = (lo, b) if error(a) < error(b) else (a, hi)
    return lo


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("stockfish")
    ap.add_argument("inputs", nargs="+")
    ap.add_argument("--amostra", type=int, default=2000)
    ap.add_argument("--nos", type=int, default=100_000)
    ap.add_argument("--semente", type=int, default=1)
    args = ap.parse_args()

    # amostragem por reservatório: os arquivos não cabem de uma vez na memória
    rng, sample, seen = random.Random(args.semente), [], 0
    for path in args.inputs:
        with open(path, encoding="ascii") as f:
            for line in f:
                if line.startswith("#") or not line.endswith("\n"):
                    continue
                seen += 1
                if len(sample) < args.amostra:
                    sample.append(line)
                elif rng.randrange(seen) < args.amostra:
                    sample[rng.randrange(args.amostra)] = line

    ours, theirs, result, fens, invalid = [], [], [], [], 0
    engine = chess.engine.SimpleEngine.popen_uci(args.stockfish)
    try:
        engine.configure({"Threads": 1, "Hash": 64})
        for line in sample:
            fen, cp, res = line.rstrip("\n").split(" | ")
            board = chess.Board(fen)
            if not board.is_valid():
                invalid += 1
                continue
            info = engine.analyse(board, chess.engine.Limit(nodes=args.nos))
            ours.append(int(cp))
            theirs.append(info["score"].white().score(mate_score=10000))
            result.append(np.nan if res == "?" else float(res))
            fens.append(fen)
    finally:
        engine.quit()

    ours, theirs, result = np.array(ours, float), np.array(theirs, float), np.array(result)
    known = ~np.isnan(result)
    s_ours, s_theirs = fit(ours[known], result[known]), fit(theirs[known], result[known])
    p_ours, p_theirs = 1 / (1 + np.exp(-np.clip(ours / s_ours, -40, 40))), 1 / (1 + np.exp(-np.clip(theirs / s_theirs, -40, 40)))
    gap = np.abs(p_ours - p_theirs)
    opposite = np.mean(((p_ours > 0.65) & (p_theirs < 0.35)) | ((p_ours < 0.35) & (p_theirs > 0.65)))
    ranks = [np.argsort(np.argsort(v)) for v in (ours, theirs)]
    print(f"posicoes_no_arquivo={seen} amostra={len(ours)} invalidas={invalid} nos_stockfish={args.nos}")
    print(f"escala: mapinguari={s_ours:.0f} stockfish={s_theirs:.0f}")
    print(f"correlacao_de_ordem={np.corrcoef(ranks[0], ranks[1])[0, 1]:.3f} diferenca_media={gap.mean():.3f}")
    print(f"divergencia(>{LIMITE:.2f})={np.mean(gap > LIMITE):.1%} lados_opostos={opposite:.1%}")
    print(f"erro_no_resultado: mapinguari={np.mean((result[known] - p_ours[known]) ** 2):.4f} "
          f"stockfish={np.mean((result[known] - p_theirs[known]) ** 2):.4f}")
    for i in np.argsort(-gap)[:5]:
        print(f"pior: {fens[i]} | mapinguari {ours[i]:+.0f} | stockfish {theirs[i]:+.0f} | resultado {result[i]}")


if __name__ == "__main__":
    main()
