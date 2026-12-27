// Nomes de abertura traduzidos: casos que já saíram pela metade em inglês.  node tools/livro/traduzir.test.mjs
import { traduzir } from './traduzir.mjs';

let falhas = 0;
const casos = [
  ["Zukertort Opening: Queen's Gambit Invitation", 'Abertura Zukertort: Convite do Gambito da Dama'],
  ['Hungarian Opening: Sicilian Invitation', 'Abertura Húngara: Convite Siciliano'],
  ['Zukertort Opening: Slav Invitation', 'Abertura Zukertort: Convite Eslavo'],
  ['Nimzowitsch Defense: Declined Variation', 'Defesa Nimzowitsch: Variante Recusada'],
  ['Sicilian Defense: Wing Gambit, Deferred Variation', 'Defesa Siciliana: Gambito da Ala, Variante Adiada'],
  ['Sicilian Defense: Modern Variations', 'Defesa Siciliana: Variantes Modernas'],
  ['Center Game: Paulsen Attack Variation', 'Partida do Centro: Variante do Ataque Paulsen'],
  ['Benoni Defense: Old Benoni', 'Defesa Benoni: Benoni Antiga'],
  ['Trompowsky Attack: Poisoned Pawn Variation', 'Ataque Trompowsky: Variante do Peão Envenenado'],
  ['French Defense: Knight Variation', 'Defesa Francesa: Variante do Cavalo'],
  ['Modern Defense: Bishop Attack', 'Defesa Moderna: Ataque do Bispo'],
  ['Zukertort Defense: Sicilian Knight Variation', 'Defesa Zukertort: Variante do Cavalo Siciliano'],
  // nomes próprios continuam como estão
  ["King's Pawn Game: Wayward Queen Attack", 'Partida do Peão do Rei: Ataque Wayward Queen'],
  ['Sicilian Defense: Najdorf Variation, English Attack', 'Defesa Siciliana: Variante Najdorf, Ataque Inglês'],
];
for (const [en, pt] of casos) {
  const saiu = traduzir(en);
  if (saiu === pt) console.log(`OK    ${en}`);
  else { falhas++; console.log(`ERRO  ${en}: "${saiu}" (esperado "${pt}")`); }
}
console.log(`\n${casos.length} verificações, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
