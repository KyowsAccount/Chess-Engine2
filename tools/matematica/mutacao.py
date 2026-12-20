"""Teste de mutação do módulo de matemática: introduz um defeito por vez numa CÓPIA de matematica.py e confere se
test_matematica.py falha. Um mutante que sobrevive é um teste que falta. Uso: py tools/matematica/mutacao.py
Só biblioteca padrão; não altera nenhum arquivo do repositório. Sai com 1 se algum mutante sobreviver.
"""
import pathlib
import shutil
import subprocess
import sys
import tempfile

AQUI = pathlib.Path(__file__).resolve().parent

# (nome, trecho original, trecho com defeito). O trecho original tem de aparecer exatamente uma vez.
MUTANTES = [
    ("Elo: 400 vira 300", "-400 * math.log10", "-300 * math.log10"),
    ("nElo: sem o sqrt(2) do desvio", "return C_NELO * (media - 0.5) / math.sqrt(2 * variancia)", "return C_NELO * (media - 0.5) / math.sqrt(variancia)"),
    ("Knuth-Moore: ceil vira piso", "math.ceil(profundidade / 2)", "(profundidade // 2)"),
    ("LLR: esquece p1 no termo central", "(2 * media - p0 - p1)", "(2 * media - p0)"),
    ("Quantil 1,96 vira 1,5", "Z95 = 1.959964", "Z95 = 1.5"),
    ("Limite superior do SPRT errado", "math.log((1 - beta) / alfa)", "math.log((1 - beta) / (2 * alfa))"),
    ("Combinar: peso 1/erro em vez de 1/erro^2", "1 / erro ** 2", "1 / erro"),
    ("Tabela: nao arredonda para potencia de dois", "2 ** (cabem.bit_length() - 1)", "cabem"),
    ("Lambda pesa o resultado", "return lam * prob_da_busca + (1 - lam) * resultado", "return (1 - lam) * prob_da_busca + lam * resultado"),
    ("nElo para Elo sem raiz", "nelo * math.sqrt(1 - empates)", "nelo * (1 - empates)"),
    # Os nove que um revisor adversarial achou sobrevivendo ao primeiro conjunto de testes:
    ("SPRT: alfa e beta trocados", "return math.log(beta / (1 - alfa)), math.log((1 - beta) / alfa)", "return math.log(alfa / (1 - beta)), math.log((1 - alfa) / beta)"),
    ("Duracao logistica multiplica em vez de dividir", "diferenca_elo / math.sqrt(1 - empates)", "diferenca_elo * math.sqrt(1 - empates)"),
    ("Colisao sem o fator 2", "return posicoes ** 2 / (2 * 2 ** bits)", "return posicoes ** 2 / (2 ** bits)"),
    ("Bits: ceil vira round", "return math.ceil(math.log2(posicoes ** 2 / (2 * probabilidade)))", "return round(math.log2(posicoes ** 2 / (2 * probabilidade)))"),
    ("Perda sem valor absoluto", "return abs(alvo - previsao) ** expoente", "return (alvo - previsao) ** expoente"),
    ("Perda ignora o expoente", "return abs(alvo - previsao) ** expoente", "return abs(alvo - previsao) ** 2"),
    ("LLR ignora elo0", "p0, p1 = pontuacao_de_elo(elo0), pontuacao_de_elo(elo1)", "p0, p1 = 0.5, pontuacao_de_elo(elo1)"),
    ("Sem a guarda de iteracao anterior zero", "if nos_da_iteracao_anterior <= 0:", "if False:"),
    ("Sem a guarda de tabela vazia", "if cabem < 1:", "if False:"),
    # LLR exato (verossimilhança restrita):
    ("LLR exato: bisseção com o sentido trocado", "            baixo = nu\n        else:\n            alto = nu", "            alto = nu\n        else:\n            baixo = nu"),
    ("LLR exato: ignora a restrição da média", "return sum(contagens[i] * math.log(p[i] / (1 + nu * (pontos[i] - phi))) for i in usados)", "return sum(contagens[i] * math.log(p[i]) for i in usados)"),
    # Função nova (duração com a variância real dos pares):
    ("Duracao por pares sem o fator 2", "razao_elo_nelo = 2 * math.sqrt(2 * variancia)", "razao_elo_nelo = math.sqrt(2 * variancia)"),
]
# Equivalentes de propósito, fora da lista: trocar 1,959964 por 1,96 muda o erro em 2e-5 de seu valor e nenhum teste deve depender disso.


def main():
    codigo = (AQUI / "matematica.py").read_text(encoding="utf-8")
    sobreviveram = []
    for nome, velho, novo in MUTANTES:
        if codigo.count(velho) != 1:
            print("ERRO DO SCRIPT: o trecho de '%s' aparece %d vezes (precisa ser 1)" % (nome, codigo.count(velho)))
            return 2
        with tempfile.TemporaryDirectory() as pasta:
            pasta = pathlib.Path(pasta)
            shutil.copy(AQUI / "test_matematica.py", pasta)
            (pasta / "matematica.py").write_text(codigo.replace(velho, novo), encoding="utf-8")
            r = subprocess.run([sys.executable, "test_matematica.py"], cwd=pasta, capture_output=True, text=True)
        morreu = r.returncode != 0
        if not morreu:
            sobreviveram.append(nome)
        print("%-11s %s" % ("DETECTADO" if morreu else "SOBREVIVEU", nome))
    print("%d de %d mutantes detectados" % (len(MUTANTES) - len(sobreviveram), len(MUTANTES)))
    return 1 if sobreviveram else 0


if __name__ == "__main__":
    sys.exit(main())
