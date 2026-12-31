# Redes do Mapinguari

O motor nativo usa a G3 embutida. Para comparar outra rede, envie `setoption name EvalFile value <caminho>` e depois `isready`. Para voltar à G3, use `setoption name EvalFile value <embutida>`. O WebAssembly embute a mesma G3. A decisão está no [ADR 0008](../../docs/adr/0008-rede-g3-192-no-motor-e-no-site.md). O formato está no [ADR 0005](../../docs/adr/0005-contrato-do-arquivo-de-pesos.md).

## mapinguari-g3.mnue (terceira geração, padrão nativo e web)

**G3-192 (40M) (E19-parcial)** · `(768 → 192)×2 → 1`, SCReLU, QA 255, QB 64, SCALE 164. 148.033 parâmetros compartilhados e de saída, 296.104 bytes no arquivo. SHA-256 `ca8acf449ca16269185211585784a9e7a64ca5a9aece197253cdf9637e5ca177`.

A campanha de 30 épocas usou 40.000.000 de posições por passagem, equivalentes a 39.765.094 entradas após normalizar o lado a jogar. A rede distribuída é a da atualização AdamW 75.000, com lote de 10.000, após 18 épocas completas e 30 milhões de registros da 19ª. Menor erro misto quantizado da campanha em 486.485 entradas de validação filtradas, 0,018625. A G2 marcou 0,018930 no mesmo conjunto.

A G3-192 (50M) (E02) B empatou tecnicamente com esta rede em 4.418 partidas a 4 s + 40 ms e 1.024 a 1 s + 10 ms. A média com o mesmo peso para cada ritmo deu 50,0703% à E19. O desempate só escolheu a candidata a confirmar.

Contra a G2-128 no mesmo executável com a busca de `186fa24`, em novas aberturas e com as cores invertidas, a G3 obteve 272 vitórias, 298 empates e 198 derrotas em 384 pares a 2 s + 20 ms por lance. 54,82% dos pontos, +33,6 Elo (IC de 95% de +15,4 a +52,0, bootstrap por abertura). A série teve tamanho fixado antes das partidas. No WebAssembly, o nível Avançado com a G3 fez +29,2 Elo [+17,1; +41,4] contra o mesmo nível com a G2 em 2.048 partidas; a 100 ms por lance o teste não separou as duas. A força contra outras engines continua em aberto. Nas nossas posições de validação (uma em cada cinco, 100.447), o erro no resultado foi 0,085015, contra 0,085708 da G2, e `verificar.py` deu 0 divergências em 506. Os arquivos `Mapinguari-G3-Decisao.md` e `Mapinguari-G3-Auditoria.zip` registram a avaliação.

## mapinguari-g2.mnue (segunda geração, referência anterior)

`(768 → 128)×2 → 1`, SCReLU, QA 255, QB 64, SCALE 164. 98.689 pesos, 197.416 bytes, sha256 `5c5ba88e18065847e442b62b9f409c52ec66c811e19e73b26846dc175888cc19`.

### Dados

