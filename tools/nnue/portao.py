"""Portão antes do SPRT: a rede prevê melhor que a avaliação clássica num conjunto de validação fixo?

    python portao.py MOTOR validacao.txt [rede.mnue ...] [--wdl 0.4]

Entrada: linhas "FEN | centipeões | resultado" (ADR 0003), do ponto de vista das brancas. As avaliações estáticas saem
do próprio motor (comando "eval"), então a rede é medida com a mesma conta que o jogo usa. Cada avaliador ganha a
escala que melhor o favorece: o que se compara é a ordem das posições, não a unidade.
"""

import argparse
import os
import subprocess

import numpy as np


def read(path):
    fens, white, result = [], [], []
    with open(path, encoding="ascii") as f:
        for line in f:
            if line.startswith("#") or not line.endswith("\n"):
                continue
            fen, cp, res = line.rstrip("\n").split(" | ")
            fens.append(fen)
            white.append(int(cp))
            result.append(np.nan if res == "?" else float(res))
    return fens, np.array(white, float), np.array(result)


def static_evals(engine, fens, net):
    # "<empty>" pede a clássica: sem setoption o motor usaria a rede embutida
    script = f"setoption name EvalFile value {net or '<empty>'}\n" + "".join(f"position fen {f}\neval\n" for f in fens) + "quit\n"
    out = subprocess.run([engine], input=script, capture_output=True, text=True, timeout=3600).stdout.splitlines()
    errors = [l for l in out if l.startswith("info string erro")]
    values = [int(l.split()[2]) for l in out if l.startswith("eval static")]
    if errors or len(values) != len(fens):
        raise SystemExit(f"o motor falhou: {errors[:1]} ({len(values)} avaliacoes para {len(fens)} posicoes)")
    sign = np.array([1 if f.split(" ")[1] == "w" else -1 for f in fens])  # "eval" é de quem joga; aqui, das brancas
    return np.array(values, float) * sign


def best_error(cp, target):
    """Menor erro quadrático de sigmoid(cp/escala) contra o alvo, escolhendo a escala."""
    lo, hi = 30.0, 2000.0
    error = lambda s: np.mean((target - 1 / (1 + np.exp(-np.clip(cp / s, -40, 40)))) ** 2)
    for _ in range(60):
        a, b = lo + (hi - lo) / 3, hi - (hi - lo) / 3
        lo, hi = (lo, b) if error(a) < error(b) else (a, hi)
    return error(lo), lo


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("engine")
    ap.add_argument("data")
    ap.add_argument("nets", nargs="*")
    ap.add_argument("--wdl", type=float, default=0.4)
    args = ap.parse_args()
    fens, score, result = read(args.data)
    # o alvo do treino: a busca (na escala ajustada a estas posições) misturada com o resultado da partida
    known = ~np.isnan(result)
    if not known.any():
        raise SystemExit(f"{args.data}: nenhuma posicao com resultado, nada para medir")
    _, scale = best_error(score[known], result[known])
    target = 1 / (1 + np.exp(-np.clip(score / scale, -40, 40)))
    target = np.where(known, (1 - args.wdl) * target + args.wdl * np.nan_to_num(result), target)
    print(f"posicoes={len(fens)} escala_do_alvo={scale:.0f}")
    classical, worse = None, []
    for name, net in [("classica", None)] + [(n, os.path.abspath(n)) for n in args.nets]:
        cp = static_evals(os.path.abspath(args.engine), fens, net)
        error, fitted = best_error(cp, target)
        outcome, _ = best_error(cp[known], result[known])
        print(f"{name}: erro_no_alvo={error:.6f} erro_no_resultado={outcome:.6f} escala={fitted:.0f}")
        if net is None:
            classical = error
        elif error >= classical:
            worse.append(name)
    if worse:
        raise SystemExit(f"reprovada(s), erro no alvo maior que o da classica: {', '.join(worse)}")


if __name__ == "__main__":
    main()
