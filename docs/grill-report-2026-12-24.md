---
plugin: grill
version: 1.2.3
date: 2026-12-24
target: raiz do repositório (só a mudança do aprofundamento em segundo plano)
style: Hard-Nosed Critique + Roadmap
addons: nenhum
agents: edge-cases, error-handling
---

# Grill: aprofundamento de 12 a 18 em segundo plano

Escopo reduzido de propósito: só a mudança nova, dois revisores, sem partidas nem comandos pesados.

## Veredito

O desenho (um degrau por chamada, Worker próprio que não limpa a tabela, descarte do resultado de posição antiga) não
mostrou corrida nem travamento de tela. Os defeitos sérios eram de estado: uma chamada que nunca volta desligava o
aprofundamento sem avisar, e o rótulo podia misturar profundidades. Foram corrigidos. O que sobra é de baixo risco.

## Achados corrigidos

| Gravidade | Onde | Problema | Conserto |
|---|---|---|---|
| Alta | `app/src/stockfish-client.js` | Stockfish que morre no meio da busca deixava o aprofundamento parado até recarregar | `onerror` depois de pronto reinicia e devolve `null` |
| Média | `app/src/deepen.js` | `catch` vazio escondia erro de programação | `console.warn` |
| Baixa | `app/src/main.js` | Sem Worker, carregava um motor na página só para descartá-lo | confere antes de criar |
| Baixa | `app/src/main.js` | Partida empatada por regra continuava aprofundando | não aprofunda partida acabada |

O `/code-review` da mesma mudança achou mais quatro, também corrigidos: rótulo comparando profundidade 18 com 12 depois de
desfazer; repetição sem fim do degrau com lance único e mate; avaliação funda sobrescrita pela rasa; resultados fundos que
atravessavam para a partida seguinte.

## Roteiro do que sobrou (tudo baixo)

1. `app/src/main.js`: resultado `null` (Stockfish caiu) fica no cache; o lance fica sem rótulo até nova partida ou desfazer.
2. `app/src/deepen.js`: chamada sem prazo; um Worker que trave sem emitir erro desliga o aprofundamento até recarregar.
3. `app/src/main.js`: falha ao criar o Worker do aprofundamento vale a sessão inteira, sem nova tentativa.
4. `app/src/main.js`: com o motor pensando, até três buscas curtas podem coincidir (lance, rótulo e degrau).
5. `app/src/main.js`: trocar de analisador não libera o Worker fundo do outro (32 MB no caso do Mapinguari).
6. `app/src/main.js`: no modo sem Worker, a base 12 trava a página um pouco mais que a antiga 10 (não medido).
7. Anterior a esta mudança: se `chooseEngineMove` devolver nada, `S.thinking` fica ligado.

## Resultado dos 7 (feito no mesmo dia)

Regressão em `app/test/e2e_falhas.cjs`, que provoca cada falha no site servido por http.

| Item | O que foi feito |
|---|---|
| 1 | Resultado vazio sai do cache, e o lance é rotulado mais uma vez na mesma partida |
| 2 | Depois de 10 s sem resposta, o Worker fundo é reiniciado |
| 3 | Worker fundo que não sobe é descartado; desiste depois de 3 na sessão |
| 4 | Com o Stockfish analisando e o motor pensando, o aprofundamento espera o rótulo. No teste, com o rótulo atrasado em 0,7 s: 56 sobreposições sem o conserto, 0 com ele |
| 5 | Trocar de analisador encerra o Worker fundo do outro (`close()` nos dois clientes) |
| 6 | Aceito, base 12 mantida. Medido no Node, um núcleo, 6 posições, 2 linhas: d10 média 45 ms (pior 73), d12 média 143 ms (pior 274) |
| 7 | Sem lance ou com erro: tenta de novo uma vez; depois sai de "pensando", pausa o motor contra motor e explica na tela |

## Três ações, se for fazer só três

1. Apagar do cache a promessa que resolve `null` (item 1).
2. Prazo na chamada funda (item 2).
3. Voltar `S.thinking` a falso quando o motor não devolve lance (item 7).

Confiança: alta nos corrigidos (há teste ou o caminho é direto no código); média nos itens 1, 2 e 7 (lidos, não
reproduzidos).

## Fixing Plan

### Fase 1 (crítico) e Fase 2 (alto)
Nada em aberto.

### Fase 3 (médio)
Nada em aberto.

### Fase 4 (baixo, quando mexer no arquivo)
- **`app/src/main.js`**: itens 1, 3, 4, 5 e 7. Cada um é de poucas linhas.
- **`app/src/deepen.js`**: item 2.
- **Item 6**: decidir se é aceitável; baixar a base só no modo sem Worker daria rótulos diferentes entre máquinas.

Sem dependência entre eles. Esforço total: menos de meio dia.
