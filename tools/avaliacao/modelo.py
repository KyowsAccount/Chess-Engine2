#!/usr/bin/env python3
"""Modelo em Python da avaliação estática do motor (engine/src/eval.cpp), para o ajuste da Fase 7 (tools/medicoes/fase7.md).

O ajuste só vale se este modelo calcular EXATAMENTE o que o motor calcula. Por isso:
  python3 modelo.py conferir POSICOES.bin [eval_params.h]
compara o modelo com a avaliação que o próprio motor gravou em cada posição (campo `est`) e faz controles negativos: tirar o espelho das pretas
ou trocar o sinal do bônus de tempo TEM de fazer a conferência falhar.
"""
import re
import sys

import numpy as np

DTYPE = np.dtype([('game', '<u4'), ('res', 'u1'), ('stm', 'u1'), ('fase', 'u1'), ('n', 'u1'), ('p', '<u2', 32), ('est', '<i4'), ('ex', 'i1', 16)])
assert DTYPE.itemsize == 92


def carregar(caminho):
    return np.fromfile(caminho, dtype=DTYPE)


def ler_params(caminho):
    """Lê EVAL_MG, EVAL_EG (6x64) e EVAL_TEMPO de eval_params.h."""
    t = open(caminho, encoding='utf-8').read()
    out = {}
    for nome in ('EVAL_MG', 'EVAL_EG'):
        corpo = re.search(r'constexpr int %s\[6\]\[64\] = \{(.*?)\n\};' % nome, t, re.S).group(1)
        nums = [int(x) for x in re.findall(r'-?\d+', re.sub(r'//[^\n]*', '', corpo))]
        assert len(nums) == 384, (nome, len(nums))
        out[nome] = np.array(nums, dtype=np.int64)
    out['EVAL_TEMPO'] = int(re.search(r'EVAL_TEMPO\s*=\s*(-?\d+)', t).group(1))
    for nome in ('EVAL_EXTRA_MG', 'EVAL_EXTRA_EG'):
        m = re.search(r'constexpr int %s\[16\] = \{(.*?)\};' % nome, t, re.S)
        out[nome] = np.array([int(x) for x in re.findall(r'-?\d+', m.group(1))] if m else [0] * 16, dtype=np.int64)
    return out['EVAL_MG'], out['EVAL_EG'], out['EVAL_TEMPO'], out['EVAL_EXTRA_MG'], out['EVAL_EXTRA_EG']


def decompor(rec, espelho=True):
    """Índices e sinais das peças de cada registro (matrizes N x 32); `valido` marca as casas ocupadas.

    Cada peça vem gravada como (tipo-1)*64 + casa-vista-das-brancas, com 0x8000 nas pretas (a casa das pretas já vem espelhada, ^56).
    espelho=False é o CONTROLE NEGATIVO: lê a tabela das pretas na casa de verdade, sem espelhar."""
    p = rec['p'].astype(np.int64)
    valido = p != 0xFFFF
    preta = (p & 0x8000) != 0
    idx = p & 0x7FFF
    if not espelho:
        idx = np.where(preta, (idx & ~63) | ((idx & 63) ^ 56), idx)
    idx = np.where(valido, idx, 0)
    sinal = np.where(preta, -1, 1) * valido
    return idx, sinal


