"""Testes das fórmulas de docs/matematica.md.

Cada valor esperado vem de FORA da fórmula testada (Wikipedia, Chess Programming Wiki, Van den Bergh, logs do fastchess,
docs/elo.md). A fonte está no comentário de cada teste. Só biblioteca padrão: py tools/matematica/test_matematica.py
"""
import unittest

import matematica as m


class EloLogistico(unittest.TestCase):
    def test_wikipedia_100_e_200_elo(self):
        # Wikipedia, Elo rating system: +100 Elo ~ 64% e +200 Elo ~ 76% (percentuais arredondados no texto).
        self.assertAlmostEqual(m.elo_de_pontuacao(0.64), 100, delta=0.1)
        self.assertAlmostEqual(m.elo_de_pontuacao(0.76), 200, delta=0.3)

    def test_tabela_do_cpw_para_dobrar_o_tempo(self):
        # CPW, Match Statistics: (vitórias %, empates %, derrotas %) -> Elo publicado. A tabela arredonda: até 0,7 de diferença.
        tabela = [((44.97, 49.20, 5.83), 144), ((21.77, 73.17, 5.07), 59), ((18.97, 76.63, 4.40), 51)]
        for (vitorias, empates, _), publicado in tabela:
            self.assertAlmostEqual(m.elo_de_pontuacao((vitorias + empates / 2) / 100), publicado, delta=0.8)

    def test_ida_e_volta(self):
        for elo in (-300, -5.21, 0, 37, 250):
            self.assertAlmostEqual(m.elo_de_pontuacao(m.pontuacao_de_elo(elo)), elo, places=9)

    def test_zero_elo_e_cinquenta_por_cento(self):
        self.assertEqual(m.pontuacao_de_elo(0), 0.5)

    def test_pontuacao_fora_do_intervalo_e_erro(self):
        for ruim in (0, 1, -0.1, 1.5):
            with self.assertRaises(ValueError):
                m.elo_de_pontuacao(ruim)


class CombinarMedicoes(unittest.TestCase):
    def test_combinado_do_docs_elo_md(self):
        # docs/elo.md: contra o nível 2000 deu -31 ±69, contra o 2100 deu -28 ±73; o registro diz "≈ 2018 ±50".
        valor, erro = m.combina_por_inverso_da_variancia([(2000 - 31, 69), (2100 - 28, 73)])
        self.assertAlmostEqual(valor, 2018, delta=0.5)
        self.assertAlmostEqual(erro, 50, delta=0.5)

    def test_uma_medicao_so_devolve_ela_mesma(self):
        self.assertEqual(m.combina_por_inverso_da_variancia([(1950, 40)]), (1950, 40))

    def test_sem_medicao_e_erro(self):
        with self.assertRaises(ValueError):
            m.combina_por_inverso_da_variancia([])


