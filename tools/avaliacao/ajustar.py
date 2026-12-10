#!/usr/bin/env python3
"""Ajusta a avaliação do motor com partidas reais (ajuste de Texel). Protocolo: tools/medicoes/fase7.md.

Uso: python3 ajustar.py POSICOES.bin SAIDA_eval_params.h [RESULTADOS.json] [--eval-params engine/src/eval_params.h] [--so-tabelas]
  --so-tabelas: não ajusta os termos novos (só tabelas de casas e tempo), para comparar com a v1 no mesmo conjunto de posições.

- Modelo (igual ao do motor): 6 x 64 valores de meio-jogo e 6 x 64 de final (material embutido), misturados pela fase (0 a 24), mais um bônus de tempo e os 16 termos de EvalTerm
  (cada um com peso de meio-jogo e de final). Parâmetros: [MG 384][EG 384][tempo][extra MG 16][extra EG 16] = 801.
- Rótulo: resultado pelo lado das brancas (1, 0,5, 0). Perda: entropia cruzada com sigmoide(a * avaliação), a = K * ln(10) / 400.
- Âncora/regularização: puxa cada número para o valor da avaliação ATUAL (L2). A força (lam) e o K são escolhidos na VALIDAÇÃO.
- Partidas separadas em treino (80%), validação (10%) e teste (10%) por número da partida; o teste só é lido no fim, para relatar.
- Escala ancorada (emenda 5): a tabela inteira é multiplicada por um fator para o valor médio das peças maiores (cavalo, bispo, torre e dama; 64 casas, as duas fases) ser o da avaliação atual.
- O erro relatado é o das tabelas JÁ ARREDONDADAS para inteiros (as que o motor usa).
"""
import json
import sys

import numpy as np
from scipy import sparse
from scipy.optimize import minimize, minimize_scalar

import modelo

LN10_400 = np.log(10) / 400


def matriz(rec):
    """Matriz esparsa N x 801 em que score_brancas = X @ w (sem o truncamento inteiro). Colunas: 0..383 meio-jogo, 384..767 final, 768 tempo,
    769..784 termos novos no meio-jogo, 785..800 termos novos no final."""
    n = len(rec)
    idx, sinal = modelo.decompor(rec)
    fase = np.minimum(rec['fase'].astype(np.float64), 24)
    a_mg = (fase / 24)[:, None] * sinal
    a_eg = ((24 - fase) / 24)[:, None] * sinal
    linhas = np.repeat(np.arange(n), 32).reshape(n, 32)
    ocupado = sinal != 0
    r = np.concatenate([linhas[ocupado], linhas[ocupado], np.arange(n)])
    c = np.concatenate([idx[ocupado], 384 + idx[ocupado], np.full(n, 768)])
    v = np.concatenate([a_mg[ocupado], a_eg[ocupado], np.where(rec['stm'] == 0, 1.0, -1.0)])
    base = sparse.csr_matrix((v, (r, c)), shape=(n, 769))
    ex = rec['ex'].astype(np.float64)
    return sparse.hstack([base, sparse.csr_matrix(ex * (fase / 24)[:, None]), sparse.csr_matrix(ex * ((24 - fase) / 24)[:, None])], format='csr')


def rotulo(rec):
    return rec['res'].astype(np.float64) / 2  # 0, 0.5, 1 (brancas)


def perda(z, r, a):
    p = np.clip(1 / (1 + np.exp(-a * z)), 1e-12, 1 - 1e-12)
    return float(-(r * np.log(p) + (1 - r) * np.log(1 - p)).mean())


def ajustar(X, r, w0, a, lam):
    """Otimiza em unidades de 100 cp (u = w / 100), para o otimizador não parar cedo por causa da escala. lam pesa o puxão para o valor atual (em unidades de 100 cp ao quadrado)."""
    n = X.shape[0]
    u0 = w0 / 100.0

    def f(u):
        w = u * 100.0
        z = X @ w
        p = 1 / (1 + np.exp(-a * z))
        pc = np.clip(p, 1e-12, 1 - 1e-12)
        l = -(r * np.log(pc) + (1 - r) * np.log(1 - pc)).mean() + 0.5 * lam * ((u - u0) ** 2).mean()
        g = 100.0 * (X.T @ (a * (p - r))) / n + lam * (u - u0) / len(u)
        return l, g

    res = minimize(f, u0, jac=True, method='L-BFGS-B', options={'maxiter': 5000, 'maxfun': 8000, 'ftol': 1e-14, 'gtol': 1e-9})
    return res.x * 100.0, res


