// A lista de treino e a de validação não podem ter a mesma posição.  node tools/nnue/inicios.test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inicios-'));
const em = (nome) => path.join(dir, nome);
const le = (nome) => fs.readFileSync(em(nome), 'utf8').trim().split('\n');
const chave = (linha) => linha.split(' ').slice(0, 4).join(' ');
let falhas = 0, total = 0;
const check = (nome, ok, extra) => { total++; if (ok) console.log(`OK    ${nome}`); else { falhas++; console.log(`ERRO  ${nome}`, extra ?? ''); } };

// 2000 posições, cada uma duas vezes com contadores diferentes.
const linhas = [];
for (let i = 0; i < 2000; i++) for (const lance of [1, 9]) linhas.push(`p${i}/8 w - - 0 ${lance}`);
fs.writeFileSync(em('lista'), linhas.join('\n') + '\n');
const script = fileURLToPath(new URL('inicios.mjs', import.meta.url));
for (const n of ['1', '2']) {
  try { execFileSync(process.execPath, [script, 'dividir', em('lista'), em(`t${n}`), em(`v${n}`)], { stdio: 'pipe' }); }
  catch (e) { console.log(`ERRO  inicios.mjs dividir: ${e.stderr}`); process.exit(1); }
}
const treino = le('t1'), validacao = le('v1'), doTreino = new Set(treino.map(chave));
check('nenhuma linha se perde', treino.length + validacao.length === linhas.length, [treino.length, validacao.length]);
check('nenhuma posição fica nos dois lados', !validacao.some((l) => doTreino.has(chave(l))));
check('perto de um décimo vai para a validação', validacao.length > 0.07 * linhas.length && validacao.length < 0.13 * linhas.length, validacao.length);
check('a divisão se repete', treino.join() === le('t2').join() && validacao.join() === le('v2').join());
fs.rmSync(dir, { recursive: true });
console.log(`\n${total} verificações, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