class Sprt(unittest.TestCase):
    def test_limites_com_alfa_e_beta_de_5_por_cento(self):
        # fastchess, log do teste nulo: "(-2.94, 2.94) [0.00, 5.00]". Van den Bergh: os limites são ±ln 19.
        inferior, superior = m.limites_sprt(0.05, 0.05)
        self.assertAlmostEqual(inferior, -2.94, delta=0.006)
        self.assertAlmostEqual(superior, 2.94, delta=0.006)

    def test_limites_com_alfa_diferente_de_beta(self):
        # Wald (1945), definição: A = ln(beta/(1-alfa)) e B = ln((1-beta)/alfa). Com alfa = 0,05 e beta = 0,10: A = ln(0,1/0,95), B = ln 18.
        inferior, superior = m.limites_sprt(0.05, 0.10)
        self.assertAlmostEqual(inferior, -2.2513, places=3)
        self.assertAlmostEqual(superior, 2.8904, places=3)

    def test_duracao_em_elo_logistico_bate_com_a_tabela_do_van_den_bergh(self):
        # Van den Bergh: nElo 5 equivale a Elo logístico 3,54 com 50% de empates (tabela) e dura 41.861 jogos (tabela).
        # A tolerância de 0,5% cobre o arredondamento de 3,54 (o valor exato é 3,5355).
        self.assertAlmostEqual(m.duracao_sprt_logistico(3.54, 0.5) / 41861, 1, delta=0.005)

    def test_duracao_pela_variancia_real_dos_pares(self):
        # Sem empates e com jogos independentes, os pares têm contagens 1:2:1 em [0, 1/2, 1]; aí e_l = e_n e vale a tabela do
        # Van den Bergh: 41.861 jogos para uma diferença de 5.
        self.assertAlmostEqual(m.duracao_sprt_pentanomial([25, 0, 50, 0, 25], 0, 5) / 41861, 1, delta=0.0005)
        # Com 50% de empates (contagens 1:4:6:4:1) vale a linha da tabela d = 0,5: e_l = 3,5355 equivale a nElo 5.
        self.assertAlmostEqual(m.duracao_sprt_pentanomial([1, 4, 6, 4, 1], 0, 5 * 0.5 ** 0.5) / 41861, 1, delta=0.0005)

    def test_tabela_de_nelo_para_elo_logistico(self):
        # Van den Bergh, Normalized Elo (tabela para nElo = 5): proporção de empates -> Elo logístico.
        publicada = {0: 5.00, 0.3: 4.18, 0.5: 3.54, 0.6: 3.16, 0.7: 2.74, 0.8: 2.24, 0.9: 1.58}
        for empates, esperado in publicada.items():
            self.assertAlmostEqual(m.elo_logistico_de_nelo(5, empates), esperado, delta=0.006)

    def test_duracao_esperada_no_pior_caso(self):
        # Van den Bergh, Normalized Elo: T = 1.046.535/(diferença de nElo)² jogos, com alfa = beta = 0,05 (tabela publicada).
        for diferenca, jogos in ((1, 1046535), (2, 261634), (3, 116282), (5, 41861)):
            self.assertAlmostEqual(m.duracao_sprt_nelo(diferenca), jogos, delta=1)

    def test_duracao_em_elo_logistico_so_depende_do_quadrado_da_razao(self):
        # Propriedade: T escala com 1/diferença², então [0,3] custa (5/3)² vezes o de [0,5], com qualquer proporção de empates.
        for empates in (0, 0.5, 0.7):
            razao = m.duracao_sprt_logistico(3, empates) / m.duracao_sprt_logistico(5, empates)
            self.assertAlmostEqual(razao, (5 / 3) ** 2, places=9)

    def test_sem_empates_o_elo_logistico_vira_nelo(self):
        self.assertAlmostEqual(m.duracao_sprt_logistico(5, 0), m.duracao_sprt_nelo(5), places=6)


