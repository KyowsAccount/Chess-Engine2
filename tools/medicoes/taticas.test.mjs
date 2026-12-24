// Confere as contas do medidor de táticas. Uso: node tools/medicoes/taticas.test.mjs
import assert from 'node:assert/strict';
import { chance, sorteio, taxa } from './taticas.mjs';

assert.equal(chance({ type: 'cp', value: 0 }), 0.5);
assert.ok(Math.abs(chance({ type: 'cp', value: 400 }) - 10 / 11) < 1e-12);  // 400 centipeões = 10 para 1
assert.equal(chance({ type: 'mate', value: 3 }), 1);
assert.equal(chance({ type: 'mate', value: -2 }), 0);
assert.equal(chance({ type: 'mate', value: 0 }), 0);                        // quem joga já está em mate

const a = sorteio(7), b = sorteio(7);
assert.deepEqual([a(), a(), a()], [b(), b(), b()]);                         // mesma semente, mesma amostra
assert.notEqual(sorteio(7)(), sorteio(8)());

assert.equal(taxa(0, 0), 'sem posições');
assert.match(taxa(8, 16), /^50% \(8\/16, IC 28-72\)$/);                     // Wilson para 8 de 16
assert.match(taxa(16, 16), /^100% .*IC 81-100\)$/);

console.log('ok: medidor de táticas');
