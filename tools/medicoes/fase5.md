# Fase 5: protocolo de medição da força do motor

Escrito **antes** do primeiro teste, para a regra de aceitação não mudar depois de ver os resultados.

## Regra

Cada melhoria é uma versão nova do motor, medida **contra a última versão aceita** (a primeira é a base: o motor da `main`
no início da Fase 5, guardado como `base`). Uma melhoria **só entra** se, nas partidas abaixo, o **limite inferior do intervalo
de 95%** da diferença de Elo ficar **acima de 0**. Perdeu, empatou ou o intervalo pegou o zero: **não entra** e fica
registrada como tentativa que não ganhou.

- Partidas: **400** por rodada, controle de tempo **1000+20 ms** por lado, **concorrência 3** numa máquina parada (4 núcleos),
  aberturas aleatórias de 6 meios-lances pareadas (cada abertura é jogada com as duas cores), semente **1000**.
- Única exceção prevista: se a estimativa for positiva e o limite inferior ficar **entre −25 e 0**, joga-se **uma** segunda
  rodada igual com a semente **2000** e decide-se pelas **800 partidas juntas**, com a mesma regra. Não há terceira rodada.
- Ferramenta: `tools/medicoes/ab.sh` (grava comando, data, commit e a saída inteira em `tools/medicoes/logs/ab-*.log`).
- Melhorias pequenas demais para medir sozinhas (a margem de 400 partidas é de uns ±45 Elo) entram **juntas num passo só**,
  e o passo é que é medido: killers e histórico de lances são um passo.
- Um passo também só entra se **todos os testes** (`scripts/verify.sh`) continuarem verdes. Mudança proposital na busca regrava
  `engine/tests/search_baseline.txt` com `--record` e o commit diz isso.

## Critério de sucesso e quando parar

**+150 Elo contra a base**, com o limite inferior acima de 0, medido numa rodada final de 400 partidas (versão final contra
`base`, 1000+20), **mais** todos os testes verdes **e** os níveis do Mapinguari remedidos. Chegando nisso, a Fase 5 para; o
que sobrar fica na lista de pendências, sem mais rodadas.

## O que a Fase 5 muda fora do motor

- O Elo de **todos** os níveis do Mapinguari (a escada abaixo do Casual é construída sobre ele). Uma sonda logo depois do
  primeiro passo (Casual novo contra Casual antigo, 200 partidas) diz o tamanho do estrago; se a escada sair das margens dos
  alvos pedidos (≈250, 500, 700, 900, 1000), o `erro` de cada degrau é recalibrado, não só os números atualizados.
- A comparação contra o Stockfish 19 limitado do site ("Quão forte é": 100 partidas, 2 s + 30 ms) é repetida no fim.
- Os rótulos (`labels.test.cjs`) dependem da busca em profundidade 6: cada diferença é revisada, não regravada às cegas.

## Cuidados de determinismo (valem para todos os passos)

- A chave Zobrist incremental é conferida contra o recálculo completo em **todo nó** do perft.
- Nativo e WebAssembly usam o **mesmo tamanho de tabela** e a tabela é **zerada a cada `w_analyze`**: é isso que mantém o rótulo de
  um lance igual, não importa o que foi analisado antes.
- Nada de corte pela tabela na raiz (o MultiPV exclui lances lá) nem em nó PV (truncaria a linha principal). Placar de mate é
  guardado relativo ao ply. `check-analysis` roda depois de cada passo.
- Repetição tem duas fontes: o histórico real do UCI (`position … moves`) e a própria busca. O WebAssembly só recebe um FEN,
  então só vê repetições dentro da busca.
- Poda por lance nulo: nunca em xeque, nem em nó PV, nem quando quem joga só tem rei e peões.
- A avaliação continua **original**: fórmulas próprias, sem copiar tabelas publicadas.