class Pentanomial(unittest.TestCase):
    # fastchess 1.8.3, tools/medicoes/logs/fase0-sanidade-sprt.log. Contagens de pares, na ordem do fastchess Ptnml(0-2):
    # [0 pontos, 0,25, 0,5, 0,75, 1 ponto]. Teste nulo (o mesmo motor contra uma cópia), 200 partidas, SPRT [0, 5] logistic.
    NULO = [18, 9, 48, 8, 17]
    # Motor com 10.000 nós contra o mesmo com 40.000: 420 partidas.
    DESIGUAL = [126, 35, 40, 7, 2]

    def test_elo_e_erro_do_teste_nulo(self):
        # fastchess: "Elo: -5.21 +/- 42.88"
        elo, erro = m.elo_pentanomial(self.NULO)
        self.assertAlmostEqual(elo, -5.21, delta=0.01)
        self.assertAlmostEqual(erro, 42.88, delta=0.03)

    def test_nelo_e_erro_do_teste_nulo(self):
        # fastchess: "nElo: -5.88 +/- 48.15"
        nelo, erro = m.nelo_pentanomial(self.NULO)
        self.assertAlmostEqual(nelo, -5.88, delta=0.01)
        self.assertAlmostEqual(erro, 48.15, delta=0.03)

    def test_llr_do_teste_nulo(self):
        # fastchess: "LLR: -0.08 (-2.8%) (-2.94, 2.94) [0.00, 5.00]" (modelo logistic, impresso com 2 casas).
        self.assertAlmostEqual(m.llr_pentanomial(self.NULO, 0, 5), -0.08, delta=0.006)

    def test_elo_e_nelo_do_teste_desigual(self):
        # fastchess: "Elo: -273.70 +/- 39.86, nElo: -338.34 +/- 33.23". O LLR NÃO é testado aqui: a aproximação normal só vale
        # perto da hipótese nula (a fórmula dá -8,8 e o fastchess imprimiu -2,96 ao parar no limite).
        elo, erro = m.elo_pentanomial(self.DESIGUAL)
        self.assertAlmostEqual(elo, -273.70, delta=0.01)
        self.assertAlmostEqual(erro, 39.86, delta=0.03)
        nelo, erro_n = m.nelo_pentanomial(self.DESIGUAL)
        self.assertAlmostEqual(nelo, -338.34, delta=0.01)
        self.assertAlmostEqual(erro_n, 33.23, delta=0.03)

    POSITIVO = [2, 7, 42, 35, 127]  # fastchess, mesmo log: motor com 40.000 nós contra o mesmo com 10.000 (420 partidas)

    def test_elo_e_nelo_do_teste_positivo(self):
        # fastchess: "Elo: 270.92 +/- 39.27, nElo: 334.98 +/- 32.99"
        elo, erro = m.elo_pentanomial(self.POSITIVO)
        self.assertAlmostEqual(elo, 270.92, delta=0.01)
        self.assertAlmostEqual(erro, 39.27, delta=0.03)
        nelo, erro_n = m.nelo_pentanomial(self.POSITIVO)
        self.assertAlmostEqual(nelo, 334.98, delta=0.01)
        self.assertAlmostEqual(erro_n, 32.99, delta=0.03)

    def test_llr_exato_reproduz_os_tres_pontos_do_fastchess(self):
        # GSPRT exato (verossimilhança restrita), o que o fastchess calcula. Ele imprime 2 casas: tolerância de 0,006.
        # Nulo: -0.08. Positivo: LLR 2.95 (H1 aceito). Negativo: LLR -2.96 (H0 aceito). Mesmo log, mesmos pares.
        for contagens, impresso in ((self.NULO, -0.08), (self.POSITIVO, 2.95), (self.DESIGUAL, -2.96)):
            self.assertAlmostEqual(m.llr_pentanomial_exato(contagens, 0, 5), impresso, delta=0.006)

    def test_llr_exato_trocar_as_hipoteses_inverte_o_sinal(self):
        for contagens in (self.NULO, self.DESIGUAL, self.POSITIVO):
            self.assertAlmostEqual(m.llr_pentanomial_exato(contagens, 0, 5), -m.llr_pentanomial_exato(contagens, 5, 0))

    def test_aproximacao_normal_so_vale_perto_do_nulo(self):
        # Explica a divergência: no nulo as duas concordam; a ±270 Elo a aproximação normal passa de 2,5 vezes o exato.
        self.assertAlmostEqual(m.llr_pentanomial(self.NULO, 0, 5), m.llr_pentanomial_exato(self.NULO, 0, 5), delta=0.01)
        razao = m.llr_pentanomial(self.POSITIVO, 0, 5) / m.llr_pentanomial_exato(self.POSITIVO, 0, 5)
        self.assertGreater(razao, 2.5)

    def test_llr_exato_sem_variancia_ou_fora_do_observado_e_erro(self):
        with self.assertRaises(ValueError):
            m.llr_pentanomial_exato([0, 0, 204, 0, 0], 0, 5)

    def test_llr_trocar_as_hipoteses_inverte_o_sinal(self):
        # Propriedade da fórmula (φ1-φ0)(2μ-φ0-φ1)/2V: trocar H0 e H1 troca o sinal. Pega implementação que fixa φ0 em 1/2.
        for contagens in (self.NULO, self.DESIGUAL, self.POSITIVO):
            self.assertAlmostEqual(m.llr_pentanomial(contagens, 0, 5), -m.llr_pentanomial(contagens, 5, 0))

    def test_partidas_com_um_unico_resultado_nao_tem_variancia(self):
        # fastchess, mesmo log: motor com 40.000 nós contra o mesmo com 40.001 (175 vitórias e 175 derrotas, todos os pares
        # iguais): Ptnml [0, 0, 204, 0, 0], "Elo: -0.00 +/- 0.00, nElo: -nan" e o SPRT decidiu H0 com LLR -2,95.
        for formula in (m.elo_pentanomial, m.nelo_pentanomial):
            with self.assertRaises(ValueError):
                formula([0, 0, 204, 0, 0])

    def test_contagens_invalidas(self):
        for ruim in ([1, 2, 3], [1, 2, -3, 4, 5], [0, 0, 0, 0, 0]):
            with self.assertRaises(ValueError):
                m.elo_pentanomial(ruim)