Para baixar: [Release `dados-nnue-g2`](https://github.com/KyowsAccount/Chess-Engine2/releases/tag/dados-nnue-g2) (270 MB comprimidos; `SHA256SUMS-*.txt` confere os arquivos).

30.006.291 posições de autojogo, todas com nota de 5.000 nós da busca do próprio Mapinguari, que na época usava a g1. O treino usou 29.247.580: saíram as repetidas e as que também estavam na validação.

| Fonte (pasta em `treino/`) | Posições | Sementes (commit do `datagen`) |
|---|---|---|
| `rede2`: aberturas com lances sorteados | 14.905.562 | 1 a 8 (`7eb2fb3`), 9 a 16 (`296dab4`) |
| `rede2-uho`: livro UHO_Lichess_4852_v1 | 10.000.345 | 201 a 203 (`967f87b`), 204 a 207 (`d65dc1a`) |
| `rede2-livro`: livro do app | 5.000.286 | 301 a 304 (`296dab4`) |
| `rede2-taticas`: problemas táticos | 100.098 | 401 a 404 (`296dab4`) |

Validação fixa, fora do treino: sementes 501 a 504 (`8b2cb19`), 502.235 linhas, 498.902 posições únicas.

As listas de aberturas do livro e das táticas vão na release. A do UHO não: refaça a partir do [livro](https://github.com/official-stockfish/books) com `node tools/nnue/inicios.mjs dividir UHO_Lichess_4852_v1.epd uho-treino.txt uho-val.txt`.

### Treino

```bash
python tools/nnue/train.py prepare treino.npz treino/rede2*/autojogo-*.txt
python tools/nnue/train.py prepare val.npz val/val-*/autojogo-*.txt
python tools/nnue/train.py fit treino.npz mapinguari-g2.mnue --val val.npz --n 128 --wdl 0.4 --epochs 30 --seed 1
```

A melhor época foi a 26 de 30, com perda de validação 0,018615. O treino foi interrompido uma vez e retomado, então não conte com um arquivo idêntico byte a byte ao refazer.

### Resultado

Nas 502.235 linhas de validação (`tools/nnue/portao.py`):

| Medida | Clássica | g1 | g2 de 64 | g2 de 128 (esta) |
|---|---|---|---|---|
| Erro no alvo | 0,025534 | 0,020368 | 0,018668 | 0,018511 |
| Erro no resultado | 0,097125 | 0,090699 | 0,086162 | 0,085808 |

O alvo vem da busca com a g1, por isso o erro no alvo não é um juiz neutro entre a g1 e as novas.

Em partidas, com o mesmo motor (`296dab4`) dos dois lados, 4+0,04, livro `8moves_v3`, sem SPRT:

- **contra a g1:** +208 ±27 Elo em 580 partidas (378 V, 67 D, 135 E), parada aos 30 minutos. Log: `tools/medicoes/logs/fase3-g2-128-contra-g1-30min-tc4+0.04.log`;
- **contra a g2 de 64 neurônios** (mesmos dados): +10 ±15 Elo em 1.100 partidas (330 V, 297 D, 473 E). É inconclusivo; a de 128 foi a escolhida. Log: `tools/medicoes/logs/fase3-g2-128-contra-g2-64-1h-tc4+0.04.log`.

São partidas entre versões do próprio motor, que costumam exagerar a diferença contra outros adversários. Partidas com mais tempo por lance não foram medidas.

O motor do site e do app (WebAssembly) passou a usar a G2 em 28/12, antes desta migração. Contra o motor do site anterior (g1, sem as mudanças táticas na busca): +269 ±53 em 200 partidas a 100 ms por lance (`tools/medicoes/logs/fase3-wasm-g2-contra-site-antigo-100ms-s1.log`). Os Elos dos níveis ainda não foram medidos de novo.

## mapinguari-g1.mnue (primeira geração)

`(768 → 64)×2 → 1`, SCReLU, QA 255, QB 64, SCALE 190. 98.728 bytes, sha256 `2c3635215ddfc32e8829034a4025cf3faa2331261126cc8fd7de9091988f3c3b`.

### Dados

Para baixar: [Release `dados-nnue-g1`](https://github.com/KyowsAccount/Chess-Engine2/releases/tag/dados-nnue-g1) (160 MB comprimidos; a descrição de cada pacote está lá, e `SHA256SUMS-*.txt` confere os arquivos). Ficam fora do git porque pesariam em todo clone.

10.087.025 posições únicas, todas com nota de 5.000 nós da busca do próprio Mapinguari (`b2b38f5`). O treino usou 10.075.842: as que também estavam na validação saíram. Origem:

- 10.000.226 linhas de autojogo, sementes 1 a 5 (`tools/nnue/gerar.sh`, 2.000.000 por processo);
- 4 das 5 partes das posições tiradas de partidas do Lichess de 2026-11 (CC0), 485.692 linhas. A quinta parte ficou de fora para validar.

A conferência dos rótulos está em [docs/labels.md](../../docs/labels.md).

### Treino

```bash
python tools/nnue/train.py prepare treino.npz treino/autojogo-[1-5].txt rotuladas-0[0-3].txt
python tools/nnue/train.py prepare val.npz val/autojogo-101.txt
python tools/nnue/train.py fit treino.npz mapinguari-g1.mnue --val val.npz --n 64 --wdl 0.4 --epochs 30 --seed 1
```

`val.npz` é o autojogo de semente 101 (294.833 posições), fora do treino.

### Resultado

| Medida | Avaliação clássica | Esta rede |
|---|---|---|
| Erro no alvo, autojogo de validação | 0,023523 | 0,021524 |
| Erro no alvo, posições humanas de validação | 0,037061 | 0,036486 |

SPRT `[0, 5]`, 8+0,08, contra a avaliação clássica no mesmo commit (`052c275`): **+246 ±35 Elo** em 426 partidas (305 V, 45 D, 76 E), aceito. Log: `tools/medicoes/logs/fase3-sprt-nnue-n64-052c275-contra-052c275-c4-tc8+0.08-s1.log`. O número é de partidas contra o próprio motor, que costumam exagerar a diferença contra outros adversários.

O motor do site e do app (WebAssembly) usou esta rede até 28/12, embutida pelo `engine/wasm/build.sh`. Lá a conta usa as instruções vetoriais de 128 bits em vez das AVX2, e o ganho medido é menor: **+149 ±41** contra o mesmo motor sem a rede, 100 ms por lance, 200 partidas (`tools/medicoes/logs/fase3-wasm-simd-rede-contra-classica-100ms-s1.log`). Sem instruções vetoriais eram +58 ±37.

Uma rede de 128 neurônios, com os mesmos dados, passou a decorar o treino depois da 5ª época e ficou atrás da de 64 no erro de validação.
