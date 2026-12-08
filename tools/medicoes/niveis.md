# Elo dos níveis do app

Cada nível foi medido em partidas contra o Stockfish 19 com a força limitada (`UCI_LimitStrength=true`, `UCI_Elo=N`).
O nível é jogado por `app/test/levels_uci.cjs`, que usa o mesmo código (`chooseEngineMove`) e o mesmo motor
WebAssembly do app: o que foi medido é o que o app joga. Cada rodada tem 40 partidas, abertura aleatória de 6
meios-lances, aberturas pareadas e semente 1000. O Stockfish roda com `Threads=1`, `Hash=16` e `Move Overhead=20`.
Os logs completos (comando, data, commit, saída inteira) estão em `tools/medicoes/logs/`.

Para repetir uma rodada:

```bash
tools/medicoes/medir_nivel.sh NIVEL ELO_DO_STOCKFISH 40 CONTROLE_DE_TEMPO 3 1000
```

## Resultados

| Nível | Stockfish | Relógio (ms) | V = D | Placar | Diferença (95%) | Elo medido | No app |
|---|---|---|---|---|---|---|---|
| Iniciante | 1320 | 20000+200 | +4 =1 −35 | 11,2% | −359 (−698 a −233) | sem âncora | abaixo de 1320 |
| Casual | 1400 | 20000+200 | +18 =0 −22 | 45,0% | −35 (−151 a +73) | 1365 ±112 | ≈ 1370 ±120 |
| Intermediário | 1800 | 20000+200 | +12 =5 −23 | 36,2% | −98 (−216 a +1) | 1702 ±109 | ≈ 1700 ±110 |
| Forte | 2100 | 30000+3000 | +11 =5 −24 | 33,8% | −117 (−239 a −18) | 1983 ±111 | ≈ 1980 ±120 |
| Máximo | 2100 | 30000+3000 | +11 =4 −25 | 32,5% | −127 (−254 a −27) | 1973 ±114 | ≈ 1970 ±120 |

Em todas as rodadas: zero lances ilegais, zero estouros de tempo, zero travadas, nos dois lados.

Arquivos: `iniciante-sf1320-40p-tc20000+200-s1000.log`, `casual-sf1400-40p-…`, `medio-sf1800-40p-…`,
`forte-sf2100-40p-tc30000+3000-s1000.log`, `maximo-sf2100-40p-tc30000+3000-s1000.log`. As rodadas piloto (8 a 10
partidas) também estão na pasta; serviram só para escolher o Elo do adversário e não entram na tabela.

## Como ler

- **Critério.** Só vale a medida em que o placar ficou entre 25% e 75%. Fora disso o adversário está longe demais
  e a diferença de Elo fica instável. O Iniciante fez 11,2% contra o menor Elo que o Stockfish aceita (1320), então
  não há âncora: o app diz "abaixo de 1320" e nada mais.
- **Escala.** É a escala do Stockfish, que ele diz ser aproximadamente a do CCRL Blitz. Não é nota oficial de
  federação, nem a escala do chess.com ou do Lichess.
- **Margem.** É o intervalo de 95% da ferramenta (metade da largura, arredondada para cima em dezenas). Com 40
  partidas ela é grande, uns ±110. O valor do Forte (1980) e o do Máximo (1970) **não se distinguem**: a diferença
  de 10 Elo cabe folgada na margem. Pensar 2,8 s em vez de 0,9 s não apareceu como ganho mensurável nesta medida.
- **Máquina.** Forte e Máximo jogam por tempo, então a força depende da CPU. Foram medidos em 4 núcleos de um
  contêiner na nuvem, sem outra carga. Num aparelho mais lento, valem menos.
- **Livro.** O adaptador consulta o livro de 63 linhas, como o app. Mas a ferramenta sorteia os 6 primeiros
  meios-lances de cada partida, e a posição sorteada raramente está no livro. Por isso o livro quase não entra na
  medida (não contei quantas vezes entrou).
- **Personalizado.** Não tem Elo: o estilo "só os melhores", "só os piores" ou "ao acaso" não foi medido.