class Busca(unittest.TestCase):
    def test_arvore_minima_de_knuth_e_moore(self):
        # CPW, Alpha-Beta (tabela com b = 40): profundidade 4 -> 3.199 folhas, profundidade 8 -> 5.119.999.
        self.assertEqual(m.folhas_minimas_alfa_beta(40, 4), 3199)
        self.assertEqual(m.folhas_minimas_alfa_beta(40, 8), 5119999)

    def test_profundidade_um_tem_b_folhas(self):
        # Definição: com profundidade 1 só existem os b filhos da raiz (b^1 + b^0 - 1 = b).
        self.assertEqual(m.folhas_minimas_alfa_beta(35, 1), 35)

    def test_fator_de_ramificacao_efetivo_de_uma_arvore_uniforme(self):
        # Propriedade: se cada nó tem b filhos, nós(N)/nós(N-1) vale b em qualquer profundidade.
        self.assertAlmostEqual(m.fator_de_ramificacao_efetivo(6 ** 7, 6 ** 6), 6)

    def test_fator_de_ramificacao_sem_iteracao_anterior_e_erro(self):
        with self.assertRaises(ValueError):
            m.fator_de_ramificacao_efetivo(100, 0)

    def test_fator_de_ramificacao_do_perft_inicial(self):
        # CPW, Perft Results (posição inicial): d5 = 4.865.609 e d6 = 119.060.324. Razão publicada pelos números: 24,47.
        self.assertAlmostEqual(m.fator_de_ramificacao_efetivo(119060324, 4865609), 24.47, delta=0.005)


class TabelaDeTransposicao(unittest.TestCase):
    def test_bits_para_colisao_da_tabela_do_cpw(self):
        # CPW, Transposition Table, seção "Bits Required" (James Gillogly, WCCC 1989): bits para n posições (colunas) e
        # probabilidade de colisão P (linhas). Os 24 valores publicados.
        tabela = {
            0.01: (39, 46, 53, 59, 66, 73),
            0.001: (43, 49, 56, 63, 69, 76),
            0.0001: (46, 53, 59, 66, 73, 79),
            0.00001: (49, 56, 63, 69, 76, 83),
        }
        for probabilidade, bits in tabela.items():
            for expoente, esperado in zip(range(5, 11), bits):
                self.assertEqual(m.bits_para_colisao(10 ** expoente, probabilidade), esperado, (expoente, probabilidade))

    def test_bits_para_colisao_e_o_menor_que_cabe(self):
        # Propriedade: k é o MENOR número de bits com P(n, k) <= p (cobre frações como 10^4, p = 0,01, que dá 32,2 bits).
        for posicoes, probabilidade in ((10 ** 4, 0.01), (10 ** 5, 0.01), (3 * 10 ** 6, 0.001)):
            bits = m.bits_para_colisao(posicoes, probabilidade)
            self.assertLessEqual(m.probabilidade_de_colisao(posicoes, bits), probabilidade)
            self.assertGreater(m.probabilidade_de_colisao(posicoes, bits - 1), probabilidade)

    def test_tabela_com_zero_megabytes_e_erro(self):
        with self.assertRaises(ValueError):
            m.entradas_da_tabela(0)

    def test_probabilidade_de_colisao_quadruplica_ao_dobrar_as_posicoes(self):
        # Propriedade do paradoxo do aniversário: P ~ n²/(2·2^k).
        self.assertAlmostEqual(m.probabilidade_de_colisao(2 * 10 ** 6, 64) / m.probabilidade_de_colisao(10 ** 6, 64), 4)

    def test_um_bit_a_mais_divide_a_probabilidade_por_dois(self):
        self.assertAlmostEqual(m.probabilidade_de_colisao(10 ** 6, 40) / m.probabilidade_de_colisao(10 ** 6, 41), 2)

    def test_entradas_da_tabela_do_motor(self):
        # engine/src/search.h: "Padrão: 16 MB ... arredonda para baixo até uma potência de dois de entradas de 16 bytes".
        self.assertEqual(m.entradas_da_tabela(16), 2 ** 20)
        self.assertEqual(m.entradas_da_tabela(20), 2 ** 20)  # 20 MB cabem 1,25 mi entradas: arredonda para baixo
        self.assertEqual(m.entradas_da_tabela(64), 2 ** 22)