def arredondar(w):
    return np.rint(w).astype(np.int64)


def maiores_medio(mg, eg):
    """Média dos valores de cavalo, bispo, torre e dama (blocos 64..319), nas 64 casas e nas duas fases."""
    return float(np.concatenate([np.asarray(mg)[64:320], np.asarray(eg)[64:320]]).mean())


def escrever_header(caminho, w, cabecalho):
    mg, eg, tempo = w[:384], w[384:768], int(w[768])
    xmg, xeg = w[769:785], w[785:801]
    pecas = 'PNBRQK'

    def tabela(nome, v):
        s = f'constexpr int {nome}[6][64] = {{\n'
        for pt in range(6):
            s += f'    {{  // {pecas[pt]}\n'
            for r in range(8):
                s += '        ' + ', '.join(str(int(x)) for x in v[pt * 64 + r * 8: pt * 64 + r * 8 + 8]) + ',\n'
            s += '    },\n'
        return s + '};\n'

    def lista(nome, v):
        return f'constexpr int {nome}[16] = {{' + ', '.join(str(int(x)) for x in v) + '};\n'

    extras = ('// Pesos dos termos de EvalTerm (eval.h), no meio-jogo e no final.\n' + lista('EVAL_EXTRA_MG', xmg) + lista('EVAL_EXTRA_EG', xeg))
    texto = cabecalho + '#pragma once\n\nnamespace chess {\n\n' + f'constexpr int EVAL_TEMPO = {tempo};\n\n' + tabela('EVAL_MG', mg) + '\n' + tabela('EVAL_EG', eg) + '\n' + extras + '\n}  // namespace chess\n'
    open(caminho, 'w', encoding='utf-8').write(texto)


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    posicoes, saida = args[0], args[1]
    json_out = args[2] if len(args) > 2 else None
    params = sys.argv[sys.argv.index('--eval-params') + 1] if '--eval-params' in sys.argv else 'engine/src/eval_params.h'

    rec = modelo.carregar(posicoes)
    so_tabelas = '--so-tabelas' in sys.argv
    mg0, eg0, tempo0, xmg0, xeg0 = modelo.ler_params(params)
    w0 = np.concatenate([mg0, eg0, [tempo0], xmg0, xeg0]).astype(np.float64)
    r_all = rotulo(rec)
    g = rec['game'] % 10
    sel = {'treino': g >= 2, 'validacao': g == 1, 'teste': g == 0}
    X = matriz(rec)
    if so_tabelas:   # v1: os termos novos ficam fora do ajuste (colunas zeradas)
        X = X.tolil(); X[:, 769:] = 0; X = X.tocsr()
    parte = {k: (X[m], r_all[m]) for k, m in sel.items()}
    print({k: int(m.sum()) for k, m in sel.items()}, 'posições')

    # K: o que minimiza a perda da avaliação ATUAL na validação
    Xv, rv = parte['validacao']
    zv0 = Xv @ w0
    melhor = minimize_scalar(lambda K: perda(zv0, rv, K * LN10_400), bounds=(0.1, 4), method='bounded')
    K = float(melhor.x); a = K * LN10_400
    print(f'K (avaliação atual, validação) = {K:.3f}   perda da avaliação atual: validação {perda(zv0, rv, a):.5f}')

    # força da regularização: a que dá o menor erro de validação (tabelas arredondadas)
    Xt, rt = parte['treino']
    grade = [0, 1e-4, 1e-3, 1e-2, 1e-1, 1]
    resultados = []
    for lam in grade:
        w, res = ajustar(Xt, rt, w0, a, lam)
        wr = arredondar(w)
        pv = perda(Xv @ wr, rv, a)
        resultados.append((lam, perda(Xt @ w, rt, a), perda(Xv @ w, rv, a), pv, res.nit))
        print(f'  lam={lam:<6} treino {resultados[-1][1]:.5f}  validação {resultados[-1][2]:.5f}  validação (arredondado) {pv:.5f}  iterações {res.nit}')
    lam = min(resultados, key=lambda t: t[3])[0]
    print(f'regularização escolhida na validação: lam = {lam}')

    w, _ = ajustar(Xt, rt, w0, a, lam)
    # âncora de escala
    base_peao = maiores_medio(mg0, eg0)
    ajust_peao = maiores_medio(w[:384], w[384:768])
    fator = base_peao / ajust_peao
    wa = w.copy() * fator
    wa = arredondar(wa)
    mat = lambda mgv, egv: {n: (float(np.mean(mgv[i * 64:(i + 1) * 64])), float(np.mean(egv[i * 64:(i + 1) * 64]))) for i, n in enumerate('PNBRQK')}
    print(f'valor médio das peças maiores: atual {base_peao:.1f}, ajustado {ajust_peao:.1f} -> fator de âncora {fator:.3f}')
    print('termos novos (ancorados, arredondados; meio-jogo | final):'); print('  ', list(map(int, wa[769:785])), '|', list(map(int, wa[785:801])))
    print('médias por peça (meio-jogo, final): atual', {k: tuple(round(x) for x in v) for k, v in mat(mg0, eg0).items()})
    print('                                     ajustado', {k: tuple(round(x) for x in v) for k, v in mat(w[:384], w[384:768]).items()})
    print('                                     ancorado', {k: tuple(round(x) for x in v) for k, v in mat(wa[:384], wa[384:768]).items()}, 'tempo', int(wa[768]))

    # relatório: treino/validação/teste, avaliação atual contra ajustada (flutuante) contra ancorada e arredondada
    rel = {}
    for nome, (Xs, rs) in parte.items():
        rel[nome] = {'atual': perda(Xs @ w0, rs, a), 'ajustada': perda(Xs @ w, rs, a), 'ancorada_arredondada': perda(Xs @ wa.astype(np.float64), rs, a)}
        print(f'  {nome:<10} atual {rel[nome]["atual"]:.5f}   ajustada {rel[nome]["ajustada"]:.5f}   ancorada+arredondada {rel[nome]["ancorada_arredondada"]:.5f}   (N = {Xs.shape[0]})')

    cab = ('// Valores da avaliação estática, AJUSTADOS com partidas reais (Fase 7, tools/medicoes/fase7.md; gerado por tools/avaliacao/ajustar.py: não edite à mão).\n'
           f'// Dados: {len(rec)} posições tranquilas de partidas do Lichess entre jogadores com Elo >= 2300. K = {K:.3f}, regularização lam = {lam}, fator de âncora {fator:.3f}{", só tabelas de casas e tempo" if so_tabelas else ", tabelas de casas, tempo e termos de EvalTerm"}.\n'
           '// Tabelas de valor de cada peça em cada casa, no meio-jogo (EVAL_MG) e no final (EVAL_EG), em centipeões, com o material embutido.\n'
           '// Índice: [tipo da peça: P N B R Q K][casa vista das brancas, a1 = 0]. Peças pretas leem a mesma tabela espelhada (casa ^ 56). EVAL_TEMPO vale para quem joga.\n')
    escrever_header(saida, wa, cab)
    print('escrito', saida)
    if json_out:
        json.dump({'posicoes': len(rec), 'K': K, 'lam': lam, 'grade': [dict(zip(['lam', 'treino', 'validacao', 'validacao_arredondada', 'iteracoes'], map(float, t))) for t in resultados],
                   'fator_ancora': fator, 'maiores_medio_atual': base_peao, 'maiores_medio_ajustado': ajust_peao, 'tempo': int(wa[768]),
                   'material_atual': mat(mg0, eg0), 'material_ajustado': mat(w[:384], w[384:768]), 'material_ancorado': mat(wa[:384], wa[384:768]), 'termos_mg': list(map(int, wa[769:785])), 'termos_eg': list(map(int, wa[785:801])), 'so_tabelas': so_tabelas, 'perdas': rel}, open(json_out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
