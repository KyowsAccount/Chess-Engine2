#!/usr/bin/env python3
r"""Confere as citações de código das notas de pesquisa contra o código das engines, no commit fixado.

Uso: verificar_citacoes.py <pasta-com-os-clones> <nota.md> [<nota.md> ...]

Formato da citação, em qualquer lugar da nota:   {caminho/do/arquivo:LINHA | texto exato}
  - o caminho é relativo à raiz do clone da engine da nota (docs/research/<engine>.md -> clone <engine>); em notas sem clone próprio (sintese.md) vale o prefixo da engine: {stockfish/src/search.cpp:10 | ...};
  - se o primeiro componente do caminho for outro clone (ex.: {lczero-training/src/x.py:10 | ...}), vale esse clone;
  - o texto precisa aparecer, com espaços normalizados, até 5 linhas antes ou depois de LINHA;
  - dentro de tabela markdown escreva \| em vez de | (o verificador aceita as duas formas);
  - o texto tem no máximo uma linha (160 caracteres): citar mais que isso de código GPL não é permitido aqui.
Antes de tudo confere que cada clone está no commit de docs/research/dados/versoes-estudadas.md.
Também confere cada Elo medido, escrito "valor [hash]" ou "hash ... valor ±margem": o hash tem de existir e o valor aparecer na mensagem do commit ou no TSV.
Saída 0 só se tudo confere.
"""
import csv
import re
import subprocess
import sys
from pathlib import Path

JANELA = 5
MAX_TEXTO = 160
# Qualquer {...:NÚMERO...} é "candidata a citação": se não casar com CITACAO, é malformada e conta como falha (senão ela some do total).
CANDIDATA = re.compile(r"\{[^{}\n]*:\d+[^{}\n]*\}")
CITACAO = re.compile(r"\{([^{}|:\n]+):(\d+)\s*\\?\|\s*([^{}\n]+?)\s*\}")  # aceita \| (barra escapada, para células de tabela)
NOTA_PARA_CLONE = {"leela": "lc0"}  # docs/research/leela.md estuda o clone lc0
# Afirmação de Elo medido: "+2.4 ±1.8 [3e3c96b742]" ou "+6.19 [3537fbea49]" (o hash entre colchetes é o commit da medição).
ELO_CLAIM = re.compile(r"([+\-\u2212]\s?\d+(?:\.\d+)?)(?:\s*(?:±|\+-|\+/-)\s*\d+(?:\.\d+)?)?\s*\[([0-9a-f]{7,12})\]")
# Outra forma, comum nas tabelas: `hash` ... +2.4 ±1.8  (o hash vem antes, com letra e número; margem obrigatória, para não pegar palavras).
HASH = r"(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,12}"
# Hash entre colchetes pertence à forma A. O trecho entre o hash e o valor não pode conter outro hash: senão o valor do hash seguinte seria atribuído a este.
ELO_CLAIM_B = re.compile(rf"(?<!\[)\b({HASH})\b(?!\])`?(?:(?!\b{HASH}\b)[^|\n]){{0,40}}?([+\-\u2212]\s?\d+(?:\.\d+)?)\s*(?:±|\+-)\s*\d+(?:\.\d+)?")
TSV = Path(__file__).resolve().parents[2] / "docs" / "research" / "dados" / "ganhos-medidos.tsv"
VERSOES = Path(__file__).resolve().parents[2] / "docs" / "research" / "dados" / "versoes-estudadas.md"


def normaliza(texto):
    return " ".join(texto.split())


def versoes_fixadas():
    achado = {}
    for linha in VERSOES.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\|\s*([\w.-]+)\s*\|.*`([0-9a-f]{40})`", linha)
        if m:
            achado[m.group(1)] = m.group(2)
    return achado


