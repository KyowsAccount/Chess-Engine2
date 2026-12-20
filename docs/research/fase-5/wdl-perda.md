# Modelo WDL e mistura λ na perda do NNUE

Origem: pesquisador (modelo Haiku), 2026-12-20, lendo o código público no GitHub oficial. **Licença:** as constantes abaixo vêm de código GPL (Stockfish, nnue-pytorch). Entram aqui só como **contexto citado, não como parâmetros do Mapinguari nem como vetores de teste**. O modelo do Mapinguari é a sigmoide K = 0,972 de `tools/avaliacao/ajustar.py` (P = 1/(1+10^(−K·avaliação/400))).

## Modelo WDL do Stockfish
- W(x) = 1/(1+exp(−(x−a)/b)), L(x) = W(−x), D = 1 − W − L. Os parâmetros a e b são polinômios cúbicos no material (m = clamp(material,17,78)/58); o cp exibido é normalizado para que 100 cp = 50% de vitória ([WDL_model](https://github.com/official-stockfish/WDL_model), [uci.cpp](https://raw.githubusercontent.com/official-stockfish/Stockfish/master/src/uci.cpp)).
- Valores lidos no `uci.cpp` consultado (mudam a cada reajuste): as = {−142,72052667; 372,35176398; −340,71073572; 415,23490212}, bs = {5,93832785; 15,61267078; −30,57816876; 69,63866711}. Com material 58: a = 304,16 e b = 60,61 (conferido).
- O pesquisador calculou uma tabela cp → W/D/L e avisou que o empate de 98,7% em 0 cp "parece alto". **A tabela não é publicada e não vira teste.** Não consegui ler o blog nem as notas de versão do Stockfish.

## Texel e a logística de uma constante
- Texel: E = média de (R − sigmoide(q))², com K escolhido uma vez para minimizar E e depois fixo ([CPW Texel's Tuning Method](https://www.chessprogramming.org/Texel%27s_Tuning_Method)). A fórmula estava em imagem. A forma 1/(1+10^(−K·q/400)) é a convenção (**não verificada literalmente**). Valores de K de fóruns (1,13; 0,75; 1): **não verificados**.

## nnue-pytorch (GPL-3.0)
Fontes: [nnue.py](https://raw.githubusercontent.com/official-stockfish/nnue-pytorch/master/model/nnue.py), [config.py](https://raw.githubusercontent.com/official-stockfish/nnue-pytorch/master/model/config.py), [lambda_utils.py](https://raw.githubusercontent.com/official-stockfish/nnue-pytorch/master/model/lambda_utils.py).
- Alvo da busca: pf = σ((score − out_offset)/out_scaling), com out_offset = 289,1258 e out_scaling = 379,9872. Alvo misto: pt = λ·pf + (1−λ)·resultado.
- Previsão: qf = σ((rede − in_offset)/in_scaling), com in_offset = 285,2706 e in_scaling = 295,6540.
- Perda: |pt − qf|^2,434 (potência, não erro quadrático nem entropia cruzada). Há assimetria 0,2287 aplicada só se qf > pt.
- **λ = 1,0 é só a busca (o padrão no código) e λ = 0,0 é só o resultado.** Agendas: linear ou cosseno, com jitter.

## Bullet (MIT)
- Alvo: wdl·resultado + (1−wdl)·σ(cp/400); perda = erro quadrático em probabilidade ([simple.rs](https://raw.githubusercontent.com/jw1912/bullet/main/examples/simple.rs)).
- **Armadilha: o `wdl` do Bullet pesa o RESULTADO, o oposto do λ do nnue-pytorch.** Escalas e offsets também diferem.

## Exemplo trabalhado (eval +150 cp, resultado 1,0, λ = 0,7, convenção nnue-pytorch)
pf = 0,40948; alvo = 0,58663; com a rede prevendo 150 cp, qf = 0,38757 e perda = 0,019667 (conferido por Claude; é cálculo, não valor publicado). No Bullet, com wdl = 0,3 no resultado, o alvo seria 0,71487.

## Não verificado
Fórmula exata e K de Texel; λ de treinos reais (0,8 etc.) e a constante "600/361" de fórum; a codificação exata do resultado no código lido; a tabela oficial de W/D/L do blog do Stockfish.
