---
plugin: grill
version: 1.2.3
date: 2026-12-27
target: processo de gerar, treinar e testar a rede (datagen, gerar.sh, inicios.mjs, train.py, portao.py, sprt_ideia.sh)
style: Hard-Nosed Critique + Roadmap
addons: nenhum
agents: grill:architecture, grill:error-handling (mais a revisão de código de b75fbb6..2ef0815)
---

# Revisão antes de gastar horas na rede nova

Só leitura: nada foi rodado. Nada crítico. O risco real é gastar 9 horas de geração, depois treino e partidas, e não poder confiar no resultado.

## Antes de gerar

| # | Gravidade | Problema | Onde | Conserto |
|---|---|---|---|---|
| 1 | Alta | Geração interrompida passa por completa: nada compara com a meta, e a mistura pode sair errada | `datagen.cpp`, `train.py:82-88` | `prepare` imprimir a contagem de cada arquivo e comparar com a mistura |
| 2 | Alta | Lista só com posições empatadas faz o gerador rodar para sempre | `datagen.cpp` (`cmd_play`) | partida sem registro conta como descartada |
| 3 | Média | Validação deveria usar inícios que o treino não usa, e nada separa: cerca de 94% dos inícios do livro se repetiriam | `inicios.mjs`, ADR 0007 item 2 | dividir as listas do livro e do UHO em treino e validação **antes** de gerar (não dá para consertar depois) |
| 4 | Média | Partidas descartadas não são contadas (o plano do usuário pede) | `datagen.cpp` | contar e imprimir |
| 5 | Média | Não dá para saber depois qual lista gerou os dados (fica só o nome, em pasta fora do git) | `datagen.cpp:155` | registrar número de linhas e sha256 |
| 6 | Média | Semente repetida só é recusada dentro da mesma pasta | `gerar.sh:17` | procurar em todas as pastas de `build/dados/` |
| 7 | Média | `datagen play` chamado direto apaga arquivo existente | `datagen.cpp:150` | recusar se existir |
| 8 | Média | Fonte "táticas" quase nunca chega à tática | `inicios.mjs:42` | **decisão do usuário:** tirar (0,4% dos dados) |
| 9 | Baixa | Falha deixa arquivo só com cabeçalho; linhas inválidas da lista somem sem contar; matar `gerar.sh` pode deixar processos soltos (hipótese) | `datagen.cpp`, `gerar.sh` | apagar, contar, `trap` |

## Antes de treinar

| # | Gravidade | Problema | Onde | Conserto |
|---|---|---|---|---|
| 10 | Alta | Grava só a última época. A de 128 já passou do ponto depois da época 5 com 10 milhões (`engine/nets/README.md`), então 64 contra 128 pode escolher errado; uma interrupção perde tudo | `train.py:184-207` | gravar a melhor época de validação e um estado para retomar |
| 11 | Média | Nada registra com que dados e argumentos cada rede foi treinada, e a saída é sobrescrita sem aviso | `train.py:117` | imprimir sha256 e argumentos, recusar sobrescrever |
| 12 | Média | `portao.py` aprova validação vazia | `portao.py:72-77` | erro se não houver posições |
| 13 | Média | `--limit` corta fontes inteiras, não só reduz dados | `train.py:86` | um `.npz` por tamanho, mesma proporção |

## Antes do SPRT

| # | Gravidade | Problema | Onde | Conserto |
|---|---|---|---|---|
| 14 | Alta | 128 contra 64 não pode ser jogado: só o lado "novo" recebe a rede | `sprt_ideia.sh:33-44` | `EVAL_ANTIGO` |
| 15 | Alta | Padrão de 5 partidas ao mesmo tempo num PC de 4 núcleos | `sprt_ideia.sh:11` | `CONC=3` |
| 16 | Média | Retomar um teste ignora mudança de livro, ritmo ou teto; o resumo imprime valores fixos | `sprt_ideia.sh:28-52` | pôr livro, ritmo e teto em `params.txt` |
| 17 | Média | Livro de teste ainda é o UHO, que agora gera dados; teto de 12.000 partidas é curto para +5 Elo | `sprt_ideia.sh`, `Makefile` | `8moves_v3` (`format=pgn`) e teto maior |

## O que está certo

Embaralhamento global a cada época; escala ajustada só no treino; posições de validação tiradas do treino; os 4,41 milhões antigos continuam compatíveis (motor e rede iguais desde `7eb2fb3`); disco e memória cabem (cerca de 4 GB de dados novos; pico de memória perto de 7 GB, com o jogo fechado); a rede testada é copiada e conferida por sha.

## Observação sobre a placa

A placa é uma GT 1030 de 2 GB: os dados ficam na memória do computador e o tempo por época não foi medido. Ler o tempo da primeira época antes de planejar os dois treinos.

## Ordem

Itens 1 a 7 (cerca de meia hora, com testes), decisão do item 8, geração; itens 10 a 13 antes do treino; itens 14 a 17 antes das partidas, que pedem aval.
