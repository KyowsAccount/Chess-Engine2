"""Fórmulas de docs/matematica.md, só com a biblioteca padrão. Testes: test_matematica.py."""
import math


def elo_de_pontuacao(pontuacao):
    """Diferença de Elo logístico para uma pontuação entre 0 e 1 (exclusive): D = -400 log10(1/E - 1)."""
    if not 0 < pontuacao < 1:
        raise ValueError("a pontuação precisa estar entre 0 e 1, sem os extremos")
    return -400 * math.log10(1 / pontuacao - 1)


def pontuacao_de_elo(elo):
    """Pontuação esperada para uma diferença de Elo: E = 1/(1 + 10^(-D/400))."""
    return 1 / (1 + 10 ** (-elo / 400))


Z95 = 1.959964  # quantil normal do intervalo de confiança de 95%
C_NELO = 800 / math.log(10)  # nElo = C_NELO * t, com t = (média - 1/2) / desvio por partida


def limites_sprt(alfa, beta):
    """Limites de Wald do LLR: (ln(beta/(1-alfa)), ln((1-beta)/alfa))."""
    return math.log(beta / (1 - alfa)), math.log((1 - beta) / alfa)


def elo_logistico_de_nelo(nelo, empates):
    """Elo logístico equivalente a um nElo, com livro balanceado: e_l = e_n * sqrt(1 - proporção de empates)."""
    return nelo * math.sqrt(1 - empates)


def duracao_sprt_nelo(diferenca_nelo, alfa=0.05, beta=0.05):
    """Número esperado de partidas no pior caso (Elo verdadeiro no meio das hipóteses): T = -a*b / (dif. de t)²."""
    inferior, superior = limites_sprt(alfa, beta)
    return -inferior * superior * (C_NELO / diferenca_nelo) ** 2


def duracao_sprt_logistico(diferenca_elo, empates, alfa=0.05, beta=0.05):
    """O mesmo, para limites em Elo logístico (elo1 - elo0) e uma proporção de empates."""
    return duracao_sprt_nelo(diferenca_elo / math.sqrt(1 - empates), alfa, beta)


def duracao_sprt_pentanomial(contagens, elo0, elo1, alfa=0.05, beta=0.05):
    """O mesmo, com a variância REAL dos pares de uma medição: perto do nulo, e_l = e_n·2·σ_pg, com σ_pg = √(2·variância do par)."""
    _, _, variancia = _pares(contagens)
    razao_elo_nelo = 2 * math.sqrt(2 * variancia)
    return duracao_sprt_nelo((elo1 - elo0) / razao_elo_nelo, alfa, beta)


def _pares(contagens):
    """(pares, média, variância) da pontuação por par de partidas, a partir de [0, 1/4, 1/2, 3/4, 1 ponto]."""
    if len(contagens) != 5 or any(c < 0 for c in contagens) or sum(contagens) == 0:
        raise ValueError("esperava 5 contagens de pares, não negativas e com soma positiva")
    pares = sum(contagens)
    pontos = (0, 0.25, 0.5, 0.75, 1)
    media = sum(c * p for c, p in zip(contagens, pontos)) / pares
    variancia = sum(c * (p - media) ** 2 for c, p in zip(contagens, pontos)) / pares
    if variancia == 0:
        raise ValueError("variância zero: todos os pares tiveram o mesmo resultado")
    return pares, media, variancia


def elo_pentanomial(contagens):
    """(Elo logístico, erro de 95%) a partir das contagens de pares; o erro é a meia-largura do intervalo em pontuação."""
    pares, media, variancia = _pares(contagens)
    desvio = Z95 * math.sqrt(variancia / pares)
    return elo_de_pontuacao(media), (elo_de_pontuacao(media + desvio) - elo_de_pontuacao(media - desvio)) / 2


def nelo_pentanomial(contagens):
    """(nElo, erro de 95%) a partir das contagens de pares; o desvio por partida é sqrt(2 * variância do par)."""
    pares, media, variancia = _pares(contagens)
    return C_NELO * (media - 0.5) / math.sqrt(2 * variancia), Z95 * C_NELO / math.sqrt(2 * pares)


def _log_verossimilhanca_restrita(contagens, phi):
    """Máximo do log da verossimilhança multinomial dos pares com a média da pontuação presa em phi (verossimilhança
    empírica): q_i = p_i / (1 + nu*(x_i - phi)), com nu escolhido (bisseção) para a média de q ser phi."""
    pontos = (0, 0.25, 0.5, 0.75, 1)
    total = sum(contagens)
    usados = [i for i, c in enumerate(contagens) if c > 0]
    acima = [pontos[i] - phi for i in usados if pontos[i] > phi]
    abaixo = [phi - pontos[i] for i in usados if pontos[i] < phi]
    if not acima or not abaixo:
        raise ValueError("a pontuação da hipótese fica fora do que foi observado (sem variância dos dois lados)")
    p = {i: contagens[i] / total for i in usados}
    baixo, alto = -1 / max(acima), 1 / max(abaixo)  # intervalo em que todo 1 + nu*(x - phi) é positivo
    for _ in range(200):
        nu = (baixo + alto) / 2
        if sum(p[i] * (pontos[i] - phi) / (1 + nu * (pontos[i] - phi)) for i in usados) > 0:
            baixo = nu
        else:
            alto = nu
    nu = (baixo + alto) / 2
    return sum(contagens[i] * math.log(p[i] / (1 + nu * (pontos[i] - phi))) for i in usados)


