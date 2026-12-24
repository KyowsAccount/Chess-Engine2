# Redes do Mapinguari

Cada arquivo aqui venceu a avaliação anterior num SPRT. O formato está no [ADR 0005](../../docs/adr/0005-contrato-do-arquivo-de-pesos.md). A mais nova vai dentro do executável e é a avaliação padrão; para jogar com outra, `setoption name EvalFile value <caminho>`.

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

O motor do site e do app (WebAssembly) usa esta mesma rede, embutida pelo `engine/wasm/build.sh`. Lá a conta usa as instruções vetoriais de 128 bits em vez das AVX2, e o ganho medido é menor: **+149 ±41** contra o mesmo motor sem a rede, 100 ms por lance, 200 partidas (`tools/medicoes/logs/fase3-wasm-simd-rede-contra-classica-100ms-s1.log`). Sem instruções vetoriais eram +58 ±37.

Uma rede de 128 neurônios, com os mesmos dados, passou a decorar o treino depois da 5ª época e ficou atrás da de 64 no erro de validação.
