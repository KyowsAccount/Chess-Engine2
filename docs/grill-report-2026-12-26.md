---
plugin: grill
version: 1.2.3
date: 2026-12-26
target: mudanças desde 7eb2fb3 (livro de aberturas, selos de lance e testes)
style: Hard-Nosed Critique + Roadmap
addons: nenhum
agents: grill:architecture, grill:error-handling, grill:security, grill:testing (o levantamento inicial foi feito pela sessão principal, sem o grill:recon)
---

# Revisão crítica: trabalho de 26/12

Os revisores leram o código durante o dia; parte dos achados já foi corrigida no mesmo dia (commit `3444224`). Nada foi publicado.

## Veredito

Nenhum achado crítico. O maior risco era do próprio trabalho de 26/12: o selo novo podia ficar girando para sempre, e o Brilhante falso voltava pelo caminho que o app usa. Os dois foram corrigidos com teste. O que sobra de mais pesado é o livro incompleto e a falta de testes em partes que só se percebem quebradas na tela.

## Corrigido em 26/12

| Gravidade | Problema | Onde | Prova |
|---|---|---|---|
| Alta | Linha terminando em mate por captura: o pedido de análise falhava e o lance ficava sem selo (analisador Stockfish) | `app/src/labels.js`, `settle` e `offeredSacrifice` | 2 casos novos em `labels.test`, falharam antes |
| Alta | Com análise funda, a torre em c2 (`c8c2`, falso conhecido) saía Brilhante, embora a análise base nem o listasse | `app/src/labels.js`, veto da base | caso novo em `labels.test`, falhou antes |
| Alta | Chave do livro ignorava *en passant*: lance ilegal no livro | `app/src/book.js` | `book.test` |
| Média | `Dh4#` (mate) aparecia como Livro | `app/src/labels.js` | `labels.test` |
| Média | Duas verificações do `levels.test` passavam com ou sem a regra | `app/test/levels.test.cjs` | com a regra desligada, agora falham |
| Alta | O livro gravava lances cujo passo seguinte nunca era analisado, e por isso acabava por volta do 8º meio-lance | `tools/livro/montar-livro.mjs`, `walk` | mediana subiu de 8 para 9 antes mesmo das análises novas; meta de 10 ainda **não conferida** |
| Média | Lances do motor misturavam duas buscas de profundidades diferentes sob uma margem de 12 centipeões | `montar-livro.mjs` | sem teste próprio |
| Alta | Parada no meio da busca fazia o gerador perder um lance bom: 18% das posições ficaram com 3 em vez de 4 (achado depois da revisão) | `montar-livro.mjs`, `makeJudge` | 0 posições curtas em 12 buscas; 2.479 refeitas |
| Baixa | Texto do site dizia "6 em cada 10" sem as ressalvas | `docs/index.html` | texto |

## Resolvido depois da revisão (26/12, à noite)

| Item | O que era | Como ficou |
|---|---|---|
| 1 | Livro incompleto, `book.test` falhando | 21.580 posições, 21/21; a análise continua estendendo |
| 2 | Veto da confirmação e retomada sem teste | 3 casos novos, cada um falha com a regra desligada |
| 6 | Confirmação podia não ser mais funda que a base | agora, sem profundidade maior (ou mate), não há Brilhante; teste falhou antes |
| 8 | Teste de legalidade via 80% das entradas | percorre todas e confere as duas listas |
| 10 | `brilhantes.mjs` sem `--juiz` travava | mostra o uso e sai |
| 11 | `verify.sh` sem `deepen`, `stockfish` e tradução | incluídos (o `verify.sh` inteiro não foi rodado: pede Rust e wasi-sdk) |
| 13 | Nomes de abertura pela metade em inglês | corrigidos, com `traduzir.test.mjs` |
| 15 | Confirmação sem Worker travava a tela | usa a análise base, que não confirma |

## Pendente

| # | Gravidade | Item | Onde | Esforço |
|---|---|---|---|---|
| 3 | Alta | Sem CI (servidor que roda os testes a cada envio); já era assim antes | repositório | M |
| 4 | Média | Juiz que morre no meio pode gravar análise parcial (lance de teoria sem nota agora é refeito; o resto não) | `montar-livro.mjs` | M |
| 5 | Média | Compactar só o `.jsonl` sobrescreve o `.gz` em outro PC: falta um comando que junte os dois | `montar-livro.mjs` | P |
| 7 | Média | O cache não guarda versão do juiz nem número de nós | `montar-livro.mjs` | P |
| 9 | Média | "10 de 17 confirmados" não mede o app como ele roda e usa o lote que escolheu o corte | `brilhantes.mjs` | G |
| 12 | Baixa | O gerador não confere se o lance do cache é legal antes de gravar | `montar-livro.mjs` | P |
| 14 | Baixa | `BRILLIANT.maxLoss` nunca decide nada; a regra está descrita em quatro lugares | `labels.js`, textos | P |

## Não reproduzido

- Frequência real do selo travado em partidas (o caso foi reproduzido com posições montadas).
- Perda de análise em uma morte do juiz: reproduzida só com um motor falso.
- Os achados 6 e 7 vêm de leitura do código.

## Sinais de alerta

- O gerador tem 280 linhas, roda ao ser importado e não tem teste.
- O HTML publicado cresce junto com o livro (1,45 MB antes, 1,8 MB agora) e não há limite definido.
- A medição do Brilhante depende de 80 partidas que não estão no git.

## Próximos

Itens 4 e 5 antes de outra análise grande; depois o 3; o 9 pede um lote de partidas novo, com aval por causa do calor.

## Segurança

Nada explorável. Os nomes de abertura entram na página como texto puro, o PGN importado é escapado e não há segredo nos arquivos novos.
