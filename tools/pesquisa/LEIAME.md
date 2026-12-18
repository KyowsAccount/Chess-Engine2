# Ferramentas da pesquisa (Fase 1)

Três scripts reproduzem a pesquisa em qualquer PC com `git` e Python 3. O código das engines fica fora do repositório (GPL); escolha uma pasta de destino fora dele.

```bash
# 1. clonar as 11 engines e treinadores nos commits fixados (docs/research/dados/versoes-estudadas.md)
bash tools/pesquisa/clonar_engines.sh /caminho/fora/do/repo/engines
# 2. minerar os ganhos de Elo medidos nas mensagens de commit -> docs/research/dados/ganhos-medidos.tsv
python tools/pesquisa/minerar_ganhos.py /caminho/fora/do/repo/engines docs/research/dados/ganhos-medidos.tsv
# 3. conferir as citações de código e os Elo das notas (sai com 1 se algo falhar)
python tools/pesquisa/verificar_citacoes.py /caminho/fora/do/repo/engines docs/research/*.md
```

Formato de citação nas notas: `{caminho/no/clone:LINHA | texto exato de uma linha}`; em tabelas, `\|`. Elo medido: `+2.4 ±1.8 [hash]`.
Limites do TSV (colunas `tipo` e `ressalva`): só testes aprovados chegam ao git; uma medição por commit; linhas com `ressalva` não entram em estatística.