def avaliar(rec, mg, eg, tempo, xmg=None, xeg=None, espelho=True, sinal_tempo=1):
    """Avaliação estática do motor, de quem joga, para todos os registros. Divisão inteira truncando para zero, como no C++.
    xmg/xeg: pesos dos 16 termos de EvalTerm (contagens em rec['ex'])."""
    idx, sinal = decompor(rec, espelho)
    smg = (mg[idx] * sinal).sum(axis=1)
    seg = (eg[idx] * sinal).sum(axis=1)
    if xmg is not None:
        ex = rec['ex'].astype(np.int64)
        smg = smg + ex @ np.asarray(xmg, dtype=np.int64)
        seg = seg + ex @ np.asarray(xeg, dtype=np.int64)
    fase = np.minimum(rec['fase'].astype(np.int64), 24)
    bruto = smg * fase + seg * (24 - fase)
    brancas = np.sign(bruto) * (np.abs(bruto) // 24)
    return np.where(rec['stm'] == 0, brancas, -brancas) + sinal_tempo * tempo


def conferir(posicoes, params):
    rec = carregar(posicoes)
    mg, eg, tempo, xmg, xeg = ler_params(params)
    ok = True
    d = np.abs(avaliar(rec, mg, eg, tempo, xmg, xeg) - rec['est'])
    print(f'modelo contra o motor em {len(rec)} posições: diferença máxima {d.max()} cp, posições com diferença {(d > 0).sum()}')
    ok &= bool(d.max() <= 1)
    if tempo == 0:
        mg2 = mg.copy(); eg2 = eg.copy()
        sem_tempo = 'sem efeito com EVAL_TEMPO = 0 (pulado)'
    else:
        d3 = np.abs(avaliar(rec, mg, eg, tempo, xmg, xeg, sinal_tempo=-1) - rec['est'])
        sem_tempo = f'sinal do tempo trocado: máx {d3.max()} cp em {(d3 > 0).mean() * 100:.1f}% das posições'
        ok &= bool(d3.max() > 1)
    d2 = np.abs(avaliar(rec, mg, eg, tempo, xmg, xeg, espelho=False) - rec['est'])
    print(f'controle negativo (sem o espelho das pretas): diferença máxima {d2.max()} cp em {(d2 > 0).mean() * 100:.1f}% das posições (TEM de falhar)')
    print(f'controle negativo ({sem_tempo})')
    ok &= bool(d2.max() > 1 and (d2 > 0).mean() > 0.5)
    if xmg.any() or xeg.any():   # controle negativo dos termos novos: zerar um peso tem de falhar a conferência
        xmg2 = xmg.copy(); xeg2 = xeg.copy(); k = int(np.argmax(np.abs(xmg) + np.abs(xeg))); xmg2[k] = 0; xeg2[k] = 0
        d4 = np.abs(avaliar(rec, mg, eg, tempo, xmg2, xeg2) - rec['est'])
        print(f'controle negativo (peso do termo {k} zerado): diferença máxima {d4.max()} cp em {(d4 > 0).mean() * 100:.1f}% das posições (TEM de falhar)')
        ok &= bool(d4.max() > 1)
    print('CONFERÊNCIA OK' if ok else 'CONFERÊNCIA FALHOU')
    return ok


def conferir_motor(posicoes, motor, params, n=30000):
    """Conferência de ponta a ponta com os valores NOVOS: manda os FENs (posicoes.fens) a um motor compilado com `params` e compara o `eval` dele
    com o modelo, em n posições espalhadas por todo o conjunto. Controles negativos: sem espelho, sinal do tempo e peso de um termo zerado."""
    import subprocess
    rec = carregar(posicoes)
    fens = open(posicoes + '.fens', encoding='utf-8').read().split('\n')[:len(rec)]
    idx = np.unique(np.linspace(0, len(rec) - 1, n).astype(int))
    p = subprocess.Popen([motor], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
    p.stdin.write('setoption name EvalFile value <empty>\n')   # sem isto o "eval" responde com a rede embutida
    obtido = []
    for i in range(0, len(idx), 500):
        lote = idx[i:i + 500]
        p.stdin.write(''.join(f'position fen {fens[j]}\neval\n' for j in lote)); p.stdin.flush()
        for _ in lote:
            while True:
                l = p.stdout.readline()
                if l.startswith('eval '):
                    obtido.append(int(l.split()[2])); break
    p.stdin.write('quit\n'); p.stdin.flush(); p.wait()
    obtido = np.array(obtido)
    mg, eg, tempo, xmg, xeg = ler_params(params)
    sub = rec[idx]
    ok = True
    d = np.abs(avaliar(sub, mg, eg, tempo, xmg, xeg) - obtido)
    print(f'motor ({motor}) contra o modelo em {len(idx)} posições: diferença máxima {d.max()} cp, posições com diferença {(d > 0).sum()}')
    ok &= bool(d.max() <= 1)
    for nome, kw in (('sem o espelho das pretas', {'espelho': False}), ('sinal do tempo trocado', {'sinal_tempo': -1})):
        if nome.startswith('sinal') and tempo == 0:
            continue
        dd = np.abs(avaliar(sub, mg, eg, tempo, xmg, xeg, **kw) - obtido)
        print(f'controle negativo ({nome}): diferença máxima {dd.max()} cp em {(dd > 0).mean() * 100:.1f}% das posições (TEM de falhar)')
        ok &= bool(dd.max() > 1)
    if xmg.any() or xeg.any():
        k = int(np.argmax(np.abs(xmg) + np.abs(xeg))); a = xmg.copy(); b = xeg.copy(); a[k] = 0; b[k] = 0
        dd = np.abs(avaliar(sub, mg, eg, tempo, a, b) - obtido)
        print(f'controle negativo (peso do termo {k} zerado): diferença máxima {dd.max()} cp em {(dd > 0).mean() * 100:.1f}% das posições (TEM de falhar)')
        ok &= bool(dd.max() > 1)
    print('CONFERÊNCIA DO MOTOR OK' if ok else 'CONFERÊNCIA DO MOTOR FALHOU')
    return ok


if __name__ == '__main__':
    if len(sys.argv) >= 5 and sys.argv[1] == 'conferir-motor':
        sys.exit(0 if conferir_motor(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]) if len(sys.argv) > 5 else 30000) else 1)
    if len(sys.argv) >= 3 and sys.argv[1] == 'conferir':
        header = sys.argv[3] if len(sys.argv) > 3 else 'engine/src/eval_params.h'
        sys.exit(0 if conferir(sys.argv[2], header) else 1)
    print(__doc__)
    sys.exit(2)
