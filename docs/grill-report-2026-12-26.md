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

## Pendente

Ordenado por impacto, risco e esforço. P = poucas linhas, M = função ou teste novo, G = exige rodada longa.

| # | Gravidade | Item | Onde | Esforço |
|---|---|---|---|---|
| 1 | Alta | Análise do livro incompleta; `book.test` falha na mediana até terminar | `tools/livro/dados` | G |
| 2 | Alta | Veto da análise de confirmação e retomada na mesma casa podem ser removidos sem nenhum teste falhar | `labels.js:93`, veto do Brilhante | M |
| 3 | Alta | Sem CI (servidor que roda os testes a cada envio); já era assim antes | repositório | M |
| 4 | Média | Juiz que morre no meio grava análise parcial no cache | `montar-livro.mjs`, `makeJudge` | M |
| 5 | Média | O passo de compactar o cache pode sobrescrever o `.gz` completo com só as linhas novas em outro PC | `HANDOFF.md`, passo 3 | P |
| 6 | Média | A confirmação do Brilhante não olha a profundidade alcançada; em aparelho lento pode não ser mais funda | `main.js:99-106` | P |
| 7 | Média | O cache não guarda versão do juiz nem número de nós | `montar-livro.mjs` | P |
| 8 | Média | O teste de legalidade do livro alcança cerca de 80% das entradas | `book.test.cjs` | P |
| 9 | Média | "10 de 17 confirmados" não mede o app como ele roda e usa o mesmo lote que escolheu o corte | `tools/medicoes/brilhantes.mjs` | G |
| 10 | Média | `brilhantes.mjs` sem `--juiz` chama o próprio Node como juiz e trava | `brilhantes.mjs` | P |
| 11 | Média | `scripts/verify.sh` para no `book.test` e não roda `deepen`, `stockfish` nem os testes de tela de falhas | `scripts/verify.sh` | P |
| 12 | Baixa | O gerador não confere se o lance do cache é legal antes de gravar | `montar-livro.mjs` | P |
| 13 | Baixa | Quatro nomes de abertura mal traduzidos ("Variante Declined" e outros) | `docs/repertorio.md`, `traduzir.mjs` | P |
| 14 | Baixa | `BRILLIANT.maxLoss` nunca decide nada; a regra está descrita em quatro lugares | `labels.js`, textos | P |
| 15 | Baixa | `analyzeConfirm` sem a guarda de navegador sem Worker | `main.js` | P |

## Não reproduzido

- Frequência real do selo travado em partidas (o caso foi reproduzido com posições montadas).
- Perda de análise em uma morte do juiz: reproduzida só com um motor falso.
- Os achados 6 e 7 vêm de leitura do código.

## Sinais de alerta

- O gerador tem 280 linhas, roda ao ser importado e não tem teste.
- O HTML publicado cresce junto com o livro (1,45 MB antes, 1,8 MB agora) e não há limite definido.
- A medição do Brilhante depende de 80 partidas que não estão no git.

## Ganhos rápidos

- **Menos de 1 dia:** itens 2, 5, 6, 10, 11 e 12.
- **Menos de 1 semana:** CI com os testes de Node e a conferência do HTML gerado; teste do gerador com um juiz falso.

## Segurança

Nada explorável. Os nomes de abertura entram na página como texto puro, o PGN importado é escapado e não há segredo nos arquivos novos.

## Plano de correção

1. **Antes de publicar:** item 1 (terminar a análise, gerar, montar, suítes de tela).
2. **Em seguida:** itens 2, 4, 5 e 6. O 4 vem antes de qualquer análise nova.
3. **Depois:** itens 3, 8, 10 e 11.
4. **Quando tocar nos arquivos:** itens 7, 12 a 15. O item 9 pede um lote de partidas novo, com aval por causa do calor.
