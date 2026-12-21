#!/usr/bin/env python3
"""Teste de fumaça tático: quantas posições de um EPD (WAC) o motor acerta com um teto de nós.

Uso: py tools/medicoes/wac.py <motor> <arquivo.epd> [nós]

Não é critério de aceite (isso é o SPRT): serve para ver busca quebrada antes de gastar horas de partidas.
O limite é em nós, não em profundidade: lance nulo, LMR e futilidade acertam menos na mesma
profundidade mesmo deixando o motor mais forte.

Alarme fraco: vê uma mudança estragar o que já funcionava, mas um defeito na própria técnica nova
pode passar, e com a quiescência desligada de propósito o número SUBIU (ver docs/ambiente.md).
"""
import os
import re
import subprocess
import sys


def tabuleiro(fen):
    casas = {}
    for r, linha in enumerate(fen.split()[0].split("/")):
        coluna = 0
        for c in linha:
            if c.isdigit():
                coluna += int(c)
            else:
                casas["abcdefgh"[coluna] + str(8 - r)] = c
                coluna += 1
    return casas


def lances_do_san(san, legais, casas):
    """Lances UCI legais que correspondem a um lance em notação algébrica (SAN)."""
    s = san.rstrip("+#!?")
    if s in ("O-O", "O-O-O"):
        coluna = "g" if s == "O-O" else "c"
        return [u for u in legais if casas[u[:2]] in "Kk" and u[0] == "e" and u[2] == coluna]
    peca, col, lin, destino, promo = re.fullmatch(
        r"([KQRBN]?)([a-h]?)([1-8]?)x?([a-h][1-8])(?:=?([QRBN]))?", s).groups()
    if not peca and not col:
        col = destino[0]  # avanço de peão: sai da mesma coluna
    return [u for u in legais
            if casas[u[:2]].upper() == (peca or "P") and u[2:4] == destino
            and (not col or u[0] == col) and (not lin or u[1] == lin)
            and u[4:] == (promo or "").lower()]


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    motor, epd = os.path.abspath(sys.argv[1]), sys.argv[2]  # no Windows o Popen não acha caminho relativo com /
    nos = int(sys.argv[3]) if len(sys.argv) > 3 else 100000

    p = subprocess.Popen([motor], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def manda(cmd):
        p.stdin.write(cmd + "\n")
        p.stdin.flush()

    def ate(prefixo):
        linhas = []
        for linha in p.stdout:
            if "info string erro" in linha:
                sys.exit("motor: " + linha.strip())
            linhas.append(linha.strip())
            if linha.startswith(prefixo):
                return linhas
        sys.exit("o motor encerrou antes de responder " + prefixo)

    total, erradas = 0, []
    with open(epd, encoding="utf-8") as arquivo:
        for registro in arquivo:
            if not registro.strip():
                continue
            fen = " ".join(registro.split()[:4])
            nome = re.search(r'id "([^"]+)"', registro).group(1)
            melhores = re.search(r"\bbm ([^;]+);", registro).group(1).split()

            manda("ucinewgame")
            manda(f"position fen {fen} 0 1")
            manda("go perft 1")
            legais = [m.group(1) for m in (re.match(r"([a-h][1-8][a-h][1-8][qrbn]?):", l) for l in ate("Nodes:")) if m]

            casas, esperados = tabuleiro(fen), set()
            for san in melhores:
                achados = lances_do_san(san, legais, casas)
                if len(achados) != 1:
                    sys.exit(f"{nome}: '{san}' casa com {achados} entre os lances legais")
                esperados.add(achados[0])

            manda(f"go nodes {nos}")
            total += 1
            if ate("bestmove")[-1].split()[1] not in esperados:
                erradas.append(nome)

    manda("quit")
    p.wait()
    print(f"resolvidas {total - len(erradas)}/{total} ({nos} nodes)")
    print("erradas: " + " ".join(erradas))


if __name__ == "__main__":
    main()