def llr_pentanomial_exato(contagens, elo0, elo1):
    """LLR do GSPRT EXATO (máxima verossimilhança restrita a cada hipótese), em Elo logístico: o que o fastchess calcula.
    Reproduz os três pontos do log do projeto: -0,08 (nulo), +2,95 e -2,96 (a ±270 Elo)."""
    _pares(contagens)  # valida as contagens
    return (_log_verossimilhanca_restrita(contagens, pontuacao_de_elo(elo1)) -
            _log_verossimilhanca_restrita(contagens, pontuacao_de_elo(elo0)))


def llr_pentanomial(contagens, elo0, elo1):
    """LLR do GSPRT, APROXIMAÇÃO normal (Van den Bergh, eq. 2.1), em Elo logístico. Concorda com o exato perto do nulo
    (-0,081 contra -0,08); a ±270 Elo dá +8,64 e -8,82 contra o exato +2,95 e -2,96, cerca de 3 vezes: use llr_pentanomial_exato."""
    pares, media, variancia = _pares(contagens)
    p0, p1 = pontuacao_de_elo(elo0), pontuacao_de_elo(elo1)
    return 0.5 * (p1 - p0) * (2 * media - p0 - p1) / (variancia / pares)


def folhas_minimas_alfa_beta(ramificacao, profundidade):
    """Folhas da árvore mínima de Knuth e Moore (ordenação perfeita): b^ceil(d/2) + b^floor(d/2) - 1."""
    return ramificacao ** math.ceil(profundidade / 2) + ramificacao ** (profundidade // 2) - 1


def fator_de_ramificacao_efetivo(nos, nos_da_iteracao_anterior):
    """EBF da iteração N: nós(N) / nós(N-1)."""
    if nos_da_iteracao_anterior <= 0:
        raise ValueError("a iteração anterior precisa ter nós")
    return nos / nos_da_iteracao_anterior


def probabilidade_de_colisao(posicoes, bits):
    """Aniversário: chance de duas de n posições terem a mesma chave de k bits, P ~ n² / (2 · 2^k)."""
    return posicoes ** 2 / (2 * 2 ** bits)


def bits_para_colisao(posicoes, probabilidade):
    """Menor número de bits de chave para que a chance de colisão entre n posições não passe de P."""
    return math.ceil(math.log2(posicoes ** 2 / (2 * probabilidade)))


def entradas_da_tabela(megabytes, bytes_por_entrada=16):
    """Entradas da tabela de transposição: MB·2^20 / bytes, arredondado para baixo até uma potência de dois."""
    cabem = int(megabytes * 2 ** 20) // bytes_por_entrada
    if cabem < 1:
        raise ValueError("a tabela não comporta nenhuma entrada")
    return 2 ** (cabem.bit_length() - 1)


def probabilidade_de_vitoria(avaliacao, k):
    """Modelo de vitória do Mapinguari (tools/avaliacao/ajustar.py): P = 1 / (1 + 10^(-K·avaliação/400))."""
    return 1 / (1 + 10 ** (-k * avaliacao / 400))


def alvo_misto_busca(prob_da_busca, resultado, lam):
    """Convenção nnue-pytorch: lambda pesa a BUSCA (1 = só busca, 0 = só resultado)."""
    return lam * prob_da_busca + (1 - lam) * resultado


def alvo_misto_resultado(prob_da_busca, resultado, wdl):
    """Convenção Bullet: wdl pesa o RESULTADO (o oposto do lambda)."""
    return wdl * resultado + (1 - wdl) * prob_da_busca


def perda_de_potencia(alvo, previsao, expoente):
    """|alvo - previsão|^expoente. Com expoente 2 é o erro quadrático."""
    return abs(alvo - previsao) ** expoente


def combina_por_inverso_da_variancia(medicoes):
    """Junta medições (valor, erro) pesando cada uma por 1/erro². Devolve (valor, erro) do conjunto."""
    if not medicoes:
        raise ValueError("sem medições")
    pesos = [1 / erro ** 2 for _, erro in medicoes]
    valor = sum(v * p for (v, _), p in zip(medicoes, pesos)) / sum(pesos)
    return valor, sum(pesos) ** -0.5