def commit_do_clone(clone):
    return subprocess.run(["git", "-C", str(clone), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()


def confere_citacao(clones, clone_da_nota, caminho, linha, texto):
    """Devolve None se confere, ou o motivo da falha."""
    if len(texto) > MAX_TEXTO:
        return f"texto com {len(texto)} caracteres (máximo {MAX_TEXTO})"
    raiz = clones / clone_da_nota
    arquivo = raiz / caminho
    if not arquivo.is_file():
        primeiro, _, resto = caminho.partition("/")
        if resto and (clones / primeiro).is_dir():
            raiz = clones / primeiro
            arquivo = raiz / resto
    if not arquivo.is_file():
        return f"arquivo não existe: {caminho}"
    linhas = arquivo.read_text(encoding="utf-8", errors="replace").splitlines()
    if not 1 <= linha <= len(linhas):
        return f"linha {linha} fora do arquivo ({len(linhas)} linhas)"
    trecho = normaliza(" ".join(linhas[max(0, linha - 1 - JANELA):linha + JANELA]))
    if normaliza(texto) not in trecho:
        return f"texto não aparece perto da linha {linha}"
    return None


def mensagem_do_commit(clones, preferido, hash_):
    """Mensagem do commit, procurando primeiro no clone da nota e depois nos outros. None se nenhum clone o tem."""
    candidatos = [clones / preferido] + [d for d in sorted(clones.iterdir()) if d.is_dir() and d.name != preferido]
    for d in candidatos:
        r = subprocess.run(["git", "-C", str(d), "show", "-s", "--format=%B", hash_], capture_output=True, text=True,
                           encoding="utf-8", errors="replace")
        if r.returncode == 0 and r.stdout.strip():
            return r.stdout
    return None


def confere_elo(clones, clone_da_nota, valor_txt, hash_, tsv):
    """None se o Elo citado existe no commit (na mensagem ou no TSV, com 0,06 de folga), senão o motivo."""
    valor = float(valor_txt.replace("\u2212", "-").replace(" ", ""))
    for commit, elo in tsv:
        if (commit.startswith(hash_) or hash_.startswith(commit)) and abs(elo - valor) <= 0.06:
            return None
    msg = mensagem_do_commit(clones, clone_da_nota, hash_)
    if msg is None:
        return f"commit {hash_} não existe em nenhum clone"
    numero = valor_txt.replace("\u2212", "").replace("-", "").replace("+", "").replace(" ", "")
    if re.search(rf"(?<![\d.]){re.escape(numero)}(?!\d)", msg):
        return None
    return f"o valor {valor_txt} não aparece na mensagem de {hash_} nem no TSV"


def principal(clones, notas):
    clones = Path(clones)
    fixadas = versoes_fixadas()
    for nome, esperado in fixadas.items():
        if (clones / nome).is_dir() and commit_do_clone(clones / nome) != esperado:
            sys.exit(f"ERRO: o clone '{nome}' não está no commit fixado {esperado[:12]}")
    total = ok = 0
    elo_total = elo_ok = 0
    tsv = [(r["commit"], float(r["elo"])) for r in csv.DictReader(TSV.open(encoding="utf-8"), delimiter="\t")] if TSV.is_file() else []
    for nota in notas:
        nota = Path(nota)
        clone = NOTA_PARA_CLONE.get(nota.stem, nota.stem)
        if not (clones / clone).is_dir():
            clone = ""  # nota sem clone próprio (ex.: sintese.md): as citações precisam do prefixo da engine, {stockfish/src/x.cpp:10 | ...}
        falhas = []
        conteudo = nota.read_text(encoding="utf-8")
        citacoes = CITACAO.findall(conteudo)
        bem_formadas = {m.group(0) for m in CITACAO.finditer(conteudo)}
        for cand in CANDIDATA.findall(conteudo):
            if cand not in bem_formadas:
                falhas.append(f"  FALHA malformada: {cand[:80]}")
        for caminho, linha, texto in citacoes:
            texto = texto.replace("\\|", "|")  # em tabelas o | do código vem escrito \|
            motivo = confere_citacao(clones, clone, caminho.strip(), int(linha), texto)
            if motivo:
                falhas.append(f"  FALHA {caminho}:{linha} | {texto[:60]} -> {motivo}")
        n = len(citacoes) + sum(1 for f in falhas if "malformada" in f)  # as malformadas entram no total
        print(f"{nota.name}: {n - len(falhas)}/{n} citações conferem")
        print("\n".join(falhas))
        total += n
        ok += n - len(falhas)
        claims = sorted(set(ELO_CLAIM.findall(conteudo)) | {(v, h) for h, v in ELO_CLAIM_B.findall(conteudo)})
        falhas_elo = []
        for valor_txt, h in claims:
            motivo = confere_elo(clones, clone, valor_txt, h, tsv)
            if motivo:
                falhas_elo.append(f"  FALHA Elo {valor_txt} [{h}] -> {motivo}")
        print(f"{nota.name}: {len(claims) - len(falhas_elo)}/{len(claims)} Elo medido conferem")
        print("\n".join(falhas_elo))
        elo_total += len(claims)
        elo_ok += len(claims) - len(falhas_elo)
    pct = 100 * ok / total if total else 0
    print(f"TOTAL citações: {ok}/{total} ({pct:.1f}%)   TOTAL Elo medido: {elo_ok}/{elo_total}")
    return 0 if ok == total and elo_ok == elo_total else 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    sys.exit(principal(sys.argv[1], sys.argv[2:]))