class ModeloDeVitoria(unittest.TestCase):
    def test_avaliacao_zero_e_meio_a_meio(self):
        self.assertEqual(m.probabilidade_de_vitoria(0, 0.972), 0.5)

    def test_simetria(self):
        # Propriedade: P(x) + P(-x) = 1.
        for avaliacao in (25, 100, 400, 900):
            soma = m.probabilidade_de_vitoria(avaliacao, 0.972) + m.probabilidade_de_vitoria(-avaliacao, 0.972)
            self.assertAlmostEqual(soma, 1)

    def test_odds_de_dez_para_um(self):
        # Pela definição P = 1/(1 + 10^(-K·x/400)): em x = 400/K as odds valem 10:1, ou seja P = 10/11.
        k = 0.972
        self.assertAlmostEqual(m.probabilidade_de_vitoria(400 / k, k), 10 / 11)

    def test_k_igual_a_um_coincide_com_o_elo(self):
        # Com K = 1 a mesma curva é a do Elo: 100 cp equivalem a 100 Elo, que é 64% (Wikipedia).
        self.assertAlmostEqual(m.probabilidade_de_vitoria(100, 1), 0.64, delta=0.001)


class MisturaDoTreino(unittest.TestCase):
    def test_extremos_do_lambda(self):
        # Convenção nnue-pytorch: lambda = 1 usa só a busca, lambda = 0 só o resultado da partida.
        self.assertEqual(m.alvo_misto_busca(0.41, 1.0, 1.0), 0.41)
        self.assertEqual(m.alvo_misto_busca(0.41, 1.0, 0.0), 1.0)

    def test_convencao_do_bullet_e_a_oposta(self):
        # Bullet pesa o RESULTADO (wdl). Pelo mesmo alvo, lambda = 0,7 no nnue-pytorch é wdl = 0,3 no Bullet.
        self.assertAlmostEqual(m.alvo_misto_busca(0.41, 1.0, 0.7), m.alvo_misto_resultado(0.41, 1.0, 0.3))
        # E o mesmo número, lido na convenção errada, dá outro alvo: é a armadilha.
        self.assertNotAlmostEqual(m.alvo_misto_busca(0.41, 1.0, 0.7), m.alvo_misto_resultado(0.41, 1.0, 0.7))

    def test_perda_quadratica_e_de_potencia(self):
        # Com expoente 2 é o erro quadrático: (0,6 - 0,4)² = 0,04. Com perda zero quando a previsão é o alvo.
        self.assertAlmostEqual(m.perda_de_potencia(0.6, 0.4, 2), 0.04)
        self.assertEqual(m.perda_de_potencia(0.5, 0.5, 2.434), 0)

    def test_perda_cresce_com_o_erro(self):
        self.assertLess(m.perda_de_potencia(0.6, 0.55, 2.434), m.perda_de_potencia(0.6, 0.4, 2.434))

    def test_perda_e_simetrica_no_erro(self):
        # Propriedade: errar para cima ou para baixo pelo mesmo tanto custa o mesmo.
        self.assertAlmostEqual(m.perda_de_potencia(0.4, 0.6, 2.434), m.perda_de_potencia(0.6, 0.4, 2.434))

    def test_expoente_da_perda(self):
        # Propriedade: |0,2|^p / |0,1|^p = 2^p. Prova que o expoente é usado, qualquer que seja ele.
        for expoente in (1, 2, 2.434):
            razao = m.perda_de_potencia(0.6, 0.4, expoente) / m.perda_de_potencia(0.6, 0.5, expoente)
            self.assertAlmostEqual(razao, 2 ** expoente)


if __name__ == "__main__":
    unittest.main()
