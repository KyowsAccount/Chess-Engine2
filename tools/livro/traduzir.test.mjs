// Nomes de abertura traduzidos: casos que já saíram pela metade em inglês.  node tools/livro/traduzir.test.mjs
import fs from 'node:fs';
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
  // sem substantivo o qualificativo ficava solto ("do Fianchetto Dupla"), e modificadores ficavam em inglês
  ["King's Indian Attack: Double Fianchetto", 'Ataque Índio do Rei: Variante do Fianchetto Duplo'],
  ['English Opening: Symmetrical Variation, Two Knights, Fianchetto Variation', 'Abertura Inglesa: Variante Simétrica, Variante dos Dois Cavalos, Variante do Fianchetto'],
  ['Ruy Lopez: Exchange, Alekhine Variation', 'Ruy Lopez: Variante das Trocas, Variante Alekhine'],
  ['Sicilian Defense: Delayed Alapin Variation, with e6', 'Defesa Siciliana: Variante Alapin Adiada, com e6'],
  ['Caro-Kann Defense: Accelerated Panov Attack', 'Defesa Caro-Kann: Ataque Panov Acelerado'],
  ["King's Gambit Accepted: Double Muzio Gambit", 'Gambito do Rei Aceito: Gambito Muzio Duplo'],
  ["King's Gambit Declined: Zilbermints Double Gambit", 'Gambito do Rei Recusado: Gambito Zilbermints Duplo'],
  ['English Opening: Symmetrical Variation, Botvinnik System Reversed, with e3', 'Abertura Inglesa: Variante Simétrica, Sistema Botvinnik Invertido, com e3'],
  ['Hungarian Opening: Reversed Alekhine', 'Abertura Húngara: Alekhine Invertida'],
  ['Scotch Game: Göring Gambit, Double Pawn Sacrifice', 'Partida Escocesa: Gambito Göring, Sacrifício Duplo de Peão'],
  ['Philidor Defense: Lion Variation, Delayed Bishop Sacrifice', 'Defesa Philidor: Variante Lion, Sacrifício de Bispo Adiado'],
  ['Ruy Lopez: Closed, Worrall Attack, Delayed Castling Line', 'Ruy Lopez: Fechada, Ataque Worrall, Linha do Roque Adiado'],
  ['Bird Opening: Double Duck Formation', 'Abertura Bird: Formação Double Duck'],  // apelido: fica como está
  // nomes próprios continuam como estão
  ["King's Pawn Game: Wayward Queen Attack", 'Partida do Peão do Rei: Ataque Wayward Queen'],
  ['Sicilian Defense: Najdorf Variation, English Attack', 'Defesa Siciliana: Variante Najdorf, Ataque Inglês'],
];
for (const [en, pt] of casos) {
  const saiu = traduzir(en);
  if (saiu === pt) console.log(`OK    ${en}`);
  else { falhas++; console.log(`ERRO  ${en}: "${saiu}" (esperado "${pt}")`); }
}
// Varredura de todos os nomes de origem: nenhum trecho solto e nenhum modificador em inglês.
const fonte = new URL('./fonte/', import.meta.url);
const nomes = fs.readdirSync(fonte).filter((f) => f.endsWith('.tsv'))
  .flatMap((f) => fs.readFileSync(new URL(f, fonte), 'utf8').split(/\r?\n/).slice(1)).map((l) => l.split('\t')[1]).filter(Boolean);
const ruins = [...new Set(nomes)].map((n) => traduzir(n)).filter((t) => /(^|: |, )(do|da|dos|das|de) |\b(Reversed|Accelerated|Delayed|Double(?! Duck|-Dutch))\b/.test(t));
if (ruins.length) { falhas++; console.log(`ERRO  ${ruins.length} nomes de origem saem pela metade`, ruins.slice(0, 3)); }
else console.log(`OK    os ${new Set(nomes).size} nomes de origem saem inteiros`);
console.log(`\n${casos.length + 1} verificações, ${falhas} falha(s).`);
process.exit(falhas ? 1 : 0);
